import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  type MathHighlightDef,
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
} from '../../../src/components/VizStage';

const RAIN_NETS = 100;
const PERM_INIT_SHUFFLES = 1000;

const PERM_DATASETS: Record<string, { trt: number[]; ctl: number[]; label: string }> = {
  effect: {
    label: 'Real Gap',
    trt: [11.2, 10.6, 12.0, 9.8, 11.5, 10.9, 12.4, 10.2],
    ctl: [8.1, 8.9, 7.6, 9.3, 8.4, 9.0, 7.8, 8.7],
  },
  border: {
    label: 'Borderline',
    trt: [10.8, 9.4, 11.3, 8.9, 10.5, 9.1, 11.0, 9.8],
    ctl: [8.2, 9.6, 7.9, 9.4, 8.5, 8.0, 9.0, 8.2],
  },
  noise: {
    label: 'Pure Noise',
    trt: [9.8, 8.4, 10.5, 8.9, 9.1, 10.2, 8.6, 9.5],
    ctl: [9.3, 8.8, 10.1, 8.2, 9.6, 8.5, 9.9, 8.4],
  },
  skew: {
    label: 'Outlier Skew',
    trt: [18.5, 8.9, 9.2, 8.5, 9.6, 8.8, 9.1, 9.4],
    ctl: [8.2, 8.6, 7.9, 8.4, 8.1, 8.7, 7.8, 8.3],
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  c: 'A 95% confidence interval promises long-run procedure coverage across repeated samples, not that a fixed $\\mu$ jumps into one finished interval. Estimating $\\sigma$ with $s$ at $n = 4$ fattens the sampling distribution into $t_3$, forcing the wider $t^* \\approx 3.18$ cutoff (naive $z^* = 1.96$ drops coverage to ~86%).',
  b: 'Both stopping rules yield proportional likelihood curves peaking at $\\hat{\\theta} = 0.75$ (constant ratio 4), yet $p$-values integrate over hypothetical unobserved data governed by the stopping rule—giving $p_{\\mathrm{Bin}} = 0.073$ vs. $p_{\\mathrm{NegBin}} = 0.033$ on identical flips.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'student-t-crit': {
    label: 'Student-t Critical Multiplier',
    color: 'purple',
    tip: 'Replaces $z^*$ when $\\sigma$ is unknown; estimating noise with $s$ fattens $t_{n-1}$ tails, widening nets so small-$n$ coverage stays honest.',
  },
  'standard-error': {
    label: 'Estimated Standard Error',
    color: 'blue',
    tip: 'Sets each net’s half-width scale from sample spread $s$ and size $n$; shrinking by $1/\\sqrt{n}$ narrows every net as data grows.',
  },
  'perm-extreme-count': {
    label: 'Extreme Tail Count',
    color: 'crimson',
    tip: 'Counts random label shuffles whose gap reaches at least $|\\Delta_{\\mathrm{obs}}|$; these crimson bars measure how easily pure chance mimics your effect.',
  },
  'perm-total-deals': {
    label: 'Total Shuffles Plus Observed',
    color: 'blue',
    tip: 'Adds the observed labeling to all $B$ random deals, guaranteeing $p_{\\mathrm{perm}} > 0$ and keeping the exact permutation test strictly valid.',
  },
  'bayes-hpd': {
    label: 'Bayesian 90% HPD Interval',
    color: 'teal',
    tip: 'Concentrates 90% posterior mass just below the minimal sufficient statistic $x_{(1)}$, guaranteeing the interval never spills into impossible values $\\theta > x_{(1)}$.',
  },
  'freq-mean-ci': {
    label: 'Mean-Based Frequentist CI',
    color: 'amber',
    tip: 'Averages over unobserved samples via $\\bar{x}$ instead of $x_{(1)}$; wide sample spread pushes the entire 90% interval past $x_{(1)}$ into impossible territory.',
  },
  'impossible-wall': {
    label: 'Impossible Parameter Zone',
    color: 'crimson',
    tip: 'Since failure times satisfy $x_i \\ge \\theta$, observing $x_{(1)} = 12$ assigns zero likelihood to every $\\theta > 12$, creating a hard boundary wall.',
  },
};

const RAIN_HL_KEYS = new Set(['student-t-crit', 'standard-error']);
const PERM_HL_KEYS = new Set(['perm-extreme-count', 'perm-total-deals']);
const SPLIT_HL_KEYS = new Set(['bayes-hpd', 'freq-mean-ci', 'impossible-wall']);

// Lanczos log-gamma approximation for exact Student-t PDF & quantiles
function logGamma(z: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
    0.001208650973866179, -0.000005395239384953,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += c[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function studentTPdf(x: number, df: number): number {
  const logC = logGamma((df + 1) / 2) - logGamma(df / 2) - 0.5 * Math.log(df * Math.PI);
  return Math.exp(logC - ((df + 1) / 2) * Math.log(1 + (x * x) / df));
}

function studentTCdf(x: number, df: number): number {
  if (x === 0) return 0.5;
  const ax = Math.abs(x);
  // 120-step Simpson integration from 0 to ax (fast & accurate for df >= 2, ax <= 20)
  const steps = 120;
  const h = ax / steps;
  let sum = studentTPdf(0, df) + studentTPdf(ax, df);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 === 1 ? 4 : 2) * studentTPdf(i * h, df);
  }
  const area = (h / 3) * sum;
  return x > 0 ? Math.min(1, 0.5 + area) : Math.max(0, 0.5 - area);
}

const tQuantCache = new Map<string, number>();
function tQuantile(p: number, df: number): number {
  const key = `${p.toFixed(4)}|${df}`;
  const hit = tQuantCache.get(key);
  if (hit !== undefined) return hit;
  let lo = 0;
  let hi = df <= 2 ? 15 : 8;
  while (studentTCdf(hi, df) < p && hi < 50) hi *= 1.5;
  for (let i = 0; i < 42; i++) {
    const mid = 0.5 * (lo + hi);
    if (studentTCdf(mid, df) < p) lo = mid;
    else hi = mid;
  }
  const ans = 0.5 * (lo + hi);
  tQuantCache.set(key, ans);
  return ans;
}

