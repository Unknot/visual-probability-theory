import { renderTextWithMath } from '../lib/markdown';

export interface VizPreset {
  id: string;
  label: string;
  pressed?: boolean;
}

export interface VizSliderConfig {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  initialText?: string;
}

/**
 * Reusable shell helpers for interactive Canvas 2D stages.
 * Keeps individual simulation toys lightweight while sharing consistent chrome,
 * sliders, presets, readouts, equation bridges, and R | Python code twin drawers.
 */
export function wireCodeDrawers(root: HTMLElement): void {
  const drawers = root.querySelectorAll<HTMLElement>('.code-drawer');
  drawers.forEach((drawer) => {
    const tablist = drawer.querySelector<HTMLElement>('[role="tablist"]');
    if (!tablist) return;

    const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const panels = Array.from(drawer.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

    const activate = (targetTab: HTMLButtonElement, moveFocus = false) => {
      tabs.forEach((tab) => {
        const isSelected = tab === targetTab;
        tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        tab.tabIndex = isSelected ? 0 : -1;
      });
      panels.forEach((panel) => {
        const matches = panel.getAttribute('aria-labelledby') === targetTab.id;
        if (matches) {
          panel.removeAttribute('hidden');
          panel.tabIndex = 0;
        } else {
          panel.setAttribute('hidden', 'until-found');
          panel.removeAttribute('tabindex');
        }
      });
      if (moveFocus) targetTab.focus();
    };

    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => activate(tab));
      tab.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          const dir = ev.key === 'ArrowRight' ? 1 : -1;
          const next = tabs[(idx + dir + tabs.length) % tabs.length];
          activate(next, true);
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          activate(tabs[0], true);
        } else if (ev.key === 'End') {
          ev.preventDefault();
          activate(tabs[tabs.length - 1], true);
        }
      });
    });

    // Sync selection when find-in-page reveals a hidden="until-found" panel
    panels.forEach((panel) => {
      panel.addEventListener('beforematch', () => {
        const labelId = panel.getAttribute('aria-labelledby');
        const owner = tabs.find((t) => t.id === labelId);
        if (owner) activate(owner);
      });
    });
  });
}

export function wireQuizCards(
  root: HTMLElement,
  explanations: Record<string, string>,
): void {
  root.querySelectorAll<HTMLElement>('.quiz-card').forEach((card) => {
    const key = card.dataset.quizId ?? card.dataset.answer ?? '';
    const ans = card.dataset.answer ?? '';
    const fb = card.querySelector<HTMLElement>('.quiz-feedback');
    const opts = Array.from(card.querySelectorAll<HTMLButtonElement>('.quiz-opt'));
    opts.forEach((opt) => {
      opt.addEventListener('click', () => {
        opts.forEach((o) => o.classList.remove('is-correct', 'is-wrong'));
        const ok = opt.dataset.choice === ans;
        opt.classList.add(ok ? 'is-correct' : 'is-wrong');
        if (!ok) {
          const right = opts.find((o) => o.dataset.choice === ans);
          if (right) right.classList.add('is-correct');
        }
        if (fb) {
          const text = explanations[key] ?? explanations[ans] ?? '';
          const cleaned = text.replace(/^Correct!\s*/, '');
          fb.innerHTML = renderTextWithMath(ok ? `Correct! ${cleaned}` : `Not quite — ${cleaned}`);
          fb.classList.add('is-visible');
        }
      });
    });
  });
}

export type MathHighlightColor = 'blue' | 'amber' | 'teal' | 'crimson' | 'purple' | 'gold';

export interface MathHighlightDef {
  label: string;
  tip: string;
  color?: MathHighlightColor;
}

const HL_COLOR_TOKEN: Record<MathHighlightColor, string> = {
  blue: 'var(--c-blue)',
  amber: 'var(--c-amber)',
  teal: 'var(--c-teal)',
  crimson: 'var(--c-crimson)',
  purple: 'var(--c-purple)',
  gold: 'var(--c-gold)',
};

function escapeTipHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Wires interactive KaTeX hover-highlight cross-links between formula symbols
 * (`\hl{id}{color}{...}`), live `.eq-bridge` readouts, `.legend-item[data-hl]`,
 * `.control-item[data-hl]`, and bespoke Canvas 2D spotlights via `onHighlight`.
 */
