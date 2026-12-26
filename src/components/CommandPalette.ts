import { isDarkTheme } from '../lib/theme';
import type { GraphModel, TopicMeta } from '../lib/types';

export interface CommandPaletteCallbacks {
  onSelectTopic: (slug: string) => void;
  onFocusInGraph: (slug: string) => void;
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class CommandPalette {
  private dialog: HTMLDialogElement;
  private input: HTMLInputElement;
  private resultsEl: HTMLElement;
  private model: GraphModel;
  private cb: CommandPaletteCallbacks;
  private filtered: TopicMeta[] = [];
  private selectedIndex = 0;

  constructor(model: GraphModel, cb: CommandPaletteCallbacks) {
    this.model = model;
    this.cb = cb;

    this.dialog = document.createElement('dialog');
    this.dialog.id = 'cmd-palette';
    this.dialog.className = 'cmd-palette';
    this.dialog.setAttribute('closedby', 'any');
    this.dialog.setAttribute('aria-labelledby', 'cmd-palette-title');

    this.dialog.innerHTML = `
      <h1 id="cmd-palette-title" class="sr-only">Search topics and physical metaphors</h1>
      <div class="cmd-header">
        <span aria-hidden="true" style="color:var(--subtle);font-size:0.95rem;">&#128269;</span>
        <input
          type="search"
          class="cmd-input"
          id="cmd-input"
          placeholder="Search topics, metaphors, tags (e.g., scissors, Cauchy, KL, DAG)…"
          aria-label="Search curriculum topics"
          autocomplete="off"
          autofocus
        />
        <button type="button" class="cmd-close-btn" id="cmd-close-btn">Esc</button>
      </div>
      <div class="cmd-results" id="cmd-results" role="listbox" aria-label="Search results"></div>
      <div class="cmd-footer">
        <span><kbd class="kbd-hint">&uarr;&darr;</kbd> Navigate &middot; <kbd class="kbd-hint">Enter</kbd> Open &middot; <kbd class="kbd-hint">Shift+Enter</kbd> Locate in 3D</span>
        <span id="cmd-count"></span>
      </div>
    `;

    document.body.appendChild(this.dialog);
    this.input = this.dialog.querySelector('#cmd-input')!;
    this.resultsEl = this.dialog.querySelector('#cmd-results')!;

    this.bindEvents();
    this.updateResults('');
  }

  public open(): void {
    if (!this.dialog.open) {
      this.input.value = '';
      this.updateResults('');
      this.dialog.showModal();
      this.input.focus();
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  private bindEvents(): void {
    this.dialog.querySelector('#cmd-close-btn')?.addEventListener('click', () => this.close());

    // Fallback light-dismiss for browsers lacking native <dialog closedby="any">
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (ev: PointerEvent) => {
        const r = this.dialog.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      this.dialog.addEventListener('pointerdown', (ev) => {
        pressedOutside = isOutside(ev);
      });
      this.dialog.addEventListener('pointerup', (ev) => {
        if (pressedOutside && isOutside(ev)) this.close();
      });
    }

    this.dialog.addEventListener('close', () => {
      this.dialog.returnValue = '';
    });

    this.input.addEventListener('input', () => {
      this.selectedIndex = 0;
      this.updateResults(this.input.value);
    });

    this.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (this.filtered.length > 0) {
          this.selectedIndex = (this.selectedIndex + 1) % this.filtered.length;
          this.syncSelection();
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (this.filtered.length > 0) {
          this.selectedIndex = (this.selectedIndex - 1 + this.filtered.length) % this.filtered.length;
          this.syncSelection();
        }
      } else if (ev.key === 'Enter') {
        const item = this.filtered[this.selectedIndex];
        if (!item) return;
        ev.preventDefault();
        this.close();
        if (ev.shiftKey) this.cb.onFocusInGraph(item.id);
        else this.cb.onSelectTopic(item.id);
      }
    });

    window.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        if (this.dialog.open) this.close();
        else this.open();
      }
    });
  }

  private updateResults(rawQuery: string): void {
    const q = rawQuery.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);

    const scored = this.model.topics
      .map((t) => {
        const cat = this.model.categoryMap.get(t.category);
        const hay = [
          t.title,
          t.id,
          t.metaphor,
          t.summary,
          cat?.title ?? '',
          ...t.tags,
        ]
          .join(' ')
          .toLowerCase();

        if (terms.length > 0 && !terms.every((term) => hay.includes(term))) {
          return null;
        }
        let score = t.status === 'live' ? 20 : 0;
        if (t.title.toLowerCase().includes(q) && q) score += 15;
        if (t.metaphor.toLowerCase().includes(q) && q) score += 10;
        if (t.hub) score += 3;
        return { topic: t, score };
      })
      .filter((x): x is { topic: TopicMeta; score: number } => x !== null)
      .sort((a, b) => b.score - a.score || a.topic.title.localeCompare(b.topic.title));

    this.filtered = scored.map((s) => s.topic);
    this.selectedIndex = Math.min(this.selectedIndex, Math.max(0, this.filtered.length - 1));

    const countEl = this.dialog.querySelector('#cmd-count');
    if (countEl) {
      countEl.textContent = `${this.filtered.length} of ${this.model.topics.length} topics`;
    }

    if (this.filtered.length === 0) {
      this.resultsEl.innerHTML = `<div style="padding:1.4rem;text-align:center;color:var(--muted);font-size:0.86rem;">No matching topics or metaphors for &ldquo;${escapeHtml(rawQuery)}&rdquo;.</div>`;
      return;
    }

    this.resultsEl.innerHTML = this.filtered
      .map((t, idx) => {
        const cat = this.model.categoryMap.get(t.category);
        const col = cat ? (isDarkTheme() ? cat.colorDark : cat.colorLight) : 'var(--accent)';
        const isLive = t.status === 'live';
        return `
          <button
            type="button"
            class="cmd-item"
            role="option"
            data-idx="${idx}"
            data-slug="${escapeHtml(t.id)}"
            aria-selected="${idx === this.selectedIndex ? 'true' : 'false'}"
          >
            <div style="min-width:0;">
              <div class="cmd-item-title">
                <span class="status-dot ${isLive ? 'is-live' : 'is-planned'}" style="--cat-color:${col};"></span>
                <span>${escapeHtml(t.title)}</span>
              </div>
              <div class="cmd-item-sub">
                ${escapeHtml(cat?.shortTitle ?? '')} &middot; <em>${escapeHtml(t.metaphor)}</em>
              </div>
            </div>
            <span class="badge ${isLive ? 'badge-live' : 'badge-planned'}">${isLive ? 'Live' : 'Stub'}</span>
          </button>
        `;
      })
      .join('');

    this.resultsEl.querySelectorAll<HTMLButtonElement>('.cmd-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.slug;
        if (!slug) return;
        this.close();
        this.cb.onSelectTopic(slug);
      });
    });
  }

  private syncSelection(): void {
    const items = this.resultsEl.querySelectorAll<HTMLButtonElement>('.cmd-item');
    items.forEach((btn, idx) => {
      const active = idx === this.selectedIndex;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) btn.scrollIntoView({ block: 'nearest' });
    });
  }
}
