import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalCdf, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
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

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Inverse standard normal CDF (Acklam's rational approximation, max error < 1.2e-9). */
function normInv(p: number): number {
  const q = clamp(p, 1e-12, 1 - 1e-12);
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
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (q < pLow) {
    const r = Math.sqrt(-2 * Math.log(q));
    return (
      (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) /
      ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1)
    );
  }
  if (q <= pHigh) {
    const u = q - 0.5;
    const r = u * u;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * u) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const r = Math.sqrt(-2 * Math.log(1 - q));
  return -(
    (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) /
    ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1)
  );
}

function powerTwoSided(delta: number, n: number, alpha: number): {
  se: number;
  zc: number;
  c: number;
  power: number;
  beta: number;
  posTail: number;
  negTail: number;
} {
  const se = Math.sqrt(2 / Math.max(2, n));
  const zc = normInv(1 - alpha / 2);
  const c = zc * se;
  const mu = delta / se;
  const posTail = 1 - normalCdf(zc - mu);
  const negTail = normalCdf(-zc - mu);
  const power = clamp(posTail + negTail, 0, 1);
  return { se, zc, c, power, beta: clamp(1 - power, 0, 1), posTail, negTail };
}

function nRequired(delta: number, alpha: number, targetPower = 0.8): number {
  const zc = normInv(1 - alpha / 2);
  const zb = normInv(targetPower);
  return Math.ceil((2 * (zc + zb) ** 2) / Math.max(1e-6, delta * delta));
}

/** Exact Gelman–Carlin (2014) Type-M exaggeration ratio and Type-S sign error for two-sided z-test. */
function gelmanCarlinExact(delta: number, n: number, alpha: number): {
  power: number;
  typeM: number;
  typeS: number;
  eAbsSig: number;
} {
  const { se, zc, power, posTail, negTail } = powerTwoSided(delta, n, alpha);
  const mu = Math.abs(delta) / se;
  if (mu < 1e-6 || power < 1e-12) {
    return { power, typeM: Infinity, typeS: 0.5, eAbsSig: zc * se };
  }
  const typeS = negTail / power;
  const pPos = Math.max(1e-15, posTail);
  const pNeg = Math.max(1e-15, negTail);
  const ePos = mu + normalPdf(zc - mu) / pPos;
  const eNeg = -mu + normalPdf(-zc - mu) / pNeg;
  const eAbsZ = (posTail * ePos + negTail * eNeg) / power;
  return { power, typeM: eAbsZ / mu, typeS, eAbsSig: eAbsZ * se };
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

function formatBf(bf: number): string {
  if (bf >= 1000) return bf.toExponential(1);
  if (bf >= 10) return bf.toFixed(1);
  if (bf >= 0.1) return bf.toFixed(2);
  return bf.toFixed(3);
}

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'decision-gate': {
    label: 'Two-Sided Decision Gate',
    color: 'crimson',
    tip: 'Sets the significance threshold $\\pm c = \\pm z_{1-\\alpha/2}\\,\\mathrm{SE}$; shrinking $\\alpha$ pushes both crimson gates outward, cutting false alarms while inflating $\\beta$.',
  },
  'stat-power': {
    label: 'Statistical Power',
    color: 'teal',
    tip: 'Total probability that the alternative bell $H_1$ clears either gate $\\pm c$; low power leaves most genuine lifts trapped inside the unflagged $\\beta$ corridor.',
  },
  'mde-tax': {
    label: 'Inverse-Square MDE Tax',
    color: 'blue',
    tip: 'Because standard error shrinks only as $1/\\sqrt{n}$, halving the target lift $\\delta$ forces sample size $n$ to quadruple to preserve 80% power.',
  },
  'type-m-ratio': {
    label: 'Type-M Exaggeration Ratio',
    color: 'amber',
    tip: 'Average reported win magnitude conditioned on clearing $\\pm c$, divided by true lift $|\\delta|$; low power forces winners to ride extreme noise, inflating estimates several-fold.',
  },
  'type-s-error': {
    label: 'Type-S Sign-Flip Error',
    color: 'crimson',
    tip: 'Conditional probability that a statistically significant win points opposite to the true lift $\\delta > 0$; rare in well-powered tests, severe near pure noise.',
  },
  'occam-penalty': {
    label: 'Bayesian Occam Penalty',
    color: 'purple',
    tip: 'Shrinks $\\mathrm{BF}_{10}$ whenever prior width $\\tau$ vastly exceeds sampling noise $s_n$; an overly diffuse prior spreads belief thinly and penalizes $H_1$ (Jeffreys–Lindley paradox).',
  },
  'ville-bound': {
    label: 'Ville’s Anytime-Valid Bound',
    color: 'teal',
    tip: 'Bounds the chance that the running Bayes factor ever crosses threshold $K$ under $H_0$ to at most $1/K$ (10% at $+10\\,\\mathrm{dB}$), regardless of peeking.',
  },
};

