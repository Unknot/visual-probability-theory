import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import { type MathHighlightDef, wireCodeDrawers, wireMathHighlights, wireQuizCards } from '../../../src/components/VizStage';

const ST_PATHS = 5;
const ST_PATH_LEN = 120;
const ST_TRIALS = 900;
const EVT_TRIALS = 2500;
const MUL_TRIALS = 2500;
const ERG_PATHS = 6;
const ERG_N = 400;

type StablePreset = 'normal' | 'pareto' | 'cauchy' | 'levy' | 'custom';
type EvtMode = 'gumbel' | 'frechet' | 'weibull' | 'logistic';
type MulPreset = 'trap' | 'fair' | 'grow';

const PARETO_15_SCALE = Math.pow(2 * Math.sqrt(Math.PI) * Math.SQRT1_2, 1 / 1.5); // ~1.8453

const MUL_CFGS: Record<MulPreset, { lo: number; hi: number; label: string }> = {
  trap: { lo: 0.7, hi: 1.4, label: '0.7× / 1.4×' },
  fair: { lo: Math.exp(-0.2), hi: Math.exp(0.2), label: 'e⁻⁰·² / e⁺⁰·²' },
  grow: { lo: 0.9, hi: 1.15, label: '0.9× / 1.15×' },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'Cauchy has $\\alpha = 1$, so $S_n / n \\stackrel{d}{=} X_1$ never shrinks to a spike! Dividing by only $\\sqrt{n}$ leaves an extra factor of $n / \\sqrt{n} = \\sqrt{n} = 10$ pushing draws off the chart.',
  c: 'Power-law upper tails $\\mathbb{P}(X > x) = x^{-2}$ fall into the Fréchet domain with $\\xi = 1/\\alpha = 1/2$, and subtracting two independent standard Gumbels gives exact $G_1 - G_2 \\sim \\mathrm{Logistic}(0, 1)$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'stable-scale': {
    label: 'Heavy-Tail Scaling Factor',
    tip: 'Heavy-tail sums are dominated by their largest jump, which grows like $n^{1/\\alpha}$; dividing by $\\sqrt{n}$ explodes whenever $\\alpha < 2$ and variance diverges.',
    color: 'blue',
  },
  'stable-attractor': {
    label: 'Alpha-Stable Limit Shape',
    tip: 'The universal attractor replacing the Gaussian bell when variance is infinite; $|x|^{-\\alpha}$ tails stay heavy forever, while $\\beta$ tilts left-right skewness.',
    color: 'purple',
  },
  'evt-max-cdf': {
    label: 'Joint Record Probability',
    tip: 'All $n$ independent draws must fall below $x$ for their maximum to stay under $x$, so raising $F(x)$ to power $n$ isolates the upper tail.',
    color: 'blue',
  },
  'gev-attractor': {
    label: 'GEV Tail-Shape Family',
    tip: 'One shape index $\\xi$ unifies every max limit: $\\xi = 0$ gives Gumbel, $\\xi > 0$ gives heavy-tailed Fréchet, and $\\xi < 0$ enforces a hard ceiling.',
    color: 'crimson',
  },
  'gumbel-diff': {
    label: 'Gumbel Noise Difference',
    tip: 'Subtracting two independent Gumbel shocks cancels skewness into the exact $\\mathrm{Logistic}(0, 1)$ curve, explaining why softmax choices produce the sigmoid $\\sigma(u_A - u_B)$.',
    color: 'purple',
  },
  'log-drift': {
    label: 'Cumulative Log-Drift',
    tip: 'Typical compounded wealth tracks $e^{n\\mu_L}$ rather than $(\\mathbb{E}[R])^n$; whenever $\\mu_L < 0$, most paths decay toward zero despite positive arithmetic returns.',
    color: 'teal',
  },
  'ergodic-vif': {
    label: 'Variance Inflation Factor',
    tip: 'Positive autocorrelation $\\rho$ multiplies $\\mathrm{Var}(\\bar{X}_n)$ by $\\frac{1+\\rho}{1-\\rho}$, widening the true error funnel and shrinking effective sample size $n_{\\mathrm{eff}}$ drastically.',
    color: 'amber',
  },
};

/** Exact Chambers–Mallows–Stuck sampler for Nolan S_1(alpha, beta, gamma=1, delta=0). */
function cmsSample(alpha: number, beta: number, rng: () => number): number {
  const v = (rng() - 0.5) * Math.PI;
  const w = -Math.log(Math.max(1e-12, rng()));
  if (Math.abs(alpha - 2) < 1e-6) {
    return Math.SQRT2 * standardNormalSample(rng);
  }
  if (Math.abs(alpha - 1) < 1e-6) {
    const term = Math.PI / 2 + beta * v;
    const ratio = (Math.PI / 2) * w * Math.cos(v) / Math.max(1e-15, term);
    return (2 / Math.PI) * (term * Math.tan(v) - beta * Math.log(Math.max(1e-15, ratio)));
  }
  const t = beta * Math.tan((Math.PI * alpha) / 2);
  const bA = Math.atan(t) / alpha;
  const sA = Math.pow(1 + t * t, 1 / (2 * alpha));
  const cosV = Math.max(1e-15, Math.cos(v));
  const c2 = Math.max(1e-15, Math.cos(v - alpha * (v + bA)));
  return (
    sA *
    (Math.sin(alpha * (v + bA)) / Math.pow(cosV, 1 / alpha)) *
    Math.pow(c2 / w, (1 - alpha) / alpha)
  );
}

/** Direct Fourier inversion of Nolan S_1(alpha, beta, gamma=1, delta=0) characteristic function. */
function stablePdfAt(x: number, alpha: number, beta: number): number {
  if (Math.abs(alpha - 2) < 1e-6) {
    return normalPdf(x, 0, Math.SQRT2);
  }
  if (Math.abs(alpha - 1) < 1e-6 && Math.abs(beta) < 1e-6) {
    return 1 / (Math.PI * (1 + x * x));
  }
  if (Math.abs(alpha - 0.5) < 1e-6 && Math.abs(beta - 1) < 1e-6) {
    if (x <= 0) return 0;
    return Math.sqrt(1 / (2 * Math.PI)) * Math.pow(x, -1.5) * Math.exp(-1 / (2 * x));
  }
  if (Math.abs(alpha - 0.5) < 1e-6 && Math.abs(beta + 1) < 1e-6) {
    if (x >= 0) return 0;
    const ax = -x;
    return Math.sqrt(1 / (2 * Math.PI)) * Math.pow(ax, -1.5) * Math.exp(-1 / (2 * ax));
  }
  const tMax = Math.min(240, Math.max(12, Math.pow(-Math.log(1e-6), 1 / alpha)));
  const N = 260;
  const uMax = Math.sqrt(tMax);
  const du = uMax / N;
  const isOne = Math.abs(alpha - 1) < 1e-6;
  const tanPart = isOne ? 0 : beta * Math.tan((Math.PI * alpha) / 2);
  let sum = 0;
  for (let i = 1; i <= N; i++) {
    const u = (i - 0.5) * du;
    const t = u * u;
    const ta = Math.pow(t, alpha);
    const im = isOne ? -t * x - beta * (2 / Math.PI) * t * Math.log(t) : -t * x + tanPart * ta;
    sum += Math.exp(-ta) * Math.cos(im) * (2 * u * du);
  }
  return Math.max(0, sum / Math.PI);
}

function gumbelSample(rng: () => number): number {
  return -Math.log(-Math.log(Math.max(1e-12, Math.min(1 - 1e-12, rng()))));
}

function gumbelPdf(x: number): number {
  const e = Math.exp(-Math.max(-35, Math.min(35, x)));
  return Math.exp(-x - e);
}

function frechetPdf(x: number, alpha: number): number {
  if (x <= 0.001) return 0;
  const xa = Math.pow(x, -alpha);
  return alpha * Math.pow(x, -alpha - 1) * Math.exp(-Math.min(50, xa));
}