function zQuantile(lvl: number): number {
  if (Math.abs(lvl - 0.9) < 0.01) return 1.644854;
  if (Math.abs(lvl - 0.99) < 0.01) return 2.575829;
  return 1.959964;
}

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  const m = Math.min(k, n - k);
  for (let i = 1; i <= m; i++) r = (r * (n - i + 1)) / i;
  return r;
}

function gamma3Cdf(s: number): number {
  return 1 - Math.exp(-s) * (1 + s + 0.5 * s * s);
}

function gamma3Inv(p: number): number {
  let lo = 0;
  let hi = 25;
  for (let i = 0; i < 55; i++) {
    const mid = 0.5 * (lo + hi);
    if (gamma3Cdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}
const G3_Q05 = gamma3Inv(0.05); // ~0.8177
const G3_Q95 = gamma3Inv(0.95); // ~6.2958

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) {
    canvas.style.height = target;
  }
}

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  let activeHl: string | null = null;

  // =========================================================================
  // Stage 8.1 — 100 Falling CI Nets & Student-t Tails
  // =========================================================================
  const rainCanvas = q<HTMLCanvasElement>('#canvas-rainstorm');
  const rainCritBtns = qa<HTMLButtonElement>('.rain-crit');
  const rainLvlBtns = qa<HTMLButtonElement>('.rain-lvl');
  const rainPresetBtns = qa<HTMLButtonElement>('.rain-preset');
  const slRainN = q<HTMLInputElement>('#sl-rain-n');
  const valRainN = q<HTMLElement>('#val-rain-n');
  const rainReadout = q<HTMLElement>('#rain-readout');
  const rainEq = q<HTMLElement>('#rain-eq');

  let rainCritMode: 't' | 'z' = 't';
  let rainLvl = 0.95;
  let rainN = 6;
  let rainSeed = 801;
  let rainEqKey = '';
  let rainSamples: Array<{ mean: number; se: number }> = [];

  function generateRainSamples() {
    const rng = createSeededRng(rainSeed);
    rainSamples = [];
    for (let i = 0; i < RAIN_NETS; i++) {
      const xs: number[] = [];
      let sum = 0;
      for (let k = 0; k < rainN; k++) {
        const v = standardNormalSample(rng);
        xs.push(v);
        sum += v;
      }
      const mean = sum / rainN;
      let ss = 0;
      for (let k = 0; k < rainN; k++) ss += (xs[k] - mean) * (xs[k] - mean);
      const s = Math.sqrt(Math.max(1e-8, ss / (rainN - 1)));
      rainSamples.push({ mean, se: s / Math.sqrt(rainN) });
    }
  }

  function drawRainstorm() {
    const rectW = Math.max(260, Math.floor(rainCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 460 : 330;
    syncCanvasHeight(rainCanvas, cssH);
    const { ctx, w, h } = fitCanvas(rainCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const df = rainN - 1;
    const alphaHalf = (1 - rainLvl) / 2;
    const tCrit = tQuantile(1 - alphaHalf, df);
    const zCrit = zQuantile(rainLvl);
    const activeCrit = rainCritMode === 't' ? tCrit : zCrit;

    const padL = 32;
    const padR = 16;
    const padT = 28;
    const padB = 30;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 215 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.52, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 215 + 44, w: w - padL - padR, h: h - (padT + 215 + 44) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - padR - (lBox.x + lBox.w + 42), h: h - padT - padB };

    // --- Left/Top: 100 Falling CI Nets ---
    const rainHl = activeHl && RAIN_HL_KEYS.has(activeHl) ? activeHl : null;
    const leftDim = rainHl === 'student-t-crit' ? 0.42 : 1;
    const rightDim = rainHl === 'standard-error' ? 0.42 : 1;

    const xSpan = rainN <= 5 ? 3.2 : rainN <= 12 ? 2.1 : 1.1;
    const toLX = (v: number) => lBox.x + ((v + xSpan) / (2 * xSpan)) * lBox.w;
    const rowStep = lBox.h / RAIN_NETS;

    if (rainHl === 'standard-error') {
      ctx.save();
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.08 : 0.05);
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.45 : 0.35);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(lBox.x - 4, lBox.y - 2, lBox.w + 8, lBox.h + 4, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    let hits = 0;
    let seSum = 0;
    let focusIdx = Math.floor(RAIN_NETS * 0.48);
    let focusBest = Infinity;
    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // True parameter vertical line mu = 0
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.95 * leftDim);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(toLX(0), lBox.y);
    ctx.lineTo(toLX(0), lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < RAIN_NETS; i++) {
      const { mean, se } = rainSamples[i];
      seSum += se;
      const lo = mean - activeCrit * se;
      const hi = mean + activeCrit * se;
      const caught = lo <= 0 && hi >= 0;
      if (caught) hits++;
      if (caught && toLX(lo) > lBox.x + 8 && toLX(hi) < lBox.x + lBox.w - 8) {
        const dist = Math.abs(i - RAIN_NETS * 0.48);
        if (dist < focusBest) {
          focusBest = dist;
          focusIdx = i;
        }
      }
      const y = lBox.y + (i + 0.5) * rowStep;
      const isSeHl = rainHl === 'standard-error';
      const baseAlpha = caught ? (T.dark ? 0.62 : 0.54) : 0.95;
      const alpha = isSeHl ? (caught ? 0.86 : 0.72) : baseAlpha * leftDim;
      const col = caught ? rgba(T.blue, alpha) : rgba(T.crimson, alpha);
      ctx.strokeStyle = col;
      ctx.lineWidth = isSeHl ? (caught ? 1.6 : 1.9) : caught ? 1.2 : 1.9;
      ctx.beginPath();
      ctx.moveTo(toLX(lo), y);
      ctx.lineTo(toLX(hi), y);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(toLX(mean), y, caught ? (isSeHl ? 1.6 : 1.3) : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    if (rainHl === 'standard-error') {
      const fs = rainSamples[focusIdx];
      const fy = lBox.y + (focusIdx + 0.5) * rowStep;
      const fLo = toLX(fs.mean - activeCrit * fs.se);
      const fMid = toLX(fs.mean);
      const fHi = toLX(fs.mean + activeCrit * fs.se);

      // Soft halo around one representative net to spotlight its ±crit·SE scale
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.42 : 0.34);
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fLo, fy);
      ctx.lineTo(fHi, fy);
      ctx.stroke();

      ctx.strokeStyle = rgba(T.blue, 1);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fLo, fy);
      ctx.lineTo(fHi, fy);
      ctx.stroke();

      // End ticks and center dot
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fLo, fy - 5);
      ctx.lineTo(fLo, fy + 5);
      ctx.moveTo(fHi, fy - 5);
      ctx.lineTo(fHi, fy + 5);
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.beginPath();
      ctx.arc(fMid, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    if (rainHl === 'standard-error') {
      const fs = rainSamples[focusIdx];
      const fy = clamp(lBox.y + (focusIdx + 0.5) * rowStep - 12, lBox.y + 4, lBox.y + lBox.h - 20);
      const fMid = clamp(toLX(fs.mean), lBox.x + 58, lBox.x + lBox.w - 58);
      ctx.save();
      const labelTxt = `half-width = crit · ${fs.se.toFixed(2)}`;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(labelTxt).width;
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.strokeStyle = rgba(T.blue, 0.85);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(fMid - tw / 2 - 5, fy - 13, tw + 10, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(T.blue, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelTxt, fMid, fy - 4.5);
      ctx.restore();
    }

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`100 Nets: ${hits} caught μ = 0, ${RAIN_NETS - hits} missed`, lBox.x, lBox.y - 21);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [-xSpan, 0, xSpan].forEach((xt, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(xt === 0 ? 'μ = 0' : xt.toFixed(1), toLX(xt), lBox.y + lBox.h + 6);
    });

    // --- Right/Bottom: Student-t vs Normal N(0, 1) ---
    const zSpan = 4.6;
    const yMax = 0.50;
    const toRX = (x: number) => rBox.x + ((x + zSpan) / (2 * zSpan)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - Math.min(rBox.h, (d / yMax) * rBox.h);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94 * (rainHl === 'standard-error' ? 0.65 : 1));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Student t (df = ${df}) vs. Normal N(0, 1)`, rBox.x, rBox.y - 21);

    const isCritHl = rainHl === 'student-t-crit';

    // Tail shading under t curve past activeCrit
    const tailCol = rainCritMode === 't' ? T.purple : T.crimson;
    const tailAlpha = isCritHl ? (T.dark ? 0.50 : 0.38) : (T.dark ? 0.34 : 0.24) * rightDim;
    ctx.fillStyle = rgba(tailCol, tailAlpha);
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      const start = sgn === -1 ? -zSpan : activeCrit;
      const end = sgn === -1 ? -activeCrit : zSpan;
      ctx.moveTo(toRX(start), rBox.y + rBox.h);
      for (let i = 0; i <= 40; i++) {
        const xv = start + (i / 40) * (end - start);
        ctx.lineTo(toRX(xv), toRY(studentTPdf(xv, df)));
      }
      ctx.lineTo(toRX(end), rBox.y + rBox.h);
      ctx.closePath();
      ctx.fill();
    }

    // Normal dashed reference
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, isCritHl ? 0.42 : 0.95 * rightDim);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xv = -zSpan + (i / 140) * (2 * zSpan);
      const px = toRX(xv);
      const py = toRY(normalPdf(xv));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Student-t curve
    const traceTCurve = () => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const xv = -zSpan + (i / 140) * (2 * zSpan);
        const px = toRX(xv);
        const py = toRY(studentTPdf(xv, df));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };
    if (isCritHl) {
      ctx.save();
      ctx.strokeStyle = rgba(T.purple, T.dark ? 0.34 : 0.24);
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      traceTCurve();
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.purple, isCritHl ? 1 : 0.98 * rightDim);
    ctx.lineWidth = isCritHl ? 3.2 : 2.4;
    traceTCurve();
    ctx.stroke();

    // Critical marker lines
    ctx.save();
    for (const sgn of [-1, 1]) {
      const cx = toRX(clamp(sgn * activeCrit, -zSpan, zSpan));
      if (isCritHl) {
        ctx.strokeStyle = rgba(tailCol, T.dark ? 0.32 : 0.22);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx, rBox.y + 16);
        ctx.lineTo(cx, rBox.y + rBox.h);
        ctx.stroke();
      }
      ctx.setLineDash(isCritHl ? [4, 2] : [3, 3]);
      ctx.strokeStyle = rgba(tailCol, isCritHl ? 1 : 0.95 * rightDim);
      ctx.lineWidth = isCritHl ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, rBox.y + 16);
      ctx.lineTo(cx, rBox.y + rBox.h);
      ctx.stroke();
    }
    ctx.restore();

    if (isCritHl) {
      const pillTxt = `±${activeCrit.toFixed(2)}`;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const pw = ctx.measureText(pillTxt).width + 12;
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.strokeStyle = rgba(tailCol, 0.92);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(rBox.x + rBox.w / 2 - pw / 2, rBox.y - 2, pw, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(tailCol, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillTxt, rBox.x + rBox.w / 2, rBox.y + 6.5);
    } else {
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(tailCol, 0.96 * rightDim);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`±${activeCrit.toFixed(2)}`, rBox.x + rBox.w / 2, rBox.y);
    }

    ctx.strokeStyle = rgba(T.muted, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    [-4, -2, 0, 2, 4].forEach((xt) => {
      ctx.fillText(xt > 0 ? `+${xt}` : String(xt), toRX(xt), rBox.y + rBox.h + 6);
    });

    valRainN.textContent = `n = ${rainN} (ν = ${df})`;
    const trueCovZ = Math.round((2 * studentTCdf(zCrit, df) - 1) * 100);
    const avgSe = seSum / RAIN_NETS;
    rainReadout.textContent =
      rainCritMode === 't'
        ? `caught ${hits}/100 | target ${Math.round(rainLvl * 100)}% (t* = ${tCrit.toFixed(2)})`
        : `caught ${hits}/100 | true cov ≈ ${trueCovZ}% (z* = ${zCrit.toFixed(2)})`;

    const eqKey = `${rainCritMode}|${rainLvl}|${rainN}|${rainSeed}`;
    if (eqKey !== rainEqKey) {
      rainEqKey = eqKey;
      const lvlPct = Math.round(rainLvl * 100);
      rainEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Cutoff</span>${renderInlineMath(`\\hl{student-t-crit}{purple}{t^*_{${alphaHalf.toFixed(3)},\\,${df}}} = \\mathbf{${tCrit.toFixed(2)}}`, false)} &nbsp;vs.&nbsp; ${renderInlineMath(`z^* = ${zCrit.toFixed(2)}`, false)} &nbsp;·&nbsp; avg ${renderInlineMath(`\\hl{standard-error}{blue}{s/\\sqrt{${rainN}}} \\approx ${avgSe.toFixed(2)}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Coverage</span>${
          rainCritMode === 't'
            ? `Honest ${renderInlineMath(`\\hl{student-t-crit}{purple}{t_{${df}}}`, false)} nets match ${renderInlineMath(`${lvlPct}\\%`, false)} long-run coverage exactly.`
            : `Naive ${renderInlineMath('z^*', false)} shrinks true coverage to ${renderInlineMath(`\\mathbf{${trueCovZ}\\%}`, false)} at ${renderInlineMath(`n = ${rainN}`, false)}!`
        }</div>`;
    }
  }

  rainCritBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rainCritMode = btn.dataset.crit === 'z' ? 'z' : 't';
      rainCritBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawRainstorm();
    });
  });
  rainLvlBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rainLvl = Number(btn.dataset.lvl ?? 0.95);
      rainLvlBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawRainstorm();
    });
  });
  rainPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rainN = Number(btn.dataset.n ?? 6);
      slRainN.value = String(rainN);
      generateRainSamples();
      drawRainstorm();
    });
  });
  slRainN.addEventListener('input', () => {
    rainN = Number(slRainN.value);
    generateRainSamples();
    drawRainstorm();
  });
  q('#rain-drop-btn').addEventListener('click', () => {
    rainSeed += 13;
    generateRainSamples();
    drawRainstorm();
  });

  // =========================================================================
  // Stage 8.2 — Permutation Shuffled Deck
  // =========================================================================
  const permCanvas = q<HTMLCanvasElement>('#canvas-perm');
  const permPresetBtns = qa<HTMLButtonElement>('.perm-preset');
  const permReadout = q<HTMLElement>('#perm-readout');
  const permEq = q<HTMLElement>('#perm-eq');

  let permKey = 'effect';
  let permRng = createSeededRng(1401);
  let permPool: number[] = [];
  let permObs = 0;
  let permLastDeck: number[] = [];
  let permLastDiff = 0;
  let permNullDiffs: number[] = [];
  let permEqKey = '';

  function meanOf(arr: number[], start: number, end: number): number {
    let s = 0;
    for (let i = start; i < end; i++) s += arr[i];
    return s / (end - start);
  }

  function shuffleDeck(): number[] {
    const d = permPool.slice();
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(permRng() * (i + 1));
      const tmp = d[i];
      d[i] = d[j];
      d[j] = tmp;
    }
    return d;
  }

  function addShuffles(count: number) {
    for (let i = 0; i < count; i++) {
      const d = shuffleDeck();
      const diff = meanOf(d, 0, 8) - meanOf(d, 8, 16);
      permNullDiffs.push(diff);
      if (i === count - 1) {
        permLastDeck = d;
        permLastDiff = diff;
      }
    }
  }

  function resetPerm(initCount: number) {
    const ds = PERM_DATASETS[permKey];
    permPool = ds.trt.concat(ds.ctl);
    permObs = meanOf(ds.trt, 0, 8) - meanOf(ds.ctl, 0, 8);
    permRng = createSeededRng(1401 + permKey.charCodeAt(0) * 17);
    permNullDiffs = [];
    permLastDeck = permPool.slice();
    permLastDiff = permObs;
    if (initCount > 0) addShuffles(initCount);
  }

  function drawPerm() {
    const rectW = Math.max(260, Math.floor(permCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 430 : 315;
    syncCanvasHeight(permCanvas, cssH);
    const { ctx, w, h } = fitCanvas(permCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 16;
    const padR = 16;
    const padT = 28;
    const padB = 30;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 170 }
      : { x: padL, y: padT, w: (w - padL - padR - 36) * 0.43, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 170 + 44, w: w - padL - padR, h: h - (padT + 170 + 44) - padB }
      : { x: lBox.x + lBox.w + 36, y: padT, w: w - padR - (lBox.x + lBox.w + 36), h: h - padT - padB };

    // --- Left/Top: 16 shuffled playing cards ---
    const permHl = activeHl && PERM_HL_KEYS.has(activeHl) ? activeHl : null;

    ctx.save();
    if (permHl === 'perm-extreme-count') {
      ctx.globalAlpha = 0.44;
    } else if (permHl === 'perm-total-deals') {
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.08 : 0.05);
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.50 : 0.38);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(lBox.x - 5, lBox.y - 2, lBox.w + 10, lBox.h + 4, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Latest Shuffle (Δ* = ${permLastDiff >= 0 ? '+' : ''}${permLastDiff.toFixed(2)})`, lBox.x, lBox.y - 21);

    const gapC = 6;
    const cardW = (lBox.w - 3 * gapC) / 4;
    const cardH = (lBox.h - 42) / 4;
    const drawGroup = (label: string, startIdx: number, yOff: number, col: [number, number, number]) => {
      const m = meanOf(permLastDeck, startIdx, startIdx + 8);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(col, 0.98);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`${label}  (mean = ${m.toFixed(2)})`, lBox.x, yOff);

      for (let i = 0; i < 8; i++) {
        const row = Math.floor(i / 4);
        const colI = i % 4;
        const cx = lBox.x + colI * (cardW + gapC);
        const cy = yOff + 17 + row * (cardH + gapC);
        ctx.fillStyle = rgba(col, T.dark ? 0.22 : 0.14);
        ctx.strokeStyle = rgba(col, 0.72);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cardW, cardH - 4, 5);
        ctx.fill();
        ctx.stroke();

        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(T.fg, 0.95);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(permLastDeck[startIdx + i].toFixed(1), cx + cardW / 2, cy + (cardH - 4) / 2);
      }
    };

    const g1Y = lBox.y + 4;
    drawGroup('Shuffled Treatment', 0, g1Y, T.amber);
    const g2Y = g1Y + 2 * (cardH + gapC) + 26;
    drawGroup('Shuffled Control', 8, g2Y, T.blue);
    ctx.restore();

    // --- Right/Bottom: Permutation null histogram ---
    const absObs = Math.abs(permObs);
    let span = Math.max(2.6, absObs * 1.35);
    for (let i = 0; i < permNullDiffs.length; i++) {
      if (Math.abs(permNullDiffs[i]) * 1.05 > span) span = Math.min(6.0, Math.abs(permNullDiffs[i]) * 1.08);
    }
    const bins = 28;
    const bw = (2 * span) / bins;
    const counts = new Float64Array(bins);
    const tailFlags = new Uint8Array(bins);
    let extremeCount = 0;
    for (let i = 0; i < permNullDiffs.length; i++) {
      const d = permNullDiffs[i];
      if (Math.abs(d) >= absObs - 1e-9) extremeCount++;
      const bi = clamp(Math.floor((d + span) / bw), 0, bins - 1);
      counts[bi]++;
      const center = -span + (bi + 0.5) * bw;
      if (Math.abs(center) >= absObs) tailFlags[bi] = 1;
    }
    let maxC = 1;
    for (let b = 0; b < bins; b++) if (counts[b] > maxC) maxC = counts[b];

    const toRX = (v: number) => rBox.x + ((v + span) / (2 * span)) * rBox.w;
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Null Distribution (${permNullDiffs.length} shuffles)`, rBox.x, rBox.y - 21);

    if (permHl === 'perm-extreme-count') {
      ctx.save();
      ctx.fillStyle = rgba(T.crimson, T.dark ? 0.14 : 0.09);
      const lx = Math.max(rBox.x, toRX(-absObs));
      const rx = Math.min(rBox.x + rBox.w, toRX(absObs));
      if (lx > rBox.x) ctx.fillRect(rBox.x, rBox.y, lx - rBox.x, rBox.h);
      if (rx < rBox.x + rBox.w) ctx.fillRect(rx, rBox.y, rBox.x + rBox.w - rx, rBox.h);
      ctx.restore();
    } else if (permHl === 'perm-total-deals') {
      ctx.save();
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.09 : 0.06);
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.65 : 0.52);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(rBox.x - 4, rBox.y - 2, rBox.w + 8, rBox.h + 4, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const pxBw = rBox.w / bins;
    for (let b = 0; b < bins; b++) {
      if (counts[b] <= 0) continue;
      const bh = (counts[b] / maxC) * (rBox.h * 0.88);
      const bx = rBox.x + b * pxBw + 0.5;
      const by = rBox.y + rBox.h - bh;
      const bwPx = Math.max(1, pxBw - 1);
      if (tailFlags[b]) {
        if (permHl === 'perm-extreme-count') {
          ctx.save();
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.36 : 0.25);
          ctx.fillRect(bx - 2, by - 2, bwPx + 4, bh + 2);
          ctx.restore();
        }
        ctx.fillStyle = rgba(T.crimson, permHl === 'perm-extreme-count' ? 1 : 0.85);
        ctx.fillRect(bx, by, bwPx, bh);
      } else {
        const nullAlpha =
          permHl === 'perm-extreme-count'
            ? T.dark ? 0.20 : 0.16
            : permHl === 'perm-total-deals'
              ? T.dark ? 0.78 : 0.68
              : T.dark ? 0.52 : 0.42;
        ctx.fillStyle = rgba(T.blue, nullAlpha);
        ctx.fillRect(bx, by, bwPx, bh);
      }
    }

    // Observed ±|Δ_obs| vertical lines
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, permHl === 'perm-extreme-count' ? 1 : 0.96);
    ctx.lineWidth = permHl === 'perm-extreme-count' ? 2.6 : 1.9;
    for (const sgn of [-1, 1]) {
      const ox = toRX(sgn * absObs);
      ctx.beginPath();
      ctx.moveTo(ox, rBox.y);
      ctx.lineTo(ox, rBox.y + rBox.h);
      ctx.stroke();
    }
    ctx.restore();

    if (permHl === 'perm-extreme-count') {
      const badge = `extreme = ${extremeCount}`;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const bwTag = ctx.measureText(badge).width + 10;
      const bxTag = rBox.x + rBox.w - bwTag - 4;
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.strokeStyle = rgba(T.crimson, 0.92);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(bxTag, rBox.y + 4, bwTag, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, bxTag + bwTag / 2, rBox.y + 12.5);
    } else if (permHl === 'perm-total-deals') {
      const badge = `1 + B = ${1 + permNullDiffs.length}`;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const bwTag = ctx.measureText(badge).width + 10;
      const bxTag = rBox.x + rBox.w - bwTag - 4;
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.strokeStyle = rgba(T.blue, 0.92);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(bxTag, rBox.y + 4, bwTag, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, bxTag + bwTag / 2, rBox.y + 12.5);
    }

    ctx.strokeStyle = rgba(T.muted, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-span * 0.75, 0, span * 0.75].forEach((xt) => {
      ctx.fillText(xt === 0 ? '0' : (xt > 0 ? `+${xt.toFixed(1)}` : xt.toFixed(1)), toRX(xt), rBox.y + rBox.h + 6);
    });

    const pPerm = (1 + extremeCount) / (1 + permNullDiffs.length);
    permReadout.textContent = `B = ${permNullDiffs.length} | extreme = ${extremeCount} | p ≈ ${pPerm.toFixed(4)}`;

    const eqKey = `${permKey}|${permNullDiffs.length}|${extremeCount}`;
    if (eqKey !== permEqKey) {
      permEqKey = eqKey;
      permEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Observed</span>${renderInlineMath(`\\Delta_{\\mathrm{obs}} = ${permObs >= 0 ? '+' : ''}${permObs.toFixed(2)}`, false)} &nbsp;(from ${PERM_DATASETS[permKey].label} deck)</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Tail</span>${renderInlineMath(`p_{\\mathrm{perm}} = \\frac{1 + \\hl{perm-extreme-count}{crimson}{${extremeCount}}}{\\hl{perm-total-deals}{blue}{1 + ${permNullDiffs.length}}} = \\mathbf{${pPerm.toFixed(4)}}`, false)} &nbsp;(${pPerm < 0.05 ? 'unlikely under pure label shuffling!' : 'easy for random shuffling to match.'})</div>`;
    }
  }

  permPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      permKey = btn.dataset.perm ?? 'effect';
      permPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      resetPerm(PERM_INIT_SHUFFLES);
      drawPerm();
    });
  });
  q('#perm-one-btn').addEventListener('click', () => {
    addShuffles(1);
    drawPerm();
  });
  q('#perm-many-btn').addEventListener('click', () => {
    addShuffles(200);
    drawPerm();
  });
  q('#perm-reset-btn').addEventListener('click', () => {
    resetPerm(0);
    drawPerm();
  });

  // =========================================================================
  // Stage 8.3 — Jaynes' Paradox & Stopping-Rule Split
  // =========================================================================
  const splitCanvas = q<HTMLCanvasElement>('#canvas-split');
  const splitModeBtns = qa<HTMLButtonElement>('.split-mode');
  const splitDWrap = q<HTMLElement>('#split-d-wrap');
  const splitKWrap = q<HTMLElement>('#split-k-wrap');
  const slSplitD = q<HTMLInputElement>('#sl-split-d');
  const slSplitK = q<HTMLInputElement>('#sl-split-k');
  const valSplitD = q<HTMLElement>('#val-split-d');
  const valSplitK = q<HTMLElement>('#val-split-k');
  const splitReadout = q<HTMLElement>('#split-readout');
  const splitEq = q<HTMLElement>('#split-eq');

  let splitMode: 'jaynes' | 'stopping' = 'jaynes';
  let splitD = 3.0;
  let splitK = 9;
  let splitEqKey = '';

  function drawSplit() {
    const rectW = Math.max(260, Math.floor(splitCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560 && splitMode === 'stopping';
    const cssH = stacked ? 410 : 315;
    syncCanvasHeight(splitCanvas, cssH);
    const { ctx, w, h } = fitCanvas(splitCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const splitHl = activeHl && SPLIT_HL_KEYS.has(activeHl) ? activeHl : null;

    if (splitMode === 'jaynes') {
      const xmin = 12;
      const x2 = xmin + splitD;
      const x3 = xmin + 2 * splitD;
      const xbar = (xmin + x2 + x3) / 3;
      const freqLo = xbar - G3_Q95 / 3;
      const freqHi = xbar - G3_Q05 / 3;
      const hpdLo = xmin - Math.log(10) / 3;
      const hpdHi = xmin;

      const tLo = 9.8;
      const tHi = Math.max(16.2, freqHi + 0.9);
      const padL = 24;
      const padR = 20;
      const padT = 32;
      const padB = 34;
      const pw = w - padL - padR;
      const ph = h - padT - padB;
      const toX = (v: number) => padL + ((v - tLo) / (tHi - tLo)) * pw;
      const yAxis = padT + ph;

      const wallDim = splitHl && splitHl !== 'impossible-wall' ? 0.50 : 1;
      const bayesDim = splitHl && splitHl !== 'bayes-hpd' ? 0.36 : 1;
      const freqDim = splitHl && splitHl !== 'freq-mean-ci' ? 0.36 : 1;

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Jaynes’ Truncated Exponential: x = (${xmin}, ${x2.toFixed(1)}, ${x3.toFixed(1)})`, padL, 7);

      // Impossible region theta > 12 (crimson tint + diagonal stripes)
      const wallX = toX(xmin);
      const isWallHl = splitHl === 'impossible-wall';
      ctx.fillStyle = rgba(T.crimson, (isWallHl ? (T.dark ? 0.26 : 0.18) : (T.dark ? 0.14 : 0.09)) * wallDim);
      ctx.fillRect(wallX, padT, padL + pw - wallX, ph);
      ctx.save();
      ctx.beginPath();
      ctx.rect(wallX, padT, padL + pw - wallX, ph);
      ctx.clip();
      ctx.strokeStyle = rgba(T.crimson, (isWallHl ? (T.dark ? 0.38 : 0.28) : (T.dark ? 0.2 : 0.14)) * wallDim);
      ctx.lineWidth = isWallHl ? 1.5 : 1;
      for (let x = wallX - ph; x < padL + pw + ph; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, padT + ph);
        ctx.lineTo(x + ph, padT);
        ctx.stroke();
      }
      ctx.restore();

      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.crimson, (isWallHl ? 1 : 0.95) * wallDim);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('IMPOSSIBLE (θ > 12)', padL + pw - 8, padT + 8);

      // Hard brick wall at theta = 12
      if (isWallHl) {
        ctx.save();
        ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.34 : 0.24);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(wallX, padT);
        ctx.lineTo(wallX, yAxis);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.crimson, (isWallHl ? 1 : 0.95) * wallDim);
      ctx.lineWidth = isWallHl ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(wallX, padT);
      ctx.lineTo(wallX, yAxis);
      ctx.stroke();

      // Exact Bayesian posterior p(theta | x) = 3 exp(-3(12 - theta)) for theta <= 12
      const isBayesHl = splitHl === 'bayes-hpd';
      const toY = (d: number) => yAxis - (d / 3.55) * (ph * 0.72);
      ctx.beginPath();
      ctx.moveTo(toX(tLo), yAxis);
      for (let i = 0; i <= 120; i++) {
        const tv = tLo + (i / 120) * (xmin - tLo);
        ctx.lineTo(toX(tv), toY(3 * Math.exp(-3 * (xmin - tv))));
      }
      ctx.lineTo(wallX, yAxis);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, (isBayesHl ? (T.dark ? 0.42 : 0.34) : (T.dark ? 0.26 : 0.2)) * bayesDim);
      ctx.fill();

      const tracePost = () => {
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const tv = tLo + (i / 120) * (xmin - tLo);
          const px = toX(tv);
          const py = toY(3 * Math.exp(-3 * (xmin - tv)));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };
      if (isBayesHl) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.34 : 0.24);
        ctx.lineWidth = 9;
        tracePost();
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.teal, (isBayesHl ? 1 : 0.98) * bayesDim);
      ctx.lineWidth = isBayesHl ? 3.3 : 2.5;
      tracePost();
      ctx.stroke();

      // 90% Bayesian HPD bar
      const byHpd = padT + ph * 0.84;
      if (isBayesHl) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.38 : 0.28);
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toX(hpdLo), byHpd);
        ctx.lineTo(toX(hpdHi), byHpd);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.teal, 1 * bayesDim);
      ctx.lineWidth = isBayesHl ? 7.5 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toX(hpdLo), byHpd);
      ctx.lineTo(toX(hpdHi), byHpd);
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (isBayesHl) {
        ctx.strokeStyle = rgba(T.card, 0.95);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(toX(hpdLo), byHpd - 5);
        ctx.lineTo(toX(hpdLo), byHpd + 5);
        ctx.moveTo(toX(hpdHi), byHpd - 5);
        ctx.lineTo(toX(hpdHi), byHpd + 5);
        ctx.stroke();
      }
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98 * bayesDim);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`90% HPD [${hpdLo.toFixed(2)}, 12.00]`, padL + 6, byHpd - 12);

      // 90% Frequentist CI bar
      const isFreqHl = splitHl === 'freq-mean-ci';
      const byFreq = padT + ph * 0.56;
      if (isFreqHl) {
        ctx.save();
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.40 : 0.30);
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toX(freqLo), byFreq);
        ctx.lineTo(toX(freqHi), byFreq);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.amber, 1 * freqDim);
      ctx.lineWidth = isFreqHl ? 7.5 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toX(freqLo), byFreq);
      ctx.lineTo(toX(freqHi), byFreq);
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (isFreqHl) {
        ctx.strokeStyle = rgba(T.card, 0.95);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(toX(freqLo), byFreq - 5);
        ctx.lineTo(toX(freqLo), byFreq + 5);
        ctx.moveTo(toX(freqHi), byFreq - 5);
        ctx.lineTo(toX(freqHi), byFreq + 5);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(T.amber, 0.98 * freqDim);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `Freq 90% CI [${freqLo.toFixed(2)}, ${freqHi.toFixed(2)}]`,
        clamp(toX((freqLo + freqHi) / 2), padL + 84, padL + pw - 84),
        byFreq - 8,
      );

      // Axis ticks
      ctx.strokeStyle = rgba(T.muted, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, yAxis);
      ctx.lineTo(padL + pw, yAxis);
      ctx.stroke();

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let t = 10; t <= Math.floor(tHi); t++) {
        ctx.fillText(String(t), toX(t), yAxis + 7);
      }

      const pctBad =
        freqLo >= xmin ? 100 : freqHi <= xmin ? 0 : Math.round(((freqHi - xmin) / (freqHi - freqLo)) * 100);
      valSplitD.textContent = `d = ${splitD.toFixed(2)} (x̄ = ${xbar.toFixed(2)})`;
      splitReadout.textContent =
        pctBad === 100 ? '100% of Freq CI is impossible!' : `${pctBad}% of Freq CI is impossible`;

      const eqKey = `j|${splitD.toFixed(2)}`;
      if (eqKey !== splitEqKey) {
        splitEqKey = eqKey;
        splitEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Bayes HPD</span>${renderInlineMath(`\\hl{bayes-hpd}{teal}{\\left[${hpdLo.toFixed(2)},\\, 12.00\\right]}`, false)} &nbsp;(strictly respects ${renderInlineMath('\\theta \\le x_{(1)} = 12', false)})</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Freq CI</span>${renderInlineMath(`\\hl{freq-mean-ci}{amber}{\\left[${freqLo.toFixed(2)},\\, ${freqHi.toFixed(2)}\\right]}`, false)} &nbsp;(${renderInlineMath(`\\mathbf{${pctBad}\\%}`, false)} inside the impossible zone ${renderInlineMath('\\hl{impossible-wall}{crimson}{\\theta > 12}', false)}!)</div>`;
      }
    } else {
      // Stopping Rules: Binomial vs Negative Binomial under H0: theta = 0.5
      const r = 12 - splitK;
      const pBin = (() => {
        let s = 0;
        for (let k = splitK; k <= 12; k++) s += comb(12, k) * Math.pow(0.5, 12);
        return s;
      })();
      const pNb = (() => {
        let s = 0;
        for (let j = 0; j < r; j++) s += comb(splitK + r - 1, j) * Math.pow(0.5, splitK + r - 1);
        return s;
      })();

      const padL = 20;
      const padR = 20;
      const padT = 32;
      const padB = 34;
      const lBox = stacked
        ? { x: padL, y: padT, w: w - padL - padR, h: 150 }
        : { x: padL, y: padT, w: (w - padL - padR - 36) / 2, h: h - padT - padB };
      const rBox = stacked
        ? { x: padL, y: padT + 150 + 46, w: w - padL - padR, h: h - (padT + 150 + 46) - padB }
        : { x: lBox.x + lBox.w + 36, y: padT, w: (w - padL - padR - 36) / 2, h: h - padT - padB };

      const aliceDim = splitHl === 'freq-mean-ci' ? 0.38 : 1;
      const bobDim = splitHl === 'bayes-hpd' ? 0.38 : 1;
      const isTailHl = splitHl === 'impossible-wall';

      // Left: Alice Binomial(n=12, 0.5)
      const binP = Array.from({ length: 13 }, (_, k) => comb(12, k) * Math.pow(0.5, 12));
      const bMax = Math.max(...binP) * 1.18;
      const bwL = lBox.w / 13;
      ctx.save();
      if (splitHl === 'bayes-hpd') {
        ctx.fillStyle = rgba(T.teal, T.dark ? 0.10 : 0.06);
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.65 : 0.52);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(lBox.x - 5, lBox.y - 2, lBox.w + 10, lBox.h + 4, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = aliceDim;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Alice: Binomial (n = 12)   p = ${pBin.toFixed(4)}`, lBox.x, lBox.y - 22);
      for (let k = 0; k <= 12; k++) {
        const bh = (binP[k] / bMax) * lBox.h;
        const bx = lBox.x + k * bwL + 1.5;
        const by = lBox.y + lBox.h - bh;
        const bwPx = Math.max(2, bwL - 3);
        if (k >= splitK) {
          if (isTailHl) {
            ctx.fillStyle = rgba(T.crimson, T.dark ? 0.34 : 0.24);
            ctx.fillRect(bx - 2, by - 2, bwPx + 4, bh + 2);
          }
          ctx.fillStyle = rgba(T.crimson, isTailHl ? 1 : 0.9);
        } else {
          ctx.fillStyle = rgba(T.blue, isTailHl ? 0.18 : (T.dark ? 0.5 : 0.42));
        }
        ctx.fillRect(bx, by, bwPx, bh);
      }
      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.beginPath();
      ctx.moveTo(lBox.x, lBox.y + lBox.h);
      ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
      ctx.stroke();
      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 3, 6, 9, 12].forEach((kt) => ctx.fillText(String(kt), lBox.x + (kt + 0.5) * bwL, lBox.y + lBox.h + 6));
      ctx.restore();

      // Right: Bob NegBin (stop at r Tails, K = Heads before rth Tail)
      const kCap = 14;
      const nbP = Array.from({ length: kCap + 1 }, (_, k) => comb(k + r - 1, k) * Math.pow(0.5, k + r));
      const nMax = Math.max(...nbP) * 1.18;
      const bwR = rBox.w / (kCap + 1);
      ctx.save();
      if (splitHl === 'freq-mean-ci') {
        ctx.fillStyle = rgba(T.amber, T.dark ? 0.10 : 0.06);
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.68 : 0.54);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(rBox.x - 5, rBox.y - 2, rBox.w + 10, rBox.h + 4, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.globalAlpha = bobDim;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Bob: NegBin (stop at ${r}T)   p = ${pNb.toFixed(4)}`, rBox.x, rBox.y - 22);
      for (let k = 0; k <= kCap; k++) {
        const bh = (nbP[k] / nMax) * rBox.h;
        const bx = rBox.x + k * bwR + 1.5;
        const by = rBox.y + rBox.h - bh;
        const bwPx = Math.max(2, bwR - 3);
        if (k >= splitK) {
          if (isTailHl) {
            ctx.fillStyle = rgba(T.crimson, T.dark ? 0.34 : 0.24);
            ctx.fillRect(bx - 2, by - 2, bwPx + 4, bh + 2);
          }
          ctx.fillStyle = rgba(T.crimson, isTailHl ? 1 : 0.9);
        } else {
          ctx.fillStyle = rgba(T.amber, isTailHl ? 0.18 : (T.dark ? 0.54 : 0.44));
        }
        ctx.fillRect(bx, by, bwPx, bh);
      }
      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.beginPath();
      ctx.moveTo(rBox.x, rBox.y + rBox.h);
      ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
      ctx.stroke();
      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 3, 6, 9, 12, 14].forEach((kt) =>
        ctx.fillText(kt === 14 ? '14+' : String(kt), rBox.x + (kt + 0.5) * bwR, rBox.y + rBox.h + 6),
      );
      ctx.restore();

      valSplitK.textContent = `k = ${splitK} (${r} Tails)`;
      splitReadout.textContent = `p_Bin = ${pBin.toFixed(4)} vs. p_NegBin = ${pNb.toFixed(4)}`;

      const eqKey = `s|${splitK}`;
      if (eqKey !== splitEqKey) {
        splitEqKey = eqKey;
        const pHat = (splitK / 12).toFixed(2);
        splitEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">p-values</span>${renderInlineMath(`p_{\\mathrm{Bin}} = \\mathbf{${pBin.toFixed(4)}}`, false)} &nbsp;vs.&nbsp; ${renderInlineMath(`p_{\\mathrm{NegBin}} = \\mathbf{${pNb.toFixed(4)}}`, false)} &nbsp;(${pBin >= 0.05 && pNb < 0.05 ? 'opposite side of 0.05!' : 'same threshold side here.'})</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Likelihood</span>Both peak identically at ${renderInlineMath(`\\hat{\\theta} = ${pHat}`, false)} &nbsp;(ratio constant ${renderInlineMath(`12/${r} = ${(12 / r).toFixed(2)}`, false)}).</div>`;
      }
    }
  }

  splitModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      splitMode = btn.dataset.mode === 'stopping' ? 'stopping' : 'jaynes';
      splitModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      splitDWrap.hidden = splitMode !== 'jaynes';
      splitKWrap.hidden = splitMode !== 'stopping';
      drawSplit();
    });
  });
  slSplitD.addEventListener('input', () => {
    splitD = Number(slSplitD.value);
    drawSplit();
  });
  slSplitK.addEventListener('input', () => {
    splitK = Number(slSplitK.value);
    drawSplit();
  });

  // =========================================================================
  // Shared Theme, Swatches & Resize
  // =========================================================================
  function syncSwatches() {
    q('#sw-rain-hit').style.background = rgba(T.blue, 0.72);
    q('#sw-rain-miss').style.background = rgba(T.crimson, 0.95);
    q('#sw-rain-t').style.background = rgba(T.purple, 0.95);
    q('#sw-rain-z').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-perm-null').style.background = rgba(T.blue, 0.55);
    q('#sw-perm-tail').style.background = rgba(T.crimson, 0.88);
    q('#sw-perm-obs').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-sp-bayes').style.background = rgba(T.teal, 0.92);
    q('#sw-sp-freq').style.background = rgba(T.amber, 0.92);
    q('#sw-sp-wall').style.background = rgba(T.crimson, 0.85);
  }

  function redrawAll() {
    syncSwatches();
    drawRainstorm();
    drawPerm();
    drawSplit();
  }

  generateRainSamples();
  resetPerm(PERM_INIT_SHUFFLES);
  redrawAll();

  let lastW = Math.max(260, Math.floor(rainCanvas.getBoundingClientRect().width));
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    const prev = activeHl;
    activeHl = key;
    if (
      (prev && RAIN_HL_KEYS.has(prev)) ||
      (key && RAIN_HL_KEYS.has(key))
    ) {
      drawRainstorm();
    }
    if (
      (prev && PERM_HL_KEYS.has(prev)) ||
      (key && PERM_HL_KEYS.has(key))
    ) {
      drawPerm();
    }
    if (
      (prev && SPLIT_HL_KEYS.has(prev)) ||
      (key && SPLIT_HL_KEYS.has(key))
    ) {
      drawSplit();
    }
  });
  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([rainCanvas, permCanvas, splitCanvas], () => {
    const nextW = Math.max(260, Math.floor(rainCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    offMathHl();
    offTheme();
    offResize();
  };
}
