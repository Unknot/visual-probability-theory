import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createLogFactorialTable } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const SURF_N = 12;
const LOG_FACT = createLogFactorialTable(SURF_N);

function logBinomPmf(k: number, n: number, th: number): number {
  const t = clamp(th, 1e-12, 1 - 1e-12);
  let lf = 0;
  if (n <= SURF_N) {
    lf = LOG_FACT[n] - LOG_FACT[k] - LOG_FACT[n - k];
  } else {
    // Simple Stirling/direct loop only needed outside cache (unused for SURF_N)
    for (let i = 1; i <= k; i++) lf += Math.log(n - i + 1) - Math.log(i);
  }
  return lf + k * Math.log(t) + (n - k) * Math.log(1 - t);
}

function binomPmf(k: number, n: number, th: number): number {
  if (th <= 0) return k === 0 ? 1 : 0;
  if (th >= 1) return k === n ? 1 : 0;
  return Math.exp(logBinomPmf(k, n, th));
}

function logBinomLikRaw(k: number, n: number, th: number): number {
  let out = 0;
  if (k > 0) out += th <= 0 ? -Infinity : k * Math.log(th);
  if (n - k > 0) out += th >= 1 ? -Infinity : (n - k) * Math.log(1 - th);
  return out;
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) {
    canvas.style.height = target;
  }
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'Binomial has $\\binom{12}{9} = 220$ and Negative Binomial (stop at 3rd Tail) has $\\binom{11}{9} = 55$, so the ratio is a constant 4 for every $\\theta$. Both peak at $\\hat{\\theta} = 9/12 = 0.75$ and yield identical likelihood ratios (and Bayes posteriors).',
  a: 'At $p = 0.001$, squared error is only $(1 - 0.001)^2 \\approx 0.998$ (capped at 1), while $-\\log(0.001) \\approx 6.91$ nats (9.97 bits) and keeps climbing to $+\\infty$ as $p \\to 0$ while turning products into numerically safe sums.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'prob-slice': {
    label: 'Probability Slice',
    tip: 'Freezes coin bias $\\theta$ and sweeps outcomes $k$ horizontally across the surface; these bars form a true distribution and always sum to 1.',
    color: 'blue',
  },
  'likelihood-slice': {
    label: 'Likelihood Slice',
    tip: 'Freezes observed data $k$ and sweeps $\\theta$ vertically across the surface; its area is $\\frac{1}{n+1}$, not 1, so it gauges relative plausibility.',
    color: 'amber',
  },
  'stopping-coeff': {
    label: 'Stopping-Rule Constant',
    tip: 'Counts paths allowed by the stopping rule; switching from Binomial to Negative Binomial rescales this constant, which cancels completely in likelihood ratios.',
    color: 'teal',
  },
  'log-likelihood-sum': {
    label: 'Additive Log-Likelihood',
    tip: 'Taking logs turns fragile probability products like $p^{50}$ into numerically safe sums while keeping the maximum-likelihood peak in the exact same spot.',
    color: 'blue',
  },
  'surprise-penalty': {
    label: 'Surprise Penalty',
    tip: 'Measures $-\\log p$ (or $-\\log_2 p$ bits), shooting to $+\\infty$ as $p \\to 0$ so overconfident misses hurt vastly more than squared error.',
    color: 'crimson',
  },
  'observed-fisher': {
    label: 'Observed Fisher Curvature',
    tip: 'Measures downward curvature $-\\ell\'\'(\\hat{\\theta})$ at the peak; steeper curvature narrows the parabola and bell, shrinking $\\mathrm{SE} = 1/\\sqrt{\\mathcal{I}_{\\mathrm{obs}}}$ unless trapped on a boundary.',
    color: 'amber',
  },
  'relative-likelihood': {
    label: 'Relative Likelihood Ratio',
    tip: 'Exponentiating the shifted log-likelihood normalizes the summit to 1, removing arbitrary constants so the exact curve compares directly against a Gaussian bell.',
    color: 'blue',
  },
};

const SURF_HLS = new Set(['prob-slice', 'likelihood-slice', 'stopping-coeff']);
const SURP_HLS = new Set(['log-likelihood-sum', 'surprise-penalty']);
const HILL_HLS = new Set(['observed-fisher', 'relative-likelihood']);

