import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'hop-grid': {
    label: 'Hopfield Binary State x',
    tip: 'Click any pixel to flip $+1 \\leftrightarrow -1$; asynchronous updates align each unit with its neighbors&rsquo; weighted vote.',
    color: 'blue',
  },
  'lyapunov-energy': {
    label: 'Lyapunov Energy E(x)',
    tip: 'Global energy $-\\tfrac{1}{2}\\mathbf{x}^\\top W\\mathbf{x}$; every asynchronous flip obeys $\\Delta E \\le 0$, rolling strictly downhill.',
    color: 'teal',
  },
  'memory-overlap': {
    label: 'Pattern Overlap m_μ',
    tip: 'Normalized dot product $\\tfrac{1}{N}\\mathbf{x}^\\top \\boldsymbol{\\xi}^{(\\mu)}$: $+1$ matches the memory, $-1$ matches its inverted twin.',
    color: 'amber',
  },
  'alpha-cliff': {
    label: 'Critical Capacity α_c ≈ 0.138',
    tip: 'Beyond $K/N \\approx 0.14$ random patterns, crosstalk overwhelms Hebbian valleys and destroys clean recall.',
    color: 'crimson',
  },
  'ghost-state': {
    label: 'Spurious Ghost Attractor',
    tip: 'Mixed local minimum created by overlapping patterns once load exceeds capacity; recall stalls partway ($|m| < 1$).',
    color: 'amber',
  },
  'boltz-prob': {
    label: 'Exact Boltzmann Law',
    tip: 'Equilibrium probability $\\exp(-E(\\mathbf{x})/T)/Z(T)$ assigning exponentially more mass to low-energy valleys at low $T$.',
    color: 'teal',
  },
  'gibbs-freq': {
    label: 'Empirical Gibbs Frequency',
    tip: 'Observed visit fraction from single-site stochastic updates; converges smoothly onto the exact Boltzmann bars.',
    color: 'amber',
  },
  'temp-knob': {
    label: 'Temperature T',
    tip: 'Low $T$ freezes chains inside ground valleys; high $T$ flattens energy differences so the chain freely explores all $16$ states.',
    color: 'crimson',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'hb-q1':
    'Symmetric zero-diagonal weights guarantee $\\Delta E = -2 x_i h_i \\le 0$ on every single asynchronous flip, so the state rolls strictly downhill into a fixed-point attractor.',
  'hb-q2':
    'Past $\\alpha_c \\approx 0.138$ ($K \\approx 7$ at $N=49$), crosstalk from other stored patterns overwhelms the true signal, creating spurious ghost blends ($0\\%$ perfect recall at $K=14$).',
  'hb-q3':
    'At $T = 0.4$, $99.6\\%$ of mass sits in the two twin valleys ($H = 1.048$ bits). At $T = 5.0$, energy barriers flatten out and $H = 3.951$ approaches the uniform ceiling $\\log_2 16 = 4.000$ bits.',
};

const PAT_H = [
  1, -1, -1, -1, -1, -1, 1,
  1, -1, -1, -1, -1, -1, 1,
  1, -1, -1, -1, -1, -1, 1,
  1, 1, 1, 1, 1, 1, 1,
  1, -1, -1, -1, -1, -1, 1,
  1, -1, -1, -1, -1, -1, 1,
  1, -1, -1, -1, -1, -1, 1,
];
const PAT_T = [
  1, 1, 1, 1, 1, 1, 1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
];
const PAT_X = [
  1, -1, -1, -1, -1, -1, 1,
  -1, 1, -1, -1, -1, 1, -1,
  -1, -1, 1, -1, 1, -1, -1,
  -1, -1, -1, 1, -1, -1, -1,
  -1, -1, 1, -1, 1, -1, -1,
  -1, 1, -1, -1, -1, 1, -1,
  1, -1, -1, -1, -1, -1, 1,
];
const GLYPHS: Record<'H' | 'T' | 'X', number[]> = { H: PAT_H, T: PAT_T, X: PAT_X };
const N_HOP = 49;

