import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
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

function vecMat(v: number[], P: number[][]): number[] {
  const n = v.length;
  const out = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) out[j] += v[i] * P[i][j];
  }
  return out;
}

function tvDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return 0.5 * s;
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
  const padX = 6;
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

function traceEllipse(
  ctx: CanvasRenderingContext2D,
  s11: number,
  s12: number,
  s22: number,
  c: number,
  toX: (x: number) => number,
  toY: (y: number) => number,
): void {
  const l11 = Math.sqrt(Math.max(1e-9, s11));
  const l21 = s12 / l11;
  const l22 = Math.sqrt(Math.max(1e-9, s22 - l21 * l21));
  ctx.beginPath();
  for (let k = 0; k <= 80; k++) {
    const th = (k / 80) * Math.PI * 2;
    const u = Math.cos(th) * c;
    const v = Math.sin(th) * c;
    const px = toX(l11 * u);
    const py = toY(l21 * u + l22 * v);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function computeEss(trace: number[], maxLag = 40): { ac1: number; ess: number } {
  const n = trace.length;
  const mean = trace.reduce((a, b) => a + b, 0) / n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (trace[i] - mean) ** 2;
  v /= n;
  if (v < 1e-12) return { ac1: 0, ess: 1 };
  let ac1 = 0;
  let sumAc = 0;
  for (let k = 1; k <= Math.min(maxLag, n - 2); k++) {
    let c = 0;
    for (let i = 0; i < n - k; i++) c += (trace[i] - mean) * (trace[i + k] - mean);
    const r = c / (n * v);
    if (k === 1) ac1 = r;
    if (r > 0.02) sumAc += r;
  }
  const tau = Math.max(1, 1 + 2 * sumAc);
  return { ac1, ess: n / tau };
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'mc-q1':
    'In the 4-room bridge, the slow mode decays like $(1 - 2\\varepsilon)^t = \\lambda_2^t$. Halving $\\varepsilon$ from 0.02 to 0.01 halves the spectral gap $1 - |\\lambda_2|$ from 0.04 to 0.02 and doubles the mixing time $t_{\\mathrm{mix}}(0.05)$ from 57 steps to 114 steps.',
  'mc-q2':
    'On a 7:1 correlated ridge ($\\rho = 0.96$), isotropic RWM must shrink its step size to fit across the narrow canyon wall, causing slow $\\sqrt{T}$ diffusive drift and huge lag-1 autocorrelation. HMC introduces momentum and follows gradients to glide end-to-end along the contour with dramatically higher Effective Sample Size.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'stationary-eq': {
    label: 'Stationary Equilibrium',
    color: 'teal',
    tip: 'Fixed sand balance where each room receives as much mass as it pours out; periodicity or absorbing traps can block convergence to $\\pi$.',
  },
  'tv-distance': {
    label: 'Total Variation Distance',
    color: 'crimson',
    tip: 'Total sand still sitting in the wrong rooms; the $\\tfrac{1}{2}$ avoids double-counting each unit leaving an excess room for a deficit.',
  },
  'bridge-eps': {
    label: 'Two-Way Bridge Leakage',
    color: 'amber',
    tip: 'Each tick moves mass $\\varepsilon$ left-to-right and $\\varepsilon$ right-to-left, shrinking island imbalance by $2\\varepsilon$; halving $\\varepsilon$ doubles the bottleneck wait.',
  },
  'spectral-gap': {
    label: 'Spectral Gap',
    color: 'crimson',
    tip: 'Distance between the slow mode $|\\lambda_2|$ and $1$ on the unit circle; when $\\gamma$ shrinks toward zero, chains trap inside islands.',
  },
  'mixing-time': {
    label: 'Mixing Time Threshold',
    color: 'crimson',
    tip: 'Approximate ticks until $\\mathrm{TV} \\le 0.05$: $\\log(10)$ scales the $\\tfrac{1}{2}$ bound down by tenfold, divided by the gap $1 - |\\lambda_2|$.',
  },
  'potential-u': {
    label: 'Potential Energy Bowl',
    color: 'blue',
    tip: 'Negative log-posterior shaped by precision $\\Sigma^{-1}$; its level sets are the blue contours, squeezing high-$\\rho$ moves into a narrow canyon.',
  },
  'kinetic-k': {
    label: 'Auxiliary Kinetic Energy',
    color: 'teal',
    tip: 'Random Gaussian momentum $\\mathbf{p}$ adds frictionless inertia so the sampler glides along contours instead of diffusing by $\\sqrt{T}$ like RWM.',
  },
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Pouring Probability Sand: 3-State Graph & Ergodic Traps
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-mc-sand');
  const mc1PresetBtns = qa<HTMLButtonElement>('.mc1-preset');
  const mc1StartBtns = qa<HTMLButtonElement>('.mc1-start');
  const mc1ActBtns = qa<HTMLButtonElement>('.mc1-act');
  const btnMc1Play = q<HTMLButtonElement>('#btn-mc1-play');
  const mc1Readout = q<HTMLElement>('#mc1-readout');
  const mc1Eq = q<HTMLElement>('#mc1-eq');

  interface ChainPreset {
    label: string;
    P: number[][];
    pi: number[] | null;
    lam2: number;
    note: string;
  }

  const CHAINS: Record<string, ChainPreset> = {
    ergodic: {
      label: 'Ergodic Weather',
      P: [
        [0.7, 0.25, 0.05],
        [0.2, 0.5, 0.3],
        [0.15, 0.35, 0.5],
      ],
      pi: [0.3742, 0.3677, 0.2581],
      lam2: 0.537,
      note: 'Unique equilibrium',
    },
    bottleneck: {
      label: 'Bottleneck',
      P: [
        [0.52, 0.45, 0.03],
        [0.45, 0.52, 0.03],
        [0.03, 0.03, 0.94],
      ],
      pi: [1 / 3, 1 / 3, 1 / 3],
      lam2: 0.91,
      note: 'Slow bridge (|λ₂|=0.91)',
    },
    periodic: {
      label: 'Periodic Cycle',
      P: [
        [0, 1, 0],
        [0, 0, 1],
        [1, 0, 0],
      ],
      pi: [1 / 3, 1 / 3, 1 / 3],
      lam2: 1.0,
      note: 'Never mixes (period 3)',
    },
    absorbing: {
      label: 'Absorbing Trap',
      P: [
        [1, 0, 0],
        [0.3, 0.4, 0.3],
        [0, 0, 1],
      ],
      pi: null,
      lam2: 1.0,
      note: 'Multiple equilibria (A & C traps)',
    },
  };

  let s1Preset = 'ergodic';
  let s1Start = 0;
  let s1Hist: number[][] = [];
  let s1Timer: number | null = null;
  let s1Nodes: Array<{ x: number; y: number; r: number }> = [];

  function stopS1Play() {
    if (s1Timer !== null) {
      window.clearInterval(s1Timer);
      s1Timer = null;
    }
    btnMc1Play.setAttribute('aria-pressed', 'false');
    btnMc1Play.textContent = 'Play';
  }

  function resetS1(preset: string, start: number, warmSteps = 0) {
    stopS1Play();
    s1Preset = preset;
    s1Start = start;
    const v0 = [0, 0, 0];
    v0[start] = 1;
    s1Hist = [v0];
    for (let i = 0; i < warmSteps; i++) {
      s1Hist.push(vecMat(s1Hist[s1Hist.length - 1], CHAINS[preset].P));
    }
  }
  resetS1('ergodic', 0, 4);

  function drawCurvedArc(
    ctx: CanvasRenderingContext2D,
    a: { x: number; y: number; r: number },
    b: { x: number; y: number; r: number },
    bend: number,
    width: number,
    color: string,
    label?: string,
  ) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const sx = a.x + ux * (a.r + 3) + nx * bend * 0.25;
    const sy = a.y + uy * (a.r + 3) + ny * bend * 0.25;
    const ex = b.x - ux * (b.r + 5) + nx * bend * 0.25;
    const ey = b.y - uy * (b.r + 5) + ny * bend * 0.25;
    const cx = (a.x + b.x) / 2 + nx * bend;
    const cy = (a.y + b.y) / 2 + ny * bend;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    // Arrowhead along tangent at t=1
    const tx = ex - cx;
    const ty = ey - cy;
    const tlen = Math.hypot(tx, ty) || 1;
    const ax = tx / tlen;
    const ay = ty / tlen;
    const ah = 6 + width * 0.5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ax * ah + ay * (ah * 0.48), ey - ay * ah - ax * (ah * 0.48));
    ctx.lineTo(ex - ax * ah - ay * (ah * 0.48), ey - ay * ah + ax * (ah * 0.48));
    ctx.closePath();
    ctx.fill();

    // Compact probability label at quadratic Bezier midpoint (t=0.5)
    if (label) {
      const mx = 0.25 * sx + 0.5 * cx + 0.25 * ex;
      const my = 0.25 * sy + 0.5 * cy + 0.25 * ey;
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      const lw = ctx.measureText(label).width + 6;
      ctx.fillStyle = rgba(T.bg, 0.88);
      ctx.fillRect(mx - lw / 2, my - 6.5, lw, 13);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(label, mx, my + 3.2);
    }
  }

  function drawSand() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const ch = CHAINS[s1Preset];
    const vNow = s1Hist[s1Hist.length - 1];
    const tNow = s1Hist.length - 1;
    const cols: RGB[] = [T.teal, T.amber, T.blue];
    const names = ['A', 'B', 'C'];
    const hlEq = activeHl === 'stationary-eq';
    const hlTv = activeHl === 'tv-distance';

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 244 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: State-flow sand rooms
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`State Graph (click a room · t = ${tNow})`, lBox.x, lBox.y - 10);

    const gCx = lBox.x + lBox.w / 2;
    const gCy = lBox.y + lBox.h * 0.54;
    const rad = Math.min(31, Math.max(24, Math.min(lBox.w, lBox.h) * 0.125));
    const spreadX = Math.min(lBox.w * 0.31, 96);
    const spreadY = Math.min(lBox.h * 0.25, 68);
    s1Nodes = [
      { x: gCx, y: gCy - spreadY, r: rad },
      { x: gCx - spreadX, y: gCy + spreadY * 0.92, r: rad },
      { x: gCx + spreadX, y: gCy + spreadY * 0.92, r: rad },
    ];

    // Directed flow arcs with probability labels
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (i === j || ch.P[i][j] <= 0.005) continue;
        const flux = vNow[i] * ch.P[i][j];
        const width = clamp(1.1 + ch.P[i][j] * 2.4 + flux * 4.5, 1.1, 4.6);
        const alpha = clamp(0.32 + ch.P[i][j] * 0.45 + flux * 0.65, 0.32, 0.94);
        const lbl = ch.P[i][j] >= 0.03 ? ch.P[i][j].toFixed(2).replace(/^0/, '') : undefined;
        drawCurvedArc(ctx, s1Nodes[i], s1Nodes[j], 22, width, rgba(cols[i], alpha), lbl);
      }
    }

    // Self-loop arcs pointing outward from centroid (crucial for Absorbing Trap P_ii = 1.00)
    const centX = (s1Nodes[0].x + s1Nodes[1].x + s1Nodes[2].x) / 3;
    const centY = (s1Nodes[0].y + s1Nodes[1].y + s1Nodes[2].y) / 3;
    for (let i = 0; i < 3; i++) {
      const pSelf = ch.P[i][i];
      if (pSelf <= 0.01) continue;
      const nd = s1Nodes[i];
      const ang = Math.atan2(nd.y - centY, nd.x - centX);
      const lcx = nd.x + Math.cos(ang) * (nd.r + 12);
      const lcy = nd.y + Math.sin(ang) * (nd.r + 12);
      const col = rgba(cols[i], clamp(0.42 + pSelf * 0.55, 0.42, 0.98));
      if (hlEq && !ch.pi && pSelf >= 0.99) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.3);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(lcx, lcy, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = hlEq && !ch.pi && pSelf >= 0.99 ? 3.8 : clamp(1.4 + pSelf * 1.8, 1.4, 3.2);
      ctx.beginPath();
      ctx.arc(lcx, lcy, 13, 0, Math.PI * 2);
      ctx.stroke();
      const bx = nd.x + Math.cos(ang) * (nd.r + 25);
      const by = nd.y + Math.sin(ang) * (nd.r + 25);
      const txt = pSelf.toFixed(2);
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(txt).width + 6;
      ctx.fillStyle = rgba(T.bg, 0.9);
      ctx.fillRect(bx - tw / 2, by - 6.5, tw, 13);
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(txt, bx, by + 3.2);
    }

    // Glass-jar sand rooms
    for (let i = 0; i < 3; i++) {
      const nd = s1Nodes[i];
      ctx.save();
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 0.95);
      ctx.fill();
      ctx.clip();

      // Sand fill proportional to vNow[i]
      const fillH = vNow[i] * nd.r * 2;
      ctx.fillStyle = rgba(cols[i], 0.52);
      ctx.fillRect(nd.x - nd.r, nd.y + nd.r - fillH, nd.r * 2, fillH);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(cols[i], 0.96);
      ctx.lineWidth = i === s1Start ? 2.8 : 2.0;
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(names[i], nd.x, nd.y - 3);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(vNow[i].toFixed(2), nd.x, nd.y + 12);
    }

    drawTextPill(ctx, [{ text: ch.note, color: rgba(T.muted, 1) }], lBox.x + 8, lBox.y + 8, rgba(T.bg, 0.86));

    // Right panel: state trajectories vs stationary pi
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Probability Mass vₜ vs. Equilibrium π', rBox.x, rBox.y - 10);

    const maxT = Math.max(10, tNow);
    const baseY = rBox.y + rBox.h - 24;
    const plotH = rBox.h - 46;
    const toRX = (t: number) => rBox.x + 28 + (t / maxT) * (rBox.w - 42);
    const toRY = (p: number) => baseY - clamp(p, 0, 1) * plotH;

    // Dashed stationary targets
    if (ch.pi) {
      if (hlEq) {
        ctx.save();
        ctx.lineWidth = 6.5;
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = rgba(cols[i], 0.22);
          ctx.beginPath();
          ctx.moveTo(rBox.x + 24, toRY(ch.pi[i]));
          ctx.lineTo(rBox.x + rBox.w - 10, toRY(ch.pi[i]));
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = hlEq ? 2.6 : 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = rgba(cols[i], hlEq ? 0.98 : hlTv ? 0.72 : 0.52);
        ctx.beginPath();
        ctx.moveTo(rBox.x + 24, toRY(ch.pi[i]));
        ctx.lineTo(rBox.x + rBox.w - 10, toRY(ch.pi[i]));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (hlEq) {
        // Place equilibrium endpoint markers & labels where vertically distinct
        const order = [0, 1, 2].sort((a, b) => ch.pi![b] - ch.pi![a]);
        let prevY = -999;
        for (const i of order) {
          const py = toRY(ch.pi[i]);
          ctx.fillStyle = rgba(cols[i], 1);
          ctx.beginPath();
          ctx.arc(rBox.x + rBox.w - 10, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
          if (Math.abs(py - prevY) >= 13) {
            ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`π${names[i]}`, rBox.x + 27, py - 4);
            prevY = py;
          }
        }
      }
    }

    // Trajectories
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = rgba(cols[i], hlEq ? 0.36 : hlTv ? 0.52 : 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let t = 0; t < s1Hist.length; t++) {
        const px = toRX(t);
        const py = toRY(s1Hist[t][i]);
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = rgba(cols[i], hlEq ? 0.55 : 1);
      ctx.beginPath();
      ctx.arc(toRX(tNow), toRY(vNow[i]), hlTv ? 4.4 : 4.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlight per-room |v_t(i) - pi(i)| gaps for TV spotlight
    if (hlTv && ch.pi) {
      const baseX = toRX(tNow);
      const offsets = [-6, 0, 6];
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const y1 = toRY(vNow[i]);
        const y2 = toRY(ch.pi[i]);
        if (Math.abs(y1 - y2) < 2) continue;
        const gx = clamp(baseX + offsets[i], rBox.x + 26, rBox.x + rBox.w - 12);
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(gx, y1);
        ctx.lineTo(gx, y2);
        ctx.stroke();

        ctx.strokeStyle = rgba(T.crimson, 0.96);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(gx, y1);
        ctx.lineTo(gx, y2);
        ctx.moveTo(gx - 3, y1);
        ctx.lineTo(gx + 3, y1);
        ctx.moveTo(gx - 3, y2);
        ctx.lineTo(gx + 3, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    const tv = ch.pi ? tvDist(vNow, ch.pi) : null;
    drawTextPill(
      ctx,
      [{ text: tv !== null ? `TV(vₜ, π) = ${tv.toFixed(3)}` : 'Non-unique π', color: rgba(T.crimson, 0.95) }],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );
    if (hlTv || (hlEq && !ch.pi)) {
      ctx.save();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      const pillTxt = tv !== null ? `TV(vₜ, π) = ${tv.toFixed(3)}` : 'Non-unique π';
      const pw = ctx.measureText(pillTxt).width + 12;
      ctx.strokeStyle = rgba(hlTv ? T.crimson : T.teal, 0.92);
      ctx.lineWidth = 2;
      ctx.strokeRect(rBox.x + rBox.w - 8 - pw, rBox.y + 8, pw, 21);
      ctx.restore();
    }

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const p of [0, 0.5, 1]) ctx.fillText(p.toFixed(1), rBox.x + 22, toRY(p) + 4);
    ctx.textAlign = 'center';
    ctx.fillText('0', toRX(0), baseY + 15);
    ctx.fillText(`t=${maxT}`, toRX(maxT) - 6, baseY + 15);

    const piStr = ch.pi ? `(${ch.pi.map((v) => v.toFixed(3)).join(', ')})` : 'depends on start';
    mc1Readout.textContent = `t=${tNow} · v=(${vNow.map((v) => v.toFixed(3)).join(', ')}) · π=${piStr}${tv !== null ? ` · TV=${tv.toFixed(3)}` : ''}`;
    mc1Eq.innerHTML = renderInlineMath(
      ch.pi
        ? `v_{${tNow}} = (${vNow.map((v) => v.toFixed(2)).join(',\\, ')}), \\qquad \\hl{stationary-eq}{teal}{\\pi = (${ch.pi.map((v) => v.toFixed(3)).join(',\\, ')})}, \\qquad \\hl{tv-distance}{crimson}{\\mathrm{TV} = ${tv!.toFixed(3)}}`
        : `v_{${tNow}} = (${vNow.map((v) => v.toFixed(2)).join(',\\, ')}), \\qquad \\hl{stationary-eq}{teal}{\\pi} \\text{ is non-unique (absorbing traps A, C)}`,
    );
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (let i = 0; i < s1Nodes.length; i++) {
      if (Math.hypot(px - s1Nodes[i].x, py - s1Nodes[i].y) <= s1Nodes[i].r + 6) {
        mc1StartBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.start) === i ? 'true' : 'false'));
        resetS1(s1Preset, i, 0);
        drawSand();
        break;
      }
    }
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);

  mc1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mc1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      resetS1(btn.dataset.preset ?? 'ergodic', s1Start, 0);
      drawSand();
    });
  });
  mc1StartBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mc1StartBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      resetS1(s1Preset, Number(btn.dataset.start), 0);
      drawSand();
    });
  });
  mc1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Play();
      const act = btn.dataset.act;
      if (act === 'step') s1Hist.push(vecMat(s1Hist[s1Hist.length - 1], CHAINS[s1Preset].P));
      else if (act === 'run10') {
        for (let i = 0; i < 10; i++) s1Hist.push(vecMat(s1Hist[s1Hist.length - 1], CHAINS[s1Preset].P));
      } else if (act === 'reset') {
        resetS1(s1Preset, s1Start, 0);
      }
      drawSand();
    });
  });
  btnMc1Play.addEventListener('click', () => {
    if (s1Timer !== null) {
      stopS1Play();
      return;
    }
    if (prefersReducedMotion()) {
      for (let i = 0; i < 10; i++) s1Hist.push(vecMat(s1Hist[s1Hist.length - 1], CHAINS[s1Preset].P));
      drawSand();
      return;
    }
    btnMc1Play.setAttribute('aria-pressed', 'true');
    btnMc1Play.textContent = 'Pause';
    s1Timer = window.setInterval(() => {
      s1Hist.push(vecMat(s1Hist[s1Hist.length - 1], CHAINS[s1Preset].P));
      drawSand();
      if (s1Hist.length > 32) stopS1Play();
    }, 360);
  });

  // =========================================================================
  // Stage 02 — Spectral Gap & 4-Room Two-Island Bridge Mixing
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-mc-mix');
  const mc2PresetBtns = qa<HTMLButtonElement>('.mc2-preset');
  const slMc2Eps = q<HTMLInputElement>('#sl-mc2-eps');
  const slMc2T = q<HTMLInputElement>('#sl-mc2-t');
  const valMc2Eps = q<HTMLElement>('#val-mc2-eps');
  const valMc2T = q<HTMLElement>('#val-mc2-t');
  const mc2Readout = q<HTMLElement>('#mc2-readout');
  const mc2Eq = q<HTMLElement>('#mc2-eq');

  const s2State = { eps: 0.02, t: 20 };

  function drawMix() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { eps, t } = s2State;
    const hlEps = activeHl === 'bridge-eps';
    const hlGap = activeHl === 'spectral-gap';
    const hlMix = activeHl === 'mixing-time';
    const hlTv = activeHl === 'tv-distance';
    const P = [
      [0.5 - eps, 0.5, eps, 0],
      [0.5, 0.5 - eps, 0, eps],
      [eps, 0, 0.5 - eps, 0.5],
      [0, eps, 0.5, 0.5 - eps],
    ];
    const pi = [0.25, 0.25, 0.25, 0.25];
    const lam2 = 1 - 2 * eps;
    const gap = 2 * eps;
    const maxPlotT = 80;
    const tvs: number[] = [];
    let v = [1, 0, 0, 0];
    let vInspect = v;
    let tMix = maxPlotT;
    let found = false;
    for (let s = 0; s <= 200; s++) {
      const d = tvDist(v, pi);
      if (s <= maxPlotT) tvs.push(d);
      if (s === t) vInspect = v;
      if (!found && d <= 0.05) {
        tMix = s;
        found = true;
      }
      v = vecMat(v, P);
    }

    const padL = 22;
    const padR = 16;
    const gapPx = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 244 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gapPx) * 0.45), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gapPx, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gapPx, y: 34, w: w - (lBox.x + lBox.w + gapPx) - padR, h: h - 58 };

    // Left panel: unit circle eigenvalues (top) + 4-room bridge (bottom)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Eigenvalues & 4-Room Bridge', lBox.x, lBox.y - 10);

    const ucCx = lBox.x + lBox.w / 2;
    const ucCy = lBox.y + 84;
    const ucR = Math.min(58, lBox.w * 0.25);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ucCx, ucCy, ucR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ucCx - ucR - 10, ucCy);
    ctx.lineTo(ucCx + ucR + 10, ucCy);
    ctx.moveTo(ucCx, ucCy - ucR - 8);
    ctx.lineTo(ucCx, ucCy + ucR + 8);
    ctx.stroke();

    // Spectral gap highlight between lam2 and 1
    if (hlGap) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ucCx + lam2 * ucR, ucCy);
      ctx.lineTo(ucCx + ucR, ucCy);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.crimson, hlGap ? 1 : hlEps ? 0.45 : 0.95);
    ctx.lineWidth = hlGap ? 5.2 : 4;
    ctx.beginPath();
    ctx.moveTo(ucCx + lam2 * ucR, ucCy);
    ctx.lineTo(ucCx + ucR, ucCy);
    ctx.stroke();

    if (hlGap) {
      // Crisp γ bracket above the real axis
      const by = ucCy - 14;
      const gx1 = ucCx + lam2 * ucR;
      const gx2 = ucCx + ucR;
      ctx.strokeStyle = rgba(T.crimson, 0.95);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx1, by + 5);
      ctx.lineTo(gx1, by);
      ctx.lineTo(gx2, by);
      ctx.lineTo(gx2, by + 5);
      ctx.stroke();
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`γ=${gap.toFixed(2)}`, (gx1 + gx2) / 2, by - 4);
    }

    const eigList = [1, lam2, 0, -2 * eps];
    for (let i = 0; i < eigList.length; i++) {
      if (hlGap && i <= 1) {
        ctx.fillStyle = rgba(i === 0 ? T.blue : T.teal, 0.25);
        ctx.beginPath();
        ctx.arc(ucCx + eigList[i] * ucR, ucCy, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = i === 0 ? rgba(T.blue, 1) : i === 1 ? rgba(T.teal, 1) : rgba(T.muted, hlGap ? 0.35 : 0.9);
      ctx.beginPath();
      ctx.arc(ucCx + eigList[i] * ucR, ucCy, i <= 1 ? (hlGap ? 6 : 5) : 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`λ₂ = ${lam2.toFixed(2)}  (gap ${gap.toFixed(2)})`, ucCx, ucCy + ucR + 16);

    // 4-room bridge schematic
    const brY1 = lBox.y + lBox.h - 68;
    const brY2 = lBox.y + lBox.h - 28;
    const lx1 = lBox.x + lBox.w * 0.24;
    const rx1 = lBox.x + lBox.w * 0.76;
    const rooms = [
      { x: lx1, y: brY1, idx: 0 },
      { x: lx1, y: brY2, idx: 1 },
      { x: rx1, y: brY1, idx: 2 },
      { x: rx1, y: brY2, idx: 3 },
    ];
    // Island links (thick)
    ctx.strokeStyle = rgba(T.blue, 0.7);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx1, brY1);
    ctx.lineTo(lx1, brY2);
    ctx.moveTo(rx1, brY1);
    ctx.lineTo(rx1, brY2);
    ctx.stroke();

    // Bridge links (scaled by eps)
    if (hlEps) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = clamp(8 + eps * 18, 8, 15);
      ctx.beginPath();
      ctx.moveTo(lx1, brY1);
      ctx.lineTo(rx1, brY1);
      ctx.moveTo(lx1, brY2);
      ctx.lineTo(rx1, brY2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.amber, hlEps ? 1 : hlGap ? 0.45 : 0.85);
    ctx.lineWidth = hlEps ? clamp(2.4 + eps * 16, 2.4, 7.0) : clamp(1 + eps * 14, 1, 5.5);
    ctx.setLineDash(!hlEps && eps < 0.05 ? [3, 3] : []);
    ctx.beginPath();
    ctx.moveTo(lx1, brY1);
    ctx.lineTo(rx1, brY1);
    ctx.moveTo(lx1, brY2);
    ctx.lineTo(rx1, brY2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Island & bridge labels
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.blue, hlEps ? 0.55 : 0.95);
    ctx.fillText('Left Island (1, 2)', lx1, brY1 - 21);
    ctx.fillText('Right Island (3, 4)', rx1, brY1 - 21);
    if (hlEps) {
      const bLbl = `Bridge ε=${eps.toFixed(2)}`;
      const blw = ctx.measureText(bLbl).width + 10;
      ctx.fillStyle = rgba(T.amber, 0.18);
      ctx.fillRect((lx1 + rx1) / 2 - blw / 2, (brY1 + brY2) / 2 - 7, blw, 14);
      ctx.strokeStyle = rgba(T.amber, 0.85);
      ctx.lineWidth = 1.2;
      ctx.strokeRect((lx1 + rx1) / 2 - blw / 2, (brY1 + brY2) / 2 - 7, blw, 14);
    }
    ctx.fillStyle = rgba(T.amber, hlEps ? 1 : 0.98);
    ctx.fillText(`Bridge ε=${eps.toFixed(2)}`, (lx1 + rx1) / 2, (brY1 + brY2) / 2 + 3.5);

    for (const rm of rooms) {
      const m = vInspect[rm.idx];
      ctx.beginPath();
      ctx.arc(rm.x, rm.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, clamp(0.12 + m * 0.85, 0.12, 0.96));
      ctx.fill();
      ctx.strokeStyle = rgba(T.fg, 0.65);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = m > 0.45 ? '#ffffff' : rgba(T.fg, 0.95);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(m.toFixed(2), rm.x, rm.y + 3.5);
    }

    // Right panel: TV decay vs lambda_2^t envelope
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Total Variation Decay TV(vₜ, π)', rBox.x, rBox.y - 10);

    const baseR = rBox.y + rBox.h - 24;
    const plotHR = rBox.h - 44;
    const toRX = (s: number) => rBox.x + 28 + (s / maxPlotT) * (rBox.w - 40);
    const toRY = (val: number) => baseR - clamp(val / 0.8, 0, 1) * plotHR;

    // 0.05 threshold line
    if (hlMix) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.24);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(rBox.x + 24, toRY(0.05));
      ctx.lineTo(rBox.x + rBox.w - 10, toRY(0.05));
      ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlMix ? 1 : 0.72);
    ctx.lineWidth = hlMix ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(rBox.x + 24, toRY(0.05));
    ctx.lineTo(rBox.x + rBox.w - 10, toRY(0.05));
    ctx.stroke();

    // Spectral envelope 0.5 * lam2^t
    if (hlEps) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      for (let s = 0; s <= maxPlotT; s++) {
        const px = toRX(s);
        const py = toRY(0.5 * Math.pow(Math.abs(lam2), s));
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.amber, hlEps ? 1 : hlGap || hlTv ? 0.4 : 0.92);
    ctx.lineWidth = hlEps ? 2.7 : 1.9;
    ctx.beginPath();
    for (let s = 0; s <= maxPlotT; s++) {
      const px = toRX(s);
      const py = toRY(0.5 * Math.pow(Math.abs(lam2), s));
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Exact TV curve
    if (hlTv) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let s = 0; s <= maxPlotT; s++) {
        const px = toRX(s);
        const py = toRY(tvs[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlEps ? 0.42 : hlTv ? 1 : 0.98);
    ctx.lineWidth = hlTv ? 3.0 : 2.4;
    ctx.beginPath();
    for (let s = 0; s <= maxPlotT; s++) {
      const px = toRX(s);
      const py = toRY(tvs[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Active t cursor
    ctx.strokeStyle = rgba(T.blue, hlMix ? 0.3 : 0.78);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toRX(t), rBox.y + 8);
    ctx.lineTo(toRX(t), baseR);
    ctx.stroke();

    ctx.fillStyle = rgba(T.blue, hlMix ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(toRX(t), toRY(tvs[t]), 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Mixing time marker if within 80
    if (tMix <= maxPlotT) {
      if (hlMix) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(T.crimson, 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(toRX(tMix), toRY(0.05));
        ctx.lineTo(toRX(tMix), baseR);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(T.crimson, 0.25);
        ctx.beginPath();
        ctx.arc(toRX(tMix), toRY(0.05), 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.beginPath();
      ctx.arc(toRX(tMix), toRY(0.05), hlMix ? 6.0 : 4.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (hlMix) {
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`t_mix = ${tMix} →`, rBox.x + rBox.w - 10, toRY(0.05) - 8);
    }

    drawTextPill(
      ctx,
      [
        { text: `t_mix(0.05) = ${tMix} steps`, color: rgba(T.crimson, 0.96) },
        { text: `At t=${t}: TV = ${tvs[t].toFixed(3)}`, color: rgba(T.teal, 1) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const s of [0, 20, 40, 60, 80]) ctx.fillText(`${s}`, toRX(s), baseR + 15);
    ctx.textAlign = 'right';
    for (const yv of [0, 0.4, 0.75]) ctx.fillText(yv.toFixed(1), rBox.x + 22, toRY(yv) + 4);

    valMc2Eps.textContent = eps.toFixed(2);
    valMc2T.textContent = `t = ${t}`;
    mc2Readout.textContent = `ε=${eps.toFixed(2)} · λ₂=${lam2.toFixed(2)} · gap=${gap.toFixed(2)} · t_mix(0.05)=${tMix} steps · TV(t=${t})=${tvs[t].toFixed(3)}`;
    mc2Eq.innerHTML = renderInlineMath(
      `\\lambda_2 = 1 - \\hl{bridge-eps}{amber}{2(${eps.toFixed(2)})} = ${lam2.toFixed(2)}, \\qquad \\hl{spectral-gap}{crimson}{\\gamma = ${gap.toFixed(2)}}, \\qquad \\hl{mixing-time}{crimson}{t_{\\mathrm{mix}}(0.05) = ${tMix}}`,
    );
  }

  mc2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mc2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.eps = Number(btn.dataset.eps);
      slMc2Eps.value = s2State.eps.toFixed(2);
      drawMix();
    });
  });
  slMc2Eps.addEventListener('input', () => {
    s2State.eps = Number(slMc2Eps.value);
    mc2PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.eps) - s2State.eps) < 1e-4 ? 'true' : 'false'),
    );
    drawMix();
  });
  slMc2T.addEventListener('input', () => {
    s2State.t = Number(slMc2T.value);
    drawMix();
  });

  // =========================================================================
  // Stage 03 — MacKay's RWM Slowdown vs. Hamiltonian Monte Carlo (HMC)
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-mc-hmc');
  const mc3ModeBtns = qa<HTMLButtonElement>('.mc3-mode');
  const mc3PresetBtns = qa<HTMLButtonElement>('.mc3-preset');
  const btnMc3Reseed = q<HTMLButtonElement>('#btn-mc3-reseed');
  const slMc3Rho = q<HTMLInputElement>('#sl-mc3-rho');
  const slMc3Eta = q<HTMLInputElement>('#sl-mc3-eta');
  const valMc3Rho = q<HTMLElement>('#val-mc3-rho');
  const valMc3Eta = q<HTMLElement>('#val-mc3-eta');
  const mc3Readout = q<HTMLElement>('#mc3-readout');
  const mc3Eq = q<HTMLElement>('#mc3-eq');

  const s3State = { mode: 'both' as 'both' | 'rwm' | 'hmc', rho: 0.96, eta: 0.22, seed: 20265 };

  function runSamplers() {
    const { rho, eta, seed } = s3State;
    const rng = createSeededRng(seed);
    const det = Math.max(1e-6, 1 - rho * rho);
    const l11 = 1 / det;
    const l12 = -rho / det;
    const U = (x: number, y: number) => 0.5 * (l11 * x * x + 2 * l12 * x * y + l11 * y * y);
    const gU = (x: number, y: number): [number, number] => [l11 * x + l12 * y, l12 * x + l11 * y];

    const N = 400;
    const rwmPts: Array<[number, number]> = [[-1.8, -1.8]];
    const rwmU: number[] = [];
    let rx = -1.8;
    let ry = -1.8;
    let accR = 0;
    for (let t = 0; t < N; t++) {
      const xp = rx + eta * standardNormalSample(rng);
      const yp = ry + eta * standardNormalSample(rng);
      if (Math.log(Math.max(1e-12, rng())) < U(rx, ry) - U(xp, yp)) {
        rx = xp;
        ry = yp;
        accR++;
      }
      rwmPts.push([rx, ry]);
      rwmU.push((rx + ry) * Math.SQRT1_2);
    }

    const epsH = 0.65 * Math.sqrt(Math.max(0.02, 1 - rho));
    const Lsteps = 12;
    const hmcPts: Array<[number, number]> = [[-1.8, -1.8]];
    const hmcU: number[] = [];
    let lastLeapArc: Array<[number, number]> = [];
    let hx = -1.8;
    let hy = -1.8;
    let accH = 0;
    for (let t = 0; t < N; t++) {
      let px = standardNormalSample(rng);
      let py = standardNormalSample(rng);
      let qx = hx;
      let qy = hy;
      const arc: Array<[number, number]> = [[qx, qy]];
      const H0 = U(qx, qy) + 0.5 * (px * px + py * py);
      let [gx, gy] = gU(qx, qy);
      px -= 0.5 * epsH * gx;
      py -= 0.5 * epsH * gy;
      for (let s = 0; s < Lsteps; s++) {
        qx += epsH * px;
        qy += epsH * py;
        arc.push([qx, qy]);
        [gx, gy] = gU(qx, qy);
        const mult = s < Lsteps - 1 ? 1.0 : 0.5;
        px -= mult * epsH * gx;
        py -= mult * epsH * gy;
      }
      const H1 = U(qx, qy) + 0.5 * (px * px + py * py);
      if (Math.log(Math.max(1e-12, rng())) < H0 - H1) {
        hx = qx;
        hy = qy;
        accH++;
        if (t < 80) lastLeapArc = arc;
      }
      hmcPts.push([hx, hy]);
      hmcU.push((hx + hy) * Math.SQRT1_2);
    }

    const rStat = computeEss(rwmU);
    const hStat = computeEss(hmcU);
    return {
      rwmPts,
      hmcPts,
      lastLeapArc,
      rwmU,
      hmcU,
      accR: accR / N,
      accH: accH / N,
      rwmEss: rStat.ess,
      hmcEss: hStat.ess,
      rwmAc1: rStat.ac1,
      hmcAc1: hStat.ac1,
    };
  }

  function drawHmc() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { mode, rho, eta } = s3State;
    const hlU = activeHl === 'potential-u';
    const hlK = activeHl === 'kinetic-k';
    const res = runSamplers();
    const aspect = Math.sqrt((1 + rho) / Math.max(0.02, 1 - rho));
    const visN = 80;

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 254 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 224 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: 2D ridge contours + trajectories
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`2D Target Contours (first ${visN} moves)`, lBox.x, lBox.y - 10);

    const span = 3.1;
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    const scale = (Math.min(lBox.w, lBox.h) * 0.46) / span;
    const toLX = (vx: number) => cx + vx * scale;
    const toLY = (vy: number) => cy - vy * scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // Contours 95% and 68%
    if (hlU) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      traceEllipse(ctx, 1, rho, 1, 3.035, toLX, toLY);
      ctx.strokeStyle = rgba(T.blue, 0.45);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    for (const [c, a] of [[2.448, 0.1], [1.515, 0.18]] as const) {
      traceEllipse(ctx, 1, rho, 1, c, toLX, toLY);
      ctx.fillStyle = rgba(T.blue, hlU ? a + 0.09 : a);
      ctx.fill();
      if (hlU) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.blue, hlU ? 1 : 0.65);
      ctx.lineWidth = hlU ? 2.5 : 1.4;
      ctx.stroke();
    }

    // HMC trajectory
    if (mode === 'both' || mode === 'hmc') {
      if (hlK) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.24);
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        for (let i = 0; i <= visN; i++) {
          const px = toLX(res.hmcPts[i][0]);
          const py = toLY(res.hmcPts[i][1]);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.teal, hlK ? 0.98 : hlU ? 0.26 : 0.78);
      ctx.lineWidth = hlK ? 2.3 : 1.6;
      ctx.beginPath();
      for (let i = 0; i <= visN; i++) {
        const px = toLX(res.hmcPts[i][0]);
        const py = toLY(res.hmcPts[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = rgba(T.teal, hlK ? 1 : hlU ? 0.3 : 0.9);
      for (let i = 0; i <= visN; i += 2) {
        ctx.beginPath();
        ctx.arc(toLX(res.hmcPts[i][0]), toLY(res.hmcPts[i][1]), hlK ? 3.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Highlight the actual 12-step curved leapfrog trajectory arc for the last accepted move
      if (res.lastLeapArc.length > 2) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.bg, hlU ? 0.35 : 0.9);
        ctx.lineWidth = 4.4;
        ctx.beginPath();
        res.lastLeapArc.forEach(([ax, ay], idx) => {
          if (idx === 0) ctx.moveTo(toLX(ax), toLY(ay));
          else ctx.lineTo(toLX(ax), toLY(ay));
        });
        ctx.stroke();

        ctx.strokeStyle = rgba(hlK ? T.teal : T.crimson, hlU ? 0.35 : 0.95);
        ctx.lineWidth = hlK ? 2.8 : 2.4;
        ctx.beginPath();
        res.lastLeapArc.forEach(([ax, ay], idx) => {
          if (idx === 0) ctx.moveTo(toLX(ax), toLY(ay));
          else ctx.lineTo(toLX(ax), toLY(ay));
        });
        ctx.stroke();
        ctx.setLineDash([]);

        // Tangent momentum arrowheads along the leapfrog arc when kinetic energy is highlighted
        if (hlK) {
          for (const idx of [4, 9]) {
            if (idx >= res.lastLeapArc.length) continue;
            const [p0x, p0y] = res.lastLeapArc[idx - 1];
            const [p1x, p1y] = res.lastLeapArc[idx];
            const x1 = toLX(p1x);
            const y1 = toLY(p1y);
            const dx = x1 - toLX(p0x);
            const dy = y1 - toLY(p0y);
            const dl = Math.hypot(dx, dy);
            if (dl < 2) continue;
            const ux = dx / dl;
            const uy = dy / dl;
            const ah = 8;
            ctx.fillStyle = rgba(T.teal, 1);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x1 - ux * ah + uy * 4, y1 - uy * ah - ux * 4);
            ctx.lineTo(x1 - ux * ah - uy * 4, y1 - uy * ah + ux * 4);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // RWM trajectory
    if (mode === 'both' || mode === 'rwm') {
      ctx.strokeStyle = rgba(T.amber, hlU || hlK ? 0.25 : 0.9);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i <= visN; i++) {
        const px = toLX(res.rwmPts[i][0]);
        const py = toLY(res.rwmPts[i][1]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = rgba(T.amber, hlU || hlK ? 0.35 : 1);
      ctx.beginPath();
      ctx.arc(toLX(res.rwmPts[visN][0]), toLY(res.rwmPts[visN][1]), 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Start dot
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(toLX(-1.8), toLY(-1.8), 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: `Aspect ratio ${aspect.toFixed(1)} : 1`, color: rgba(T.blue, 0.95) },
        ...(mode !== 'rwm' ? [{ text: 'dashed = 12-step leapfrog arc', color: rgba(T.crimson, 0.95) }] : []),
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: major-axis trace u_t (top) + ESS bars (bottom)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Ridge Trace uₜ & Effective Samples / 400', rBox.x, rBox.y - 10);

    const trTop = rBox.y + 18;
    const trH = Math.floor(rBox.h * 0.48);
    const toRX = (t: number) => rBox.x + 14 + (t / (visN - 1)) * (rBox.w - 28);
    const toRY = (u: number) => trTop + trH / 2 - (clamp(u, -3.5, 3.5) / 3.6) * (trH * 0.46);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(rBox.x + 12, trTop + trH / 2);
    ctx.lineTo(rBox.x + rBox.w - 12, trTop + trH / 2);
    ctx.stroke();

    if (mode === 'both' || mode === 'hmc') {
      if (hlK) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.24);
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let t = 0; t < visN; t++) {
          if (t === 0) ctx.moveTo(toRX(t), toRY(res.hmcU[t]));
          else ctx.lineTo(toRX(t), toRY(res.hmcU[t]));
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.teal, hlK ? 1 : hlU ? 0.45 : 0.95);
      ctx.lineWidth = hlK ? 2.6 : 1.9;
      ctx.beginPath();
      for (let t = 0; t < visN; t++) {
        if (t === 0) ctx.moveTo(toRX(t), toRY(res.hmcU[t]));
        else ctx.lineTo(toRX(t), toRY(res.hmcU[t]));
      }
      ctx.stroke();
    }
    if (mode === 'both' || mode === 'rwm') {
      ctx.strokeStyle = rgba(T.amber, hlK || hlU ? 0.3 : 0.95);
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let t = 0; t < visN; t++) {
        if (t === 0) ctx.moveTo(toRX(t), toRY(res.rwmU[t]));
        else ctx.lineTo(toRX(t), toRY(res.rwmU[t]));
      }
      ctx.stroke();
    }

    // ESS horizontal bars
    const bTop = trTop + trH + 24;
    const maxEss = Math.max(200, res.hmcEss, res.rwmEss);
    const maxBw = rBox.w - 135;
    const rows = [
      { label: 'RWM ESS', val: res.rwmEss, acc: res.accR, col: T.amber },
      { label: 'HMC ESS', val: res.hmcEss, acc: res.accH, col: T.teal },
    ];
    rows.forEach((row, idx) => {
      const by = bTop + idx * 28;
      const bw = clamp((row.val / maxEss) * maxBw, 2, maxBw);
      const isFocus = hlK && idx === 1;
      ctx.fillStyle = rgba(T.muted, hlK && idx === 0 ? 0.45 : 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, rBox.x + 12, by + 13);
      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fillRect(rBox.x + 70, by + 3, maxBw, 13);
      ctx.fillStyle = rgba(row.col, hlK && idx === 0 ? 0.35 : isFocus ? 1 : 0.92);
      ctx.fillRect(rBox.x + 70, by + 3, bw, 13);
      if (isFocus) {
        ctx.strokeStyle = rgba(T.teal, 0.95);
        ctx.lineWidth = 2;
        ctx.strokeRect(rBox.x + 69, by + 2, bw + 2, 15);
      }
      ctx.fillStyle = rgba(T.fg, hlK && idx === 0 ? 0.45 : 0.92);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${row.val.toFixed(0)} (${(row.acc * 100).toFixed(0)}%)`, rBox.x + rBox.w - 10, by + 13);
    });

    valMc3Rho.textContent = rho.toFixed(2);
    valMc3Eta.textContent = eta.toFixed(2);
    mc3Readout.textContent = `RWM: acc=${(res.accR * 100).toFixed(0)}%, ac₁=${res.rwmAc1.toFixed(2)}, ESS=${res.rwmEss.toFixed(1)} · HMC: acc=${(res.accH * 100).toFixed(0)}%, ac₁=${res.hmcAc1.toFixed(2)}, ESS=${res.hmcEss.toFixed(1)}`;
    mc3Eq.innerHTML = renderInlineMath(
      `\\hl{potential-u}{blue}{\\rho = ${rho.toFixed(2)}}:\\quad \\mathrm{ESS}_{\\mathrm{RWM}} = ${res.rwmEss.toFixed(1)}, \\qquad \\hl{kinetic-k}{teal}{\\mathrm{ESS}_{\\mathrm{HMC}} = ${res.hmcEss.toFixed(1)}} \\quad (\\text{out of } 400\\text{ draws})`,
    );
  }

  mc3ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mc3ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.mode = (btn.dataset.mode as 'both' | 'rwm' | 'hmc') ?? 'both';
      drawHmc();
    });
  });
  mc3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mc3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.rho = Number(btn.dataset.rho);
      slMc3Rho.value = s3State.rho.toFixed(2);
      drawHmc();
    });
  });
  btnMc3Reseed.addEventListener('click', () => {
    s3State.seed += 23;
    drawHmc();
  });
  slMc3Rho.addEventListener('input', () => {
    s3State.rho = Number(slMc3Rho.value);
    mc3PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.rho) - s3State.rho) < 1e-4 ? 'true' : 'false'),
    );
    drawHmc();
  });
  slMc3Eta.addEventListener('input', () => {
    s3State.eta = Number(slMc3Eta.value);
    drawHmc();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-mc1-a').style.background = rgba(T.teal, 0.9);
    q('#sw-mc1-b').style.background = rgba(T.amber, 0.9);
    q('#sw-mc1-c').style.background = rgba(T.blue, 0.9);
    q('#sw-mc2-tv').style.background = rgba(T.teal, 0.95);
    q('#sw-mc2-env').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-mc2-gap').style.background = rgba(T.crimson, 0.85);
    q('#sw-mc3-rwm').style.background = rgba(T.amber, 0.92);
    q('#sw-mc3-hmc').style.background = rgba(T.teal, 0.92);
    q('#sw-mc3-cnt').style.background = rgba(T.blue, 0.65);
  }

  function redrawAll() {
    syncSwatches();
    drawSand();
    drawMix();
    drawHmc();
  }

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
    stopS1Play();
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    offMathHl();
    offTheme();
    offResize();
  };
}
