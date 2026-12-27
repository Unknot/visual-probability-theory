import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const GRID_N = 240;
const TH_MIN = 0.002;
const TH_MAX = 0.998;
const TH_DX = (TH_MAX - TH_MIN) / (GRID_N - 1);
const TH_GRID = Array.from({ length: GRID_N }, (_, i) => TH_MIN + i * TH_DX);

const NORM_SIGMA_OBS = 2.0;
const NORM_MU0 = 0.0;
const SIGMA_MIN = 0.25;

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

/** Lanczos approximation of log Gamma(z) for z > 0. */
function logGamma(z: number): number {
  const c = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < c.length; i++) x += c[i] / (zm + i + 1);
  const t = zm + c.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function logBetaPdf(th: number, a: number, b: number): number {
  const t = clamp(th, 1e-6, 1 - 1e-6);
  return (a - 1) * Math.log(t) + (b - 1) * Math.log(1 - t) - (logGamma(a) + logGamma(b) - logGamma(a + b));
}

function trapNorm(vals: number[], dx: number): number[] {
  let area = 0;
  for (let i = 0; i < vals.length - 1; i++) {
    area += 0.5 * (vals[i] + vals[i + 1]) * dx;
  }
  if (area <= 0) return vals.map(() => 0);
  return vals.map((v) => v / area);
}

function gridMean(pdf: number[], xs: number[], dx: number): number {
  let s = 0;
  for (let i = 0; i < pdf.length - 1; i++) {
    s += 0.5 * (xs[i] * pdf[i] + xs[i + 1] * pdf[i + 1]) * dx;
  }
  return s;
}

function gridQuantile(pdf: number[], xs: number[], dx: number, qProb: number): number {
  let cum = 0;
  for (let i = 0; i < pdf.length - 1; i++) {
    const seg = 0.5 * (pdf[i] + pdf[i + 1]) * dx;
    if (cum + seg >= qProb && seg > 1e-12) {
      const f = (qProb - cum) / seg;
      return xs[i] + f * (xs[i + 1] - xs[i]);
    }
    cum += seg;
  }
  return xs[xs.length - 1];
}

function gridMultiply(prior: number[], k: number, m: number): number[] {
  const logW = TH_GRID.map((th, i) => {
    if (prior[i] <= 0) return -Infinity;
    return Math.log(prior[i]) + k * Math.log(th) + m * Math.log(1 - th);
  });
  const maxLog = Math.max(...logW);
  if (!Number.isFinite(maxLog)) return prior.map(() => 0);
  const raw = logW.map((v) => (Number.isFinite(v) ? Math.exp(v - maxLog) : 0));
  return trapNorm(raw, TH_DX);
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  c: 'Multiplication is commutative so H-first and T-first always yield the exact same posterior, and Cromwell’s Rule warns that $p(\\theta) = 0$ on $\\theta > 0.5$ can never recover because $0 \\times L(\\theta) = 0$ for every possible dataset.',
  b: 'By the Jacobian transform $p(\\phi) = p_\\Sigma(e^\\phi)\\,e^\\phi$, Jaynes’ $1/\\sigma$ cancels $e^\\phi$ to become completely flat on $\\log\\sigma$, while a flat prior on $\\sigma$ gets multiplied by $e^\\phi$ and skews sharply toward large scales.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'prior-density': {
    label: 'Prior Density',
    tip: 'Encodes belief before data arrives; setting $p(\\theta) = 0$ triggers Cromwell’s trap because zero times any finite likelihood stays zero forever.',
    color: 'blue',
  },
  'marginal-evidence': {
    label: 'Evidence Normalizer',
    tip: 'Averages prior times likelihood over every possible $u$ so dividing rescales the surviving curve back into an area-1 posterior density.',
    color: 'teal',
  },
  'prior-precision': {
    label: 'Prior Precision',
    tip: 'Inverse prior variance $\\tau_0 = 1/\\sigma_0^2$; shrinking $\\sigma_0$ inflates this weight so the anchor mass at $\\mu_0$ resists pulling toward new data.',
    color: 'blue',
  },
  'data-precision': {
    label: 'Data Precision',
    tip: 'Total information $n/\\sigma^2$ from $n$ noisy measurements; quadrupling $n$ adds $4\\times$ more precision, halving posterior $\\mathrm{SD}$ until data dominates.',
    color: 'amber',
  },
  'posterior-fulcrum': {
    label: 'Posterior Balance Point',
    tip: 'Balances the prior mean $\\mu_0$ and sample mean $\\bar{x}$ by their precisions, pulling smoothly from $\\mu_0$ toward $\\bar{x}$ as sample size $n$ grows.',
    color: 'teal',
  },
  'jacobian-factor': {
    label: 'Jacobian Stretch Factor',
    tip: 'Conserves probability mass when changing coordinates, warping a flat prior on $\\sigma$ into an exploding $e^\\phi$ cliff on the log-scale axis.',
    color: 'amber',
  },
  'scale-prior': {
    label: 'Jaynes Scale Prior',
    tip: 'Cancels the log-scale Jacobian $|d\\sigma/d\\phi| = \\sigma$ so equal probability lands in every doubling octave, invariant to meter-versus-centimeter unit changes.',
    color: 'teal',
  },
};

