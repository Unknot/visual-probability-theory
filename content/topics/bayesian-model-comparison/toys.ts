import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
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
  'h0-pred': {
    label: 'Fair Coin Predictive P(k | H₀)',
    tip: 'Binomial budget concentrated tightly near $k = N/2$; it wins whenever observed counts fall near $50/50$.',
    color: 'blue',
  },
  'h1-pred': {
    label: 'Bent Coin Predictive P(k | H₁)',
    tip: 'Beta-Binomial marginal spread thinly over all $k = 0 \\dots N$; flat $1/(N+1)$ when $\\mathrm{Beta}(1,1)$ is used.',
    color: 'amber',
  },
  'bf-db': {
    label: 'Bayes Factor (dB)',
    tip: 'Log evidence ratio $10\\log_{10}(\\mathbb{P}(k \\mid H_1)/\\mathbb{P}(k \\mid H_0))$: negative favors fair $H_0$, positive favors bent $H_1$.',
    color: 'teal',
  },
  'best-fit': {
    label: 'Best-Fit Likelihood Gain',
    tip: 'How much higher the flexible model climbs at $\\theta_{\\mathrm{post}}$ relative to the rigid null $\\theta = 0$.',
    color: 'blue',
  },
  'occam-vol': {
    label: 'Occam Shrinkage Factor',
    tip: 'Automatic volume penalty $\\sigma_{\\mathrm{post}}/\\sigma_0 < 1$: wider priors pay a steeper log-evidence tax for hedging over unused space.',
    color: 'crimson',
  },
  'exact-int': {
    label: 'Exact Evidence Integral',
    tip: 'True total area $Z_{\\mathrm{exact}} = \\int \\tilde{p}(\\theta)\\,d\\theta$, capturing skewness, heavy tails, and distant secondary modes.',
    color: 'teal',
  },
  'laplace-bell': {
    label: 'Laplace Gaussian Fit',
    tip: 'Single Gaussian matched to height $\\tilde{p}(\\theta^*)$ and curvature $A = -(\\log\\tilde{p})^{\\prime\\prime}(\\theta^*)$; blind to other modes.',
    color: 'amber',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'bmc-q1':
    'At $k = 5, N = 10$, the fair coin predicts $0.246$ while the flat bent coin predicts $1/11 = 0.091$, so $\\mathrm{BF}_{10} = 0.37$ ($-4.3\\text{ dB}$)—fairness beats flexibility by nearly 3-to-1.',
  'bmc-q2':
    'Expanding $\\sigma_0$ spreads the prior budget across a wider empty interval, making the Occam factor $\\sigma_{\\mathrm{post}}/\\sigma_0$ much smaller and depressing net evidence $\\log\\mathbb{P}(D \\mid H_1)$.',
  'bmc-q3':
    'Laplace only inspects curvature right at $\\theta^*$; any secondary mode across a valley contributes zero to $Z_{\\mathrm{Lap}}$ while holding large real mass in $Z_{\\mathrm{exact}}$.',
};

const BENT_PRESETS: Record<string, { n: number; k: number; a: number }> = {
  fair: { n: 10, k: 5, a: 1.0 },
  border: { n: 250, k: 140, a: 1.0 },
  bent: { n: 250, k: 155, a: 1.0 },
};

const OCC_PRESETS: Record<string, { s0: number; sd: number; th: number }> = {
  cal: { s0: 1.5, sd: 0.45, th: 1.1 },
  wide: { s0: 8.0, sd: 0.45, th: 1.1 },
  miss: { s0: 0.6, sd: 0.45, th: 1.8 },
};

type LapMode = 'clean' | 'skew' | 'bimodal';

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  let x = p[0];
  const zm = z - 1;
  for (let i = 1; i < g + 2; i++) x += p[i] / (zm + i);
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function logBeta(a: number, b: number): number {
  return logGamma(a) + logGamma(b) - logGamma(a + b);
}

