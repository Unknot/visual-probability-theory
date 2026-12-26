import { renderInlineMath, renderTextWithMath } from '../lib/markdown';
import { isDarkTheme } from '../lib/theme';
import type { CategoryDef, GraphModel, TopicMeta } from '../lib/types';

export interface SequentialRoadmapCallbacks {
  onOpenTopic: (slug: string, pathId?: string) => void;
  onExploreGraph: (options?: { category?: string; pathId?: string }) => void;
}

function catColor(cat: CategoryDef | undefined): string {
  if (!cat) return 'var(--accent)';
  return isDarkTheme() ? cat.colorDark : cat.colorLight;
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class SequentialRoadmap {
  private el: HTMLElement;
  private model: GraphModel;
  private cb: SequentialRoadmapCallbacks;
  private activePathId: string;

  constructor(container: HTMLElement, model: GraphModel, cb: SequentialRoadmapCallbacks) {
    this.el = container;
    this.model = model;
    this.cb = cb;
    this.activePathId = model.paths[0]?.id ?? '';
    this.render();
  }

  public refreshTheme(): void {
    this.render();
  }

  public getActivePathId(): string {
    return this.activePathId;
  }

  public render(): void {
    const { categories, categoryMap, paths, topics, topicMap, liveCount, plannedCount } = this.model;
    const activePath = paths.find((p) => p.id === this.activePathId) ?? paths[0];

    const pathTabsHtml = paths
      .map((p) => {
        const pCol = isDarkTheme() ? p.colorDark : p.colorLight;
        return `
          <button
            type="button"
            class="pill path-tab-btn"
            data-path-id="${escapeHtml(p.id)}"
            style="--path-color: ${pCol};"
            aria-pressed="${p.id === activePath.id ? 'true' : 'false'}"
          >
            <span class="path-dot" style="background:${pCol};" aria-hidden="true"></span>
            ${escapeHtml(p.title)}
          </button>
        `;
      })
      .join('');

    const activePathColor = activePath ? (isDarkTheme() ? activePath.colorDark : activePath.colorLight) : 'var(--accent)';
    const pathCardsHtml = (activePath?.topics ?? [])
      .map((slug, idx) => {
        const topic = topicMap.get(slug);
        if (!topic) return '';
        const cat = categoryMap.get(topic.category);
        const col = catColor(cat);
        const isLive = topic.status === 'live';
        const num = String(idx + 1).padStart(2, '0');
        return `
          <a
            class="chapter-card ${isLive ? 'is-live' : 'is-planned'}"
            style="--cat-color: ${col};"
            href="#/topic/${escapeHtml(topic.id)}"
            data-open-topic="${escapeHtml(topic.id)}"
          >
            <div class="chapter-card-top">
              <span class="ch-num" style="color:${activePathColor};">Step ${num}</span>
              <span class="badge ${isLive ? 'badge-live' : 'badge-planned'}">${isLive ? 'Live' : 'Planned'}</span>
            </div>
            <span class="cat-chip">
              <span class="cat-dot"></span>
              ${escapeHtml(cat?.title ?? topic.category)}
            </span>
            <h3>${escapeHtml(topic.title)}</h3>
            <div class="chapter-card-metaphor">Metaphor: ${renderTextWithMath(topic.metaphor)}</div>
            <p>${renderTextWithMath(topic.summary)}</p>
            <div class="chapter-card-meta">
              <span>${isLive ? 'Interactive essay' : renderTextWithMath(topic.signatureVisual.split(';')[0])}</span>
              <span>${isLive ? 'Open &rarr;' : 'View stub &rarr;'}</span>
            </div>
          </a>
        `;
      })
      .join('');

    const topicsByCat = new Map<string, TopicMeta[]>();
    for (const c of categories) topicsByCat.set(c.id, []);
    for (const t of topics) {
      topicsByCat.get(t.category)?.push(t);
    }

    const domainsHtml = categories
      .map((c) => {
        const list = (topicsByCat.get(c.id) ?? []).sort((a, b) => {
          if (a.status !== b.status) return a.status === 'live' ? -1 : 1;
          return a.title.localeCompare(b.title);
        });
        const liveInCat = list.filter((t) => t.status === 'live').length;
        const col = catColor(c);
        const linksHtml = list
          .map(
            (t) => `
              <a
                class="domain-topic-link ${t.status === 'planned' ? 'is-planned' : ''}"
                href="#/topic/${escapeHtml(t.id)}"
                data-open-topic="${escapeHtml(t.id)}"
              >
                <span style="display:inline-flex;align-items:center;gap:0.42rem;min-width:0;">
                  <span class="status-dot ${t.status === 'live' ? 'is-live' : 'is-planned'}" aria-hidden="true"></span>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.shortTitle ?? t.title)}</span>
                </span>
                <span style="font-family:var(--font-mono);font-size:0.68rem;color:var(--subtle);flex-shrink:0;">${t.status === 'live' ? 'live' : 'stub'}</span>
              </a>
            `,
          )
          .join('');

        return `
          <div class="domain-card" style="--cat-color: ${col};">
            <div class="domain-card-head">
              <h3>${escapeHtml(c.title)}</h3>
              <span class="domain-count">${liveInCat}/${list.length} live</span>
            </div>
            <p>${escapeHtml(c.description)}</p>
            <div class="domain-topics">${linksHtml}</div>
            <button type="button" class="domain-fly-btn" data-fly-cat="${escapeHtml(c.id)}">
              Explore in 3D Graph &rarr;
            </button>
          </div>
        `;
      })
      .join('');

    const formulaChip = renderInlineMath('\\bar{X}_n \\xrightarrow{p} \\mu', false);

    this.el.innerHTML = `
      <section class="hero-wide">
        <p class="eyebrow">Interactive Visual Essays &middot; Open Curriculum Atlas</p>
        <h1>Probability, Statistics &amp; ML &mdash; Built So You Can <em>See</em> Why It Had to Be True</h1>
        <p class="subtitle">
          An intuition-first interactive web platform spanning Probability Theory, Statistical
          Inference, Machine Learning, and Data Science. Picture before symbol, minimal calculus,
          zero lies about where theorems break, and runnable code twins ready to explore.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="#/topic/area-and-scissors" data-open-topic="area-and-scissors">
            Start Ch. 1: Area &amp; Scissors &rarr;
          </a>
          <button type="button" class="btn-secondary" id="hero-open-graph">
            Explore 3D Knowledge Graph
          </button>
        </div>
        <div class="meta-row">
          <span><strong>${liveCount}</strong> live interactive essays</span>
          <span><strong>${plannedCount}</strong> planned concept stubs</span>
          <span><strong>${categories.length}</strong> connected domains</span>
          <span>Static &amp; offline-ready &middot; ${formulaChip}</span>
        </div>
      </section>

      <section class="container-wide">
        <div class="principles">
          <div class="principle-card">
            <strong>1. Picture Before Symbol</strong>
            <span>Interact with the geometric picture first so every formula reads like a summary of what you already saw.</span>
          </div>
          <div class="principle-card">
            <strong>2. One Physical Metaphor</strong>
            <span>Area for probability, scissors for conditioning, a balance beam for expectation, stacked stamps for the CLT.</span>
          </div>
          <div class="principle-card">
            <strong>3. Minimal Calculus, Zero Lies</strong>
            <span>Accessible intuition that stays mathematically honest &mdash; explicitly showing Cauchy blow-ups, base-rate neglect, and paradoxes.</span>
          </div>
          <div class="principle-card">
            <strong>4. Runnable Code Twins (R | Python)</strong>
            <span>Every interactive stage tucks a 5&ndash;8 line base-R twin into a tabbed drawer ready for Python ML &amp; DS twins as tracks expand.</span>
          </div>
        </div>

        <div class="section-header-row">
          <h2>Curated Learning Paths</h2>
          <div class="path-tabs" role="group" aria-label="Choose a curated learning path">
            ${pathTabsHtml}
          </div>
        </div>
        <p class="path-desc">
          ${escapeHtml(activePath?.description ?? '')}
          <button type="button" class="domain-fly-btn" id="trail-in-3d" style="margin-left:0.5rem;">
            Highlight path in 3D &rarr;
          </button>
        </p>

        <div class="chapter-grid">
          ${pathCardsHtml}
        </div>

        <div class="section-header-row">
          <h2>Curriculum Atlas &amp; Gaps (8 Domains)</h2>
          <span style="font-family:var(--font-sans);font-size:0.82rem;color:var(--muted);">
            Solid dot = live essay &middot; Hollow dot = planned bridge stub
          </span>
        </div>
        <div class="domain-grid">
          ${domainsHtml}
        </div>
      </section>
    `;

    this.el.querySelectorAll<HTMLButtonElement>('.path-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.dataset.pathId;
        if (nextId && nextId !== this.activePathId) {
          this.activePathId = nextId;
          this.render();
        }
      });
    });

    this.el.querySelector('#hero-open-graph')?.addEventListener('click', () => {
      this.cb.onExploreGraph();
    });

    this.el.querySelector('#trail-in-3d')?.addEventListener('click', () => {
      this.cb.onExploreGraph({ pathId: activePath?.id });
    });

    this.el.querySelectorAll<HTMLButtonElement>('[data-fly-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onExploreGraph({ category: btn.dataset.flyCat });
      });
    });

    this.el.querySelectorAll<HTMLAnchorElement>('[data-open-topic]').forEach((link) => {
      link.addEventListener('click', (ev) => {
        ev.preventDefault();
        const slug = link.dataset.openTopic;
        if (slug) this.cb.onOpenTopic(slug, activePath?.id);
      });
    });
  }
}