function buildHopfieldW(pats: number[][]): number[][] {
  const n = pats[0].length;
  const W: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      let s = 0;
      for (const p of pats) s += p[i] * p[j];
      W[i][j] = s / n;
    }
  }
  return W;
}

function hopEnergy(W: number[][], x: number[]): number {
  let e = 0;
  for (let i = 0; i < x.length; i++) {
    let row = 0;
    for (let j = 0; j < x.length; j++) row += W[i][j] * x[j];
    e += x[i] * row;
  }
  return -0.5 * e;
}

function overlap(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s / a.length;
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;
  let recallTimer: number | null = null;
  let boltzTimer: number | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-hop-on').style.background = rgba(T.blue, 0.92);
    q('#sw-hop-en').style.background = rgba(T.teal, 0.92);
    q('#sw-hop-ov').style.background = rgba(T.amber, 0.92);
    q('#sw-hc-cliff').style.background = rgba(T.crimson, 0.92);
    q('#sw-hc-ov').style.background = rgba(T.amber, 0.92);
    q('#sw-bz-ex').style.background = rgba(T.teal, 0.92);
    q('#sw-bz-mc').style.background = rgba(T.amber, 0.92);
    q('#sw-bz-cur').style.background = rgba(T.crimson, 0.92);
  }

  // =========================================================================
  // Stage 01 — Click-to-Corrupt Hopfield 7x7 Recall & Lyapunov Energy
  // =========================================================================
  const hopCanvas = q<HTMLCanvasElement>('#canvas-hopfield');
  const hopPatBtns = qa<HTMLButtonElement>('.hop-pat');
  const btnCorrupt = q<HTMLButtonElement>('#btn-hop-corrupt');
  const btnStep = q<HTMLButtonElement>('#btn-hop-step');
  const btnRun = q<HTMLButtonElement>('#btn-hop-run');
  const hopReadout = q('#hop-readout');
  const hopEq = q('#hop-eq');

  const W_HOP = buildHopfieldW([PAT_H, PAT_T, PAT_X]);
  let hopState = [...PAT_H];
  let hopEnergyHist: number[] = [hopEnergy(W_HOP, hopState)];
  let hopCursor = 0;
  let hopSeed = 7;
  let hopGridBox = { x: 24, y: 34, size: 210 };

  function stopRecall() {
    if (recallTimer !== null) {
      window.clearInterval(recallTimer);
      recallTimer = null;
    }
  }

  function stepOneFlip(): boolean {
    for (let k = 0; k < N_HOP; k++) {
      const i = (hopCursor + k) % N_HOP;
      let field = 0;
      for (let j = 0; j < N_HOP; j++) field += W_HOP[i][j] * hopState[j];
      const nxt = field >= 0 ? 1 : -1;
      if (nxt !== hopState[i]) {
        hopState[i] = nxt;
        hopCursor = (i + 1) % N_HOP;
        hopEnergyHist.push(hopEnergy(W_HOP, hopState));
        if (hopEnergyHist.length > 60) hopEnergyHist.shift();
        return true;
      }
    }
    return false;
  }

  function drawHop() {
    const rectW = Math.max(260, Math.floor(hopCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 340;
    syncCanvasHeight(hopCanvas, cssH);
    const { ctx, w, h } = fitCanvas(hopCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlGrid = activeHl === 'hop-grid';
    const hlEn = activeHl === 'lyapunov-energy';
    const hlOv = activeHl === 'memory-overlap';

    const padL = 24;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.44), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 195 + 50, w: w - padL - padR, h: h - (padT + 195 + 50) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left: 7x7 clickable binary grid
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('7×7 State Grid (click pixels to flip)', lBox.x, lBox.y - 22);

    const sq = Math.min(lBox.w, lBox.h - 12);
    const gx = lBox.x + (lBox.w - sq) / 2;
    const gy = lBox.y + 4;
    hopGridBox = { x: gx, y: gy, size: sq };
    const cell = sq / 7;

    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const v = hopState[r * 7 + c];
        ctx.fillStyle = v > 0 ? rgba(T.blue, hlGrid ? 1 : 0.88) : rgba(T.surface, 1);
        ctx.fillRect(gx + c * cell + 1.5, gy + r * cell + 1.5, cell - 3, cell - 3);
        ctx.strokeStyle = rgba(T.border, 0.85);
        ctx.lineWidth = 1;
        ctx.strokeRect(gx + c * cell + 1.5, gy + r * cell + 1.5, cell - 3, cell - 3);
      }
    }

    // Right top: Lyapunov energy history curve
    const eTop = rBox.y;
    const eH = Math.round(rBox.h * 0.50);
    const eMin = -26;
    const eMax = 4;
    const toEX = (i: number) => rBox.x + (i / Math.max(1, hopEnergyHist.length - 1)) * rBox.w;
    const toEY = (e: number) => eTop + eH - ((clamp(e, eMin, eMax) - eMin) / (eMax - eMin)) * eH;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Lyapunov Energy E(t)  (≤ 0 step)', rBox.x, eTop - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, eTop);
    ctx.lineTo(rBox.x, eTop + eH);
    ctx.lineTo(rBox.x + rBox.w, eTop + eH);
    ctx.stroke();

    ctx.beginPath();
    hopEnergyHist.forEach((ev, i) => {
      const px = hopEnergyHist.length === 1 ? rBox.x + rBox.w / 2 : toEX(i);
      const py = toEY(ev);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = rgba(T.teal, hlEn ? 1 : 0.92);
    ctx.lineWidth = hlEn ? 3.5 : 2.4;
    ctx.stroke();

    const curE = hopEnergyHist[hopEnergyHist.length - 1];
    ctx.beginPath();
    ctx.arc(hopEnergyHist.length === 1 ? rBox.x + rBox.w / 2 : rBox.x + rBox.w, toEY(curE), 5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fill();

    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`E = ${curE.toFixed(2)}`, rBox.x + rBox.w, eTop + 4);

    // Right bottom: overlap bars for H, T, X
    const oTop = eTop + eH + 34;
    const oH = rBox.y + rBox.h - oTop;
    const names: Array<'H' | 'T' | 'X'> = ['H', 'T', 'X'];
    const ovs = names.map((nm) => overlap(hopState, GLYPHS[nm]));
    const slotW = rBox.w / 3;
    const bw = Math.min(44, slotW * 0.45);
    const midY = oTop + oH * 0.55;

    ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Overlap m_μ with Stored Memories', rBox.x, oTop - 20);

    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, midY);
    ctx.lineTo(rBox.x + rBox.w, midY);
    ctx.stroke();

    names.forEach((nm, i) => {
      const m = ovs[i];
      const cx = rBox.x + (i + 0.5) * slotW;
      const len = m * (oH * 0.42);
      const col = m >= 0.98 ? T.teal : T.amber;
      ctx.fillStyle = rgba(col, hlOv ? 0.98 : 0.78);
      ctx.fillRect(cx - bw / 2, len >= 0 ? midY - len : midY, bw, Math.max(2, Math.abs(len)));
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${nm}: ${m.toFixed(2)}`, cx, oTop + oH + 4);
    });

    const bestIdx = ovs.reduce((bi, v, i) => (Math.abs(v) > Math.abs(ovs[bi]) ? i : bi), 0);
    hopReadout.textContent = `E(x) = ${curE.toFixed(2)} | Closest: ${names[bestIdx]} (m = ${ovs[bestIdx].toFixed(2)}) | steps = ${hopEnergyHist.length - 1}`;
    hopEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">State</span>` +
      renderInlineMath(
        `\\hl{lyapunov-energy}{teal}{E=${curE.toFixed(1)}} \\; \\hl{memory-overlap}{amber}{m_{H,T,X}=(${ovs[0].toFixed(2)},${ovs[1].toFixed(2)},${ovs[2].toFixed(2)})}`,
        false,
      ) +
      `</div>`;
  }

  hopCanvas.style.cursor = 'pointer';
  hopCanvas.addEventListener('click', (ev) => {
    stopRecall();
    const rect = hopCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= hopGridBox.x &&
      px < hopGridBox.x + hopGridBox.size &&
      py >= hopGridBox.y &&
      py < hopGridBox.y + hopGridBox.size
    ) {
      const c = clamp(Math.floor(((px - hopGridBox.x) / hopGridBox.size) * 7), 0, 6);
      const r = clamp(Math.floor(((py - hopGridBox.y) / hopGridBox.size) * 7), 0, 6);
      const idx = r * 7 + c;
      hopState[idx] = -hopState[idx];
      hopEnergyHist.push(hopEnergy(W_HOP, hopState));
      if (hopEnergyHist.length > 60) hopEnergyHist.shift();
      drawHop();
    }
  });

  hopPatBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopRecall();
      const pat = (btn.dataset.pat as 'H' | 'T' | 'X') ?? 'H';
      hopState = [...GLYPHS[pat]];
      hopEnergyHist = [hopEnergy(W_HOP, hopState)];
      hopCursor = 0;
      hopPatBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawHop();
    });
  });
  btnCorrupt.addEventListener('click', () => {
    stopRecall();
    const rng = createSeededRng(hopSeed++);
    const idxs = Array.from({ length: N_HOP }, (_, i) => i);
    for (let k = 0; k < 10; k++) {
      const pick = k + Math.floor(rng() * (N_HOP - k));
      [idxs[k], idxs[pick]] = [idxs[pick], idxs[k]];
      hopState[idxs[k]] = -hopState[idxs[k]];
    }
    hopEnergyHist.push(hopEnergy(W_HOP, hopState));
    if (hopEnergyHist.length > 60) hopEnergyHist.shift();
    drawHop();
  });
  btnStep.addEventListener('click', () => {
    stopRecall();
    stepOneFlip();
    drawHop();
  });
  btnRun.addEventListener('click', () => {
    stopRecall();
    if (prefersReducedMotion()) {
      for (let k = 0; k < 60 && stepOneFlip(); k++) { /* instant settle */ }
      drawHop();
      return;
    }
    recallTimer = window.setInterval(() => {
      const moved = stepOneFlip();
      drawHop();
      if (!moved) stopRecall();
    }, 95);
  });

  // =========================================================================
  // Stage 02 — Storage Capacity Phase Transition (~0.14N)
  // =========================================================================
  const capCanvas = q<HTMLCanvasElement>('#canvas-hop-cap');
  const hcPresetBtns = qa<HTMLButtonElement>('.hc-preset');
  const slHcK = q<HTMLInputElement>('#sl-hc-k');
  const valHcK = q('#val-hc-k');
  const hcReadout = q('#hc-readout');
  const hcEq = q('#hc-eq');

  let hcK = 3;

  // Precompute deterministic capacity curve (N = 49, K = 1..15, 20 trials each)
  const capResults: Array<{
    k: number;
    alpha: number;
    meanOv: number;
    perfect: number;
    exTarget: number[];
    exCue: number[];
    exFinal: number[];
  }> = [];

  for (let k = 1; k <= 15; k++) {
    const rng = createSeededRng(4200 + k * 37);
    let sumOv = 0;
    let sumPerf = 0;
    let exTarget: number[] = [];
    let exCue: number[] = [];
    let exFinal: number[] = [];
    for (let tr = 0; tr < 20; tr++) {
      const M: number[][] = Array.from({ length: k }, () =>
        Array.from({ length: N_HOP }, () => (rng() < 0.5 ? -1 : 1)),
      );
      const Wm = buildHopfieldW(M);
      const cue = [...M[0]];
      const pool = Array.from({ length: N_HOP }, (_, i) => i);
      for (let f = 0; f < 5; f++) {
        const pick = f + Math.floor(rng() * (N_HOP - f));
        [pool[f], pool[pick]] = [pool[pick], pool[f]];
        cue[pool[f]] = -cue[pool[f]];
      }
      const x = [...cue];
      for (let sw = 0; sw < 4; sw++) {
        for (let i = 0; i < N_HOP; i++) {
          let s = 0;
          for (let j = 0; j < N_HOP; j++) s += Wm[i][j] * x[j];
          x[i] = s >= 0 ? 1 : -1;
        }
      }
      const ov = Math.abs(overlap(x, M[0]));
      sumOv += ov;
      if (ov >= 0.999) sumPerf += 1;
      if (tr === 0 || (k >= 10 && ov < 0.8 && exFinal.length === 0)) {
        exTarget = [...M[0]];
        exCue = [...cue];
        exFinal = [...x];
      }
    }
    capResults.push({
      k,
      alpha: k / N_HOP,
      meanOv: sumOv / 20,
      perfect: sumPerf / 20,
      exTarget,
      exCue,
      exFinal,
    });
  }

  function drawMiniGrid(
    ctx: CanvasRenderingContext2D,
    pat: number[],
    x0: number,
    y0: number,
    sz: number,
    label: string,
    diffAgainst?: number[],
  ) {
    const c = sz / 7;
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 7; col++) {
        const i = r * 7 + col;
        const mismatch = diffAgainst && diffAgainst[i] !== pat[i];
        ctx.fillStyle = mismatch
          ? rgba(T.crimson, 0.88)
          : pat[i] > 0
            ? rgba(T.blue, 0.88)
            : rgba(T.surface, 1);
        ctx.fillRect(x0 + col * c + 0.8, y0 + r * c + 0.8, c - 1.6, c - 1.6);
      }
    }
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, sz, sz);
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.88);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(label, x0 + sz / 2, y0 + sz + 5);
  }

  function drawCap() {
    const rectW = Math.max(260, Math.floor(capCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 335;
    syncCanvasHeight(capCanvas, cssH);
    const { ctx, w, h } = fitCanvas(capCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlCliff = activeHl === 'alpha-cliff';
    const hlGhost = activeHl === 'ghost-state';

    const padL = 36;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 175 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 36) * 0.56), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 175 + 52, w: w - padL - padR, h: h - (padT + 175 + 52) - padB }
      : { x: lBox.x + lBox.w + 36, y: padT, w: w - (lBox.x + lBox.w + 36) - padR, h: h - padT - padB };

    // Left: phase-transition recall curve
    const toLX = (a: number) => lBox.x + ((a - 0.01) / 0.32) * lBox.w;
    const toLY = (v: number) => lBox.y + lBox.h - ((v - 0.45) / 0.60) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Recall Overlap |m| vs. Load α = K/N', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y);
    ctx.lineTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Critical cliff α_c = 0.138
    const cliffX = toLX(0.138);
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.crimson, 0.95);
    ctx.lineWidth = hlCliff ? 3.2 : 2.0;
    ctx.beginPath();
    ctx.moveTo(cliffX, lBox.y);
    ctx.lineTo(cliffX, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('α_c ≈ 0.14', cliffX + 4, lBox.y + 4);

    ctx.beginPath();
    capResults.forEach((pt, i) => {
      const px = toLX(pt.alpha);
      const py = toLY(pt.meanOv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = rgba(T.amber, 0.96);
    ctx.lineWidth = hlGhost ? 3.2 : 2.4;
    ctx.stroke();

    const cur = capResults[hcK - 1];
    ctx.beginPath();
    ctx.arc(toLX(cur.alpha), toLY(cur.meanOv), 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(cur.alpha > 0.14 ? T.crimson : T.teal, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0.05, 0.14, 0.22, 0.3].forEach((at) => ctx.fillText(at.toFixed(2), toLX(at), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0.5, 0.75, 1.0].forEach((mt) => ctx.fillText(mt.toFixed(2), lBox.x - 6, toLY(mt)));

    // Right: Target -> Cue -> Final example grids
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Sample Recall at K = ${hcK}`, rBox.x, rBox.y - 22);

    const gSz = Math.min(82, Math.floor((rBox.w - 24) / 3), rBox.h - 46);
    const totalW = gSz * 3 + 20;
    const gx0 = rBox.x + (rBox.w - totalW) / 2;
    const gy0 = rBox.y + Math.max(10, (rBox.h - gSz - 32) / 2);
    drawMiniGrid(ctx, cur.exTarget, gx0, gy0, gSz, 'Target');
    drawMiniGrid(ctx, cur.exCue, gx0 + gSz + 10, gy0, gSz, '5 Flips', cur.exTarget);
    const inv = overlap(cur.exFinal, cur.exTarget) < 0 ? cur.exTarget.map((v) => -v) : cur.exTarget;
    drawMiniGrid(ctx, cur.exFinal, gx0 + (gSz + 10) * 2, gy0, gSz, 'Recalled', inv);

    valHcK.textContent = `K = ${hcK} (α = ${cur.alpha.toFixed(3)})`;
    hcReadout.textContent = `mean |m| = ${cur.meanOv.toFixed(3)} | perfect = ${(cur.perfect * 100).toFixed(0)}% | ${cur.alpha > 0.14 ? 'OVERLOADED' : 'SAFE'}`;
    hcEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Load</span>` +
      renderInlineMath(
        `\\hl{alpha-cliff}{crimson}{\\alpha = ${cur.alpha.toFixed(3)}} \\;(${cur.alpha > 0.138 ? '> 0.138' : '\\le 0.138'}), \\qquad \\hl{ghost-state}{amber}{\\overline{|m|} = ${cur.meanOv.toFixed(3)}}`,
        false,
      ) +
      `</div>`;
  }

  hcPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      hcK = Number(btn.dataset.k ?? '3');
      slHcK.value = String(hcK);
      hcPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawCap();
    });
  });
  slHcK.addEventListener('input', () => {
    hcK = Number(slHcK.value);
    hcPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawCap();
  });

  // =========================================================================
  // Stage 03 — 4-Unit Boltzmann Machine & Gibbs Sampling
  // =========================================================================
  const bzCanvas = q<HTMLCanvasElement>('#canvas-boltzmann');
  const bzTempBtns = qa<HTMLButtonElement>('.bz-temp');
  const btnBz200 = q<HTMLButtonElement>('#btn-bz-200');
  const btnBzAuto = q<HTMLButtonElement>('#btn-bz-auto');
  const btnBzReset = q<HTMLButtonElement>('#btn-bz-reset');
  const slBzT = q<HTMLInputElement>('#sl-bz-t');
  const valBzT = q('#val-bz-t');
  const bzReadout = q('#bz-readout');
  const bzEq = q('#bz-eq');

  const W_BZ = [
    [0, 0.6, -0.4, -0.4],
    [0.6, 0, -0.4, -0.4],
    [-0.4, -0.4, 0, 0.6],
    [-0.4, -0.4, 0.6, 0],
  ];
  const BZ_STATES: number[][] = [];
  for (let mask = 0; mask < 16; mask++) {
    BZ_STATES.push([
      mask & 8 ? 1 : -1,
      mask & 4 ? 1 : -1,
      mask & 2 ? 1 : -1,
      mask & 1 ? 1 : -1,
    ]);
  }
  const BZ_ENERGIES = BZ_STATES.map((s) => hopEnergy(W_BZ, s));
  const BZ_ORDER = Array.from({ length: 16 }, (_, i) => i).sort((a, b) => BZ_ENERGIES[a] - BZ_ENERGIES[b]);

  let bzT = 1.0;
  let bzCurState = 12; // [1,1,-1,-1]
  let bzCounts = new Float64Array(16);
  let bzTotal = 0;
  let bzRng = createSeededRng(2026);
  let bzAutoOn = false;

  function stepGibbs(nSteps: number) {
    const s = [...BZ_STATES[bzCurState]];
    for (let st = 0; st < nSteps; st++) {
      const i = Math.floor(bzRng() * 4);
      let h = 0;
      for (let j = 0; j < 4; j++) h += W_BZ[i][j] * s[j];
      const pPlus = 1 / (1 + Math.exp((-2 * h) / bzT));
      s[i] = bzRng() < pPlus ? 1 : -1;
      const idx = (s[0] > 0 ? 8 : 0) + (s[1] > 0 ? 4 : 0) + (s[2] > 0 ? 2 : 0) + (s[3] > 0 ? 1 : 0);
      bzCurState = idx;
      bzCounts[idx] += 1;
      bzTotal += 1;
    }
  }
  stepGibbs(80);

  function stopBoltz() {
    bzAutoOn = false;
    btnBzAuto.setAttribute('aria-pressed', 'false');
    if (boltzTimer !== null) {
      window.clearInterval(boltzTimer);
      boltzTimer = null;
    }
  }

  function drawBz() {
    const rectW = Math.max(260, Math.floor(bzCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 340;
    syncCanvasHeight(bzCanvas, cssH);
    const { ctx, w, h } = fitCanvas(bzCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlEx = activeHl === 'boltz-prob';
    const hlMc = activeHl === 'gibbs-freq';
    const hlTemp = activeHl === 'temp-knob';

    const ws = BZ_ENERGIES.map((e) => Math.exp(-e / bzT));
    const Z = ws.reduce((a, b) => a + b, 0);
    const exactPs = ws.map((wv) => wv / Z);
    const eAvg = exactPs.reduce((s, p, i) => s + p * BZ_ENERGIES[i], 0);
    const hBits = -exactPs.reduce((s, p) => (p > 1e-12 ? s + p * Math.log2(p) : s), 0);

    const padL = 32;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 185 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 36) * 0.62), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 185 + 50, w: w - padL - padR, h: h - (padT + 185 + 50) - padB }
      : { x: lBox.x + lBox.w + 36, y: padT, w: w - (lBox.x + lBox.w + 36) - padR, h: h - padT - padB };

    // Left: 16 states sorted by energy
    const pMax = Math.max(0.25, ...exactPs, ...Array.from(bzCounts).map((c) => (bzTotal > 0 ? c / bzTotal : 0))) * 1.12;
    const toLY = (p: number) => lBox.y + lBox.h - (p / pMax) * lBox.h;
    const slotW = lBox.w / 16;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('All 16 States (Low E → High E)', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    BZ_ORDER.forEach((stIdx, pos) => {
      const bx = lBox.x + pos * slotW;
      const pe = exactPs[stIdx];
      const pm = bzTotal > 0 ? bzCounts[stIdx] / bzTotal : 0;
      const isCur = stIdx === bzCurState;

      ctx.fillStyle = rgba(T.teal, hlMc ? 0.35 : hlEx ? 0.98 : 0.72);
      ctx.fillRect(bx + 1, toLY(pe), Math.max(2, slotW - 3), lBox.y + lBox.h - toLY(pe));

      ctx.fillStyle = rgba(T.amber, hlEx ? 0.4 : hlMc ? 0.98 : 0.85);
      const mh = Math.max(2, lBox.y + lBox.h - toLY(pm));
      ctx.fillRect(bx + slotW * 0.25, lBox.y + lBox.h - mh, Math.max(2, slotW * 0.5), 3.5);

      if (isCur) {
        ctx.strokeStyle = rgba(T.crimson, 1);
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 0.5, lBox.y + 4, slotW - 1, lBox.h - 4);
      }
    });

    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('E = −2.8', lBox.x, lBox.y + lBox.h + 7);
    ctx.textAlign = 'right';
    ctx.fillText('E = +1.2', lBox.x + lBox.w, lBox.y + lBox.h + 7);
    ctx.textBaseline = 'middle';
    ctx.fillText(pMax.toFixed(2), lBox.x - 5, lBox.y + 6);
    ctx.fillText('0', lBox.x - 5, lBox.y + lBox.h);

    // Right: 4-node undirected Boltzmann machine diagram
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('4-Unit Network (live state)', rBox.x, rBox.y - 22);

    const cx = rBox.x + rBox.w / 2;
    const cy = rBox.y + rBox.h / 2 - 6;
    const rad = Math.min(rBox.w, rBox.h) * 0.30;
    const nodes: Array<[number, number]> = [
      [cx - rad, cy - rad],
      [cx + rad, cy - rad],
      [cx - rad, cy + rad],
      [cx + rad, cy + rad],
    ];
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const wgt = W_BZ[i][j];
        ctx.beginPath();
        ctx.moveTo(nodes[i][0], nodes[i][1]);
        ctx.lineTo(nodes[j][0], nodes[j][1]);
        ctx.strokeStyle = rgba(wgt > 0 ? T.teal : T.crimson, hlTemp ? 0.98 : 0.72);
        ctx.lineWidth = wgt > 0 ? 3.2 : 2.0;
        ctx.stroke();
      }
    }
    const curBits = BZ_STATES[bzCurState];
    nodes.forEach(([nx, ny], i) => {
      const up = curBits[i] > 0;
      ctx.beginPath();
      ctx.arc(nx, ny, 16, 0, Math.PI * 2);
      ctx.fillStyle = up ? rgba(T.blue, 0.92) : rgba(T.surface, 1);
      ctx.fill();
      ctx.strokeStyle = rgba(T.crimson, up ? 0.3 : 0.75);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = up ? rgba(T.card, 1) : rgba(T.fg, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(up ? '+' : '−', nx, ny);
    });

    const bitStr = curBits.map((b) => (b > 0 ? '+' : '−')).join('');
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.94);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`[${bitStr}]  E = ${BZ_ENERGIES[bzCurState].toFixed(1)}`, cx, rBox.y + rBox.h - 8);

    valBzT.textContent = `T = ${bzT.toFixed(2)}`;
    bzReadout.textContent = `samples = ${bzTotal} | ⟨E⟩ = ${eAvg.toFixed(3)} | H(T) = ${hBits.toFixed(3)} b | Z = ${Z > 999 ? Z.toExponential(2) : Z.toFixed(2)}`;
    bzEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Thermal</span>` +
      renderInlineMath(
        `\\hl{temp-knob}{crimson}{T=${bzT.toFixed(2)}}, \\; \\hl{boltz-prob}{teal}{p_{\\max}=${Math.max(...exactPs).toFixed(3)}}, \\; H=${hBits.toFixed(2)}\\text{ b}`,
        false,
      ) +
      `</div>`;
  }

  bzTempBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bzT = Number(btn.dataset.t ?? '1.0');
      slBzT.value = String(bzT);
      bzCounts.fill(0);
      bzTotal = 0;
      stepGibbs(80);
      bzTempBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawBz();
    });
  });
  slBzT.addEventListener('input', () => {
    bzT = Number(slBzT.value);
    bzCounts.fill(0);
    bzTotal = 0;
    stepGibbs(80);
    bzTempBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawBz();
  });
  btnBz200.addEventListener('click', () => {
    stepGibbs(200);
    drawBz();
  });
  btnBzReset.addEventListener('click', () => {
    stopBoltz();
    bzCounts.fill(0);
    bzTotal = 0;
    bzRng = createSeededRng(2026);
    stepGibbs(40);
    drawBz();
  });
  btnBzAuto.addEventListener('click', () => {
    if (bzAutoOn) {
      stopBoltz();
      return;
    }
    if (prefersReducedMotion()) {
      stepGibbs(400);
      drawBz();
      return;
    }
    bzAutoOn = true;
    btnBzAuto.setAttribute('aria-pressed', 'true');
    boltzTimer = window.setInterval(() => {
      stepGibbs(12);
      drawBz();
    }, 100);
  });

  function drawAll() {
    drawHop();
    drawCap();
    drawBz();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([hopCanvas, capCanvas, bzCanvas], drawAll);
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawAll();
  });

  return () => {
    stopRecall();
    stopBoltz();
    offMathHl();
    offTheme();
    offResize();
  };
}
