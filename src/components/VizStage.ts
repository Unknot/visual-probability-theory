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
