import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'target-curve': {
    label: 'Unnormalized Target p̃(x)',
    tip: 'Darts landing beneath this teal curve are accepted as exact samples from the target distribution.',
    color: 'teal',
  },
  'envelope-roof': {
    label: 'Proposal Roof c·q(x)',
    tip: 'Scaled proposal envelope that must sit at or above $\\tilde{p}(x)$ everywhere; darts in the headroom above $\\tilde{p}$ are thrown away.',
    color: 'amber',
  },
  'accept-rate': {
    label: 'Exponential Acceptance Rate',
    tip: 'For Gaussian axes with width mismatch $\\sigma_q/\\sigma_p$, exact acceptance equals $(\\sigma_p/\\sigma_q)^D$ and collapses exponentially with $D$.',
    color: 'crimson',
  },
  'imp-weight': {
    label: 'Importance Weight wᵢ',
    tip: 'Corrects each proposal draw $x_i \\sim q(x)$ by $\\tilde{p}(x_i)/q(x_i)$; thin-tailed proposals let rare draws explode in weight.',
    color: 'purple',
  },
  'ess-ratio': {
    label: 'Effective Sample Size (ESS)',
    tip: 'Kish’s count of how many independent target draws your weighted particles equal: $N$ when uniform, collapsing toward $1$ when one particle dominates.',
    color: 'crimson',
  },
  'slice-height': {
    label: 'Vertical Slice Height y',
    tip: 'Random height drawn uniformly between $0$ and $\\tilde{p}(x_t)$, defining the horizontal superlevel set $\\{x : \\tilde{p}(x) \\ge y\\}$.',
    color: 'amber',
  },
  'slice-bracket': {
    label: 'Stepping-Out Bracket [L, R]',
    tip: 'Expands outward in steps of $w$ until both ends drop below $y$, then shrinks inward around rejected proposals until landing inside the slice.',
    color: 'purple',
  },
  'slice-hist': {
    label: 'Running Sample Histogram',
    tip: 'Every slice move produces an accepted draw whose empirical distribution converges directly to the exact normalized target $p(x)$.',
    color: 'teal',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'shd-q1':
    'The tightest Gaussian envelope scales as $c = (\\sigma_q/\\sigma_p)^D = 1.10^{50} \\approx 117.4$, so acceptance collapses to $1/c \\approx 0.85\\%$—more than 99 out of 100 darts are wasted.',
  'shd-q2':
    'With $\\bar{w}_{(1)} = 0.90$ and the remaining $999$ weights summing to $0.10$, $\\sum \\bar{w}_i^2 \\approx 0.90^2 = 0.81$, so $\\mathrm{ESS} = 1 / \\sum \\bar{w}_i^2 \\approx 1.23$ effective draws out of $1{,}000$.',
  'shd-q3':
    'Slice sampling only evaluates $\\tilde{p}(x)$ pointwise along a local horizontal slice at height $y \\sim \\mathrm{Unif}(0, \\tilde{p}(x_t))$, stepping out and shrinking $[L, R]$ automatically with no global envelope constant $c$.',
};

const REJ_PRESETS: Record<string, { ratio: number; d: number }> = {
  gentle: { ratio: 1.25, d: 1 },
  tight: { ratio: 1.1, d: 20 },
  cliff: { ratio: 1.15, d: 40 },
};

const IMP_PRESETS: Record<string, { mu: number; sq: number; n: number }> = {
  matched: { mu: 0.4, sq: 1.35, n: 120 },
  shifted: { mu: 1.6, sq: 1.0, n: 120 },
  thintail: { mu: 1.8, sq: 0.65, n: 120 },
};

type SlicePreset = 'bimodal' | 'skewed' | 'needle';

const SLC_MIN = -4.6;
const SLC_MAX = 4.6;

function sliceUnnorm(x: number, mode: SlicePreset): number {
  if (mode === 'bimodal') {
    return (
      0.65 * Math.exp(-0.5 * Math.pow((x + 1.7) / 0.65, 2)) +
      1.0 * Math.exp(-0.5 * Math.pow((x - 1.6) / 0.75, 2))
    );
  }
  if (mode === 'needle') {
    return Math.exp(-0.5 * Math.pow(x / 0.35, 2));
  }
  // skewed Gamma-like ridge shifted onto [-3, 4.6]
  const u = (x + 3.0) / 1.05;
  if (u <= 0) return 0;
  // Peak at u = 2.4 -> normalize so max is 1.0
  const peak = Math.pow(2.4, 2.4) * Math.exp(-2.4);
  return (Math.pow(u, 2.4) * Math.exp(-u)) / peak;
}

