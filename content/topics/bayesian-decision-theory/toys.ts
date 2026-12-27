import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, normalPdf } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'optimal-action': {
    label: 'Bayes-Optimal Action',
    tip: 'Picks the single decision minimizing expected posterior loss, shifting between the mean, median, mode, or a quantile as the cost cradle reshapes.',
    color: 'teal',
  },
  'loss-cradle': {
    label: 'Loss Function Cradle',
    tip: 'Scores every mismatch between truth $\\theta$ and action $a$; steep asymmetric walls push the optimal choice away from high-penalty mistakes.',
    color: 'amber',
  },
  'posterior-weight': {
    label: 'Posterior Belief Weight',
    tip: 'Weights each hypothetical penalty by your updated probability $p(\\theta \\mid x)$, so costly errors in low-density tails barely move the minimum.',
    color: 'blue',
  },
  'optimal-threshold': {
    label: 'Optimal Decision Threshold',
    tip: 'Marks where expected false-alarm and missed-event costs tie, falling below 0.50 whenever missing a true event hurts more than acting falsely.',
    color: 'teal',
  },
  'cost-ratio': {
    label: 'Error Cost Ratio',
    tip: 'Sets the minimum posterior odds needed to justify acting; if false alarms become ten times costlier, the required odds jump tenfold.',
    color: 'crimson',
  },
  'prior-weight': {
    label: 'Prior Risk Weight',
    tip: 'Determines which true parameters dominate integrated Bayes risk; shrinking scale $\\tau$ concentrates weight near zero and favors stronger shrinkage rules.',
    color: 'purple',
  },
  'js-shrinkage-gain': {
    label: 'James–Stein Risk Savings',
    tip: 'Measures the exact squared-error reduction below the flat MLE risk $d$; it vanishes for $d \\le 2$ yet stays strictly positive everywhere once $d \\ge 3$.',
    color: 'teal',
  },
};

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  align: CanvasTextAlign = 'left',
  lineH = 15,
): void {
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  let maxW = 0;
  for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width);
  const padX = 7;
  const padY = 4;
  const boxW = maxW + padX * 2;
  const boxH = lines.length * lineH + padY * 2 - 2;
  const bx = align === 'right' ? x - boxW : align === 'center' ? x - boxW / 2 : x;
  ctx.fillStyle = bgColor;
  ctx.fillRect(bx, y, boxW, boxH);
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

function gammaPdfInt(x: number, shape: number, rate: number): number {
  if (x <= 0) return 0;
  let fact = 1;
  for (let i = 2; i < shape; i++) fact *= i;
  return (Math.pow(rate, shape) / fact) * Math.pow(x, shape - 1) * Math.exp(-rate * x);
}

function betaPdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return 0;
  // For Beta(2, 8): 1 / B(2, 8) = 9! / (1! * 7!) = 72
  if (a === 2 && b === 8) return 72 * x * Math.pow(1 - x, 7);
  return Math.pow(x, a - 1) * Math.pow(1 - x, b - 1);
}

function logNormalPdf(x: number, mu: number, sd: number): number {
  if (x <= 1e-6) return 0;
  const z = (Math.log(x) - mu) / sd;
  return Math.exp(-0.5 * z * z) / (x * sd * Math.sqrt(2 * Math.PI));
}

/** Exact E[1 / chi'^2_d(lam)] for d >= 3 via Poisson-weighted inverse chi-square series. */
function expectedInvNoncentralChiSq(d: number, lam: number): number {
  if (d < 3) return NaN;
  const half = 0.5 * lam;
  if (half < 1e-12) return 1 / (d - 2);
  let term = Math.exp(-half);
  let sum = term / (d - 2);
  for (let k = 1; k <= 140; k++) {
    term *= half / k;
    const contrib = term / (d + 2 * k - 2);
    sum += contrib;
    if (k > half && contrib < 1e-11 * sum) break;
  }
  return sum;
}

/** Exact frequentist total squared-error risk of James-Stein in d dimensions with sigma = 1. */
function jsRisk(d: number, normTheta: number): number {
  if (d < 3) return d;
  return d - (d - 2) * (d - 2) * expectedInvNoncentralChiSq(d, normTheta * normTheta);
}

