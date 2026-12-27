import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import {
  convolveCenteredGrid,
  normalPdf,
  normalizeDensity,
  sampleLinear,
  standardNormalSample,
} from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'sum-prob': {
    label: 'Total Diagonal Mass',
    tip: 'Each bar height sums every cell along its slice, showing why two U-shaped dice sprout three peaks at $s=2, 7, 12$.',
    color: 'purple',
  },
  'anti-diag': {
    label: 'Anti-Diagonal Shift',
    tip: 'The minus sign pins $x + y = s$: stepping $+1$ right on Die 1 forces Die 2 down by $-1$, tracing a diagonal stripe.',
    color: 'purple',
  },
  'base-density': {
    label: 'Stationary Base Density',
    tip: 'The fixed shape $f(x)$ weights where copies land: in Stamp & Stack mode, each slice of $f$ drops a scaled copy of $g$.',
    color: 'blue',
  },
  'flipped-kernel': {
    label: 'Flipped Sliding Kernel',
    tip: 'Writing $g(s - x)$ mirrors $g$ before sliding by $s$; without the flip you compute cross-correlation, as in most CNN layers.',
    color: 'amber',
  },
  'conv-output': {
    label: 'Overlap Area Integral',
    tip: 'At each shift $s$, $(f * g)(s)$ equals the total shaded overlap area, dropping to zero wherever the two shapes separate.',
    color: 'purple',
  },
  'clt-scale': {
    label: 'Standardizing Scale Factor',
    tip: 'Dividing by $\\sigma\\sqrt{n}$ pins the sum’s width at one standard deviation; if $\\sigma = \\infty$ (Cauchy), outliers hijack the scale and convergence fails.',
    color: 'blue',
  },
  'clt-limit': {
    label: 'Gaussian Limit Attractor',
    tip: 'Every finite-variance shape converges to this dashed $\\mathcal{N}(0,1)$ bell—the unique maximum-entropy curve for a fixed mean and variance.',
    color: 'amber',
  },
};

const DICE_PRESETS: Record<string, { p1: number[]; p2: number[] }> = {
  fair: {
    p1: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
    p2: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
  },
  loaded: {
    p1: [0.05, 0.05, 0.1, 0.15, 0.25, 0.4],
    p2: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
  },
  ushape: {
    p1: [0.35, 0.1, 0.05, 0.05, 0.1, 0.35],
    p2: [0.35, 0.1, 0.05, 0.05, 0.1, 0.35],
  },
};

const C_HALF = 5.0;
const C_DX = 0.025;
const C_M = Math.round((2 * C_HALF) / C_DX) + 1;
const C_VIEW_MIN = -3.4;
const C_VIEW_MAX = 3.4;

const Z_MIN = -4.2;
const Z_MAX = 4.2;
const Y_MAX = 0.62;
const CLT_SAMPLES = 320;
const M_TARGET = 2500;
const EARLY_STACK_MAX = 30;
const RECENT_MAX = 18;
const SQRT3 = Math.sqrt(3);
const BIMODAL_MU = 0.92;
const BIMODAL_SD = Math.sqrt(1 - BIMODAL_MU * BIMODAL_MU);
const CAUCHY_GAMMA = 0.65;

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'A spike at $+3$ stamps a single copy of the bell curve centered at $+3$ (a Dirac delta is the identity element of convolution, just like multiplying by 1).',
  a: 'Along any fixed total $x + y = s$, every $+1$ step in $x$ forces a $-1$ step in $y = s - x$—tracing the anti-diagonal stripe across the outcome grid.',
};

interface StampSlice {
  u: number;
  w: number;
  a: number;
  b: number;
}

interface ConvPairData {
  f: Float64Array;
  g: Float64Array;
  fg: Float64Array;
  stamps: StampSlice[];
  pairKey: string;
}

function cGridX(i: number): number {
  return -C_HALF + i * C_DX;
}

function sampleC(arr: Float64Array, x: number): number {
  return sampleLinear(arr, x, C_HALF, C_DX);
}

function buildConvPair(pairKey: string): ConvPairData {
  const f = new Float64Array(C_M);
  const g = new Float64Array(C_M);
  for (let i = 0; i < C_M; i++) {
    const x = cGridX(i);
    if (pairKey === 'box_box') {
      f[i] = Math.abs(x) <= 1.0 ? 1 : 0;
      g[i] = Math.abs(x) <= 1.0 ? 1 : 0;
    } else if (pairKey === 'box_skew') {
      f[i] = Math.abs(x) <= 0.8 ? 1 : 0;
      g[i] = x >= -0.9 ? Math.exp(-1.4 * (x + 0.9)) : 0;
    } else {
      f[i] = 0.5 * normalPdf(x, -1.2, 0.14) + 0.5 * normalPdf(x, 1.2, 0.14);
      g[i] = normalPdf(x, 0, 0.42);
    }
  }
  const fn = normalizeDensity(f, C_DX);
  const gn = normalizeDensity(g, C_DX);
  const fg = convolveCenteredGrid(fn, gn, C_DX);

  let stamps: StampSlice[] = [];
  if (pairKey === 'spikes_bell') {
    stamps = [
      { u: -1.2, w: 0.5, a: -1.48, b: -0.92 },
      { u: 1.2, w: 0.5, a: 0.92, b: 1.48 },
    ];
  } else {
    const a0 = pairKey === 'box_box' ? -1.0 : -0.8;
    const b0 = pairKey === 'box_box' ? 1.0 : 0.8;
    const K = 16;
    const du = (b0 - a0) / K;
    for (let k = 0; k < K; k++) {
      const sa = a0 + k * du;
      const sb = sa + du;
      stamps.push({ u: 0.5 * (sa + sb), w: 1 / K, a: sa, b: sb });
    }
  }
  return { f: fn, g: gn, fg, stamps, pairKey };
}

function sampleBaseX(shape: string): number {
  if (shape === 'box') return (Math.random() * 2 - 1) * SQRT3;
  if (shape === 'exp') return -Math.log(1 - Math.random()) - 1;
  if (shape === 'bimodal') {
    return (Math.random() < 0.5 ? -BIMODAL_MU : BIMODAL_MU) + BIMODAL_SD * standardNormalSample();
  }
  return CAUCHY_GAMMA * Math.tan(Math.PI * (Math.random() - 0.5));
}