function binomCoeff(n: number, k: number): number {
  return Math.round(Math.exp(LOG_FACT[n] - LOG_FACT[k] - LOG_FACT[n - k]));
}

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 7.1 — 2D Surface: Probability vs. Likelihood & Likelihood Principle
  // =========================================================================
  const surfCanvas = q<HTMLCanvasElement>('#canvas-surface');
  const surfModeBtns = qa<HTMLButtonElement>('.surf-mode');
  const surfPresetBtns = qa<HTMLButtonElement>('.surf-preset');
  const slSurfTh = q<HTMLInputElement>('#sl-surf-th');
  const slSurfK = q<HTMLInputElement>('#sl-surf-k');
  const valSurfTh = q<HTMLElement>('#val-surf-th');
  const valSurfK = q<HTMLElement>('#val-surf-k');
  const surfReadout = q<HTMLElement>('#surf-readout');
  const surfEq = q<HTMLElement>('#surf-eq');
  const surfLegAlt = q<HTMLElement>('#surf-leg-alt');

  let surfMode: 'dual' | 'principle' = 'dual';
  let surfTh = 0.5;
  let surfK = 9;
  let surfEqKey = '';
  let lastHeatRect = { x: 0, y: 0, w: 1, h: 1 };
  let isDraggingHeat = false;

  // Color scale normalized smoothly to surface peak density
  const SURF_COLOR_MAX = 0.52;

  function heatColor(t: number): string {
    // Smooth perceptual tint from surface -> blue -> amber in both themes
    const u = clamp(Math.pow(t, 0.72), 0, 1);
    const base = T.surface;
    const mid = T.blue;
    const hi = T.amber;
    if (u < 0.65) {
      const f = u / 0.65;
      const r = Math.round(base[0] + (mid[0] - base[0]) * f);
      const g = Math.round(base[1] + (mid[1] - base[1]) * f);
      const b = Math.round(base[2] + (mid[2] - base[2]) * f);
      return `rgb(${r},${g},${b})`;
    }
    const f = (u - 0.65) / 0.35;
    const r = Math.round(mid[0] + (hi[0] - mid[0]) * f);
    const g = Math.round(mid[1] + (hi[1] - mid[1]) * f);
    const b = Math.round(mid[2] + (hi[2] - mid[2]) * f);
    return `rgb(${r},${g},${b})`;
  }

  function drawSurface() {
    const rectW = Math.max(260, Math.floor(surfCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 470 : 330;
    syncCanvasHeight(surfCanvas, cssH);
    const { ctx, w, h } = fitCanvas(surfCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 42;
    const padR = 16;
    const padT = 28;
    const padB = 34;

    const heatBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 170 }
      : { x: padL, y: padT, w: Math.min(278, (w - padL - padR - 40) * 0.44), h: h - padT - padB };
    lastHeatRect = heatBox;

    const rightX = stacked ? padL : heatBox.x + heatBox.w + 46;
    const rightW = stacked ? w - padL - padR : w - rightX - padR;

    // --- Heatmap of f(k, theta) ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('2D Surface f(k, θ) — drag crosshair', heatBox.x, heatBox.y - 21);

    const rows = 36;
    const cols = SURF_N + 1;
    const cw = heatBox.w / cols;
    const ch = heatBox.h / rows;
    for (let r = 0; r < rows; r++) {
      const th = 1 - (r + 0.5) / rows;
      for (let k = 0; k < cols; k++) {
        const val = binomPmf(k, SURF_N, th);
        ctx.fillStyle = heatColor(val / SURF_COLOR_MAX);
        ctx.fillRect(heatBox.x + k * cw, heatBox.y + r * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }

    // Border
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(heatBox.x, heatBox.y, heatBox.w, heatBox.h);

    // Crosshair lines (horizontal = fixed theta, vertical = fixed k)
    const cx = heatBox.x + (surfK + 0.5) * cw;
    const cy = heatBox.y + (1 - surfTh) * heatBox.h;
    const surfHlActive = activeHl !== null && SURF_HLS.has(activeHl);
    const hlProb = activeHl === 'prob-slice';
    const hlLik = activeHl === 'likelihood-slice';
    const hlCoeff = activeHl === 'stopping-coeff';
    const probAlpha = surfHlActive && !hlProb ? 0.34 : 1;
    const likAlpha = surfHlActive && !hlLik && !hlCoeff ? 0.34 : 1;
    const altAlpha = surfHlActive && !hlCoeff ? 0.36 : 1;

    if (hlProb) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.32 : 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(heatBox.x, cy);
      ctx.lineTo(heatBox.x + heatBox.w, cy);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, 0.98 * probAlpha);
    ctx.lineWidth = hlProb ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.moveTo(heatBox.x, cy);
    ctx.lineTo(heatBox.x + heatBox.w, cy);
    ctx.stroke();

    if (hlLik) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.32 : 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(cx, heatBox.y);
      ctx.lineTo(cx, heatBox.y + heatBox.h);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, 0.98 * likAlpha);
    ctx.lineWidth = hlLik ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.moveTo(cx, heatBox.y);
    ctx.lineTo(cx, heatBox.y + heatBox.h);
    ctx.stroke();

    if (hlCoeff) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.36 : 0.26);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(T.card, 1);
    ctx.strokeStyle = hlCoeff ? rgba(T.teal, 1) : rgba(T.fg, 0.95);
    ctx.lineWidth = hlCoeff ? 2.5 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, hlCoeff ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heatmap axis ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 3, 6, 9, 12].forEach((kt) => {
      ctx.fillText(String(kt), heatBox.x + (kt + 0.5) * cw, heatBox.y + heatBox.h + 6);
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.5, 1.0].forEach((tt) => {
      ctx.fillText(tt.toFixed(1), heatBox.x - 6, heatBox.y + (1 - tt) * heatBox.h);
    });

    // --- Right side: Dual Slices OR Likelihood Principle ---
    surfLegAlt.hidden = surfMode !== 'principle';

    if (surfMode === 'dual') {
      const topBox = stacked
        ? { x: rightX, y: heatBox.y + heatBox.h + 44, w: rightW, h: 90 }
        : { x: rightX, y: padT, w: rightW, h: (h - padT - padB - 46) / 2 };
      const botBox = stacked
        ? { x: rightX, y: heatBox.y + heatBox.h + 44 + 90 + 42, w: rightW, h: 90 }
        : { x: rightX, y: padT + topBox.h + 46, w: rightW, h: topBox.h };

      // Top: Probability PMF (fixed theta)
      let pMax = 0.25;
      const pmf = new Float64Array(SURF_N + 1);
      for (let k = 0; k <= SURF_N; k++) {
        pmf[k] = binomPmf(k, SURF_N, surfTh);
        if (pmf[k] * 1.16 > pMax) pMax = pmf[k] * 1.16;
      }

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Probability P(K = k | θ = ${surfTh.toFixed(2)})   Σ = 1.000`, topBox.x, topBox.y - 20);

      if (hlProb) {
        ctx.fillStyle = rgba(T.blue, T.dark ? 0.08 : 0.06);
        ctx.strokeStyle = rgba(T.blue, 0.48);
        ctx.lineWidth = 1.5;
        ctx.fillRect(topBox.x - 4, topBox.y - 3, topBox.w + 8, topBox.h + 5);
        ctx.strokeRect(topBox.x - 4, topBox.y - 3, topBox.w + 8, topBox.h + 5);
      }

      const bw = topBox.w / (SURF_N + 1);
      for (let k = 0; k <= SURF_N; k++) {
        const bh = (pmf[k] / pMax) * topBox.h;
        ctx.fillStyle =
          k === surfK
            ? rgba(T.amber, 0.9 * (hlProb ? 0.92 : likAlpha))
            : rgba(T.blue, (hlProb ? (T.dark ? 0.78 : 0.68) : T.dark ? 0.52 : 0.44) * probAlpha);
        ctx.fillRect(topBox.x + k * bw + 1.5, topBox.y + topBox.h - bh, Math.max(2, bw - 3), bh);
        if (hlProb) {
          ctx.strokeStyle = rgba(T.blue, 0.72);
          ctx.lineWidth = 1;
          ctx.strokeRect(topBox.x + k * bw + 1.5, topBox.y + topBox.h - bh, Math.max(2, bw - 3), bh);
        }
      }
      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(topBox.x, topBox.y + topBox.h);
      ctx.lineTo(topBox.x + topBox.w, topBox.y + topBox.h);
      ctx.stroke();

      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 3, 6, 9, 12].forEach((kt) => {
        ctx.fillText(String(kt), topBox.x + (kt + 0.5) * bw, topBox.y + topBox.h + 5);
      });

      // Bottom: Likelihood slice (fixed k)
      const pHat = surfK / SURF_N;
      let lPeak = binomPmf(surfK, SURF_N, pHat);
      if (lPeak < 1e-6) lPeak = 1;

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Likelihood L(θ | k = ${surfK})   ∫dθ = 1/13 ≈ 0.077`, botBox.x, botBox.y - 20);

      if (hlLik) {
        ctx.fillStyle = rgba(T.amber, T.dark ? 0.07 : 0.05);
        ctx.strokeStyle = rgba(T.amber, 0.46);
        ctx.lineWidth = 1.5;
        ctx.fillRect(botBox.x - 4, botBox.y - 3, botBox.w + 8, botBox.h + 5);
        ctx.strokeRect(botBox.x - 4, botBox.y - 3, botBox.w + 8, botBox.h + 5);
      }

      const toLX = (t: number) => botBox.x + t * botBox.w;
      const toLY = (v: number) => botBox.y + botBox.h - (v / (lPeak * 1.15)) * botBox.h;

      ctx.beginPath();
      ctx.moveTo(toLX(0), botBox.y + botBox.h);
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        ctx.lineTo(toLX(t), toLY(binomPmf(surfK, SURF_N, t)));
      }
      ctx.lineTo(toLX(1), botBox.y + botBox.h);
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, (hlLik ? (T.dark ? 0.34 : 0.26) : T.dark ? 0.22 : 0.16) * likAlpha);
      ctx.fill();

      if (hlLik || hlCoeff) {
        ctx.strokeStyle = rgba(hlCoeff ? T.teal : T.amber, T.dark ? 0.3 : 0.22);
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const t = i / 120;
          const px = toLX(t);
          const py = toLY(binomPmf(surfK, SURF_N, t));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      ctx.strokeStyle = rgba(T.amber, 0.98 * likAlpha);
      ctx.lineWidth = hlLik ? 3.2 : 2.3;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        const px = toLX(t);
        const py = toLY(binomPmf(surfK, SURF_N, t));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (hlCoeff) {
        const cVal = binomCoeff(SURF_N, surfK);
        const badge = `C(12,${surfK}) = ${cVal}`;
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        const bwBadge = ctx.measureText(badge).width + 14;
        const bx = botBox.x + 6;
        const by = botBox.y + 6;
        ctx.fillStyle = rgba(T.card, 0.92);
        ctx.strokeStyle = rgba(T.teal, 0.9);
        ctx.lineWidth = 1.4;
        ctx.fillRect(bx, by, bwBadge, 21);
        ctx.strokeRect(bx, by, bwBadge, 21);
        ctx.fillStyle = rgba(T.teal, 0.98);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, bx + 7, by + 11);
      }

      // Current theta dot on likelihood curve
      const curVal = binomPmf(surfK, SURF_N, surfTh);
      ctx.fillStyle = rgba(T.blue, probAlpha);
      ctx.beginPath();
      ctx.arc(toLX(surfTh), toLY(curVal), hlProb ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Peak marker
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.amber, (hlLik ? 1 : 0.85) * likAlpha);
      ctx.lineWidth = hlLik ? 2.0 : 1.3;
      ctx.beginPath();
      ctx.moveTo(toLX(pHat), botBox.y);
      ctx.lineTo(toLX(pHat), botBox.y + botBox.h);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(botBox.x, botBox.y + botBox.h);
      ctx.lineTo(botBox.x + botBox.w, botBox.y + botBox.h);
      ctx.stroke();

      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 0.25, 0.5, 0.75, 1].forEach((tt) => {
        ctx.fillText(tt.toFixed(2), toLX(tt), botBox.y + botBox.h + 5);
      });
    } else {
      // Likelihood Principle mode: Binomial vs Negative Binomial (exact constant ratio!)
      const box = stacked
        ? { x: rightX, y: heatBox.y + heatBox.h + 44, w: rightW, h: 205 }
        : { x: rightX, y: padT, w: rightW, h: h - padT - padB };

      const pHat = surfK / SURF_N;
      const ratio = surfK < SURF_N ? SURF_N / (SURF_N - surfK) : 1;
      const labelAlt =
        surfK < SURF_N
          ? `NegBin (stop at ${SURF_N - surfK} Tails) × ${ratio.toFixed(2)}`
          : `NegBin (stop at 12th Head) × 1.00`;

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Same data (${surfK} H, ${SURF_N - surfK} T) — identical relative curve!`, box.x, box.y - 21);

      const toLX = (t: number) => box.x + t * box.w;
      const toLY = (v: number) => box.y + box.h - (v / 1.15) * box.h;

      const lMaxRaw = logBinomLikRaw(surfK, SURF_N, pHat);
      const relCurve = (t: number) => {
        const raw = logBinomLikRaw(surfK, SURF_N, t);
        if (!Number.isFinite(raw)) return 0;
        return Math.exp(raw - lMaxRaw);
      };

      // Shaded relative likelihood
      ctx.beginPath();
      ctx.moveTo(toLX(0), box.y + box.h);
      for (let i = 0; i <= 140; i++) {
        const t = i / 140;
        ctx.lineTo(toLX(t), toLY(relCurve(t)));
      }
      ctx.lineTo(toLX(1), box.y + box.h);
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, (hlLik ? (T.dark ? 0.28 : 0.22) : T.dark ? 0.18 : 0.12) * likAlpha);
      ctx.fill();

      // Binomial curve (solid amber)
      if (hlLik) {
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.3 : 0.22);
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const t = i / 140;
          const px = toLX(t);
          const py = toLY(relCurve(t));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.amber, 0.98 * likAlpha);
      ctx.lineWidth = hlLik ? 3.8 : 3.0;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const t = i / 140;
        const px = toLX(t);
        const py = toLY(relCurve(t));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Rescaled NegBin curve (dashed teal — lies directly on top!)
      if (hlCoeff) {
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const t = i / 140;
          const px = toLX(t);
          const py = toLY(relCurve(t));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = rgba(T.teal, 0.98 * altAlpha);
      ctx.lineWidth = hlCoeff ? 3.2 : 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const t = i / 140;
        const px = toLX(t);
        const py = toLY(relCurve(t));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      // Annotation pill text
      const altText = `Binomial(n=12) ≡ ${labelAlt}`;
      ctx.font = '600 11.5px system-ui, -apple-system, sans-serif';
      if (hlCoeff) {
        const tw = ctx.measureText(altText).width + 12;
        ctx.fillStyle = rgba(T.teal, T.dark ? 0.16 : 0.12);
        ctx.strokeStyle = rgba(T.teal, 0.65);
        ctx.lineWidth = 1.2;
        ctx.fillRect(box.x + 1, box.y + 3, tw, 21);
        ctx.strokeRect(box.x + 1, box.y + 3, tw, 21);
      }
      ctx.fillStyle = rgba(T.teal, 0.98 * altAlpha);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(altText, box.x + 6, box.y + 8);
      ctx.fillStyle = rgba(T.muted, 0.92);
      ctx.fillText(`Normalized peak at θ̂ = ${pHat.toFixed(2)}`, box.x + 6, box.y + 26);

      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + box.h);
      ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.stroke();

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      [0, 0.25, 0.5, 0.75, 1].forEach((tt) => {
        ctx.fillText(tt.toFixed(2), toLX(tt), box.y + box.h + 6);
      });
    }

    const pAtCross = binomPmf(surfK, SURF_N, surfTh);
    const pHat = surfK / SURF_N;
    valSurfTh.textContent = `θ = ${surfTh.toFixed(2)}`;
    valSurfK.textContent = `k = ${surfK}`;
    surfReadout.textContent = `f(${surfK}, ${surfTh.toFixed(2)}) = ${pAtCross.toFixed(4)} | MLE θ̂ = ${pHat.toFixed(2)}`;

    const eqKey = `${surfMode}|${surfK}|${surfTh.toFixed(2)}`;
    if (eqKey !== surfEqKey) {
      surfEqKey = eqKey;
      if (surfMode === 'dual') {
        surfEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Probability</span>${renderInlineMath(`\\sum_{k=0}^{12} \\hl{prob-slice}{blue}{\\mathbb{P}(K = k \\mid \\theta = ${surfTh.toFixed(2)})} = \\mathbf{1.000}`, false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Likelihood</span>${renderInlineMath(`\\int_0^1 \\hl{likelihood-slice}{amber}{L(\\theta \\mid k = ${surfK})}\\,d\\theta = \\frac{1}{13} \\approx \\mathbf{0.077} \\neq 1`, false)} &nbsp;(peak at ${renderInlineMath(`\\hat{\\theta} = ${pHat.toFixed(2)}`, false)})</div>`;
      } else {
        const tails = SURF_N - surfK;
        const ratioStr = surfK < SURF_N ? `\\frac{12}{${tails}} = ${(12 / tails).toFixed(2)}` : '1';
        surfEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Ratio</span>${renderInlineMath(`\\hl{stopping-coeff}{teal}{\\frac{L_{\\mathrm{Bin}}(\\theta)}{L_{\\mathrm{NegBin}}(\\theta)}} = ${ratioStr}`, false)} &nbsp;(constant independent of ${renderInlineMath('\\theta', false)}!)</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Principle</span>Same data (${renderInlineMath(`${surfK}\\text{H}, ${tails}\\text{T}`, false)}) &rarr; identical likelihood ratios &amp; Bayes posteriors.</div>`;
      }
    }
  }

  function updateFromPointer(ev: PointerEvent) {
    const rect = surfCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hb = lastHeatRect;
    if (!isDraggingHeat && (x < hb.x || x > hb.x + hb.w || y < hb.y || y > hb.y + hb.h)) return;
    const nextK = clamp(Math.floor(((x - hb.x) / hb.w) * (SURF_N + 1)), 0, SURF_N);
    const rawTh = 1 - (y - hb.y) / hb.h;
    const nextTh = clamp(Math.round(rawTh * 20) / 20, 0.05, 0.95);
    surfK = nextK;
    surfTh = nextTh;
    slSurfK.value = String(surfK);
    slSurfTh.value = surfTh.toFixed(2);
    drawSurface();
  }

  const onSurfDown = (ev: PointerEvent) => {
    const rect = surfCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hb = lastHeatRect;
    if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) {
      isDraggingHeat = true;
      surfCanvas.setPointerCapture?.(ev.pointerId);
      updateFromPointer(ev);
    }
  };
  const onSurfMove = (ev: PointerEvent) => {
    if (isDraggingHeat) updateFromPointer(ev);
  };
  const onSurfUp = () => {
    isDraggingHeat = false;
  };
  surfCanvas.addEventListener('pointerdown', onSurfDown);
  surfCanvas.addEventListener('pointermove', onSurfMove);
  surfCanvas.addEventListener('pointerup', onSurfUp);
  surfCanvas.addEventListener('pointercancel', onSurfUp);

  surfModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      surfMode = btn.dataset.mode === 'principle' ? 'principle' : 'dual';
      surfModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawSurface();
    });
  });
  surfPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      surfK = Number(btn.dataset.k ?? 9);
      surfTh = Number(btn.dataset.th ?? 0.5);
      slSurfK.value = String(surfK);
      slSurfTh.value = surfTh.toFixed(2);
      drawSurface();
    });
  });
  slSurfTh.addEventListener('input', () => {
    surfTh = Number(slSurfTh.value);
    drawSurface();
  });
  slSurfK.addEventListener('input', () => {
    surfK = Number(slSurfK.value);
    drawSurface();
  });

  // =========================================================================
  // Stage 7.2 — Surprise / Bankruptcy Penalty (-log p vs. (1-p)^2)
  // =========================================================================
  const surpCanvas = q<HTMLCanvasElement>('#canvas-surprise');
  const surpUnitBtns = qa<HTMLButtonElement>('.surp-unit');
  const surpPresetBtns = qa<HTMLButtonElement>('.surp-preset');
  const slSurpP = q<HTMLInputElement>('#sl-surp-p');
  const valSurpP = q<HTMLElement>('#val-surp-p');
  const surpReadout = q<HTMLElement>('#surp-readout');
  const surpEq = q<HTMLElement>('#surp-eq');

  let surpUnit: 'nats' | 'bits' = 'nats';
  let surpP = 0.1;
  let surpEqKey = '';

  function logLoss(p: number): number {
    return surpUnit === 'bits' ? -Math.log2(p) : -Math.log(p);
  }

  function drawSurprise() {
    const cssH = 295;
    const { ctx, w, h } = fitCanvas(surpCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const compact = w < 520;
    const padL = 46;
    const padR = compact ? 16 : 196;
    const padT = 28;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const yMax = surpUnit === 'bits' ? 8.0 : 5.6;

    const toX = (p: number) => padL + p * pw;
    const toY = (v: number) => padT + ph - Math.min(ph, (v / yMax) * ph);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      surpUnit === 'bits'
        ? 'Penalty curve: −log₂(p) bits vs. squared error (1−p)²'
        : 'Penalty curve: −log(p) nats vs. squared error (1−p)²',
      padL,
      6,
    );

    // Grid
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    const stepY = surpUnit === 'bits' ? 2 : 1;
    for (let yv = 0; yv <= yMax; yv += stepY) {
      const py = toY(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + pw, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(String(yv), padL - 7, py);
    }

    const surpHlActive = activeHl !== null && SURP_HLS.has(activeHl);
    const hlSurp = activeHl === 'surprise-penalty';
    const hlSum = activeHl === 'log-likelihood-sum';
    const sqAlpha = surpHlActive ? 0.32 : 1;
    const logCurveAlpha = hlSum ? 0.45 : 1;

    // Brier squared error curve
    ctx.strokeStyle = rgba(T.teal, 0.95 * sqAlpha);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const p = i / 140;
      const px = toX(p);
      const py = toY((1 - p) * (1 - p));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Log-loss curve
    if (hlSurp) {
      ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.3 : 0.22);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const p = 0.004 + (i / 200) * 0.996;
        const px = toX(p);
        const py = toY(logLoss(p));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, 0.98 * logCurveAlpha);
    ctx.lineWidth = hlSurp ? 3.5 : 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const p = 0.004 + (i / 200) * 0.996;
      const px = toX(p);
      const py = toY(logLoss(p));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Probe line & markers
    const curLog = logLoss(surpP);
    const curSq = (1 - surpP) * (1 - surpP);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.95 * (hlSum ? 0.5 : 1));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toX(surpP), padT);
    ctx.lineTo(toX(surpP), padT + ph);
    ctx.stroke();
    ctx.restore();

    if (hlSurp) {
      ctx.fillStyle = rgba(T.crimson, T.dark ? 0.32 : 0.24);
      ctx.beginPath();
      ctx.arc(toX(surpP), toY(curLog), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, logCurveAlpha);
    ctx.beginPath();
    ctx.arc(toX(surpP), toY(curLog), hlSurp ? 6.2 : 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(T.teal, sqAlpha);
    ctx.beginPath();
    ctx.arc(toX(surpP), toY(curSq), 5, 0, Math.PI * 2);
    ctx.fill();

    // X ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 0.25, 0.5, 0.75, 1].forEach((xt) => {
      ctx.fillText(xt.toFixed(2), toX(xt), padT + ph + 7);
    });

    // Side bankruptcy meter bars on desktop
    if (!compact) {
      const mx = padL + pw + 26;
      const mw = padR - 42;
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Single-Event Penalty', mx, padT + 2);

      const barY1 = padT + 28;
      const barY2 = padT + 74;
      const barH = 18;
      const fracLog = Math.min(1, curLog / yMax);
      const fracSq = Math.min(1, curSq / yMax);

      ctx.fillStyle = rgba(T.border, 0.45 * logCurveAlpha);
      ctx.fillRect(mx, barY1, mw, barH);
      if (hlSurp) {
        ctx.strokeStyle = rgba(T.crimson, 0.88);
        ctx.lineWidth = 2;
        ctx.strokeRect(mx - 2, barY1 - 2, mw + 4, barH + 4);
      }
      ctx.fillStyle = rgba(T.crimson, 0.9 * logCurveAlpha);
      ctx.fillRect(mx, barY1, mw * fracLog, barH);
      ctx.font = hlSurp
        ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
        : '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.92 * logCurveAlpha);
      ctx.fillText(`log-loss: ${curLog.toFixed(2)} ${surpUnit}`, mx, barY1 + barH + 5);

      ctx.fillStyle = rgba(T.border, 0.45 * sqAlpha);
      ctx.fillRect(mx, barY2, mw, barH);
      ctx.fillStyle = rgba(T.teal, 0.9 * sqAlpha);
      ctx.fillRect(mx, barY2, mw * fracSq, barH);
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.92 * sqAlpha);
      ctx.fillText(`squared:  ${curSq.toFixed(3)}`, mx, barY2 + barH + 5);

      // 50-draw underflow summary box
      const uy = padT + 132;
      if (hlSum) {
        ctx.strokeStyle = rgba(T.blue, T.dark ? 0.3 : 0.22);
        ctx.lineWidth = 7;
        ctx.strokeRect(mx - 1, uy - 1, mw + 2, 78);
      }
      ctx.fillStyle = hlSum ? rgba(T.blue, T.dark ? 0.14 : 0.1) : rgba(T.surface, 0.85);
      ctx.strokeStyle = hlSum ? rgba(T.blue, 0.96) : rgba(T.border, 0.9);
      ctx.lineWidth = hlSum ? 2.2 : 1;
      ctx.fillRect(mx, uy, mw, 76);
      ctx.strokeRect(mx, uy, mw, 76);
      const p50 = Math.pow(surpP, 50);
      const p50Str = p50 < 1e-300 ? '0 (underflow!)' : p50.toExponential(1);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.muted, 0.95);
      ctx.fillText('50 identical draws:', mx + 8, uy + 10);
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.crimson, 0.96 * (hlSum ? 0.6 : 1));
      ctx.fillText(`p⁵⁰ = ${p50Str}`, mx + 8, uy + 31);
      ctx.font = hlSum
        ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
        : '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.blue, 0.98);
      ctx.fillText(`50×loss = ${(50 * curLog).toFixed(1)}`, mx + 8, uy + 52);
    } else if (hlSum) {
      const badge = `50×loss = ${(50 * curLog).toFixed(1)} ${surpUnit}`;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const bwBadge = ctx.measureText(badge).width + 14;
      const bx = padL + pw - bwBadge - 4;
      const by = padT + 6;
      ctx.fillStyle = rgba(T.card, 0.94);
      ctx.strokeStyle = rgba(T.blue, 0.95);
      ctx.lineWidth = 1.6;
      ctx.fillRect(bx, by, bwBadge, 22);
      ctx.strokeRect(bx, by, bwBadge, 22);
      ctx.fillStyle = rgba(T.blue, 0.98);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge, bx + 7, by + 11);
    }

    valSurpP.textContent = `p = ${surpP.toFixed(3)}`;
    const ratio = curSq > 1e-6 ? curLog / curSq : Infinity;
    surpReadout.textContent = `log-loss = ${curLog.toFixed(2)} ${surpUnit} | squared = ${curSq.toFixed(3)} (${ratio.toFixed(1)}× harsher)`;

    const eqKey = `${surpUnit}|${surpP.toFixed(3)}`;
    if (eqKey !== surpEqKey) {
      surpEqKey = eqKey;
      const fn = surpUnit === 'bits' ? '-\\log_2' : '-\\log';
      surpEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Surprise</span>${renderInlineMath(`\\hl{surprise-penalty}{crimson}{${fn}(${surpP.toFixed(3)})} = \\mathbf{${curLog.toFixed(2)}\\text{ ${surpUnit}}}`, false)} &nbsp;vs.&nbsp; ${renderInlineMath(`(1 - ${surpP.toFixed(3)})^2 = ${curSq.toFixed(3)}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">50 draws</span>${renderInlineMath(`\\hl{log-likelihood-sum}{blue}{\\sum_{i=1}^{50} ${fn}(p)} = \\mathbf{${(50 * curLog).toFixed(1)}\\text{ ${surpUnit}}}`, false)} &nbsp;(additive &amp; immune to underflow!)</div>`;
    }
  }

  surpUnitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      surpUnit = btn.dataset.unit === 'bits' ? 'bits' : 'nats';
      surpUnitBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawSurprise();
    });
  });
  surpPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      surpP = Number(btn.dataset.p ?? 0.1);
      slSurpP.value = surpP.toFixed(3);
      drawSurprise();
    });
  });
  slSurpP.addEventListener('input', () => {
    surpP = Number(slSurpP.value);
    drawSurprise();
  });

  // =========================================================================
  // Stage 7.3 — Log-Likelihood Hilltop & Emergent Normal Bell
  // =========================================================================
  const hillCanvas = q<HTMLCanvasElement>('#canvas-hilltop');
  const hillPresetBtns = qa<HTMLButtonElement>('.hill-preset');
  const hillZoomBtns = qa<HTMLButtonElement>('.hill-zoom');
  const slHillN = q<HTMLInputElement>('#sl-hill-n');
  const slHillP = q<HTMLInputElement>('#sl-hill-p');
  const valHillN = q<HTMLElement>('#val-hill-n');
  const valHillP = q<HTMLElement>('#val-hill-p');
  const hillReadout = q<HTMLElement>('#hill-readout');
  const hillEq = q<HTMLElement>('#hill-eq');

  let hillN = 16;
  let hillP = 0.75;
  let hillZoom: 'full' | 'peak' = 'full';
  let hillEqKey = '';

  function drawHilltop() {
    const rectW = Math.max(260, Math.floor(hillCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 420 : 315;
    syncCanvasHeight(hillCanvas, cssH);
    const { ctx, w, h } = fitCanvas(hillCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const k = Math.round(hillN * hillP);
    const pHat = k / hillN;
    const isBoundary = k === 0 || k === hillN;
    const iObs = isBoundary ? Infinity : hillN / (pHat * (1 - pHat));
    const se = isBoundary ? 0 : 1 / Math.sqrt(iObs);

    const xLo = !isBoundary && hillZoom === 'peak' ? clamp(pHat - 3.6 * se, 0.001, 0.999) : 0.001;
    const xHi = !isBoundary && hillZoom === 'peak' ? clamp(pHat + 3.6 * se, 0.002, 0.999) : 0.999;

    const padL = 44;
    const padR = 16;
    const padT = 28;
    const padB = 32;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 158 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) / 2, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 158 + 46, w: w - padL - padR, h: h - (padT + 158 + 46) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: (w - padL - padR - 42) / 2, h: h - padT - padB };

    const llMax = logBinomLikRaw(k, hillN, pHat);
    const llShift = (t: number) => logBinomLikRaw(k, hillN, t) - llMax;
    const llMinPlot = -8.0;

    // --- Left/Top: Shifted log-likelihood vs. quadratic Taylor parabola ---
    const toLX = (t: number) => lBox.x + ((t - xLo) / (xHi - xLo)) * lBox.w;
    const toLY = (v: number) => lBox.y + ((0 - Math.max(llMinPlot, Math.min(0, v))) / (0 - llMinPlot)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Log-Likelihood ℓ(θ) − ℓ(θ̂) vs. Parabola', lBox.x, lBox.y - 21);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    [0, -2, -4, -6, -8].forEach((yv) => {
      const py = toLY(yv);
      ctx.beginPath();
      ctx.moveTo(lBox.x, py);
      ctx.lineTo(lBox.x + lBox.w, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(String(yv), lBox.x - 6, py);
    });

    // Wilks 95% cutoff (-1.92)
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.92);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(-1.92));
    ctx.lineTo(lBox.x + lBox.w, toLY(-1.92));
    ctx.stroke();
    ctx.restore();
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.teal, 0.95);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('−1.92 (95% Wilks)', lBox.x + 4, toLY(-1.92) - 3);

    // Clip curves
    const hillHlActive = activeHl !== null && HILL_HLS.has(activeHl);
    const hlExact = activeHl === 'relative-likelihood';
    const hlFisher = activeHl === 'observed-fisher';
    const exactAlpha = hillHlActive && !hlExact ? 0.28 : 1;
    const fisherAlpha = hillHlActive && !hlFisher ? 0.28 : 1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // Exact shifted log-likelihood
    if (hlExact) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.3 : 0.22);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      let startedHalo = false;
      for (let i = 0; i <= 180; i++) {
        const t = xLo + (i / 180) * (xHi - xLo);
        const v = llShift(t);
        if (!Number.isFinite(v) || v < llMinPlot - 0.5) continue;
        const px = toLX(t);
        const py = toLY(v);
        if (!startedHalo) {
          ctx.moveTo(px, py);
          startedHalo = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, 0.98 * exactAlpha);
    ctx.lineWidth = hlExact ? 3.3 : 2.4;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 180; i++) {
      const t = xLo + (i / 180) * (xHi - xLo);
      const v = llShift(t);
      if (!Number.isFinite(v) || v < llMinPlot - 0.5) continue;
      const px = toLX(t);
      const py = toLY(v);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();

    // Quadratic parabola
    if (!isBoundary) {
      if (hlFisher) {
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.3 : 0.22);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const t = xLo + (i / 180) * (xHi - xLo);
          const qv = -0.5 * iObs * (t - pHat) * (t - pHat);
          const px = toLX(t);
          const py = toLY(qv);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, 0.96 * fisherAlpha);
      ctx.lineWidth = hlFisher ? 3.1 : 2.1;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = xLo + (i / 180) * (xHi - xLo);
        const qv = -0.5 * iObs * (t - pHat) * (t - pHat);
        const px = toLX(t);
        const py = toLY(qv);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      if (hlFisher) {
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.beginPath();
        ctx.arc(toLX(pHat), toLY(0), 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if (isBoundary) {
      const msg = 'Boundary k = n: no flat peak!';
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      if (hlFisher) {
        const tw = ctx.measureText(msg).width + 14;
        const bx = lBox.x + lBox.w / 2 - tw / 2;
        const by = lBox.y + lBox.h * 0.62 - 12;
        ctx.fillStyle = rgba(T.crimson, T.dark ? 0.16 : 0.12);
        ctx.strokeStyle = rgba(T.crimson, 0.78);
        ctx.lineWidth = 1.4;
        ctx.fillRect(bx, by, tw, 24);
        ctx.strokeRect(bx, by, tw, 24);
      }
      ctx.fillStyle = rgba(T.crimson, 0.96);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, lBox.x + lBox.w / 2, lBox.y + lBox.h * 0.62);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [xLo, (xLo + xHi) / 2, xHi].forEach((xt, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(xt.toFixed(2), toLX(xt), lBox.y + lBox.h + 6);
    });

    // --- Right/Bottom: Relative likelihood L/L_max vs. Laplace Normal bell ---
    const toRX = (t: number) => rBox.x + ((t - xLo) / (xHi - xLo)) * rBox.w;
    const toRY = (v: number) => rBox.y + rBox.h - (v / 1.12) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Relative Likelihood L(θ)/L(θ̂) vs. Normal', rBox.x, rBox.y - 21);

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Wilks horizontal line exp(-1.92) ≈ 0.1465
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.92);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rBox.x, toRY(Math.exp(-1.92)));
    ctx.lineTo(rBox.x + rBox.w, toRY(Math.exp(-1.92)));
    ctx.stroke();
    ctx.restore();

    // Exact relative likelihood fill + stroke
    ctx.beginPath();
    ctx.moveTo(toRX(xLo), rBox.y + rBox.h);
    for (let i = 0; i <= 180; i++) {
      const t = xLo + (i / 180) * (xHi - xLo);
      const v = llShift(t);
      const rel = Number.isFinite(v) ? Math.exp(v) : 0;
      ctx.lineTo(toRX(t), toRY(rel));
    }
    ctx.lineTo(toRX(xHi), rBox.y + rBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, (hlExact ? (T.dark ? 0.36 : 0.28) : T.dark ? 0.24 : 0.18) * exactAlpha);
    ctx.fill();

    if (hlExact) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.3 : 0.22);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = xLo + (i / 180) * (xHi - xLo);
        const v = llShift(t);
        const rel = Number.isFinite(v) ? Math.exp(v) : 0;
        const px = toRX(t);
        const py = toRY(rel);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.strokeStyle = rgba(T.blue, 0.98 * exactAlpha);
    ctx.lineWidth = hlExact ? 3.3 : 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const t = xLo + (i / 180) * (xHi - xLo);
      const v = llShift(t);
      const rel = Number.isFinite(v) ? Math.exp(v) : 0;
      const px = toRX(t);
      const py = toRY(rel);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Laplace Normal bell
    if (!isBoundary) {
      if (hlFisher) {
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.3 : 0.22);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const t = xLo + (i / 180) * (xHi - xLo);
          const rel = Math.exp(-0.5 * ((t - pHat) / se) * ((t - pHat) / se));
          const px = toRX(t);
          const py = toRY(rel);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, 0.96 * fisherAlpha);
      ctx.lineWidth = hlFisher ? 3.1 : 2.1;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = xLo + (i / 180) * (xHi - xLo);
        const rel = Math.exp(-0.5 * ((t - pHat) / se) * ((t - pHat) / se));
        const px = toRX(t);
        const py = toRY(rel);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      if (hlFisher) {
        const ySe = toRY(Math.exp(-0.5));
        const x1 = Math.max(rBox.x, toRX(pHat - se));
        const x2 = Math.min(rBox.x + rBox.w, toRX(pHat + se));
        ctx.strokeStyle = rgba(T.amber, 0.98);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x1, ySe);
        ctx.lineTo(x2, ySe);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x1, ySe, 3, 0, Math.PI * 2);
        ctx.arc(x2, ySe, 3, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.fill();
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const seLabelX = clamp((x1 + x2) / 2, rBox.x + 40, rBox.x + rBox.w - 40);
        ctx.fillText(`±SE (${se.toFixed(3)})`, seLabelX, ySe - 4);
      }
    } else {
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.crimson, 0.96);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SE = 0 collapses Laplace bell!', rBox.x + rBox.w / 2, rBox.y + rBox.h * 0.56);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [xLo, (xLo + xHi) / 2, xHi].forEach((xt, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(xt.toFixed(2), toRX(xt), rBox.y + rBox.h + 6);
    });

    // Compute max discrepancy inside [pHat - 2*SE, pHat + 2*SE]
    let maxGap = 0;
    if (!isBoundary) {
      for (let i = 0; i <= 80; i++) {
        const t = clamp(pHat - 2 * se + (i / 80) * (4 * se), 0.001, 0.999);
        const eVal = Math.exp(llShift(t));
        const lVal = Math.exp(-0.5 * ((t - pHat) / se) * ((t - pHat) / se));
        const gap = Math.abs(eVal - lVal);
        if (gap > maxGap) maxGap = gap;
      }
    }

    valHillN.textContent = `n = ${hillN}`;
    valHillP.textContent = `${pHat.toFixed(2)} (k=${k})`;
    hillReadout.textContent = isBoundary
      ? `k = ${k}/${hillN} | quadratic breaks at edge!`
      : `SE = ${se.toFixed(3)} | max gap = ${maxGap.toFixed(3)}`;

    const eqKey = `${hillN}|${k}|${hillZoom}`;
    if (eqKey !== hillEqKey) {
      hillEqKey = eqKey;
      if (isBoundary) {
        hillEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Edge Caveat</span>${renderInlineMath(`k = ${k} = n \\implies \\hat{\\theta} = 1,\\; \\ell'(1) > 0`, false)} &nbsp;(no interior flat peak!)</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Fix</span>Use the exact likelihood / Wilks cut (${renderInlineMath('\\ell(\\theta) \\ge -1.92', false)}) instead of ${renderInlineMath('\\hat{\\theta} \\pm 1.96\\,\\mathrm{SE}', false)}.</div>`;
      } else {
        hillEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Curvature</span>${renderInlineMath(`\\hl{observed-fisher}{amber}{\\mathcal{I}_{\\mathrm{obs}}} = \\frac{${hillN}}{${pHat.toFixed(2)}(${(1 - pHat).toFixed(2)})} = \\mathbf{${iObs.toFixed(1)}}`, false)}, &nbsp;${renderInlineMath(`\\mathrm{SE} = 1/\\sqrt{\\hl{observed-fisher}{amber}{\\mathcal{I}_{\\mathrm{obs}}}} = \\mathbf{${se.toFixed(3)}}`, false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Laplace</span>${renderInlineMath(`\\hl{relative-likelihood}{blue}{L(\\theta)/L(\\hat{\\theta})} \\approx \\exp\\!\\left(-\\tfrac{1}{2}\\left(\\frac{\\theta - ${pHat.toFixed(2)}}{${se.toFixed(3)}}\\right)^2\\right)`, false)} &nbsp;(max gap ${renderInlineMath(maxGap.toFixed(3), false)})</div>`;
      }
    }
  }

  hillPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hillN = Number(btn.dataset.n ?? 16);
      hillP = Number(btn.dataset.p ?? 0.75);
      slHillN.value = String(hillN);
      slHillP.value = hillP.toFixed(2);
      drawHilltop();
    });
  });
  hillZoomBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hillZoom = btn.dataset.zoom === 'peak' ? 'peak' : 'full';
      hillZoomBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawHilltop();
    });
  });
  slHillN.addEventListener('input', () => {
    hillN = Number(slHillN.value);
    drawHilltop();
  });
  slHillP.addEventListener('input', () => {
    hillP = Number(slHillP.value);
    drawHilltop();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-surf-prob').style.background = rgba(T.blue, 0.65);
    q('#sw-surf-lik').style.background = rgba(T.amber, 0.92);
    q('#sw-surf-alt').style.borderColor = rgba(T.teal, 0.95);
    q('#sw-surp-log').style.background = rgba(T.crimson, 0.95);
    q('#sw-surp-sq').style.background = rgba(T.teal, 0.92);
    q('#sw-surp-probe').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-hill-exact').style.background = rgba(T.blue, 0.95);
    q('#sw-hill-quad').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-hill-wilks').style.borderColor = rgba(T.teal, 0.95);
  }

  function redrawAll() {
    syncSwatches();
    drawSurface();
    drawSurprise();
    drawHilltop();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawSurface();
    drawSurprise();
    drawHilltop();
  });
  let lastW = Math.max(260, Math.floor(surfCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });

  const offResize = observeResize([surfCanvas, surpCanvas, hillCanvas], () => {
    const nextW = Math.max(260, Math.floor(surfCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    surfCanvas.removeEventListener('pointerdown', onSurfDown);
    surfCanvas.removeEventListener('pointermove', onSurfMove);
    surfCanvas.removeEventListener('pointerup', onSurfUp);
    surfCanvas.removeEventListener('pointercancel', onSurfUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