function buildNormCurve(mode: SlicePreset): { xs: number[]; ys: number[]; pdf: number[]; maxU: number } {
  const N = 320;
  const dx = (SLC_MAX - SLC_MIN) / (N - 1);
  const xs: number[] = [];
  const ys: number[] = [];
  let area = 0;
  let maxU = 1e-6;
  for (let i = 0; i < N; i++) {
    const x = SLC_MIN + i * dx;
    const y = sliceUnnorm(x, mode);
    xs.push(x);
    ys.push(y);
    if (y > maxU) maxU = y;
    if (i > 0) area += 0.5 * (ys[i - 1] + y) * dx;
  }
  const pdf = ys.map((y) => y / area);
  return { xs, ys, pdf, maxU };
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;
  const reducedMotion = prefersReducedMotion();

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-rej-target').style.background = rgba(T.teal, 0.92);
    q('#sw-rej-roof').style.background = rgba(T.amber, 0.85);
    q('#sw-rej-acc').style.background = rgba(T.crimson, 0.92);
    q('#sw-imp-target').style.background = rgba(T.teal, 0.92);
    q('#sw-imp-prop').style.background = rgba(T.amber, 0.85);
    q('#sw-imp-wt').style.background = rgba(T.purple, 0.92);
    q('#sw-imp-ess').style.background = rgba(T.crimson, 0.9);
    q('#sw-slc-y').style.background = rgba(T.amber, 0.92);
    q('#sw-slc-lr').style.background = rgba(T.purple, 0.92);
    q('#sw-slc-hist').style.background = rgba(T.teal, 0.88);
  }

  // =========================================================================
  // Stage 01 — Rejection Sampling & High-D Exponential Collapse
  // =========================================================================
  const rejCanvas = q<HTMLCanvasElement>('#canvas-rej');
  const rejPresetBtns = qa<HTMLButtonElement>('.rej-preset');
  const rejThrowBtn = q<HTMLButtonElement>('#rej-throw-btn');
  const slRejRatio = q<HTMLInputElement>('#sl-rej-ratio');
  const slRejD = q<HTMLInputElement>('#sl-rej-d');
  const valRejRatio = q('#val-rej-ratio');
  const valRejD = q('#val-rej-d');
  const rejReadout = q('#rej-readout');
  const rejEq = q('#rej-eq');

  let rejRatio = 1.25;
  let rejD = 12;
  let rejSeed = 101;
  let rejDarts: Array<{ z: number; u: number }> = [];

  function genRejDarts() {
    const rng = createSeededRng(rejSeed);
    rejDarts = [];
    for (let i = 0; i < 300; i++) {
      rejDarts.push({ z: standardNormalSample(rng), u: rng() });
    }
  }

  function drawRej() {
    const rectW = Math.max(260, Math.floor(rejCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(rejCanvas, cssH);
    const { ctx, w, h } = fitCanvas(rejCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlTarget = activeHl === 'target-curve';
    const hlRoof = activeHl === 'envelope-roof';
    const hlAcc = activeHl === 'accept-rate';

    const padL = 42;
    const padR = 18;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 46) * 0.54), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 46, y: padT, w: w - (lBox.x + lBox.w + 46) - padR, h: h - padT - padB };

    // Left panel: 1D slice of target p(x) vs roof ratio * q(x)
    const xMin = -4.2;
    const xMax = 4.2;
    const c1d = rejRatio;
    const yPeak = c1d * normalPdf(0, 0, rejRatio) * 1.14;
    const toLX = (x: number) => lBox.x + ((x - xMin) / (xMax - xMin)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h - clamp(y / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`1D Slice: Target vs. Roof (${rejRatio.toFixed(2)}× wider)`, lBox.x, lBox.y - 22);

    // Axis
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Target fill
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), lBox.y + lBox.h);
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      ctx.lineTo(toLX(x), toLY(normalPdf(x, 0, 1)));
    }
    ctx.lineTo(toLX(xMax), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlTarget ? 0.28 : 0.14);
    ctx.fill();

    // Headroom shading between roof and target
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      const py = toLY(c1d * normalPdf(x, 0, rejRatio));
      if (i === 0) ctx.moveTo(toLX(x), py);
      else ctx.lineTo(toLX(x), py);
    }
    for (let i = 120; i >= 0; i--) {
      const x = xMin + (i / 120) * (xMax - xMin);
      ctx.lineTo(toLX(x), toLY(normalPdf(x, 0, 1)));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, hlRoof ? 0.28 : 0.1);
    ctx.fill();

    // Darts (accepted below p, rejected above p)
    let acc1dCount = 0;
    for (const d of rejDarts) {
      const x = d.z * rejRatio;
      const pVal = normalPdf(x, 0, 1);
      const roofVal = c1d * normalPdf(x, 0, rejRatio);
      const y = d.u * roofVal;
      const ok = y <= pVal;
      if (ok) acc1dCount++;
      if (x < xMin || x > xMax) continue;
      ctx.beginPath();
      ctx.arc(toLX(x), toLY(y), ok ? 2.8 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = ok
        ? rgba(T.teal, hlRoof ? 0.35 : 0.88)
        : rgba(T.crimson, hlTarget ? 0.22 : 0.68);
      ctx.fill();
    }

    // Target curve stroke
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      const px = toLX(x);
      const py = toLY(normalPdf(x, 0, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, hlRoof ? 0.45 : 0.98);
    ctx.lineWidth = hlTarget ? 3.4 : 2.4;
    ctx.stroke();

    // Roof curve stroke
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      const px = toLX(x);
      const py = toLY(c1d * normalPdf(x, 0, rejRatio));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.amber, hlTarget ? 0.45 : 0.98);
    ctx.lineWidth = hlRoof ? 3.4 : 2.2;
    ctx.stroke();
    ctx.restore();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', lBox.x - 6, lBox.y + lBox.h);
    ctx.fillText(yPeak.toFixed(2), lBox.x - 6, lBox.y + 4);

    // Right panel: Exponential acceptance decay (1/ratio)^D
    const dMax = 60;
    const toRX = (d: number) => rBox.x + ((d - 1) / (dMax - 1)) * rBox.w;
    const toRY = (p: number) => rBox.y + rBox.h - clamp(p, 0, 1) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Acceptance Collapse vs. Dimension D', rBox.x, rBox.y - 22);

    // Grid lines
    ctx.strokeStyle = rgba(T.border, 0.7);
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1.0].forEach((pv) => {
      const gy = toRY(pv);
      ctx.beginPath();
      ctx.moveTo(rBox.x, gy);
      ctx.lineTo(rBox.x + rBox.w, gy);
      ctx.stroke();
    });

    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y);
    ctx.lineTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Area + curve
    ctx.beginPath();
    ctx.moveTo(toRX(1), rBox.y + rBox.h);
    for (let d = 1; d <= dMax; d++) {
      ctx.lineTo(toRX(d), toRY(Math.pow(1 / rejRatio, d)));
    }
    ctx.lineTo(toRX(dMax), rBox.y + rBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.crimson, hlAcc ? 0.25 : 0.13);
    ctx.fill();

    ctx.beginPath();
    for (let d = 1; d <= dMax; d++) {
      const px = toRX(d);
      const py = toRY(Math.pow(1 / rejRatio, d));
      if (d === 1) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.crimson, 0.96);
    ctx.lineWidth = hlAcc ? 3.5 : 2.5;
    ctx.stroke();

    // Active D dot
    const accD = Math.pow(1 / rejRatio, rejD);
    const mx = toRX(rejD);
    const my = toRY(accD);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.crimson, 0.65);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(mx, rBox.y + rBox.h);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    const pctStr = accD * 100 >= 1 ? `${(accD * 100).toFixed(1)}%` : `${(accD * 100).toFixed(3)}%`;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.textAlign = rejD > 38 ? 'right' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`D=${rejD}: ${pctStr}`, rejD > 38 ? mx - 7 : mx + 8, Math.max(rBox.y + 18, my - 6));

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [1, 15, 30, 45, 60].forEach((dt) => ctx.fillText(String(dt), toRX(dt), rBox.y + rBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0%', rBox.x - 6, toRY(0));
    ctx.fillText('50%', rBox.x - 6, toRY(0.5));
    ctx.fillText('100%', rBox.x - 6, toRY(1.0));

    // Readout & equation bridge
    const emp1d = acc1dCount / rejDarts.length;
    const cD = Math.pow(rejRatio, rejD);
    valRejRatio.textContent = `${rejRatio.toFixed(2)}\u00d7`;
    valRejD.textContent = `D = ${rejD}`;
    rejReadout.textContent = `1D emp: ${(emp1d * 100).toFixed(1)}% | D=${rejD}: ${pctStr}`;
    const cTex = cD >= 1000 ? cD.toExponential(1) : cD.toFixed(cD >= 10 ? 0 : 2);
    rejEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Envelope</span>` +
      renderInlineMath(
        `\\hl{envelope-roof}{amber}{c = ${rejRatio.toFixed(2)}^{${rejD}} \\approx ${cTex}} \\;\\Longrightarrow\\; \\hl{accept-rate}{crimson}{\\mathbb{P}(\\text{accept}) = \\frac{1}{c} = ${pctStr.replace('%', '\\%')}}`,
        false,
      ) +
      `</div>`;
  }

  rejPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = REJ_PRESETS[btn.dataset.preset ?? 'gentle'];
      if (!p) return;
      rejRatio = p.ratio;
      rejD = p.d;
      slRejRatio.value = String(rejRatio);
      slRejD.value = String(rejD);
      rejPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawRej();
    });
  });

  rejThrowBtn.addEventListener('click', () => {
    rejSeed += 17;
    genRejDarts();
    drawRej();
  });

  [slRejRatio, slRejD].forEach((sl) => {
    sl.addEventListener('input', () => {
      rejRatio = Number(slRejRatio.value);
      rejD = Number(slRejD.value);
      drawRej();
    });
  });

  // =========================================================================
  // Stage 02 — Importance Sampling & ESS Collapse
  // =========================================================================
  const impCanvas = q<HTMLCanvasElement>('#canvas-imp');
  const impPresetBtns = qa<HTMLButtonElement>('.imp-preset');
  const impResampleBtn = q<HTMLButtonElement>('#imp-resample-btn');
  const slImpMu = q<HTMLInputElement>('#sl-imp-mu');
  const slImpSq = q<HTMLInputElement>('#sl-imp-sq');
  const slImpN = q<HTMLInputElement>('#sl-imp-n');
  const valImpMu = q('#val-imp-mu');
  const valImpSq = q('#val-imp-sq');
  const valImpN = q('#val-imp-n');
  const impReadout = q('#imp-readout');
  const impEq = q('#imp-eq');

  let impMu = 1.6;
  let impSq = 1.0;
  let impN = 120;
  let impSeed = 202;
  let impZ: number[] = [];

  function genImpDraws() {
    const rng = createSeededRng(impSeed);
    impZ = [];
    for (let i = 0; i < impN; i++) {
      impZ.push(standardNormalSample(rng));
    }
  }

  function drawImp() {
    const rectW = Math.max(260, Math.floor(impCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(impCanvas, cssH);
    const { ctx, w, h } = fitCanvas(impCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlWt = activeHl === 'imp-weight';
    const hlEss = activeHl === 'ess-ratio';

    const xs = impZ.map((z) => z * impSq);
    const logW = xs.map((x) => -0.5 * (x - impMu) * (x - impMu) + 0.5 * (x / impSq) * (x / impSq) + Math.log(impSq));
    const maxLw = Math.max(...logW);
    const rawW = logW.map((lw) => Math.exp(lw - maxLw));
    const sumW = rawW.reduce((a, b) => a + b, 0);
    const wn = rawW.map((v) => v / sumW);
    const sumW2 = wn.reduce((a, b) => a + b * b, 0);
    const ess = 1 / sumW2;
    const essFrac = ess / impN;
    const estMu = xs.reduce((s, x, i) => s + x * wn[i], 0);
    const sortedW = [...wn].sort((a, b) => b - a);
    const maxWn = sortedW[0] ?? 0;

    const padL = 38;
    const padR = 18;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.56), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left panel: target p vs proposal q + weight-scaled bubbles
    const xMin = -3.8;
    const xMax = Math.max(4.4, impMu + 2.8);
    const yPeak = Math.max(normalPdf(0, 0, 1), normalPdf(0, 0, impSq)) * 1.18;
    const toLX = (x: number) => lBox.x + ((x - xMin) / (xMax - xMin)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h - clamp(y / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Target p(x), Proposal q(x) & Weighted Bubbles', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Target fill & line
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), lBox.y + lBox.h);
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      ctx.lineTo(toLX(x), toLY(normalPdf(x, impMu, 1)));
    }
    ctx.lineTo(toLX(xMax), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, 0.14);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      const px = toLX(x);
      const py = toLY(normalPdf(x, impMu, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, 0.96);
    ctx.lineWidth = 2.3;
    ctx.stroke();

    // Proposal dashed line
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = xMin + (i / 120) * (xMax - xMin);
      const px = toLX(x);
      const py = toLY(normalPdf(x, 0, impSq));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.amber, 0.95);
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.restore();

    // Weighted bubbles along baseline
    const baseY = lBox.y + lBox.h - 16;
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      if (x < xMin || x > xMax) continue;
      const r = 2.0 + Math.sqrt(wn[i] / Math.max(maxWn, 1e-6)) * 18.0;
      const isTop = wn[i] >= maxWn * 0.999;
      ctx.beginPath();
      ctx.arc(toLX(x), baseY, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(isTop ? T.crimson : T.purple, isTop ? (hlWt ? 0.95 : 0.72) : hlWt ? 0.56 : 0.34);
      ctx.fill();
      if (isTop) {
        ctx.strokeStyle = rgba(T.card, 0.95);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // True mu_p vs estimated E_p[X] vertical guides
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toLX(impMu), lBox.y + 8);
    ctx.lineTo(toLX(impMu), lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`μ=${impMu.toFixed(1)}`, toLX(impMu), lBox.y + 2);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-3, -1, 0, 1, 2, 3, 4].forEach((xt) => {
      if (xt >= xMin && xt <= xMax) ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7);
    });

    // Right panel: Top-15 sorted normalized weights + ESS efficiency bar
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Top-15 Weights & ESS Efficiency', rBox.x, rBox.y - 22);

    // ESS horizontal bar at top of right box
    const essBarY = rBox.y + 6;
    const essBarH = 18;
    ctx.fillStyle = rgba(T.surface, 0.95);
    ctx.fillRect(rBox.x, essBarY, rBox.w, essBarH);
    ctx.fillStyle = rgba(essFrac < 0.25 ? T.crimson : essFrac < 0.55 ? T.amber : T.teal, hlEss ? 1 : 0.88);
    ctx.fillRect(rBox.x, essBarY, clamp(essFrac, 0.01, 1) * rBox.w, essBarH);
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, essBarY, rBox.w, essBarH);

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`ESS = ${ess.toFixed(1)} / ${impN} (${(essFrac * 100).toFixed(1)}%)`, rBox.x, essBarY + essBarH + 5);

    // Sorted top-15 bar chart below
    const chartTop = essBarY + essBarH + 30;
    const chartH = Math.max(60, rBox.y + rBox.h - chartTop);
    const kShow = 15;
    const bw = rBox.w / kShow;
    const wCeil = Math.max(0.08, maxWn * 1.12);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, chartTop + chartH);
    ctx.lineTo(rBox.x + rBox.w, chartTop + chartH);
    ctx.stroke();

    for (let i = 0; i < kShow; i++) {
      const val = sortedW[i] ?? 0;
      const bh = clamp(val / wCeil, 0, 1) * chartH;
      ctx.fillStyle = rgba(i === 0 ? T.crimson : T.purple, hlWt ? 0.96 : i === 0 ? 0.85 : 0.65);
      ctx.fillRect(rBox.x + i * bw + 1.5, chartTop + chartH - bh, Math.max(2, bw - 3), bh);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`max w̄ = ${(maxWn * 100).toFixed(1)}%`, rBox.x, chartTop + chartH + 6);
    ctx.textAlign = 'right';
    ctx.fillText(`Ê[X]=${estMu.toFixed(2)}`, rBox.x + rBox.w, chartTop + chartH + 6);

    // Readout & equation bridge
    valImpMu.textContent = impMu.toFixed(1);
    valImpSq.textContent = impSq.toFixed(2);
    valImpN.textContent = String(impN);
    impReadout.textContent = `ESS = ${ess.toFixed(1)}/${impN} | Ê[X] = ${estMu.toFixed(2)} (true ${impMu.toFixed(1)})`;

    impEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Efficiency</span>` +
      renderInlineMath(
        `\\hl{imp-weight}{purple}{\\max_i \\bar{w}_i = ${(maxWn * 100).toFixed(1)}\\%}, \\qquad \\hl{ess-ratio}{crimson}{\\mathrm{ESS} = ${ess.toFixed(1)} \\;(${(essFrac * 100).toFixed(1)}\\%\\text{ of }N=${impN})}, \\qquad \\widehat{\\mathbb{E}}_p[X] = ${estMu.toFixed(2)}`,
        false,
      ) +
      `</div>`;
  }

  impPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = IMP_PRESETS[btn.dataset.preset ?? 'shifted'];
      if (!p) return;
      impMu = p.mu;
      impSq = p.sq;
      impN = p.n;
      slImpMu.value = String(impMu);
      slImpSq.value = String(impSq);
      slImpN.value = String(impN);
      impPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      genImpDraws();
      drawImp();
    });
  });

  impResampleBtn.addEventListener('click', () => {
    impSeed += 29;
    genImpDraws();
    drawImp();
  });

  slImpMu.addEventListener('input', () => {
    impMu = Number(slImpMu.value);
    drawImp();
  });
  slImpSq.addEventListener('input', () => {
    impSq = Number(slImpSq.value);
    drawImp();
  });
  slImpN.addEventListener('input', () => {
    impN = Number(slImpN.value);
    genImpDraws();
    drawImp();
  });

  // =========================================================================
  // Stage 03 — MacKay's Slice Sampling
  // =========================================================================
  const slcCanvas = q<HTMLCanvasElement>('#canvas-slice');
  const slcPresetBtns = qa<HTMLButtonElement>('.slc-preset');
  const slcStepBtn = q<HTMLButtonElement>('#slc-step-btn');
  const slcRun100Btn = q<HTMLButtonElement>('#slc-run100-btn');
  const slcPlayBtn = q<HTMLButtonElement>('#slc-play-btn');
  const slcResetBtn = q<HTMLButtonElement>('#slc-reset-btn');
  const slcWidthSl = q<HTMLInputElement>('#slc-width');
  const valSlcW = q('#val-slc-w');
  const slcReadout = q('#slc-readout');
  const slcEq = q('#slc-eq');

  let slcMode: SlicePreset = 'bimodal';
  let slcW = 1.5;
  let slcRng = createSeededRng(303);
  let slcX = 0.0;
  let slcSamples: number[] = [];
  let slcTotalRej = 0;
  let slcCurve = buildNormCurve(slcMode);
  let slcTimer: number | null = null;
  let lastMove: {
    x0: number;
    y: number;
    L0: number;
    R0: number;
    L: number;
    R: number;
    rejected: number[];
    x1: number;
  } | null = null;

  function sliceStep(): void {
    const f0 = Math.max(1e-6, sliceUnnorm(slcX, slcMode));
    const y = slcRng() * f0;
    const L0 = clamp(slcX - slcRng() * slcW, SLC_MIN, SLC_MAX);
    const R0 = clamp(L0 + slcW, SLC_MIN, SLC_MAX);
    let L = L0;
    let R = R0;
    let guard = 0;
    while (L > SLC_MIN && sliceUnnorm(L, slcMode) > y && guard++ < 25) L = Math.max(SLC_MIN, L - slcW);
    guard = 0;
    while (R < SLC_MAX && sliceUnnorm(R, slcMode) > y && guard++ < 25) R = Math.min(SLC_MAX, R + slcW);

    const rejected: number[] = [];
    let x1 = slcX;
    let shrinkL = L;
    let shrinkR = R;
    for (let k = 0; k < 40; k++) {
      const xp = shrinkL + slcRng() * (shrinkR - shrinkL);
      if (sliceUnnorm(xp, slcMode) >= y) {
        x1 = xp;
        break;
      }
      rejected.push(xp);
      slcTotalRej++;
      if (xp < slcX) shrinkL = xp;
      else shrinkR = xp;
    }
    lastMove = { x0: slcX, y, L0, R0, L, R, rejected, x1 };
    slcX = x1;
    slcSamples.push(x1);
  }

  function stopSlcPlay() {
    if (slcTimer !== null) {
      window.clearInterval(slcTimer);
      slcTimer = null;
    }
    slcPlayBtn.setAttribute('aria-pressed', 'false');
    slcPlayBtn.textContent = 'Play';
  }

  function resetSlc() {
    stopSlcPlay();
    slcRng = createSeededRng(303);
    slcCurve = buildNormCurve(slcMode);
    slcX = slcMode === 'bimodal' ? -1.4 : slcMode === 'skewed' ? 0.2 : 0.1;
    slcSamples = [];
    slcTotalRej = 0;
    lastMove = null;
    sliceStep();
    drawSlice();
  }

  function drawSlice() {
    const rectW = Math.max(260, Math.floor(slcCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(slcCanvas, cssH);
    const { ctx, w, h } = fitCanvas(slcCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlY = activeHl === 'slice-height';
    const hlBr = activeHl === 'slice-bracket';
    const hlHist = activeHl === 'slice-hist';

    const padL = 36;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 40) * 0.52), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 40, y: padT, w: w - (lBox.x + lBox.w + 40) - padR, h: h - padT - padB };

    // Left panel: unnormalized target + last slice move
    const toLX = (x: number) => lBox.x + ((x - SLC_MIN) / (SLC_MAX - SLC_MIN)) * lBox.w;
    const yCeil = slcCurve.maxU * 1.15;
    const toLY = (y: number) => lBox.y + lBox.h - clamp(y / yCeil, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Single Slice Step on p̃(x)', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Curve fill & stroke
    ctx.beginPath();
    ctx.moveTo(toLX(SLC_MIN), lBox.y + lBox.h);
    for (let i = 0; i < slcCurve.xs.length; i++) {
      ctx.lineTo(toLX(slcCurve.xs[i]), toLY(slcCurve.ys[i]));
    }
    ctx.lineTo(toLX(SLC_MAX), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, 0.14);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < slcCurve.xs.length; i++) {
      const px = toLX(slcCurve.xs[i]);
      const py = toLY(slcCurve.ys[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, 0.95);
    ctx.lineWidth = 2.3;
    ctx.stroke();

    if (lastMove) {
      const mv = lastMove;
      const yPx = toLY(mv.y);
      const x0Px = toLX(mv.x0);
      const x1Px = toLX(mv.x1);
      const lPx = toLX(mv.L);
      const rPx = toLX(mv.R);

      // Bracket [L, R] horizontal bar
      ctx.strokeStyle = rgba(T.purple, hlBr ? 1 : 0.72);
      ctx.lineWidth = hlBr ? 5.5 : 3;
      ctx.beginPath();
      ctx.moveTo(lPx, yPx);
      ctx.lineTo(rPx, yPx);
      ctx.moveTo(lPx, yPx - 7);
      ctx.lineTo(lPx, yPx + 7);
      ctx.moveTo(rPx, yPx - 7);
      ctx.lineTo(rPx, yPx + 7);
      ctx.stroke();

      // Highlighted true slice regions p̃(x) >= y
      ctx.strokeStyle = rgba(T.amber, hlY ? 1 : 0.95);
      ctx.lineWidth = hlY ? 5.5 : 3.2;
      let drawing = false;
      ctx.beginPath();
      for (let i = 0; i < slcCurve.xs.length; i++) {
        const inside = slcCurve.ys[i] >= mv.y && slcCurve.xs[i] >= mv.L && slcCurve.xs[i] <= mv.R;
        if (inside) {
          if (!drawing) {
            ctx.moveTo(toLX(slcCurve.xs[i]), yPx);
            drawing = true;
          } else {
            ctx.lineTo(toLX(slcCurve.xs[i]), yPx);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();

      // Vertical lift from x0 to y
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.amber, hlY ? 1 : 0.85);
      ctx.lineWidth = hlY ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x0Px, lBox.y + lBox.h);
      ctx.lineTo(x0Px, yPx);
      ctx.stroke();
      ctx.restore();

      // Rejected shrinkage probes
      for (const rx of mv.rejected) {
        ctx.beginPath();
        ctx.arc(toLX(rx), yPx, 4, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.crimson, hlBr ? 1 : 0.88);
        ctx.fill();
      }

      // Previous x0 hollow ring
      ctx.beginPath();
      ctx.arc(x0Px, yPx, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 1);
      ctx.fill();
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Accepted x1 filled dot
      ctx.beginPath();
      ctx.arc(x1Px, yPx, 6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`x'=${mv.x1.toFixed(2)}`, clamp(x1Px, lBox.x + 28, lBox.x + lBox.w - 28), Math.max(lBox.y + 14, yPx - 9));
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));

    // Right panel: Running histogram vs exact normalized pdf
    const nBins = 26;
    const bw = (SLC_MAX - SLC_MIN) / nBins;
    const counts = new Float64Array(nBins);
    for (const s of slcSamples) {
      const b = Math.floor((s - SLC_MIN) / bw);
      if (b >= 0 && b < nBins) counts[b]++;
    }
    const maxPdf = Math.max(...slcCurve.pdf);
    let dMax = maxPdf * 1.24;
    if (slcSamples.length > 0) {
      for (let b = 0; b < nBins; b++) {
        const d = counts[b] / (slcSamples.length * bw);
        if (d * 1.12 > dMax) dMax = d * 1.12;
      }
    }

    const toRX = (x: number) => rBox.x + ((x - SLC_MIN) / (SLC_MAX - SLC_MIN)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - clamp(d / dMax, 0, 1.02) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Samples (${slcSamples.length}) vs. Exact p(x)`, rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    const pxBw = rBox.w / nBins;
    ctx.fillStyle = rgba(T.teal, hlHist ? 0.65 : 0.4);
    for (let b = 0; b < nBins; b++) {
      const d = slcSamples.length > 0 ? counts[b] / (slcSamples.length * bw) : 0;
      const top = toRY(d);
      ctx.fillRect(rBox.x + b * pxBw + 0.5, top, Math.max(1, pxBw - 1), rBox.y + rBox.h - top);
    }

    // Exact normalized density overlay
    ctx.beginPath();
    for (let i = 0; i < slcCurve.xs.length; i++) {
      const px = toRX(slcCurve.xs[i]);
      const py = toRY(slcCurve.pdf[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, 0.96);
    ctx.lineWidth = hlHist ? 3.0 : 2.1;
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toRX(xt), rBox.y + rBox.h + 7));

    // Readout & equation bridge
    valSlcW.textContent = slcW.toFixed(1);
    const avgShrink = slcSamples.length > 0 ? (slcTotalRej / slcSamples.length).toFixed(2) : '0.00';
    slcReadout.textContent = `T = ${slcSamples.length} accepted | avg shrinks/step = ${avgShrink}`;

    if (lastMove) {
      slcEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Last step</span>` +
        renderInlineMath(
          `\\hl{slice-height}{amber}{y = ${lastMove.y.toFixed(3)}}, \\qquad \\hl{slice-bracket}{purple}{[L, R] = [${lastMove.L.toFixed(2)},\\, ${lastMove.R.toFixed(2)}]} \\;(${lastMove.rejected.length}\\text{ shrunk}), \\qquad \\hl{slice-hist}{teal}{x_{t+1} = ${lastMove.x1.toFixed(2)}}`,
          false,
        ) +
        `</div>`;
    }
  }

  slcPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      slcMode = (btn.dataset.preset as SlicePreset) ?? 'bimodal';
      slcPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      resetSlc();
    });
  });

  slcStepBtn.addEventListener('click', () => {
    stopSlcPlay();
    sliceStep();
    drawSlice();
  });

  slcRun100Btn.addEventListener('click', () => {
    stopSlcPlay();
    for (let i = 0; i < 100; i++) sliceStep();
    drawSlice();
  });

  slcPlayBtn.addEventListener('click', () => {
    if (slcTimer !== null) {
      stopSlcPlay();
      return;
    }
    if (reducedMotion) {
      for (let i = 0; i < 20; i++) sliceStep();
      drawSlice();
      return;
    }
    slcPlayBtn.setAttribute('aria-pressed', 'true');
    slcPlayBtn.textContent = 'Pause';
    slcTimer = window.setInterval(() => {
      sliceStep();
      drawSlice();
    }, 180);
  });

  slcResetBtn.addEventListener('click', resetSlc);

  slcWidthSl.addEventListener('input', () => {
    slcW = Number(slcWidthSl.value);
    drawSlice();
  });

  function drawAll() {
    drawRej();
    drawImp();
    drawSlice();
  }

  syncSwatches();
  genRejDarts();
  genImpDraws();
  resetSlc();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([rejCanvas, impCanvas, slcCanvas], drawAll);
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawAll();
  });

  return () => {
    stopSlcPlay();
    offMathHl();
    offTheme();
    offResize();
  };
}