const BETA_HLS = new Set(['prior-density', 'marginal-evidence']);
const NORM_HLS = new Set(['prior-precision', 'data-precision', 'posterior-fulcrum']);
const INV_HLS = new Set(['scale-prior', 'jacobian-factor']);

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Beta–Binomial Conjugate Update, Order Invariance & Cromwell
  // =========================================================================
  const betaCanvas = q<HTMLCanvasElement>('#canvas-beta');
  const betaPresetBtns = qa<HTMLButtonElement>('.beta-preset');
  const betaOrderBtns = qa<HTMLButtonElement>('.beta-order');
  const btnBetaStep = q<HTMLButtonElement>('#btn-beta-step');
  const btnBetaPlay = q<HTMLButtonElement>('#btn-beta-play');
  const btnBetaReset = q<HTMLButtonElement>('#btn-beta-reset');
  const slBetaA = q<HTMLInputElement>('#sl-beta-a');
  const slBetaB = q<HTMLInputElement>('#sl-beta-b');
  const slBetaK = q<HTMLInputElement>('#sl-beta-k');
  const slBetaM = q<HTMLInputElement>('#sl-beta-m');
  const valBetaA = q<HTMLElement>('#val-beta-a');
  const valBetaB = q<HTMLElement>('#val-beta-b');
  const valBetaK = q<HTMLElement>('#val-beta-k');
  const valBetaM = q<HTMLElement>('#val-beta-m');
  const betaReadout = q<HTMLElement>('#beta-readout');
  const betaEq = q<HTMLElement>('#beta-eq');

  let priorMode: 'beta' | 'cromwell' | 'escape' = 'beta';
  let betaA = 2.0;
  let betaB = 2.0;
  let betaK = 7;
  let betaM = 3;
  let betaOrder: 'hfirst' | 'tfirst' = 'hfirst';
  let betaStep = betaK + betaM;
  let isPlaying = false;
  let rafId = 0;
  let lastTick = 0;
  let betaEqKey = '';

  function buildPrior(): number[] {
    if (priorMode === 'cromwell') {
      return trapNorm(TH_GRID.map((th) => (th <= 0.5 ? 1.0 : 0.0)), TH_DX);
    }
    if (priorMode === 'escape') {
      return trapNorm(TH_GRID.map((th) => (th <= 0.5 ? 1.0 : 0.02)), TH_DX);
    }
    const logVals = TH_GRID.map((th) => logBetaPdf(th, betaA, betaB));
    const maxL = Math.max(...logVals);
    return trapNorm(logVals.map((v) => Math.exp(v - maxL)), TH_DX);
  }

  function countsAtStep(step: number, order: 'hfirst' | 'tfirst'): { h: number; t: number } {
    const s = clamp(step, 0, betaK + betaM);
    if (order === 'hfirst') {
      const h = Math.min(s, betaK);
      return { h, t: s - h };
    }
    const t = Math.min(s, betaM);
    return { h: s - t, t };
  }

  function stopPlay() {
    isPlaying = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    btnBetaPlay.setAttribute('aria-pressed', 'false');
    btnBetaPlay.textContent = 'Play';
  }

  function tickPlay(now: number) {
    if (!isPlaying) return;
    if (now - lastTick >= 240) {
      lastTick = now;
      const total = betaK + betaM;
      if (betaStep < total) {
        betaStep++;
        drawBeta();
      } else {
        stopPlay();
        return;
      }
    }
    rafId = requestAnimationFrame(tickPlay);
  }

  function drawBeta() {
    const total = betaK + betaM;
    betaStep = clamp(betaStep, 0, total);
    const prior = buildPrior();
    const cur = countsAtStep(betaStep, betaOrder);
    const post = gridMultiply(prior, cur.h, cur.t);
    let likCurve = prior.map(() => 1.0);
    if (cur.h + cur.t > 0) {
      const rawL = TH_GRID.map((th) => cur.h * Math.log(th) + cur.t * Math.log(1 - th));
      const ml = Math.max(...rawL);
      likCurve = trapNorm(rawL.map((v) => Math.exp(v - ml)), TH_DX);
    }

    const postMean = gridMean(post, TH_GRID, TH_DX);
    const ciLo = gridQuantile(post, TH_GRID, TH_DX, 0.025);
    const ciHi = gridQuantile(post, TH_GRID, TH_DX, 0.975);

    const rectW = Math.max(260, Math.floor(betaCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 515 : 330;
    syncCanvasHeight(betaCanvas, cssH);
    const { ctx, w, h } = fitCanvas(betaCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.54, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 52, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    // --- Left panel: Prior, Normalized Likelihood, Posterior ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Densities after ${betaStep}/${total} flips (${cur.h}H, ${cur.t}T)`, leftBox.x, leftBox.y - 22);

    const maxD = Math.max(2.6, ...prior, ...post, ...(cur.h + cur.t > 0 ? likCurve : [0])) * 1.15;
    const toLX = (th: number) => leftBox.x + th * leftBox.w;
    const toLY = (d: number) => leftBox.y + leftBox.h - (d / maxD) * leftBox.h;

    const betaHlActive = activeHl !== null && BETA_HLS.has(activeHl);
    const hlPrior = activeHl === 'prior-density';
    const hlEvidence = activeHl === 'marginal-evidence';
    const priorAlpha = betaHlActive && !hlPrior ? 0.3 : 1;
    const likAlpha = betaHlActive ? 0.3 : 1;
    const postAlpha = betaHlActive && !hlEvidence ? 0.32 : 1;
    const trajAlpha = betaHlActive ? 0.36 : 1;

    // Forbidden zone hatching for Cromwell Trap
    if (priorMode === 'cromwell') {
      const xHalf = toLX(0.5);
      ctx.fillStyle = rgba(T.crimson, hlPrior ? 0.16 : 0.1);
      ctx.fillRect(xHalf, leftBox.y, leftBox.x + leftBox.w - xHalf, leftBox.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(xHalf, leftBox.y, leftBox.x + leftBox.w - xHalf, leftBox.h);
      ctx.clip();
      ctx.strokeStyle = rgba(T.crimson, hlPrior ? 0.34 : 0.24);
      ctx.lineWidth = 1.2;
      for (let hx = xHalf - leftBox.h; hx < leftBox.x + leftBox.w + leftBox.h; hx += 12) {
        ctx.beginPath();
        ctx.moveTo(hx, leftBox.y + leftBox.h);
        ctx.lineTo(hx + leftBox.h, leftBox.y);
        ctx.stroke();
      }
      ctx.restore();
      if (hlPrior) {
        ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.36 : 0.26);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(xHalf, leftBox.y);
        ctx.lineTo(xHalf, leftBox.y + leftBox.h);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, 0.85);
      ctx.lineWidth = hlPrior ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(xHalf, leftBox.y);
      ctx.lineTo(xHalf, leftBox.y + leftBox.h);
      ctx.stroke();
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.crimson, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Prior = 0', (xHalf + leftBox.x + leftBox.w) / 2, leftBox.y + 8);
      ctx.fillText('(trapped!)', (xHalf + leftBox.x + leftBox.w) / 2, leftBox.y + 22);
    } else if (priorMode === 'escape') {
      const xHalf = toLX(0.5);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.crimson, 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xHalf, leftBox.y);
      ctx.lineTo(xHalf, leftBox.y + leftBox.h);
      ctx.stroke();
      ctx.restore();
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.crimson, 0.9);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('ε=0.02 floor', xHalf + 5, leftBox.y + 6);
    }

    // Horizontal gridlines
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yStep = maxD > 6 ? 2 : 1;
    for (let gv = 0; gv <= Math.floor(maxD); gv += yStep) {
      const gy = toLY(gv);
      ctx.beginPath();
      ctx.moveTo(leftBox.x, gy);
      ctx.lineTo(leftBox.x + leftBox.w, gy);
      ctx.stroke();
      ctx.fillText(String(gv), leftBox.x - 5, gy);
    }

    // 95% credible interval shading under posterior
    ctx.fillStyle = rgba(T.teal, (hlEvidence ? 0.34 : 0.25) * postAlpha);
    ctx.beginPath();
    let startedCi = false;
    for (let i = 0; i < GRID_N; i++) {
      const th = TH_GRID[i];
      if (th < ciLo || th > ciHi) continue;
      if (!startedCi) {
        ctx.moveTo(toLX(th), toLY(0));
        startedCi = true;
      }
      ctx.lineTo(toLX(th), toLY(post[i]));
    }
    if (startedCi) {
      ctx.lineTo(toLX(ciHi), toLY(0));
      ctx.closePath();
      ctx.fill();
    }

    // Posterior fill & stroke
    ctx.fillStyle = rgba(T.teal, (hlEvidence ? 0.24 : 0.14) * postAlpha);
    ctx.beginPath();
    ctx.moveTo(toLX(TH_GRID[0]), toLY(0));
    for (let i = 0; i < GRID_N; i++) ctx.lineTo(toLX(TH_GRID[i]), toLY(post[i]));
    ctx.lineTo(toLX(TH_GRID[GRID_N - 1]), toLY(0));
    ctx.closePath();
    ctx.fill();

    if (hlEvidence) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.36 : 0.24);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i < GRID_N; i++) {
        const px = toLX(TH_GRID[i]);
        const py = toLY(post[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, 0.98 * postAlpha);
    ctx.lineWidth = hlEvidence ? 3.3 : 2.4;
    ctx.beginPath();
    for (let i = 0; i < GRID_N; i++) {
      const px = toLX(TH_GRID[i]);
      const py = toLY(post[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Prior curve (dashed blue)
    ctx.save();
    if (hlPrior) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.34 : 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i < GRID_N; i++) {
        const px = toLX(TH_GRID[i]);
        const py = toLY(prior[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.92 * priorAlpha);
    ctx.lineWidth = hlPrior ? 3.1 : 1.8;
    ctx.beginPath();
    for (let i = 0; i < GRID_N; i++) {
      const px = toLX(TH_GRID[i]);
      const py = toLY(prior[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Normalized likelihood curve (dotted amber) when flips > 0
    if (cur.h + cur.t > 0) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(T.amber, 0.96 * likAlpha);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i < GRID_N; i++) {
        const px = toLX(TH_GRID[i]);
        const py = toLY(likCurve[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Posterior mean vertical marker
    ctx.strokeStyle = rgba(T.teal, 0.72 * postAlpha);
    ctx.lineWidth = hlEvidence ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.moveTo(toLX(postMean), leftBox.y + 4);
    ctx.lineTo(toLX(postMean), leftBox.y + leftBox.h);
    ctx.stroke();

    if (hlEvidence) {
      const tag = '∫ area = 1';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(tag).width + 10;
      const bx = clamp(toLX(postMean) - tw / 2, leftBox.x + 4, leftBox.x + leftBox.w - tw - 4);
      const by = leftBox.y + 6;
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.fillRect(bx, by, tw, 18);
      ctx.strokeStyle = rgba(T.teal, 0.8);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw, 18);
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, by + 9);
    }

    // Left x-axis ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, 0.25, 0.5, 0.75, 1].forEach((xt, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 4 ? 'right' : 'center';
      ctx.fillText(xt.toFixed(2), toLX(xt), leftBox.y + leftBox.h + 6);
    });

    // --- Right panel: Sequential Mean Trajectories (H-first vs T-first) ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      priorMode === 'cromwell' ? 'Trapped mean vs. data proportion' : 'Order invariance — mean trajectory',
      rightBox.x,
      rightBox.y - 22,
    );

    const toRX = (s: number) => (total === 0 ? rightBox.x + rightBox.w / 2 : rightBox.x + (s / total) * rightBox.w);
    const toRY = (v: number) => rightBox.y + rightBox.h - v * rightBox.h;

    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.25, 0.5, 0.75, 1].forEach((yv) => {
      const gy = toRY(yv);
      ctx.beginPath();
      ctx.moveTo(rightBox.x, gy);
      ctx.lineTo(rightBox.x + rightBox.w, gy);
      ctx.stroke();
      ctx.fillText(yv.toFixed(2), rightBox.x - 5, gy);
    });

    const hfMeans: number[] = [];
    const tfMeans: number[] = [];
    for (let s = 0; s <= total; s++) {
      const ch = countsAtStep(s, 'hfirst');
      const ct = countsAtStep(s, 'tfirst');
      hfMeans.push(gridMean(gridMultiply(prior, ch.h, ch.t), TH_GRID, TH_DX));
      tfMeans.push(gridMean(gridMultiply(prior, ct.h, ct.t), TH_GRID, TH_DX));
    }

    // In Cromwell mode, draw horizontal ceiling at 0.50 and data proportion dot
    if (priorMode === 'cromwell') {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.crimson, 0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, toRY(0.5));
      ctx.lineTo(rightBox.x + rightBox.w, toRY(0.5));
      ctx.stroke();
      ctx.restore();
      if (total > 0) {
        const emp = betaK / total;
        ctx.beginPath();
        ctx.arc(toRX(total), toRY(emp), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.amber, 0.95);
        ctx.fill();
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(T.amber, 0.98);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`data k/n=${emp.toFixed(2)}`, rightBox.x + rightBox.w - 4, toRY(emp) - 6);
      }
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('ceiling 0.50', rightBox.x + 4, toRY(0.5) - 4);
    }

    // Plot H-first (teal solid) & T-first (purple dashed)
    const activeMeans = betaOrder === 'hfirst' ? hfMeans : tfMeans;
    const altMeans = betaOrder === 'hfirst' ? tfMeans : hfMeans;

    if (total > 0) {
      // Alternate full path (subtle dashed)
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.purple, 0.78 * trajAlpha);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let s = 0; s <= total; s++) {
        const px = toRX(s);
        const py = toRY(altMeans[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      // Active full path faint preview
      ctx.strokeStyle = rgba(T.teal, 0.28 * trajAlpha);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let s = 0; s <= total; s++) {
        const px = toRX(s);
        const py = toRY(activeMeans[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Active progress up to betaStep
      ctx.strokeStyle = rgba(T.teal, 0.98 * trajAlpha);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let s = 0; s <= betaStep; s++) {
        const px = toRX(s);
        const py = toRY(activeMeans[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Start and final convergence dots
      if (hlPrior) {
        ctx.strokeStyle = rgba(T.blue, T.dark ? 0.4 : 0.28);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(toRX(0), toRY(activeMeans[0]), 6.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(toRX(0), toRY(activeMeans[0]), hlPrior ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, hlPrior ? 1 : 0.95 * trajAlpha);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(toRX(total), toRY(hfMeans[total]), 5.0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 0.95 * trajAlpha);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Active step dot
      ctx.beginPath();
      ctx.arc(toRX(betaStep), toRY(activeMeans[betaStep]), 4.8, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, trajAlpha);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Endpoint annotation
      const endY = toRY(hfMeans[total]);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = 'right';
      ctx.textBaseline = endY < rightBox.y + 30 ? 'top' : 'bottom';
      ctx.fillText(
        `same end: ${hfMeans[total].toFixed(2)}`,
        rightBox.x + rightBox.w - 4,
        endY < rightBox.y + 30 ? endY + 8 : endY - 8,
      );
    }

    // Right x-axis ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    const midS = Math.round(total / 2);
    [0, midS, total].forEach((sv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`t=${sv}`, toRX(sv), rightBox.y + rightBox.h + 6);
    });

    // Update UI controls and readouts
    valBetaA.textContent = priorMode === 'beta' ? `α = ${betaA.toFixed(1)}` : 'override';
    valBetaB.textContent = priorMode === 'beta' ? `β = ${betaB.toFixed(1)}` : 'override';
    valBetaK.textContent = `k = ${betaK}`;
    valBetaM.textContent = `m = ${betaM}`;
    betaReadout.textContent =
      `Step ${betaStep}/${total} | E[θ] = ${postMean.toFixed(3)} | 95% CI [${ciLo.toFixed(2)}, ${ciHi.toFixed(2)}]`;

    const eqKey = `${priorMode}|${betaA}|${betaB}|${betaK}|${betaM}|${betaStep}|${betaOrder}`;
    if (eqKey !== betaEqKey) {
      betaEqKey = eqKey;
      if (priorMode === 'beta') {
        const aP = betaA + cur.h;
        const bP = betaB + cur.t;
        betaEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Conjugate</span>${renderInlineMath(`\\hl{prior-density}{blue}{\\mathrm{Beta}(${betaA.toFixed(1)}, ${betaB.toFixed(1)})} \\xrightarrow{${cur.h}\\text{H},\\,${cur.t}\\text{T}} \\mathrm{Beta}(${aP.toFixed(1)}, ${bP.toFixed(1)})`, false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Posterior</span>${renderInlineMath(`\\mathbb{E}[\\theta \\mid x_{1:${betaStep}}] = \\frac{${aP.toFixed(1)}}{${(aP + bP).toFixed(1)}} = \\mathbf{${(aP / (aP + bP)).toFixed(3)}}`, false)}, &nbsp;95% CI ${renderInlineMath(`[${ciLo.toFixed(2)},\\, ${ciHi.toFixed(2)}]`, false)}</div>`;
      } else if (priorMode === 'cromwell') {
        betaEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Cromwell Trap</span>${renderInlineMath(`\\hl{prior-density}{blue}{p(\\theta) = 0} \\;(\\theta > 0.5) \\implies p(\\theta \\mid x) = 0 \\;(\\theta > 0.5)`, false)}</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Posterior</span>${renderInlineMath(`\\mathbb{E}[\\theta \\mid ${cur.h}\\text{H}, ${cur.t}\\text{T}] = \\mathbf{${postMean.toFixed(3)}}`, false)} (trapped below 0.50 even at data ${renderInlineMath(`${cur.h}/${Math.max(1, cur.h + cur.t)} = ${(cur.h + cur.t > 0 ? cur.h / (cur.h + cur.t) : 0).toFixed(2)}`, false)})</div>`;
      } else {
        betaEq.innerHTML =
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Cromwell Escape</span>${renderInlineMath(`\\hl{prior-density}{blue}{p(\\theta) \\propto 0.02} \\;(\\theta > 0.5) \\implies`, false)} positive floor lets likelihood rescue the posterior</div>` +
          `<div class="eq-bridge-row"><span class="eq-bridge-tag">Posterior</span>${renderInlineMath(`\\mathbb{E}[\\theta \\mid ${cur.h}\\text{H}, ${cur.t}\\text{T}] = \\mathbf{${postMean.toFixed(3)}}`, false)}, &nbsp;95% CI ${renderInlineMath(`[${ciLo.toFixed(2)},\\, ${ciHi.toFixed(2)}]`, false)}</div>`;
      }
    }
  }

  betaPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlay();
      const preset = btn.dataset.preset;
      if (preset === 'flat') {
        priorMode = 'beta';
        betaA = 1;
        betaB = 1;
        betaK = 7;
        betaM = 3;
      } else if (preset === 'laplace') {
        priorMode = 'beta';
        betaA = 1;
        betaB = 1;
        betaK = 10;
        betaM = 0;
      } else if (preset === 'skeptical') {
        priorMode = 'beta';
        betaA = 6;
        betaB = 6;
        betaK = 7;
        betaM = 3;
      } else if (preset === 'cromwell') {
        priorMode = 'cromwell';
        betaK = 18;
        betaM = 2;
      } else if (preset === 'escape') {
        priorMode = 'escape';
        betaK = 18;
        betaM = 2;
      }
      slBetaA.value = betaA.toFixed(1);
      slBetaB.value = betaB.toFixed(1);
      slBetaK.value = String(betaK);
      slBetaM.value = String(betaM);
      betaStep = betaK + betaM;
      drawBeta();
    });
  });

  betaOrderBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      betaOrder = btn.dataset.order === 'tfirst' ? 'tfirst' : 'hfirst';
      betaOrderBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawBeta();
    });
  });

  btnBetaStep.addEventListener('click', () => {
    stopPlay();
    const total = betaK + betaM;
    betaStep = betaStep >= total ? 0 : betaStep + 1;
    drawBeta();
  });

  btnBetaReset.addEventListener('click', () => {
    stopPlay();
    betaStep = 0;
    drawBeta();
  });

  btnBetaPlay.addEventListener('click', () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    const total = betaK + betaM;
    if (prefersReducedMotion()) {
      betaStep = total;
      drawBeta();
      return;
    }
    if (betaStep >= total) betaStep = 0;
    isPlaying = true;
    btnBetaPlay.setAttribute('aria-pressed', 'true');
    btnBetaPlay.textContent = 'Pause';
    lastTick = performance.now();
    drawBeta();
    rafId = requestAnimationFrame(tickPlay);
  });

  slBetaA.addEventListener('input', () => {
    stopPlay();
    priorMode = 'beta';
    betaA = Number(slBetaA.value);
    drawBeta();
  });
  slBetaB.addEventListener('input', () => {
    stopPlay();
    priorMode = 'beta';
    betaB = Number(slBetaB.value);
    drawBeta();
  });
  slBetaK.addEventListener('input', () => {
    stopPlay();
    betaK = Number(slBetaK.value);
    betaStep = betaK + betaM;
    drawBeta();
  });
  slBetaM.addEventListener('input', () => {
    stopPlay();
    betaM = Number(slBetaM.value);
    betaStep = betaK + betaM;
    drawBeta();
  });

  // =========================================================================
  // Stage 02 — Normal–Normal Precision Tug-of-War & Balance Beam
  // =========================================================================
  const normCanvas = q<HTMLCanvasElement>('#canvas-normal');
  const normPresetBtns = qa<HTMLButtonElement>('.norm-preset');
  const slNormS0 = q<HTMLInputElement>('#sl-norm-s0');
  const slNormXbar = q<HTMLInputElement>('#sl-norm-xbar');
  const slNormN = q<HTMLInputElement>('#sl-norm-n');
  const valNormS0 = q<HTMLElement>('#val-norm-s0');
  const valNormXbar = q<HTMLElement>('#val-norm-xbar');
  const valNormN = q<HTMLElement>('#val-norm-n');
  const normReadout = q<HTMLElement>('#norm-readout');
  const normEq = q<HTMLElement>('#norm-eq');

  let normS0 = 1.2;
  let normXbar = 3.0;
  let normN = 4;
  let normEqKey = '';

  function sampleJitter(n: number): number[] {
    const rng = createSeededRng(4207 + n * 17);
    const raw = Array.from({ length: n }, () => standardNormalSample(rng));
    const m = raw.reduce((a, b) => a + b, 0) / n;
    return raw.map((v) => (v - m) * (NORM_SIGMA_OBS * 0.72));
  }

  function drawNormal() {
    const tau0 = 1 / (normS0 * normS0);
    const tauData = normN / (NORM_SIGMA_OBS * NORM_SIGMA_OBS);
    const tauN = tau0 + tauData;
    const muN = (tau0 * NORM_MU0 + tauData * normXbar) / tauN;
    const sN = 1 / Math.sqrt(tauN);
    const sLik = NORM_SIGMA_OBS / Math.sqrt(normN);
    const wData = tauData / tauN;
    const ciLo = muN - 1.96 * sN;
    const ciHi = muN + 1.96 * sN;

    const rectW = Math.max(260, Math.floor(normCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 500 : 325;
    syncCanvasHeight(normCanvas, cssH);
    const { ctx, w, h } = fitCanvas(normCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: (w - padL - padR - 40) * 0.56, h: h - padT - padB };
    const rightBox = stacked
      ? { x: 20, y: leftBox.y + leftBox.h + 54, w: w - 40, h: h - (leftBox.y + leftBox.h + 54) - 24 }
      : { x: leftBox.x + leftBox.w + 40, y: padT, w: w - (leftBox.x + leftBox.w + 40) - padR, h: h - padT - padB };

    // --- Left panel: Prior, Likelihood, Posterior ---
    const xLo = -5;
    const xHi = 7;
    const peakPost = normalPdf(muN, muN, sN);
    const peakPrior = normalPdf(NORM_MU0, NORM_MU0, normS0);
    const peakLik = normalPdf(normXbar, normXbar, sLik);
    const maxY = Math.max(0.6, peakPost, peakPrior, peakLik) * 1.15;

    const toLX = (x: number) => leftBox.x + ((x - xLo) / (xHi - xLo)) * leftBox.w;
    const toLY = (y: number) => leftBox.y + leftBox.h - (y / maxY) * leftBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Gaussian curves & 95% credible interval', leftBox.x, leftBox.y - 22);

    // Baseline grid
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftBox.x, leftBox.y + leftBox.h);
    ctx.lineTo(leftBox.x + leftBox.w, leftBox.y + leftBox.h);
    ctx.stroke();

    const normHlActive = activeHl !== null && NORM_HLS.has(activeHl);
    const hlPriorP = activeHl === 'prior-precision';
    const hlDataP = activeHl === 'data-precision';
    const hlFulcrum = activeHl === 'posterior-fulcrum';
    const nPriorAlpha = normHlActive && !hlPriorP ? 0.3 : 1;
    const nDataAlpha = normHlActive && !hlDataP ? 0.3 : 1;
    const nPostAlpha = normHlActive && !hlFulcrum ? 0.3 : 1;

    // 95% CI fill under posterior
    ctx.fillStyle = rgba(T.teal, (hlFulcrum ? 0.32 : 0.24) * nPostAlpha);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 180; i++) {
      const x = xLo + (i / 180) * (xHi - xLo);
      if (x < ciLo || x > ciHi) continue;
      if (!started) {
        ctx.moveTo(toLX(x), toLY(0));
        started = true;
      }
      ctx.lineTo(toLX(x), toLY(normalPdf(x, muN, sN)));
    }
    if (started) {
      ctx.lineTo(toLX(Math.min(ciHi, xHi)), toLY(0));
      ctx.closePath();
      ctx.fill();
    }

    // Prior (dashed blue)
    ctx.save();
    if (hlPriorP) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.36 : 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const x = xLo + (i / 180) * (xHi - xLo);
        const px = toLX(x);
        const py = toLY(normalPdf(x, NORM_MU0, normS0));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.92 * nPriorAlpha);
    ctx.lineWidth = hlPriorP ? 3.1 : 1.9;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const x = xLo + (i / 180) * (xHi - xLo);
      const px = toLX(x);
      const py = toLY(normalPdf(x, NORM_MU0, normS0));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Likelihood (dotted amber)
    ctx.save();
    if (hlDataP) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.36 : 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const x = xLo + (i / 180) * (xHi - xLo);
        const px = toLX(x);
        const py = toLY(normalPdf(x, normXbar, sLik));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.amber, 0.96 * nDataAlpha);
    ctx.lineWidth = hlDataP ? 3.2 : 2.0;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const x = xLo + (i / 180) * (xHi - xLo);
      const px = toLX(x);
      const py = toLY(normalPdf(x, normXbar, sLik));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Posterior (solid teal)
    if (hlFulcrum) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(toLX(muN), toLY(normalPdf(muN, muN, sN)));
      ctx.lineTo(toLX(muN), leftBox.y + leftBox.h);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.36 : 0.24);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const x = xLo + (i / 180) * (xHi - xLo);
        const px = toLX(x);
        const py = toLY(normalPdf(x, muN, sN));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, 0.98 * nPostAlpha);
    ctx.lineWidth = hlFulcrum ? 3.4 : 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const x = xLo + (i / 180) * (xHi - xLo);
      const px = toLX(x);
      const py = toLY(normalPdf(x, muN, sN));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Deterministic sample ticks centered at xBar
    const offsets = sampleJitter(normN);
    ctx.fillStyle = rgba(T.amber, (hlDataP ? 0.98 : 0.72) * nDataAlpha);
    for (let i = 0; i < offsets.length; i++) {
      const sx = clamp(normXbar + offsets[i], xLo + 0.15, xHi - 0.15);
      ctx.beginPath();
      ctx.arc(toLX(sx), leftBox.y + leftBox.h - 4, (normN > 25 ? 2.4 : 3.2) + (hlDataP ? 0.8 : 0), 0, Math.PI * 2);
      ctx.fill();
    }

    // X ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4, 6].forEach((xt) => {
      ctx.textAlign = 'center';
      ctx.fillText(String(xt), toLX(xt), leftBox.y + leftBox.h + 6);
    });

    // --- Right panel: Precision Budget Bar + Balance Beam ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Precision adds: τ_n = τ₀ + n/σ²', rightBox.x, rightBox.y - 22);

    const barY = rightBox.y + 22;
    const barH = 30;
    const maxTau = Math.max(tauN, 2.0) * 1.42;
    const w0 = (tau0 / maxTau) * rightBox.w;
    const wD = (tauData / maxTau) * rightBox.w;

    ctx.fillStyle = rgba(T.blue, (hlPriorP ? 1 : 0.85) * (normHlActive && !hlPriorP && !hlFulcrum ? 0.35 : 1));
    ctx.fillRect(rightBox.x, barY, w0, barH);
    ctx.fillStyle = rgba(T.amber, (hlDataP ? 1 : 0.88) * (normHlActive && !hlDataP && !hlFulcrum ? 0.35 : 1));
    ctx.fillRect(rightBox.x + w0, barY, wD, barH);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rightBox.x, barY, w0 + wD, barH);
    if (hlPriorP) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.45 : 0.32);
      ctx.lineWidth = 6;
      ctx.strokeRect(rightBox.x, barY, w0, barH);
      ctx.strokeStyle = rgba(T.blue, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(rightBox.x, barY, w0, barH);
    } else if (hlDataP) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.45 : 0.32);
      ctx.lineWidth = 6;
      ctx.strokeRect(rightBox.x + w0, barY, wD, barH);
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(rightBox.x + w0, barY, wD, barH);
    } else if (hlFulcrum) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.4 : 0.28);
      ctx.lineWidth = 6;
      ctx.strokeRect(rightBox.x, barY, w0 + wD, barH);
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(rightBox.x, barY, w0 + wD, barH);
    }

    // Label cleanly to the right of the stacked bar (card-backed fallback)
    const totLbl = `τ_n=${tauN.toFixed(2)}`;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tx = rightBox.x + w0 + wD + 6;
    ctx.textBaseline = 'middle';
    if (tx + 72 < rightBox.x + rightBox.w + 8) {
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.textAlign = 'left';
      ctx.fillText(totLbl, tx, barY + barH / 2);
    } else {
      const tw = ctx.measureText(totLbl).width + 8;
      ctx.fillStyle = rgba(T.card, 0.9);
      ctx.fillRect(rightBox.x + w0 + wD - tw - 2, barY + 5, tw, barH - 10);
      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.textAlign = 'right';
      ctx.fillText(totLbl, rightBox.x + w0 + wD - 6, barY + barH / 2);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Prior ${((1 - wData) * 100).toFixed(0)}%  ·  Data ${(wData * 100).toFixed(0)}%`, rightBox.x, barY + barH + 8);

    // Balance beam diagram in lower half of rightBox
    const beamTitleY = barY + barH + 40;
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Posterior fulcrum balances prior & data', rightBox.x, beamTitleY);

    const bLo = -3.4;
    const bHi = 5.4;
    const toBX = (v: number) => rightBox.x + ((v - bLo) / (bHi - bLo)) * rightBox.w;
    const beamY = beamTitleY + 62;

    // Axis ticks underneath
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, beamY + 26);
    ctx.lineTo(rightBox.x + rightBox.w, beamY + 26);
    ctx.stroke();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-2, 0, 2, 4].forEach((xv) => ctx.fillText(String(xv), toBX(xv), beamY + 30));

    // Lever plank spanning min(0, xBar) to max(0, xBar)
    const pX = toBX(NORM_MU0);
    const dX = toBX(normXbar);
    const mX = toBX(muN);
    ctx.strokeStyle = rgba(T.fg, 0.85);
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(Math.min(pX, dX) - 10, beamY);
    ctx.lineTo(Math.max(pX, dX) + 10, beamY);
    ctx.stroke();

    // Prior & Data mass blocks sized by share
    const szP = 12 + (1 - wData) * 20;
    const szD = 12 + wData * 20;
    if (hlPriorP) {
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.45 : 0.32);
      ctx.lineWidth = 6;
      ctx.strokeRect(pX - szP / 2, beamY - szP - 2, szP, szP);
    }
    ctx.fillStyle = rgba(T.blue, (hlPriorP ? 1 : 0.88) * nPriorAlpha);
    ctx.fillRect(pX - szP / 2, beamY - szP - 2, szP, szP);
    if (hlDataP) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.45 : 0.32);
      ctx.lineWidth = 6;
      ctx.strokeRect(dX - szD / 2, beamY - szD - 2, szD, szD);
    }
    ctx.fillStyle = rgba(T.amber, (hlDataP ? 1 : 0.9) * nDataAlpha);
    ctx.fillRect(dX - szD / 2, beamY - szD - 2, szD, szD);

    // Fulcrum triangle at posterior mean muN
    if (hlFulcrum) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.48 : 0.34);
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(mX, beamY + 2);
      ctx.lineTo(mX - 9, beamY + 22);
      ctx.lineTo(mX + 9, beamY + 22);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.fillStyle = rgba(T.teal, (hlFulcrum ? 1 : 0.95) * nPostAlpha);
    ctx.beginPath();
    ctx.moveTo(mX, beamY + 2);
    ctx.lineTo(mX - 9, beamY + 22);
    ctx.lineTo(mX + 9, beamY + 22);
    ctx.closePath();
    ctx.fill();

    // Block labels
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.blue, 0.98 * nPriorAlpha);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('μ₀', pX, beamY - szP - 4);
    ctx.fillStyle = rgba(T.amber, 0.98 * nDataAlpha);
    ctx.fillText('x̄', dX, beamY - szD - 4);
    ctx.fillStyle = rgba(T.teal, 0.98 * nPostAlpha);
    ctx.textBaseline = 'top';
    ctx.fillText(`μ_n=${muN.toFixed(2)}`, clamp(mX, rightBox.x + 36, rightBox.x + rightBox.w - 36), beamY + 46);

    // Update UI
    valNormS0.textContent = `σ₀ = ${normS0.toFixed(1)}`;
    valNormXbar.textContent = `x̄ = ${normXbar.toFixed(1)}`;
    valNormN.textContent = `n = ${normN}`;
    normReadout.textContent = `μ_n = ${muN.toFixed(2)} | σ_n = ${sN.toFixed(2)} | 95% CI [${ciLo.toFixed(2)}, ${ciHi.toFixed(2)}]`;

    const eqKey = `${normS0}|${normXbar}|${normN}`;
    if (eqKey !== normEqKey) {
      normEqKey = eqKey;
      normEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Precision</span>${renderInlineMath(`\\tau_n = \\hl{prior-precision}{blue}{\\tau_0} + \\hl{data-precision}{amber}{\\tau_{\\mathrm{data}}} = \\hl{prior-precision}{blue}{${tau0.toFixed(2)}} + \\hl{data-precision}{amber}{${tauData.toFixed(2)}} = \\mathbf{${tauN.toFixed(2)}}`, false)} &nbsp;(${renderInlineMath(`\\sigma_n = ${sN.toFixed(3)}`, false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Fulcrum</span>${renderInlineMath(`\\hl{posterior-fulcrum}{teal}{\\mu_n} = \\hl{prior-precision}{blue}{${(1 - wData).toFixed(2)}}\\,(0) + \\hl{data-precision}{amber}{${wData.toFixed(2)}}\\,(${normXbar.toFixed(1)}) = \\mathbf{${muN.toFixed(2)}}`, false)}, &nbsp;95% CI ${renderInlineMath(`[${ciLo.toFixed(2)},\\, ${ciHi.toFixed(2)}]`, false)}</div>`;
    }
  }

  normPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      normS0 = Number(btn.dataset.s0 ?? 1.2);
      normXbar = Number(btn.dataset.x ?? 3.0);
      normN = Number(btn.dataset.n ?? 4);
      slNormS0.value = normS0.toFixed(1);
      slNormXbar.value = normXbar.toFixed(1);
      slNormN.value = String(normN);
      drawNormal();
    });
  });

  slNormS0.addEventListener('input', () => {
    normS0 = Number(slNormS0.value);
    drawNormal();
  });
  slNormXbar.addEventListener('input', () => {
    normXbar = Number(slNormXbar.value);
    drawNormal();
  });
  slNormN.addEventListener('input', () => {
    normN = Number(slNormN.value);
    drawNormal();
  });

  // =========================================================================
  // Stage 03 — Jaynes' 1/σ Scale-Invariance Prior vs. Flat-Prior Warp
  // =========================================================================
  const invCanvas = q<HTMLCanvasElement>('#canvas-invariance');
  const invModeBtns = qa<HTMLButtonElement>('.inv-mode');
  const slInvMax = q<HTMLInputElement>('#sl-inv-max');
  const slInvC = q<HTMLInputElement>('#sl-inv-c');
  const ctrlInvC = q<HTMLElement>('#ctrl-inv-c');
  const valInvMax = q<HTMLElement>('#val-inv-max');
  const valInvC = q<HTMLElement>('#val-inv-c');
  const invReadout = q<HTMLElement>('#inv-readout');
  const invEq = q<HTMLElement>('#inv-eq');

  let invMode: 'log' | 'var' | 'rescale' = 'log';
  let sigmaMax = 4.0;
  let scaleC = 1.0;
  let invEqKey = '';

  function syncInvControls() {
    const isRescale = invMode === 'rescale';
    slInvC.disabled = !isRescale;
    ctrlInvC.style.opacity = isRescale ? '1' : '0.45';
    invModeBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === invMode ? 'true' : 'false'));
  }

  function buildOctaves(maxS: number): Array<[number, number]> {
    const out: Array<[number, number]> = [];
    let a = SIGMA_MIN;
    while (a < maxS - 1e-6) {
      const b = Math.min(a * 2, maxS);
      out.push([a, b]);
      a = b;
    }
    return out;
  }

  function drawInvariance() {
    syncInvControls();
    const logRange = Math.log(sigmaMax / SIGMA_MIN);
    const linRange = sigmaMax - SIGMA_MIN;
    const octaves = buildOctaves(sigmaMax);

    const rectW = Math.max(260, Math.floor(invCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 510 : 325;
    syncCanvasHeight(invCanvas, cssH);
    const { ctx, w, h } = fitCanvas(invCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.48, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 54, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 54) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    // --- Left panel: Original sigma axis ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Original σ ∈ [0.25, ${sigmaMax.toFixed(1)}] (doubling octaves)`, leftBox.x, leftBox.y - 22);

    const pJ = (s: number) => 1 / (s * logRange);
    const pF = 1 / linRange;
    const maxLS = Math.max(pJ(SIGMA_MIN), pF * 2.2) * 1.1;
    const toLX = (s: number) => leftBox.x + (s / sigmaMax) * leftBox.w;
    const toLY = (d: number) => leftBox.y + leftBox.h - (d / maxLS) * leftBox.h;

    const invHlActive = activeHl !== null && INV_HLS.has(activeHl);
    const hlScale = activeHl === 'scale-prior';
    const hlJac = activeHl === 'jacobian-factor';
    const jaynesAlpha = invHlActive && !hlScale ? 0.3 : 1;
    const flatAlpha = invHlActive && !hlJac ? 0.3 : 1;

    // Alternating octave bands
    octaves.forEach(([a, b], idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = rgba(T.surface, 0.9);
        ctx.fillRect(toLX(a), leftBox.y, toLX(b) - toLX(a), leftBox.h);
      }
      ctx.strokeStyle = rgba(T.border, 0.55);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(toLX(b), leftBox.y);
      ctx.lineTo(toLX(b), leftBox.y + leftBox.h);
      ctx.stroke();

      // Label top-octave probabilities cleanly inside wide bands
      const bandW = toLX(b) - toLX(a);
      if (bandW > 52) {
        const jPct = ((Math.log(b / a) / logRange) * 100).toFixed(0);
        const fPct = (((b - a) / linRange) * 100).toFixed(0);
        ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = rgba(T.teal, 0.95);
        ctx.fillText(`${jPct}%`, (toLX(a) + toLX(b)) / 2, leftBox.y + 8);
        ctx.fillStyle = rgba(T.amber, 0.95);
        ctx.fillText(`(${fPct}%)`, (toLX(a) + toLX(b)) / 2, leftBox.y + 22);
      }
    });

    // Jaynes 1/sigma curve
    ctx.fillStyle = rgba(T.teal, (hlScale ? 0.26 : 0.16) * jaynesAlpha);
    ctx.beginPath();
    ctx.moveTo(toLX(SIGMA_MIN), toLY(0));
    for (let i = 0; i <= 140; i++) {
      const s = SIGMA_MIN + (i / 140) * (sigmaMax - SIGMA_MIN);
      ctx.lineTo(toLX(s), toLY(pJ(s)));
    }
    ctx.lineTo(toLX(sigmaMax), toLY(0));
    ctx.closePath();
    ctx.fill();

    if (hlScale) {
      ctx.strokeStyle = rgba(T.teal, T.dark ? 0.38 : 0.26);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const s = SIGMA_MIN + (i / 140) * (sigmaMax - SIGMA_MIN);
        const px = toLX(s);
        const py = toLY(pJ(s));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, 0.98 * jaynesAlpha);
    ctx.lineWidth = hlScale ? 3.3 : 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const s = SIGMA_MIN + (i / 140) * (sigmaMax - SIGMA_MIN);
      const px = toLX(s);
      const py = toLY(pJ(s));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Flat prior curve (amber dashed)
    ctx.save();
    if (hlJac) {
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.38 : 0.26);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(toLX(SIGMA_MIN), toLY(pF));
      ctx.lineTo(toLX(sigmaMax), toLY(pF));
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.96 * flatAlpha);
    ctx.lineWidth = hlJac ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(toLX(SIGMA_MIN), toLY(pF));
    ctx.lineTo(toLX(sigmaMax), toLY(pF));
    ctx.stroke();
    ctx.restore();

    // Bottom axis ticks
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftBox.x, leftBox.y + leftBox.h);
    ctx.lineTo(leftBox.x + leftBox.w, leftBox.y + leftBox.h);
    ctx.stroke();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    const lTicks = [0.25, 1, 2, sigmaMax].filter((v, i, arr) => v <= sigmaMax + 1e-6 && arr.indexOf(v) === i);
    lTicks.forEach((sv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === lTicks.length - 1 ? 'right' : 'center';
      ctx.fillText(sv === 0.25 ? '.25' : sv.toFixed(sv % 1 === 0 ? 0 : 1), toLX(sv), leftBox.y + leftBox.h + 6);
    });

    // --- Right panel: Mode-specific reparameterized or rescaled view ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    if (invMode === 'log') {
      ctx.fillText('Log-scale φ = log σ (1/σ is flat!)', rightBox.x, rightBox.y - 22);
      const phiLo = Math.log(SIGMA_MIN);
      const phiHi = Math.log(sigmaMax);
      const dPhiJ = 1 / logRange;
      const dPhiFMax = sigmaMax / linRange;
      const maxRY = Math.max(dPhiJ, dPhiFMax) * 1.15;

      const toRX = (phi: number) => rightBox.x + ((phi - phiLo) / (phiHi - phiLo)) * rightBox.w;
      const toRY = (d: number) => rightBox.y + rightBox.h - (d / maxRY) * rightBox.h;

      octaves.forEach(([a, b], idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = rgba(T.surface, 0.9);
          ctx.fillRect(toRX(Math.log(a)), rightBox.y, toRX(Math.log(b)) - toRX(Math.log(a)), rightBox.h);
        }
      });

      // Jaynes flat rectangle
      ctx.fillStyle = rgba(T.teal, (hlScale ? 0.28 : 0.16) * jaynesAlpha);
      ctx.fillRect(rightBox.x, toRY(dPhiJ), rightBox.w, rightBox.y + rightBox.h - toRY(dPhiJ));
      if (hlScale) {
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.38 : 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(rightBox.x, toRY(dPhiJ));
        ctx.lineTo(rightBox.x + rightBox.w, toRY(dPhiJ));
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, 0.98 * jaynesAlpha);
      ctx.lineWidth = hlScale ? 3.3 : 2.4;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, toRY(dPhiJ));
      ctx.lineTo(rightBox.x + rightBox.w, toRY(dPhiJ));
      ctx.stroke();

      // Flat-in-sigma warped into exp(phi)
      ctx.save();
      if (hlJac) {
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.38 : 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const phi = phiLo + (i / 140) * (phiHi - phiLo);
          const d = Math.exp(phi) / linRange;
          const px = toRX(phi);
          const py = toRY(d);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, 0.96 * flatAlpha);
      ctx.lineWidth = hlJac ? 3.2 : 2.1;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const phi = phiLo + (i / 140) * (phiHi - phiLo);
        const d = Math.exp(phi) / linRange;
        const px = toRX(phi);
        const py = toRY(d);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('1/σ → flat!', rightBox.x + 6, toRY(dPhiJ) - 4);
      ctx.fillStyle = rgba(T.amber, 0.98);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('flat σ → e^φ!', rightBox.x + rightBox.w - 4, rightBox.y + 8);

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(phiLo.toFixed(1), rightBox.x, rightBox.y + rightBox.h + 6);
      ctx.textAlign = 'center';
      ctx.fillText('0.0', toRX(0), rightBox.y + rightBox.h + 6);
      ctx.textAlign = 'right';
      ctx.fillText(phiHi.toFixed(1), rightBox.x + rightBox.w, rightBox.y + rightBox.h + 6);
    } else if (invMode === 'var') {
      ctx.fillText('Variance v = σ² (1/σ stays ∝ 1/v!)', rightBox.x, rightBox.y - 22);
      const vLo = SIGMA_MIN * SIGMA_MIN;
      const vHi = sigmaMax * sigmaMax;
      const pvJ = (v: number) => 1 / (2 * v * logRange);
      const pvF = (v: number) => 1 / (2 * Math.sqrt(v) * linRange);
      // Cap plot scale at v = 0.25 so curves read clearly instead of hugging zero
      const maxRY = Math.max(pvJ(0.25), pvF(0.25)) * 1.15;

      const toRX = (v: number) => rightBox.x + ((v - vLo) / (vHi - vLo)) * rightBox.w;
      const toRY = (d: number) => rightBox.y + rightBox.h - (clamp(d, 0, maxRY) / maxRY) * rightBox.h;

      // Jaynes 1/v curve
      if (hlScale) {
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.38 : 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 160; i++) {
          const v = vLo + (i / 160) * (vHi - vLo);
          const px = toRX(v);
          const py = toRY(pvJ(v));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, 0.98 * jaynesAlpha);
      ctx.lineWidth = hlScale ? 3.3 : 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const v = vLo + (i / 160) * (vHi - vLo);
        const px = toRX(v);
        const py = toRY(pvJ(v));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Flat-in-sigma warped into 1/(2 sqrt(v))
      ctx.save();
      if (hlJac) {
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.38 : 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 160; i++) {
          const v = vLo + (i / 160) * (vHi - vLo);
          const px = toRX(v);
          const py = toRY(pvF(v));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, 0.96 * flatAlpha);
      ctx.lineWidth = hlJac ? 3.2 : 2.1;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const v = vLo + (i / 160) * (vHi - vLo);
        const px = toRX(v);
        const py = toRY(pvF(v));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('p(v) ∝ 1/v (same law)', rightBox.x + rightBox.w - 4, rightBox.y + 10);
      ctx.fillStyle = rgba(T.amber, 0.98);
      ctx.fillText('flat σ → 1/√v', rightBox.x + rightBox.w - 4, rightBox.y + 26);

      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(vLo.toFixed(2), rightBox.x, rightBox.y + rightBox.h + 6);
      ctx.textAlign = 'center';
      ctx.fillText((vHi / 2).toFixed(1), toRX(vHi / 2), rightBox.y + rightBox.h + 6);
      ctx.textAlign = 'right';
      ctx.fillText(vHi.toFixed(0), rightBox.x + rightBox.w, rightBox.y + rightBox.h + 6);
    } else {
      ctx.fillText(`Unit rescale c=${scaleC.toFixed(1)}×: octave mass`, rightBox.x, rightBox.y - 22);
      // Compare full doubling octaves scaled by c: Jaynes stays invariant; fixed [1,2] window shifts under Flat
      const cMin = SIGMA_MIN * scaleC;
      const cMax = sigmaMax * scaleC;
      const cLog = Math.log(cMax / cMin);
      const cLin = cMax - cMin;
      const nBars = octaves.length;
      const slotW = rightBox.w / nBars;
      const bw = Math.min(24, slotW * 0.34);

      const jMasses = octaves.map(([a, b]) => Math.log((b * scaleC) / (a * scaleC)) / cLog);
      // Fixed-width window of 1.0 unit shifted against rescaled range
      const fMasses = octaves.map(([a, b]) => {
        const lo = Math.max(cMin, Math.min(a, cMax));
        const hi = Math.max(cMin, Math.min(b, cMax));
        return Math.max(0, (hi - lo) / cLin);
      });
      const maxM = Math.max(0.65, ...jMasses, ...fMasses) * 1.15;
      const toRY = (m: number) => rightBox.y + rightBox.h - (m / maxM) * rightBox.h;

      octaves.forEach(([a, b], idx) => {
        const cx = rightBox.x + (idx + 0.5) * slotW;
        const jH = rightBox.y + rightBox.h - toRY(jMasses[idx]);
        const fH = rightBox.y + rightBox.h - toRY(fMasses[idx]);

        if (hlScale) {
          ctx.strokeStyle = rgba(T.teal, T.dark ? 0.42 : 0.3);
          ctx.lineWidth = 5;
          ctx.strokeRect(cx - bw - 2, toRY(jMasses[idx]), bw, jH);
        }
        ctx.fillStyle = rgba(T.teal, (hlScale ? 0.98 : 0.82) * jaynesAlpha);
        ctx.fillRect(cx - bw - 2, toRY(jMasses[idx]), bw, jH);
        if (hlJac) {
          ctx.strokeStyle = rgba(T.amber, T.dark ? 0.42 : 0.3);
          ctx.lineWidth = 5;
          ctx.strokeRect(cx + 2, toRY(fMasses[idx]), bw, fH);
        }
        ctx.fillStyle = rgba(T.amber, (hlJac ? 0.98 : 0.82) * flatAlpha);
        ctx.fillRect(cx + 2, toRY(fMasses[idx]), bw, fH);

        ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = rgba(T.teal, 0.98);
        ctx.fillText(`${Math.round(jMasses[idx] * 100)}%`, cx - bw / 2 - 2, toRY(jMasses[idx]) - 3);
        ctx.fillStyle = rgba(T.amber, 0.98);
        ctx.fillText(`${Math.round(fMasses[idx] * 100)}%`, cx + bw / 2 + 2, toRY(fMasses[idx]) - 3);

        ctx.fillStyle = rgba(T.muted, 0.9);
        ctx.textBaseline = 'top';
        ctx.fillText(`${a < 1 ? a.toFixed(2) : a.toFixed(0)}–${b < 1 ? b.toFixed(2) : b.toFixed(0)}`, cx, rightBox.y + rightBox.h + 6);
      });
    }

    // Common right baseline
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, rightBox.y + rightBox.h);
    ctx.lineTo(rightBox.x + rightBox.w, rightBox.y + rightBox.h);
    ctx.stroke();

    const firstOctJ = (Math.log(2) / logRange) * 100;
    const firstOctF = (0.25 / linRange) * 100;
    const lastOct = octaves[octaves.length - 1];
    const lastOctF = ((lastOct[1] - lastOct[0]) / linRange) * 100;

    valInvMax.textContent = `σₘₐₓ = ${sigmaMax.toFixed(1)}`;
    valInvC.textContent = `c = ${scaleC.toFixed(1)}×`;
    invReadout.textContent = `Bottom octave [0.25, 0.5]: 1/σ = ${firstOctJ.toFixed(1)}% vs Flat = ${firstOctF.toFixed(1)}% | Top octave Flat = ${lastOctF.toFixed(1)}%`;

    const eqKey = `${invMode}|${sigmaMax.toFixed(1)}|${scaleC.toFixed(1)}`;
    if (eqKey !== invEqKey) {
      invEqKey = eqKey;
      const modeLine =
        invMode === 'log'
          ? `p(\\phi) = p_\\Sigma(e^\\phi)\\,\\hl{jacobian-factor}{amber}{e^\\phi} \\implies \\hl{scale-prior}{teal}{1/\\sigma} \\mapsto \\mathbf{\\text{const}},\\quad \\text{flat }\\sigma \\mapsto \\hl{jacobian-factor}{amber}{e^\\phi}`
          : invMode === 'var'
            ? `p(v) = p_\\Sigma(\\sqrt{v})\\,\\hl{jacobian-factor}{amber}{\\tfrac{1}{2\\sqrt{v}}} \\implies \\hl{scale-prior}{teal}{1/\\sigma} \\mapsto \\mathbf{1/v},\\quad \\text{flat }\\sigma \\mapsto \\hl{jacobian-factor}{amber}{1/\\sqrt{v}}`
            : `p(\\sigma') = p_\\Sigma(\\sigma'/c)\\hl{jacobian-factor}{amber}{/c} \\implies \\hl{scale-prior}{teal}{\\mathbf{1/\\sigma}} \\text{ keeps equal octave mass under } c=${scaleC.toFixed(1)}`;
      invEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Jacobian</span>${renderInlineMath(modeLine, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Octaves</span>Jaynes ${renderInlineMath(`${firstOctJ.toFixed(1)}\\%`)} per doubling vs. Flat ${renderInlineMath(`${firstOctF.toFixed(1)}\\%`)} bottom / ${renderInlineMath(`${lastOctF.toFixed(1)}\\%`)} top</div>`;
    }
  }

  invModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      invMode = m === 'var' || m === 'rescale' ? m : 'log';
      drawInvariance();
    });
  });

  slInvMax.addEventListener('input', () => {
    sigmaMax = Number(slInvMax.value);
    drawInvariance();
  });
  slInvC.addEventListener('input', () => {
    scaleC = Number(slInvC.value);
    drawInvariance();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-beta-prior').style.borderColor = rgba(T.blue, 0.92);
    q('#sw-beta-lik').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-beta-post').style.background = rgba(T.teal, 0.85);
    q('#sw-beta-alt').style.borderColor = rgba(T.purple, 0.9);
    q('#sw-norm-prior').style.borderColor = rgba(T.blue, 0.92);
    q('#sw-norm-lik').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-norm-post').style.background = rgba(T.teal, 0.85);
    q('#sw-inv-jaynes').style.background = rgba(T.teal, 0.85);
    q('#sw-inv-flat').style.borderColor = rgba(T.amber, 0.95);
  }

  function redrawAll() {
    syncSwatches();
    drawBeta();
    drawNormal();
    drawInvariance();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawBeta();
    drawNormal();
    drawInvariance();
  });
  let lastW = Math.max(260, Math.floor(betaCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([betaCanvas, normCanvas, invCanvas], () => {
    const nextW = Math.max(260, Math.floor(betaCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    stopPlay();
    offMathHl();
    offTheme();
    offResize();
  };
}