function weibullMaxPdf(x: number, alpha: number): number {
  if (x >= 0) return 0;
  const ax = -x;
  const aa = Math.pow(ax, alpha);
  return alpha * Math.pow(ax, alpha - 1) * Math.exp(-Math.min(50, aa));
}

function logisticPdf(x: number): number {
  const ax = Math.min(30, Math.abs(x));
  const e = Math.exp(-ax);
  return e / ((1 + e) * (1 + e));
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) {
    canvas.style.height = target;
  }
}

export function mountToys(root: HTMLElement): () => void {
  const reducedMotion = prefersReducedMotion();
  let T = getThemeColors();

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);
  let activeHl: string | null = null;

  // =========================================================================
  // Stage 6.1 — Alpha-Stable Attractors
  // =========================================================================
  const stCanvas = q<HTMLCanvasElement>('#canvas-stable');
  const slStAlpha = q<HTMLInputElement>('#sl-st-alpha');
  const slStBeta = q<HTMLInputElement>('#sl-st-beta');
  const slStN = q<HTMLInputElement>('#sl-st-n');
  const valStAlpha = q<HTMLElement>('#val-st-alpha');
  const valStBeta = q<HTMLElement>('#val-st-beta');
  const valStN = q<HTMLElement>('#val-st-n');
  const stReadout = q<HTMLElement>('#st-readout');
  const stEq = q<HTMLElement>('#st-eq');
  const stPresetBtns = qa<HTMLButtonElement>('.st-preset');
  const stScaleBtns = qa<HTMLButtonElement>('.st-scale');

  let stPreset: StablePreset = 'normal';
  let stAlpha = 2.0;
  let stBeta = 0.0;
  let stN = 25;
  let stScaleMode: 'stable' | 'sqrt' = 'stable';
  let stSeed = 601;
  let stEqKey = '';

  let stPaths: Float64Array[] = [];
  let stSamples = new Float64Array(ST_TRIALS);
  let stMaxShare = 0;
  let stLastW = 0;
  let stCurveKey = '';
  let stCurveX: Float64Array = new Float64Array(0);
  let stCurveY: Float64Array = new Float64Array(0);
  let stXMin = -6;
  let stXMax = 6;

  // Pulse indicator on resample when motion allowed
  let stPulse = 0;

  function drawParentIncrement(rng: () => number): number {
    if (stPreset === 'normal') {
      // Uniform(-sqrt(6), sqrt(6)) has mean 0, variance 2 -> converges to S(2,0) = N(0,2)
      return (rng() * 2 - 1) * Math.sqrt(6);
    }
    if (stPreset === 'pareto') {
      const sign = rng() < 0.5 ? -1 : 1;
      const u = Math.max(1e-10, rng());
      return (sign * Math.pow(u, -1 / 1.5)) / PARETO_15_SCALE;
    }
    if (stPreset === 'cauchy') {
      return Math.tan(Math.PI * (rng() - 0.5));
    }
    if (stPreset === 'levy') {
      const z = standardNormalSample(rng);
      return 1 / Math.max(1e-10, z * z);
    }
    return cmsSample(stAlpha, stBeta, rng);
  }

  function getStableDomain(): [number, number] {
    if (stAlpha <= 0.75 && stBeta >= 0.75) return [-0.5, 10.5];
    if (stAlpha <= 0.75 && stBeta <= -0.75) return [-10.5, 0.5];
    return [-6, 6];
  }

  function ensureStableCurve() {
    const [lo, hi] = getStableDomain();
    stXMin = lo;
    stXMax = hi;
    const key = `${stAlpha.toFixed(2)}|${stBeta.toFixed(2)}|${lo}|${hi}`;
    if (key === stCurveKey) return;
    stCurveKey = key;
    const M = 140;
    stCurveX = new Float64Array(M + 1);
    stCurveY = new Float64Array(M + 1);
    for (let i = 0; i <= M; i++) {
      const x = lo + (i / M) * (hi - lo);
      stCurveX[i] = x;
      stCurveY[i] = stablePdfAt(x, stAlpha, stBeta);
    }
  }

  function computeStableData() {
    const rng = createSeededRng(stSeed);
    const isOneSkew = Math.abs(stAlpha - 1) < 1e-6 && Math.abs(stBeta) > 1e-6;
    const drift = (k: number) => (isOneSkew ? (2 / Math.PI) * stBeta * k * Math.log(k) : 0);

    stPaths = [];
    let shareSum = 0;
    for (let p = 0; p < ST_PATHS; p++) {
      const arr = new Float64Array(ST_PATH_LEN);
      let s = 0;
      let absS = 0;
      let maxAbs = 0;
      for (let k = 1; k <= ST_PATH_LEN; k++) {
        const x = drawParentIncrement(rng);
        s += x;
        const ax = Math.abs(x);
        absS += ax;
        if (ax > maxAbs) maxAbs = ax;
        const denom = stScaleMode === 'stable' ? Math.pow(k, 1 / stAlpha) : Math.sqrt(k);
        const shift = stScaleMode === 'stable' ? drift(k) : 0;
        arr[k - 1] = (s - shift) / denom;
      }
      if (absS > 0) shareSum += maxAbs / absS;
      stPaths.push(arr);
    }
    stMaxShare = shareSum / ST_PATHS;

    stSamples = new Float64Array(ST_TRIALS);
    const denom = stScaleMode === 'stable' ? Math.pow(stN, 1 / stAlpha) : Math.sqrt(stN);
    const shift = stScaleMode === 'stable' ? drift(stN) : 0;
    const ratio = stScaleMode === 'sqrt' ? Math.pow(stN, 1 / stAlpha - 0.5) : 1;

    for (let i = 0; i < ST_TRIALS; i++) {
      if (stPreset === 'custom') {
        // Exact stability property: S_n / n^{1/alpha} has the exact distribution of X_1
        stSamples[i] = cmsSample(stAlpha, stBeta, rng) * ratio;
      } else {
        let s = 0;
        for (let k = 0; k < stN; k++) s += drawParentIncrement(rng);
        stSamples[i] = (s - shift) / denom;
      }
    }
    ensureStableCurve();
  }

  function drawStable() {
    const rectW = Math.max(260, Math.floor(stCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 420 : 315;
    syncCanvasHeight(stCanvas, cssH);
    const { ctx, w, h } = fitCanvas(stCanvas, cssH);

    ctx.clearRect(0, 0, w, h);

    const accent = stAlpha < 1.99 ? (stAlpha <= 1.01 ? T.crimson : T.purple) : T.blue;
    const badScale = stScaleMode === 'sqrt' && stAlpha < 1.95;

    const padL = 42;
    const padR = 14;
    const padT = 28;
    const padB = 30;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 158 }
      : { x: padL, y: padT, w: (w - padL - padR - 36) * 0.48, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 158 + 46, w: w - padL - padR, h: h - (padT + 158 + 46) - padB }
      : {
          x: lBox.x + lBox.w + 36,
          y: padT,
          w: w - padR - (lBox.x + lBox.w + 36),
          h: h - padT - padB,
        };

    // --- Left / Top: Running rescaled paths ---
    const [pLo, pHi] =
      stAlpha <= 0.75 && stBeta >= 0.75
        ? [-1, 14]
        : stAlpha <= 0.75 && stBeta <= -0.75
          ? [-14, 1]
          : [-8, 8];
    const toLX = (k: number) => lBox.x + ((k - 1) / (ST_PATH_LEN - 1)) * lBox.w;
    const toLY = (v: number) => lBox.y + lBox.h - ((v - pLo) / (pHi - pLo)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = badScale ? rgba(T.crimson, 0.96) : rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      stScaleMode === 'stable'
        ? `Rescaled paths: Sₖ / k^(1/${stAlpha.toFixed(1)})`
        : 'Wrong lens: Sₖ / √k (explodes!)',
      lBox.x,
      lBox.y - 20,
    );

    // Horizontal grid
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    const yTicks = pLo === -8 ? [-8, -4, 0, 4, 8] : pLo === -1 ? [0, 4, 8, 12] : [-12, -8, -4, 0];
    for (const yt of yTicks) {
      const py = toLY(yt);
      ctx.beginPath();
      ctx.moveTo(lBox.x, py);
      ctx.lineTo(lBox.x + lBox.w, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(String(yt), lBox.x - 6, py);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // ±2.83 (~2*sqrt(2)) reference band for Normal S(2,0)
    if (pLo === -8) {
      ctx.fillStyle = rgba(T.teal, 0.1);
      ctx.fillRect(lBox.x, toLY(2.83), lBox.w, toLY(-2.83) - toLY(2.83));
    }

    const colPath = badScale ? T.crimson : accent;
    const stHlScale = activeHl === 'stable-scale';
    const stHlAttr = activeHl === 'stable-attractor';
    for (let p = stPaths.length - 1; p >= 0; p--) {
      const arr = stPaths[p];
      ctx.beginPath();
      for (let k = 0; k < ST_PATH_LEN; k++) {
        const px = toLX(k + 1);
        const clamped = Math.max(pLo - 1.5, Math.min(pHi + 1.5, arr[k]));
        const py = toLY(clamped);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      if (stHlScale && p === 0) {
        ctx.strokeStyle = rgba(colPath, 0.22);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      const pathAlpha = p === 0 ? (stHlAttr ? 0.55 : 0.96) : stHlAttr ? 0.18 : T.dark ? 0.34 : 0.28;
      ctx.strokeStyle = rgba(colPath, pathAlpha);
      ctx.lineWidth = p === 0 ? (stHlScale ? 2.8 : 2.1) : 1.1;
      ctx.stroke();
    }

    // Current n marker line
    const nx = toLX(Math.min(ST_PATH_LEN, stN));
    ctx.save();
    if (stHlScale) {
      ctx.strokeStyle = rgba(badScale ? T.crimson : T.blue, 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(nx, lBox.y);
      ctx.lineTo(nx, lBox.y + lBox.h);
      ctx.stroke();
    }
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(stHlScale ? (badScale ? T.crimson : T.blue) : T.amber, stHlScale ? 0.98 : 0.9);
    ctx.lineWidth = stHlScale ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(nx, lBox.y);
    ctx.lineTo(nx, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.muted, 0.9);
    [1, 40, 80, 120].forEach((xt, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 3 ? 'right' : 'center';
      ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 6);
    });

    // --- Right / Bottom: Histogram + exact PDF ---
    const bins = 36;
    const bwDomain = (stXMax - stXMin) / bins;
    const counts = new Float64Array(bins);
    let outCount = 0;
    for (let i = 0; i < ST_TRIALS; i++) {
      const v = stSamples[i];
      if (v < stXMin || v >= stXMax) {
        outCount++;
        continue;
      }
      const idx = Math.floor((v - stXMin) / bwDomain);
      counts[idx] += 1;
    }

    const yMax = 0.56;
    const toRX = (x: number) => rBox.x + ((x - stXMin) / (stXMax - stXMin)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - Math.min(rBox.h, (d / yMax) * rBox.h);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Distribution at n = ${stN} (${ST_TRIALS} sums)`, rBox.x, rBox.y - 20);

    // Axis baseline
    ctx.strokeStyle = rgba(T.muted, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Empirical histogram
    const barCol = badScale ? T.crimson : T.blue;
    const barFillA = stHlScale ? (T.dark ? 0.66 : 0.56) : stHlAttr ? (T.dark ? 0.2 : 0.16) : T.dark ? 0.42 : 0.34;
    ctx.fillStyle = rgba(barCol, barFillA);
    ctx.strokeStyle = rgba(barCol, stHlScale ? 0.94 : stHlAttr ? 0.24 : 0.55);
    ctx.lineWidth = stHlScale ? 1.3 : 0.8;
    const pxBw = rBox.w / bins;
    const pulseScale = 1 - 0.08 * stPulse;
    for (let b = 0; b < bins; b++) {
      const dens = (counts[b] / (ST_TRIALS * bwDomain)) * pulseScale;
      if (dens <= 0) continue;
      const top = toRY(dens);
      const bh = rBox.y + rBox.h - top;
      const bx = rBox.x + b * pxBw + 0.5;
      const bwPx = Math.max(1, pxBw - 1);
      ctx.fillRect(bx, top, bwPx, bh);
      if (stHlScale) ctx.strokeRect(bx, top, bwPx, bh);
    }

    // Dashed Gaussian S(2, 0) = N(0, 2) reference
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, stHlScale || stHlAttr ? 0.38 : 0.92);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = stXMin + (i / 120) * (stXMax - stXMin);
      const px = toRX(x);
      const py = toRY(normalPdf(x, 0, Math.SQRT2));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Exact S(alpha, beta) curve
    ctx.beginPath();
    for (let i = 0; i < stCurveX.length; i++) {
      const px = toRX(stCurveX[i]);
      const py = toRY(stCurveY[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (stHlAttr) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(accent, stHlScale ? 0.44 : 0.98);
    ctx.lineWidth = stHlAttr ? 3.3 : 2.4;
    ctx.stroke();

    // X ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTicks =
      stXMin === -6
        ? [-6, -3, 0, 3, 6]
        : stXMin === -0.5
          ? [0, 2, 4, 6, 8, 10]
          : [-10, -8, -6, -4, -2, 0];
    for (const xt of xTicks) {
      ctx.fillText(String(xt), toRX(xt), rBox.y + rBox.h + 6);
    }

    const outPct = Math.round((outCount / ST_TRIALS) * 100);
    if (outPct >= 15 || badScale) {
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgba(T.crimson, 0.96);
      ctx.fillText(`${outPct}% clipped outside [${stXMin}, ${stXMax}]`, rBox.x + rBox.w - 2, rBox.y + 4);
    }

    // Readout & equation bridge
    const denomTrue = Math.pow(stN, 1 / stAlpha);
    const denomSqrt = Math.sqrt(stN);
    valStAlpha.textContent = `α = ${stAlpha.toFixed(1)}`;
    valStBeta.textContent = `β = ${stBeta.toFixed(2)}`;
    slStBeta.disabled = Math.abs(stAlpha - 2) < 1e-6;
    valStN.textContent = `n = ${stN}`;
    stReadout.textContent = `avg max/sum = ${Math.round(stMaxShare * 100)}% | ${outPct}% outside view`;

    const eqKey = `${stPreset}|${stAlpha.toFixed(1)}|${stBeta.toFixed(2)}|${stN}|${stScaleMode}`;
    if (eqKey !== stEqKey) {
      stEqKey = eqKey;
      const parentLabel =
        stPreset === 'normal'
          ? 'Unif(-\\sqrt{6},\\sqrt{6})'
          : stPreset === 'pareto'
            ? 'Sym.\\ Pareto(\\alpha=1.5)'
            : stPreset === 'cauchy'
              ? 'Cauchy\\ (t_1)'
              : stPreset === 'levy'
                ? '1/Z^2\\ (L\\acute{e}vy)'
                : `\\mathcal{S}(${stAlpha.toFixed(1)}, ${stBeta.toFixed(2)})`;
      const momentHtml =
        stAlpha >= 1.99
          ? `Finite mean &amp; finite ${renderInlineMath('\\mathrm{Var}', false)} ${renderInlineMath('\\to', false)} Gaussian funnel (${renderInlineMath('\\beta', false)} drops out)`
          : stAlpha > 1.01
            ? `Finite mean, ${renderInlineMath('\\mathrm{Var} = \\infty', false)} ${renderInlineMath('\\to', false)} ${renderInlineMath('\\sqrt{n}', false)} blows up`
            : `${renderInlineMath('\\mathbb{E}[|X|] = \\infty', false)}, ${renderInlineMath('\\mathrm{Var} = \\infty', false)} ${renderInlineMath('\\to', false)} even LLN fails`;
      const shiftTex =
        Math.abs(stAlpha - 1) < 1e-6 && Math.abs(stBeta) > 1e-6
          ? ` - \\tfrac{2}{\\pi}(${stBeta.toFixed(2)})n\\log n`
          : '';
      const row1 =
        stScaleMode === 'stable'
          ? renderInlineMath(
              `\\frac{S_{${stN}}${shiftTex}}{\\hl{stable-scale}{blue}{${stN}^{1/${stAlpha.toFixed(1)}}}} = \\frac{S_{${stN}}${shiftTex}}{\\hl{stable-scale}{blue}{${denomTrue.toFixed(1)}}} \\xrightarrow{d} \\hl{stable-attractor}{purple}{\\mathcal{S}(${stAlpha.toFixed(1)}, ${stBeta.toFixed(2)})}`,
              false,
            )
          : renderInlineMath(
              `\\frac{S_{${stN}}}{\\hl{stable-scale}{blue}{\\sqrt{${stN}}}} = \\frac{S_{${stN}}}{\\hl{stable-scale}{blue}{${denomSqrt.toFixed(1)}}} \\;\\text{(off by } ${(denomTrue / denomSqrt).toFixed(1)}\\times\\text{!)}`,
              false,
            );
      stEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Scaling</span>${row1} &nbsp;from&nbsp; ${renderInlineMath(parentLabel, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Regime</span>${momentHtml}</div>`;
    }
    syncSwatches();
  }

  function applyStablePreset(p: StablePreset) {
    stPreset = p;
    if (p === 'normal') {
      stAlpha = 2.0;
      stBeta = 0.0;
    } else if (p === 'pareto') {
      stAlpha = 1.5;
      stBeta = 0.0;
    } else if (p === 'cauchy') {
      stAlpha = 1.0;
      stBeta = 0.0;
    } else if (p === 'levy') {
      stAlpha = 0.5;
      stBeta = 1.0;
    }
    slStAlpha.value = String(stAlpha);
    slStBeta.value = String(stBeta);
    stPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === p ? 'true' : 'false'));
    computeStableData();
    drawStable();
  }

  stPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyStablePreset((btn.dataset.preset as StablePreset) ?? 'normal');
    });
  });

  stScaleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stScaleMode = btn.dataset.scale === 'sqrt' ? 'sqrt' : 'stable';
      stScaleBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      computeStableData();
      drawStable();
    });
  });

  q('#st-reroll-btn').addEventListener('click', () => {
    stSeed += 17;
    stPulse = reducedMotion ? 0 : 1;
    computeStableData();
    drawStable();
  });

  slStAlpha.addEventListener('input', () => {
    stAlpha = Number(slStAlpha.value);
    stPreset = 'custom';
    stPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    computeStableData();
    drawStable();
  });

  slStBeta.addEventListener('input', () => {
    stBeta = Number(slStBeta.value);
    stPreset = 'custom';
    stPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    computeStableData();
    drawStable();
  });

  slStN.addEventListener('input', () => {
    stN = Number(slStN.value);
    computeStableData();
    drawStable();
  });

  // =========================================================================
  // Stage 6.2 — Extreme Value Theory (Max) & Gumbel - Gumbel = Logistic
  // =========================================================================
  const evtCanvas = q<HTMLCanvasElement>('#canvas-evt');
  const evtModeBtns = qa<HTMLButtonElement>('.evt-mode');
  const slEvtN = q<HTMLInputElement>('#sl-evt-n');
  const valEvtN = q<HTMLElement>('#val-evt-n');
  const slEvtShape = q<HTMLInputElement>('#sl-evt-shape');
  const valEvtShape = q<HTMLElement>('#val-evt-shape');
  const evtNWrap = q<HTMLElement>('#evt-n-wrap');
  const evtShapeWrap = q<HTMLElement>('#evt-shape-wrap');
  const lblEvtShape = q<HTMLElement>('#lbl-evt-shape');
  const evtReadout = q<HTMLElement>('#evt-readout');
  const evtEq = q<HTMLElement>('#evt-eq');
  const evtLegExtra = q<HTMLElement>('#evt-leg-extra');

  let evtMode: EvtMode = 'gumbel';
  let evtN = 25;
  let evtShape = 2.0;
  let evtSeed = 1201;
  let evtSamples = new Float64Array(EVT_TRIALS);
  let evtEqKey = '';

  function computeEvtData() {
    const rng = createSeededRng(evtSeed);
    evtSamples = new Float64Array(EVT_TRIALS);
    if (evtMode === 'gumbel') {
      const logN = Math.log(evtN);
      for (let i = 0; i < EVT_TRIALS; i++) {
        let m = 0;
        for (let k = 0; k < evtN; k++) {
          const x = -Math.log(Math.max(1e-12, rng()));
          if (x > m) m = x;
        }
        evtSamples[i] = m - logN;
      }
    } else if (evtMode === 'frechet') {
      const invA = -1 / evtShape;
      const scale = Math.pow(evtN, 1 / evtShape);
      for (let i = 0; i < EVT_TRIALS; i++) {
        let m = 0;
        for (let k = 0; k < evtN; k++) {
          const x = Math.pow(Math.max(1e-12, rng()), invA);
          if (x > m) m = x;
        }
        evtSamples[i] = m / scale;
      }
    } else if (evtMode === 'weibull') {
      const invA = 1 / evtShape;
      const scale = Math.pow(evtN, invA);
      for (let i = 0; i < EVT_TRIALS; i++) {
        let m = -Infinity;
        for (let k = 0; k < evtN; k++) {
          const x = 1 - Math.pow(Math.max(1e-12, rng()), invA);
          if (x > m) m = x;
        }
        evtSamples[i] = scale * (m - 1);
      }
    } else {
      for (let i = 0; i < EVT_TRIALS; i++) {
        evtSamples[i] = gumbelSample(rng) - gumbelSample(rng);
      }
    }
  }

  function drawEvt() {
    const { ctx, w, h } = fitCanvas(evtCanvas, 295);
    ctx.clearRect(0, 0, w, h);

    const xLo = evtMode === 'gumbel' ? -3 : evtMode === 'frechet' ? 0 : evtMode === 'weibull' ? -3.6 : -8;
    const xHi = evtMode === 'gumbel' ? 6.5 : evtMode === 'frechet' ? 5.5 : evtMode === 'weibull' ? 0.35 : 8;
    const bins = 36;
    const bw = (xHi - xLo) / bins;
    const counts = new Float64Array(bins);
    let outCount = 0;
    for (let i = 0; i < EVT_TRIALS; i++) {
      const v = evtSamples[i];
      if (v < xLo || v >= xHi) {
        outCount++;
        continue;
      }
      counts[Math.floor((v - xLo) / bw)]++;
    }

    const pdfFn = (x: number) => {
      if (evtMode === 'gumbel') return gumbelPdf(x);
      if (evtMode === 'frechet') return frechetPdf(x, evtShape);
      if (evtMode === 'weibull') return weibullMaxPdf(x, evtShape);
      return logisticPdf(x);
    };

    let yMax = evtMode === 'gumbel' ? 0.45 : evtMode === 'logistic' ? 0.3 : 0.9;
    for (let i = 1; i <= 120; i++) {
      const d = pdfFn(xLo + (i / 120) * (xHi - xLo));
      if (Number.isFinite(d) && d * 1.15 > yMax) yMax = d * 1.15;
    }
    if (evtMode === 'weibull' && evtShape === 1) yMax = 1.18;
    if (evtMode === 'frechet') yMax = Math.min(2.2, Math.max(0.85, yMax));

    const padL = 44;
    const padR = 16;
    const padT = 28;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = (x: number) => padL + ((x - xLo) / (xHi - xLo)) * pw;
    const toY = (d: number) => padT + ph - Math.min(ph, (d / yMax) * ph);

    const accent =
      evtMode === 'gumbel' ? T.blue : evtMode === 'frechet' ? T.crimson : evtMode === 'weibull' ? T.teal : T.purple;

    ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const title =
      evtMode === 'gumbel'
        ? `Gumbel Attractor (ξ = 0) — Light / Exponential Tails`
        : evtMode === 'frechet'
          ? `Fréchet Attractor (ξ = +${(1 / evtShape).toFixed(2)}) — Heavy Power-Law Tails`
          : evtMode === 'weibull'
            ? `Weibull Attractor (ξ = -${(1 / evtShape).toFixed(2)}) — Bounded Upper Edge at 0`
            : `Gumbel − Gumbel = Exact Logistic(0, 1)`;
    ctx.fillText(title, padL, 7);

    // Subtle horizontal grid
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const yv = (i / 3) * yMax;
      const py = toY(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + pw, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(yv.toFixed(2), padL - 6, py);
    }

    // Histogram
    const evtHlMax = activeHl === 'evt-max-cdf';
    const evtHlGev = activeHl === 'gev-attractor';
    const evtHlGum = activeHl === 'gumbel-diff';
    const evtBarA = evtHlMax
      ? T.dark ? 0.62 : 0.5
      : evtHlGev
        ? T.dark ? 0.18 : 0.13
        : evtHlGum && evtMode === 'logistic'
          ? T.dark ? 0.5 : 0.4
          : T.dark ? 0.36 : 0.28;
    ctx.fillStyle = rgba(accent, evtBarA);
    ctx.strokeStyle = rgba(accent, evtHlMax ? 0.94 : evtHlGev ? 0.22 : 0.5);
    ctx.lineWidth = evtHlMax ? 1.3 : 0.7;
    const pxBw = pw / bins;
    for (let b = 0; b < bins; b++) {
      const d = counts[b] / (EVT_TRIALS * bw);
      if (d <= 0) continue;
      const py = toY(d);
      const bx = padL + b * pxBw + 0.5;
      const bwPx = Math.max(1, pxBw - 1);
      const bh = padT + ph - py;
      ctx.fillRect(bx, py, bwPx, bh);
      if (evtHlMax) ctx.strokeRect(bx, py, bwPx, bh);
    }

    // Hard upper wall marker for Weibull
    if (evtMode === 'weibull') {
      ctx.save();
      if (evtHlGev) {
        ctx.strokeStyle = rgba(T.teal, 0.26);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(toX(0), padT);
        ctx.lineTo(toX(0), padT + ph);
        ctx.stroke();
      }
      ctx.setLineDash([5, 3]);
      ctx.strokeStyle = rgba(T.teal, evtHlMax ? 0.42 : 0.98);
      ctx.lineWidth = evtHlGev ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.moveTo(toX(0), padT);
      ctx.lineTo(toX(0), padT + ph);
      ctx.stroke();
      ctx.restore();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.teal, evtHlMax ? 0.45 : 0.95);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('hard ceiling x = 0', toX(0) - 6, padT + 4);
    }

    // Matched Normal reference on Gumbel - Gumbel mode
    evtLegExtra.hidden = evtMode !== 'logistic';
    if (evtMode === 'logistic') {
      const logSd = Math.PI / Math.sqrt(3);
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, evtHlGum || evtHlGev || evtHlMax ? 0.34 : 0.95);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i <= 150; i++) {
        const x = xLo + (i / 150) * (xHi - xLo);
        const px = toX(x);
        const py = toY(normalPdf(x, 0, logSd));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Exact attractor PDF
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 180; i++) {
      const x = xLo + (i / 180) * (xHi - xLo);
      if (evtMode === 'weibull' && x > 0) continue;
      const d = pdfFn(x);
      const px = toX(x);
      const py = toY(d);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    const spotlightEvtCurve = evtHlGev || (evtHlGum && evtMode === 'logistic');
    if (spotlightEvtCurve) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = rgba(evtHlGum ? T.purple : accent, 0.28);
      ctx.lineWidth = 9.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(accent, evtHlMax ? 0.42 : 0.98);
    ctx.lineWidth = spotlightEvtCurve ? 3.4 : 2.5;
    ctx.stroke();

    if (evtHlGum && evtMode !== 'logistic') {
      const tag = 'Try: Gumbel − Gumbel tab';
      ctx.save();
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      const tw = ctx.measureText(tag).width + 16;
      const bx = padL + pw - tw - 2;
      const by = padT + 4;
      ctx.fillStyle = rgba(T.purple, T.dark ? 0.24 : 0.12);
      ctx.strokeStyle = rgba(T.purple, 0.72);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(T.purple, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, by + 11);
      ctx.restore();
    }

    // X ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTicks =
      evtMode === 'gumbel'
        ? [-2, 0, 2, 4, 6]
        : evtMode === 'frechet'
          ? [0, 1, 2, 3, 4, 5]
          : evtMode === 'weibull'
            ? [-3, -2, -1, 0]
            : [-8, -4, 0, 4, 8];
    xTicks.forEach((xt) => ctx.fillText(String(xt), toX(xt), padT + ph + 7));

    // Sample median readout
    const sorted = Array.from(evtSamples).sort((a, b) => a - b);
    const empMed = sorted[Math.floor(EVT_TRIALS / 2)];
    const outPct = Math.round((outCount / EVT_TRIALS) * 100);
    if (evtMode === 'logistic') {
      let sumSq = 0;
      for (let i = 0; i < EVT_TRIALS; i++) sumSq += evtSamples[i] * evtSamples[i];
      evtReadout.textContent = `med = ${empMed.toFixed(2)} | emp SD = ${Math.sqrt(sumSq / EVT_TRIALS).toFixed(2)} (π/√3 ≈ 1.81)`;
    } else {
      evtReadout.textContent = `med = ${empMed.toFixed(2)} | ${outPct}% > axis`;
    }

    const isShapeActive = evtMode === 'frechet' || evtMode === 'weibull';
    slEvtN.disabled = evtMode === 'logistic';
    evtNWrap.style.opacity = evtMode === 'logistic' ? '0.48' : '1';
    slEvtShape.disabled = !isShapeActive;
    evtShapeWrap.style.opacity = isShapeActive ? '1' : '0.48';
    lblEvtShape.textContent = evtMode === 'weibull' ? 'Ceiling power α' : 'Tail shape α';
    valEvtN.textContent = `n = ${evtN}`;
    valEvtShape.textContent = `α = ${evtShape.toFixed(1)}`;

    const eqKey = `${evtMode}|${evtN}|${evtShape.toFixed(1)}`;
    if (eqKey !== evtEqKey) {
      evtEqKey = eqKey;
      if (evtMode === 'gumbel') {
        evtEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Rescaling</span>${renderInlineMath(`\\hl{evt-max-cdf}{blue}{M_{${evtN}}} - \\log ${evtN} \\xrightarrow{d} \\mathrm{Gumbel}`, false)}, &nbsp;CDF ${renderInlineMath('G(x) = \\exp(-e^{-x})', false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Shape</span>${renderInlineMath('\\hl{gev-attractor}{crimson}{\\xi = 0}', false)} &nbsp;(exponential/light tails: ${renderInlineMath('\\mathrm{Exp}', false)}, ${renderInlineMath('\\mathcal{N}', false)}).</div>`;
      } else if (evtMode === 'frechet') {
        const aStr = evtShape.toFixed(1);
        evtEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Rescaling</span>${renderInlineMath(`\\hl{evt-max-cdf}{blue}{M_{${evtN}}} / ${evtN}^{1/${aStr}} \\xrightarrow{d} \\mathrm{Fr\\acute{e}chet}(${aStr})`, false)}, &nbsp;CDF ${renderInlineMath(`G(x) = \\exp(-x^{-${aStr}})`, false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Shape</span>${renderInlineMath(`\\hl{gev-attractor}{crimson}{\\xi = +1/${aStr} = ${(1 / evtShape).toFixed(2)}}`, false)} &nbsp;(power-law Pareto/Cauchy tails; one giant draw sets the record).</div>`;
      } else if (evtMode === 'weibull') {
        const aStr = evtShape.toFixed(1);
        evtEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Rescaling</span>${renderInlineMath(`${evtN}^{1/${aStr}}(\\hl{evt-max-cdf}{blue}{M_{${evtN}}} - 1) \\xrightarrow{d} \\mathrm{Weibull}(${aStr})`, false)}, &nbsp;CDF ${renderInlineMath(`G(x) = \\exp(-(-x)^{${aStr}})`, false)} (${renderInlineMath('x \\le 0', false)})</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Shape</span>${renderInlineMath(`\\hl{gev-attractor}{crimson}{\\xi = -1/${aStr} = -${(1 / evtShape).toFixed(2)}}`, false)} &nbsp;(bounded upper endpoint; ${renderInlineMath('\\alpha = 1', false)} is reversed ${renderInlineMath('\\mathrm{Exp}', false)}).</div>`;
      } else {
        evtEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Identity</span>${renderInlineMath('\\hl{gumbel-diff}{purple}{G_1 - G_2} \\sim \\mathrm{Logistic}(0, 1)', false)}, &nbsp;PDF ${renderInlineMath('f(x) = \\frac{e^{-x}}{(1+e^{-x})^2}', false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Bridge</span>${renderInlineMath('\\mathbb{P}(u_A + G_1 > u_B + G_2) = \\frac{1}{1 + e^{-(u_A - u_B)}}', false)} &nbsp;(softmax &amp; logit foundation!)</div>`;
      }
    }
    syncSwatches();
  }

  evtModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      evtMode = (btn.dataset.evt as EvtMode) ?? 'gumbel';
      evtModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      computeEvtData();
      drawEvt();
    });
  });

  q('#evt-reroll-btn').addEventListener('click', () => {
    evtSeed += 19;
    computeEvtData();
    drawEvt();
  });

  slEvtN.addEventListener('input', () => {
    evtN = Number(slEvtN.value);
    computeEvtData();
    drawEvt();
  });

  slEvtShape.addEventListener('input', () => {
    evtShape = Number(slEvtShape.value);
    computeEvtData();
    drawEvt();
  });

  // =========================================================================
  // Stage 6.3a — Multiplicative Compounding -> Log-Normal
  // =========================================================================
  const mulCanvas = q<HTMLCanvasElement>('#canvas-mult');
  const mulPresetBtns = qa<HTMLButtonElement>('.mul-preset');
  const slMulN = q<HTMLInputElement>('#sl-mul-n');
  const valMulN = q<HTMLElement>('#val-mul-n');
  const slMulF = q<HTMLInputElement>('#sl-mul-f');
  const valMulF = q<HTMLElement>('#val-mul-f');
  const mulKellyBtn = q<HTMLButtonElement>('#mul-kelly-btn');
  const mulReadout = q<HTMLElement>('#mul-readout');
  const mulEq = q<HTMLElement>('#mul-eq');

  let mulPreset: MulPreset = 'trap';
  let mulN = 30;
  let mulFrac = 1.0;
  let mulSeed = 2101;
  let mulEqKey = '';
  let mulLogVals = new Float64Array(MUL_TRIALS);
  let mulRawVals = new Float64Array(MUL_TRIALS);

  function kellyOpt(lo: number, hi: number): number {
    const a = 1 - lo;
    const b = hi - 1;
    if (a <= 0 || b <= 0) return 1.0;
    return clamp((b - a) / (2 * a * b), 0.05, 1.0);
  }

  function effectiveFactors(lo: number, hi: number, f: number): { effLo: number; effHi: number } {
    return {
      effLo: 1 - f * (1 - lo),
      effHi: 1 + f * (hi - 1),
    };
  }

  function computeMulData() {
    const rng = createSeededRng(mulSeed);
    const { lo, hi } = MUL_CFGS[mulPreset];
    const { effLo, effHi } = effectiveFactors(lo, hi, mulFrac);
    const logLo = Math.log(effLo);
    const logHi = Math.log(effHi);
    mulLogVals = new Float64Array(MUL_TRIALS);
    mulRawVals = new Float64Array(MUL_TRIALS);
    for (let i = 0; i < MUL_TRIALS; i++) {
      let s = 0;
      for (let k = 0; k < mulN; k++) s += rng() < 0.5 ? logLo : logHi;
      mulLogVals[i] = s;
      mulRawVals[i] = Math.exp(s);
    }
  }

  function drawMult() {
    const rectW = Math.max(260, Math.floor(mulCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 390 : 270;
    syncCanvasHeight(mulCanvas, cssH);
    const { ctx, w, h } = fitCanvas(mulCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const { lo, hi } = MUL_CFGS[mulPreset];
    const { effLo, effHi } = effectiveFactors(lo, hi, mulFrac);
    const fStar = kellyOpt(lo, hi);
    const muL = 0.5 * (Math.log(effLo) + Math.log(effHi));
    const sdL = 0.5 * Math.abs(Math.log(effHi) - Math.log(effLo));
    const meanLog = mulN * muL;
    const sdLog = Math.sqrt(mulN) * sdL;
    const theoMed = Math.exp(meanLog);
    const theoMean = Math.pow(0.5 * (effLo + effHi), mulN);

    const padL = 16;
    const padR = 16;
    const padT = 30;
    const padB = 30;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 145 }
      : { x: padL, y: padT, w: (w - padL - padR - 32) / 2, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 145 + 46, w: w - padL - padR, h: h - (padT + 145 + 46) - padB }
      : { x: lBox.x + lBox.w + 32, y: padT, w: (w - padL - padR - 32) / 2, h: h - padT - padB };

    // Left: Raw Wealth W_n (capped at 96th percentile so bulk stays legible)
    const rawSorted = Array.from(mulRawVals).sort((a, b) => a - b);
    const p96 = rawSorted[Math.floor(MUL_TRIALS * 0.96)];
    const rMax = Math.max(2.0, theoMean <= 10 ? Math.max(p96 * 1.15, theoMean * 1.14) : Math.min(p96 * 1.15, theoMean * 1.25));
    const rBins = 26;
    const rBw = rMax / rBins;
    const rCnt = new Float64Array(rBins);
    let rMaxCnt = 1;
    for (let i = 0; i < MUL_TRIALS; i++) {
      const v = mulRawVals[i];
      if (v >= rMax) continue;
      const b = Math.floor(v / rBw);
      rCnt[b]++;
      if (rCnt[b] > rMaxCnt) rMaxCnt = rCnt[b];
    }

    const toLX = (v: number) => lBox.x + (v / rMax) * lBox.w;
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Raw Wealth Wₙ (Log-Normal skew)', lBox.x, lBox.y - 21);

    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    const mulHlDrift = activeHl === 'log-drift';
    ctx.fillStyle = rgba(T.blue, mulHlDrift ? (T.dark ? 0.28 : 0.22) : T.dark ? 0.55 : 0.45);
    const pxRBw = lBox.w / rBins;
    for (let b = 0; b < rBins; b++) {
      const bh = (rCnt[b] / rMaxCnt) * (lBox.h * 0.88);
      ctx.fillRect(lBox.x + b * pxRBw + 0.5, lBox.y + lBox.h - bh, Math.max(1, pxRBw - 1), bh);
    }

    // Median marker (solid teal)
    if (theoMed <= rMax) {
      const mx = toLX(theoMed);
      if (mulHlDrift) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(mx, lBox.y);
        ctx.lineTo(mx, lBox.y + lBox.h);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = mulHlDrift ? 2.8 : 2.0;
      ctx.beginPath();
      ctx.moveTo(mx, lBox.y);
      ctx.lineTo(mx, lBox.y + lBox.h);
      ctx.stroke();
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = mx > lBox.x + lBox.w - 64 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`med ${theoMed.toFixed(2)}`, mx + (mx > lBox.x + lBox.w - 64 ? -4 : 4), lBox.y + 2);
    }
    // Mean marker (dashed amber)
    const meanX = toLX(Math.min(rMax, theoMean));
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.amber, mulHlDrift ? 0.36 : 0.98);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(meanX, lBox.y);
    ctx.lineTo(meanX, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();
    if (theoMean <= rMax) {
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.amber, mulHlDrift ? 0.42 : 0.98);
      ctx.textAlign = meanX > lBox.x + lBox.w - 72 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      const labelY = Math.abs(meanX - toLX(theoMed)) < 68 ? lBox.y + 16 : lBox.y + 2;
      ctx.fillText(`mean ${theoMean.toFixed(2)}`, meanX + (meanX > lBox.x + lBox.w - 72 ? -4 : 4), labelY);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('0', lBox.x, lBox.y + lBox.h + 6);
    ctx.textAlign = 'right';
    ctx.fillText(
      theoMean > rMax ? `mean ${theoMean.toFixed(1)} →` : `${rMax.toFixed(1)}`,
      lBox.x + lBox.w,
      lBox.y + lBox.h + 6,
    );

    // Right: log(W_n) (additive Normal bell!)
    const lLo = meanLog - 3.6 * sdLog;
    const lHi = meanLog + 3.6 * sdLog;
    const lBins = 24;
    const lBw = (lHi - lLo) / lBins;
    const lCnt = new Float64Array(lBins);
    for (let i = 0; i < MUL_TRIALS; i++) {
      const v = mulLogVals[i];
      if (v < lLo || v >= lHi) continue;
      lCnt[Math.floor((v - lLo) / lBw)]++;
    }
    const gPeak = normalPdf(meanLog, meanLog, sdLog);
    let dMax = gPeak * 1.3;
    for (let b = 0; b < lBins; b++) {
      const d = lCnt[b] / (MUL_TRIALS * lBw);
      if (d * 1.12 > dMax) dMax = d * 1.12;
    }

    const toRX = (v: number) => rBox.x + ((v - lLo) / (lHi - lLo)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - Math.min(rBox.h, (d / dMax) * rBox.h);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('log Wₙ = Σ log Rᵢ (Normal bell!)', rBox.x, rBox.y - 21);

    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    ctx.fillStyle = rgba(T.purple, mulHlDrift ? (T.dark ? 0.22 : 0.16) : T.dark ? 0.42 : 0.34);
    const pxLBw = rBox.w / lBins;
    for (let b = 0; b < lBins; b++) {
      const d = lCnt[b] / (MUL_TRIALS * lBw);
      const top = toRY(d);
      ctx.fillRect(rBox.x + b * pxLBw + 0.5, top, Math.max(1, pxLBw - 1), rBox.y + rBox.h - top);
    }

    // Normal overlay on log W_n
    ctx.strokeStyle = rgba(T.purple, mulHlDrift ? 0.48 : 0.98);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const v = lLo + (i / 120) * (lHi - lLo);
      const px = toRX(v);
      const py = toRY(normalPdf(v, meanLog, sdLog));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Spotlight cumulative log-drift center line n * mu_L
    if (mulHlDrift) {
      const cx = toRX(meanLog);
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(cx, rBox.y);
      ctx.lineTo(cx, rBox.y + rBox.h);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, rBox.y);
      ctx.lineTo(cx, rBox.y + rBox.h);
      ctx.stroke();
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = meanLog >= 0 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`n·μL = ${meanLog.toFixed(2)}`, cx + (meanLog >= 0 ? -5 : 5), rBox.y + 2);
      ctx.restore();
    }

    // 0 line in log space (wealth = 1)
    if (0 > lLo && 0 < lHi) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.9);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(toRX(0), rBox.y);
      ctx.lineTo(toRX(0), rBox.y + rBox.h);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [lLo + 0.1 * (lHi - lLo), meanLog, lHi - 0.1 * (lHi - lLo)].forEach((xt) =>
      ctx.fillText(xt.toFixed(1), toRX(xt), rBox.y + rBox.h + 6),
    );

    valMulN.textContent = `n = ${mulN}`;
    valMulF.textContent = `f = ${mulFrac.toFixed(2)} (${Math.round(mulFrac * 100)}%)`;
    const fracBelow1 = mulRawVals.reduce((s, v) => s + (v < 1 ? 1 : 0), 0) / MUL_TRIALS;
    mulReadout.textContent = `med = ${theoMed.toFixed(2)} | mean = ${theoMean.toFixed(2)} | f* = ${fStar.toFixed(2)} | ${Math.round(fracBelow1 * 100)}% < 1`;

    const eqKey = `${mulPreset}|${mulN}|${mulFrac.toFixed(2)}`;
    if (eqKey !== mulEqKey) {
      mulEqKey = eqKey;
      mulEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Log space</span>${renderInlineMath(`\\log W_{${mulN}}(f=${mulFrac.toFixed(2)}) \\approx \\mathcal{N}(\\hl{log-drift}{teal}{${meanLog.toFixed(2)}},\\, ${(sdLog * sdLog).toFixed(2)})`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Wedge</span>${renderInlineMath(`\\mathrm{Median}(W_{${mulN}}) = e^{\\hl{log-drift}{teal}{${meanLog.toFixed(2)}}} = ${theoMed.toFixed(2)}`, false)} &nbsp;vs.&nbsp; ${renderInlineMath(`\\mathbb{E}[W_{${mulN}}] = ${theoMean.toFixed(2)}`, false)} &nbsp;(Kelly ${renderInlineMath(`f^* \\approx ${fStar.toFixed(2)}`, false)})</div>`;
    }
  }

  mulPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mulPreset = (btn.dataset.mul as MulPreset) ?? 'trap';
      mulPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      computeMulData();
      drawMult();
    });
  });

  mulKellyBtn.addEventListener('click', () => {
    const { lo, hi } = MUL_CFGS[mulPreset];
    mulFrac = kellyOpt(lo, hi);
    slMulF.value = mulFrac.toFixed(2);
    computeMulData();
    drawMult();
  });

  q('#mul-reroll-btn').addEventListener('click', () => {
    mulSeed += 23;
    computeMulData();
    drawMult();
  });

  slMulN.addEventListener('input', () => {
    mulN = Number(slMulN.value);
    computeMulData();
    drawMult();
  });

  slMulF.addEventListener('input', () => {
    mulFrac = Number(slMulF.value);
    computeMulData();
    drawMult();
  });

  // =========================================================================
  // Stage 6.3b — Ergodic Mixing Preview (AR(1) Correlated Draws)
  // =========================================================================
  const ergCanvas = q<HTMLCanvasElement>('#canvas-ergodic');
  const ergPresetBtns = qa<HTMLButtonElement>('.erg-preset');
  const slErgRho = q<HTMLInputElement>('#sl-erg-rho');
  const valErgRho = q<HTMLElement>('#val-erg-rho');
  const ergReadout = q<HTMLElement>('#erg-readout');
  const ergEq = q<HTMLElement>('#erg-eq');

  let ergRho = 0.0;
  let ergSeed = 3301;
  let ergEqKey = '';
  let ergRawSample = new Float64Array(120);
  let ergPaths: Float64Array[] = [];

  function computeErgData() {
    const rng = createSeededRng(ergSeed);
    const sigE = Math.sqrt(Math.max(0, 1 - ergRho * ergRho));
    ergPaths = [];
    for (let p = 0; p < ERG_PATHS; p++) {
      const means = new Float64Array(ERG_N);
      let x = standardNormalSample(rng);
      let sum = x;
      means[0] = x;
      if (p === 0) ergRawSample[0] = x;
      for (let t = 1; t < ERG_N; t++) {
        x = ergRho * x + sigE * standardNormalSample(rng);
        sum += x;
        means[t] = sum / (t + 1);
        if (p === 0 && t < 120) ergRawSample[t] = x;
      }
      ergPaths.push(means);
    }
  }

  function drawErgodic() {
    const { ctx, w, h } = fitCanvas(ergCanvas, 278);
    ctx.clearRect(0, 0, w, h);

    const padL = 44;
    const padR = 16;
    const padT = 22;
    const padB = 30;
    const sparkH = 44;
    const gap = 36;
    const pw = w - padL - padR;
    const mainY = padT + sparkH + gap;
    const mainH = h - mainY - padB;

    // Top sparkline: first 120 raw draws X_t
    ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Raw sequence Xₜ (first 120 draws, stationary N(0, 1), ρ = ${ergRho.toFixed(2)})`, padL, 3);

    const toSX = (i: number) => padL + (i / 119) * pw;
    const toSY = (v: number) => padT + sparkH / 2 - (Math.max(-3, Math.min(3, v)) / 3.2) * (sparkH / 2);

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, toSY(0));
    ctx.lineTo(padL + pw, toSY(0));
    ctx.stroke();

    ctx.strokeStyle = rgba(ergRho >= 0.8 ? T.crimson : T.teal, 0.88);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 120; i++) {
      const px = toSX(i);
      const py = toSY(ergRawSample[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Bottom: 6 running averages + naive i.i.d. funnel vs true correlated funnel
    const vif = (1 + ergRho) / Math.max(0.02, 1 - ergRho);
    const nEff = ERG_N / vif;
    const ySpan = 1.4;
    const toX = (n: number) => padL + ((n - 1) / (ERG_N - 1)) * pw;
    const toY = (v: number) => mainY + mainH / 2 - (v / ySpan) * (mainH / 2);

    ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('6 running means X̄ₙ — true ergodic funnel vs. naive i.i.d. funnel', padL, mainY - 17);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    [-1, 0, 1].forEach((yt) => {
      const py = toY(yt);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + pw, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(yt > 0 ? `+${yt}` : String(yt), padL - 6, py);
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, mainY, pw, mainH);
    ctx.clip();

    // True correlated ±2 SE_eff band
    const ergHlVif = activeHl === 'ergodic-vif';
    const funnelCol = ergRho >= 0.8 ? T.crimson : T.amber;
    ctx.beginPath();
    for (let n = 1; n <= ERG_N; n += 2) {
      const b = 2 * Math.sqrt(vif / n);
      if (n === 1) ctx.moveTo(toX(n), toY(b));
      else ctx.lineTo(toX(n), toY(b));
    }
    for (let n = ERG_N; n >= 1; n -= 2) {
      const b = 2 * Math.sqrt(vif / n);
      ctx.lineTo(toX(n), toY(-b));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(funnelCol, ergHlVif ? (T.dark ? 0.28 : 0.24) : 0.14);
    ctx.fill();

    if (ergHlVif) {
      for (const sign of [1, -1]) {
        ctx.beginPath();
        for (let n = 1; n <= ERG_N; n += 2) {
          const px = toX(n);
          const py = toY(sign * 2 * Math.sqrt(vif / n));
          if (n === 1) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = rgba(funnelCol, 0.28);
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = rgba(funnelCol, 0.96);
        ctx.lineWidth = 2.1;
        ctx.stroke();
      }
    }

    // Naive i.i.d. ±2/sqrt(n) dashed lines
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.teal, ergHlVif ? 0.36 : 0.95);
    ctx.lineWidth = 1.6;
    for (const sign of [1, -1]) {
      ctx.beginPath();
      for (let n = 1; n <= ERG_N; n += 2) {
        const px = toX(n);
        const py = toY(sign * (2 / Math.sqrt(n)));
        if (n === 1) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 6 running mean paths
    const pCol = ergRho >= 0.8 ? T.crimson : T.blue;
    for (let p = ERG_PATHS - 1; p >= 0; p--) {
      const arr = ergPaths[p];
      ctx.strokeStyle = rgba(pCol, p === 0 ? (ergHlVif ? 0.56 : 0.98) : ergHlVif ? 0.18 : T.dark ? 0.4 : 0.34);
      ctx.lineWidth = p === 0 ? 2.1 : 1.15;
      ctx.beginPath();
      for (let i = 0; i < ERG_N; i++) {
        const px = toX(i + 1);
        const py = toY(Math.max(-ySpan * 1.1, Math.min(ySpan * 1.1, arr[i])));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    if (ergHlVif) {
      const tag = `${vif.toFixed(1)}× var inflation`;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(tag).width + 14;
      const bx = padL + pw - tw - 4;
      const by = mainY + 6;
      ctx.fillStyle = rgba(funnelCol, T.dark ? 0.24 : 0.14);
      ctx.strokeStyle = rgba(funnelCol, 0.78);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 21, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(funnelCol, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, by + 10.5);
    }
    ctx.restore();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [1, 100, 200, 300, 400].forEach((xt) => ctx.fillText(String(xt), toX(xt), mainY + mainH + 6));

    valErgRho.textContent = `ρ = ${ergRho.toFixed(2)}`;
    ergReadout.textContent = `n_eff ≈ ${Math.round(nEff)} / ${ERG_N} (${vif.toFixed(1)}× var inflation)`;

    const eqKey = ergRho.toFixed(2);
    if (eqKey !== ergEqKey) {
      ergEqKey = eqKey;
      ergEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Variance</span>${renderInlineMath(`\\mathrm{Var}(\\bar{X}_{${ERG_N}}) \\approx \\frac{\\sigma^2}{${ERG_N}} \\cdot \\hl{ergodic-vif}{amber}{\\frac{1 + ${ergRho.toFixed(2)}}{1 - ${ergRho.toFixed(2)}}} = \\hl{ergodic-vif}{amber}{${vif.toFixed(1)}} \\times \\frac{1}{${ERG_N}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Effective n</span>${renderInlineMath(`n_{\\mathrm{eff}} \\approx ${ERG_N} \\cdot \\frac{1 - ${ergRho.toFixed(2)}}{1 + ${ergRho.toFixed(2)}} \\approx \\mathbf{${Math.round(nEff)}}`, false)} &nbsp;(${ergRho >= 0.8 ? 'sticky chains masquerade as way more data than you really have!' : 'independent draws mix cleanly.'})</div>`;
    }
    syncSwatches();
  }

  ergPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ergRho = Number(btn.dataset.rho ?? 0);
      slErgRho.value = String(ergRho);
      ergPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      computeErgData();
      drawErgodic();
    });
  });

  slErgRho.addEventListener('input', () => {
    ergRho = Number(slErgRho.value);
    ergPresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.rho) - ergRho) < 0.001 ? 'true' : 'false'),
    );
    computeErgData();
    drawErgodic();
  });

  q('#erg-reroll-btn').addEventListener('click', () => {
    ergSeed += 29;
    computeErgData();
    drawErgodic();
  });

  // =========================================================================
  // Shared swatch sync, animation pulse, resize & theme listeners
  // =========================================================================
  function syncSwatches() {
    const stCol = stAlpha < 1.99 ? (stAlpha <= 1.01 ? T.crimson : T.purple) : T.blue;
    const stBad = stScaleMode === 'sqrt' && stAlpha < 1.95;
    const evtCol =
      evtMode === 'gumbel' ? T.blue : evtMode === 'frechet' ? T.crimson : evtMode === 'weibull' ? T.teal : T.purple;
    const ergCol = ergRho >= 0.8 ? T.crimson : T.blue;
    q('#sw-st-hist').style.background = rgba(stBad ? T.crimson : T.blue, 0.45);
    q('#sw-st-pdf').style.background = rgba(stCol, 0.95);
    q('#sw-st-norm').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-evt-hist').style.background = rgba(evtCol, 0.35);
    q('#sw-evt-pdf').style.background = rgba(evtCol, 0.95);
    q('#sw-evt-ref').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-mul-hist').style.background = rgba(T.blue, 0.52);
    q('#sw-mul-med').style.borderColor = rgba(T.teal, 0.95);
    q('#sw-mul-mean').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-erg-path').style.background = rgba(ergCol, 0.92);
    q('#sw-erg-true').style.background = rgba(ergRho >= 0.8 ? T.crimson : T.amber, 0.28);
    q('#sw-erg-iid').style.borderColor = rgba(T.teal, 0.95);
  }

  function redrawAll() {
    syncSwatches();
    drawStable();
    drawEvt();
    drawMult();
    drawErgodic();
  }

  computeStableData();
  computeEvtData();
  computeMulData();
  computeErgData();
  redrawAll();

  let rafId = 0;
  let lastTs: number | null = null;
  let disposed = false;

  function tick(ts: number) {
    if (disposed) return;
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (stPulse > 0) {
      stPulse = Math.max(0, stPulse - dt * 4.5);
      drawStable();
    }
    rafId = requestAnimationFrame(tick);
  }
  if (!reducedMotion) {
    rafId = requestAnimationFrame(tick);
  }

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });

  const offResize = observeResize([stCanvas, evtCanvas, mulCanvas, ergCanvas], () => {
    const nextW = Math.max(260, Math.floor(stCanvas.getBoundingClientRect().width));
    if (nextW !== stLastW) {
      stLastW = nextW;
      redrawAll();
    }
  });

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    offMathHl();
    offTheme();
    offResize();
  };
}
