import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import {
  clamp,
  createSeededRng,
  easeInOutCubic,
  normalCdf,
  normalPdf,
  standardNormalSample,
} from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  type MathHighlightDef,
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
} from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

/** Acklam's rational approximation to the inverse standard normal CDF (max err ~1.15e-9). */
function normalInvCdf(pRaw: number): number {
  const p = clamp(pRaw, 1e-6, 1 - 1e-6);
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= phigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

function arrMean(xs: number[]): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return s / Math.max(1, xs.length);
}

function arrSd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = arrMean(xs);
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += (xs[i] - m) ** 2;
  return Math.sqrt(s / (xs.length - 1));
}

function arrSorted(xs: number[]): number[] {
  return xs.slice().sort((a, b) => a - b);
}

/** R type-7 / NumPy default linear quantile. */
function quantileSorted(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const h = clamp(p, 0, 1) * (n - 1);
  const lo = Math.floor(h);
  const hi = Math.min(n - 1, lo + 1);
  const frac = h - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

function arrMedian(xs: number[]): number {
  const s = arrSorted(xs);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) >> 1] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
}

function arrTrimmedMean(xs: number[], prop = 0.2): number {
  const s = arrSorted(xs);
  const k = Math.min(Math.floor(s.length * prop), Math.floor((s.length - 1) / 2));
  let sum = 0;
  let cnt = 0;
  for (let i = k; i < s.length - k; i++) {
    sum += s[i];
    cnt++;
  }
  return cnt > 0 ? sum / cnt : arrMean(s);
}

function arrMax(xs: number[]): number {
  let m = -Infinity;
  for (let i = 0; i < xs.length; i++) if (xs[i] > m) m = xs[i];
  return m;
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  borderColor?: string,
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
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, y, boxW, boxH);
  }
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

function drawHistogram(
  ctx: CanvasRenderingContext2D,
  values: number[],
  box: { x: number; y: number; w: number; h: number },
  xMin: number,
  xMax: number,
  nBins: number,
  fill: string,
  stroke: string,
  maxDensityOverride?: number,
): { counts: number[]; binW: number; maxDens: number; toX: (v: number) => number; toY: (d: number) => number } {
  const span = Math.max(1e-9, xMax - xMin);
  const binW = span / nBins;
  const counts = new Array<number>(nBins).fill(0);
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < xMin || v > xMax) continue;
    const bi = Math.min(nBins - 1, Math.max(0, Math.floor((v - xMin) / binW)));
    counts[bi]++;
  }
  const n = Math.max(1, values.length);
  let maxDens = 0;
  for (let i = 0; i < nBins; i++) {
    const d = counts[i] / (n * binW);
    if (d > maxDens) maxDens = d;
  }
  const effMax = Math.max(maxDensityOverride ?? 0, maxDens * 1.16, 1e-6);
  const toX = (v: number) => box.x + ((v - xMin) / span) * box.w;
  const toY = (d: number) => box.y + box.h - clamp(d / effMax, 0, 1) * box.h;

  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < nBins; i++) {
    if (counts[i] === 0) continue;
    const d = counts[i] / (n * binW);
    const bx = toX(xMin + i * binW);
    const bw = Math.max(1.2, (box.w / nBins) - 1);
    const by = toY(d);
    const bh = box.y + box.h - by;
    ctx.fillRect(bx + 0.5, by, bw, bh);
    ctx.strokeRect(bx + 0.5, by, bw, bh);
  }
  return { counts, binW, maxDens: effMax, toX, toY };
}

function niceTickValues(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo;
  if (span <= 0) return [lo];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm < 1.5 ? mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;
  const first = Math.ceil(lo / step) * step;
  const out: number[] = [];
  for (let v = first; v <= hi + step * 1e-6; v += step) {
    out.push(Math.abs(v) < 1e-9 ? 0 : v);
  }
  return out;
}

function fmtTex(s: string): string {
  return s.replace(/[$%]/g, (m) => `\\${m}`);
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'bt-q1':
    'Each individual marble avoids being picked on a single draw with probability $1 - 1/n$, so across $n$ independent draws it stays out-of-bag with probability $(1 - 1/n)^n \\to e^{-1} \\approx 0.368$ (36.8%). For $n = 16$, the exact fraction is $(15/16)^{16} = 35.6\\%$.',
  'bt-q2':
    'Because resampling with replacement can only copy observed values $\\le M_{\\mathrm{obs}}$, every bootstrap maximum satisfies $M^*_n \\le M_{\\mathrm{obs}}$. The chance $M_{\\mathrm{obs}}$ is drawn at least once is $1 - (1 - 1/n)^n \\to 1 - e^{-1} \\approx 63.2\\%$, producing a discrete spike at $M_{\\mathrm{obs}}$ with strictly $0\\%$ mass above it.',
  'bt-q3':
    'Resampling individual time points IID shatters the positive serial correlation that keeps neighboring AR(1) observations high or low together. Asymptotically, true long-run $\\mathrm{Var}(\\bar{X}_n)$ is inflated by $(1+\\phi)/(1-\\phi) = 9\\times$ at $\\phi = 0.80$ ($3\\times$ larger $\\mathrm{SE}$); a moving block bootstrap keeps contiguous chunks intact to recover that spread.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'boot-se': {
    label: 'Bootstrap Standard Error',
    color: 'blue',
    tip: 'Taking the sample $\\mathrm{SD}$ across $B$ simulated estimates replaces missing textbook formulas, measuring variability as if $\\hat{F}_n$ were the true population.',
  },
  'oob-prob': {
    label: 'Out-of-Bag Probability',
    color: 'gold',
    tip: 'Each marble dodges a draw with chance $1 - 1/n$, leaving roughly $e^{-1} \\approx 36.8\\%$ untouched per resample for free out-of-bag validation.',
  },
  'clt-interval': {
    label: 'Symmetric CLT Interval',
    color: 'amber',
    tip: 'Multiplying $\\widehat{\\mathrm{SE}}$ by $\\pm z_{1-\\alpha/2}$ enforces equal left and right arms, which overreaches low floors and stops short on skewed upper tails.',
  },
  'pct-interval': {
    label: 'Percentile CI Quantiles',
    color: 'teal',
    tip: 'Reading empirical cutoffs directly off the resample cloud lets both interval arms stretch asymmetrically to track skewed or lumpy estimators.',
  },
  'bca-bias': {
    label: 'BCa Median-Bias Shift',
    color: 'purple',
    tip: 'When resamples drift below $\\hat{\\theta}$ instead of splitting 50/50, $z_0$ passes that fraction through $\\Phi^{-1}$ to recenter the quantile lookups.',
  },
  'boundary-spike': {
    label: 'Boundary Mass Spike',
    color: 'crimson',
    tip: 'Whenever $M_{\\mathrm{obs}}$ is drawn at least once, the resample max sticks at $M_{\\mathrm{obs}}$, piling $1 - e^{-1} \\approx 63.2\\%$ mass on one point.',
  },
  'dead-zone': {
    label: 'Unreachable Upper Tail',
    color: 'blue',
    tip: 'Because resampling only copies values already seen, zero probability can ever land above $M_{\\mathrm{obs}}$ to reach an unseen upper bound $\\theta$.',
  },
};