/** Exact frequentist risk of conjugate Bayes shrinkage delta_tau(x) = (tau^2 / (tau^2 + 1)) x. */
function bayesShrinkRisk(d: number, tau: number, normTheta: number): number {
  const a = (tau * tau) / (tau * tau + 1);
  return d * a * a + (1 - a) * (1 - a) * normTheta * normTheta;
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'bd-q1':
    'Under asymmetric pinball loss with penalty ratio $c_{\\mathrm{under}} / c_{\\mathrm{over}} = 4$, the optimal decision balances weighted slopes at the quantile $q^* = c_{\\mathrm{under}} / (c_{\\mathrm{under}} + c_{\\mathrm{over}}) = 4/5 = 0.80$, which is 4.279 for $\\mathrm{Gamma}(3, 1)$.',
  'bd-q2':
    'Comparing expected costs gives $R(\\mathrm{Treat} \\mid q) = (1 - 0.15)\\times 1 = 0.85$ versus $R(\\mathrm{Wait} \\mid q) = 0.15 \\times 9 = 1.35$. Treating wins whenever $q \\ge c_{\\mathrm{FP}} / (c_{\\mathrm{FP}} + c_{\\mathrm{FN}}) = 0.10$, even though the patient is more likely healthy than sick.',
  'bd-q3':
    'Conjugate Bayes $\\delta_\\tau$ achieves the lowest possible integrated Bayes risk under its own prior $\\mathcal{N}(\\mathbf{0}, \\tau^2 I_d)$, but its squared-bias term grows without bound as $\\|\\boldsymbol{\\theta}\\|$ increases. For $d \\ge 3$, James\\u2013Stein stays strictly below the MLE risk $d$ at every single $\\boldsymbol{\\theta} \\in \\mathbb{R}^d$, making the MLE inadmissible.',
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Tilted Cost Cradle Under a Belief Curve
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-bd-cradle');
  const bd1PostBtns = qa<HTMLButtonElement>('.bd1-post');
  const bd1LossBtns = qa<HTMLButtonElement>('.bd1-loss');
  const btnBd1Snap = q<HTMLButtonElement>('#btn-bd1-snap');
  const slBd1A = q<HTMLInputElement>('#sl-bd1-a');
  const slBd1Ratio = q<HTMLInputElement>('#sl-bd1-ratio');
  const valBd1A = q<HTMLElement>('#val-bd1-a');
  const valBd1Ratio = q<HTMLElement>('#val-bd1-ratio');
  const bd1Readout = q<HTMLElement>('#bd1-readout');
  const bd1Eq = q<HTMLElement>('#bd1-eq');

  type PostKey = 'gamma' | 'bimodal' | 'beta' | 'lognormal';
  type LossKey = 'l2' | 'l1' | '01' | 'asym';

  interface PostPreset {
    label: string;
    formula: string;
    min: number;
    max: number;
    step: number;
    bandDelta: number;
    pdf: (t: number) => number;
    // Domain used for numerical integration (wider than visible window for accurate tails)
    intMax: number;
  }

  const POST_PRESETS: Record<PostKey, PostPreset> = {
    gamma: {
      label: 'Gamma(3, 1)',
      formula: '\\mathrm{Gamma}(3, 1)',
      min: 0,
      max: 10,
      step: 0.02,
      bandDelta: 0.35,
      intMax: 20,
      pdf: (t) => gammaPdfInt(t, 3, 1),
    },
    bimodal: {
      label: 'Bimodal Mixture',
      formula: '0.6\\,\\mathcal{N}(2.2, 0.75^2) + 0.4\\,\\mathcal{N}(6.2, 1^2)',
      min: 0,
      max: 10,
      step: 0.02,
      bandDelta: 0.35,
      intMax: 11,
      pdf: (t) => 0.6 * normalPdf(t, 2.2, 0.75) + 0.4 * normalPdf(t, 6.2, 1.0),
    },
    beta: {
      label: 'Beta(2, 8)',
      formula: '\\mathrm{Beta}(2, 8)',
      min: 0,
      max: 1,
      step: 0.005,
      bandDelta: 0.035,
      intMax: 1,
      pdf: (t) => betaPdf(t, 2, 8),
    },
    lognormal: {
      label: 'LogNormal(0.6, 0.7)',
      formula: '\\mathrm{LogNormal}(0.6, 0.7)',
      min: 0,
      max: 10,
      step: 0.02,
      bandDelta: 0.35,
      intMax: 24,
      pdf: (t) => logNormalPdf(t, 0.6, 0.7),
    },
  };

  interface PostCache {
    key: PostKey;
    grid: Float64Array;
    dt: number;
    pdf: Float64Array;
    cdf: Float64Array;
    maxPdf: number;
    mean: number;
    median: number;
    mode: number;
    visGrid: Float64Array;
  }

  const postCacheMap = new Map<PostKey, PostCache>();

  function getPostCache(key: PostKey): PostCache {
    const cached = postCacheMap.get(key);
    if (cached) return cached;
    const preset = POST_PRESETS[key];
    const n = 2000;
    const grid = new Float64Array(n);
    const pdf = new Float64Array(n);
    const cdf = new Float64Array(n);
    const dt = (preset.intMax - preset.min) / (n - 1);
    let area = 0;
    for (let i = 0; i < n; i++) {
      const t = preset.min + i * dt;
      grid[i] = t;
      pdf[i] = preset.pdf(t);
      area += pdf[i] * dt;
    }
    let maxPdf = 0;
    let mean = 0;
    let modeIdx = 0;
    let run = 0;
    for (let i = 0; i < n; i++) {
      pdf[i] /= area || 1;
      if (pdf[i] > maxPdf) {
        maxPdf = pdf[i];
        modeIdx = i;
      }
      mean += grid[i] * pdf[i] * dt;
      run += pdf[i] * dt;
      cdf[i] = run;
    }
    let medIdx = 0;
    for (let i = 0; i < n; i++) {
      if (cdf[i] >= 0.5) {
        medIdx = i;
        break;
      }
    }
    const visN = 201;
    const visGrid = new Float64Array(visN);
    for (let i = 0; i < visN; i++) {
      visGrid[i] = preset.min + (i / (visN - 1)) * (preset.max - preset.min);
    }
    const result: PostCache = {
      key,
      grid,
      dt,
      pdf,
      cdf,
      maxPdf,
      mean,
      median: grid[medIdx],
      mode: grid[modeIdx],
      visGrid,
    };
    postCacheMap.set(key, result);
    return result;
  }

  function quantileFromCache(cache: PostCache, qProb: number): number {
    const target = clamp(qProb, 0.001, 0.999);
    for (let i = 0; i < cache.cdf.length; i++) {
      if (cache.cdf[i] >= target) return cache.grid[i];
    }
    return cache.grid[cache.grid.length - 1];
  }

  function lossValue(theta: number, a: number, loss: LossKey, ratio: number, bandDelta: number): number {
    const diff = theta - a;
    if (loss === 'l2') return diff * diff;
    if (loss === 'l1') return Math.abs(diff);
    if (loss === '01') return Math.abs(diff) > bandDelta ? 1 : 0;
    return diff >= 0 ? ratio * diff : -diff;
  }

  function expectedLoss(cache: PostCache, a: number, loss: LossKey, ratio: number, bandDelta: number): number {
    let sum = 0;
    for (let i = 0; i < cache.grid.length; i++) {
      sum += lossValue(cache.grid[i], a, loss, ratio, bandDelta) * cache.pdf[i] * cache.dt;
    }
    return sum;
  }

  const s1State: {
    post: PostKey;
    loss: LossKey;
    a: number;
    ratio: number;
    dragging: boolean;
  } = {
    post: 'gamma',
    loss: 'l2',
    a: 2.0,
    ratio: 4.0,
    dragging: false,
  };

  let s1Layout = { x0: 44, x1: 600, topY: 32, topH: 196, botY: 274, botH: 122 };

  function syncS1SliderBounds() {
    const preset = POST_PRESETS[s1State.post];
    slBd1A.min = String(preset.min);
    slBd1A.max = String(preset.max);
    slBd1A.step = String(preset.step);
    s1State.a = clamp(s1State.a, preset.min, preset.max);
    slBd1A.value = String(s1State.a);
  }

  function computeS1Optimal(cache: PostCache): { aStar: number; name: string; riskStar: number } {
    const preset = POST_PRESETS[cache.key];
    if (s1State.loss === 'l2') {
      return {
        aStar: cache.mean,
        name: 'Mean',
        riskStar: expectedLoss(cache, cache.mean, 'l2', s1State.ratio, preset.bandDelta),
      };
    }
    if (s1State.loss === 'l1') {
      return {
        aStar: cache.median,
        name: 'Median',
        riskStar: expectedLoss(cache, cache.median, 'l1', s1State.ratio, preset.bandDelta),
      };
    }
    if (s1State.loss === '01') {
      let bestA = cache.mode;
      let bestR = Infinity;
      for (let i = 0; i < cache.visGrid.length; i++) {
        const cand = cache.visGrid[i];
        const r = expectedLoss(cache, cand, '01', s1State.ratio, preset.bandDelta);
        if (r < bestR) {
          bestR = r;
          bestA = cand;
        }
      }
      return { aStar: bestA, name: 'Mode (band)', riskStar: bestR };
    }
    const qStar = s1State.ratio / (s1State.ratio + 1);
    const aQ = quantileFromCache(cache, qStar);
    return {
      aStar: aQ,
      name: `q${Math.round(qStar * 100)}`,
      riskStar: expectedLoss(cache, aQ, 'asym', s1State.ratio, preset.bandDelta),
    };
  }

  function drawCradle() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const compact = rectW < 460;
    const cssH = compact ? 450 : 430;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const preset = POST_PRESETS[s1State.post];
    const cache = getPostCache(s1State.post);
    const opt = computeS1Optimal(cache);
    const rNow = expectedLoss(cache, s1State.a, s1State.loss, s1State.ratio, preset.bandDelta);
    const regret = Math.max(0, rNow - opt.riskStar);

    const padL = compact ? 34 : 46;
    const padR = compact ? 16 : 22;
    const topY = 30;
    const topH = compact ? 202 : 196;
    const botY = topY + topH + (compact ? 48 : 46);
    const botH = h - botY - 26;
    s1Layout = { x0: padL, x1: w - padR, topY, topH, botY, botH };

    const plotW = s1Layout.x1 - s1Layout.x0;
    const toX = (t: number) => s1Layout.x0 + ((t - preset.min) / (preset.max - preset.min)) * plotW;

    // Panel backgrounds
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(s1Layout.x0, topY, plotW, topH);
    ctx.fillRect(s1Layout.x0, botY, plotW, botH);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(s1Layout.x0, topY, plotW, topH);
    ctx.strokeRect(s1Layout.x0, botY, plotW, botH);

    // Panel headers
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Posterior Belief & Cost Cradle (${preset.label} · drag a)`, s1Layout.x0, topY - 10);
    ctx.fillText('Expected Posterior Loss R(a) = ∫ L(θ, a) p(θ | x) dθ', s1Layout.x0, botY - 10);

    // Top panel coordinates
    const baseTop = topY + topH - 22;
    const maxCurveH = topH - 44;
    const toTopY = (dens: number) => baseTop - (dens / (cache.maxPdf * 1.12)) * maxCurveH;

    // Subtle loss-weighted visual shading under the posterior curve
    const span = preset.max - preset.min;
    let maxLossVis = 1;
    if (s1State.loss === 'l2') maxLossVis = (span * 0.55) ** 2;
    else if (s1State.loss === 'l1') maxLossVis = span * 0.6;
    else if (s1State.loss === '01') maxLossVis = 1.0;
    else maxLossVis = Math.max(s1State.ratio, 1) * span * 0.48;

    const toCradleY = (lVal: number) => baseTop - clamp(lVal / maxLossVis, 0, 1) * (topH - 36);

    ctx.save();
    ctx.beginPath();
    ctx.rect(s1Layout.x0, topY, plotW, topH - 1);
    ctx.clip();

    const hlOpt = activeHl === 'optimal-action';
    const hlCradle = activeHl === 'loss-cradle';
    const hlPost = activeHl === 'posterior-weight';
    const dimS1 = hlOpt || hlCradle || hlPost;

    // Cost cradle fill (subtle translucent cradle rising from action a)
    ctx.beginPath();
    for (let i = 0; i < cache.visGrid.length; i++) {
      const t = cache.visGrid[i];
      const lv = lossValue(t, s1State.a, s1State.loss, s1State.ratio, preset.bandDelta);
      const px = toX(t);
      const py = toCradleY(lv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(toX(preset.max), baseTop);
    ctx.lineTo(toX(preset.min), baseTop);
    ctx.closePath();
    ctx.fillStyle = rgba(
      T.amber,
      hlCradle ? (T.dark ? 0.3 : 0.26) : dimS1 ? (T.dark ? 0.08 : 0.07) : T.dark ? 0.14 : 0.12,
    );
    ctx.fill();

    // Cost cradle stroke
    ctx.beginPath();
    for (let i = 0; i < cache.visGrid.length; i++) {
      const t = cache.visGrid[i];
      const lv = lossValue(t, s1State.a, s1State.loss, s1State.ratio, preset.bandDelta);
      const px = toX(t);
      const py = toCradleY(lv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlCradle) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 8.0;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlCradle ? 1 : dimS1 ? 0.42 : 0.88);
    ctx.lineWidth = hlCradle ? 3.0 : dimS1 ? 1.6 : 2.0;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Posterior curve fill & stroke
    const normArea = getNormArea(cache);
    ctx.beginPath();
    ctx.moveTo(toX(preset.min), baseTop);
    for (let i = 0; i < cache.visGrid.length; i++) {
      const t = cache.visGrid[i];
      ctx.lineTo(toX(t), toTopY(preset.pdf(t) / normArea));
    }
    ctx.lineTo(toX(preset.max), baseTop);
    ctx.closePath();
    ctx.fillStyle = rgba(
      T.blue,
      hlPost ? (T.dark ? 0.38 : 0.34) : dimS1 ? (T.dark ? 0.11 : 0.09) : T.dark ? 0.24 : 0.2,
    );
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < cache.visGrid.length; i++) {
      const t = cache.visGrid[i];
      const px = toX(t);
      const py = toTopY(preset.pdf(t) / normArea);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlPost) {
      ctx.strokeStyle = rgba(T.blue, 0.3);
      ctx.lineWidth = 8.5;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, hlPost ? 1 : dimS1 ? 0.45 : 0.96);
    ctx.lineWidth = hlPost ? 3.3 : dimS1 ? 1.9 : 2.4;
    ctx.stroke();

    // For 0-1 Band loss, highlight the hit band [a-delta, a+delta]
    if (s1State.loss === '01') {
      const bx0 = toX(s1State.a - preset.bandDelta);
      const bx1 = toX(s1State.a + preset.bandDelta);
      ctx.fillStyle = rgba(T.teal, T.dark ? 0.24 : 0.18);
      ctx.fillRect(bx0, topY + 2, bx1 - bx0, baseTop - (topY + 2));
    }

    // Subtle reference ticks for Mean / Median / Mode
    const refs: Array<{ label: string; val: number; col: RGB }> = [
      { label: 'Mo', val: cache.mode, col: T.purple },
      { label: 'Md', val: cache.median, col: T.gold },
      { label: 'μ', val: cache.mean, col: T.blue },
    ];
    for (const ref of refs) {
      const rx = toX(ref.val);
      ctx.strokeStyle = rgba(ref.col, 0.45);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(rx, baseTop);
      ctx.lineTo(rx, baseTop - 18);
      ctx.stroke();
      ctx.fillStyle = rgba(ref.col, 0.9);
      ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ref.label, rx, baseTop - 21);
    }

    // Optimal a* vertical dashed pin
    const optX = toX(opt.aStar);
    if (hlOpt) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(optX, topY + 6);
      ctx.lineTo(optX, baseTop);
      ctx.stroke();
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, hlOpt ? 1 : dimS1 ? 0.48 : 0.95);
    ctx.lineWidth = hlOpt ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.moveTo(optX, topY + 6);
    ctx.lineTo(optX, baseTop);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hlOpt) {
      ctx.fillStyle = rgba(T.teal, 0.3);
      ctx.beginPath();
      ctx.arc(optX, baseTop, 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, hlOpt ? 1 : dimS1 ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(optX, baseTop, hlOpt ? 6.5 : 5.2, 0, Math.PI * 2);
    ctx.fill();

    // User action a solid line + draggable handle
    const ax = toX(s1State.a);
    ctx.strokeStyle = rgba(T.crimson, 0.96);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ax, topY + 4);
    ctx.lineTo(ax, baseTop);
    ctx.stroke();

    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(ax, baseTop, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Bimodal valley Zero-Lies callout
    if (s1State.post === 'bimodal' && s1State.loss === 'l2') {
      const mx = toX(cache.mean);
      const my = toTopY(preset.pdf(cache.mean) / normArea);
      drawTextPill(
        ctx,
        [{ text: 'Mean sits in low-density valley!', color: rgba(T.crimson, 0.98) }],
        clamp(mx, s1Layout.x0 + 96, s1Layout.x1 - 96),
        my - 34,
        rgba(T.bg, 0.92),
        'center',
      );
    }

    ctx.restore();

    // Top-right badge
    const dec = s1State.post === 'beta' ? 3 : 2;
    drawTextPill(
      ctx,
      [
        { text: `a* (${opt.name}) = ${opt.aStar.toFixed(dec)}`, color: rgba(T.teal, 1) },
        { text: `Your a = ${s1State.a.toFixed(dec)}`, color: rgba(T.crimson, 1) },
      ],
      s1Layout.x1 - 8,
      topY + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    // Top x-axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const ticks = s1State.post === 'beta' ? [0, 0.2, 0.4, 0.6, 0.8, 1.0] : [0, 2, 4, 6, 8, 10];
    for (const tk of ticks) {
      ctx.fillText(s1State.post === 'beta' ? tk.toFixed(1) : `${tk}`, toX(tk), baseTop + 15);
    }

    // Bottom panel: Expected posterior loss curve R(a)
    const rVals = new Float64Array(cache.visGrid.length);
    let rMin = Infinity;
    let rMax = -Infinity;
    for (let i = 0; i < cache.visGrid.length; i++) {
      const rv = expectedLoss(cache, cache.visGrid[i], s1State.loss, s1State.ratio, preset.bandDelta);
      rVals[i] = rv;
      if (rv < rMin) rMin = rv;
      if (rv > rMax) rMax = rv;
    }
    const rSpan = Math.max(1e-6, rMax - rMin);
    const yLo = Math.max(0, rMin - rSpan * 0.14);
    const yHi = rMax + rSpan * 0.08;
    const baseBot = botY + botH - 12;
    const toBotY = (rv: number) => baseBot - clamp((rv - yLo) / (yHi - yLo), 0, 1) * (botH - 24);

    // Plot R(a) curve
    ctx.beginPath();
    for (let i = 0; i < cache.visGrid.length; i++) {
      const px = toX(cache.visGrid[i]);
      const py = toBotY(rVals[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, 0.94);
    ctx.lineWidth = 2.3;
    ctx.stroke();

    // Regret gap vertical line at a
    const pyNow = toBotY(rNow);
    const pyOpt = toBotY(opt.riskStar);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.teal, hlOpt ? 0.9 : 0.55);
    ctx.lineWidth = hlOpt ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.moveTo(s1Layout.x0, pyOpt);
    ctx.lineTo(s1Layout.x1, pyOpt);
    ctx.stroke();
    ctx.setLineDash([]);

    if (regret > 1e-4) {
      ctx.strokeStyle = rgba(T.crimson, 0.65);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ax, pyOpt);
      ctx.lineTo(ax, pyNow);
      ctx.stroke();
    }

    // Optimal dot & user dot
    if (hlOpt) {
      ctx.fillStyle = rgba(T.teal, 0.3);
      ctx.beginPath();
      ctx.arc(optX, pyOpt, 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(optX, pyOpt, hlOpt ? 6.6 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(ax, pyNow, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: `min R(a*) = ${opt.riskStar.toFixed(3)}`, color: rgba(T.teal, 1) },
        { text: `Regret = ${regret.toFixed(3)}`, color: rgba(T.crimson, 0.95) },
      ],
      s1Layout.x1 - 8,
      botY + 7,
      rgba(T.bg, 0.9),
      'right',
    );

    // Bottom y-axis labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    const rFmt = s1State.post === 'beta' && s1State.loss === 'l2' ? 3 : 2;
    ctx.fillText(yHi.toFixed(rFmt), s1Layout.x0 - 5, botY + 14);
    ctx.fillText(yLo.toFixed(rFmt), s1Layout.x0 - 5, baseBot + 3);
    ctx.textAlign = 'center';
    for (const tk of ticks) {
      ctx.fillText(s1State.post === 'beta' ? tk.toFixed(1) : `${tk}`, toX(tk), botY + botH + 15);
    }

    // Update controls & bridges
    valBd1A.textContent = s1State.a.toFixed(dec);
    valBd1Ratio.textContent = `${s1State.ratio.toFixed(1)} : 1`;
    slBd1Ratio.disabled = false;

    const lossName =
      s1State.loss === 'l2'
        ? 'Squared L2'
        : s1State.loss === 'l1'
          ? 'Absolute L1'
          : s1State.loss === '01'
            ? '0-1 Band'
            : `Asymmetric (${s1State.ratio.toFixed(1)}:1)`;
    bd1Readout.textContent = `${preset.label} · ${lossName} · a=${s1State.a.toFixed(dec)} · a*=${opt.aStar.toFixed(dec)} (${opt.name}) · R(a)=${rNow.toFixed(3)} · Regret=${regret.toFixed(3)}`;

    const eqRule =
      s1State.loss === 'l2'
        ? `\\hl{optimal-action}{teal}{a^*} = \\mathbb{E}[\\theta \\mid x] = ${opt.aStar.toFixed(dec)}`
        : s1State.loss === 'l1'
          ? `\\hl{optimal-action}{teal}{a^*} = \\mathrm{Median}(\\theta \\mid x) = ${opt.aStar.toFixed(dec)}`
          : s1State.loss === '01'
            ? `\\hl{optimal-action}{teal}{a^*} \\approx \\mathrm{Mode}(\\theta \\mid x) = ${opt.aStar.toFixed(dec)}`
            : `\\hl{optimal-action}{teal}{a^*} = F^{-1}\\!\\left(\\frac{${s1State.ratio.toFixed(1)}}{${(s1State.ratio + 1).toFixed(1)}}\\right) = ${opt.aStar.toFixed(dec)}`;
    bd1Eq.innerHTML = renderInlineMath(
      `\\hl{posterior-weight}{blue}{${preset.formula}}:\\quad ${eqRule}, \\qquad R(a) - R(a^*) = ${regret.toFixed(3)}`,
    );
  }

  // Helper to return normalization factor consistently with cache
  const normAreaCache = new Map<PostKey, number>();
  function getNormArea(cache: PostCache): number {
    const existing = normAreaCache.get(cache.key);
    if (existing !== undefined) return existing;
    const preset = POST_PRESETS[cache.key];
    let area = 0;
    for (let i = 0; i < cache.grid.length; i++) area += preset.pdf(cache.grid[i]) * cache.dt;
    const val = area || 1;
    normAreaCache.set(cache.key, val);
    return val;
  }

  function pointerToS1Action(ev: PointerEvent): number {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const preset = POST_PRESETS[s1State.post];
    const frac = clamp((px - s1Layout.x0) / Math.max(1, s1Layout.x1 - s1Layout.x0), 0, 1);
    return preset.min + frac * (preset.max - preset.min);
  }

  const onS1Down = (ev: PointerEvent) => {
    s1State.dragging = true;
    s1Canvas.setPointerCapture?.(ev.pointerId);
    s1State.a = pointerToS1Action(ev);
    slBd1A.value = String(s1State.a);
    drawCradle();
  };
  const onS1Move = (ev: PointerEvent) => {
    if (!s1State.dragging) return;
    s1State.a = pointerToS1Action(ev);
    slBd1A.value = String(s1State.a);
    drawCradle();
  };
  const onS1Up = () => {
    s1State.dragging = false;
  };
  s1Canvas.style.cursor = 'ew-resize';
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerup', onS1Up);
  s1Canvas.addEventListener('pointercancel', onS1Up);

  bd1PostBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bd1PostBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.post = (btn.dataset.post as PostKey) ?? 'gamma';
      s1State.a = s1State.post === 'beta' ? 0.14 : s1State.post === 'bimodal' ? 3.8 : 2.0;
      syncS1SliderBounds();
      drawCradle();
    });
  });

  bd1LossBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bd1LossBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.loss = (btn.dataset.loss as LossKey) ?? 'l2';
      drawCradle();
    });
  });

  btnBd1Snap.addEventListener('click', () => {
    const cache = getPostCache(s1State.post);
    const opt = computeS1Optimal(cache);
    s1State.a = opt.aStar;
    slBd1A.value = String(s1State.a);
    drawCradle();
  });

  slBd1A.addEventListener('input', () => {
    s1State.a = Number(slBd1A.value);
    drawCradle();
  });

  slBd1Ratio.addEventListener('input', () => {
    s1State.ratio = Number(slBd1Ratio.value);
    if (s1State.loss !== 'asym') {
      s1State.loss = 'asym';
      bd1LossBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.loss === 'asym' ? 'true' : 'false'));
    }
    drawCradle();
  });

  // =========================================================================
  // Stage 02 — Asymmetric Cost Matrix & Optimal ROC Threshold
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-bd-matrix');
  const bd2PresetBtns = qa<HTMLButtonElement>('.bd2-preset');
  const slBd2Q = q<HTMLInputElement>('#sl-bd2-q');
  const slBd2Ratio = q<HTMLInputElement>('#sl-bd2-ratio');
  const valBd2Q = q<HTMLElement>('#val-bd2-q');
  const valBd2Ratio = q<HTMLElement>('#val-bd2-ratio');
  const bd2Readout = q<HTMLElement>('#bd2-readout');
  const bd2Eq = q<HTMLElement>('#bd2-eq');

  type SceneKey = 'medical' | 'evacuate' | 'spam' | 'triage';

  interface ScenePreset {
    label: string;
    actLabel: string;
    waitLabel: string;
    eventLabel: string;
    noEventLabel: string;
    cFp: number;
    cFn: number;
    q: number;
    hasWatch: boolean;
    w0Frac?: number;
    w1Frac?: number;
  }

  const SCENES: Record<SceneKey, ScenePreset> = {
    medical: {
      label: 'Medical Screening',
      actLabel: 'Treat',
      waitLabel: 'Discharge',
      eventLabel: 'Sick',
      noEventLabel: 'Healthy',
      cFp: 1,
      cFn: 9,
      q: 0.15,
      hasWatch: false,
    },
    evacuate: {
      label: 'Storm Evacuation',
      actLabel: 'Evacuate',
      waitLabel: 'Stay',
      eventLabel: 'Storm',
      noEventLabel: 'Clear',
      cFp: 3,
      cFn: 12,
      q: 0.28,
      hasWatch: false,
    },
    spam: {
      label: 'Spam Filter',
      actLabel: 'Flag',
      waitLabel: 'Pass',
      eventLabel: 'Spam',
      noEventLabel: 'Real',
      cFp: 4,
      cFn: 1,
      q: 0.55,
      hasWatch: false,
    },
    triage: {
      label: '3-Action Triage',
      actLabel: 'Treat',
      waitLabel: 'Wait',
      eventLabel: 'Sick',
      noEventLabel: 'Healthy',
      cFp: 1,
      cFn: 9,
      q: 0.15,
      hasWatch: true,
      w0Frac: 0.35,
      w1Frac: 0.25,
    },
  };

  const s2State: {
    scene: SceneKey;
    q: number;
    ratio: number;
    dragging: boolean;
  } = {
    scene: 'medical',
    q: 0.15,
    ratio: 9.0,
    dragging: false,
  };

  let s2RightPlot = { x0: 360, x1: 600, y0: 40, y1: 280 };

  function getS2Costs() {
    const sc = SCENES[s2State.scene];
    const cFp = sc.cFp;
    const cFn = sc.cFp * s2State.ratio;
    const cW0 = sc.hasWatch ? cFp * (sc.w0Frac ?? 0.35) : 0;
    const cW1 = sc.hasWatch ? cFn * (sc.w1Frac ?? 0.25) : 0;
    return { sc, cFp, cFn, cW0, cW1 };
  }

  function drawMatrix() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 345;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { sc, cFp, cFn, cW0, cW1 } = getS2Costs();
    const qNow = s2State.q;

    const rAct = (qVal: number) => (1 - qVal) * cFp;
    const rWait = (qVal: number) => qVal * cFn;
    const rWatch = (qVal: number) => (1 - qVal) * cW0 + qVal * cW1;

    const tStar = cFp / (cFp + cFn);
    let t1 = tStar;
    let t2 = tStar;
    let hasMiddle = false;
    if (sc.hasWatch) {
      t1 = cW0 / (cW0 + (cFn - cW1));
      t2 = (cFp - cW0) / ((cFp - cW0) + cW1);
      hasMiddle = t1 < t2 && t1 > 0 && t2 < 1;
    }

    const actions = [
      { name: sc.actLabel, cost: rAct(qNow), col: T.crimson },
      ...(sc.hasWatch ? [{ name: 'Watch', cost: rWatch(qNow), col: T.amber }] : []),
      { name: sc.waitLabel, cost: rWait(qNow), col: T.blue },
    ];
    let bestAct = actions[0];
    for (const a of actions) {
      if (a.cost < bestAct.cost) bestAct = a;
    }

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 244 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.45), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Cost matrix + Expected cost bars
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Cost Matrix (${sc.label})`, lBox.x, lBox.y - 10);

    // Table geometry
    const tx = lBox.x + 12;
    const ty = lBox.y + 14;
    const tw = lBox.w - 24;
    const col0 = Math.floor(tw * 0.36);
    const colW = Math.floor((tw - col0) / 2);
    const rowH = sc.hasWatch ? 27 : 32;

    // Header row
    ctx.fillStyle = rgba(T.card, 0.92);
    ctx.fillRect(tx, ty, tw, 24);
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.strokeRect(tx, ty, tw, 24);
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Action', tx + 8, ty + 15);
    ctx.textAlign = 'center';
    ctx.fillText(sc.noEventLabel, tx + col0 + colW / 2, ty + 15);
    ctx.fillText(sc.eventLabel, tx + col0 + colW * 1.5, ty + 15);

    const matrixRows = [
      { label: sc.actLabel, c0: cFp.toFixed(1), c1: '0.0', col: T.crimson, win: bestAct.name === sc.actLabel },
      ...(sc.hasWatch
        ? [{ label: 'Watch', c0: cW0.toFixed(2), c1: cW1.toFixed(2), col: T.amber, win: bestAct.name === 'Watch' }]
        : []),
      { label: sc.waitLabel, c0: '0.0', c1: cFn.toFixed(1), col: T.blue, win: bestAct.name === sc.waitLabel },
    ];

    const hlThr = activeHl === 'optimal-threshold';
    const hlRatio = activeHl === 'cost-ratio';

    matrixRows.forEach((row, idx) => {
      const ry = ty + 24 + idx * rowH;
      ctx.fillStyle = row.win ? rgba(row.col, T.dark ? 0.22 : 0.12) : rgba(T.card, 0.6);
      ctx.fillRect(tx, ry, tw, rowH);
      ctx.strokeStyle = row.win ? rgba(row.col, 0.78) : rgba(T.border, 0.85);
      ctx.lineWidth = row.win ? 1.6 : 1;
      ctx.strokeRect(tx, ry, tw, rowH);

      if (hlRatio && idx === 0) {
        ctx.fillStyle = rgba(T.crimson, T.dark ? 0.34 : 0.22);
        ctx.fillRect(tx + col0, ry, colW, rowH);
        ctx.strokeStyle = rgba(T.crimson, 0.96);
        ctx.lineWidth = 2.0;
        ctx.strokeRect(tx + col0 + 1, ry + 1, colW - 2, rowH - 2);
      }
      if (hlRatio && idx === matrixRows.length - 1) {
        ctx.fillStyle = rgba(T.blue, T.dark ? 0.3 : 0.18);
        ctx.fillRect(tx + col0 + colW, ry, tw - col0 - colW, rowH);
        ctx.strokeStyle = rgba(T.blue, 0.96);
        ctx.lineWidth = 2.0;
        ctx.strokeRect(tx + col0 + colW + 1, ry + 1, tw - col0 - colW - 2, rowH - 2);
      }

      ctx.fillStyle = rgba(row.col, 0.96);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.win ? `✓ ${row.label}` : row.label, tx + 8, ry + rowH / 2 + 4);

      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(row.c0, tx + col0 + colW / 2, ry + rowH / 2 + 4);
      ctx.fillText(row.c1, tx + col0 + colW * 1.5, ry + rowH / 2 + 4);
    });

    // Expected cost bars at current q
    const barTop = ty + 24 + matrixRows.length * rowH + 26;
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Expected Cost at q = ${qNow.toFixed(2)}`, tx, barTop - 8);

    const maxBarCost = Math.max(cFp, cFn, 1);
    const barAreaW = tw - 110;
    actions.forEach((act, idx) => {
      const by = barTop + idx * (sc.hasWatch ? 24 : 28);
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(act.name, tx, by + 13);

      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fillRect(tx + 64, by + 3, barAreaW, 13);
      ctx.fillStyle = rgba(act.col, act === bestAct ? 0.96 : 0.45);
      ctx.fillRect(tx + 64, by + 3, clamp((act.cost / maxBarCost) * barAreaW, 2, barAreaW), 13);

      ctx.fillStyle = act === bestAct ? rgba(act.col, 1) : rgba(T.muted, 1);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(act.cost.toFixed(2), tx + tw, by + 13);
    });

    // Winner banner at bottom of left panel
    const bannerY = lBox.y + lBox.h - 32;
    ctx.fillStyle = rgba(bestAct.col, T.dark ? 0.2 : 0.12);
    ctx.fillRect(tx, bannerY, tw, 22);
    ctx.fillStyle = rgba(bestAct.col, 1);
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Optimal Action: ${bestAct.name} (E[cost] = ${bestAct.cost.toFixed(2)})`, tx + tw / 2, bannerY + 14.5);

    // Right panel: Expected cost lines vs q
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Expected Cost vs. Posterior q (drag q)', rBox.x, rBox.y - 10);

    const x0 = rBox.x + 34;
    const x1 = rBox.x + rBox.w - 16;
    const y0 = rBox.y + 18;
    const y1 = rBox.y + rBox.h - 26;
    s2RightPlot = { x0, x1, y0, y1 };

    const yMax = Math.max(cFp, cFn) * 1.06;
    const toRX = (qv: number) => x0 + qv * (x1 - x0);
    const toRY = (cv: number) => y1 - clamp(cv / yMax, 0, 1) * (y1 - y0);

    // Light winning-region shading under optimal envelope
    if (hasMiddle) {
      ctx.fillStyle = rgba(T.blue, 0.08);
      ctx.fillRect(toRX(0), y0, toRX(t1) - toRX(0), y1 - y0);
      ctx.fillStyle = rgba(T.amber, 0.1);
      ctx.fillRect(toRX(t1), y0, toRX(t2) - toRX(t1), y1 - y0);
      ctx.fillStyle = rgba(T.crimson, 0.08);
      ctx.fillRect(toRX(t2), y0, toRX(1) - toRX(t2), y1 - y0);
    } else {
      ctx.fillStyle = rgba(T.blue, 0.08);
      ctx.fillRect(toRX(0), y0, toRX(tStar) - toRX(0), y1 - y0);
      ctx.fillStyle = rgba(T.crimson, 0.08);
      ctx.fillRect(toRX(tStar), y0, toRX(1) - toRX(tStar), y1 - y0);
    }

    // Optimal lower envelope highlight
    ctx.strokeStyle = rgba(T.teal, hlThr ? 0.68 : hlRatio ? 0.24 : 0.45);
    ctx.lineWidth = hlThr ? 11 : 7;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const qv = i / 100;
      const env = sc.hasWatch ? Math.min(rAct(qv), rWatch(qv), rWait(qv)) : Math.min(rAct(qv), rWait(qv));
      if (i === 0) ctx.moveTo(toRX(qv), toRY(env));
      else ctx.lineTo(toRX(qv), toRY(env));
    }
    ctx.stroke();

    // Action cost lines
    ctx.lineWidth = hlRatio ? 3.0 : hlThr ? 1.8 : 2.2;
    ctx.strokeStyle = rgba(T.crimson, hlThr ? 0.55 : 0.95);
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(cFp));
    ctx.lineTo(toRX(1), toRY(0));
    ctx.stroke();

    ctx.strokeStyle = rgba(T.blue, hlThr ? 0.55 : 0.95);
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(0));
    ctx.lineTo(toRX(1), toRY(cFn));
    ctx.stroke();

    if (sc.hasWatch) {
      ctx.strokeStyle = rgba(T.amber, hlThr || hlRatio ? 0.48 : 0.95);
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(cW0));
      ctx.lineTo(toRX(1), toRY(cW1));
      ctx.stroke();
    }

    if (hlRatio) {
      ctx.fillStyle = rgba(T.crimson, 0.3);
      ctx.beginPath();
      ctx.arc(toRX(0), toRY(cFp), 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.beginPath();
      ctx.arc(toRX(0), toRY(cFp), 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = rgba(T.blue, 0.3);
      ctx.beginPath();
      ctx.arc(toRX(1), toRY(cFn), 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.beginPath();
      ctx.arc(toRX(1), toRY(cFn), 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Optimal threshold dashed line(s)
    const thrList = hasMiddle ? [t1, t2] : [tStar];
    if (hlThr) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 9.0;
      for (const thr of thrList) {
        const txPos = toRX(thr);
        ctx.beginPath();
        ctx.moveTo(txPos, y0);
        ctx.lineTo(txPos, y1);
        ctx.stroke();
      }
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, hlRatio ? 0.5 : 0.98);
    ctx.lineWidth = hlThr ? 3.0 : 1.9;
    for (const thr of thrList) {
      const txPos = toRX(thr);
      ctx.beginPath();
      ctx.moveTo(txPos, y0);
      ctx.lineTo(txPos, y1);
      ctx.stroke();
      const hitCost = hasMiddle && thr === t1 ? rWait(thr) : rAct(thr);
      if (hlThr) {
        ctx.fillStyle = rgba(T.teal, 0.32);
        ctx.beginPath();
        ctx.arc(txPos, toRY(hitCost), 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.beginPath();
      ctx.arc(txPos, toRY(hitCost), hlThr ? 6.0 : 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.setLineDash([]);

    // Current draggable posterior cursor q
    const qx = toRX(qNow);
    ctx.strokeStyle = rgba(T.fg, 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(qx, y0);
    ctx.lineTo(qx, y1);
    ctx.stroke();

    for (const act of actions) {
      ctx.fillStyle = rgba(act.col, 1);
      ctx.beginPath();
      ctx.arc(qx, toRY(act.cost), act === bestAct ? 5.6 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const qv of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(qv.toFixed(2), toRX(qv), y1 + 15);
    ctx.textAlign = 'right';
    ctx.fillText(yMax.toFixed(1), x0 - 5, y0 + 6);
    ctx.fillText((yMax * 0.5).toFixed(1), x0 - 5, (y0 + y1) / 2 + 4);
    ctx.fillText('0.0', x0 - 5, y1 + 4);

    // Threshold callout pill
    const pillLines = hasMiddle
      ? [
          { text: `t₁* = ${t1.toFixed(3)} (Wait→Watch)`, color: rgba(T.teal, 1) },
          { text: `t₂* = ${t2.toFixed(3)} (Watch→Treat)`, color: rgba(T.teal, 1) },
        ]
      : [
          { text: `t* = ${tStar.toFixed(3)}`, color: rgba(T.teal, 1) },
          { text: `Act when q ≥ ${tStar.toFixed(3)}`, color: rgba(T.muted, 1) },
        ];
    drawTextPill(ctx, pillLines, x1 - 4, y0 + 2, rgba(T.bg, 0.9), 'right');

    // Sync sliders & readouts
    valBd2Q.textContent = qNow.toFixed(2);
    valBd2Ratio.textContent = `${s2State.ratio.toFixed(s2State.ratio % 1 === 0 ? 1 : 2)} : 1`;

    if (hasMiddle) {
      bd2Readout.textContent = `q=${qNow.toFixed(2)} · Winner: ${bestAct.name} (cost ${bestAct.cost.toFixed(2)}) · t₁*=${t1.toFixed(3)}, t₂*=${t2.toFixed(3)}`;
      bd2Eq.innerHTML = renderInlineMath(
        `\\hl{optimal-threshold}{teal}{t_1^*} = ${t1.toFixed(3)}, \\quad \\hl{optimal-threshold}{teal}{t_2^*} = ${t2.toFixed(3)} \\implies \\text{at } q = ${qNow.toFixed(2)},\\; \\textbf{${bestAct.name}} \\text{ minimizes cost } (${bestAct.cost.toFixed(2)})`,
      );
    } else {
      bd2Readout.textContent = `q=${qNow.toFixed(2)} · Winner: ${bestAct.name} (cost ${bestAct.cost.toFixed(2)}) · t*=${tStar.toFixed(3)} · c_FN/c_FP=${s2State.ratio.toFixed(2)}`;
      bd2Eq.innerHTML = renderInlineMath(
        `\\hl{optimal-threshold}{teal}{t^*} = \\frac{${cFp.toFixed(1)}}{${cFp.toFixed(1)} + ${cFn.toFixed(1)}} = ${tStar.toFixed(3)}, \\qquad R_{\\mathrm{Act}}(${qNow.toFixed(2)}) = ${rAct(qNow).toFixed(2)}, \\quad R_{\\mathrm{Wait}}(${qNow.toFixed(2)}) = ${rWait(qNow).toFixed(2)}`,
      );
    }
  }

  function pointerToS2Q(ev: PointerEvent): number {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    return clamp((px - s2RightPlot.x0) / Math.max(1, s2RightPlot.x1 - s2RightPlot.x0), 0.01, 0.99);
  }

  const onS2Down = (ev: PointerEvent) => {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    if (px < s2RightPlot.x0 - 14) return;
    s2State.dragging = true;
    s2Canvas.setPointerCapture?.(ev.pointerId);
    s2State.q = pointerToS2Q(ev);
    slBd2Q.value = s2State.q.toFixed(2);
    drawMatrix();
  };
  const onS2Move = (ev: PointerEvent) => {
    if (!s2State.dragging) return;
    s2State.q = pointerToS2Q(ev);
    slBd2Q.value = s2State.q.toFixed(2);
    drawMatrix();
  };
  const onS2Up = () => {
    s2State.dragging = false;
  };
  s2Canvas.style.cursor = 'ew-resize';
  s2Canvas.addEventListener('pointerdown', onS2Down);
  s2Canvas.addEventListener('pointermove', onS2Move);
  s2Canvas.addEventListener('pointerup', onS2Up);
  s2Canvas.addEventListener('pointercancel', onS2Up);

  bd2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bd2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const key = (btn.dataset.scene as SceneKey) ?? 'medical';
      const sc = SCENES[key];
      s2State.scene = key;
      s2State.ratio = sc.cFn / sc.cFp;
      s2State.q = sc.q;
      slBd2Ratio.value = String(s2State.ratio);
      slBd2Q.value = s2State.q.toFixed(2);
      drawMatrix();
    });
  });

  slBd2Q.addEventListener('input', () => {
    s2State.q = Number(slBd2Q.value);
    drawMatrix();
  });

  slBd2Ratio.addEventListener('input', () => {
    s2State.ratio = Number(slBd2Ratio.value);
    drawMatrix();
  });

  // =========================================================================
  // Stage 03 — Bayes Risk vs. Minimax & James-Stein Admissibility
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-bd-risk');
  const bd3PresetBtns = qa<HTMLButtonElement>('.bd3-preset');
  const slBd3D = q<HTMLInputElement>('#sl-bd3-d');
  const slBd3Tau = q<HTMLInputElement>('#sl-bd3-tau');
  const slBd3Norm = q<HTMLInputElement>('#sl-bd3-norm');
  const valBd3D = q<HTMLElement>('#val-bd3-d');
  const valBd3Tau = q<HTMLElement>('#val-bd3-tau');
  const valBd3Norm = q<HTMLElement>('#val-bd3-norm');
  const bd3Readout = q<HTMLElement>('#bd3-readout');
  const bd3Eq = q<HTMLElement>('#bd3-eq');

  const s3State = { d: 6, tau: 1.5, norm: 1.5, dragging: false };
  let s3LeftPlot = { x0: 42, x1: 360, y0: 40, y1: 280 };

  function drawRisk() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { d, tau, norm } = s3State;
    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 252 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Risk curves across true ||theta|| in [0, 6]
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Risk R(θ, δ) Across True ‖θ‖ (d = ${d} · drag)`, lBox.x, lBox.y - 10);

    const x0 = lBox.x + 34;
    const x1 = lBox.x + lBox.w - 14;
    const y0 = lBox.y + 18;
    const y1 = lBox.y + lBox.h - 26;
    s3LeftPlot = { x0, x1, y0, y1 };

    const maxNorm = 6.0;
    const yMax = Math.max(d * 1.32, 3.2);
    const toLX = (nt: number) => x0 + (nt / maxNorm) * (x1 - x0);
    const toLY = (rv: number) => y1 - clamp(rv / yMax, 0, 1) * (y1 - y0);

    const hlPrior = activeHl === 'prior-weight';
    const hlJsGain = activeHl === 'js-shrinkage-gain';
    const dimS3 = hlPrior || hlJsGain;

    // Subtle shaded prior belief density band along bottom of chart: theta_i ~ N(0, tau^2)
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();

    ctx.beginPath();
    ctx.moveTo(toLX(0), y1);
    for (let i = 0; i <= 120; i++) {
      const nt = (i / 120) * maxNorm;
      const wPrior = Math.exp(-0.5 * (nt / Math.max(0.2, tau)) ** 2);
      ctx.lineTo(toLX(nt), y1 - wPrior * (y1 - y0) * 0.22);
    }
    ctx.lineTo(toLX(maxNorm), y1);
    ctx.closePath();
    ctx.fillStyle = rgba(
      T.purple,
      hlPrior ? (T.dark ? 0.42 : 0.3) : dimS3 ? (T.dark ? 0.08 : 0.06) : T.dark ? 0.2 : 0.14,
    );
    ctx.fill();

    if (hlPrior) {
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const nt = (i / 120) * maxNorm;
        const wPrior = Math.exp(-0.5 * (nt / Math.max(0.2, tau)) ** 2);
        const px = toLX(nt);
        const py = y1 - wPrior * (y1 - y0) * 0.22;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.strokeStyle = rgba(T.purple, 0.96);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // James-Stein risk savings band below MLE ceiling when highlighted
    if (hlJsGain && d >= 3) {
      ctx.beginPath();
      ctx.moveTo(toLX(0), toLY(d));
      ctx.lineTo(toLX(maxNorm), toLY(d));
      for (let i = 120; i >= 0; i--) {
        const nt = (i / 120) * maxNorm;
        ctx.lineTo(toLX(nt), toLY(jsRisk(d, nt)));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, T.dark ? 0.26 : 0.18);
      ctx.fill();
    }

    // MLE constant line
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, hlPrior ? 0.45 : hlJsGain ? 0.78 : 0.92);
    ctx.lineWidth = hlJsGain ? 2.2 : 2.0;
    ctx.beginPath();
    ctx.moveTo(toLX(0), toLY(d));
    ctx.lineTo(toLX(maxNorm), toLY(d));
    ctx.stroke();
    ctx.setLineDash([]);

    // Conjugate Bayes parabola
    ctx.strokeStyle = rgba(T.blue, hlPrior ? 0.55 : hlJsGain ? 0.35 : 0.94);
    ctx.lineWidth = hlJsGain ? 1.7 : 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const nt = (i / 120) * maxNorm;
      const rv = bayesShrinkRisk(d, tau, nt);
      if (i === 0) ctx.moveTo(toLX(nt), toLY(rv));
      else ctx.lineTo(toLX(nt), toLY(rv));
    }
    ctx.stroke();

    // James-Stein curve (strictly below MLE for d >= 3)
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const nt = (i / 120) * maxNorm;
      const rv = jsRisk(d, nt);
      if (i === 0) ctx.moveTo(toLX(nt), toLY(rv));
      else ctx.lineTo(toLX(nt), toLY(rv));
    }
    if (hlJsGain) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlPrior ? 0.45 : 0.98);
    ctx.lineWidth = hlJsGain ? 3.4 : 2.5;
    ctx.stroke();

    // Vertical cursor at true norm ||theta||
    const nx = toLX(norm);
    const rMleNow = d;
    const rJsNow = jsRisk(d, norm);
    const rBNow = bayesShrinkRisk(d, tau, norm);

    if (hlJsGain && d >= 3) {
      ctx.strokeStyle = rgba(T.teal, 0.9);
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(nx, toLY(rMleNow));
      ctx.lineTo(nx, toLY(rJsNow));
      ctx.stroke();
    }

    ctx.strokeStyle = rgba(T.fg, 0.65);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(nx, y0);
    ctx.lineTo(nx, y1);
    ctx.stroke();

    const dots = [
      { rv: rMleNow, col: T.amber },
      { rv: rBNow, col: T.blue },
      { rv: rJsNow, col: T.teal },
    ];
    for (const dt of dots) {
      if (dt.rv > yMax * 1.02) continue;
      ctx.fillStyle = rgba(dt.col, 1);
      ctx.beginPath();
      ctx.arc(nx, toLY(dt.rv), 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.restore();

    // Left panel axes
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const nt of [0, 1.5, 3, 4.5, 6]) ctx.fillText(nt.toFixed(1), toLX(nt), y1 + 15);
    ctx.textAlign = 'right';
    ctx.fillText(yMax.toFixed(1), x0 - 5, y0 + 6);
    ctx.fillText(d.toFixed(1), x0 - 5, toLY(d) + 4);
    ctx.fillText('0.0', x0 - 5, y1 + 4);

    // Admissibility pill on left chart
    drawTextPill(
      ctx,
      [
        d >= 3
          ? { text: `d=${d} ≥ 3: MLE inadmissible`, color: rgba(T.teal, 1) }
          : { text: `d=${d} < 3: MLE admissible`, color: rgba(T.amber, 1) },
      ],
      x0 + 6,
      y0 + 2,
      rgba(T.bg, 0.9),
    );

    // Right panel: Integrated Bayes Risk vs Minimax Risk
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Bayes Risk (τ = ${tau.toFixed(1)}) vs. Minimax`, rBox.x, rBox.y - 10);

    const brMle = d;
    const brJs = d >= 3 ? d - (d - 2) / (tau * tau + 1) : d;
    const brBayes = (d * tau * tau) / (tau * tau + 1);

    const bx = rBox.x + 12;
    const bw = rBox.w - 24;
    const maxBr = Math.max(d * 1.08, 2);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Integrated Bayes Risk r(π, δ)', bx, rBox.y + 22);

    const brRows = [
      { label: 'MLE', val: brMle, col: T.amber, note: `max=${d.toFixed(1)}` },
      { label: 'J–S', val: brJs, col: T.teal, note: `max=${d.toFixed(1)}` },
      { label: 'Bayes', val: brBayes, col: T.blue, note: 'max=∞' },
    ];
    const barW = Math.max(40, bw - 106);
    brRows.forEach((row, idx) => {
      const ry = rBox.y + 34 + idx * 29;
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, bx, ry + 13);

      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fillRect(bx + 44, ry + 3, barW, 13);
      ctx.fillStyle = rgba(row.col, hlJsGain && idx !== 1 ? 0.42 : 0.92);
      ctx.fillRect(bx + 44, ry + 3, clamp((row.val / maxBr) * barW, 2, barW), 13);
      if (hlJsGain && idx === 1) {
        ctx.strokeStyle = rgba(T.teal, 0.96);
        ctx.lineWidth = 2.0;
        ctx.strokeRect(bx + 43, ry + 2, clamp((row.val / maxBr) * barW, 2, barW) + 2, 15);
      }

      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.val.toFixed(2), bx + bw, ry + 13);
    });

    // At current ||theta|| risk summary card
    const cardY = rBox.y + 132;
    const cardH = rBox.h - 144;
    ctx.fillStyle = rgba(T.card, 0.85);
    ctx.fillRect(bx, cardY, bw, Math.max(66, cardH));
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.strokeRect(bx, cardY, bw, Math.max(66, cardH));

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`At true ‖θ‖ = ${norm.toFixed(1)}`, bx + 8, cardY + 16);

    const lines = [
      { txt: `MLE   : ${rMleNow.toFixed(3)}  (minimax)`, col: T.amber },
      { txt: `J–S   : ${rJsNow.toFixed(3)}  (${d >= 3 ? `saves ${(d - rJsNow).toFixed(2)}` : '= MLE'})`, col: T.teal },
      { txt: `Bayes : ${rBNow.toFixed(3)}  (sup = ∞)`, col: T.blue },
    ];
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    lines.forEach((ln, idx) => {
      ctx.fillStyle = rgba(ln.col, 0.98);
      ctx.fillText(ln.txt, bx + 8, cardY + 34 + idx * 16);
    });

    // Sync sliders & bridges
    valBd3D.textContent = `${d}`;
    valBd3Tau.textContent = tau.toFixed(1);
    valBd3Norm.textContent = norm.toFixed(1);
    bd3Readout.textContent = `d=${d} · τ=${tau.toFixed(1)} · ‖θ‖=${norm.toFixed(1)} · R(MLE)=${rMleNow.toFixed(2)}, R(JS)=${rJsNow.toFixed(2)}, R(Bayes)=${rBNow.toFixed(2)} · BayesRisk: MLE=${brMle.toFixed(2)}, JS=${brJs.toFixed(2)}, Bayes=${brBayes.toFixed(2)}`;
    bd3Eq.innerHTML = renderInlineMath(
      `d = ${d},\\; \\hl{prior-weight}{purple}{\\tau = ${tau.toFixed(1)}}:\\quad r(\\pi, \\delta_{\\mathrm{MLE}}) = ${brMle.toFixed(2)}, \\quad r(\\pi, \\delta_{\\mathrm{JS}}) = ${brJs.toFixed(2)}, \\quad r(\\pi, \\delta_\\tau) = ${brBayes.toFixed(2)}`,
    );
  }

  function pointerToS3Norm(ev: PointerEvent): number {
    const rect = s3Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    return clamp(((px - s3LeftPlot.x0) / Math.max(1, s3LeftPlot.x1 - s3LeftPlot.x0)) * 6.0, 0, 6.0);
  }

  const onS3Down = (ev: PointerEvent) => {
    const rect = s3Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    if (px > s3LeftPlot.x1 + 14) return;
    s3State.dragging = true;
    s3Canvas.setPointerCapture?.(ev.pointerId);
    s3State.norm = Math.round(pointerToS3Norm(ev) * 10) / 10;
    slBd3Norm.value = s3State.norm.toFixed(1);
    drawRisk();
  };
  const onS3Move = (ev: PointerEvent) => {
    if (!s3State.dragging) return;
    s3State.norm = Math.round(pointerToS3Norm(ev) * 10) / 10;
    slBd3Norm.value = s3State.norm.toFixed(1);
    drawRisk();
  };
  const onS3Up = () => {
    s3State.dragging = false;
  };
  s3Canvas.style.cursor = 'ew-resize';
  s3Canvas.addEventListener('pointerdown', onS3Down);
  s3Canvas.addEventListener('pointermove', onS3Move);
  s3Canvas.addEventListener('pointerup', onS3Up);
  s3Canvas.addEventListener('pointercancel', onS3Up);

  bd3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bd3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.d = Number(btn.dataset.d);
      slBd3D.value = String(s3State.d);
      drawRisk();
    });
  });

  slBd3D.addEventListener('input', () => {
    s3State.d = Number(slBd3D.value);
    bd3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.d) === s3State.d ? 'true' : 'false'));
    drawRisk();
  });

  slBd3Tau.addEventListener('input', () => {
    s3State.tau = Number(slBd3Tau.value);
    drawRisk();
  });

  slBd3Norm.addEventListener('input', () => {
    s3State.norm = Number(slBd3Norm.value);
    drawRisk();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-bd1-post').style.background = rgba(T.blue, 0.9);
    q('#sw-bd1-cradle').style.background = rgba(T.amber, 0.9);
    q('#sw-bd1-opt').style.background = rgba(T.teal, 0.95);
    q('#sw-bd1-act').style.background = rgba(T.crimson, 0.95);

    q('#sw-bd2-act').style.background = rgba(T.crimson, 0.95);
    q('#sw-bd2-wait').style.background = rgba(T.blue, 0.95);
    q('#sw-bd2-watch').style.background = rgba(T.amber, 0.95);
    q('#sw-bd2-thr').style.background = rgba(T.teal, 0.95);

    q('#sw-bd3-mle').style.background = rgba(T.amber, 0.95);
    q('#sw-bd3-js').style.background = rgba(T.teal, 0.95);
    q('#sw-bd3-bayes').style.background = rgba(T.blue, 0.95);
    q('#sw-bd3-prior').style.background = rgba(T.purple, 0.72);
  }

  function redrawAll() {
    syncSwatches();
    drawCradle();
    drawMatrix();
    drawRisk();
  }

  syncS1SliderBounds();
  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawCradle();
    drawMatrix();
    drawRisk();
  });
  let lastW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([s1Canvas, s2Canvas, s3Canvas], () => {
    const nextW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerup', onS1Up);
    s1Canvas.removeEventListener('pointercancel', onS1Up);

    s2Canvas.removeEventListener('pointerdown', onS2Down);
    s2Canvas.removeEventListener('pointermove', onS2Move);
    s2Canvas.removeEventListener('pointerup', onS2Up);
    s2Canvas.removeEventListener('pointercancel', onS2Up);

    s3Canvas.removeEventListener('pointerdown', onS3Down);
    s3Canvas.removeEventListener('pointermove', onS3Move);
    s3Canvas.removeEventListener('pointerup', onS3Up);
    s3Canvas.removeEventListener('pointercancel', onS3Up);

    offMathHl();
    offTheme();
    offResize();
  };
}