const S1_HL_KEYS = new Set(['decision-gate', 'stat-power', 'mde-tax']);
const S2_HL_KEYS = new Set(['type-m-ratio', 'type-s-error']);
const S3_HL_KEYS = new Set(['occam-penalty', 'ville-bound']);

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'ab-q1':
    'Sample size scales as $n \\approx 2\\sigma^2(z_{1-\\alpha/2} + z_{1-\\beta})^2 / \\delta^2$. Halving $\\delta$ from $0.20\\sigma$ to $0.10\\sigma$ multiplies required $n$ by $2^2 = 4$ (from 393 to 1,570 users per arm).',
  'ab-q2':
    'With only 6.5% power, the decision gate sits far beyond the true lift ($c = 0.438$ vs. $\\delta = 0.08$). Conditioning on clearing $p < 0.05$ selects extreme noise, inflating the average winning estimate to 0.530 (6.63$\\times$ exaggeration) with a 15.8% chance of flipping sign (Type-S error).',
  'ab-q3':
    'Because the Bayes factor is a likelihood ratio over the realized data $D_{1:n}$, the stopping rule cancels out under the Likelihood Principle (and $\\mathbb{P}_{H_0}(\\sup_n \\mathrm{BF}_{10}(n) \\ge K) \\le 1/K$ by Ville’s inequality). However, $\\mathrm{BF}_{10}$ still depends on the alternative prior width $\\tau$ through MacKay’s Bayesian Occam factor.',
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Dual H0/H1 Sampling Bells & 4x MDE Sample-Size Curve
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-ab-power');
  const ab1PresetBtns = qa<HTMLButtonElement>('.ab1-preset');
  const slAb1Delta = q<HTMLInputElement>('#sl-ab1-delta');
  const slAb1N = q<HTMLInputElement>('#sl-ab1-n');
  const slAb1Alpha = q<HTMLInputElement>('#sl-ab1-alpha');
  const valAb1Delta = q<HTMLElement>('#val-ab1-delta');
  const valAb1N = q<HTMLElement>('#val-ab1-n');
  const valAb1Alpha = q<HTMLElement>('#val-ab1-alpha');
  const ab1Readout = q<HTMLElement>('#ab1-readout');
  const ab1Eq = q<HTMLElement>('#ab1-eq');

  const S1_PRESETS: Record<string, { delta: number; n: number; alpha: number }> = {
    standard: { delta: 0.2, n: 393, alpha: 0.05 },
    underpowered: { delta: 0.2, n: 64, alpha: 0.05 },
    highstakes: { delta: 0.2, n: 584, alpha: 0.01 },
    tiny: { delta: 0.1, n: 1570, alpha: 0.05 },
  };

  const s1State = { delta: 0.2, n: 393, alpha: 0.05, dragging: false };
  let s1GateGeom = { xMin: -0.4, xMax: 0.6, plotX: 0, plotW: 1, baseY: 0, topY: 0, se: 0.071 };

  function syncS1Controls() {
    slAb1Delta.value = s1State.delta.toFixed(2);
    slAb1N.value = String(s1State.n);
    slAb1Alpha.value = s1State.alpha.toFixed(3);
    valAb1Delta.textContent = s1State.delta.toFixed(2);
    valAb1N.textContent = String(s1State.n);
    valAb1Alpha.textContent = s1State.alpha.toFixed(3);
  }

  function updateS1PresetPills() {
    ab1PresetBtns.forEach((b) => {
      const p = S1_PRESETS[b.dataset.preset ?? ''];
      const match =
        p &&
        Math.abs(p.delta - s1State.delta) < 1e-3 &&
        Math.abs(p.n - s1State.n) <= 1 &&
        Math.abs(p.alpha - s1State.alpha) < 1e-3;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function fillDensityRange(
    ctx: CanvasRenderingContext2D,
    mu: number,
    se: number,
    xStart: number,
    xEnd: number,
    toX: (x: number) => number,
    toY: (y: number) => number,
    baseY: number,
    fillStyle: string,
  ) {
    if (xEnd <= xStart) return;
    const steps = 64;
    ctx.beginPath();
    ctx.moveTo(toX(xStart), baseY);
    for (let i = 0; i <= steps; i++) {
      const x = xStart + ((xEnd - xStart) * i) / steps;
      ctx.lineTo(toX(x), toY(normalPdf(x, mu, se)));
    }
    ctx.lineTo(toX(xEnd), baseY);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }

  function drawPowerStage() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { delta, n, alpha } = s1State;
    const s1Hl = activeHl && S1_HL_KEYS.has(activeHl) ? activeHl : null;
    const st = powerTwoSided(delta, n, alpha);
    const n80 = nRequired(delta, alpha, 0.8);
    const n80Half = nRequired(delta / 2, alpha, 0.8);
    const n80Double = nRequired(delta * 2, alpha, 0.8);

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 42 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 262 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.57), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 236 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // ----- Left Panel: Dual H0 / H1 bells + draggable decision gate -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Sampling Bells & Decision Gate (drag ±c)', lBox.x, lBox.y - 10);

    const plotX = lBox.x + 18;
    const plotW = lBox.w - 36;
    const topY = lBox.y + 42;
    const baseY = lBox.y + lBox.h - 32;
    const plotH = baseY - topY;

    const xMin = Math.min(-0.36, -3.4 * st.se);
    const xMax = Math.max(0.55, delta + 3.4 * st.se, st.c + 1.4 * st.se);
    const peak = normalPdf(0, 0, st.se);
    const toLX = (x: number) => plotX + ((x - xMin) / (xMax - xMin)) * plotW;
    const toLY = (y: number) => baseY - (y / (peak * 1.12)) * plotH;

    s1GateGeom = { xMin, xMax, plotX, plotW, baseY, topY, se: st.se };

    // Baseline
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(plotX, baseY);
    ctx.lineTo(plotX + plotW, baseY);
    ctx.stroke();

    // Faint zero center guide
    ctx.strokeStyle = rgba(T.subtle, 0.35);
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toLX(0), topY + 6);
    ctx.lineTo(toLX(0), baseY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded regions:
    const pwrFillAlpha = s1Hl === 'stat-power' ? 0.56 : s1Hl ? 0.16 : 0.32;
    const betaFillAlpha = s1Hl ? 0.14 : 0.25;
    const alphaFillAlpha = s1Hl === 'decision-gate' ? 0.66 : s1Hl ? 0.18 : 0.42;

    // 1. Power (H1 beyond +c and below -c)
    fillDensityRange(ctx, delta, st.se, Math.max(xMin, st.c), xMax, toLX, toLY, baseY, rgba(T.teal, pwrFillAlpha));
    fillDensityRange(ctx, delta, st.se, xMin, Math.min(xMax, -st.c), toLX, toLY, baseY, rgba(T.teal, pwrFillAlpha));
    // 2. Beta (H1 inside [-c, +c])
    fillDensityRange(ctx, delta, st.se, Math.max(xMin, -st.c), Math.min(xMax, st.c), toLX, toLY, baseY, rgba(T.amber, betaFillAlpha));
    // 3. Alpha (H0 beyond ±c)
    fillDensityRange(ctx, 0, st.se, Math.max(xMin, st.c), xMax, toLX, toLY, baseY, rgba(T.crimson, alphaFillAlpha));
    fillDensityRange(ctx, 0, st.se, xMin, Math.min(xMax, -st.c), toLX, toLY, baseY, rgba(T.crimson, alphaFillAlpha));

    // H0 bell stroke
    const h0Path = () => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xMin + ((xMax - xMin) * i) / 140;
        const px = toLX(x);
        const py = toLY(normalPdf(x, 0, st.se));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };
    h0Path();
    ctx.strokeStyle = rgba(T.blue, s1Hl === 'decision-gate' ? 0.98 : s1Hl === 'stat-power' ? 0.45 : s1Hl ? 0.6 : 0.96);
    ctx.lineWidth = s1Hl === 'decision-gate' ? 2.6 : 2.4;
    ctx.stroke();

    // H1 bell stroke
    const h1Path = () => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xMin + ((xMax - xMin) * i) / 140;
        const px = toLX(x);
        const py = toLY(normalPdf(x, delta, st.se));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };
    if (s1Hl === 'stat-power') {
      h1Path();
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    h1Path();
    ctx.strokeStyle = rgba(T.teal, s1Hl === 'stat-power' ? 1 : s1Hl === 'decision-gate' ? 0.45 : s1Hl ? 0.6 : 0.98);
    ctx.lineWidth = s1Hl === 'stat-power' ? 3.2 : 2.4;
    ctx.stroke();

    // Highlight δ separation between H0 and H1 peaks when hovering mde-tax
    if (s1Hl === 'mde-tax') {
      const ay = topY + 24;
      const ax0 = toLX(0);
      const ax1 = toLX(delta);
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.26);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(ax0, ay);
      ctx.lineTo(ax1, ay);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.blue, 1);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ax0, ay);
      ctx.lineTo(ax1, ay);
      ctx.stroke();
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.beginPath();
      ctx.moveTo(ax1, ay);
      ctx.lineTo(ax1 - 7, ay - 4);
      ctx.lineTo(ax1 - 7, ay + 4);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`δ = ${delta.toFixed(2)}`, (ax0 + ax1) / 2, ay - 7);
      ctx.restore();
    }

    // Decision gates ±c
    for (const sign of [-1, 1] as const) {
      const gx = toLX(sign * st.c);
      if (gx < plotX || gx > plotX + plotW) continue;
      if (s1Hl === 'decision-gate') {
        ctx.strokeStyle = rgba(T.crimson, 0.24);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(gx, topY);
        ctx.lineTo(gx, baseY);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, s1Hl && s1Hl !== 'decision-gate' ? 0.5 : 0.96);
      ctx.lineWidth = s1Hl === 'decision-gate' ? 3.0 : 2.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, topY);
      ctx.lineTo(gx, baseY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draggable handle circle at top of gate
      if (s1Hl === 'decision-gate') {
        ctx.fillStyle = rgba(T.crimson, 0.26);
        ctx.beginPath();
        ctx.arc(gx, topY + 2, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.crimson, s1Hl && s1Hl !== 'decision-gate' ? 0.65 : 1);
      ctx.beginPath();
      ctx.arc(gx, topY + 2, s1Hl === 'decision-gate' ? 7 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Label peaks H0 and H1
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText('H₀ (0)', toLX(0), topY + 2);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText(`H₁ (${delta.toFixed(2)})`, toLX(delta), topY + 15);

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const stepCandidates = [0.05, 0.1, 0.2, 0.25, 0.5];
    const span = xMax - xMin;
    const xStep = stepCandidates.find((s) => span / s <= 6.5) ?? 0.5;
    const firstTick = Math.ceil(xMin / xStep) * xStep;
    for (let xv = firstTick; xv <= xMax + 1e-6; xv += xStep) {
      const px = toLX(xv);
      if (px < plotX + 12 || px > plotX + plotW - 12) continue;
      ctx.fillText(Math.abs(xv) < 1e-4 ? '0' : xv.toFixed(2).replace(/0$/, ''), px, baseY + 16);
    }

    drawTextPill(
      ctx,
      [
        { text: `α = ${(alpha * 100).toFixed(1)}% · β = ${(st.beta * 100).toFixed(1)}%`, color: rgba(T.crimson, 0.96) },
        { text: `Power = ${(st.power * 100).toFixed(1)}% · c = ±${st.c.toFixed(3)}`, color: rgba(T.teal, 1) },
      ],
      lBox.x + lBox.w - 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    // ----- Right Panel: 4x MDE Tax Curve n(δ) -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('4× MDE Tax: n needed for 80% power', rBox.x, rBox.y - 10);

    const rpL = rBox.x + 48;
    const rpR = rBox.x + rBox.w - 16;
    const rpT = rBox.y + 30;
    const rpB = rBox.y + rBox.h - 32;
    const rpW = rpR - rpL;
    const rpH = rpB - rpT;

    const dMin = 0.08;
    const dMax = 0.6;
    const nMaxPlot = Math.max(2000, Math.min(8000, nRequired(dMin, alpha, 0.8) * 1.05));
    const toRX = (d: number) => rpL + ((d - dMin) / (dMax - dMin)) * rpW;
    const toRY = (nv: number) => rpB - clamp(nv / nMaxPlot, 0, 1) * rpH;

    // Grid lines
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    const yTickStep = nMaxPlot > 3500 ? 1000 : 500;
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (let nv = 0; nv <= nMaxPlot; nv += yTickStep) {
      const py = toRY(nv);
      ctx.beginPath();
      ctx.moveTo(rpL, py);
      ctx.lineTo(rpR, py);
      ctx.stroke();
      ctx.fillText(nv >= 1000 ? `${(nv / 1000).toFixed(nv % 1000 === 0 ? 0 : 1)}k` : `${nv}`, rpL - 6, py + 4);
    }

    // Current n horizontal dashed line
    if (n <= nMaxPlot) {
      ctx.strokeStyle = rgba(T.amber, 0.78);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(rpL, toRY(n));
      ctx.lineTo(rpR, toRY(n));
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Curve n80(d)
    const n80Path = () => {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 120; i++) {
        const d = dMin + ((dMax - dMin) * i) / 120;
        const req = nRequired(d, alpha, 0.8);
        if (req > nMaxPlot * 1.15) continue;
        const px = toRX(d);
        const py = toRY(req);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
    };
    if (s1Hl === 'mde-tax') {
      n80Path();
      ctx.strokeStyle = rgba(T.blue, 0.25);
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    n80Path();
    ctx.strokeStyle = rgba(T.blue, s1Hl && s1Hl !== 'mde-tax' ? 0.45 : s1Hl === 'mde-tax' ? 1 : 0.96);
    ctx.lineWidth = s1Hl === 'mde-tax' ? 3.5 : 2.5;
    ctx.stroke();

    // Dashed guide lines illustrating the ~4x jump from δ to δ/2
    if (s1Hl === 'mde-tax') {
      for (const gm of [
        { d: delta / 2, req: n80Half, col: T.crimson },
        { d: delta, req: n80, col: T.teal },
      ]) {
        if (gm.d < dMin || gm.d > dMax || gm.req > nMaxPlot) continue;
        const px = toRX(gm.d);
        const py = toRY(gm.req);
        ctx.strokeStyle = rgba(gm.col, 0.65);
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(rpL, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, rpB);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Markers for δ/2, δ, and 2δ when visible
    const markers = [
      { d: delta / 2, req: n80Half, label: `δ/2 → ${n80Half.toLocaleString()}`, col: T.crimson },
      { d: delta, req: n80, label: `δ → ${n80.toLocaleString()}`, col: T.teal },
      { d: delta * 2, req: n80Double, label: `2δ → ${n80Double.toLocaleString()}`, col: T.blue },
    ];
    for (const m of markers) {
      if (m.d < dMin || m.d > dMax || m.req > nMaxPlot) continue;
      const px = toRX(m.d);
      const py = toRY(m.req);
      const hlMarker =
        (s1Hl === 'mde-tax' && (m.d === delta || m.d === delta / 2)) ||
        (s1Hl === 'stat-power' && m.d === delta);
      if (hlMarker) {
        ctx.fillStyle = rgba(m.col, 0.28);
        ctx.beginPath();
        ctx.arc(px, py, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(m.col, s1Hl && !hlMarker ? 0.5 : 1);
      ctx.beginPath();
      ctx.arc(px, py, hlMarker ? 6.8 : m.d === delta ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Active (δ, n) point
    if (delta >= dMin && delta <= dMax && n <= nMaxPlot) {
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.beginPath();
      ctx.arc(toRX(delta), toRY(n), 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const dv of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
      ctx.fillText(dv.toFixed(1), toRX(dv), rpB + 16);
    }

    drawTextPill(
      ctx,
      [
        { text: `δ=${delta.toFixed(2)} → n₈₀=${n80.toLocaleString()}`, color: rgba(T.teal, 1) },
        { text: `δ/2=${(delta / 2).toFixed(2)} → ${n80Half.toLocaleString()} (${(n80Half / n80).toFixed(2)}×)`, color: rgba(T.crimson, 0.96) },
      ],
      rpR - 2,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    ab1Readout.textContent = `δ=${delta.toFixed(2)}σ · n=${n}/arm · SE=${st.se.toFixed(4)} · gate=±${st.c.toFixed(3)} · α=${(alpha * 100).toFixed(1)}% · β=${(st.beta * 100).toFixed(1)}% · power=${(st.power * 100).toFixed(1)}% · n₈₀=${n80.toLocaleString()}`;
    ab1Eq.innerHTML = renderInlineMath(
      `\\mathrm{SE} = ${st.se.toFixed(4)}, \\quad \\hl{decision-gate}{crimson}{c = \\pm ${st.c.toFixed(3)}}, \\quad \\hl{stat-power}{teal}{1-\\beta = ${(st.power * 100).toFixed(1)}\\%}, \\quad n_{80}(\\delta) = ${n80}, \\quad \\hl{mde-tax}{blue}{n_{80}(\\delta/2) = ${n80Half}}`,
    );
  }

  function setAlphaFromPointer(ev: PointerEvent) {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const xVal = s1GateGeom.xMin + ((px - s1GateGeom.plotX) / s1GateGeom.plotW) * (s1GateGeom.xMax - s1GateGeom.xMin);
    const absC = Math.abs(xVal);
    const zc = clamp(absC / s1GateGeom.se, 1.2815, 2.807);
    const nextAlpha = clamp(2 * (1 - normalCdf(zc)), 0.005, 0.2);
    s1State.alpha = Math.round(nextAlpha * 1000) / 1000;
    syncS1Controls();
    updateS1PresetPills();
    drawPowerStage();
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (py < s1GateGeom.topY - 14 || py > s1GateGeom.baseY + 8) return;
    const st = powerTwoSided(s1State.delta, s1State.n, s1State.alpha);
    const gxPos = s1GateGeom.plotX + ((st.c - s1GateGeom.xMin) / (s1GateGeom.xMax - s1GateGeom.xMin)) * s1GateGeom.plotW;
    const gxNeg = s1GateGeom.plotX + ((-st.c - s1GateGeom.xMin) / (s1GateGeom.xMax - s1GateGeom.xMin)) * s1GateGeom.plotW;
    if (Math.abs(px - gxPos) < 22 || Math.abs(px - gxNeg) < 22) {
      s1State.dragging = true;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      setAlphaFromPointer(ev);
    }
  };
  const onS1Move = (ev: PointerEvent) => {
    if (!s1State.dragging) return;
    setAlphaFromPointer(ev);
  };
  const onS1Up = () => {
    s1State.dragging = false;
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerup', onS1Up);
  s1Canvas.addEventListener('pointercancel', onS1Up);

  ab1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = S1_PRESETS[btn.dataset.preset ?? 'standard'];
      if (!p) return;
      s1State.delta = p.delta;
      s1State.n = p.n;
      s1State.alpha = p.alpha;
      syncS1Controls();
      updateS1PresetPills();
      drawPowerStage();
    });
  });
  slAb1Delta.addEventListener('input', () => {
    s1State.delta = Number(slAb1Delta.value);
    syncS1Controls();
    updateS1PresetPills();
    drawPowerStage();
  });
  slAb1N.addEventListener('input', () => {
    s1State.n = Number(slAb1N.value);
    syncS1Controls();
    updateS1PresetPills();
    drawPowerStage();
  });
  slAb1Alpha.addEventListener('input', () => {
    s1State.alpha = Number(slAb1Alpha.value);
    syncS1Controls();
    updateS1PresetPills();
    drawPowerStage();
  });

  // =========================================================================
  // Stage 02 — Winner's Curse: Type-M Exaggeration & Type-S Sign Flips
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-ab-winner');
  const ab2PresetBtns = qa<HTMLButtonElement>('.ab2-preset');
  const btnAb2Reseed = q<HTMLButtonElement>('#btn-ab2-reseed');
  const slAb2Delta = q<HTMLInputElement>('#sl-ab2-delta');
  const slAb2N = q<HTMLInputElement>('#sl-ab2-n');
  const slAb2Alpha = q<HTMLInputElement>('#sl-ab2-alpha');
  const valAb2Delta = q<HTMLElement>('#val-ab2-delta');
  const valAb2N = q<HTMLElement>('#val-ab2-n');
  const valAb2Alpha = q<HTMLElement>('#val-ab2-alpha');
  const ab2Readout = q<HTMLElement>('#ab2-readout');
  const ab2Eq = q<HTMLElement>('#ab2-eq');

  const S2_PRESETS: Record<string, { delta: number; n: number; alpha: number }> = {
    tiny: { delta: 0.08, n: 40, alpha: 0.05 },
    low: { delta: 0.15, n: 50, alpha: 0.05 },
    under: { delta: 0.25, n: 64, alpha: 0.05 },
    well: { delta: 0.2, n: 393, alpha: 0.05 },
  };

  const s2State = { delta: 0.08, n: 40, alpha: 0.05, seed: 42 };

  function syncS2Controls() {
    slAb2Delta.value = s2State.delta.toFixed(2);
    slAb2N.value = String(s2State.n);
    slAb2Alpha.value = s2State.alpha.toFixed(3);
    valAb2Delta.textContent = s2State.delta.toFixed(2);
    valAb2N.textContent = String(s2State.n);
    valAb2Alpha.textContent = s2State.alpha.toFixed(3);
  }

  function updateS2PresetPills() {
    ab2PresetBtns.forEach((b) => {
      const p = S2_PRESETS[b.dataset.preset ?? ''];
      const match =
        p &&
        Math.abs(p.delta - s2State.delta) < 1e-3 &&
        Math.abs(p.n - s2State.n) <= 2 &&
        Math.abs(p.alpha - s2State.alpha) < 1e-3;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function drawWinnerStage() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { delta, n, alpha, seed } = s2State;
    const s2Hl = activeHl && S2_HL_KEYS.has(activeHl) ? activeHl : null;
    const st = powerTwoSided(delta, n, alpha);
    const exact = gelmanCarlinExact(delta, n, alpha);

    // Deterministic 1,000-trial Monte Carlo
    const M = 1000;
    const rng = createSeededRng(seed);
    const allEst = new Float64Array(M);
    const sigPos: number[] = [];
    const sigNeg: number[] = [];
    let sumAbsSig = 0;
    for (let i = 0; i < M; i++) {
      const est = delta + st.se * standardNormalSample(rng);
      allEst[i] = est;
      if (Math.abs(est) >= st.c) {
        sumAbsSig += Math.abs(est);
        if (est >= 0) sigPos.push(est);
        else sigNeg.push(est);
      }
    }
    const nSig = sigPos.length + sigNeg.length;
    const mcTypeM = nSig > 0 ? sumAbsSig / nSig / Math.max(1e-6, delta) : exact.typeM;
    const mcTypeS = nSig > 0 ? sigNeg.length / nSig : exact.typeS;
    const mcMeanWin = nSig > 0 ? sumAbsSig / nSig : exact.eAbsSig;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 42 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 262 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 236 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // ----- Left Panel: Histogram of 1,000 experiments hitting the gate -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1,000 Simulated A/B Estimates vs. Gate ±c', lBox.x, lBox.y - 10);

    const pL = lBox.x + 18;
    const pR = lBox.x + lBox.w - 18;
    const pT = lBox.y + 42;
    const pB = lBox.y + lBox.h - 32;
    const pW = pR - pL;
    const pH = pB - pT;

    const xHalf = Math.max(0.65, st.c + 2.2 * st.se, Math.abs(delta) + 3.2 * st.se);
    const xMin = Math.min(-xHalf * 0.85, -st.c - 1.5 * st.se);
    const xMax = Math.max(xHalf, delta + 3.2 * st.se, st.c + 1.5 * st.se);
    const bins = 36;
    const bw = (xMax - xMin) / bins;
    const cAll = new Int32Array(bins);
    const cPos = new Int32Array(bins);
    const cNeg = new Int32Array(bins);

    for (let i = 0; i < M; i++) {
      const est = allEst[i];
      const bi = Math.floor((est - xMin) / bw);
      if (bi < 0 || bi >= bins) continue;
      cAll[bi]++;
      if (Math.abs(est) >= st.c) {
        if (est >= 0) cPos[bi]++;
        else cNeg[bi]++;
      }
    }
    let maxBin = 10;
    for (let b = 0; b < bins; b++) maxBin = Math.max(maxBin, cAll[b]);

    const toLX = (x: number) => pL + ((x - xMin) / (xMax - xMin)) * pW;
    const toLY = (cnt: number) => pB - (cnt / (maxBin * 1.15)) * pH;

    // Non-rejection corridor tint
    const cL = clamp(toLX(-st.c), pL, pR);
    const cR = clamp(toLX(st.c), pL, pR);
    ctx.fillStyle = rgba(T.muted, 0.08);
    ctx.fillRect(cL, pT, cR - cL, pH);

    // Bars
    const pxBw = Math.max(2, (bw / (xMax - xMin)) * pW - 1);
    const nonSigA = s2Hl ? 0.14 : 0.24;
    const posA = s2Hl === 'type-m-ratio' ? 1.0 : s2Hl === 'type-s-error' ? 0.28 : 0.92;
    const negA = s2Hl === 'type-s-error' ? 1.0 : s2Hl === 'type-m-ratio' ? 0.28 : 0.94;
    for (let b = 0; b < bins; b++) {
      const bx = toLX(xMin + b * bw);
      const nonSig = cAll[b] - cPos[b] - cNeg[b];
      if (nonSig > 0) {
        const yTop = toLY(nonSig);
        ctx.fillStyle = rgba(T.blue, nonSigA);
        ctx.fillRect(bx, yTop, pxBw, pB - yTop);
      }
      if (cPos[b] > 0) {
        const y0 = toLY(nonSig);
        const y1 = toLY(nonSig + cPos[b]);
        ctx.fillStyle = rgba(T.amber, posA);
        ctx.fillRect(bx, y1, pxBw, y0 - y1);
        if (s2Hl === 'type-m-ratio') {
          ctx.strokeStyle = rgba(T.amber, 0.45);
          ctx.lineWidth = 2.2;
          ctx.strokeRect(bx, y1, pxBw, y0 - y1);
        }
      }
      if (cNeg[b] > 0) {
        const y0 = toLY(nonSig + cPos[b]);
        const y1 = toLY(nonSig + cPos[b] + cNeg[b]);
        ctx.fillStyle = rgba(T.crimson, negA);
        ctx.fillRect(bx, y1, pxBw, y0 - y1);
        if (s2Hl === 'type-s-error') {
          ctx.strokeStyle = rgba(T.crimson, 0.55);
          ctx.lineWidth = 2.2;
          ctx.strokeRect(bx, y1, pxBw, y0 - y1);
        }
      }
    }

    // Gate lines ±c
    for (const sign of [-1, 1] as const) {
      const gx = toLX(sign * st.c);
      if (gx < pL || gx > pR) continue;
      if (s2Hl === 'type-s-error' && sign === -1) {
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(gx, pT);
        ctx.lineTo(gx, pB);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, s2Hl === 'type-m-ratio' ? 0.48 : 0.92);
      ctx.lineWidth = s2Hl === 'type-s-error' && sign === -1 ? 2.8 : 1.9;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, pT);
      ctx.lineTo(gx, pB);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // True lift δ vertical marker
    const tdX = toLX(delta);
    ctx.strokeStyle = rgba(T.teal, 1);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(tdX, pT);
    ctx.lineTo(tdX, pB);
    ctx.stroke();

    // Mean winning |d̂| marker
    if (nSig > 0 && mcMeanWin <= xMax) {
      const mwX = toLX(mcMeanWin);
      if (s2Hl === 'type-m-ratio') {
        ctx.strokeStyle = rgba(T.amber, 0.26);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(mwX, pT + 14);
        ctx.lineTo(mwX, pB);
        ctx.stroke();
        // Horizontal exaggeration bridge from true δ to mean |win|
        if (mwX - tdX > 18) {
          const ay = pT + 48;
          ctx.strokeStyle = rgba(T.amber, 1);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(tdX, ay);
          ctx.lineTo(mwX, ay);
          ctx.stroke();
          ctx.fillStyle = rgba(T.amber, 1);
          ctx.beginPath();
          ctx.moveTo(mwX, ay);
          ctx.lineTo(mwX - 7, ay - 4);
          ctx.lineTo(mwX - 7, ay + 4);
          ctx.closePath();
          ctx.fill();
          ctx.font = '700 11px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${mcTypeM.toFixed(1)}×`, (tdX + mwX) / 2, ay - 7);
        }
      }
      ctx.strokeStyle = rgba(T.amber, s2Hl === 'type-s-error' ? 0.35 : 1);
      ctx.lineWidth = s2Hl === 'type-m-ratio' ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.moveTo(mwX, pT + 14);
      ctx.lineTo(mwX, pB);
      ctx.stroke();
    }

    // Baseline
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pL, pB);
    ctx.lineTo(pR, pB);
    ctx.stroke();

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const ticks = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8];
    for (const xv of ticks) {
      if (xv < xMin + 0.04 || xv > xMax - 0.04) continue;
      ctx.fillText(xv === 0 ? '0' : xv.toFixed(1), toLX(xv), pB + 16);
    }

    drawTextPill(
      ctx,
      [
        { text: `Wins: ${nSig}/1000 (${sigNeg.length} wrong sign)`, color: rgba(T.amber, 1) },
        { text: `Avg |win|=${mcMeanWin.toFixed(3)} vs true δ=${delta.toFixed(2)}`, color: rgba(T.teal, 1) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
    );

    // ----- Right Panel: Analytic Type-M & Type-S vs Power -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Type-M Ratio & Type-S (%) vs. Power', rBox.x, rBox.y - 10);

    const rpL = rBox.x + 38;
    const rpR = rBox.x + rBox.w - 38;
    const rpT = rBox.y + 34;
    const rpB = rBox.y + rBox.h - 32;
    const rpW = rpR - rpL;
    const rpH = rpB - rpT;

    const toPX = (pw: number) => rpL + clamp((pw - 0.05) / 0.95, 0, 1) * rpW;
    const toMY = (tm: number) => rpB - clamp((tm - 1) / 7, 0, 1) * rpH; // 1x..8x
    const toSY = (ts: number) => rpB - clamp(ts / 0.35, 0, 1) * rpH; // 0..35%

    // Horizontal grid lines for Type-M (1x, 2x, 4x, 6x, 8x)
    ctx.strokeStyle = rgba(T.border, 0.6);
    ctx.lineWidth = 1;
    for (const tm of [1, 2, 4, 6, 8]) {
      const py = toMY(tm);
      ctx.beginPath();
      ctx.moveTo(rpL, py);
      ctx.lineTo(rpR, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.amber, 0.92);
      ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${tm}×`, rpL - 6, py + 4);
    }
    // Right axis ticks for Type-S
    ctx.fillStyle = rgba(T.crimson, 0.92);
    ctx.textAlign = 'left';
    for (const ts of [0, 0.1, 0.2, 0.3]) {
      ctx.fillText(`${Math.round(ts * 100)}%`, rpR + 6, toSY(ts) + 4);
    }

    // Build curve across noncentrality μ = d / se so curves depend smoothly on α
    const zc = normInv(1 - alpha / 2);
    const ptsM: Array<[number, number]> = [];
    const ptsS: Array<[number, number]> = [];
    for (let i = 0; i <= 110; i++) {
      const mu = 0.05 + (4.2 * i) / 110;
      const pPos = 1 - normalCdf(zc - mu);
      const pNeg = normalCdf(-zc - mu);
      const pw = pPos + pNeg;
      if (pw < 0.055 || pw > 0.995) continue;
      const ts = pNeg / pw;
      const eAbsZ = (pPos * (mu + normalPdf(zc - mu) / Math.max(1e-12, pPos)) + pNeg * (-mu + normalPdf(-zc - mu) / Math.max(1e-12, pNeg))) / pw;
      ptsM.push([pw, eAbsZ / mu]);
      ptsS.push([pw, ts]);
    }

    // Type-M curve
    const typeMPath = () => {
      ctx.beginPath();
      ptsM.forEach(([pw, tm], idx) => {
        const px = toPX(pw);
        const py = toMY(tm);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    };
    if (s2Hl === 'type-m-ratio') {
      typeMPath();
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    typeMPath();
    ctx.strokeStyle = rgba(T.amber, s2Hl === 'type-s-error' ? 0.34 : s2Hl === 'type-m-ratio' ? 1 : 0.96);
    ctx.lineWidth = s2Hl === 'type-m-ratio' ? 3.5 : 2.4;
    ctx.stroke();

    // Type-S curve
    const typeSPath = () => {
      ctx.beginPath();
      ptsS.forEach(([pw, ts], idx) => {
        const px = toPX(pw);
        const py = toSY(ts);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    };
    if (s2Hl === 'type-s-error') {
      typeSPath();
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    typeSPath();
    ctx.strokeStyle = rgba(T.crimson, s2Hl === 'type-m-ratio' ? 0.34 : s2Hl === 'type-s-error' ? 1 : 0.96);
    ctx.lineWidth = s2Hl === 'type-s-error' ? 3.3 : 2.2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active vertical cursor & dots
    const curX = toPX(exact.power);
    ctx.strokeStyle = rgba(T.teal, 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(curX, rpT);
    ctx.lineTo(curX, rpB);
    ctx.stroke();

    if (s2Hl === 'type-m-ratio') {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(curX, toMY(exact.typeM), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, s2Hl === 'type-s-error' ? 0.4 : 1);
    ctx.beginPath();
    ctx.arc(curX, toMY(exact.typeM), s2Hl === 'type-m-ratio' ? 6.8 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (s2Hl === 'type-s-error') {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(curX, toSY(exact.typeS), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, s2Hl === 'type-m-ratio' ? 0.4 : 1);
    ctx.beginPath();
    ctx.arc(curX, toSY(exact.typeS), s2Hl === 'type-s-error' ? 6.6 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const pw of [0.1, 0.3, 0.5, 0.8, 1.0]) {
      ctx.fillText(`${Math.round(pw * 100)}%`, toPX(pw), rpB + 16);
    }

    drawTextPill(
      ctx,
      [
        { text: `Exact Type-M: ${exact.typeM.toFixed(2)}× (MC ${mcTypeM.toFixed(2)}×)`, color: rgba(T.amber, 1) },
        { text: `Exact Type-S: ${(exact.typeS * 100).toFixed(1)}% (MC ${(mcTypeS * 100).toFixed(1)}%)`, color: rgba(T.crimson, 0.96) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    ab2Readout.textContent = `power=${(exact.power * 100).toFixed(1)}% · wins=${nSig}/1000 · Type-M=${exact.typeM.toFixed(2)}× (MC ${mcTypeM.toFixed(2)}×) · Type-S=${(exact.typeS * 100).toFixed(1)}% · E[|d̂||sig]=${exact.eAbsSig.toFixed(3)}`;
    ab2Eq.innerHTML = renderInlineMath(
      `\\text{Power} = ${(exact.power * 100).toFixed(1)}\\%, \\qquad \\hl{type-m-ratio}{amber}{\\mathrm{Type\\text{-}M} = ${exact.typeM.toFixed(2)}\\times}, \\qquad \\hl{type-s-error}{crimson}{\\mathrm{Type\\text{-}S} = ${(exact.typeS * 100).toFixed(1)}\\%}`,
    );
  }

  ab2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = S2_PRESETS[btn.dataset.preset ?? 'tiny'];
      if (!p) return;
      s2State.delta = p.delta;
      s2State.n = p.n;
      s2State.alpha = p.alpha;
      syncS2Controls();
      updateS2PresetPills();
      drawWinnerStage();
    });
  });
  btnAb2Reseed.addEventListener('click', () => {
    s2State.seed += 17;
    drawWinnerStage();
  });
  slAb2Delta.addEventListener('input', () => {
    s2State.delta = Number(slAb2Delta.value);
    syncS2Controls();
    updateS2PresetPills();
    drawWinnerStage();
  });
  slAb2N.addEventListener('input', () => {
    s2State.n = Number(slAb2N.value);
    syncS2Controls();
    updateS2PresetPills();
    drawWinnerStage();
  });
  slAb2Alpha.addEventListener('input', () => {
    s2State.alpha = Number(slAb2Alpha.value);
    syncS2Controls();
    updateS2PresetPills();
    drawWinnerStage();
  });

  // =========================================================================
  // Stage 03 — Optional Stopping: Running p-Value vs. Invariant Bayes Factor
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-ab-peek');
  const ab3PresetBtns = qa<HTMLButtonElement>('.ab3-preset');
  const btnAb3Play = q<HTMLButtonElement>('#btn-ab3-play');
  const btnAb3Step = q<HTMLButtonElement>('#btn-ab3-step');
  const btnAb3Reset = q<HTMLButtonElement>('#btn-ab3-reset');
  const btnAb3Reseed = q<HTMLButtonElement>('#btn-ab3-reseed');
  const slAb3N = q<HTMLInputElement>('#sl-ab3-n');
  const slAb3Tau = q<HTMLInputElement>('#sl-ab3-tau');
  const valAb3N = q<HTMLElement>('#val-ab3-n');
  const valAb3Tau = q<HTMLElement>('#val-ab3-tau');
  const ab3Readout = q<HTMLElement>('#ab3-readout');
  const ab3Eq = q<HTMLElement>('#ab3-eq');

  const MAX_N = 200;
  const S3_PRESETS: Record<string, { delta: number; tau: number; seed: number; label: string }> = {
    null: { delta: 0.0, tau: 0.5, seed: 195, label: 'Pure Null (H₀)' },
    small: { delta: 0.25, tau: 0.5, seed: 42, label: 'Small Lift (δ=0.25)' },
    clear: { delta: 0.4, tau: 0.5, seed: 42, label: 'Clear Lift (δ=0.40)' },
    wideprior: { delta: 0.0, tau: 2.0, seed: 195, label: 'Wide Prior (τ=2.0)' },
  };

  const s3State = {
    preset: 'null',
    delta: 0.0,
    tau: 0.5,
    seed: 195,
    nVis: 200,
    playing: false,
  };
  let s3Stream = new Float64Array(MAX_N);
  let s3Raf: number | null = null;
  let s3LastTick = 0;
  let s3Accum = 0;

  function buildStream() {
    const rng = createSeededRng(s3State.seed);
    let sum = 0;
    const arr = new Float64Array(MAX_N);
    for (let i = 0; i < MAX_N; i++) {
      sum += s3State.delta + Math.SQRT2 * standardNormalSample(rng);
      arr[i] = sum / (i + 1);
    }
    s3Stream = arr;
  }
  buildStream();

  function stopS3Play() {
    if (s3Raf !== null) {
      cancelAnimationFrame(s3Raf);
      s3Raf = null;
    }
    s3State.playing = false;
    btnAb3Play.setAttribute('aria-pressed', 'false');
    btnAb3Play.textContent = 'Play';
  }

  function syncS3Controls() {
    slAb3N.value = String(s3State.nVis);
    slAb3Tau.value = s3State.tau.toFixed(2);
    valAb3N.textContent = `n = ${s3State.nVis}`;
    valAb3Tau.textContent = s3State.tau.toFixed(2);
  }

  function computeMetrics(nVis: number, tau: number) {
    const pVals = new Float64Array(MAX_N);
    const dbVals = new Float64Array(MAX_N);
    const bfVals = new Float64Array(MAX_N);
    let crossings = 0;
    let prevBelow = false;
    let maxBf = 0;
    let minP = 1;
    let firstHitN: number | null = null;

    for (let n = 1; n <= MAX_N; n++) {
      const dm = s3Stream[n - 1];
      const s2 = 2 / n;
      const z = Math.abs(dm) / Math.sqrt(s2);
      const p = clamp(2 * (1 - normalCdf(z)), 1e-12, 1);
      const t2 = tau * tau;
      const lbf = 0.5 * Math.log(s2 / (s2 + t2)) + ((dm * dm) / (2 * s2)) * (t2 / (s2 + t2));
      const bf = Math.exp(clamp(lbf, -30, 30));
      pVals[n - 1] = p;
      bfVals[n - 1] = bf;
      dbVals[n - 1] = (10 * lbf) / Math.LN10;

      if (n >= 5 && n <= nVis) {
        const below = p < 0.05;
        if (below && !prevBelow) crossings++;
        if (below && firstHitN === null) firstHitN = n;
        prevBelow = below;
        if (p < minP) minP = p;
        if (bf > maxBf) maxBf = bf;
      }
    }
    return { pVals, dbVals, bfVals, crossings, maxBf, minP, firstHitN };
  }

  function drawPeekStage() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { nVis, tau } = s3State;
    const s3Hl = activeHl && S3_HL_KEYS.has(activeHl) ? activeHl : null;
    const met = computeMetrics(nVis, tau);
    const s2Cur = 2 / nVis;
    const occamDbCur = (5 * Math.log(s2Cur / (s2Cur + tau * tau))) / Math.LN10;
    const curIdx = clamp(nVis - 1, 4, MAX_N - 1);
    const curP = met.pVals[curIdx];
    const curBf = met.bfVals[curIdx];
    const curDb = met.dbVals[curIdx];

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 42 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 242 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // ----- Left Panel: Running Frequentist p-value (log10 scale 1..0.001) -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Running p-value (Frequentist Peeking)', lBox.x, lBox.y - 10);

    const lpL = lBox.x + 42;
    const lpR = lBox.x + lBox.w - 14;
    const lpT = lBox.y + 32;
    const lpB = lBox.y + lBox.h - 30;
    const lpW = lpR - lpL;
    const lpH = lpB - lpT;

    const toX = (n: number, left: number, width: number) => left + ((n - 5) / (MAX_N - 5)) * width;
    const pMinLog = -3.0; // p = 0.001 at bottom
    const pMaxLog = 0.0; // p = 1.0 at top
    const toPY = (p: number) => {
      const lv = clamp(Math.log10(Math.max(1e-4, p)), pMinLog, pMaxLog);
      return lpB - ((lv - pMinLog) / (pMaxLog - pMinLog)) * lpH;
    };

    // Grid lines
    ctx.strokeStyle = rgba(T.border, 0.6);
    ctx.lineWidth = 1;
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const pv of [1, 0.2, 0.05, 0.01, 0.001]) {
      const py = toPY(pv);
      ctx.beginPath();
      ctx.moveTo(lpL, py);
      ctx.lineTo(lpR, py);
      ctx.stroke();
      ctx.fillText(pv === 1 ? '1.0' : String(pv), lpL - 5, py + 3.5);
    }

    // Highlight p < 0.05 danger zone
    const y05 = toPY(0.05);
    ctx.fillStyle = rgba(T.crimson, 0.1);
    ctx.fillRect(lpL, y05, lpW, lpB - y05);

    ctx.strokeStyle = rgba(T.crimson, 0.94);
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(lpL, y05);
    ctx.lineTo(lpR, y05);
    ctx.stroke();
    ctx.setLineDash([]);

    // Running p-value trace
    ctx.strokeStyle = rgba(T.amber, s3Hl ? 0.45 : 0.98);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let n = 5; n <= nVis; n++) {
      const px = toX(n, lpL, lpW);
      const py = toPY(met.pVals[n - 1]);
      if (n === 5) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Mark crossing dots
    let prevB = false;
    for (let n = 5; n <= nVis; n++) {
      const below = met.pVals[n - 1] < 0.05;
      if (below && !prevB) {
        ctx.fillStyle = rgba(T.crimson, 1);
        ctx.beginPath();
        ctx.arc(toX(n, lpL, lpW), toPY(met.pVals[n - 1]), 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(T.bg, 1);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      prevB = below;
    }

    // Active dot
    ctx.fillStyle = curP < 0.05 ? rgba(T.crimson, 1) : rgba(T.amber, 1);
    ctx.beginPath();
    ctx.arc(toX(nVis, lpL, lpW), toPY(curP), 5.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const nv of [5, 50, 100, 150, 200]) {
      ctx.fillText(`${nv}`, toX(nv, lpL, lpW), lpB + 16);
    }

    drawTextPill(
      ctx,
      [
        { text: `p(n=${nVis}) = ${curP < 0.001 ? '<0.001' : curP.toFixed(3)}`, color: curP < 0.05 ? rgba(T.crimson, 1) : rgba(T.amber, 1) },
        { text: `p<0.05 crossings: ${met.crossings}`, color: rgba(T.crimson, 0.96) },
      ],
      lpR - 2,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    // ----- Right Panel: Running Bayes Factor BF_10 in Jaynes dB -----
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Invariant Evidence 10·log₁₀(BF₁₀)  (τ=${tau.toFixed(2)})`, rBox.x, rBox.y - 10);

    const rpL = rBox.x + 42;
    const rpR = rBox.x + rBox.w - 14;
    const rpT = rBox.y + 32;
    const rpB = rBox.y + rBox.h - 30;
    const rpW = rpR - rpL;
    const rpH = rpB - rpT;

    const dbMin = -15;
    const dbMax = Math.max(18, Math.min(40, Math.ceil(curDb / 5) * 5 + 5));
    const toBY = (db: number) => rpB - clamp((db - dbMin) / (dbMax - dbMin), 0, 1) * rpH;

    // Reference lines (-10, 0, +10, +20 dB)
    const dbTicks = dbMax > 25 ? [-10, 0, 10, 20, 30] : [-10, 0, 10, 15];
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    for (const db of dbTicks) {
      if (db > dbMax || db < dbMin) continue;
      const py = toBY(db);
      if (s3Hl === 'ville-bound' && db === 10) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(rpL, py);
        ctx.lineTo(rpR, py);
        ctx.stroke();
      }
      ctx.strokeStyle =
        db === 0
          ? rgba(T.blue, 0.55)
          : db === 10
            ? rgba(T.teal, s3Hl === 'ville-bound' ? 1 : 0.72)
            : rgba(T.border, 0.6);
      ctx.lineWidth = s3Hl === 'ville-bound' && db === 10 ? 2.8 : db === 0 || db === 10 ? 1.5 : 1;
      ctx.setLineDash(db === 10 ? [4, 3] : []);
      ctx.beginPath();
      ctx.moveTo(rpL, py);
      ctx.lineTo(rpR, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = db === 10 ? rgba(T.teal, 1) : rgba(T.subtle, 1);
      ctx.fillText(db > 0 ? `+${db}` : `${db}`, rpL - 5, py + 3.5);
    }

    if (s3Hl === 'ville-bound' && 10 <= dbMax) {
      const py10 = toBY(10);
      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText('K=10 · ≤10% ever under H₀', rpL + 6, py10 - 6);
    }

    // Fill area relative to 0 dB
    const y0 = toBY(0);
    ctx.beginPath();
    ctx.moveTo(toX(5, rpL, rpW), y0);
    for (let n = 5; n <= nVis; n++) {
      ctx.lineTo(toX(n, rpL, rpW), toBY(met.dbVals[n - 1]));
    }
    ctx.lineTo(toX(nVis, rpL, rpW), y0);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, s3Hl === 'ville-bound' ? 0.3 : s3Hl === 'occam-penalty' ? 0.1 : 0.16);
    ctx.fill();

    // BF curve
    const bfPath = () => {
      ctx.beginPath();
      for (let n = 5; n <= nVis; n++) {
        const px = toX(n, rpL, rpW);
        const py = toBY(met.dbVals[n - 1]);
        if (n === 5) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };
    if (s3Hl === 'ville-bound') {
      bfPath();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 10;
      ctx.stroke();
    }
    bfPath();
    ctx.strokeStyle = rgba(T.teal, s3Hl === 'occam-penalty' ? 0.65 : 0.98);
    ctx.lineWidth = s3Hl === 'ville-bound' ? 3.5 : 2.4;
    ctx.stroke();

    // Spotlight: Bayesian Occam penalty curve (dragged down by wide τ)
    if (s3Hl === 'occam-penalty') {
      const occamPath = () => {
        ctx.beginPath();
        for (let n = 5; n <= nVis; n++) {
          const s2n = 2 / n;
          const odb = (5 * Math.log(s2n / (s2n + tau * tau))) / Math.LN10;
          const px = toX(n, rpL, rpW);
          const py = toBY(odb);
          if (n === 5) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };
      ctx.beginPath();
      ctx.moveTo(toX(5, rpL, rpW), y0);
      for (let n = 5; n <= nVis; n++) {
        const s2n = 2 / n;
        const odb = (5 * Math.log(s2n / (s2n + tau * tau))) / Math.LN10;
        ctx.lineTo(toX(n, rpL, rpW), toBY(odb));
      }
      ctx.lineTo(toX(nVis, rpL, rpW), y0);
      ctx.closePath();
      ctx.fillStyle = rgba(T.purple, 0.16);
      ctx.fill();

      occamPath();
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 9;
      ctx.stroke();
      occamPath();
      ctx.strokeStyle = rgba(T.purple, 1);
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      const ox = toX(nVis, rpL, rpW);
      const oy = toBY(occamDbCur);
      ctx.fillStyle = rgba(T.purple, 0.28);
      ctx.beginPath();
      ctx.arc(ox, oy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.beginPath();
      ctx.arc(ox, oy, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.fillText(`Occam penalty: ${occamDbCur.toFixed(1)} dB`, ox - 8, Math.min(rpB - 6, oy + 14));
    }

    // Active dot
    if (s3Hl === 'ville-bound') {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(toX(nVis, rpL, rpW), toBY(curDb), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(toX(nVis, rpL, rpW), toBY(curDb), s3Hl === 'ville-bound' ? 6.6 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const nv of [5, 50, 100, 150, 200]) {
      ctx.fillText(`${nv}`, toX(nv, rpL, rpW), rpB + 16);
    }

    const verdict =
      curBf >= 10
        ? 'strong H₁'
        : curBf >= 3
          ? 'mild H₁'
          : curBf <= 0.33
            ? 'favors H₀'
            : 'inconclusive';
    drawTextPill(
      ctx,
      [
        { text: `BF₁₀ = ${formatBf(curBf)} (${curDb >= 0 ? '+' : ''}${curDb.toFixed(1)} dB)`, color: rgba(T.teal, 1) },
        { text: `max BF₁₀ = ${formatBf(met.maxBf)} · ${verdict}`, color: rgba(T.blue, 0.95) },
      ],
      rpR - 2,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    const presetName = S3_PRESETS[s3State.preset]?.label ?? 'Custom';
    ab3Readout.textContent = `${presetName} · n=${nVis} · p=${curP < 0.001 ? '<0.001' : curP.toFixed(3)} (${met.crossings} crossings) · BF₁₀=${formatBf(curBf)} (${curDb >= 0 ? '+' : ''}${curDb.toFixed(1)} dB) · τ=${tau.toFixed(2)}`;
    ab3Eq.innerHTML = renderInlineMath(
      `n = ${nVis}, \\quad ${curP < 0.001 ? 'p < 0.001' : `p = ${curP.toFixed(3)}`} \\;(${met.crossings}\\text{ hits}), \\quad \\hl{ville-bound}{teal}{\\mathrm{BF}_{10} = ${formatBf(curBf)}\\;(${curDb >= 0 ? '+' : ''}${curDb.toFixed(1)}\\,\\mathrm{dB})}, \\quad \\hl{occam-penalty}{purple}{\\text{Occam} = ${occamDbCur.toFixed(1)}\\,\\mathrm{dB}}`,
    );
  }

  function startS3Play() {
    if (prefersReducedMotion()) {
      s3State.nVis = MAX_N;
      syncS3Controls();
      drawPeekStage();
      return;
    }
    if (s3State.nVis >= MAX_N) s3State.nVis = 5;
    s3State.playing = true;
    btnAb3Play.setAttribute('aria-pressed', 'true');
    btnAb3Play.textContent = 'Pause';
    s3LastTick = performance.now();
    s3Accum = 0;

    const tick = (now: number) => {
      if (!s3State.playing) return;
      const dt = Math.max(0, Math.min(0.1, (now - s3LastTick) / 1000));
      s3LastTick = now;
      s3Accum += dt * 42;
      const step = Math.floor(s3Accum);
      if (step >= 1) {
        s3Accum -= step;
        s3State.nVis = Math.min(MAX_N, s3State.nVis + step);
        syncS3Controls();
        drawPeekStage();
      }
      if (s3State.nVis >= MAX_N) {
        stopS3Play();
        return;
      }
      s3Raf = requestAnimationFrame(tick);
    };
    s3Raf = requestAnimationFrame(tick);
  }

  ab3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS3Play();
      const key = btn.dataset.preset ?? 'null';
      const p = S3_PRESETS[key];
      if (!p) return;
      ab3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.preset = key;
      s3State.delta = p.delta;
      s3State.tau = p.tau;
      s3State.seed = p.seed;
      s3State.nVis = MAX_N;
      buildStream();
      syncS3Controls();
      drawPeekStage();
    });
  });

  btnAb3Play.addEventListener('click', () => {
    if (s3State.playing) stopS3Play();
    else startS3Play();
  });
  btnAb3Step.addEventListener('click', () => {
    stopS3Play();
    s3State.nVis = Math.min(MAX_N, s3State.nVis + 10);
    syncS3Controls();
    drawPeekStage();
  });
  btnAb3Reset.addEventListener('click', () => {
    stopS3Play();
    s3State.nVis = 5;
    syncS3Controls();
    drawPeekStage();
  });
  btnAb3Reseed.addEventListener('click', () => {
    stopS3Play();
    s3State.seed += 19;
    s3State.nVis = MAX_N;
    buildStream();
    syncS3Controls();
    drawPeekStage();
  });
  slAb3N.addEventListener('input', () => {
    stopS3Play();
    s3State.nVis = Number(slAb3N.value);
    syncS3Controls();
    drawPeekStage();
  });
  slAb3Tau.addEventListener('input', () => {
    s3State.tau = Number(slAb3Tau.value);
    syncS3Controls();
    drawPeekStage();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    const colorMap: Array<[string, RGB, number]> = [
      ['#sw-ab1-h0', T.blue, 0.92],
      ['#sw-ab1-h1', T.teal, 0.92],
      ['#sw-ab1-alpha', T.crimson, 0.55],
      ['#sw-ab1-beta', T.amber, 0.45],
      ['#sw-ab1-power', T.teal, 0.42],
      ['#sw-ab2-all', T.blue, 0.3],
      ['#sw-ab2-win', T.amber, 0.92],
      ['#sw-ab2-flip', T.crimson, 0.92],
      ['#sw-ab2-true', T.teal, 1.0],
      ['#sw-ab3-p', T.amber, 0.96],
      ['#sw-ab3-alpha', T.crimson, 0.85],
      ['#sw-ab3-hit', T.crimson, 1.0],
      ['#sw-ab3-bf', T.teal, 0.96],
    ];
    for (const [sel, rgb, a] of colorMap) {
      q(sel).style.background = rgba(rgb, a);
    }
  }

  function redrawAll() {
    syncSwatches();
    drawPowerStage();
    drawWinnerStage();
    drawPeekStage();
  }

  syncS1Controls();
  syncS2Controls();
  syncS3Controls();
  redrawAll();

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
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
    stopS3Play();
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerup', onS1Up);
    s1Canvas.removeEventListener('pointercancel', onS1Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