const SALARIES_16 = [48, 52, 55, 58, 60, 62, 65, 68, 72, 76, 82, 91, 108, 125, 168, 245];
const LATENCY_16 = [14, 17, 19, 21, 22, 24, 26, 29, 98, 108, 112, 116, 119, 123, 128, 136];
const NORMAL_16 = [81, 86, 89, 91, 93, 96, 98, 99, 101, 102, 104, 107, 109, 111, 114, 119];
// Paired (clicks, conversions) for Ratio preset (n = 16)
const RATIO_X = [120, 140, 160, 110, 200, 180, 95, 220, 150, 130, 240, 175, 105, 190, 165, 210];
const RATIO_Y = [9, 12, 15, 14, 22, 16, 13, 27, 18, 11, 34, 19, 12, 25, 15, 28];
const RATIO_INDIV = RATIO_Y.map((y, i) => (100 * y) / RATIO_X[i]); // percent conversion rate
const LOGNORM_12 = [4.2, 5.1, 5.8, 6.4, 7.5, 8.6, 10.2, 13.4, 17.8, 24.5, 39.0, 68.5];

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Cloning the Urn: Resampling & Multiplicity Histogram
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-boot-urn');
  const bt1Presets = qa<HTMLButtonElement>('.bt1-preset');
  const bt1Stats = qa<HTMLButtonElement>('.bt1-stat');
  const bt1Acts = qa<HTMLButtonElement>('.bt1-act');
  const bt1Readout = q<HTMLElement>('#bt1-readout');
  const bt1Eq = q<HTMLElement>('#bt1-eq');

  type UrnPresetKey = 'skewed' | 'bimodal' | 'normal' | 'ratio';
  type StatKey = 'mean' | 'median' | 'trimmed';

  const URN_META: Record<UrnPresetKey, { label: string; unit: string; vals: number[]; fmt: (v: number) => string; meanLabel: string }> = {
    skewed: {
      label: 'Startup Salaries',
      unit: 'k',
      vals: SALARIES_16,
      fmt: (v) => `$${v.toFixed(1)}k`,
      meanLabel: 'Mean',
    },
    bimodal: {
      label: 'API Latency',
      unit: 'ms',
      vals: LATENCY_16,
      fmt: (v) => `${v.toFixed(1)}ms`,
      meanLabel: 'Mean',
    },
    normal: {
      label: 'Symmetric Normal',
      unit: '',
      vals: NORMAL_16,
      fmt: (v) => v.toFixed(1),
      meanLabel: 'Mean',
    },
    ratio: {
      label: 'Conversion Rate',
      unit: '%',
      vals: RATIO_INDIV,
      fmt: (v) => `${v.toFixed(2)}%`,
      meanLabel: 'Ratio ȳ/x̄',
    },
  };

  let s1Preset: UrnPresetKey = 'skewed';
  let s1Stat: StatKey = 'mean';
  let s1Seed = 4201;
  let s1Rng = createSeededRng(s1Seed);
  let s1Boot: number[] = [];
  let s1OobSum = 0;
  let s1LastIdx: number[] = [];
  let s1LastCounts: number[] = [];
  let s1LastStat = 0;
  let s1AnimProgress = 1;
  let s1RafId: number | null = null;
  let s1AnimStart = 0;

  function evalS1Stat(indices: number[], preset: UrnPresetKey, stat: StatKey): number {
    if (preset === 'ratio' && stat === 'mean') {
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < indices.length; i++) {
        sx += RATIO_X[indices[i]];
        sy += RATIO_Y[indices[i]];
      }
      return (100 * sy) / sx;
    }
    const vals = URN_META[preset].vals;
    const sample = indices.map((i) => vals[i]);
    if (stat === 'mean') return arrMean(sample);
    if (stat === 'median') return arrMedian(sample);
    return arrTrimmedMean(sample, 0.2);
  }

  function s1ObservedStat(): number {
    const n = URN_META[s1Preset].vals.length;
    const all = Array.from({ length: n }, (_, i) => i);
    return evalS1Stat(all, s1Preset, s1Stat);
  }

  function drawOneS1Resample(): void {
    const n = URN_META[s1Preset].vals.length;
    const idx = new Array<number>(n);
    const counts = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(s1Rng() * n);
      idx[i] = k;
      counts[k]++;
    }
    let oob = 0;
    for (let i = 0; i < n; i++) if (counts[i] === 0) oob++;
    const st = evalS1Stat(idx, s1Preset, s1Stat);
    s1Boot.push(st);
    s1OobSum += oob / n;
    s1LastIdx = idx;
    s1LastCounts = counts;
    s1LastStat = st;
  }

  function pourManyS1(count: number): void {
    for (let i = 0; i < count; i++) drawOneS1Resample();
    s1AnimProgress = 1;
  }

  function cancelS1Anim(): void {
    if (s1RafId !== null) {
      cancelAnimationFrame(s1RafId);
      s1RafId = null;
    }
  }

  function resetS1(warmB = 0): void {
    cancelS1Anim();
    s1Seed += 17;
    s1Rng = createSeededRng(s1Seed);
    s1Boot = [];
    s1OobSum = 0;
    s1LastIdx = [];
    s1LastCounts = new Array<number>(URN_META[s1Preset].vals.length).fill(0);
    s1LastStat = s1ObservedStat();
    s1AnimProgress = 1;
    if (warmB > 0) pourManyS1(warmB);
  }

  function startS1DrawAnim(): void {
    cancelS1Anim();
    drawOneS1Resample();
    if (prefersReducedMotion()) {
      s1AnimProgress = 1;
      drawUrn();
      return;
    }
    s1AnimProgress = 0;
    s1AnimStart = performance.now();
    const dur = 520;
    const tick = (now: number) => {
      s1AnimProgress = clamp((now - s1AnimStart) / dur, 0, 1);
      drawUrn();
      if (s1AnimProgress < 1) {
        s1RafId = requestAnimationFrame(tick);
      } else {
        s1RafId = null;
      }
    };
    s1RafId = requestAnimationFrame(tick);
  }

  function multiplicityColor(c: number): RGB {
    if (c <= 0) return T.subtle;
    if (c === 1) return T.blue;
    if (c === 2) return T.amber;
    return T.crimson;
  }

  function drawUrn(): void {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 600 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const meta = URN_META[s1Preset];
    const n = meta.vals.length;
    const thetaObs = s1ObservedStat();
    const hasResample = s1Boot.length > 0;
    const hlBootSe = activeHl === 'boot-se';
    const hlOob = activeHl === 'oob-prob';
    const hlPct = activeHl === 'pct-interval';

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 274 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.46), h: h - 52 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 244 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 52 };

    // Left panel: Observed Sample Urn + Resample Tray
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Observed Urn (n = ${n} · ${meta.label})`, lBox.x, lBox.y - 10);

    // Glass jar outline holding 4x4 marbles
    const urnPadX = 14;
    const urnTop = lBox.y + 30;
    const urnH = lBox.h - 104;
    const urnW = lBox.w - urnPadX * 2;
    const urnX = lBox.x + urnPadX;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(urnX, urnTop, urnW, urnH, 14);
    ctx.fillStyle = rgba(T.card, 0.82);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    const cols = 4;
    const rows = Math.ceil(n / cols);
    const cellW = (urnW - 16) / cols;
    const cellH = (urnH - 14) / rows;
    const mr = clamp(Math.min(cellW, cellH) * 0.36, 13, 21);

    const marblePos: Array<{ x: number; y: number }> = [];
    let oobCount = 0;
    for (let i = 0; i < n; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const mx = urnX + 8 + (col + 0.5) * cellW;
      const my = urnTop + 7 + (row + 0.5) * cellH;
      marblePos.push({ x: mx, y: my });

      const c = hasResample ? s1LastCounts[i] : 1;
      if (hasResample && c === 0) oobCount++;
      const mCol = hasResample ? multiplicityColor(c) : T.blue;

      ctx.save();
      const isOob = hasResample && c === 0;
      if (hlOob && !isOob) ctx.globalAlpha = 0.3;
      if (hlOob && isOob) {
        ctx.beginPath();
        ctx.arc(mx, my, mr + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.gold, T.dark ? 0.24 : 0.2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      if (isOob) {
        ctx.fillStyle = hlOob ? rgba(T.gold, T.dark ? 0.22 : 0.16) : rgba(T.subtle, 0.12);
        ctx.fill();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = hlOob ? rgba(T.gold, 1) : rgba(T.subtle, 0.72);
        ctx.lineWidth = hlOob ? 2.4 : 1.4;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = rgba(mCol, T.dark ? 0.32 : 0.2);
        ctx.fill();
        ctx.strokeStyle = rgba(mCol, 0.95);
        ctx.lineWidth = c >= 3 ? 2.6 : c === 2 ? 2.2 : 1.7;
        ctx.stroke();
      }

      const rawV = meta.vals[i];
      const lbl = s1Preset === 'ratio' ? `${rawV.toFixed(0)}%` : `${Math.round(rawV)}`;
      ctx.fillStyle = isOob ? (hlOob ? rgba(T.fg, 0.98) : rgba(T.muted, 0.78)) : rgba(T.fg, 0.96);
      ctx.font = `700 ${mr < 16 ? 9.5 : 10.5}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(lbl, mx, my + 3.5);

      // Multiplicity badge in top-right of marble
      if (hasResample) {
        const badge = `${c}×`;
        const bx = mx + mr * 0.74;
        const by = my - mr * 0.72;
        ctx.beginPath();
        ctx.arc(bx, by, 7.8, 0, Math.PI * 2);
        ctx.fillStyle = c === 0 ? (hlOob ? rgba(T.gold, 1) : rgba(T.surface, 1)) : rgba(mCol, 1);
        ctx.fill();
        ctx.strokeStyle = rgba(T.bg, 1);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = c === 0 && !hlOob ? rgba(T.muted, 1) : '#ffffff';
        ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(badge, bx, by + 3);
      }
      ctx.restore();
    }

    // Urn top summary line
    const oobPct = hasResample ? ((oobCount / n) * 100).toFixed(1) : '—';
    const oobTheory = (Math.pow(1 - 1 / n, n) * 100).toFixed(1);
    if (hlOob) {
      ctx.fillStyle = rgba(T.gold, T.dark ? 0.18 : 0.15);
      ctx.fillRect(urnX, lBox.y + 8, urnW, 17);
      ctx.strokeStyle = rgba(T.gold, 0.85);
      ctx.lineWidth = 1;
      ctx.strokeRect(urnX, lBox.y + 8, urnW, 17);
    }
    ctx.fillStyle = hlOob ? rgba(T.gold, 1) : rgba(T.muted, 1);
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`OOB last: ${oobCount}/${n} (${oobPct}%)`, urnX + 2, lBox.y + 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = hlOob ? rgba(T.gold, 1) : rgba(T.subtle, 1);
    ctx.fillText(`(1-1/n)ⁿ = ${oobTheory}%`, urnX + urnW - 2, lBox.y + 20);

    // Resample tray showing the 16 poured marbles
    const trayY = urnTop + urnH + 22;
    const trayH = 38;
    ctx.fillStyle = rgba(T.card, 0.75);
    ctx.fillRect(urnX, trayY, urnW, trayH);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(urnX, trayY, urnW, trayH);

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      hasResample ? `Latest Resample Tray (θ* = ${meta.fmt(s1LastStat)})` : 'Latest Resample Tray (click Draw 1 or Pour)',
      urnX + 2,
      trayY - 5,
    );

    if (hasResample && s1LastIdx.length === n) {
      const slotW = (urnW - 16) / n;
      const dotR = clamp(slotW * 0.38, 4.5, 8.2);
      for (let j = 0; j < n; j++) {
        const srcI = s1LastIdx[j];
        const tx = urnX + 8 + (j + 0.5) * slotW;
        const ty = trayY + trayH / 2;
        const staggerStart = (j / n) * 0.55;
        const localT = clamp((s1AnimProgress - staggerStart) / 0.45, 0, 1);
        const eased = easeInOutCubic(localT);
        const sx = marblePos[srcI].x;
        const sy = marblePos[srcI].y;
        const cx = sx + (tx - sx) * eased;
        const cy = sy + (ty - sy) * eased - Math.sin(eased * Math.PI) * 18;
        const col = multiplicityColor(s1LastCounts[srcI]);

        if (s1AnimProgress < 1 && localT > 0 && localT < 1) {
          ctx.strokeStyle = rgba(col, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(cx, cy);
          ctx.stroke();
        }
        if (localT > 0) {
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fillStyle = rgba(col, 0.88);
          ctx.fill();
        }
      }
    }

    // Right panel: Live Bootstrap Histogram
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    const statName = s1Stat === 'mean' ? meta.meanLabel : s1Stat === 'median' ? 'Median' : '20% Trim Mean';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Bootstrap Distribution — ${statName} (B = ${s1Boot.length.toLocaleString()})`, rBox.x, rBox.y - 10);

    const plot = { x: rBox.x + 18, y: rBox.y + 42, w: rBox.w - 34, h: rBox.h - 74 };

    if (s1Boot.length === 0) {
      ctx.fillStyle = rgba(T.muted, 0.85);
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Click "Draw 1" or "Pour 500" to build histogram', plot.x + plot.w / 2, plot.y + plot.h / 2);
      bt1Readout.textContent = `B=0 · Observed ${statName}=${meta.fmt(thetaObs)} · Exact OOB=${oobTheory}%`;
      bt1Eq.innerHTML = renderInlineMath(
        `\\hat{\\theta} = ${fmtTex(meta.fmt(thetaObs))}, \\qquad B = 0, \\qquad \\hl{oob-prob}{gold}{(1 - 1/${n})^{${n}}} = ${(Math.pow(1 - 1 / n, n)).toFixed(3)}`,
      );
      return;
    }

    const sorted = arrSorted(s1Boot);
    const seBoot = arrSd(s1Boot);
    const ciLo = quantileSorted(sorted, 0.025);
    const ciHi = quantileSorted(sorted, 0.975);
    const dataMin = Math.min(sorted[0], thetaObs);
    const dataMax = Math.max(sorted[sorted.length - 1], thetaObs);
    const padSpan = Math.max(1e-3, (dataMax - dataMin) * 0.14);
    const xMin = dataMin - padSpan;
    const xMax = dataMax + padSpan;
    const nBins = s1Stat === 'median' ? 22 : clamp(Math.round(Math.sqrt(s1Boot.length)), 10, 28);

    // 95% CI translucent backdrop
    const span = Math.max(1e-9, xMax - xMin);
    const toPX = (v: number) => plot.x + ((v - xMin) / span) * plot.w;
    ctx.fillStyle = rgba(T.teal, hlPct ? (T.dark ? 0.24 : 0.19) : hlBootSe ? 0.05 : 0.11);
    ctx.fillRect(toPX(ciLo), plot.y, Math.max(2, toPX(ciHi) - toPX(ciLo)), plot.h);

    const hist = drawHistogram(
      ctx,
      s1Boot,
      plot,
      xMin,
      xMax,
      nBins,
      rgba(T.blue, hlBootSe ? (T.dark ? 0.66 : 0.56) : hlPct ? (T.dark ? 0.24 : 0.18) : (T.dark ? 0.52 : 0.42)),
      rgba(T.blue, hlBootSe ? 1 : hlPct ? 0.36 : 0.88),
    );

    if (hlBootSe) {
      const bootMean = arrMean(s1Boot);
      const sx1 = clamp(toPX(bootMean - seBoot), plot.x, plot.x + plot.w);
      const sx2 = clamp(toPX(bootMean + seBoot), plot.x, plot.x + plot.w);
      ctx.save();
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.16 : 0.12);
      ctx.fillRect(sx1, plot.y, Math.max(2, sx2 - sx1), plot.h);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.blue, 0.9);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx1, plot.y);
      ctx.lineTo(sx1, plot.y + plot.h);
      ctx.moveTo(sx2, plot.y);
      ctx.lineTo(sx2, plot.y + plot.h);
      ctx.stroke();
      ctx.setLineDash([]);
      const calY = plot.y + 18;
      ctx.strokeStyle = rgba(T.blue, 0.98);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(sx1, calY - 5);
      ctx.lineTo(sx1, calY + 5);
      ctx.moveTo(sx1, calY);
      ctx.lineTo(sx2, calY);
      ctx.moveTo(sx2, calY - 5);
      ctx.lineTo(sx2, calY + 5);
      ctx.stroke();
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('±1 SE_boot', (sx1 + sx2) / 2, calY - 6);
      ctx.restore();
    }

    if (hlPct) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.95);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(toPX(ciLo), plot.y);
      ctx.lineTo(toPX(ciLo), plot.y + plot.h);
      ctx.moveTo(toPX(ciHi), plot.y);
      ctx.lineTo(toPX(ciHi), plot.y + plot.h);
      ctx.stroke();
      ctx.restore();
    }

    // Baseline axis
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(plot.x, plot.y + plot.h);
    ctx.lineTo(plot.x + plot.w, plot.y + plot.h);
    ctx.stroke();

    // 95% percentile CI bracket on bottom
    const brY = plot.y + plot.h + 12;
    ctx.save();
    if (hlBootSe) ctx.globalAlpha = 0.35;
    if (hlPct) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.32 : 0.25);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(toPX(ciLo), brY);
      ctx.lineTo(toPX(ciHi), brY);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, 0.98);
    ctx.lineWidth = hlPct ? 3.4 : 2.6;
    ctx.beginPath();
    ctx.moveTo(toPX(ciLo), brY - 5);
    ctx.lineTo(toPX(ciLo), brY + 3);
    ctx.moveTo(toPX(ciLo), brY);
    ctx.lineTo(toPX(ciHi), brY);
    ctx.moveTo(toPX(ciHi), brY - 5);
    ctx.lineTo(toPX(ciHi), brY + 3);
    ctx.stroke();
    ctx.restore();

    // Observed statistic dashed vertical line
    const obsX = hist.toX(thetaObs);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.fg, 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(obsX, plot.y - 6);
    ctx.lineTo(obsX, plot.y + plot.h);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`θ̂=${meta.fmt(thetaObs)}`, clamp(obsX, plot.x + 34, plot.x + plot.w - 34), plot.y - 9);

    // Latest resample marker dot
    const lastX = hist.toX(s1LastStat);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.beginPath();
    ctx.arc(lastX, plot.y + plot.h - 4, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const tv of niceTickValues(xMin, xMax, 4)) {
      const tx = toPX(tv);
      if (tx >= plot.x + 10 && tx <= plot.x + plot.w - 10) {
        ctx.fillText(s1Preset === 'ratio' ? `${tv.toFixed(1)}%` : `${tv.toFixed(0)}`, tx, plot.y + plot.h + 25);
      }
    }

    const avgOob = s1OobSum / Math.max(1, s1Boot.length);
    drawTextPill(
      ctx,
      [
        { text: `SE_boot = ${meta.fmt(seBoot)}`, color: rgba(T.blue, 1) },
        { text: `95% CI: [${meta.fmt(ciLo)}, ${meta.fmt(ciHi)}]`, color: rgba(T.teal, 1) },
        { text: `Avg OOB: ${(avgOob * 100).toFixed(1)}%`, color: rgba(T.muted, 1) },
      ],
      rBox.x + rBox.w - 10,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      hlBootSe ? rgba(T.blue, 0.95) : hlPct ? rgba(T.teal, 0.95) : rgba(T.border, 0.8),
      'right',
    );

    bt1Readout.textContent = `B=${s1Boot.length} · ${statName}=${meta.fmt(thetaObs)} · SE_boot=${meta.fmt(seBoot)} · 95% CI=[${meta.fmt(ciLo)}, ${meta.fmt(ciHi)}] · avg OOB=${(avgOob * 100).toFixed(1)}%`;
    bt1Eq.innerHTML = renderInlineMath(
      `\\hat{\\theta} = ${fmtTex(meta.fmt(thetaObs))}, \\quad \\hl{boot-se}{blue}{\\widehat{\\mathrm{SE}}_{\\mathrm{boot}}} = ${fmtTex(meta.fmt(seBoot))}, \\quad \\hl{pct-interval}{teal}{\\mathrm{CI}_{95\\%} = [${fmtTex(meta.fmt(ciLo))},\\; ${fmtTex(meta.fmt(ciHi))}]}`,
    );
  }

  resetS1(500);

  bt1Presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      bt1Presets.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Preset = (btn.dataset.preset as UrnPresetKey) ?? 'skewed';
      resetS1(500);
      drawUrn();
    });
  });
  bt1Stats.forEach((btn) => {
    btn.addEventListener('click', () => {
      bt1Stats.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Stat = (btn.dataset.stat as StatKey) ?? 'mean';
      resetS1(500);
      drawUrn();
    });
  });
  bt1Acts.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'draw1') {
        startS1DrawAnim();
      } else if (act === 'pour500') {
        cancelS1Anim();
        pourManyS1(500);
        drawUrn();
      } else if (act === 'pour2000') {
        cancelS1Anim();
        pourManyS1(2000);
        drawUrn();
      } else if (act === 'reset') {
        resetS1(0);
        drawUrn();
      }
    });
  });

  // =========================================================================
  // Stage 02 — Textbook Symmetric CLT vs. Bootstrap Percentile & BCa
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-boot-ci');
  const bt2Presets = qa<HTMLButtonElement>('.bt2-preset');
  const btnBt2Bca = q<HTMLButtonElement>('#btn-bt2-bca');
  const btnBt2Resample = q<HTMLButtonElement>('#btn-bt2-resample');
  const slBt2Conf = q<HTMLInputElement>('#sl-bt2-conf');
  const valBt2Conf = q<HTMLElement>('#val-bt2-conf');
  const bt2Readout = q<HTMLElement>('#bt2-readout');
  const bt2Eq = q<HTMLElement>('#bt2-eq');

  type CiPresetKey = 'salaries-mean' | 'salaries-median' | 'lognormal-small' | 'normal-sym';
  const CI_META: Record<CiPresetKey, { label: string; data: number[]; stat: 'mean' | 'median'; fmt: (v: number) => string; unit: string }> = {
    'salaries-mean': { label: 'Salaries (Mean, n=16)', data: SALARIES_16, stat: 'mean', fmt: (v) => `$${v.toFixed(1)}k`, unit: 'k' },
    'salaries-median': { label: 'Salaries (Median, n=16)', data: SALARIES_16, stat: 'median', fmt: (v) => `$${v.toFixed(1)}k`, unit: 'k' },
    'lognormal-small': { label: 'Heavy Skew (Mean, n=12)', data: LOGNORM_12, stat: 'mean', fmt: (v) => v.toFixed(1), unit: '' },
    'normal-sym': { label: 'Symmetric Normal (n=16)', data: NORMAL_16, stat: 'mean', fmt: (v) => v.toFixed(1), unit: '' },
  };

  let s2Preset: CiPresetKey = 'salaries-mean';
  let s2Conf = 95;
  let s2ShowBca = true;
  let s2Seed = 9103;
  let s2Boot: number[] = [];

  function runS2Bootstrap(): void {
    const meta = CI_META[s2Preset];
    const xs = meta.data;
    const n = xs.length;
    const rng = createSeededRng(s2Seed);
    const B = 2000;
    const out = new Array<number>(B);
    const buf = new Array<number>(n);
    for (let b = 0; b < B; b++) {
      for (let i = 0; i < n; i++) buf[i] = xs[Math.floor(rng() * n)];
      out[b] = meta.stat === 'mean' ? arrMean(buf) : arrMedian(buf);
    }
    s2Boot = out;
  }
  runS2Bootstrap();

  function drawCi(): void {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const meta = CI_META[s2Preset];
    const xs = meta.data;
    const n = xs.length;
    const thetaObs = meta.stat === 'mean' ? arrMean(xs) : arrMedian(xs);
    const seClt = arrSd(xs) / Math.sqrt(n); // textbook plug-in s/sqrt(n)
    const alpha = 1 - s2Conf / 100;
    const zCrit = normalInvCdf(1 - alpha / 2);
    const cltLo = thetaObs - zCrit * seClt;
    const cltHi = thetaObs + zCrit * seClt;

    const sorted = arrSorted(s2Boot);
    const pctLo = quantileSorted(sorted, alpha / 2);
    const pctHi = quantileSorted(sorted, 1 - alpha / 2);

    // Bias correction z0 and jackknife acceleration a
    let below = 0;
    for (let i = 0; i < s2Boot.length; i++) if (s2Boot[i] < thetaObs) below++;
    const z0 = normalInvCdf(clamp(below / s2Boot.length, 0.005, 0.995));
    let acc = 0;
    const accValid = meta.stat === 'mean';
    if (accValid) {
      const jk: number[] = [];
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let j = 0; j < n; j++) if (j !== i) sum += xs[j];
        jk.push(sum / (n - 1));
      }
      const jkMean = arrMean(jk);
      let num = 0;
      let den = 0;
      for (let i = 0; i < n; i++) {
        const d = jkMean - jk[i];
        num += d * d * d;
        den += d * d;
      }
      acc = den > 1e-12 ? num / (6 * Math.pow(den, 1.5)) : 0;
    }
    const zL = normalInvCdf(alpha / 2);
    const zU = normalInvCdf(1 - alpha / 2);
    const a1 = normalCdf(z0 + (z0 + zL) / Math.max(0.15, 1 - acc * (z0 + zL)));
    const a2 = normalCdf(z0 + (z0 + zU) / Math.max(0.15, 1 - acc * (z0 + zU)));
    const bcaLo = quantileSorted(sorted, clamp(a1, 0.001, 0.999));
    const bcaHi = quantileSorted(sorted, clamp(a2, 0.001, 0.999));

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 274 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 52 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 234 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 52 };

    // Left panel: Histogram + CLT Bell + Stacked CI brackets
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${meta.label} — ${s2Conf}% Intervals`, lBox.x, lBox.y - 10);

    const xLoAll = Math.min(cltLo, pctLo, bcaLo, sorted[0]);
    const xHiAll = Math.max(cltHi, pctHi, bcaHi, sorted[sorted.length - 1]);
    const xPad = Math.max(1e-3, (xHiAll - xLoAll) * 0.1);
    const xMin = xLoAll - xPad;
    const xMax = xHiAll + xPad;
    const span = Math.max(1e-9, xMax - xMin);

    const histPlot = { x: lBox.x + 16, y: lBox.y + 24, w: lBox.w - 30, h: lBox.h - 116 };
    const peakClt = normalPdf(thetaObs, thetaObs, Math.max(1e-6, seClt));
    const nBins = meta.stat === 'median' ? 20 : 28;
    const hlClt = activeHl === 'clt-interval';
    const hlPct = activeHl === 'pct-interval';
    const hlBca = activeHl === 'bca-bias';
    const s2Dim = hlClt || hlPct || hlBca;
    const hist = drawHistogram(
      ctx,
      s2Boot,
      histPlot,
      xMin,
      xMax,
      nBins,
      rgba(T.teal, hlPct ? (T.dark ? 0.62 : 0.52) : s2Dim ? (T.dark ? 0.16 : 0.13) : (T.dark ? 0.44 : 0.36)),
      rgba(T.teal, hlPct ? 1 : s2Dim ? 0.32 : 0.88),
      peakClt * 1.15,
    );

    if (hlBca) {
      const obsClipX = clamp(hist.toX(thetaObs), histPlot.x, histPlot.x + histPlot.w);
      ctx.save();
      ctx.beginPath();
      ctx.rect(histPlot.x, histPlot.y, Math.max(0, obsClipX - histPlot.x), histPlot.h);
      ctx.clip();
      ctx.fillStyle = rgba(T.purple, T.dark ? 0.28 : 0.2);
      ctx.fillRect(histPlot.x, histPlot.y, Math.max(0, obsClipX - histPlot.x), histPlot.h);
      drawHistogram(
        ctx,
        s2Boot,
        histPlot,
        xMin,
        xMax,
        nBins,
        rgba(T.purple, T.dark ? 0.58 : 0.48),
        rgba(T.purple, 0.95),
        peakClt * 1.15,
      );
      ctx.restore();
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${((below / s2Boot.length) * 100).toFixed(1)}% < θ̂`, histPlot.x + 6, histPlot.y + 14);
    }

    if (hlPct) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.96);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(hist.toX(pctLo), histPlot.y);
      ctx.lineTo(hist.toX(pctLo), histPlot.y + histPlot.h);
      ctx.moveTo(hist.toX(pctHi), histPlot.y);
      ctx.lineTo(hist.toX(pctHi), histPlot.y + histPlot.h);
      ctx.stroke();
      ctx.restore();
    }

    // Gaussian CLT overlay
    ctx.save();
    if (hlClt) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.3 : 0.24);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const xv = xMin + (i / 120) * span;
        const yv = normalPdf(xv, thetaObs, Math.max(1e-6, seClt));
        const px = hist.toX(xv);
        const py = hist.toY(yv);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlClt ? 1 : s2Dim ? 0.3 : 0.96);
    ctx.lineWidth = hlClt ? 3.2 : s2Dim ? 1.6 : 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const xv = xMin + (i / 120) * span;
      const yv = normalPdf(xv, thetaObs, Math.max(1e-6, seClt));
      const px = hist.toX(xv);
      const py = hist.toY(yv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Baseline & observed stat line
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(histPlot.x, histPlot.y + histPlot.h);
    ctx.lineTo(histPlot.x + histPlot.w, histPlot.y + histPlot.h);
    ctx.stroke();

    const obsX = hist.toX(thetaObs);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.fg, 0.82);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(obsX, histPlot.y - 4);
    ctx.lineTo(obsX, lBox.y + lBox.h - 22);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`θ̂=${meta.fmt(thetaObs)}`, clamp(obsX, histPlot.x + 30, histPlot.x + histPlot.w - 30), histPlot.y - 8);

    // X ticks below histogram
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const tv of niceTickValues(xMin, xMax, 4)) {
      const tx = hist.toX(tv);
      if (tx >= histPlot.x + 8 && tx <= histPlot.x + histPlot.w - 8) {
        ctx.fillText(`${tv.toFixed(0)}`, tx, histPlot.y + histPlot.h + 13);
      }
    }

    // Stacked CI tracks beneath axis
    const tracks = [
      { key: 'clt-interval', label: 'CLT', lo: cltLo, hi: cltHi, col: T.amber },
      { key: 'pct-interval', label: 'Pct', lo: pctLo, hi: pctHi, col: T.teal },
      ...(s2ShowBca ? [{ key: 'bca-bias', label: accValid ? 'BCa' : 'BC', lo: bcaLo, hi: bcaHi, col: T.purple }] : []),
    ];
    tracks.forEach((tr, idx) => {
      const ty = histPlot.y + histPlot.h + 29 + idx * 21;
      const x1 = hist.toX(tr.lo);
      const x2 = hist.toX(tr.hi);
      const isTrHl = activeHl === tr.key;
      ctx.save();
      if (s2Dim && !isTrHl) ctx.globalAlpha = 0.28;
      if (isTrHl) {
        ctx.strokeStyle = rgba(tr.col, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(x1, ty);
        ctx.lineTo(x2, ty);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(tr.col, isTrHl ? 1 : 0.96);
      ctx.lineWidth = isTrHl ? 3.6 : 3.0;
      ctx.beginPath();
      ctx.moveTo(x1, ty - 4);
      ctx.lineTo(x1, ty + 4);
      ctx.moveTo(x1, ty);
      ctx.lineTo(x2, ty);
      ctx.moveTo(x2, ty - 4);
      ctx.lineTo(x2, ty + 4);
      ctx.stroke();

      ctx.fillStyle = rgba(tr.col, 1);
      ctx.beginPath();
      ctx.arc(obsX, ty, isTrHl ? 4.0 : 3.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(tr.label, Math.max(lBox.x + 28, x1 - 5), ty + 3.2);
      ctx.restore();
    });

    // Right panel: Lower vs Upper Arm Asymmetry Gauge & BCa Diagnostics
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Arm Asymmetry Gauge (around θ̂)', rBox.x, rBox.y - 10);

    const gCenter = rBox.x + rBox.w * 0.5;
    const maxArm = Math.max(
      1e-4,
      thetaObs - cltLo,
      cltHi - thetaObs,
      thetaObs - pctLo,
      pctHi - thetaObs,
      thetaObs - bcaLo,
      bcaHi - thetaObs,
    );
    const armScale = (rBox.w * 0.42) / maxArm;

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(gCenter, rBox.y + 24);
    ctx.lineTo(gCenter, rBox.y + 132);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('← Lower Arm | Upper Arm →', gCenter, rBox.y + 18);

    tracks.forEach((tr, idx) => {
      const y = rBox.y + 38 + idx * 32;
      const loArm = Math.max(0, thetaObs - tr.lo);
      const hiArm = Math.max(0, tr.hi - thetaObs);
      const ratio = loArm > 1e-6 ? hiArm / loArm : 0;
      const isTrHl = activeHl === tr.key;

      ctx.save();
      if (s2Dim && !isTrHl) ctx.globalAlpha = 0.28;
      // Label row
      ctx.fillStyle = rgba(tr.col, 1);
      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${tr.label}`, rBox.x + 12, y - 3);
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(T.fg, 0.88);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`R = ${ratio.toFixed(2)}`, rBox.x + rBox.w - 12, y - 3);

      // Bars
      ctx.fillStyle = rgba(tr.col, isTrHl ? 0.86 : 0.72);
      ctx.fillRect(gCenter - loArm * armScale, y + 2, loArm * armScale, 11);
      ctx.fillStyle = rgba(tr.col, isTrHl ? 1 : 0.96);
      ctx.fillRect(gCenter, y + 2, hiArm * armScale, 11);
      if (isTrHl) {
        ctx.strokeStyle = rgba(tr.col, 1);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(gCenter - loArm * armScale, y + 1.5, (loArm + hiArm) * armScale, 12);
      }
      ctx.restore();
    });

    // BCa diagnostic card at bottom of right panel
    const diagY = rBox.y + 142;
    const diagH = rBox.h - 154;
    ctx.fillStyle = hlBca ? rgba(T.purple, T.dark ? 0.16 : 0.08) : rgba(T.card, 0.9);
    ctx.fillRect(rBox.x + 12, diagY, rBox.w - 24, diagH);
    ctx.strokeStyle = hlBca ? rgba(T.purple, 1) : rgba(T.purple, s2Dim ? 0.25 : 0.55);
    ctx.lineWidth = hlBca ? 2.2 : 1;
    ctx.strokeRect(rBox.x + 12, diagY, rBox.w - 24, diagH);

    ctx.fillStyle = rgba(T.purple, 1);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(accValid ? 'BCa Bias & Skew Correction' : 'BC Bias Correction (Median caveat)', rBox.x + 20, diagY + 17);

    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`z₀ = ${z0 >= 0 ? '+' : ''}${z0.toFixed(3)}   (${((below / s2Boot.length) * 100).toFixed(1)}% < θ̂)`, rBox.x + 20, diagY + 35);
    ctx.fillText(
      accValid ? `a  = ${acc >= 0 ? '+' : ''}${acc.toFixed(3)}   (jackknife skew)` : `a  = 0.000   (jackknife unstable for median)`,
      rBox.x + 20,
      diagY + 51,
    );
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText(`α₁=${(a1 * 100).toFixed(1)}%  α₂=${(a2 * 100).toFixed(1)}%  (vs ${(alpha * 50).toFixed(1)}%, ${(100 - alpha * 50).toFixed(1)}%)`, rBox.x + 20, diagY + 67);

    valBt2Conf.textContent = `${s2Conf}%`;
    const pctRatio = thetaObs - pctLo > 1e-6 ? (pctHi - thetaObs) / (thetaObs - pctLo) : 0;
    bt2Readout.textContent = `CLT=[${meta.fmt(cltLo)}, ${meta.fmt(cltHi)}] (R=1.00) · Pct=[${meta.fmt(pctLo)}, ${meta.fmt(pctHi)}] (R=${pctRatio.toFixed(2)}) · ${accValid ? 'BCa' : 'BC'}=[${meta.fmt(bcaLo)}, ${meta.fmt(bcaHi)}]`;
    bt2Eq.innerHTML = renderInlineMath(
      `\\hl{pct-interval}{teal}{\\mathrm{Pct}_{${s2Conf}\\%} = [${fmtTex(meta.fmt(pctLo))},\\; ${fmtTex(meta.fmt(pctHi))}]}, \\quad \\hl{bca-bias}{purple}{z_0 = ${z0.toFixed(3)}}, \\quad a = ${acc.toFixed(3)}`,
    );
  }

  bt2Presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      bt2Presets.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2Preset = (btn.dataset.preset as CiPresetKey) ?? 'salaries-mean';
      runS2Bootstrap();
      drawCi();
    });
  });
  btnBt2Bca.addEventListener('click', () => {
    s2ShowBca = !s2ShowBca;
    btnBt2Bca.setAttribute('aria-pressed', s2ShowBca ? 'true' : 'false');
    drawCi();
  });
  btnBt2Resample.addEventListener('click', () => {
    s2Seed += 31;
    runS2Bootstrap();
    drawCi();
  });
  slBt2Conf.addEventListener('input', () => {
    s2Conf = Number(slBt2Conf.value);
    drawCi();
  });

  // =========================================================================
  // Stage 03 — Where the Bootstrap Breaks: Zero Lies Stress Lab
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-boot-break');
  const bt3Presets = qa<HTMLButtonElement>('.bt3-preset');
  const btnBt3Fix = q<HTMLButtonElement>('#btn-bt3-fix');
  const btnBt3New = q<HTMLButtonElement>('#btn-bt3-new');
  const slBt3N = q<HTMLInputElement>('#sl-bt3-n');
  const valBt3N = q<HTMLElement>('#val-bt3-n');
  const bt3Readout = q<HTMLElement>('#bt3-readout');
  const bt3Eq = q<HTMLElement>('#bt3-eq');

  type BreakMode = 'max' | 'tiny' | 'cauchy' | 'ar1';
  let s3Mode: BreakMode = 'max';
  let s3N = 20;
  let s3ShowBlockFix = false;
  let s3Seed = 4207;

  interface BreakData {
    sample: number[];
    iidShuffle: number[];
    blockResample: number[];
    trueStats: number[];
    bootStats: number[];
    blockStats: number[];
    obsStat: number;
    pAtMax?: number;
    pAtMaxTheory?: number;
    pAboveMax?: number;
    seTrue: number;
    seBoot: number;
    seBlock: number;
    xMin: number;
    xMax: number;
    titleLeft: string;
    titleRight: string;
    subNote: string;
  }

  function genAr1(rng: () => number, n: number, phi = 0.8): number[] {
    const out = new Array<number>(n);
    const sig = Math.sqrt(1 - phi * phi);
    out[0] = standardNormalSample(rng);
    for (let t = 1; t < n; t++) out[t] = phi * out[t - 1] + sig * standardNormalSample(rng);
    return out;
  }

  function movingBlockSample(series: number[], blockLen: number, rng: () => number): number[] {
    const n = series.length;
    const out: number[] = [];
    const maxStart = Math.max(0, n - blockLen);
    while (out.length < n) {
      const start = Math.floor(rng() * (maxStart + 1));
      for (let k = 0; k < blockLen && out.length < n; k++) out.push(series[start + k]);
    }
    return out;
  }

  function computeBreakData(): BreakData {
    const rng = createSeededRng(s3Seed);
    const n = s3N;
    const B = 1500;
    const M = 1500;

    if (s3Mode === 'max') {
      const theta = 100;
      const sample = Array.from({ length: n }, () => rng() * theta);
      const mObs = arrMax(sample);
      const bootStats = new Array<number>(B);
      let atMax = 0;
      let aboveMax = 0;
      for (let b = 0; b < B; b++) {
        let bm = -Infinity;
        for (let i = 0; i < n; i++) {
          const v = sample[Math.floor(rng() * n)];
          if (v > bm) bm = v;
        }
        bootStats[b] = bm;
        if (bm === mObs) atMax++;
        if (bm > mObs) aboveMax++;
      }
      const trueStats = new Array<number>(M);
      for (let m = 0; m < M; m++) {
        let tm = -Infinity;
        for (let i = 0; i < n; i++) {
          const v = rng() * theta;
          if (v > tm) tm = v;
        }
        trueStats[m] = tm;
      }
      const lo = Math.min(arrSorted(bootStats)[Math.floor(B * 0.01)], arrSorted(trueStats)[Math.floor(M * 0.01)], 100 - 350 / Math.max(4, n));
      return {
        sample,
        iidShuffle: [],
        blockResample: [],
        trueStats,
        bootStats,
        blockStats: [],
        obsStat: mObs,
        pAtMax: atMax / B,
        pAtMaxTheory: 1 - Math.pow(1 - 1 / n, n),
        pAboveMax: aboveMax / B,
        seTrue: arrSd(trueStats),
        seBoot: arrSd(bootStats),
        seBlock: 0,
        xMin: clamp(lo, 0, 96),
        xMax: 101.5,
        titleLeft: `Observed Unif(0, 100) Sample (n = ${n})`,
        titleRight: 'Sample Max Mₙ — Spike at M_obs, 0% Above',
        subNote: `True θ = 100 is unseen!`,
      };
    }

    if (s3Mode === 'tiny') {
      // Exponential(1) small sample
      const sample = Array.from({ length: n }, () => -Math.log(Math.max(1e-9, rng())));
      const obsStat = arrMean(sample);
      const bootStats = new Array<number>(B);
      for (let b = 0; b < B; b++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += sample[Math.floor(rng() * n)];
        bootStats[b] = s / n;
      }
      const trueStats = new Array<number>(M);
      for (let m = 0; m < M; m++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += -Math.log(Math.max(1e-9, rng()));
        trueStats[m] = s / n;
      }
      const sTrue = arrSorted(trueStats);
      const sBoot = arrSorted(bootStats);
      return {
        sample,
        iidShuffle: [],
        blockResample: [],
        trueStats,
        bootStats,
        blockStats: [],
        obsStat,
        seTrue: arrSd(trueStats),
        seBoot: arrSd(bootStats),
        seBlock: 0,
        xMin: Math.max(0, Math.min(sTrue[0], sBoot[0]) - 0.1),
        xMax: Math.max(sTrue[Math.floor(M * 0.99)], sBoot[sBoot.length - 1]) + 0.15,
        titleLeft: `Tiny Exp(1) Urn (n = ${n})`,
        titleRight: 'Spiky Discrete Resample vs. Smooth True Law',
        subNote: `Variance shrinks by (n−1)/n = ${((n - 1) / n).toFixed(2)}`,
      };
    }

    if (s3Mode === 'cauchy') {
      const sampleCauchy = () => Math.tan(Math.PI * (rng() - 0.5));
      const sample = Array.from({ length: n }, () => sampleCauchy());
      const obsStat = arrMean(sample);
      const bootStats = new Array<number>(B);
      for (let b = 0; b < B; b++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += sample[Math.floor(rng() * n)];
        bootStats[b] = s / n;
      }
      const trueStats = new Array<number>(M);
      for (let m = 0; m < M; m++) trueStats[m] = sampleCauchy(); // mean of n iid Cauchy = Cauchy!
      // Clip display range to central 94% so comb structure is clearly visible
      const sb = arrSorted(bootStats);
      const st = arrSorted(trueStats);
      const xMin = Math.max(-25, Math.min(sb[Math.floor(B * 0.03)], st[Math.floor(M * 0.05)]));
      const xMax = Math.min(25, Math.max(sb[Math.floor(B * 0.97)], st[Math.floor(M * 0.95)]));
      return {
        sample,
        iidShuffle: [],
        blockResample: [],
        trueStats,
        bootStats,
        blockStats: [],
        obsStat,
        seTrue: (st[Math.floor(M * 0.75)] - st[Math.floor(M * 0.25)]) / 1.349, // robust IQR scale
        seBoot: (sb[Math.floor(B * 0.75)] - sb[Math.floor(B * 0.25)]) / 1.349,
        seBlock: 0,
        xMin,
        xMax: Math.max(xMin + 4, xMax),
        titleLeft: `Cauchy(0,1) Sample (n = ${n} — Outlier Dominates)`,
        titleRight: 'Combed Bootstrap Mean (Outlier 0×, 1×, 2×…)',
        subNote: 'Infinite variance: SD(X̄) does not exist!',
      };
    }

    // AR(1) phi = 0.80
    const phi = 0.8;
    const sample = genAr1(rng, n, phi);
    const obsStat = arrMean(sample);
    const iidShuffle = Array.from({ length: n }, () => sample[Math.floor(rng() * n)]);
    const blockLen = clamp(Math.round(Math.pow(n, 0.5)), 2, 10);
    const blockResample = movingBlockSample(sample, blockLen, rng);
    const bootStats = new Array<number>(B);
    const blockStats = new Array<number>(B);
    for (let b = 0; b < B; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += sample[Math.floor(rng() * n)];
      bootStats[b] = s / n;
      blockStats[b] = arrMean(movingBlockSample(sample, blockLen, rng));
    }
    const trueStats = new Array<number>(M);
    for (let m = 0; m < M; m++) trueStats[m] = arrMean(genAr1(rng, n, phi));
    const sTrue = arrSorted(trueStats);
    const sBoot = arrSorted(bootStats);
    const spanLo = Math.min(sTrue[0], sBoot[0], obsStat) - 0.15;
    const spanHi = Math.max(sTrue[sTrue.length - 1], sBoot[sBoot.length - 1], obsStat) + 0.15;
    return {
      sample,
      iidShuffle,
      blockResample,
      trueStats,
      bootStats,
      blockStats,
      obsStat,
      seTrue: arrSd(trueStats),
      seBoot: arrSd(bootStats),
      seBlock: arrSd(blockStats),
      xMin: spanLo,
      xMax: spanHi,
      titleLeft: `AR(1) Wave (φ = 0.80) vs. ${s3ShowBlockFix ? `Block (L=${blockLen})` : 'IID Shuffle'}`,
      titleRight: 'Sample Mean X̄ₙ — Naive IID Misses Spread',
      subNote: `Asymptotic Var inflation: (1+φ)/(1−φ) = 9.0×`,
    };
  }

  function drawBreak(): void {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const d = computeBreakData();
    const n = s3N;
    const hlSpike = activeHl === 'boundary-spike' && s3Mode === 'max';
    const hlDead = activeHl === 'dead-zone' && s3Mode === 'max';

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.45), h: h - 52 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 252 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 52 };

    // Left panel
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(d.titleLeft, lBox.x, lBox.y - 10);

    if (s3Mode === 'max') {
      const mObs = d.obsStat;
      const axisY = lBox.y + lBox.h * 0.56;
      const axL = lBox.x + 22;
      const axR = lBox.x + lBox.w - 22;
      const toX = (v: number) => axL + (clamp(v, 0, 100) / 100) * (axR - axL);

      // Forbidden dead zone (M_obs, 100]
      ctx.fillStyle = hlDead ? rgba(T.blue, T.dark ? 0.24 : 0.16) : rgba(T.crimson, 0.14);
      ctx.fillRect(toX(mObs), lBox.y + 40, Math.max(2, toX(100) - toX(mObs)), lBox.h - 92);
      if (hlDead) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(T.blue, 0.95);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(toX(mObs), lBox.y + 40, Math.max(2, toX(100) - toX(mObs)), lBox.h - 92);
        ctx.restore();
      }

      // Axis
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(axL, axisY);
      ctx.lineTo(axR, axisY);
      ctx.stroke();

      // Observed marbles along strip
      for (let i = 0; i < d.sample.length; i++) {
        const px = toX(d.sample[i]);
        const py = axisY - ((i % 3) - 1) * 11;
        const isMax = d.sample[i] === mObs;
        if (hlSpike && isMax) {
          ctx.beginPath();
          ctx.arc(px, py, 13, 0, Math.PI * 2);
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.34 : 0.26);
          ctx.fill();
        }
        ctx.save();
        if ((hlSpike && !isMax) || hlDead) ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.arc(px, py, isMax ? (hlSpike ? 8.2 : 7.2) : 5.0, 0, Math.PI * 2);
        ctx.fillStyle = isMax ? rgba(T.crimson, 1) : rgba(T.blue, 0.85);
        ctx.fill();
        ctx.strokeStyle = rgba(T.bg, 1);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      // M_obs wall
      if (hlSpike) {
        ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(toX(mObs), lBox.y + 36);
        ctx.lineTo(toX(mObs), lBox.y + lBox.h - 46);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlDead ? 0.55 : 0.95);
      ctx.lineWidth = hlSpike ? 3.0 : 2.4;
      ctx.beginPath();
      ctx.moveTo(toX(mObs), lBox.y + 36);
      ctx.lineTo(toX(mObs), lBox.y + lBox.h - 46);
      ctx.stroke();

      // True theta = 100 dashed line
      ctx.save();
      if (hlDead) {
        ctx.strokeStyle = rgba(T.blue, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(toX(100), lBox.y + 36);
        ctx.lineTo(toX(100), lBox.y + lBox.h - 46);
        ctx.stroke();
      }
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.blue, hlSpike ? 0.45 : 0.95);
      ctx.lineWidth = hlDead ? 2.8 : 2;
      ctx.beginPath();
      ctx.moveTo(toX(100), lBox.y + 36);
      ctx.lineTo(toX(100), lBox.y + lBox.h - 46);
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.crimson, hlDead ? 0.6 : 1);
      ctx.textAlign = 'right';
      ctx.fillText(`M_obs = ${mObs.toFixed(1)}`, toX(mObs) - 6, lBox.y + 52);
      ctx.fillStyle = rgba(T.blue, hlSpike ? 0.5 : 1);
      ctx.textAlign = 'right';
      ctx.fillText('θ=100', toX(100) - 2, lBox.y + lBox.h - 32);

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      for (const v of [0, 25, 50, 75, 100]) ctx.fillText(`${v}`, toX(v), axisY + 34);

      drawTextPill(
        ctx,
        [
          { text: `P(M* = M_obs) = ${(d.pAtMax! * 100).toFixed(1)}% (theory ${(d.pAtMaxTheory! * 100).toFixed(1)}%)`, color: rgba(T.crimson, hlDead ? 0.5 : 1) },
          { text: `P(M* > M_obs) = 0.0%  (cannot reach θ!)`, color: hlDead ? rgba(T.blue, 1) : rgba(T.muted, hlSpike ? 0.5 : 1) },
        ],
        lBox.x + 10,
        lBox.y + lBox.h - 44,
        rgba(T.bg, 0.9),
        hlSpike ? rgba(T.crimson, 0.95) : hlDead ? rgba(T.blue, 0.95) : rgba(T.border, 0.7),
      );
    } else if (s3Mode === 'ar1') {
      // Time series wave vs IID shuffle or Block resample
      const topBox = { x: lBox.x + 16, y: lBox.y + 24, w: lBox.w - 30, h: Math.floor((lBox.h - 68) * 0.48) };
      const botBox = { x: lBox.x + 16, y: topBox.y + topBox.h + 26, w: lBox.w - 30, h: topBox.h };
      const all = d.sample.concat(d.iidShuffle);
      const yMax = Math.max(2.2, ...all.map(Math.abs)) * 1.1;
      const toTX = (t: number, b: typeof topBox) => b.x + (t / Math.max(1, n - 1)) * b.w;
      const toTY = (v: number, b: typeof topBox) => b.y + b.h / 2 - (v / yMax) * (b.h * 0.46);

      // Observed AR(1)
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.beginPath();
      ctx.moveTo(topBox.x, topBox.y + topBox.h / 2);
      ctx.lineTo(topBox.x + topBox.w, topBox.y + topBox.h / 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(T.blue, 0.95);
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      d.sample.forEach((v, i) => {
        if (i === 0) ctx.moveTo(toTX(i, topBox), toTY(v, topBox));
        else ctx.lineTo(toTX(i, topBox), toTY(v, topBox));
      });
      ctx.stroke();
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Observed AR(1) series (correlated waves)', topBox.x, topBox.y - 5);

      // Resample comparison
      const comp = s3ShowBlockFix ? d.blockResample : d.iidShuffle;
      const compCol = s3ShowBlockFix ? T.teal : T.amber;
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.beginPath();
      ctx.moveTo(botBox.x, botBox.y + botBox.h / 2);
      ctx.lineTo(botBox.x + botBox.w, botBox.y + botBox.h / 2);
      ctx.stroke();

      ctx.strokeStyle = rgba(compCol, 0.92);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      comp.forEach((v, i) => {
        if (i === 0) ctx.moveTo(toTX(i, botBox), toTY(v, botBox));
        else ctx.lineTo(toTX(i, botBox), toTY(v, botBox));
      });
      ctx.stroke();
      ctx.fillStyle = rgba(compCol, 1);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        s3ShowBlockFix ? 'Moving block resample (preserves local waves!)' : 'Naive IID resample (destroys every wave!)',
        botBox.x,
        botBox.y - 5,
      );
    } else {
      // Tiny or Cauchy: stem plot of the observed sample
      const plot = { x: lBox.x + 20, y: lBox.y + 34, w: lBox.w - 38, h: lBox.h - 76 };
      const sorted = arrSorted(d.sample);
      const maxAbs = s3Mode === 'cauchy'
        ? Math.max(4, ...d.sample.map(Math.abs))
        : Math.max(1.5, ...d.sample);
      const zeroY = s3Mode === 'cauchy' ? plot.y + plot.h / 2 : plot.y + plot.h;
      const toX = (i: number) => plot.x + ((i + 0.5) / n) * plot.w;
      const toY = (v: number) =>
        s3Mode === 'cauchy'
          ? zeroY - (v / maxAbs) * (plot.h * 0.45)
          : zeroY - (v / maxAbs) * (plot.h * 0.88);

      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(plot.x, zeroY);
      ctx.lineTo(plot.x + plot.w, zeroY);
      ctx.stroke();

      const extreme = Math.max(...d.sample.map(Math.abs));
      for (let i = 0; i < n; i++) {
        const v = sorted[i];
        const isOutlier = s3Mode === 'cauchy' && Math.abs(v) === extreme;
        const px = toX(i);
        const py = toY(v);
        ctx.strokeStyle = isOutlier ? rgba(T.crimson, 0.95) : rgba(T.blue, 0.72);
        ctx.lineWidth = isOutlier ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.moveTo(px, zeroY);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, isOutlier ? 6.2 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = isOutlier ? rgba(T.crimson, 1) : rgba(T.blue, 0.9);
        ctx.fill();
      }
      drawTextPill(
        ctx,
        [
          {
            text:
              s3Mode === 'cauchy'
                ? `Largest outlier: ${extreme.toFixed(1)} (drives comb spikes!)`
                : `Sample mean: ${d.obsStat.toFixed(2)} (only ${n} marbles)`,
            color: rgba(s3Mode === 'cauchy' ? T.crimson : T.blue, 1),
          },
          { text: d.subNote, color: rgba(T.muted, 1) },
        ],
        lBox.x + 10,
        lBox.y + lBox.h - 44,
        rgba(T.bg, 0.9),
        rgba(T.border, 0.7),
      );
    }

    // Right panel: True Sampling Law vs. Naive IID Bootstrap (+ optional Block Fix)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(d.titleRight, rBox.x, rBox.y - 10);

    const rPlot = { x: rBox.x + 18, y: rBox.y + 40, w: rBox.w - 34, h: rBox.h - 70 };
    const nBins = s3Mode === 'max' ? 28 : s3Mode === 'cauchy' ? 36 : 26;
    const span = Math.max(1e-6, d.xMax - d.xMin);
    const binW = span / nBins;

    // Precompute true histogram density to size y-axis cleanly
    const trueCounts = new Array<number>(nBins).fill(0);
    for (let i = 0; i < d.trueStats.length; i++) {
      const v = d.trueStats[i];
      if (v < d.xMin || v > d.xMax) continue;
      const bi = Math.min(nBins - 1, Math.max(0, Math.floor((v - d.xMin) / binW)));
      trueCounts[bi]++;
    }
    let trueMaxD = 0;
    for (let i = 0; i < nBins; i++) trueMaxD = Math.max(trueMaxD, trueCounts[i] / (d.trueStats.length * binW));

    const hist = drawHistogram(
      ctx,
      d.bootStats,
      rPlot,
      d.xMin,
      d.xMax,
      nBins,
      rgba(T.crimson, hlDead ? 0.16 : hlSpike ? (T.dark ? 0.58 : 0.48) : (T.dark ? 0.52 : 0.42)),
      rgba(T.crimson, hlDead ? 0.35 : 0.9),
      trueMaxD * 1.12,
    );

    if (hlSpike) {
      const spikeBi = Math.min(nBins - 1, Math.max(0, Math.floor((d.obsStat - d.xMin) / binW)));
      const spikeCount = hist.counts[spikeBi];
      if (spikeCount > 0) {
        const den = spikeCount / (d.bootStats.length * binW);
        const bx = hist.toX(d.xMin + spikeBi * binW);
        const bw = Math.max(2, rPlot.w / nBins - 1);
        const by = hist.toY(den);
        const bh = rPlot.y + rPlot.h - by;
        ctx.save();
        ctx.fillStyle = rgba(T.crimson, T.dark ? 0.3 : 0.22);
        ctx.fillRect(bx - 3, by - 3, bw + 7, bh + 3);
        ctx.fillStyle = rgba(T.crimson, 0.88);
        ctx.fillRect(bx + 0.5, by, bw, bh);
        ctx.strokeStyle = rgba(T.crimson, 1);
        ctx.lineWidth = 2.0;
        ctx.strokeRect(bx + 0.5, by, bw, bh);
        ctx.restore();
      }
    }

    // Optional Moving Block Bootstrap overlay on AR(1)
    if (s3Mode === 'ar1' && s3ShowBlockFix && d.blockStats.length > 0) {
      const blkCounts = new Array<number>(nBins).fill(0);
      for (let i = 0; i < d.blockStats.length; i++) {
        const v = d.blockStats[i];
        if (v < d.xMin || v > d.xMax) continue;
        const bi = Math.min(nBins - 1, Math.max(0, Math.floor((v - d.xMin) / binW)));
        blkCounts[bi]++;
      }
      ctx.strokeStyle = rgba(T.teal, 0.96);
      ctx.fillStyle = rgba(T.teal, 0.16);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(rPlot.x, rPlot.y + rPlot.h);
      for (let i = 0; i < nBins; i++) {
        const cx = rPlot.x + ((i + 0.5) / nBins) * rPlot.w;
        const den = blkCounts[i] / (d.blockStats.length * binW);
        ctx.lineTo(cx, hist.toY(den));
      }
      ctx.lineTo(rPlot.x + rPlot.w, rPlot.y + rPlot.h);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Dashed True Sampling Distribution outline
    if (hlDead) {
      const mXClip = clamp(hist.toX(d.obsStat), rPlot.x, rPlot.x + rPlot.w);
      ctx.save();
      ctx.beginPath();
      ctx.rect(mXClip, rPlot.y, Math.max(0, rPlot.x + rPlot.w - mXClip), rPlot.h);
      ctx.clip();
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.34 : 0.24);
      ctx.beginPath();
      ctx.moveTo(rPlot.x, rPlot.y + rPlot.h);
      for (let i = 0; i < nBins; i++) {
        const cx = rPlot.x + ((i + 0.5) / nBins) * rPlot.w;
        const den = trueCounts[i] / (d.trueStats.length * binW);
        ctx.lineTo(cx, hist.toY(den));
      }
      ctx.lineTo(rPlot.x + rPlot.w, rPlot.y + rPlot.h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    if (hlDead) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.28 : 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let i = 0; i < nBins; i++) {
        const cx = rPlot.x + ((i + 0.5) / nBins) * rPlot.w;
        const den = trueCounts[i] / (d.trueStats.length * binW);
        if (i === 0) ctx.moveTo(cx, hist.toY(den));
        else ctx.lineTo(cx, hist.toY(den));
      }
      ctx.stroke();
    }
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.blue, hlSpike ? 0.38 : 0.98);
    ctx.lineWidth = hlDead ? 3.0 : 2.3;
    ctx.beginPath();
    for (let i = 0; i < nBins; i++) {
      const cx = rPlot.x + ((i + 0.5) / nBins) * rPlot.w;
      const den = trueCounts[i] / (d.trueStats.length * binW);
      if (i === 0) ctx.moveTo(cx, hist.toY(den));
      else ctx.lineTo(cx, hist.toY(den));
    }
    ctx.stroke();
    ctx.restore();

    // Baseline
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rPlot.x, rPlot.y + rPlot.h);
    ctx.lineTo(rPlot.x + rPlot.w, rPlot.y + rPlot.h);
    ctx.stroke();

    // Hatch empty zone above M_obs on max mode
    if (s3Mode === 'max') {
      const mX = hist.toX(d.obsStat);
      ctx.fillStyle = hlDead ? rgba(T.blue, T.dark ? 0.16 : 0.11) : rgba(T.crimson, 0.1);
      ctx.fillRect(mX, rPlot.y, Math.max(0, rPlot.x + rPlot.w - mX), rPlot.h);
      if (hlSpike) {
        ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(mX, rPlot.y);
        ctx.lineTo(mX, rPlot.y + rPlot.h);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlDead ? 0.55 : 0.95);
      ctx.lineWidth = hlSpike ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.moveTo(mX, rPlot.y);
      ctx.lineTo(mX, rPlot.y + rPlot.h);
      ctx.stroke();

      ctx.fillStyle = hlDead ? rgba(T.blue, 1) : rgba(T.crimson, 1);
      ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const deadMid = (mX + rPlot.x + rPlot.w) / 2;
      if (rPlot.x + rPlot.w - mX > 26) ctx.fillText('0%', deadMid, rPlot.y + rPlot.h * 0.5);
    }

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const tv of niceTickValues(d.xMin, d.xMax, 4)) {
      const tx = hist.toX(tv);
      if (tx >= rPlot.x + 10 && tx <= rPlot.x + rPlot.w - 10) {
        ctx.fillText(Math.abs(tv) >= 10 ? tv.toFixed(0) : tv.toFixed(1), tx, rPlot.y + rPlot.h + 15);
      }
    }

    // Diagnostic pill
    const diagLines =
      s3Mode === 'max'
        ? [
            { text: `Spike at M_obs: ${(d.pAtMax! * 100).toFixed(1)}%`, color: rgba(T.crimson, hlDead ? 0.5 : 1) },
            { text: `Mass > M_obs: 0.0%`, color: hlDead ? rgba(T.blue, 1) : rgba(T.muted, hlSpike ? 0.5 : 1) },
          ]
        : s3Mode === 'cauchy'
        ? [
            { text: `True IQR scale: ${d.seTrue.toFixed(2)}`, color: rgba(T.blue, 1) },
            { text: `Boot IQR scale: ${d.seBoot.toFixed(2)}`, color: rgba(T.crimson, 1) },
          ]
        : [
            { text: `True SE: ${d.seTrue.toFixed(3)}`, color: rgba(T.blue, 1) },
            { text: `IID SE_boot: ${d.seBoot.toFixed(3)} (${(d.seTrue / Math.max(1e-6, d.seBoot)).toFixed(2)}× low)`, color: rgba(T.crimson, 1) },
            ...(s3Mode === 'ar1' && s3ShowBlockFix
              ? [{ text: `Block SE: ${d.seBlock.toFixed(3)}`, color: rgba(T.teal, 1) }]
              : []),
          ];

    drawTextPill(
      ctx,
      diagLines,
      rBox.x + 10,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      hlSpike ? rgba(T.crimson, 0.95) : hlDead ? rgba(T.blue, 0.95) : rgba(T.border, 0.8),
      'left',
    );

    valBt3N.textContent = `n = ${n}`;
    if (s3Mode === 'max') {
      bt3Readout.textContent = `Unif(0,100) n=${n} · M_obs=${d.obsStat.toFixed(2)} · P(M*=M_obs)=${(d.pAtMax! * 100).toFixed(1)}% (theory ${(d.pAtMaxTheory! * 100).toFixed(1)}%) · P(M*>M_obs)=0.0%`;
      bt3Eq.innerHTML = renderInlineMath(
        `\\hl{boundary-spike}{crimson}{\\mathbb{P}(M^*_{${n}} = M_{\\mathrm{obs}})} = ${(d.pAtMax! * 100).toFixed(1)}\\%\\;(\\text{theory } ${(d.pAtMaxTheory! * 100).toFixed(1)}\\%), \\qquad \\hl{dead-zone}{blue}{\\mathbb{P}(M^*_{${n}} > M_{\\mathrm{obs}}) = 0}`,
      );
    } else if (s3Mode === 'ar1') {
      bt3Readout.textContent = `AR(1) φ=0.80, n=${n} · True SE=${d.seTrue.toFixed(3)} · Naive IID SE=${d.seBoot.toFixed(3)} (${(d.seTrue / Math.max(1e-6, d.seBoot)).toFixed(2)}× underestimate)${s3ShowBlockFix ? ` · Block SE=${d.seBlock.toFixed(3)}` : ''}`;
      bt3Eq.innerHTML = renderInlineMath(
        `\\mathrm{SE}_{\\mathrm{true}} = ${d.seTrue.toFixed(3)}, \\qquad \\widehat{\\mathrm{SE}}_{\\mathrm{IID}} = ${d.seBoot.toFixed(3)}, \\qquad \\frac{\\mathrm{SE}_{\\mathrm{true}}}{\\widehat{\\mathrm{SE}}_{\\mathrm{IID}}} = ${(d.seTrue / Math.max(1e-6, d.seBoot)).toFixed(2)}\\times`,
      );
    } else if (s3Mode === 'cauchy') {
      bt3Readout.textContent = `Cauchy(0,1) n=${n} · True IQR/1.35=${d.seTrue.toFixed(2)} · Boot IQR/1.35=${d.seBoot.toFixed(2)} · SD(X̄) is infinite (no CLT!)`;
      bt3Eq.innerHTML = renderInlineMath(
        `\\bar{X}_{${n}} \\sim \\mathrm{Cauchy}(0, 1) \\quad (\\mathrm{Var}(\\bar{X}) = \\infty), \\qquad \\mathrm{scale}_{\\mathrm{boot}} = ${d.seBoot.toFixed(2)}`,
      );
    } else {
      bt3Readout.textContent = `Tiny Exp(1) n=${n} · True SE=${d.seTrue.toFixed(3)} · Naive SE_boot=${d.seBoot.toFixed(3)} · Ratio=${(d.seTrue / Math.max(1e-6, d.seBoot)).toFixed(2)}×`;
      bt3Eq.innerHTML = renderInlineMath(
        `n = ${n}:\\quad \\mathrm{SE}_{\\mathrm{true}} = ${d.seTrue.toFixed(3)}, \\qquad \\widehat{\\mathrm{SE}}_{\\mathrm{boot}} = ${d.seBoot.toFixed(3)}, \\qquad \\tfrac{n-1}{n} = ${((n - 1) / n).toFixed(2)}`,
      );
    }

    // Update block fix button state subtly when not in AR(1)
    btnBt3Fix.disabled = s3Mode !== 'ar1';
    btnBt3Fix.style.opacity = s3Mode === 'ar1' ? '1' : '0.45';
  }

  bt3Presets.forEach((btn) => {
    btn.addEventListener('click', () => {
      bt3Presets.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3Mode = (btn.dataset.mode as BreakMode) ?? 'max';
      if (s3Mode === 'tiny') s3N = 4;
      else if (s3Mode === 'ar1') s3N = 40;
      else s3N = 20;
      slBt3N.value = String(s3N);
      if (s3Mode !== 'ar1') {
        s3ShowBlockFix = false;
        btnBt3Fix.setAttribute('aria-pressed', 'false');
      }
      drawBreak();
    });
  });
  btnBt3Fix.addEventListener('click', () => {
    if (s3Mode !== 'ar1') return;
    s3ShowBlockFix = !s3ShowBlockFix;
    btnBt3Fix.setAttribute('aria-pressed', s3ShowBlockFix ? 'true' : 'false');
    drawBreak();
  });
  btnBt3New.addEventListener('click', () => {
    s3Seed += 29;
    drawBreak();
  });
  slBt3N.addEventListener('input', () => {
    s3N = Number(slBt3N.value);
    drawBreak();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches(): void {
    q('#sw-bt1-0').style.background = rgba(T.subtle, 0.5);
    q('#sw-bt1-1').style.background = rgba(T.blue, 0.92);
    q('#sw-bt1-2').style.background = rgba(T.amber, 0.92);
    q('#sw-bt1-3').style.background = rgba(T.crimson, 0.92);
    q('#sw-bt1-ci').style.background = rgba(T.teal, 0.92);

    q('#sw-bt2-clt').style.background = rgba(T.amber, 0.92);
    q('#sw-bt2-pct').style.background = rgba(T.teal, 0.92);
    q('#sw-bt2-bca').style.background = rgba(T.purple, 0.92);

    q('#sw-bt3-true').style.background = rgba(T.blue, 0.92);
    q('#sw-bt3-boot').style.background = rgba(T.crimson, 0.92);
    q('#sw-bt3-fix').style.background = rgba(T.teal, 0.92);
  }

  function redrawAll(): void {
    syncSwatches();
    drawUrn();
    drawCi();
    drawBreak();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });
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
    cancelS1Anim();
    offMathHl();
    offTheme();
    offResize();
  };
}