function logChoose(n: number, k: number): number {
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-bent-h0').style.background = rgba(T.blue, 0.92);
    q('#sw-bent-h1').style.background = rgba(T.amber, 0.92);
    q('#sw-bent-bf').style.background = rgba(T.teal, 0.92);
    q('#sw-occ-fit').style.background = rgba(T.blue, 0.92);
    q('#sw-occ-vol').style.background = rgba(T.crimson, 0.9);
    q('#sw-lap-ex').style.background = rgba(T.teal, 0.9);
    q('#sw-lap-lp').style.background = rgba(T.amber, 0.92);
  }

  // =========================================================================
  // Stage 01 — MacKay's Bent Coin
  // =========================================================================
  const bentCanvas = q<HTMLCanvasElement>('#canvas-bent');
  const bentPresetBtns = qa<HTMLButtonElement>('.bent-preset');
  const slBentN = q<HTMLInputElement>('#sl-bent-n');
  const slBentK = q<HTMLInputElement>('#sl-bent-k');
  const slBentA = q<HTMLInputElement>('#sl-bent-a');
  const valBentN = q('#val-bent-n');
  const valBentK = q('#val-bent-k');
  const valBentA = q('#val-bent-a');
  const bentReadout = q('#bent-readout');
  const bentEq = q('#bent-eq');

  let bentN = 10;
  let bentK = 5;
  let bentA = 1.0;

  function drawBent() {
    const rectW = Math.max(260, Math.floor(bentCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(bentCanvas, cssH);
    const { ctx, w, h } = fitCanvas(bentCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    bentK = clamp(bentK, 0, bentN);
    slBentK.max = String(bentN);
    slBentK.value = String(bentK);

    const hl0 = activeHl === 'h0-pred';
    const hl1 = activeHl === 'h1-pred';
    const hlBf = activeHl === 'bf-db';

    const p0s: number[] = [];
    const p1s: number[] = [];
    const dbs: number[] = [];
    let maxP = 1e-6;
    const lba = logBeta(bentA, bentA);
    for (let k = 0; k <= bentN; k++) {
      const lc = logChoose(bentN, k);
      const lp0 = lc - bentN * Math.log(2);
      const lp1 = lc + logBeta(k + bentA, bentN - k + bentA) - lba;
      const p0 = Math.exp(lp0);
      const p1 = Math.exp(lp1);
      p0s.push(p0);
      p1s.push(p1);
      dbs.push((10 * (lp1 - lp0)) / Math.log(10));
      if (p0 > maxP) maxP = p0;
      if (p1 > maxP) maxP = p1;
    }

    const padL = 40;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 44) * 0.52), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 44, y: padT, w: w - (lBox.x + lBox.w + 44) - padR, h: h - padT - padB };

    // Left: predictive distributions P(k | H0) vs P(k | H1)
    const yCeil = maxP * 1.15;
    const toLX = (k: number) => lBox.x + (k / Math.max(1, bentN)) * lBox.w;
    const toLY = (p: number) => lBox.y + lBox.h - clamp(p / yCeil, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Predictive Mass P(k | H)  (N=${bentN})`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Fill H0
    ctx.beginPath();
    ctx.moveTo(toLX(0), lBox.y + lBox.h);
    for (let k = 0; k <= bentN; k++) ctx.lineTo(toLX(k), toLY(p0s[k]));
    ctx.lineTo(toLX(bentN), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, hl0 ? 0.34 : 0.16);
    ctx.fill();

    // Stroke H0
    ctx.beginPath();
    for (let k = 0; k <= bentN; k++) {
      if (k === 0) ctx.moveTo(toLX(k), toLY(p0s[k]));
      else ctx.lineTo(toLX(k), toLY(p0s[k]));
    }
    ctx.strokeStyle = rgba(T.blue, hl1 ? 0.4 : 0.96);
    ctx.lineWidth = hl0 ? 3.2 : 2.1;
    ctx.stroke();

    // Stroke H1
    ctx.beginPath();
    for (let k = 0; k <= bentN; k++) {
      if (k === 0) ctx.moveTo(toLX(k), toLY(p1s[k]));
      else ctx.lineTo(toLX(k), toLY(p1s[k]));
    }
    ctx.strokeStyle = rgba(T.amber, hl0 ? 0.4 : 0.96);
    ctx.lineWidth = hl1 ? 3.2 : 2.3;
    ctx.stroke();

    // Vertical marker at observed k
    const kx = toLX(bentK);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.9);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(kx, lBox.y);
    ctx.lineTo(kx, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(kx, toLY(p0s[bentK]), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(kx, toLY(p1s[bentK]), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fill();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, Math.round(bentN / 2), bentN].forEach((kt) => ctx.fillText(String(kt), toLX(kt), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', lBox.x - 6, lBox.y + lBox.h);
    ctx.fillText(yCeil.toFixed(2), lBox.x - 6, lBox.y + 6);

    // Right: Bayes factor E_dB(k) clamped to [-15, 25]
    const dbMin = -14;
    const dbMax = 24;
    const toRX = (k: number) => rBox.x + (k / Math.max(1, bentN)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - ((clamp(d, dbMin, dbMax) - dbMin) / (dbMax - dbMin)) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Bayes Factor E_dB(k) (>0 favors Bent)', rBox.x, rBox.y - 22);

    // Shaded fairness band (< 0 dB)
    ctx.fillStyle = rgba(T.blue, 0.08);
    ctx.fillRect(rBox.x, toRY(0), rBox.w, rBox.y + rBox.h - toRY(0));

    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, toRY(0));
    ctx.lineTo(rBox.x + rBox.w, toRY(0));
    ctx.moveTo(rBox.x, rBox.y);
    ctx.lineTo(rBox.x, rBox.y + rBox.h);
    ctx.stroke();

    ctx.beginPath();
    for (let k = 0; k <= bentN; k++) {
      const px = toRX(k);
      const py = toRY(dbs[k]);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, 0.96);
    ctx.lineWidth = hlBf ? 3.2 : 2.3;
    ctx.stroke();

    const curDb = dbs[bentK];
    const bfVal = Math.pow(10, curDb / 10);
    ctx.beginPath();
    ctx.arc(toRX(bentK), toRY(curDb), 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(curDb >= 0 ? T.amber : T.blue, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(curDb >= 0 ? T.amber : T.blue, 1);
    ctx.textAlign = bentK > bentN * 0.65 ? 'right' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `${curDb >= 0 ? '+' : '\u2212'}${Math.abs(curDb).toFixed(1)} dB`,
      bentK > bentN * 0.65 ? toRX(bentK) - 7 : toRX(bentK) + 7,
      Math.max(rBox.y + 16, toRY(curDb) - 6),
    );

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, Math.round(bentN / 2), bentN].forEach((kt) => ctx.fillText(String(kt), toRX(kt), rBox.y + rBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', rBox.x - 6, toRY(0));
    ctx.fillText('+20', rBox.x - 6, toRY(20));
    ctx.fillText('−10', rBox.x - 6, toRY(-10));

    valBentN.textContent = `N = ${bentN}`;
    valBentK.textContent = `k = ${bentK}`;
    valBentA.textContent = `a = ${bentA.toFixed(1)}`;
    const winner = curDb >= 0 ? 'Bent H₁' : 'Fair H₀';
    bentReadout.textContent = `${winner} | BF₁₀ = ${bfVal >= 100 ? bfVal.toExponential(1) : bfVal.toFixed(2)} (${curDb >= 0 ? '+' : '−'}${Math.abs(curDb).toFixed(1)} dB)`;
    bentEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Evidence</span>` +
      renderInlineMath(
        `\\hl{h0-pred}{blue}{\\mathbb{P}(${bentK} \\mid H_0) = ${p0s[bentK].toFixed(4)}}, \\qquad \\hl{h1-pred}{amber}{\\mathbb{P}(${bentK} \\mid H_1) = ${p1s[bentK].toFixed(4)}}, \\qquad \\hl{bf-db}{teal}{E_{\\mathrm{dB}} = ${curDb >= 0 ? '+' : '-'}${Math.abs(curDb).toFixed(1)}\\text{ dB}}`,
        false,
      ) +
      `</div>`;
  }

  bentPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = BENT_PRESETS[btn.dataset.preset ?? 'fair'];
      if (!p) return;
      bentN = p.n;
      bentK = p.k;
      bentA = p.a;
      slBentN.value = String(bentN);
      slBentK.max = String(bentN);
      slBentK.value = String(bentK);
      slBentA.value = String(bentA);
      bentPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawBent();
    });
  });

  [slBentN, slBentK, slBentA].forEach((sl) => {
    sl.addEventListener('input', () => {
      bentN = Number(slBentN.value);
      bentK = clamp(Number(slBentK.value), 0, bentN);
      bentA = Number(slBentA.value);
      drawBent();
    });
  });

  // =========================================================================
  // Stage 02 — MacKay's Occam Factor Decomposition
  // =========================================================================
  const occCanvas = q<HTMLCanvasElement>('#canvas-occam');
  const occPresetBtns = qa<HTMLButtonElement>('.occ-preset');
  const slOccS0 = q<HTMLInputElement>('#sl-occ-s0');
  const slOccSd = q<HTMLInputElement>('#sl-occ-sd');
  const slOccTh = q<HTMLInputElement>('#sl-occ-th');
  const valOccS0 = q('#val-occ-s0');
  const valOccSd = q('#val-occ-sd');
  const valOccTh = q('#val-occ-th');
  const occReadout = q('#occ-readout');
  const occEq = q('#occ-eq');

  let occS0 = 1.5;
  let occSd = 0.45;
  let occTh = 1.1;

  function drawOcc() {
    const rectW = Math.max(260, Math.floor(occCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(occCanvas, cssH);
    const { ctx, w, h } = fitCanvas(occCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlFit = activeHl === 'best-fit';
    const hlVol = activeHl === 'occam-vol';

    const sPost = 1 / Math.sqrt(1 / (occS0 * occS0) + 1 / (occSd * occSd));
    const thPost = occTh * ((sPost * sPost) / (occSd * occSd));
    const logEv0 = Math.log(Math.max(1e-30, normalPdf(occTh, 0, occSd)));
    const logEv1 = Math.log(Math.max(1e-30, normalPdf(occTh, 0, Math.hypot(occS0, occSd))));
    const logFit = Math.log(Math.max(1e-30, normalPdf(occTh, thPost, occSd)));
    const fitGain = logFit - logEv0;
    const occTax = logEv1 - logFit; // strictly negative penalty
    const logBf = logEv1 - logEv0;
    const dbBf = (10 * logBf) / Math.log(10);

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 44) * 0.54), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 44, y: padT, w: w - (lBox.x + lBox.w + 44) - padR, h: h - padT - padB };

    // Left: Prior vs posterior curves
    const lim = Math.max(4.5, occS0 * 1.4, occTh + 2.0);
    const yPeak = normalPdf(0, 0, sPost) * 1.15;
    const toLX = (x: number) => lBox.x + ((x + lim) / (2 * lim)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h - clamp(y / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Prior (σ₀=${occS0.toFixed(1)}) → Posterior (σ=${sPost.toFixed(2)})`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Prior curve (dashed crimson)
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const x = -lim + (i / 140) * (2 * lim);
      const px = toLX(x);
      const py = toLY(normalPdf(x, 0, occS0));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.crimson, hlFit ? 0.38 : 0.92);
    ctx.lineWidth = hlVol ? 3.2 : 2.1;
    ctx.stroke();
    ctx.restore();

    // Posterior fill & stroke (teal/blue)
    ctx.beginPath();
    ctx.moveTo(toLX(-lim), lBox.y + lBox.h);
    for (let i = 0; i <= 140; i++) {
      const x = -lim + (i / 140) * (2 * lim);
      ctx.lineTo(toLX(x), toLY(normalPdf(x, thPost, sPost)));
    }
    ctx.lineTo(toLX(lim), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, hlFit ? 0.32 : 0.16);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const x = -lim + (i / 140) * (2 * lim);
      const px = toLX(x);
      const py = toLY(normalPdf(x, thPost, sPost));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, hlVol ? 0.42 : 0.96);
    ctx.lineWidth = hlFit ? 3.2 : 2.3;
    ctx.stroke();

    // Right: Log-BF10 decomposition bars (Fit Gain + Occam Tax = Net)
    const maxAbs = Math.max(2.5, Math.abs(fitGain), Math.abs(occTax), Math.abs(logBf)) * 1.25;
    const toRY = (v: number) => rBox.y + rBox.h / 2 - (v / maxAbs) * (rBox.h * 0.44);
    const yZero = toRY(0);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('log BF₁₀ = Fit Gain + Occam Tax', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, yZero);
    ctx.lineTo(rBox.x + rBox.w, yZero);
    ctx.stroke();

    const cols = [
      { lbl: 'Fit Gain', val: fitGain, col: T.blue, hi: hlFit },
      { lbl: 'Occam Tax', val: occTax, col: T.crimson, hi: hlVol },
      { lbl: 'Net BF₁₀', val: logBf, col: logBf >= 0 ? T.teal : T.amber, hi: false },
    ];
    const bw = Math.min(54, rBox.w * 0.22);
    cols.forEach((c, idx) => {
      const cx = rBox.x + ((idx + 0.5) / cols.length) * rBox.w;
      const top = Math.min(yZero, toRY(c.val));
      const bh = Math.max(2, Math.abs(toRY(c.val) - yZero));
      ctx.fillStyle = rgba(c.col, c.hi ? 0.98 : 0.78);
      ctx.fillRect(cx - bw / 2, top, bw, bh);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(c.col, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = c.val >= 0 ? 'bottom' : 'top';
      ctx.fillText(`${c.val >= 0 ? '+' : '\u2212'}${Math.abs(c.val).toFixed(2)}`, cx, c.val >= 0 ? top - 4 : top + bh + 4);

      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.textBaseline = 'top';
      ctx.fillText(c.lbl, cx, rBox.y + rBox.h + 7);
    });

    valOccS0.textContent = occS0.toFixed(1);
    valOccSd.textContent = occSd.toFixed(2);
    valOccTh.textContent = occTh.toFixed(2);
    occReadout.textContent = `Occam ratio = ${(sPost / occS0).toFixed(3)} | Net = ${dbBf >= 0 ? '+' : '−'}${Math.abs(dbBf).toFixed(1)} dB`;
    occEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Nats</span>` +
      renderInlineMath(
        `\\hl{best-fit}{blue}{+${fitGain.toFixed(2)}} + \\hl{occam-vol}{crimson}{(${occTax.toFixed(2)})} = \\mathbf{${logBf >= 0 ? '+' : ''}${logBf.toFixed(2)}\\text{ nats}} \\;(${dbBf >= 0 ? '+' : '-'}${Math.abs(dbBf).toFixed(1)}\\text{ dB})`,
        false,
      ) +
      `</div>`;
  }

  occPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = OCC_PRESETS[btn.dataset.preset ?? 'cal'];
      if (!p) return;
      occS0 = p.s0;
      occSd = p.sd;
      occTh = p.th;
      slOccS0.value = String(occS0);
      slOccSd.value = String(occSd);
      slOccTh.value = String(occTh);
      occPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawOcc();
    });
  });

  [slOccS0, slOccSd, slOccTh].forEach((sl) => {
    sl.addEventListener('input', () => {
      occS0 = Number(slOccS0.value);
      occSd = Number(slOccSd.value);
      occTh = Number(slOccTh.value);
      drawOcc();
    });
  });

  // =========================================================================
  // Stage 03 — Laplace Approximation
  // =========================================================================
  const lapCanvas = q<HTMLCanvasElement>('#canvas-laplace');
  const lapPresetBtns = qa<HTMLButtonElement>('.lap-preset');
  const slLapSev = q<HTMLInputElement>('#sl-lap-sev');
  const valLapSev = q('#val-lap-sev');
  const lapReadout = q('#lap-readout');
  const lapEq = q('#lap-eq');

  let lapMode: LapMode = 'clean';
  let lapSev = 0.0;

  function lapTarget(x: number): number {
    if (lapMode === 'clean') {
      const skew = lapSev * 0.6;
      return Math.exp(-0.5 * x * x * (1 + skew * Math.tanh(x)));
    }
    if (lapMode === 'skew') {
      const u = x + 1.8;
      if (u <= 0) return 0;
      const k = 1.6 + (1 - lapSev) * 4.5;
      const peak = Math.pow(k, k) * Math.exp(-k);
      return (Math.pow(u * 2.2, k) * Math.exp(-u * 2.2)) / Math.max(peak, 1e-6);
    }
    // bimodal
    const w2 = 0.75 * lapSev;
    return Math.exp(-0.5 * Math.pow((x + 1.2) / 0.6, 2)) + w2 * Math.exp(-0.5 * Math.pow((x - 1.5) / 0.6, 2));
  }

  function drawLap() {
    const rectW = Math.max(260, Math.floor(lapCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(lapCanvas, cssH);
    const { ctx, w, h } = fitCanvas(lapCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlEx = activeHl === 'exact-int';
    const hlLp = activeHl === 'laplace-bell';

    const xMin = -3.8;
    const xMax = 3.8;
    const N = 400;
    const dx = (xMax - xMin) / (N - 1);
    const xs: number[] = [];
    const ys: number[] = [];
    let zEx = 0;
    let bestI = 0;
    let bestY = -1;
    for (let i = 0; i < N; i++) {
      const x = xMin + i * dx;
      const y = lapTarget(x);
      xs.push(x);
      ys.push(y);
      if (y > bestY) {
        bestY = y;
        bestI = i;
      }
      if (i > 0) zEx += 0.5 * (ys[i - 1] + y) * dx;
    }
    const x0 = xs[bestI];
    const hh = 0.008;
    const f0 = Math.max(1e-8, lapTarget(x0));
    const fp = Math.max(1e-8, lapTarget(x0 + hh));
    const fm = Math.max(1e-8, lapTarget(x0 - hh));
    const A = Math.max(0.05, -(Math.log(fp) - 2 * Math.log(f0) + Math.log(fm)) / (hh * hh));
    const zLap = f0 * Math.sqrt((2 * Math.PI) / A);
    const errPct = ((zLap / zEx) - 1) * 100;

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.60), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    const yPeak = Math.max(bestY, f0) * 1.18;
    const toLX = (x: number) => lBox.x + ((x - xMin) / (xMax - xMin)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h - clamp(y / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Exact Target vs. Peak-Matched Gaussian', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Exact curve fill & stroke
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), lBox.y + lBox.h);
    for (let i = 0; i < N; i++) ctx.lineTo(toLX(xs[i]), toLY(ys[i]));
    ctx.lineTo(toLX(xMax), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlEx ? 0.34 : 0.16);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      if (i === 0) ctx.moveTo(toLX(xs[i]), toLY(ys[i]));
      else ctx.lineTo(toLX(xs[i]), toLY(ys[i]));
    }
    ctx.strokeStyle = rgba(T.teal, hlLp ? 0.42 : 0.96);
    ctx.lineWidth = hlEx ? 3.2 : 2.3;
    ctx.stroke();

    // Laplace Gaussian dashed
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const yG = f0 * Math.exp(-0.5 * A * (xs[i] - x0) * (xs[i] - x0));
      if (i === 0) ctx.moveTo(toLX(xs[i]), toLY(yG));
      else ctx.lineTo(toLX(xs[i]), toLY(yG));
    }
    ctx.strokeStyle = rgba(T.amber, hlEx ? 0.42 : 0.98);
    ctx.lineWidth = hlLp ? 3.2 : 2.3;
    ctx.stroke();
    ctx.restore();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-3, -1.5, 0, 1.5, 3].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));

    // Right: Exact vs Laplace integral bars
    const zMax = Math.max(zEx, zLap) * 1.25;
    const toRY = (z: number) => rBox.y + rBox.h - clamp(z / zMax, 0, 1.02) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Integral Area Z', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    const bw = Math.min(54, rBox.w * 0.30);
    const c1 = rBox.x + rBox.w * 0.30;
    const c2 = rBox.x + rBox.w * 0.72;
    ctx.fillStyle = rgba(T.teal, hlLp ? 0.4 : 0.88);
    ctx.fillRect(c1 - bw / 2, toRY(zEx), bw, rBox.y + rBox.h - toRY(zEx));
    ctx.fillStyle = rgba(T.amber, hlEx ? 0.4 : 0.88);
    ctx.fillRect(c2 - bw / 2, toRY(zLap), bw, rBox.y + rBox.h - toRY(zLap));

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText(zEx.toFixed(2), c1, toRY(zEx) - 4);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(zLap.toFixed(2), c2, toRY(zLap) - 4);

    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.textBaseline = 'top';
    ctx.fillText('Exact', c1, rBox.y + rBox.h + 7);
    ctx.fillText('Laplace', c2, rBox.y + rBox.h + 7);

    valLapSev.textContent = lapSev.toFixed(2);
    lapReadout.textContent = `Z_exact = ${zEx.toFixed(3)} | Z_Lap = ${zLap.toFixed(3)} (${errPct >= 0 ? '+' : ''}${errPct.toFixed(1)}%)`;
    lapEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Approximation</span>` +
      renderInlineMath(
        `\\hl{exact-int}{teal}{Z_{\\mathrm{exact}} = ${zEx.toFixed(3)}} \\qquad\\text{vs.}\\qquad \\hl{laplace-bell}{amber}{Z_{\\mathrm{Lap}} = ${zLap.toFixed(3)}} \\;(${errPct >= 0 ? '+' : ''}${errPct.toFixed(1)}\\%)`,
        false,
      ) +
      `</div>`;
  }

  lapPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      lapMode = (btn.dataset.preset as LapMode) ?? 'clean';
      lapSev = lapMode === 'clean' ? 0.0 : lapMode === 'skew' ? 0.85 : 1.0;
      slLapSev.value = String(lapSev);
      lapPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawLap();
    });
  });

  slLapSev.addEventListener('input', () => {
    lapSev = Number(slLapSev.value);
    drawLap();
  });

  function drawAll() {
    drawBent();
    drawOcc();
    drawLap();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([bentCanvas, occCanvas, lapCanvas], drawAll);
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawAll();
  });

  return () => {
    offMathHl();
    offTheme();
    offResize();
  };
}