export function wireMathHighlights(
  root: HTMLElement,
  tips: Record<string, MathHighlightDef>,
  onHighlight?: (key: string | null) => void,
): () => void {
  const existing = document.getElementById('vp-math-tip');
  if (existing) existing.remove();

  const tipEl = document.createElement('div');
  tipEl.id = 'vp-math-tip';
  tipEl.className = 'math-tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tipEl);

  let activeKey: string | null = null;
  let pinnedKey: string | null = null;
  let sliderTimer: number | null = null;

  const enhanceNode = (el: HTMLElement) => {
    const key = el.dataset.hl;
    if (!key) return;
    const def = tips[key];
    if (!def) return;
    if (el.classList.contains('control-item')) return;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', def.label);
  };

  const enhanceAll = (scope: ParentNode) => {
    scope.querySelectorAll<HTMLElement>('[data-hl]').forEach(enhanceNode);
  };

  enhanceAll(root);

  const observers: MutationObserver[] = [];
  if (typeof MutationObserver !== 'undefined') {
    root.querySelectorAll<HTMLElement>('.eq-bridge').forEach((bridge) => {
      const mo = new MutationObserver(() => {
        enhanceAll(bridge);
        if (activeKey) {
          bridge.querySelectorAll<HTMLElement>(`[data-hl="${activeKey}"]`).forEach((n) => {
            n.classList.add('is-hl-active');
          });
        }
      });
      mo.observe(bridge, { childList: true, subtree: true });
      observers.push(mo);
    });
  }

  const syncDomActive = (next: string | null) => {
    root.querySelectorAll<HTMLElement>('[data-hl].is-hl-active').forEach((el) => {
      el.classList.remove('is-hl-active');
    });
    if (next) {
      root.querySelectorAll<HTMLElement>(`[data-hl="${next}"]`).forEach((el) => {
        el.classList.add('is-hl-active');
      });
    }
  };

  const hideTip = () => {
    tipEl.classList.remove('is-visible');
    tipEl.setAttribute('aria-hidden', 'true');
  };

  const positionTip = (anchor: HTMLElement) => {
    const rect = anchor.getBoundingClientRect();
    const tipRect = tipEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 9;
    const topAbove = rect.top - tipRect.height - gap;
    const placeBelow = topAbove < 12 && rect.bottom + tipRect.height + gap < vh - 12;
    const top = placeBelow
      ? rect.bottom + gap
      : Math.max(12, Math.min(vh - tipRect.height - 12, topAbove));
    const idealLeft = rect.left + rect.width / 2 - tipRect.width / 2;
    const left = Math.max(12, Math.min(vw - tipRect.width - 12, idealLeft));
    tipEl.style.top = `${Math.round(top)}px`;
    tipEl.style.left = `${Math.round(left)}px`;
  };

  const showTip = (key: string, anchor: HTMLElement) => {
    const def = tips[key];
    if (!def) return;
    const dotColor = def.color ? HL_COLOR_TOKEN[def.color] : 'var(--accent)';
    tipEl.innerHTML = `
      <div class="math-tip-head">
        <span class="math-tip-dot" style="background:${dotColor};"></span>
        <span class="math-tip-label">${escapeTipHtml(def.label)}</span>
      </div>
      <div class="math-tip-body">${renderTextWithMath(def.tip)}</div>
    `;
    tipEl.setAttribute('aria-hidden', 'false');
    tipEl.classList.add('is-visible');
    positionTip(anchor);
  };

  const setActive = (next: string | null, anchor: HTMLElement | null, withTip: boolean) => {
    if (next !== activeKey) {
      activeKey = next;
      syncDomActive(next);
      onHighlight?.(next);
    }
    if (next && anchor && withTip) {
      showTip(next, anchor);
    } else if (!next || !withTip) {
      hideTip();
    }
  };

  const clearSliderTimer = () => {
    if (sliderTimer !== null) {
      window.clearTimeout(sliderTimer);
      sliderTimer = null;
    }
  };

  const findHl = (target: EventTarget | null): HTMLElement | null => {
    if (!(target instanceof Element)) return null;
    const el = target.closest<HTMLElement>('[data-hl]');
    if (!el || !root.contains(el)) return null;
    const key = el.dataset.hl;
    if (!key || !tips[key]) return null;
    return el;
  };

  const onPointerOver = (ev: PointerEvent) => {
    const el = findHl(ev.target);
    if (!el) return;
    enhanceNode(el);
    const key = el.dataset.hl!;
    if (pinnedKey && pinnedKey !== key) return;
    clearSliderTimer();
    const isControl = el.classList.contains('control-item');
    setActive(key, el, !isControl);
  };

  const onPointerOut = (ev: PointerEvent) => {
    const el = findHl(ev.target);
    if (!el) return;
    const related = ev.relatedTarget instanceof Element ? ev.relatedTarget.closest('[data-hl]') : null;
    if (related && related.getAttribute('data-hl') === el.dataset.hl) return;
    if (pinnedKey) return;
    setActive(null, null, false);
  };

  const onFocusIn = (ev: FocusEvent) => {
    const el = findHl(ev.target);
    if (!el) return;
    enhanceNode(el);
    const key = el.dataset.hl!;
    clearSliderTimer();
    const isControl = el.classList.contains('control-item');
    setActive(key, el, !isControl);
  };

  const onFocusOut = (ev: FocusEvent) => {
    const el = findHl(ev.target);
    if (!el) return;
    const related = ev.relatedTarget instanceof Element ? ev.relatedTarget.closest('[data-hl]') : null;
    if (related && related.getAttribute('data-hl') === el.dataset.hl) return;
    if (pinnedKey) return;
    setActive(null, null, false);
  };

  const onInput = (ev: Event) => {
    const el = findHl(ev.target);
    if (!el || !el.classList.contains('control-item')) return;
    const key = el.dataset.hl!;
    clearSliderTimer();
    setActive(key, el, false);
    sliderTimer = window.setTimeout(() => {
      sliderTimer = null;
      if (!pinnedKey && activeKey === key) setActive(null, null, false);
    }, 1200);
  };

  const onClick = (ev: MouseEvent) => {
    const el = findHl(ev.target);
    if (!el || el.classList.contains('control-item')) {
      if (pinnedKey && !el) {
        pinnedKey = null;
        setActive(null, null, false);
      }
      return;
    }
    const key = el.dataset.hl!;
    if (pinnedKey === key) {
      pinnedKey = null;
      setActive(null, null, false);
    } else {
      pinnedKey = key;
      clearSliderTimer();
      setActive(key, el, true);
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape' && (pinnedKey || activeKey)) {
      pinnedKey = null;
      clearSliderTimer();
      setActive(null, null, false);
    }
  };

  const onScroll = () => {
    hideTip();
    if (!pinnedKey && activeKey) {
      setActive(null, null, false);
    }
  };

  root.addEventListener('pointerover', onPointerOver);
  root.addEventListener('pointerout', onPointerOut);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  root.addEventListener('input', onInput);
  root.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeyDown);
  window.addEventListener('scroll', onScroll, { passive: true });

  return () => {
    clearSliderTimer();
    observers.forEach((mo) => mo.disconnect());
    root.removeEventListener('pointerover', onPointerOver);
    root.removeEventListener('pointerout', onPointerOut);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    root.removeEventListener('input', onInput);
    root.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('scroll', onScroll);
    tipEl.remove();
  };
}

export function createVizStage(options: {
  title: string;
  bodyHtml: string;
  headerRightHtml?: string;
  controlsHtml?: string;
  actionsHtml?: string;
  eqBridgeId?: string;
}): HTMLElement {
  const stage = document.createElement('div');
  stage.className = 'viz-stage';
  stage.innerHTML = `
    <div class="viz-header">
      <span class="viz-title">${options.title}</span>
      ${options.headerRightHtml ?? ''}
    </div>
    <div class="viz-body">${options.bodyHtml}</div>
    ${options.actionsHtml ? `<div class="viz-actions">${options.actionsHtml}</div>` : ''}
    ${options.controlsHtml ? `<div class="viz-controls">${options.controlsHtml}</div>` : ''}
    ${options.eqBridgeId ? `<div class="eq-bridge" id="${options.eqBridgeId}"></div>` : ''}
  `;
  return stage;
}