function evalBasePdf(shape: string, x: number): number {
  if (shape === 'box') return Math.abs(x) <= SQRT3 ? 1 / (2 * SQRT3) : 0;
  if (shape === 'exp') return x >= -1 ? Math.exp(-(x + 1)) : 0;
  if (shape === 'bimodal') {
    const c = 1 / (BIMODAL_SD * Math.sqrt(2 * Math.PI));
    return (
      0.5 *
      c *
      (Math.exp(-0.5 * ((x - BIMODAL_MU) / BIMODAL_SD) ** 2) +
        Math.exp(-0.5 * ((x + BIMODAL_MU) / BIMODAL_SD) ** 2))
    );
  }
  return CAUCHY_GAMMA / (Math.PI * (x * x + CAUCHY_GAMMA * CAUCHY_GAMMA));
}

function basePeak(shape: string): number {
  if (shape === 'box') return 1 / (2 * SQRT3);
  if (shape === 'exp') return 1.0;
  if (shape === 'bimodal') return 0.5 / (BIMODAL_SD * Math.sqrt(2 * Math.PI));
  return 1 / (Math.PI * CAUCHY_GAMMA);
}

export function mountToys(root: HTMLElement): () => void {
  const reducedMotion = prefersReducedMotion();
  let T = getThemeColors();

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);
  let activeHl: string | null = null;

  // TOY 1: Dice grid
  let diceMode = 'fair';
  let diceS = 7;
  let diceTimer: number | null = null;

  const diceCanvas = q<HTMLCanvasElement>('#canvas-dice-grid');
  const slDiceS = q<HTMLInputElement>('#sl-dice-s');
  const valDiceS = q<HTMLElement>('#val-dice-s');
  const diceReadout = q<HTMLElement>('#dice-readout');
  const diceEq = q<HTMLElement>('#dice-eq');
  const dicePlayBtn = q<HTMLButtonElement>('#dice-play-btn');
  const dicePresetBtns = qa<HTMLButtonElement>('.dice-preset');

  // TOY 2: Continuous convolution lab
  const convCache: Record<string, ConvPairData> = {};
  const getConvPair = (key: string) => {
    if (!convCache[key]) convCache[key] = buildConvPair(key);
    return convCache[key];
  };

  let convMode: 'flip' | 'stamp' = 'flip';
  let convPairKey = 'box_box';
  let convS = -1.1;
  let convDir = 1;
  let stampCount = 1;
  let stampAccum = 0;
  let stampHold = 0;
  let convPlaying = !reducedMotion;

  const convCanvas = q<HTMLCanvasElement>('#canvas-conv-lab');
  const slConvS = q<HTMLInputElement>('#sl-conv-s');
  const valConvS = q<HTMLElement>('#val-conv-s');
  const convSlLabel = q<HTMLElement>('#conv-sl-label');
  const convReadout = q<HTMLElement>('#conv-readout');
  const convPlayBtn = q<HTMLButtonElement>('#conv-play-btn');
  const convLegend = q<HTMLElement>('#conv-legend');
  const convModeBtns = qa<HTMLButtonElement>('.conv-mode');
  const convPairBtns = qa<HTMLButtonElement>('.conv-pair');

  // TOY 3: Live CLT random stamping
  const cltZ = new Float64Array(CLT_SAMPLES + 1);
  for (let i = 0; i <= CLT_SAMPLES; i++) {
    cltZ[i] = Z_MIN + (i / CLT_SAMPLES) * (Z_MAX - Z_MIN);
  }
  const cltAccum = new Float64Array(CLT_SAMPLES + 1);

  let cltShape = 'box';
  let cltN = 4;
  let cltM = 0;
  let cltRunning = !reducedMotion;
  let cltStampBudget = 0;
  let cltEarlyShifts: number[] = [];
  let cltRecentStamps: Array<{ s: number; shift: number }> = [];
  let cltOffscreenCount = 0;
  let cltLastShift: number | null = null;
  let cltLastOffscreen: 'left' | 'right' | null = null;

  const cltCanvas = q<HTMLCanvasElement>('#canvas-clt');
  const slCltN = q<HTMLInputElement>('#sl-clt-n');
  const valCltN = q<HTMLElement>('#val-clt-n');
  const cltStatus = q<HTMLElement>('#clt-status');
  const cltPlayBtn = q<HTMLButtonElement>('#clt-play-btn');
  const cltStepBtn = q<HTMLButtonElement>('#clt-step-btn');
  const cltClearBtn = q<HTMLButtonElement>('#clt-clear-btn');
  const cltShapeBtns = qa<HTMLButtonElement>('.clt-shape');

  function syncConvSliderRange() {
    const data = getConvPair(convPairKey);
    if (convMode === 'flip') {
      slConvS.min = '-3.4';
      slConvS.max = '3.4';
      slConvS.step = '0.05';
      slConvS.value = convS.toFixed(2);
      convSlLabel.textContent = 'Shift s';
    } else {
      const K = data.stamps.length;
      stampCount = Math.max(1, Math.min(K, stampCount));
      slConvS.min = '1';
      slConvS.max = String(K);
      slConvS.step = '1';
      slConvS.value = String(stampCount);
      convSlLabel.textContent = 'Stamps dropped';
    }
  }

  function updateConvLegend() {
    if (convMode === 'flip') {
      convLegend.innerHTML =
        `<span class="legend-item" data-hl="base-density"><span class="swatch" style="background:${rgba(T.blue, 0.8)}"></span>Stationary ${renderInlineMath('f(x)', false)}</span>` +
        `<span class="legend-item" data-hl="flipped-kernel"><span class="swatch" style="background:${rgba(T.amber, 0.8)}"></span>Flipped ${renderInlineMath('g(s - x)', false)}</span>` +
        `<span class="legend-item" data-hl="conv-output"><span class="swatch" style="background:${rgba(T.purple, 0.75)}"></span>Exact product ${renderInlineMath('f(x)\\cdot g(s - x)', false)}</span>`;
    } else {
      convLegend.innerHTML =
        `<span class="legend-item" data-hl="base-density"><span class="swatch" style="background:${rgba(T.blue, 0.55)}"></span>Stacked slices ${renderInlineMath('w_k \\cdot g(z - u_k)', false)}</span>` +
        `<span class="legend-item" data-hl="flipped-kernel"><span class="swatch" style="background:${rgba(T.amber, 0.9)}"></span>Newest slice</span>` +
        `<span class="legend-item" data-hl="conv-output"><span class="swatch" style="height:2px;border-top:2px dashed ${rgba(T.purple, 1)};background:none;"></span>Exact ${renderInlineMath('(f * g)(z)', false)}</span>`;
    }
    syncConvSliderRange();
  }

  function syncSwatches() {
    q('#sw-d-active').style.background = rgba(T.purple, 0.85);
    q('#sw-d-cell').style.background = rgba(T.blue, 0.3);
    const swCopy = q('#sw-clt-copy');
    swCopy.style.background = rgba(T.amber, 0.3);
    swCopy.style.border = `1px solid ${rgba(T.amber, 0.85)}`;
    q('#sw-clt-shadow').style.background = rgba(cltShape === 'cauchy' ? T.crimson : T.blue, 1);
    q('#sw-clt-norm').style.borderColor = rgba(T.amber, 1);
    updateConvLegend();
  }

  function computeDiceSums(p1: number[], p2: number[]) {
    const sums = new Array<number>(13).fill(0);
    let maxCell = 0;
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const prob = p1[i] * p2[j];
        sums[i + 1 + (j + 1)] += prob;
        if (prob > maxCell) maxCell = prob;
      }
    }
    const maxSum = Math.max(...sums.slice(2));
    return { sums, maxCell, maxSum };
  }

  function drawDice() {
    const { ctx, w, h } = fitCanvas(diceCanvas, 290);
    const { p1, p2 } = DICE_PRESETS[diceMode];
    const { sums, maxCell, maxSum } = computeDiceSums(p1, p2);
    const narrow = w < 540;
    const dHl = activeHl === 'sum-prob' || activeHl === 'anti-diag' ? activeHl : null;
    const diagHl = dHl === 'anti-diag';
    const barHl = dHl === 'sum-prob';

    ctx.clearRect(0, 0, w, h);

    const cell = narrow ? Math.floor(Math.min((w - 60) / 6, 30)) : 34;
    const gridW = cell * 6;
    const gx = narrow ? Math.round((w - gridW) / 2) : 44;
    const gy = narrow ? 30 : 38;

    ctx.save();
    if (barHl) ctx.globalAlpha = 0.52;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Outcome Grid: (Die 1 = x, Die 2 = y)', gx + gridW / 2, gy - 14);

    const pairs: Array<{ x: number; y: number; prob: number }> = [];
    for (let x = 1; x <= 6; x++) {
      for (let y = 1; y <= 6; y++) {
        const prob = p1[x - 1] * p2[y - 1];
        const isDiag = x + y === diceS;
        const cx = gx + (x - 1) * cell;
        const cy = gy + (6 - y) * cell;
        const intensity = Math.min(1, prob / Math.max(0.001, maxCell));

        if (isDiag) {
          ctx.fillStyle = rgba(T.purple, diagHl ? 0.92 : T.dark ? 0.85 : 0.78);
          pairs.push({ x, y, prob });
        } else {
          const nonDiagScale = diagHl ? 0.42 : 1;
          ctx.fillStyle = rgba(T.blue, (0.08 + intensity * (T.dark ? 0.34 : 0.28)) * nonDiagScale);
        }
        ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);

        if (isDiag) {
          if (diagHl) {
            ctx.strokeStyle = rgba(T.purple, 0.36);
            ctx.lineWidth = 4.5;
            ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
          }
          ctx.strokeStyle = rgba(T.fg, diagHl ? 1 : 0.9);
          ctx.lineWidth = diagHl ? 2.1 : 1.6;
          ctx.strokeRect(cx + 1.5, cy + 1.5, cell - 3, cell - 3);
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (cell >= 28) ctx.fillText(`${x},${y}`, cx + cell / 2, cy + cell / 2);
        } else if (cell >= 30) {
          ctx.fillStyle = rgba(T.muted, diagHl ? 0.35 : 0.65);
          ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${x + y}`, cx + cell / 2, cy + cell / 2);
        }
      }
    }

    if (diagHl && pairs.length >= 2) {
      const first = pairs[0];
      const last = pairs[pairs.length - 1];
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.purple, 0.85);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx + (first.x - 0.5) * cell, gy + (6 - first.y + 0.5) * cell);
      ctx.lineTo(gx + (last.x - 0.5) * cell, gy + (6 - last.y + 0.5) * cell);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.95);
    for (let k = 1; k <= 6; k++) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(k), gx + (k - 0.5) * cell, gy + gridW + 5);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(k), gx - 7, gy + (6 - k + 0.5) * cell);
    }
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.85);
    ctx.fillText('Die 1 (x)', gx + gridW / 2, gy + gridW + 22);
    ctx.restore();

    if (!narrow) {
      const bx = gx + gridW + 54;
      const bw = w - bx - 18;
      const by = gy + 6;
      const bh = gridW - 6;

      ctx.save();
      if (diagHl) ctx.globalAlpha = 0.52;

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Sum Distribution  P(X + Y = s)', bx + bw / 2, gy - 14);

      ctx.strokeStyle = rgba(T.muted, 0.65);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx, by + bh);
      ctx.lineTo(bx + bw, by + bh);
      ctx.stroke();

      const step = bw / 11;
      const barW = Math.max(8, step * 0.68);
      for (let s = 2; s <= 12; s++) {
        const val = sums[s];
        const barH = (val / (maxSum * 1.14)) * bh;
        const xPos = bx + (s - 2 + 0.5) * step - barW / 2;
        const yPos = by + bh - barH;
        const active = s === diceS;

        if (active && barHl) {
          ctx.fillStyle = rgba(T.purple, 0.28);
          ctx.fillRect(xPos - 3.5, yPos - 3.5, barW + 7, barH + 3.5);
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = rgba(T.purple, 0.7);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(bx, yPos);
          ctx.lineTo(xPos, yPos);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = active
          ? rgba(T.purple, barHl ? 1 : 0.92)
          : rgba(T.blue, (T.dark ? 0.42 : 0.34) * (barHl ? 0.45 : 1));
        ctx.fillRect(xPos, yPos, barW, barH);
        if (active) {
          ctx.strokeStyle = rgba(T.fg, barHl ? 1 : 0.85);
          ctx.lineWidth = barHl ? 2.0 : 1.4;
          ctx.strokeRect(xPos, yPos, barW, barH);
          ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillStyle = rgba(barHl ? T.purple : T.fg, 0.98);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`${(val * 100).toFixed(1)}%`, xPos + barW / 2, yPos - 4);
        }

        ctx.font = active
          ? '700 12px ui-monospace, SFMono-Regular, Menlo, monospace'
          : '500 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = active ? rgba(T.purple, 1) : rgba(T.muted, barHl ? 0.55 : 0.9);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(s), xPos + barW / 2, by + bh + 6);
      }

      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgba(T.fg, 0.85);
      ctx.fillText('Sum s = x + y', bx + bw / 2, gy + gridW + 22);
      ctx.restore();
    }

    const activeProb = sums[diceS];
    valDiceS.textContent = `s = ${diceS}`;
    diceReadout.textContent = `P(X+Y = ${diceS}) = ${(activeProb * 100).toFixed(2)}%`;

    const pairTerms = pairs.map((p) => `(${p.x}, ${p.y})`).join(' + ');
    diceEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Diagonal</span>${renderInlineMath(`x + y = ${diceS}`, false)}<span>(${pairs.length} cell${pairs.length === 1 ? '' : 's'}: ${pairTerms})</span></div>` +
      `<div class="eq-bridge-row">${renderInlineMath(`\\displaystyle \\hl{sum-prob}{purple}{\\mathbb{P}(X+Y=${diceS})} = \\sum_{x+y=${diceS}} \\mathbb{P}(X=x)\\,\\hl{anti-diag}{purple}{\\mathbb{P}(Y=${diceS}-x)} = \\mathbf{${activeProb.toFixed(4)}}`, false)}<span style="color:var(--muted)">(${(activeProb * 100).toFixed(2)}%)</span></div>`;
  }

  slDiceS.addEventListener('input', () => {
    if (diceTimer !== null) {
      window.clearInterval(diceTimer);
      diceTimer = null;
      dicePlayBtn.textContent = 'Sweep s';
      dicePlayBtn.setAttribute('aria-pressed', 'false');
    }
    diceS = Number(slDiceS.value);
    drawDice();
  });

  dicePlayBtn.addEventListener('click', () => {
    if (diceTimer !== null) {
      window.clearInterval(diceTimer);
      diceTimer = null;
      dicePlayBtn.textContent = 'Sweep s';
      dicePlayBtn.setAttribute('aria-pressed', 'false');
    } else {
      dicePlayBtn.textContent = 'Stop';
      dicePlayBtn.setAttribute('aria-pressed', 'true');
      diceTimer = window.setInterval(() => {
        diceS = diceS >= 12 ? 2 : diceS + 1;
        slDiceS.value = String(diceS);
        drawDice();
      }, 650);
    }
  });

  dicePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      diceMode = btn.dataset.dice ?? 'fair';
      dicePresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawDice();
    });
  });

  function drawConvLab() {
    const { ctx, w, h } = fitCanvas(convCanvas, 310);
    const data = getConvPair(convPairKey);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const plotW = w - padL - padR;
    const toX = (z: number) => padL + ((z - C_VIEW_MIN) / (C_VIEW_MAX - C_VIEW_MIN)) * plotW;

    const topY0 = 148;
    const topH = 118;
    const botY0 = 284;
    const botH = 98;

    const topPeak = convPairKey === 'box_box' ? 0.65 : convPairKey === 'box_skew' ? 1.5 : 1.55;
    const botPeak = convPairKey === 'box_box' ? 0.58 : convPairKey === 'box_skew' ? 0.65 : 0.56;
    const toTopY = (y: number) => topY0 - (y / topPeak) * topH;
    const toBotY = (y: number) => botY0 - (y / botPeak) * botH;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.fillText(
      convMode === 'flip'
        ? 'Top: Exact 1:1 scale — f(x), flipped g(s−x), and product f(x)·g(s−x)'
        : `Top: Slice f(u) into ${data.stamps.length} exact pieces (weight w_k = ∫f du)`,
      padL,
      6,
    );
    ctx.fillText(
      convMode === 'flip'
        ? 'Bottom: Exact convolution curve  (f * g)(s)'
        : `Bottom: Physical vertical stack of stamps 1..${stampCount} vs. exact (f * g)(z)`,
      padL,
      164,
    );

    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1;
    [topY0, botY0].forEach((by) => {
      ctx.beginPath();
      ctx.moveTo(padL, by);
      ctx.lineTo(padL + plotW, by);
      ctx.stroke();
    });
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.muted, 0.85);
    for (let t = -3; t <= 3; t++) {
      ctx.fillText(t > 0 ? `+${t}` : String(t), toX(t), botY0 + 5);
    }

    const samples = 240;
    const cHl =
      activeHl === 'base-density' || activeHl === 'flipped-kernel' || activeHl === 'conv-output'
        ? activeHl
        : null;
    const fHl = cHl === 'base-density';
    const gHl = cHl === 'flipped-kernel';
    const fgHl = cHl === 'conv-output';
    const fDim = cHl && !fHl ? 0.3 : 1;
    const gDim = cHl && !gHl ? 0.3 : 1;
    const fgDim = cHl && !fgHl ? 0.34 : 1;

    if (convMode === 'flip') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, 22, plotW, topH + 10);
      ctx.clip();

      ctx.save();
      ctx.globalAlpha = fDim;
      ctx.beginPath();
      ctx.moveTo(toX(C_VIEW_MIN), topY0);
      for (let i = 0; i <= samples; i++) {
        const x = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
        ctx.lineTo(toX(x), toTopY(sampleC(data.f, x)));
      }
      ctx.lineTo(toX(C_VIEW_MAX), topY0);
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, fHl ? 0.24 : 0.14);
      ctx.fill();
      if (fHl) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 6.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.blue, 0.95);
      ctx.lineWidth = fHl ? 2.8 : 2;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = gDim;
      ctx.beginPath();
      ctx.moveTo(toX(C_VIEW_MIN), topY0);
      for (let i = 0; i <= samples; i++) {
        const x = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
        ctx.lineTo(toX(x), toTopY(sampleC(data.g, convS - x)));
      }
      ctx.lineTo(toX(C_VIEW_MAX), topY0);
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, gHl ? 0.24 : 0.14);
      ctx.fill();
      if (gHl) {
        ctx.strokeStyle = rgba(T.amber, 0.28);
        ctx.lineWidth = 6.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.amber, 0.95);
      ctx.lineWidth = gHl ? 2.8 : 2;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = fgDim;
      ctx.beginPath();
      ctx.moveTo(toX(C_VIEW_MIN), topY0);
      for (let i = 0; i <= samples; i++) {
        const x = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
        ctx.lineTo(toX(x), toTopY(sampleC(data.f, x) * sampleC(data.g, convS - x)));
      }
      ctx.lineTo(toX(C_VIEW_MAX), topY0);
      ctx.closePath();
      ctx.fillStyle = rgba(T.purple, fgHl ? 0.66 : 0.48);
      ctx.fill();
      if (fgHl) {
        ctx.strokeStyle = rgba(T.purple, 0.3);
        ctx.lineWidth = 6;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.purple, 0.95);
      ctx.lineWidth = fgHl ? 2.4 : 1.6;
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = fgDim;
      ctx.beginPath();
      ctx.moveTo(toX(C_VIEW_MIN), botY0);
      for (let i = 0; i <= samples; i++) {
        const s = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
        ctx.lineTo(toX(s), toBotY(sampleC(data.fg, s)));
      }
      ctx.lineTo(toX(C_VIEW_MAX), botY0);
      ctx.closePath();
      ctx.fillStyle = rgba(T.purple, fgHl ? 0.28 : 0.18);
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const s = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
        const px = toX(s);
        const py = toBotY(sampleC(data.fg, s));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      if (fgHl) {
        ctx.strokeStyle = rgba(T.purple, 0.28);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.purple, 0.96);
      ctx.lineWidth = fgHl ? 3 : 2.4;
      ctx.stroke();

      const curVal = sampleC(data.fg, convS);
      ctx.strokeStyle = rgba(T.purple, fgHl ? 0.9 : 0.55);
      ctx.lineWidth = fgHl ? 1.8 : 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(convS), toTopY(0));
      ctx.lineTo(toX(convS), botY0);
      ctx.stroke();
      ctx.setLineDash([]);

      if (fgHl) {
        ctx.fillStyle = rgba(T.purple, 0.28);
        ctx.beginPath();
        ctx.arc(toX(convS), toBotY(curVal), 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.beginPath();
      ctx.arc(toX(convS), toBotY(curVal), fgHl ? 6 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      slConvS.value = convS.toFixed(2);
      valConvS.textContent = `s = ${convS >= 0 ? '+' : ''}${convS.toFixed(2)}`;
      convReadout.textContent = `Exact area = (f * g)(${convS.toFixed(2)}) = ${curVal.toFixed(3)}`;
    } else {
      const K = data.stamps.length;
      const activeK = Math.max(1, Math.min(K, stampCount));

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, 22, plotW, topH + 10);
      ctx.clip();
      data.stamps.forEach((st, idx) => {
        const isDropped = idx < activeK;
        const isNewest = idx === activeK - 1;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(toX(st.a), topY0);
        for (let j = 0; j <= 16; j++) {
          const u = st.a + (j / 16) * (st.b - st.a);
          ctx.lineTo(toX(u), toTopY(sampleC(data.f, u)));
        }
        ctx.lineTo(toX(st.b), topY0);
        ctx.closePath();
        if (isNewest) {
          ctx.globalAlpha = gDim;
          ctx.fillStyle = rgba(T.amber, gHl ? 0.86 : 0.72);
          ctx.strokeStyle = rgba(T.amber, 1);
          ctx.lineWidth = gHl ? 2.4 : 1.6;
        } else if (isDropped) {
          ctx.globalAlpha = fDim;
          ctx.fillStyle = rgba(T.blue, (idx % 2 === 0 ? 0.34 : 0.22) * (fHl ? 1.35 : 1));
          ctx.strokeStyle = rgba(T.blue, fHl ? 0.95 : 0.75);
          ctx.lineWidth = fHl ? 1.5 : 0.9;
        } else {
          ctx.globalAlpha = cHl ? 0.45 : 1;
          ctx.fillStyle = rgba(T.muted, 0.08);
          ctx.strokeStyle = rgba(T.muted, 0.35);
          ctx.lineWidth = 0.8;
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
      ctx.restore();

      const hotSt = data.stamps[activeK - 1];
      ctx.save();
      ctx.globalAlpha = gDim;
      ctx.strokeStyle = rgba(T.amber, gHl ? 0.95 : 0.7);
      ctx.lineWidth = gHl ? 2.0 : 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(hotSt.u), topY0);
      ctx.lineTo(toX(hotSt.u), botY0);
      ctx.stroke();
      ctx.restore();

      const zArr = new Float64Array(samples + 1);
      const cumPrev = new Float64Array(samples + 1);
      const cumNext = new Float64Array(samples + 1);
      for (let i = 0; i <= samples; i++) {
        zArr[i] = C_VIEW_MIN + (i / samples) * (C_VIEW_MAX - C_VIEW_MIN);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, botY0 - botH - 6, plotW, botH + 8);
      ctx.clip();
      for (let k = 0; k < activeK; k++) {
        const st = data.stamps[k];
        const isNewest = k === activeK - 1;
        for (let i = 0; i <= samples; i++) {
          cumNext[i] = cumPrev[i] + st.w * sampleC(data.g, zArr[i] - st.u);
        }
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const px = toX(zArr[i]);
          const py = toBotY(cumNext[i]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        for (let i = samples; i >= 0; i--) {
          ctx.lineTo(toX(zArr[i]), toBotY(cumPrev[i]));
        }
        ctx.closePath();
        if (isNewest) {
          ctx.globalAlpha = gDim;
          ctx.fillStyle = rgba(T.amber, gHl ? 0.85 : 0.72);
          ctx.strokeStyle = rgba(T.amber, 1);
          ctx.lineWidth = gHl ? 2.1 : 1.2;
        } else {
          ctx.globalAlpha = fDim;
          ctx.fillStyle = rgba(T.blue, (k % 2 === 0 ? 0.36 : 0.22) * (fHl ? 1.3 : 1));
          ctx.strokeStyle = rgba(T.blue, fHl ? 0.82 : 0.48);
          ctx.lineWidth = fHl ? 1.0 : 0.6;
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        cumPrev.set(cumNext);
      }

      ctx.save();
      ctx.globalAlpha = fgDim;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const px = toX(zArr[i]);
        const py = toBotY(sampleC(data.fg, zArr[i]));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      if (fgHl) {
        ctx.strokeStyle = rgba(T.purple, 0.28);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.purple, fgHl ? 1 : 0.96);
      ctx.lineWidth = fgHl ? 2.8 : 2.1;
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      let stackArea = 0;
      const dz = (C_VIEW_MAX - C_VIEW_MIN) / samples;
      for (let i = 0; i <= samples; i++) stackArea += cumPrev[i] * dz;
      slConvS.value = String(activeK);
      valConvS.textContent = `${activeK} / ${K}`;
      convReadout.textContent = `Stacked area = ${stackArea.toFixed(3)}  (newest: w = ${hotSt.w.toFixed(3)} at u = ${hotSt.u.toFixed(2)})`;
    }
  }

  convModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      convMode = (btn.dataset.mode as 'flip' | 'stamp') ?? 'flip';
      stampCount = convMode === 'stamp' ? 1 : stampCount;
      stampAccum = 0;
      stampHold = 0;
      convModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      updateConvLegend();
      drawConvLab();
    });
  });

  convPairBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      convPairKey = btn.dataset.pair ?? 'box_box';
      stampCount = 1;
      stampAccum = 0;
      stampHold = 0;
      convPairBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      syncConvSliderRange();
      drawConvLab();
    });
  });

  convPlayBtn.addEventListener('click', () => {
    convPlaying = !convPlaying;
    convPlayBtn.textContent = convPlaying ? 'Pause' : 'Play';
    convPlayBtn.setAttribute('aria-pressed', convPlaying ? 'true' : 'false');
  });

  slConvS.addEventListener('input', () => {
    convPlaying = false;
    convPlayBtn.textContent = 'Play';
    convPlayBtn.setAttribute('aria-pressed', 'false');
    if (convMode === 'flip') convS = Number(slConvS.value);
    else stampCount = Number(slConvS.value);
    drawConvLab();
  });

  function syncCltPlayBtn() {
    if (cltM >= M_TARGET && !cltRunning) {
      cltPlayBtn.textContent = 'Re-run';
      cltPlayBtn.setAttribute('aria-pressed', 'false');
    } else if (cltRunning) {
      cltPlayBtn.textContent = 'Pause';
      cltPlayBtn.setAttribute('aria-pressed', 'true');
    } else {
      cltPlayBtn.textContent = 'Stamp';
      cltPlayBtn.setAttribute('aria-pressed', 'false');
    }
  }

  function dropOneStamp() {
    const sn = Math.sqrt(cltN);
    let s = 0;
    for (let j = 0; j < cltN - 1; j++) {
      s += sampleBaseX(cltShape);
    }
    const shift = s / sn;

    for (let i = 0; i <= CLT_SAMPLES; i++) {
      cltAccum[i] += sn * evalBasePdf(cltShape, sn * cltZ[i] - s);
    }
    cltM += 1;

    if (cltEarlyShifts.length < EARLY_STACK_MAX) cltEarlyShifts.push(s);
    cltRecentStamps.push({ s, shift });
    if (cltRecentStamps.length > RECENT_MAX) cltRecentStamps.shift();
    cltLastShift = shift;
    if (shift < Z_MIN) {
      cltOffscreenCount += 1;
      cltLastOffscreen = 'left';
    } else if (shift > Z_MAX) {
      cltOffscreenCount += 1;
      cltLastOffscreen = 'right';
    } else {
      cltLastOffscreen = null;
    }
  }

  function resetCltSim(autoPlay: boolean) {
    cltAccum.fill(0);
    cltM = 0;
    cltStampBudget = 0;
    cltEarlyShifts = [];
    cltRecentStamps = [];
    cltOffscreenCount = 0;
    cltLastShift = null;
    cltLastOffscreen = null;

    if (reducedMotion && autoPlay) {
      for (let k = 0; k < 1500; k++) dropOneStamp();
      cltRunning = false;
    } else {
      cltRunning = Boolean(autoPlay);
    }
    syncCltPlayBtn();
    drawCLT();
  }

  function drawCLT() {
    const { ctx, w, h } = fitCanvas(cltCanvas, 340);
    const accent = cltShape === 'cauchy' ? T.crimson : T.blue;
    const sn = Math.sqrt(cltN);
    const narrow = w < 440;
    const tHl = activeHl === 'clt-scale' || activeHl === 'clt-limit' ? activeHl : null;
    const scaleHl = tHl === 'clt-scale';
    const limitHl = tHl === 'clt-limit';
    const empDim = limitHl ? 0.36 : 1;
    const normDim = scaleHl ? 0.32 : 1;

    const padL = 42;
    const padR = 14;
    const plotW = w - padL - padR;
    const topT = 24;
    const topH = 78;
    const topB = topT + topH;
    const botT = 126;
    const botH = 180;
    const botB = botT + botH;

    const toX = (z: number) => padL + ((z - Z_MIN) / (Z_MAX - Z_MIN)) * plotW;
    const toBotY = (y: number) => botB - (y / Y_MAX) * botH;
    const topScale = basePeak(cltShape) * 1.12;
    const toTopY = (v: number) => topB - (v / topScale) * topH;

    ctx.clearRect(0, 0, w, h);

    const labels: Record<string, string> = {
      box: 'Uniform Box',
      exp: 'Exponential',
      bimodal: 'Twin Peaks',
      cauchy: 'Cauchy (∞ var)',
    };
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.fillText(
      narrow
        ? `Top: ${labels[cltShape]} stamps (n=${cltN})`
        : `Top: Live random stamps gₘ(z) at shifts sₘ / √${cltN}  —  ${labels[cltShape]}`,
      padL,
      6,
    );

    let maxGap = 0;
    if (cltM > 0) {
      for (let i = 0; i <= CLT_SAMPLES; i++) {
        const d = Math.abs(cltAccum[i] / cltM - normalPdf(cltZ[i]));
        if (d > maxGap) maxGap = d;
      }
    }
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = cltShape === 'cauchy' ? rgba(T.crimson, 0.95) : rgba(T.fg, 0.85);
    if (cltShape === 'cauchy') {
      ctx.fillText(
        narrow
          ? `Off-screen: ${cltOffscreenCount}`
          : `Outliers off-screen: ${cltOffscreenCount} (never converges)`,
        padL + plotW,
        6,
      );
    } else if (cltM > 0) {
      ctx.fillText(
        narrow ? `gap: ${maxGap.toFixed(3)}` : `Max gap to N(0,1): ${maxGap.toFixed(3)}`,
        padL + plotW,
        6,
      );
    } else {
      ctx.fillText('M = 0', padL + plotW, 6);
    }

    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(padL, topT, plotW, topH);
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, topB);
    ctx.lineTo(padL + plotW, topB);
    ctx.stroke();

    ctx.save();
    if (limitHl) ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.rect(padL, topT, plotW, topH);
    ctx.clip();
    const rcLen = cltRecentStamps.length;
    for (let idx = 0; idx < rcLen; idx++) {
      const st = cltRecentStamps[idx];
      const isNewest = idx === rcLen - 1;
      const ageFrac = rcLen <= 1 ? 1 : idx / (rcLen - 1);
      const alpha = isNewest ? 0.5 : 0.06 + 0.16 * ageFrac;

      ctx.beginPath();
      ctx.moveTo(toX(Z_MIN), topB);
      for (let i = 0; i <= CLT_SAMPLES; i++) {
        ctx.lineTo(toX(cltZ[i]), toTopY(evalBasePdf(cltShape, sn * cltZ[i] - st.s)));
      }
      ctx.lineTo(toX(Z_MAX), topB);
      ctx.closePath();

      if (isNewest) {
        ctx.fillStyle = rgba(T.amber, alpha);
        ctx.fill();
        ctx.strokeStyle = rgba(T.amber, 0.98);
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else {
        ctx.fillStyle = rgba(accent, alpha * 0.55);
        ctx.fill();
        ctx.strokeStyle = rgba(accent, alpha * 1.15);
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    }
    ctx.restore();

    if (cltLastOffscreen) {
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(T.crimson, 0.95);
      if (cltLastOffscreen === 'left') {
        ctx.textAlign = 'left';
        ctx.fillText('← outlier', padL + 6, topT + 14);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText('outlier →', padL + plotW - 6, topT + 14);
      }
    }

    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.fillText(
      cltM <= EARLY_STACK_MAX && cltM > 0
        ? `Bottom: Stack of ${cltM} actual random stamps (weight 1/${cltM} each)`
        : `Bottom: Emergent overlap shadow f̂(z) = average of ${cltM.toLocaleString()} random stamps`,
      padL,
      108,
    );

    if (cltLastShift !== null && cltLastShift >= Z_MIN && cltLastShift <= Z_MAX) {
      const dropX = toX(cltLastShift);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.amber, cltM < 250 ? 0.72 : 0.38);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(dropX, topB);
      ctx.lineTo(dropX, botB);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const yt of [0, 0.2, 0.4]) {
      const py = toBotY(yt);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillText(yt.toFixed(1), padL - 7, py);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let zt = -4; zt <= 4; zt++) {
      ctx.fillStyle = rgba(T.muted, zt === 0 ? 1 : 0.85);
      ctx.fillText(zt > 0 ? `+${zt}` : String(zt), toX(zt), botB + 8);
    }

    ctx.strokeStyle = rgba(T.muted, 0.65);
    ctx.beginPath();
    ctx.moveTo(padL, toBotY(0));
    ctx.lineTo(padL + plotW, toBotY(0));
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, botT, plotW, botH);
    ctx.clip();

    if (cltM === 0) {
      ctx.font = '13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText('Click "+1 Stamp" or "Stamp" to drop random copies…', padL + plotW / 2, botT + botH * 0.56);
    } else if (cltM <= EARLY_STACK_MAX) {
      ctx.save();
      ctx.globalAlpha = empDim;
      const wK = 1 / cltM;
      const cumPrev = new Float64Array(CLT_SAMPLES + 1);
      const cumNext = new Float64Array(CLT_SAMPLES + 1);
      for (let k = 0; k < cltM; k++) {
        const sk = cltEarlyShifts[k];
        const isNewest = k === cltM - 1;
        for (let i = 0; i <= CLT_SAMPLES; i++) {
          cumNext[i] = cumPrev[i] + wK * sn * evalBasePdf(cltShape, sn * cltZ[i] - sk);
        }
        ctx.beginPath();
        for (let i = 0; i <= CLT_SAMPLES; i++) {
          const px = toX(cltZ[i]);
          const py = toBotY(cumNext[i]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        for (let i = CLT_SAMPLES; i >= 0; i--) {
          ctx.lineTo(toX(cltZ[i]), toBotY(cumPrev[i]));
        }
        ctx.closePath();
        if (isNewest) {
          ctx.fillStyle = rgba(T.amber, 0.55);
          ctx.fill();
          ctx.strokeStyle = rgba(T.amber, 0.95);
          ctx.lineWidth = 1.0;
          ctx.stroke();
        } else {
          ctx.fillStyle = rgba(accent, k % 2 === 0 ? 0.28 : 0.16);
          ctx.fill();
          ctx.strokeStyle = rgba(accent, 0.28);
          ctx.lineWidth = 0.45;
          ctx.stroke();
        }
        cumPrev.set(cumNext);
      }

      ctx.beginPath();
      for (let i = 0; i <= CLT_SAMPLES; i++) {
        const px = toX(cltZ[i]);
        const py = toBotY(cumPrev[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      if (scaleHl) {
        ctx.strokeStyle = rgba(accent, 0.28);
        ctx.lineWidth = 6.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(accent, 0.96);
      ctx.lineWidth = scaleHl ? 2.8 : 2.0;
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = empDim;
      const grad = ctx.createLinearGradient(0, toBotY(0.48), 0, toBotY(0));
      grad.addColorStop(0, rgba(accent, scaleHl ? (T.dark ? 0.4 : 0.34) : T.dark ? 0.3 : 0.26));
      grad.addColorStop(1, rgba(accent, 0.04));

      ctx.beginPath();
      ctx.moveTo(toX(Z_MIN), toBotY(0));
      for (let i = 0; i <= CLT_SAMPLES; i++) {
        ctx.lineTo(toX(cltZ[i]), toBotY(cltAccum[i] / cltM));
      }
      ctx.lineTo(toX(Z_MAX), toBotY(0));
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i <= CLT_SAMPLES; i++) {
        const px = toX(cltZ[i]);
        const py = toBotY(cltAccum[i] / cltM);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineJoin = 'round';
      if (scaleHl) {
        ctx.strokeStyle = rgba(accent, 0.28);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(accent, 0.96);
      ctx.lineWidth = scaleHl ? 3.0 : 2.2;
      ctx.stroke();

      if (cltRunning && cltLastShift !== null && cltLastShift >= Z_MIN && cltLastShift <= Z_MAX) {
        const fIdx = Math.round(((cltLastShift - Z_MIN) / (Z_MAX - Z_MIN)) * CLT_SAMPLES);
        const idx = Math.max(0, Math.min(CLT_SAMPLES, fIdx));
        ctx.fillStyle = rgba(T.amber, 0.95);
        ctx.beginPath();
        ctx.arc(toX(cltLastShift), toBotY(cltAccum[idx] / cltM), 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    if (scaleHl) {
      const yBar = toBotY(0.51);
      const xL = toX(-1);
      const xR = toX(1);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(accent, 0.52);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xL, yBar);
      ctx.lineTo(xL, botB);
      ctx.moveTo(xR, yBar);
      ctx.lineTo(xR, botB);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = rgba(accent, 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xL, yBar);
      ctx.lineTo(xR, yBar);
      ctx.moveTo(xL, yBar - 5);
      ctx.lineTo(xL, yBar + 5);
      ctx.moveTo(xR, yBar - 5);
      ctx.lineTo(xR, yBar + 5);
      ctx.stroke();

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(accent, 1);
      ctx.fillText(
        cltShape === 'cauchy' ? '∞ variance breaks σ√n scale' : 'width = 2 SD (scaled by 1/√n)',
        toX(0),
        yBar - 5,
      );
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = normDim;
    ctx.beginPath();
    for (let i = 0; i <= CLT_SAMPLES; i++) {
      const px = toX(cltZ[i]);
      const py = toBotY(normalPdf(cltZ[i]));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (limitHl) {
      ctx.strokeStyle = rgba(T.amber, 0.3);
      ctx.lineWidth = 7.5;
      ctx.stroke();
    }
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = rgba(T.amber, limitHl ? 1 : 0.95);
    ctx.lineWidth = limitHl ? 2.8 : 2.0;
    ctx.stroke();
    ctx.setLineDash([]);
    if (limitHl) {
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.fillText('N(0, 1)', toX(0), toBotY(normalPdf(0)) - 7);
    }
    ctx.restore();
    ctx.restore();

    slCltN.value = String(cltN);
    valCltN.textContent = `n = ${cltN}`;
    if (cltShape === 'cauchy') {
      cltStatus.textContent = `M = ${cltM.toLocaleString()} stamps · ${cltOffscreenCount} off-screen`;
    } else if (cltM >= M_TARGET) {
      cltStatus.textContent = `M = ${cltM.toLocaleString()} stamps · done`;
    } else {
      cltStatus.textContent = `M = ${cltM.toLocaleString()} / ${M_TARGET.toLocaleString()} stamps`;
    }
  }

  cltShapeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      cltShape = btn.dataset.shape ?? 'box';
      cltShapeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      syncSwatches();
      resetCltSim(true);
    });
  });

  cltPlayBtn.addEventListener('click', () => {
    if (cltM >= M_TARGET) {
      resetCltSim(true);
      return;
    }
    cltRunning = !cltRunning;
    syncCltPlayBtn();
    drawCLT();
  });

  cltStepBtn.addEventListener('click', () => {
    cltRunning = false;
    dropOneStamp();
    syncCltPlayBtn();
    drawCLT();
  });

  cltClearBtn.addEventListener('click', () => resetCltSim(false));

  slCltN.addEventListener('input', () => {
    cltN = Number(slCltN.value);
    resetCltSim(true);
  });

  let lastTs: number | null = null;
  let rafId = 0;
  let disposed = false;

  function frame(ts: number) {
    if (disposed) return;
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (convPlaying) {
      if (convMode === 'flip') {
        convS += convDir * 0.72 * dt;
        if (convS >= 2.6) {
          convS = 2.6;
          convDir = -1;
        }
        if (convS <= -2.6) {
          convS = -2.6;
          convDir = 1;
        }
        drawConvLab();
      } else {
        const K = getConvPair(convPairKey).stamps.length;
        if (stampHold > 0) {
          stampHold -= dt;
          if (stampHold <= 0) {
            stampCount = 1;
            drawConvLab();
          }
        } else {
          const rate = K <= 2 ? 0.85 : 3.2;
          stampAccum += rate * dt;
          if (stampAccum >= 1) {
            stampAccum -= 1;
            if (stampCount < K) stampCount++;
            else stampHold = 1.6;
            drawConvLab();
          }
        }
      }
    }

    if (cltRunning && cltM < M_TARGET) {
      const rate = cltM < 8 ? 2.6 : cltM < 30 ? 16 : cltM < 250 ? 140 : 720;
      cltStampBudget += rate * dt;
      const nDrop = Math.min(M_TARGET - cltM, Math.floor(cltStampBudget));
      if (nDrop > 0) {
        cltStampBudget -= nDrop;
        for (let i = 0; i < nDrop; i++) dropOneStamp();
        if (cltM >= M_TARGET) {
          cltRunning = false;
          syncCltPlayBtn();
        }
        drawCLT();
      }
    }
    rafId = requestAnimationFrame(frame);
  }

  getConvPair('box_box');
  syncSwatches();
  drawDice();
  drawConvLab();
  resetCltSim(!reducedMotion);
  convPlayBtn.textContent = convPlaying ? 'Pause' : 'Play';
  convPlayBtn.setAttribute('aria-pressed', convPlaying ? 'true' : 'false');

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawDice();
    drawConvLab();
    drawCLT();
  });
  const offResize = observeResize([diceCanvas, convCanvas, cltCanvas], () => {
    drawDice();
    drawConvLab();
    drawCLT();
  });
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawDice();
    drawConvLab();
    drawCLT();
  });

  rafId = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    if (diceTimer !== null) window.clearInterval(diceTimer);
    offMathHl();
    offTheme();
    offResize();
  };
}
