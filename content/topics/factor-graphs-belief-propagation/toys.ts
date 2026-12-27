import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, easeInOutCubic, lerp } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import { wireCodeDrawers, wireMathHighlights, wireQuizCards, type MathHighlightDef } from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  align: CanvasTextAlign = 'left',
  lineH = 15,
  borderColor?: string,
): void {
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  let maxW = 0;
  for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width);
  const padX = 7;
  const padY = 4;
  const boxW = maxW + padX * 2;
  const boxH = lines.length * lineH + padY * 2 - 2;
  const bx = align === 'right' ? x - boxW : align === 'center' ? x - boxW / 2 : x;
  drawRoundedRect(ctx, bx, y, boxW, boxH, 5);
  ctx.fillStyle = bgColor;
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

function norm2(v: [number, number]): [number, number] {
  const s = v[0] + v[1];
  if (s <= 1e-30 || !Number.isFinite(s)) return [0.5, 0.5];
  return [v[0] / s, v[1] / s];
}

function mul2(a: [number, number], b: [number, number]): [number, number] {
  return [a[0] * b[0], a[1] * b[1]];
}

function pairMat(J: number, sign = 1): [[number, number], [number, number]] {
  const a = Math.exp(sign * J);
  const b = Math.exp(-sign * J);
  // rows/cols correspond to x=0 (s=-1), x=1 (s=+1)
  return [
    [a, b],
    [b, a],
  ];
}

function matVec2(
  M: [[number, number], [number, number]],
  v: [number, number],
): [number, number] {
  return [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
}

function fmtSci(val: number): string {
  if (val < 1000) return Math.round(val).toString();
  if (val < 1e6) return Math.round(val).toLocaleString('en-US');
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10${toSuperscript(exp)}`;
}

function toSuperscript(n: number): string {
  const map: Record<string, string> = {
    '-': '⁻',
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹',
  };
  return String(n)
    .split('')
    .map((c) => map[c] ?? c)
    .join('');
}

function drawEnvelope(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  fill: string,
  stroke: string,
  text: string,
  textColor: string,
): void {
  const ew = 54;
  const eh = 22;
  ctx.save();
  ctx.translate(x, y);
  drawRoundedRect(ctx, -ew / 2, -eh / 2, ew, eh, 4);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Envelope V-flap crease
  ctx.strokeStyle = stroke;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-ew / 2 + 2, -eh / 2 + 2);
  ctx.lineTo(0, -1);
  ctx.lineTo(ew / 2 - 2, -eh / 2 + 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = textColor;
  ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 5.5);
  ctx.restore();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'fg-q1':
    'Every variable-to-factor message $\\mu_{x \\to f}$ must exclude $\\mu_{f \\to x}$ so factor $f$ never receives an echo of its own evidence. Including it double-counts $f$ and breaks exactness even on a simple chain or tree.',
  'fg-q2':
    'On a chain of length $N = 20$ with $K = 4$ states, the full joint table has $4^{20} \\approx 1.10 \\times 10^{12}$ entries, whereas exact forward&ndash;backward sum&ndash;product uses only $2(20 - 1)4^2 = 608$ operations&mdash;roughly $1.81 \\times 10^9\\times$ fewer steps with zero approximation.',
  'fg-q3':
    'Cutting edge $f_{41}$ removes the cycle so message passing returns to exactness ($\\mathrm{max\\,err} = 0.0000$, $\\mathbb{P}(X_1 = 1) = 0.6486$). Lowering damping $\\alpha$ helps suppress oscillations, but it cannot remove the structural overconfidence caused by evidence echoing around a loop.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'cavity-exclude': {
    label: 'Cavity product (no echo)',
    tip: 'Multiplies every incoming belief except $\\mu_{f \\to x}$, preventing factor $f$ from receiving an echo of its own evidence and double-counting.',
    color: 'blue',
  },
  'compat-tile': {
    label: 'Local compatibility factor',
    tip: 'Scores neighbor pairs via $\\exp(J\\,s_i s_j)$: positive $J$ rewards agreement while negative $J$ rewards opposition, filtering each passing envelope.',
    color: 'amber',
  },
  'joint-wall': {
    label: 'Exponential joint table',
    tip: 'Each added variable multiplies the full joint grid by $K$, turning a chain of length $N$ into an intractable $K^N$ sum.',
    color: 'crimson',
  },
  'local-ops': {
    label: 'Linear message-passing cost',
    tip: 'One forward and one backward sweep touch $N-1$ edges with a $K \\times K$ multiply-sum each, keeping inference linear in $N$.',
    color: 'teal',
  },
  'speedup-gap': {
    label: 'Orders-of-magnitude speedup',
    tip: 'Compares exact global enumeration against local message passing; tiny chains pay a small overhead, while long chains win by billions.',
    color: 'amber',
  },
  'fresh-update': {
    label: 'Weighted new message',
    tip: 'Applies the latest factor-to-variable update with exponent $\\alpha$; values near $1$ move aggressively but can ring on frustrated cycles.',
    color: 'amber',
  },
  'msg-inertia': {
    label: 'Log-space message inertia',
    tip: 'Retains the previous envelope with weight $1 - \\alpha$ in log space, smoothing cycle oscillations without removing Bethe approximation bias.',
    color: 'purple',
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
  // Stage 01 — 5-Node Factor Graph: Sum-Product Message Passing
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-fg-tree');
  const fg1PresetBtns = qa<HTMLButtonElement>('.fg1-preset');
  const fg1ActBtns = qa<HTMLButtonElement>('.fg1-act');
  const slFg1J = q<HTMLInputElement>('#sl-fg1-j');
  const valFg1J = q<HTMLElement>('#val-fg1-j');
  const fg1Readout = q<HTMLElement>('#fg1-readout');
  const fg1Eq = q<HTMLElement>('#fg1-eq');

  const H5 = [0.5, -0.2, 0.3, -0.4, 0.2];

  interface Hop {
    edgeIdx: number;
    from: number; // variable index 0..4
    to: number; // variable index 0..4
  }

  interface TreeTopo {
    edges: Array<[number, number]>;
    schedule: Hop[];
    // normalized positions inside left panel [0..1, 0..1]
    varPos: Array<[number, number]>;
  }

  const TOPOS: Record<'hmm' | 'tree', TreeTopo> = {
    hmm: {
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
      schedule: [
        { edgeIdx: 0, from: 0, to: 1 },
        { edgeIdx: 1, from: 1, to: 2 },
        { edgeIdx: 2, from: 2, to: 3 },
        { edgeIdx: 3, from: 3, to: 4 },
        { edgeIdx: 3, from: 4, to: 3 },
        { edgeIdx: 2, from: 3, to: 2 },
        { edgeIdx: 1, from: 2, to: 1 },
        { edgeIdx: 0, from: 1, to: 0 },
      ],
      varPos: [
        [0.10, 0.45],
        [0.30, 0.45],
        [0.50, 0.45],
        [0.70, 0.45],
        [0.90, 0.45],
      ],
    },
    tree: {
      edges: [
        [0, 1], // X1-X2
        [1, 2], // X2-X3
        [1, 3], // X2-X4
        [2, 4], // X3-X5
      ],
      schedule: [
        { edgeIdx: 0, from: 0, to: 1 },
        { edgeIdx: 2, from: 3, to: 1 },
        { edgeIdx: 3, from: 4, to: 2 },
        { edgeIdx: 1, from: 2, to: 1 },
        { edgeIdx: 0, from: 1, to: 0 },
        { edgeIdx: 2, from: 1, to: 3 },
        { edgeIdx: 1, from: 1, to: 2 },
        { edgeIdx: 3, from: 2, to: 4 },
      ],
      varPos: [
        [0.13, 0.25], // X1
        [0.40, 0.45], // X2 (hub)
        [0.67, 0.30], // X3
        [0.16, 0.72], // X4
        [0.88, 0.60], // X5
      ],
    },
  };

  const s1State = {
    preset: 'hmm' as 'hmm' | 'tree',
    J: 0.85,
    obs: [1, null, null, null, 0] as Array<number | null>,
    step: 8, // start at exact convergence so initial render immediately illustrates completed beliefs
  };

  // Animation state for flying belief envelope
  let s1AnimRaf: number | null = null;
  let s1AnimHop: {
    hop: Hop;
    muXF: [number, number];
    muFX: [number, number];
    tStart: number;
    dur: number;
    progress: number;
  } | null = null;
  let s1VarHitboxes: Array<{ x: number; y: number; r: number }> = [];

  function unaryPotentials(obs: Array<number | null>): Array<[number, number]> {
    return H5.map((hi, i) => {
      const e = obs[i];
      if (e === 0) return [1, 0];
      if (e === 1) return [0, 1];
      return norm2([Math.exp(-hi), Math.exp(hi)]);
    });
  }

  function bruteForceTree(
    topo: TreeTopo,
    obs: Array<number | null>,
    J: number,
  ): number[] {
    const U = unaryPotentials(obs);
    const F = pairMat(J, 1);
    const marg = [0, 0, 0, 0, 0];
    let z = 0;
    for (let mask = 0; mask < 32; mask++) {
      const x0 = (mask >> 0) & 1;
      const x1 = (mask >> 1) & 1;
      const x2 = (mask >> 2) & 1;
      const x3 = (mask >> 3) & 1;
      const x4 = (mask >> 4) & 1;
      const xs = [x0, x1, x2, x3, x4];
      let w = U[0][x0] * U[1][x1] * U[2][x2] * U[3][x3] * U[4][x4];
      if (w === 0) continue;
      for (const [u, v] of topo.edges) w *= F[xs[u]][xs[v]];
      z += w;
      for (let i = 0; i < 5; i++) {
        if (xs[i] === 1) marg[i] += w;
      }
    }
    return z > 0 ? marg.map((m) => m / z) : [0.5, 0.5, 0.5, 0.5, 0.5];
  }

  interface HopRecord {
    hop: Hop;
    muXF: [number, number];
    muFX: [number, number];
  }

  function runTreeSteps(
    topo: TreeTopo,
    obs: Array<number | null>,
    J: number,
    numSteps: number,
  ): {
    beliefs: number[];
    sentKeys: Set<string>;
    f2v: Map<string, [number, number]>;
    lastHop: HopRecord | null;
    records: HopRecord[];
  } {
    const U = unaryPotentials(obs);
    const F = pairMat(J, 1);
    // f2v key: "edgeIdx->targetVar"
    const f2v = new Map<string, [number, number]>();
    const sentKeys = new Set<string>();
    const records: HopRecord[] = [];
    for (let ei = 0; ei < topo.edges.length; ei++) {
      const [u, v] = topo.edges[ei];
      f2v.set(`${ei}->${u}`, [0.5, 0.5]);
      f2v.set(`${ei}->${v}`, [0.5, 0.5]);
    }

    const nRun = clamp(numSteps, 0, topo.schedule.length);
    for (let s = 0; s < nRun; s++) {
      const hop = topo.schedule[s];
      // Variable->Factor message excluding edgeIdx
      let muXF: [number, number] = [U[hop.from][0], U[hop.from][1]];
      for (let ej = 0; ej < topo.edges.length; ej++) {
        if (ej === hop.edgeIdx) continue;
        const [a, b] = topo.edges[ej];
        if (a === hop.from || b === hop.from) {
          const incoming = f2v.get(`${ej}->${hop.from}`)!;
          muXF = mul2(muXF, incoming);
        }
      }
      muXF = norm2(muXF);
      // Factor->Variable message through symmetric compatibility tile F
      const muFX = norm2(matVec2(F, muXF));
      const key = `${hop.edgeIdx}->${hop.to}`;
      f2v.set(key, muFX);
      sentKeys.add(`${hop.from}->${hop.to}`);
      records.push({ hop, muXF, muFX });
    }

    const beliefs = [0, 0, 0, 0, 0].map((_z, i) => {
      let b: [number, number] = [U[i][0], U[i][1]];
      for (let ej = 0; ej < topo.edges.length; ej++) {
        const [a, bNode] = topo.edges[ej];
        if (a === i || bNode === i) {
          b = mul2(b, f2v.get(`${ej}->${i}`)!);
        }
      }
      const nb = norm2(b);
      return nb[1];
    });

    return {
      beliefs,
      sentKeys,
      f2v,
      lastHop: records.length > 0 ? records[records.length - 1] : null,
      records,
    };
  }

  function stopS1Anim(): void {
    if (s1AnimRaf !== null) {
      cancelAnimationFrame(s1AnimRaf);
      s1AnimRaf = null;
    }
    s1AnimHop = null;
  }

  function triggerS1HopAnim(stepIdx: number): void {
    stopS1Anim();
    if (prefersReducedMotion() || stepIdx <= 0) {
      drawTree();
      return;
    }
    const topo = TOPOS[s1State.preset];
    const res = runTreeSteps(topo, s1State.obs, s1State.J, stepIdx);
    if (!res.lastHop) {
      drawTree();
      return;
    }
    s1AnimHop = {
      hop: res.lastHop.hop,
      muXF: res.lastHop.muXF,
      muFX: res.lastHop.muFX,
      tStart: performance.now(),
      dur: 680,
      progress: 0,
    };
    const tick = (now: number) => {
      if (!s1AnimHop) return;
      const p = clamp((now - s1AnimHop.tStart) / s1AnimHop.dur, 0, 1);
      s1AnimHop.progress = p;
      drawTree();
      if (p < 1) {
        s1AnimRaf = requestAnimationFrame(tick);
      } else {
        s1AnimRaf = null;
        s1AnimHop = null;
        drawTree();
      }
    };
    s1AnimRaf = requestAnimationFrame(tick);
  }

  function drawTree(): void {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 595 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const topo = TOPOS[s1State.preset];
    const exact = bruteForceTree(topo, s1State.obs, s1State.J);
    const bpRes = runTreeSteps(topo, s1State.obs, s1State.J, s1State.step);
    const maxErr = Math.max(...bpRes.beliefs.map((b, i) => Math.abs(b - exact[i])));

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 270 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.59), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 242 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: Factor Graph
    drawRoundedRect(ctx, lBox.x, lBox.y, lBox.w, lBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Bipartite Graph · Step ${s1State.step}/8 (click Xᵢ to cycle evidence)`,
      lBox.x + 2,
      lBox.y - 10,
    );

    const varPts = topo.varPos.map(([nx, ny]) => ({
      x: lBox.x + 12 + nx * (lBox.w - 24),
      y: lBox.y + 34 + ny * (lBox.h - 72),
    }));
    const varR = clamp(Math.min(lBox.w, lBox.h) * 0.085, 19, 25);
    s1VarHitboxes = varPts.map((pt) => ({ x: pt.x, y: pt.y, r: varR + 5 }));

    const fSize = 16;
    const factorPts = topo.edges.map(([u, v]) => ({
      x: (varPts[u].x + varPts[v].x) / 2,
      y: (varPts[u].y + varPts[v].y) / 2,
    }));

    const hlCavity = activeHl === 'cavity-exclude';
    const hlCompat = activeHl === 'compat-tile';
    const activeRec = bpRes.lastHop;
    const focusHop = activeRec?.hop ?? topo.schedule[0];

    // Draw unary prior/evidence factor squares beneath variables
    const unaryOffset = s1State.preset === 'hmm' ? varR + 24 : varR + 18;
    for (let i = 0; i < 5; i++) {
      const vp = varPts[i];
      const obsVal = s1State.obs[i];
      const uy = Math.min(lBox.y + lBox.h - 16, vp.y + unaryOffset);
      const isCavityUnary = hlCavity && i === focusHop.from;
      ctx.save();
      if (hlCompat) ctx.globalAlpha = 0.45;
      if (hlCavity && !isCavityUnary) ctx.globalAlpha = 0.38;
      if (isCavityUnary) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(vp.x, vp.y + varR);
        ctx.lineTo(vp.x, uy - 5);
        ctx.stroke();
      }
      ctx.strokeStyle = isCavityUnary
        ? rgba(T.blue, 0.98)
        : obsVal !== null
          ? rgba(T.amber, 0.85)
          : rgba(T.border, 0.9);
      ctx.lineWidth = isCavityUnary ? 3 : obsVal !== null ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(vp.x, vp.y + varR);
      ctx.lineTo(vp.x, uy - 5);
      ctx.stroke();

      if (isCavityUnary) {
        drawRoundedRect(ctx, vp.x - 9, uy - 9, 18, 18, 4);
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fill();
      }
      ctx.fillStyle = obsVal !== null ? rgba(T.amber, 0.9) : rgba(T.card, 1);
      ctx.strokeStyle = isCavityUnary
        ? rgba(T.blue, 1)
        : obsVal !== null
          ? rgba(T.amber, 1)
          : rgba(T.subtle, 0.8);
      ctx.lineWidth = isCavityUnary ? 2.2 : 1.4;
      ctx.fillRect(vp.x - 5.5, uy - 5.5, 11, 11);
      ctx.strokeRect(vp.x - 5.5, uy - 5.5, 11, 11);

      if (s1State.preset === 'hmm') {
        ctx.fillStyle = isCavityUnary
          ? rgba(T.blue, 1)
          : obsVal !== null
            ? rgba(T.amber, 0.98)
            : rgba(T.subtle, 0.95);
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(obsVal !== null ? `e=${obsVal}` : `h=${H5[i].toFixed(1)}`, vp.x, uy + 18);
      }
      ctx.restore();
    }

    // Draw pairwise factor edges
    topo.edges.forEach(([u, v], ei) => {
      const p1 = varPts[u];
      const p2 = varPts[v];
      const fp = factorPts[ei];
      const fwdDone = bpRes.sentKeys.has(`${u}->${v}`);
      const bwdDone = bpRes.sentKeys.has(`${v}->${u}`);
      const isAct = activeRec?.hop.edgeIdx === ei;
      const isExcludedEdge = hlCavity && ei === focusHop.edgeIdx;
      const isCavityIn =
        hlCavity && ei !== focusHop.edgeIdx && (u === focusHop.from || v === focusHop.from);

      ctx.save();
      if (hlCavity && !isExcludedEdge && !isCavityIn) ctx.globalAlpha = 0.28;
      if (hlCompat && !isAct) ctx.globalAlpha = 0.55;

      if (isCavityIn) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (isExcludedEdge) {
        ctx.strokeStyle = rgba(T.crimson, 0.65);
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // Highlight outgoing half from focusHop.from -> factor in blue
        ctx.strokeStyle = rgba(T.blue, 0.96);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(varPts[focusHop.from].x, varPts[focusHop.from].y);
        ctx.lineTo(fp.x, fp.y);
        ctx.stroke();
      }

      if (!isExcludedEdge) {
        ctx.strokeStyle = isCavityIn
          ? rgba(T.blue, 0.98)
          : isAct && !hlCompat
            ? rgba(T.amber, 0.95)
            : hlCompat
              ? rgba(T.amber, 0.85)
              : fwdDone && bwdDone
                ? rgba(T.teal, 0.82)
                : fwdDone || bwdDone
                  ? rgba(T.blue, 0.72)
                  : rgba(T.border, 1);
        ctx.lineWidth = isCavityIn ? 3.5 : isAct ? 3.2 : hlCompat ? 2.6 : fwdDone || bwdDone ? 2.4 : 1.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Subtle directional ticks showing completed message flow
      const drawArrow = (from: { x: number; y: number }, to: { x: number; y: number }, offset: number, col: string) => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy;
        const ny = ux;
        const ax = from.x + dx * 0.5 + ux * (fSize * 0.85) + nx * offset;
        const ay = from.y + dy * 0.5 + uy * (fSize * 0.85) + ny * offset;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(ax + ux * 5, ay + uy * 5);
        ctx.lineTo(ax - ux * 3 + nx * 3.5, ay - uy * 3 + ny * 3.5);
        ctx.lineTo(ax - ux * 3 - nx * 3.5, ay - uy * 3 - ny * 3.5);
        ctx.closePath();
        ctx.fill();
      };
      if (fwdDone) drawArrow(p1, p2, -6, rgba(T.teal, 0.85));
      if (bwdDone) drawArrow(p2, p1, -6, rgba(T.blue, 0.85));
      ctx.restore();

      // Factor square node
      ctx.save();
      if (hlCompat) {
        drawRoundedRect(ctx, fp.x - fSize / 2 - 5, fp.y - fSize / 2 - 5, fSize + 10, fSize + 10, 6);
        ctx.fillStyle = rgba(T.amber, isAct ? 0.34 : 0.22);
        ctx.fill();
      } else if (hlCavity && !isExcludedEdge && !isCavityIn) {
        ctx.globalAlpha = 0.4;
      }
      ctx.fillStyle = isAct || hlCompat ? rgba(T.amber, 0.24) : rgba(T.card, 0.98);
      ctx.strokeStyle = isExcludedEdge
        ? rgba(T.crimson, 0.95)
        : isAct || hlCompat
          ? rgba(T.amber, 1)
          : s1State.J < 0
            ? rgba(T.crimson, 0.85)
            : rgba(T.fg, 0.55);
      ctx.lineWidth = hlCompat || isAct ? 2.5 : isExcludedEdge ? 2.2 : 1.5;
      drawRoundedRect(ctx, fp.x - fSize / 2, fp.y - fSize / 2, fSize, fSize, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isExcludedEdge
        ? rgba(T.crimson, 1)
        : isAct || hlCompat
          ? rgba(T.amber, 1)
          : rgba(T.muted, 0.95);
      ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`f`, fp.x, fp.y + 3);
      if (hlCompat && (ei === focusHop.edgeIdx || s1State.preset === 'hmm')) {
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`J=${s1State.J.toFixed(1)}`, fp.x, fp.y - fSize / 2 - 7);
      } else if (isExcludedEdge) {
        ctx.fillStyle = rgba(T.crimson, 1);
        ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText('excl.', fp.x, fp.y - fSize / 2 - 7);
      }
      ctx.restore();
    });

    // Variable circles filled according to BP marginal belief p(X_i=1)
    for (let i = 0; i < 5; i++) {
      const vp = varPts[i];
      const obsVal = s1State.obs[i];
      const b1 = bpRes.beliefs[i];
      const isObs = obsVal !== null;
      const isSender = hlCavity && i === focusHop.from;

      ctx.save();
      if (hlCompat) ctx.globalAlpha = 0.62;
      if (hlCavity && !isSender) {
        const isNbr = topo.edges.some(
          ([a, b], ej) =>
            ej !== focusHop.edgeIdx &&
            ((a === focusHop.from && b === i) || (b === focusHop.from && a === i)),
        );
        if (!isNbr) ctx.globalAlpha = 0.42;
      }

      if (isSender) {
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, varR + 6, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fill();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(vp.x, vp.y, varR, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 0.98);
      ctx.fill();
      ctx.clip();

      // Sand/belief fill proportional to P(X_i=1)
      const fillH = b1 * varR * 2;
      ctx.fillStyle = isSender
        ? rgba(T.blue, 0.36)
        : isObs
          ? rgba(T.amber, 0.42)
          : rgba(T.teal, 0.42);
      ctx.fillRect(vp.x - varR, vp.y + varR - fillH, varR * 2, fillH);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(vp.x, vp.y, varR, 0, Math.PI * 2);
      ctx.strokeStyle = isSender
        ? rgba(T.blue, 1)
        : isObs
          ? rgba(T.amber, 1)
          : rgba(T.teal, 0.95);
      ctx.lineWidth = isSender ? 3.2 : isObs ? 2.8 : 2.1;
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.98);
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`X${i + 1}`, vp.x, vp.y - 2);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(isObs ? `=${obsVal}` : b1.toFixed(2), vp.x, vp.y + 11);
      ctx.restore();
    }

    // Animated flying belief envelope along the active hop
    if (s1AnimHop) {
      const { hop, muXF, muFX, progress } = s1AnimHop;
      const pFrom = varPts[hop.from];
      const pFac = factorPts[hop.edgeIdx];
      const pTo = varPts[hop.to];
      if (progress < 0.5) {
        const t = easeInOutCubic(progress * 2);
        const ex = lerp(pFrom.x, pFac.x, t);
        const ey = lerp(pFrom.y, pFac.y, t) - 18 * Math.sin(t * Math.PI);
        drawEnvelope(
          ctx,
          ex,
          ey,
          rgba(T.card, 0.97),
          rgba(T.blue, 1),
          `${muXF[0].toFixed(2)},${muXF[1].toFixed(2)}`,
          rgba(T.blue, 1),
        );
      } else {
        const t = easeInOutCubic((progress - 0.5) * 2);
        const ex = lerp(pFac.x, pTo.x, t);
        const ey = lerp(pFac.y, pTo.y, t) - 18 * Math.sin(t * Math.PI);
        drawEnvelope(
          ctx,
          ex,
          ey,
          rgba(T.card, 0.97),
          rgba(T.amber, 1),
          `${muFX[0].toFixed(2)},${muFX[1].toFixed(2)}`,
          rgba(T.amber, 1),
        );
      }
    }

    // Top-left status badge inside left panel
    const statusCol = maxErr < 1e-10 ? rgba(T.teal, 1) : rgba(T.amber, 1);
    const statusTxt =
      maxErr < 1e-10
        ? `Exact! max err = ${maxErr.toExponential(1)}`
        : `In progress (${s1State.step}/8) · max err = ${maxErr.toFixed(3)}`;
    drawTextPill(
      ctx,
      [{ text: statusTxt, color: statusCol }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      'left',
      15,
      rgba(T.border, 0.8),
    );

    if (s1State.J < 0) {
      drawTextPill(
        ctx,
        [{ text: 'Antiferromagnetic (J < 0)', color: rgba(T.crimson, 0.96) }],
        lBox.x + lBox.w - 8,
        lBox.y + 8,
        rgba(T.bg, 0.9),
        'right',
        15,
        rgba(T.border, 0.8),
      );
    }

    // Right panel: BP belief bars vs Exact brute-force ticks
    drawRoundedRect(ctx, rBox.x, rBox.y, rBox.w, rBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Marginals: BP Belief vs. Exact (32 sums)', rBox.x + 2, rBox.y - 10);

    const rowTop = rBox.y + 22;
    const rowH = Math.min(34, (rBox.h - 76) / 5);
    const barX = rBox.x + 36;
    const barW = rBox.w - 110;

    for (let i = 0; i < 5; i++) {
      const y = rowTop + i * rowH;
      const bp = bpRes.beliefs[i];
      const ex = exact[i];
      const isObs = s1State.obs[i] !== null;

      ctx.fillStyle = isObs ? rgba(T.amber, 1) : rgba(T.fg, 0.92);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`X${i + 1}`, rBox.x + 12, y + 14);

      drawRoundedRect(ctx, barX, y + 4, barW, 13, 3);
      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fill();

      if (bp > 0.002) {
        drawRoundedRect(ctx, barX, y + 4, Math.max(3, bp * barW), 13, 3);
        ctx.fillStyle = isObs ? rgba(T.amber, 0.85) : rgba(T.teal, 0.88);
        ctx.fill();
      }

      // Exact brute-force vertical tick marker
      const tickX = barX + ex * barW;
      ctx.strokeStyle = rgba(T.fg, 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tickX, y + 1);
      ctx.lineTo(tickX, y + 20);
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(bp.toFixed(3), rBox.x + rBox.w - 10, y + 14);
    }

    // Scale axis for bars
    const axisY = rowTop + 5 * rowH + 2;
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const p of [0, 0.5, 1]) ctx.fillText(p.toFixed(1), barX + p * barW, axisY + 8);

    // Active envelope readout box at bottom of right panel
    const msgY = rBox.y + rBox.h - 42;
    drawRoundedRect(ctx, rBox.x + 10, msgY, rBox.w - 20, 32, 5);
    ctx.fillStyle = hlCavity
      ? rgba(T.blue, 0.12)
      : hlCompat
        ? rgba(T.amber, 0.14)
        : rgba(T.card, 0.9);
    ctx.fill();
    ctx.strokeStyle = hlCavity
      ? rgba(T.blue, 0.92)
      : hlCompat
        ? rgba(T.amber, 0.92)
        : rgba(T.border, 0.85);
    ctx.lineWidth = hlCavity || hlCompat ? 1.8 : 1;
    ctx.stroke();
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    if (activeRec) {
      const { hop, muXF, muFX } = activeRec;
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.fillText(
        `X${hop.from + 1}→f (${muXF[0].toFixed(2)},${muXF[1].toFixed(2)})  ⇒  f→X${hop.to + 1} (${muFX[0].toFixed(2)},${muFX[1].toFixed(2)})`,
        rBox.x + rBox.w / 2,
        msgY + 20,
      );
    } else {
      ctx.fillStyle = rgba(T.muted, 0.95);
      ctx.fillText('Press Step Forward to mail first envelope', rBox.x + rBox.w / 2, msgY + 20);
    }

    valFg1J.textContent = s1State.J.toFixed(2);
    const bpStr = bpRes.beliefs.map((v) => v.toFixed(4)).join(', ');
    fg1Readout.textContent = `step=${s1State.step}/8 · BP=(${bpStr}) · max_err=${maxErr.toExponential(1)}`;
    fg1Eq.innerHTML = renderInlineMath(
      activeRec
        ? `\\hl{cavity-exclude}{blue}{\\mu_{X_${activeRec.hop.from + 1} \\to f} = (${activeRec.muXF[0].toFixed(2)},\\, ${activeRec.muXF[1].toFixed(2)})} \\;\\xrightarrow{\\hl{compat-tile}{amber}{J=${s1State.J.toFixed(2)}}}\\; \\mu_{f \\to X_${activeRec.hop.to + 1}} = (${activeRec.muFX[0].toFixed(2)},\\, ${activeRec.muFX[1].toFixed(2)}), \\quad \\max_i|\\hat{p}_i - p_i| = ${maxErr < 1e-12 ? '0' : maxErr.toExponential(1)}`
        : `\\text{Initial uniform envelopes: } \\mu_{f \\to x} = (0.50,\\, 0.50), \\quad \\max_i|\\hat{p}_i - p_i| = ${maxErr.toFixed(3)}`,
    );
  }

  const onS1Move = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const hit = s1VarHitboxes.some((hb) => Math.hypot(px - hb.x, py - hb.y) <= hb.r);
    s1Canvas.style.cursor = hit ? 'pointer' : 'default';
  };

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (let i = 0; i < s1VarHitboxes.length; i++) {
      const hb = s1VarHitboxes[i];
      if (Math.hypot(px - hb.x, py - hb.y) <= hb.r) {
        const cur = s1State.obs[i];
        s1State.obs[i] = cur === null ? 0 : cur === 0 ? 1 : null;
        stopS1Anim();
        drawTree();
        break;
      }
    }
  };
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerdown', onS1Down);

  fg1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      fg1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.preset = (btn.dataset.preset as 'hmm' | 'tree') ?? 'hmm';
      s1State.step = 8;
      stopS1Anim();
      drawTree();
    });
  });

  fg1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'back') {
        s1State.step = Math.max(0, s1State.step - 1);
        stopS1Anim();
        drawTree();
      } else if (act === 'fwd') {
        if (s1State.step < 8) {
          s1State.step += 1;
          triggerS1HopAnim(s1State.step);
        }
      } else if (act === 'exact') {
        s1State.step = 8;
        stopS1Anim();
        drawTree();
      } else if (act === 'reset') {
        s1State.step = 0;
        stopS1Anim();
        drawTree();
      }
    });
  });

  slFg1J.addEventListener('input', () => {
    s1State.J = Number(slFg1J.value);
    stopS1Anim();
    drawTree();
  });

  // =========================================================================
  // Stage 02 — Complexity Explosion: K^N vs. O(N K^2)
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-fg-complexity');
  const fg2PresetBtns = qa<HTMLButtonElement>('.fg2-preset');
  const fg2KBtns = qa<HTMLButtonElement>('.fg2-kbtn');
  const slFg2N = q<HTMLInputElement>('#sl-fg2-n');
  const valFg2N = q<HTMLElement>('#val-fg2-n');
  const fg2Readout = q<HTMLElement>('#fg2-readout');
  const fg2Eq = q<HTMLElement>('#fg2-eq');

  const s2State = { N: 10, K: 2 };

  function syncFg2Buttons(): void {
    fg2KBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.k) === s2State.K ? 'true' : 'false'));
    fg2PresetBtns.forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        Number(b.dataset.n) === s2State.N && Number(b.dataset.k) === s2State.K ? 'true' : 'false',
      ),
    );
    slFg2N.value = String(s2State.N);
  }

  function drawComplexity(): void {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { N, K } = s2State;
    const bfNow = Math.pow(K, N);
    const bpNow = 2 * (N - 1) * K * K;
    const speedup = bfNow / bpNow;

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.54), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 250 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: log10 curves n = 3..20
    drawRoundedRect(ctx, lBox.x, lBox.y, lBox.w, lBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Log₁₀ Scaling Curves (K = ${K} states)`, lBox.x + 2, lBox.y - 10);

    const plL = lBox.x + 42;
    const plR = lBox.x + lBox.w - 16;
    const plT = lBox.y + 18;
    const plB = lBox.y + lBox.h - 28;
    const maxLog = 12.5;
    const toX = (n: number) => plL + ((n - 3) / 17) * (plR - plL);
    const toY = (lg: number) => plB - clamp(lg / maxLog, 0, 1) * (plB - plT);

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const lg of [0, 3, 6, 9, 12]) {
      ctx.beginPath();
      ctx.moveTo(plL, toY(lg));
      ctx.lineTo(plR, toY(lg));
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(lg === 0 ? '1' : `10${toSuperscript(lg)}`, plL - 6, toY(lg) + 3.5);
    }

    const hlJoint = activeHl === 'joint-wall';
    const hlLocal = activeHl === 'local-ops';
    const hlGap = activeHl === 'speedup-gap';

    // Shaded speedup region between BP and Brute Force
    ctx.beginPath();
    for (let n = 3; n <= 20; n++) {
      const lg = n * Math.log10(K);
      if (n === 3) ctx.moveTo(toX(n), toY(lg));
      else ctx.lineTo(toX(n), toY(lg));
    }
    for (let n = 20; n >= 3; n--) {
      const lg = Math.log10(2 * (n - 1) * K * K);
      ctx.lineTo(toX(n), toY(lg));
    }
    ctx.closePath();
    ctx.fillStyle = hlGap ? rgba(T.amber, 0.3) : rgba(T.amber, hlJoint || hlLocal ? 0.06 : 0.14);
    ctx.fill();
    if (hlGap) {
      ctx.strokeStyle = rgba(T.amber, 0.85);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Brute force K^n line
    ctx.save();
    if (hlLocal) ctx.globalAlpha = 0.32;
    const strokeBf = () => {
      ctx.beginPath();
      for (let n = 3; n <= 20; n++) {
        const px = toX(n);
        const py = toY(n * Math.log10(K));
        if (n === 3) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlJoint) {
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 8.5;
      strokeBf();
    }
    ctx.strokeStyle = rgba(T.crimson, 0.96);
    ctx.lineWidth = hlJoint ? 3.4 : 2.6;
    strokeBf();
    ctx.restore();

    // Sum-product 2(n-1)K^2 line
    ctx.save();
    if (hlJoint) ctx.globalAlpha = 0.32;
    const strokeBp = () => {
      ctx.beginPath();
      for (let n = 3; n <= 20; n++) {
        const px = toX(n);
        const py = toY(Math.log10(2 * (n - 1) * K * K));
        if (n === 3) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlLocal) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      strokeBp();
    }
    ctx.strokeStyle = rgba(T.teal, 0.96);
    ctx.lineWidth = hlLocal ? 3.4 : 2.6;
    strokeBp();
    ctx.restore();

    // Active N cursor
    const cx = toX(N);
    const yBfNow = toY(Math.log10(bfNow));
    const yBpNow = toY(Math.log10(bpNow));
    ctx.strokeStyle = rgba(T.blue, hlGap ? 0.3 : 0.72);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, plT);
    ctx.lineTo(cx, plB);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hlGap && Math.abs(yBpNow - yBfNow) > 8) {
      const yTop = Math.min(yBfNow, yBpNow);
      const yBot = Math.max(yBfNow, yBpNow);
      ctx.strokeStyle = rgba(T.amber, 0.34);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx, yBot);
      ctx.stroke();

      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx, yBot);
      ctx.stroke();

      // Arrowheads pointing to both curves
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx - 4.5, yTop + 7);
      ctx.lineTo(cx + 4.5, yTop + 7);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, yBot);
      ctx.lineTo(cx - 4.5, yBot - 7);
      ctx.lineTo(cx + 4.5, yBot - 7);
      ctx.closePath();
      ctx.fill();
    }

    if (hlJoint) {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(cx, yBfNow, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, hlLocal ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(cx, yBfNow, hlJoint ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();

    if (hlLocal) {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(cx, yBpNow, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, hlJoint ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(cx, yBpNow, hlLocal ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();

    // X-axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const n of [3, 6, 10, 14, 17, 20]) ctx.fillText(`${n}`, toX(n), plB + 14);
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.fillText('Chain length N', (plL + plR) / 2, plB + 25);

    // Floating speedup pill
    drawTextPill(
      ctx,
      [
        {
          text:
            speedup >= 1
              ? `Speedup: ${fmtSci(speedup)}×`
              : `Overhead at tiny N (${speedup.toFixed(2)}×)`,
          color: hlGap ? rgba(T.amber, 1) : speedup >= 1 ? rgba(T.teal, 1) : rgba(T.amber, 1),
        },
      ],
      plL + 8,
      plT + 4,
      hlGap ? rgba(T.amber, 0.16) : rgba(T.bg, 0.9),
      'left',
      15,
      hlGap ? rgba(T.amber, 0.95) : rgba(T.border, 0.8),
    );

    // Right panel: instant log10 bar comparison + 3 unification cards
    drawRoundedRect(ctx, rBox.x, rBox.y, rBox.w, rBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`At N = ${N}, K = ${K}: Same Exact Answer`, rBox.x + 2, rBox.y - 10);

    const bX = rBox.x + 14;
    const bMaxW = rBox.w - 28;
    const barRow = (y: number, label: string, val: number, col: RGB, isSpot: boolean, isDim: boolean) => {
      ctx.save();
      if (isDim) ctx.globalAlpha = 0.42;
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, bX, y);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(col, 1);
      ctx.fillText(fmtSci(val), bX + bMaxW, y);
      drawRoundedRect(ctx, bX, y + 6, bMaxW, 14, 3);
      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fill();
      const frac = clamp(Math.log10(Math.max(1, val)) / maxLog, 0.02, 1);
      if (isSpot) {
        drawRoundedRect(ctx, bX - 2, y + 4, frac * bMaxW + 4, 18, 5);
        ctx.fillStyle = rgba(col, 0.25);
        ctx.fill();
      }
      drawRoundedRect(ctx, bX, y + 6, frac * bMaxW, 14, 3);
      ctx.fillStyle = rgba(col, isSpot ? 1 : 0.9);
      ctx.fill();
      ctx.restore();
    };
    barRow(rBox.y + 24, 'Brute-force table (K^N)', bfNow, T.crimson, hlJoint, hlLocal || hlGap);
    barRow(rBox.y + 66, 'Sum-product ops 2(N-1)K²', bpNow, T.teal, hlLocal, hlJoint || hlGap);

    // Unification trio cards at bottom of right panel
    const cardTop = rBox.y + 114;
    const cardH = Math.min(116, rBox.h - 128);
    const cGap = 8;
    const cardW = (rBox.w - 28 - cGap * 2) / 3;
    const cards = [
      { title: 'Bayes', sub: 'N = 2, 1 factor', note: 'Scissors cut', col: T.blue, kind: 'bayes' as const },
      { title: 'HMM', sub: 'Discrete chain', note: 'αₜ · βₜ passes', col: T.teal, kind: 'hmm' as const },
      { title: 'Kalman', sub: 'Gaussian chain', note: '(μ, Λ) envelopes', col: T.purple, kind: 'kalman' as const },
    ];
    cards.forEach((c, idx) => {
      const cx0 = rBox.x + 14 + idx * (cardW + cGap);
      drawRoundedRect(ctx, cx0, cardTop, cardW, cardH, 6);
      ctx.fillStyle = rgba(T.card, 0.92);
      ctx.fill();
      ctx.strokeStyle = rgba(c.col, 0.65);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Tiny schematic glyph
      const gy = cardTop + 26;
      const gcx = cx0 + cardW / 2;
      ctx.strokeStyle = rgba(c.col, 0.85);
      ctx.lineWidth = 1.6;
      if (c.kind === 'bayes') {
        ctx.beginPath();
        ctx.moveTo(gcx - 16, gy);
        ctx.lineTo(gcx + 16, gy);
        ctx.stroke();
        ctx.fillStyle = rgba(c.col, 0.95);
        ctx.beginPath();
        ctx.arc(gcx - 16, gy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(gcx - 4, gy - 4, 8, 8);
        ctx.beginPath();
        ctx.arc(gcx + 16, gy, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (c.kind === 'hmm') {
        ctx.beginPath();
        ctx.moveTo(gcx - 20, gy);
        ctx.lineTo(gcx + 20, gy);
        ctx.stroke();
        for (const dx of [-20, 0, 20]) {
          ctx.fillStyle = rgba(c.col, 0.9);
          ctx.beginPath();
          ctx.arc(gcx + dx, gy, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.card, 1);
        ctx.fillRect(gcx - 13, gy - 3, 6, 6);
        ctx.strokeRect(gcx - 13, gy - 3, 6, 6);
        ctx.fillRect(gcx + 7, gy - 3, 6, 6);
        ctx.strokeRect(gcx + 7, gy - 3, 6, 6);
      } else {
        // Tiny Gaussian curve
        ctx.beginPath();
        for (let k = -16; k <= 16; k += 2) {
          const px = gcx + k;
          const py = gy + 8 - 14 * Math.exp(-(k * k) / 42);
          if (k === -16) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      ctx.fillStyle = rgba(c.col, 1);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.title, gcx, cardTop + Math.min(58, cardH - 34));
      ctx.fillStyle = rgba(T.muted, 0.95);
      ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(c.sub, gcx, cardTop + Math.min(76, cardH - 20));
      ctx.fillStyle = rgba(T.subtle, 0.95);
      ctx.font = '9px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(c.note, gcx, cardTop + Math.min(92, cardH - 8));
    });

    valFg2N.textContent = `N = ${N}`;
    fg2Readout.textContent = `N=${N}, K=${K} · Joint K^N=${fmtSci(bfNow)} · Sum-product=${fmtSci(bpNow)} ops · Ratio=${speedup < 10 ? speedup.toFixed(2) : fmtSci(speedup)}×`;
    const bfTex =
      bfNow >= 1e6
        ? `${(bfNow / Math.pow(10, Math.floor(Math.log10(bfNow)))).toFixed(2)} \\times 10^{${Math.floor(Math.log10(bfNow))}}`
        : Math.round(bfNow).toLocaleString('en-US');
    const spTex =
      speedup < 10
        ? speedup.toFixed(2)
        : `${(speedup / Math.pow(10, Math.floor(Math.log10(speedup)))).toFixed(2)} \\times 10^{${Math.floor(Math.log10(speedup))}}`;
    fg2Eq.innerHTML = renderInlineMath(
      `\\hl{joint-wall}{crimson}{${K}^{${N}} = ${bfTex}} \\quad\\text{vs.}\\quad \\hl{local-ops}{teal}{2(${N}-1)\\cdot ${K}^2 = ${bpNow}} \\quad\\Big(\\hl{speedup-gap}{amber}{\\text{speedup } ${spTex}\\times}\\Big)`,
    );
  }

  fg2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2State.N = Number(btn.dataset.n);
      s2State.K = Number(btn.dataset.k);
      syncFg2Buttons();
      drawComplexity();
    });
  });

  fg2KBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2State.K = Number(btn.dataset.k);
      syncFg2Buttons();
      drawComplexity();
    });
  });

  slFg2N.addEventListener('input', () => {
    s2State.N = Number(slFg2N.value);
    syncFg2Buttons();
    drawComplexity();
  });

  // =========================================================================
  // Stage 03 — Loopy Belief Propagation on a 4-Cycle (Zero Lies)
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-fg-loopy');
  const fg3PresetBtns = qa<HTMLButtonElement>('.fg3-preset');
  const btnFg3Loop = q<HTMLButtonElement>('#btn-fg3-loop');
  const slFg3J = q<HTMLInputElement>('#sl-fg3-j');
  const slFg3Alpha = q<HTMLInputElement>('#sl-fg3-alpha');
  const valFg3J = q<HTMLElement>('#val-fg3-j');
  const valFg3Alpha = q<HTMLElement>('#val-fg3-alpha');
  const fg3Readout = q<HTMLElement>('#fg3-readout');
  const fg3Eq = q<HTMLElement>('#fg3-eq');

  const H4 = [0.35, -0.15, 0.20, -0.10];

  const s3State = {
    preset: 'strong' as 'weak' | 'strong' | 'frustrated',
    loopOn: true,
    frustrated: false,
    J: 1.15,
    alpha: 1.0,
    skewInit: false,
  };

  let s3PulsePhase = 0;
  let s3PulseRaf: number | null = null;
  let s3LastTick = 0;

  interface LoopyResult {
    exact: number[];
    finalBp: number[];
    histX1: number[];
    histErr: number[];
    edges: Array<[number, number]>;
    signs: number[];
    swingEarly: number;
    swingLate: number;
    maxErr: number;
  }

  function runLoopy(overrideAlpha?: number): LoopyResult {
    const edges: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
    ];
    const signs = [1, 1, 1];
    if (s3State.loopOn) {
      edges.push([3, 0]);
      signs.push(s3State.frustrated ? -1 : 1);
    }
    const U: Array<[number, number]> = H4.map((hi) => norm2([Math.exp(-hi), Math.exp(hi)]));
    const Fm = edges.map((_, k) => pairMat(s3State.J, signs[k]));

    // Exact brute force over 2^4 = 16 states
    const exact = [0, 0, 0, 0];
    let z = 0;
    for (let mask = 0; mask < 16; mask++) {
      const xs = [
        (mask >> 0) & 1,
        (mask >> 1) & 1,
        (mask >> 2) & 1,
        (mask >> 3) & 1,
      ];
      let w = U[0][xs[0]] * U[1][xs[1]] * U[2][xs[2]] * U[3][xs[3]];
      for (let k = 0; k < edges.length; k++) {
        w *= Fm[k][xs[edges[k][0]]][xs[edges[k][1]]];
      }
      z += w;
      for (let i = 0; i < 4; i++) {
        if (xs[i] === 1) exact[i] += w;
      }
    }
    for (let i = 0; i < 4; i++) exact[i] /= z;

    // Factor-to-var messages [edgeIdx][0=to u, 1=to v]
    let m: Array<[[number, number], [number, number]]> = edges.map(() =>
      s3State.skewInit
        ? [
            [0.15, 0.85],
            [0.85, 0.15],
          ]
        : [
            [0.5, 0.5],
            [0.5, 0.5],
          ],
    );

    const getBel = (): number[] =>
      [0, 1, 2, 3].map((i) => {
        let b: [number, number] = [U[i][0], U[i][1]];
        for (let k = 0; k < edges.length; k++) {
          if (edges[k][0] === i) b = mul2(b, m[k][0]);
          if (edges[k][1] === i) b = mul2(b, m[k][1]);
        }
        return norm2(b)[1];
      });

    const iters = 40;
    const histX1: number[] = [];
    const histErr: number[] = [];
    const b0 = getBel();
    histX1.push(b0[0]);
    histErr.push(Math.max(...b0.map((v, i) => Math.abs(v - exact[i]))));

    const al = overrideAlpha ?? s3State.alpha;
    for (let t = 0; t < iters; t++) {
      const nxt: Array<[[number, number], [number, number]]> = [];
      for (let k = 0; k < edges.length; k++) {
        const [u, v] = edges[k];
        let vu: [number, number] = [U[u][0], U[u][1]];
        let vv: [number, number] = [U[v][0], U[v][1]];
        for (let j = 0; j < edges.length; j++) {
          if (j === k) continue;
          const [a, b] = edges[j];
          if (a === u) vu = mul2(vu, m[j][0]);
          if (b === u) vu = mul2(vu, m[j][1]);
          if (a === v) vv = mul2(vv, m[j][0]);
          if (b === v) vv = mul2(vv, m[j][1]);
        }
        const n1 = norm2(matVec2(Fm[k], norm2(vv)));
        const n2 = norm2(matVec2(Fm[k], norm2(vu)));
        // Geometric (log-space) damping
        const d1 = norm2([
          Math.pow(Math.max(1e-18, n1[0]), al) * Math.pow(Math.max(1e-18, m[k][0][0]), 1 - al),
          Math.pow(Math.max(1e-18, n1[1]), al) * Math.pow(Math.max(1e-18, m[k][0][1]), 1 - al),
        ]);
        const d2 = norm2([
          Math.pow(Math.max(1e-18, n2[0]), al) * Math.pow(Math.max(1e-18, m[k][1][0]), 1 - al),
          Math.pow(Math.max(1e-18, n2[1]), al) * Math.pow(Math.max(1e-18, m[k][1][1]), 1 - al),
        ]);
        nxt.push([d1, d2]);
      }
      m = nxt;
      const bt = getBel();
      histX1.push(bt[0]);
      histErr.push(Math.max(...bt.map((v, i) => Math.abs(v - exact[i]))));
    }

    const early = histX1.slice(1, 13);
    const late = histX1.slice(26, 41);
    const finalBp = getBel();
    return {
      exact,
      finalBp,
      histX1,
      histErr,
      edges,
      signs,
      swingEarly: Math.max(...early) - Math.min(...early),
      swingLate: Math.max(...late) - Math.min(...late),
      maxErr: histErr[histErr.length - 1],
    };
  }

  function startLoopPulse(): void {
    if (s3PulseRaf !== null) return;
    if (prefersReducedMotion() || !s3State.loopOn) return;
    s3LastTick = performance.now();
    const tick = (now: number) => {
      if (!s3State.loopOn || prefersReducedMotion()) {
        s3PulseRaf = null;
        return;
      }
      const dt = Math.max(0, Math.min(0.1, (now - s3LastTick) / 1000));
      s3LastTick = now;
      s3PulsePhase = (((s3PulsePhase + dt * 0.45) % 1) + 1) % 1;
      drawLoopy();
      s3PulseRaf = requestAnimationFrame(tick);
    };
    s3PulseRaf = requestAnimationFrame(tick);
  }

  function stopLoopPulse(): void {
    if (s3PulseRaf !== null) {
      cancelAnimationFrame(s3PulseRaf);
      s3PulseRaf = null;
    }
  }

  function drawLoopy(): void {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 595 : 360;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const res = runLoopy();
    const hlFresh = activeHl === 'fresh-update';
    const hlInertia = activeHl === 'msg-inertia';
    const undampedRes = hlInertia ? runLoopy(1.0) : null;
    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 26;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.47), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 254 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: 4-node square factor graph
    drawRoundedRect(ctx, lBox.x, lBox.y, lBox.w, lBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s3State.loopOn ? '4-Cycle Factor Graph (Loop ON)' : '4-Node Chain (Tree — Exact!)',
      lBox.x + 2,
      lBox.y - 10,
    );

    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h * 0.52;
    const sx = Math.min(lBox.w * 0.29, 78);
    const sy = Math.min(lBox.h * 0.27, 68);
    const pts = [
      { x: cx - sx, y: cy - sy }, // X1 (top-left)
      { x: cx + sx, y: cy - sy }, // X2 (top-right)
      { x: cx + sx, y: cy + sy }, // X3 (bottom-right)
      { x: cx - sx, y: cy + sy }, // X4 (bottom-left)
    ];

    // Draw edges & factors
    const fullEdges: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ];
    fullEdges.forEach(([u, v], k) => {
      const p1 = pts[u];
      const p2 = pts[v];
      const isLoopEdge = k === 3;
      const active = !isLoopEdge || s3State.loopOn;
      const isNeg = isLoopEdge && s3State.frustrated && s3State.loopOn;

      ctx.save();
      if (!active) {
        ctx.strokeStyle = rgba(T.border, 0.5);
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 1.4;
      } else if (isNeg) {
        ctx.strokeStyle = rgba(T.crimson, 0.92);
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2.8;
      } else {
        if (hlFresh && s3State.loopOn) {
          ctx.strokeStyle = rgba(T.amber, 0.28);
          ctx.lineWidth = 8.5;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
        ctx.strokeStyle = s3State.loopOn ? rgba(T.amber, 0.85) : rgba(T.teal, 0.88);
        ctx.lineWidth = hlFresh && s3State.loopOn ? 3.2 : 2.6;
      }
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.restore();

      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      if (active) {
        if (hlInertia) {
          drawRoundedRect(ctx, mx - 15, my - 13, 30, 26, 6);
          ctx.fillStyle = rgba(T.purple, 0.26);
          ctx.fill();
        }
        drawRoundedRect(ctx, mx - 11, my - 9, 22, 18, 3);
        ctx.fillStyle = rgba(T.card, 0.98);
        ctx.fill();
        ctx.strokeStyle = hlInertia
          ? rgba(T.purple, 1)
          : isNeg
            ? rgba(T.crimson, 1)
            : s3State.loopOn
              ? rgba(T.amber, 0.95)
              : rgba(T.teal, 0.95);
        ctx.lineWidth = hlInertia ? 2.2 : 1.5;
        ctx.stroke();
        ctx.fillStyle = hlInertia ? rgba(T.purple, 1) : isNeg ? rgba(T.crimson, 1) : rgba(T.fg, 0.9);
        ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isNeg ? '-J' : '+J', mx, my + 3.2);
      } else {
        ctx.fillStyle = rgba(T.subtle, 0.9);
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('cut', mx, my + 3);
      }
    });

    // Animated echo bead orbiting the 4-cycle when Loop ON
    if (s3State.loopOn && !prefersReducedMotion()) {
      const seg = s3PulsePhase * 4;
      const idx = ((Math.floor(seg) % 4) + 4) % 4;
      const frac = seg - Math.floor(seg);
      const a = pts[idx];
      const b = pts[(idx + 1) % 4];
      const bx = lerp(a.x, b.x, frac);
      const by = lerp(a.y, b.y, frac);
      ctx.fillStyle = s3State.frustrated ? rgba(T.crimson, 0.95) : rgba(T.amber, 0.95);
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Draw variable nodes with BP vs Exact comparison
    const rNode = 23;
    for (let i = 0; i < 4; i++) {
      const pt = pts[i];
      const err = Math.abs(res.finalBp[i] - res.exact[i]);
      const col = err < 0.005 ? T.teal : err < 0.06 ? T.amber : T.crimson;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rNode, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 0.98);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.98);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`X${i + 1}`, pt.x, pt.y - 3);
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(col, 1);
      ctx.fillText(res.finalBp[i].toFixed(2), pt.x, pt.y + 10);

      // Exact value tucked just outside
      const oy = i < 2 ? pt.y - rNode - 7 : pt.y + rNode + 13;
      ctx.fillStyle = rgba(T.muted, 0.95);
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`ex:${res.exact[i].toFixed(2)}`, pt.x, oy);
    }

    // Center badge inside square
    if (s3State.loopOn) {
      drawTextPill(
        ctx,
        [
          {
            text: s3State.frustrated ? 'Frustrated echo' : 'Overcounting echo',
            color: s3State.frustrated ? rgba(T.crimson, 1) : rgba(T.amber, 1),
          },
        ],
        cx,
        cy - 9,
        rgba(T.bg, 0.92),
        'center',
        14,
        rgba(T.border, 0.8),
      );
    } else {
      drawTextPill(
        ctx,
        [{ text: 'Acyclic · Exact', color: rgba(T.teal, 1) }],
        cx,
        cy - 9,
        rgba(T.bg, 0.92),
        'center',
        14,
        rgba(T.border, 0.8),
      );
    }

    // Right panel: top plot (X1 trajectory), bottom plot (max error)
    drawRoundedRect(ctx, rBox.x, rBox.y, rBox.w, rBox.h, 8);
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Belief p̂(X₁=1) & Max Error over 40 Iterations', rBox.x + 2, rBox.y - 10);

    const pL = rBox.x + 36;
    const pR = rBox.x + rBox.w - 14;
    const toIX = (t: number) => pL + (t / 40) * (pR - pL);

    // Top subplot: X1 belief in [0, 1]
    const tTop = rBox.y + 18;
    const tH = Math.floor(rBox.h * 0.44);
    const toPY = (p: number) => tTop + tH - clamp(p, 0, 1) * tH;

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const p of [0, 0.5, 1]) {
      ctx.beginPath();
      ctx.moveTo(pL, toPY(p));
      ctx.lineTo(pR, toPY(p));
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(p.toFixed(1), pL - 5, toPY(p) + 3);
    }

    // Exact X1 dashed horizontal line
    ctx.save();
    if (hlFresh || hlInertia) ctx.globalAlpha = 0.42;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.95);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pL, toPY(res.exact[0]));
    ctx.lineTo(pR, toPY(res.exact[0]));
    ctx.stroke();
    ctx.restore();

    // Purple undamped comparison overlay when msg-inertia is spotlighted
    if (hlInertia && undampedRes && s3State.alpha < 0.99) {
      ctx.save();
      ctx.fillStyle = rgba(T.purple, 0.14);
      ctx.beginPath();
      undampedRes.histX1.forEach((v, t) => {
        if (t === 0) ctx.moveTo(toIX(t), toPY(v));
        else ctx.lineTo(toIX(t), toPY(v));
      });
      for (let t = res.histX1.length - 1; t >= 0; t--) {
        ctx.lineTo(toIX(t), toPY(res.histX1[t]));
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = rgba(T.purple, 0.88);
      ctx.lineWidth = 1.9;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      undampedRes.histX1.forEach((v, t) => {
        if (t === 0) ctx.moveTo(toIX(t), toPY(v));
        else ctx.lineTo(toIX(t), toPY(v));
      });
      ctx.stroke();
      ctx.restore();
    }

    // Loopy BP X1 trajectory
    const strokeX1 = () => {
      ctx.beginPath();
      res.histX1.forEach((v, t) => {
        if (t === 0) ctx.moveTo(toIX(t), toPY(v));
        else ctx.lineTo(toIX(t), toPY(v));
      });
      ctx.stroke();
    };
    if (hlFresh || hlInertia) {
      ctx.strokeStyle = hlInertia ? rgba(T.purple, 0.28) : rgba(T.amber, 0.28);
      ctx.lineWidth = 7.5;
      strokeX1();
    }
    ctx.strokeStyle = hlInertia ? rgba(T.purple, 0.95) : rgba(T.amber, 0.98);
    ctx.lineWidth = hlFresh || hlInertia ? 3.1 : 2.3;
    strokeX1();

    // End marker
    if (hlFresh || hlInertia) {
      ctx.fillStyle = hlInertia ? rgba(T.purple, 0.28) : rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(toIX(40), toPY(res.finalBp[0]), 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = hlInertia ? rgba(T.purple, 1) : rgba(T.amber, 1);
    ctx.beginPath();
    ctx.arc(toIX(40), toPY(res.finalBp[0]), hlFresh || hlInertia ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();

    // Bottom subplot: Max error in [0, 0.4]
    const eTop = tTop + tH + 26;
    const eH = rBox.y + rBox.h - eTop - 22;
    const errCap = Math.max(0.25, Math.min(0.6, Math.max(...res.histErr) * 1.15));
    const toEY = (e: number) => eTop + eH - clamp(e / errCap, 0, 1) * eH;

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pL, eTop + eH);
    ctx.lineTo(pR, eTop + eH);
    ctx.moveTo(pL, eTop);
    ctx.lineTo(pR, eTop);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '9.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText('0.0', pL - 5, eTop + eH + 3);
    ctx.fillText(errCap.toFixed(2), pL - 5, eTop + 6);

    ctx.save();
    if (hlFresh || hlInertia) ctx.globalAlpha = 0.42;
    ctx.fillStyle = rgba(T.crimson, 0.14);
    ctx.beginPath();
    ctx.moveTo(toIX(0), eTop + eH);
    res.histErr.forEach((e, t) => ctx.lineTo(toIX(t), toEY(e)));
    ctx.lineTo(toIX(40), eTop + eH);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(T.crimson, 0.95);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    res.histErr.forEach((e, t) => {
      if (t === 0) ctx.moveTo(toIX(t), toEY(e));
      else ctx.lineTo(toIX(t), toEY(e));
    });
    ctx.stroke();
    ctx.restore();

    // Error subplot title
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Max error across X₁..X₄ (final = ${res.maxErr.toFixed(4)})`, pL + 2, eTop - 7);

    // X-axis labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const t of [0, 10, 20, 30, 40]) ctx.fillText(`${t}`, toIX(t), eTop + eH + 14);

    // Pill inside top plot summarizing gap
    drawTextPill(
      ctx,
      [
        {
          text: hlInertia
            ? s3State.alpha < 0.99
              ? `dashed purple: α=1.00 (no inertia)`
              : `α=1.00 (no inertia yet)`
            : `bp=${res.finalBp[0].toFixed(4)} vs ex=${res.exact[0].toFixed(4)}`,
          color: hlInertia
            ? rgba(T.purple, 1)
            : res.maxErr < 0.005
              ? rgba(T.teal, 1)
              : rgba(T.crimson, 1),
        },
      ],
      pR - 2,
      tTop + 4,
      hlInertia
        ? rgba(T.purple, 0.14)
        : hlFresh
          ? rgba(T.amber, 0.14)
          : rgba(T.bg, 0.9),
      'right',
      14,
      hlInertia
        ? rgba(T.purple, 0.9)
        : hlFresh
          ? rgba(T.amber, 0.9)
          : rgba(T.border, 0.8),
    );

    valFg3J.textContent = s3State.J.toFixed(2);
    valFg3Alpha.textContent = s3State.alpha.toFixed(2);
    btnFg3Loop.setAttribute('aria-pressed', s3State.loopOn ? 'true' : 'false');
    btnFg3Loop.textContent = s3State.loopOn ? 'Loop Edge f₄₁: ON' : 'Loop Edge f₄₁: OFF';

    fg3Readout.textContent =
      `J=${s3State.J.toFixed(2)} · α=${s3State.alpha.toFixed(2)} · loop=${s3State.loopOn ? 'ON' : 'OFF'} · ` +
      `exact₁=${res.exact[0].toFixed(4)} · bp₁=${res.finalBp[0].toFixed(4)} · max_err=${res.maxErr.toFixed(4)} · swing=${res.swingEarly.toFixed(2)}→${res.swingLate.toFixed(2)}`;
    fg3Eq.innerHTML = renderInlineMath(
      s3State.loopOn
        ? `\\hl{fresh-update}{amber}{\\hat{p}_{\\mathrm{BP}}(X_1=1) = ${res.finalBp[0].toFixed(4)}}, \\quad p_{\\mathrm{exact}}(X_1=1) = ${res.exact[0].toFixed(4)}, \\quad \\hl{msg-inertia}{purple}{\\alpha = ${s3State.alpha.toFixed(2)}}, \\quad \\max_i|\\hat{p}_i - p_i| = ${res.maxErr.toFixed(4)}`
        : `\\text{Loop cut (tree): } \\hat{p}_{\\mathrm{BP}}(X_1=1) = p_{\\mathrm{exact}}(X_1=1) = ${res.exact[0].toFixed(4)}, \\quad \\hl{msg-inertia}{purple}{\\alpha = ${s3State.alpha.toFixed(2)}}, \\quad \\max_i|\\hat{p}_i - p_i| = ${res.maxErr < 1e-12 ? '0' : res.maxErr.toExponential(1)}`,
    );
  }

  fg3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      fg3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const p = (btn.dataset.preset as 'weak' | 'strong' | 'frustrated') ?? 'strong';
      s3State.preset = p;
      s3State.loopOn = true;
      if (p === 'weak') {
        s3State.J = 0.25;
        s3State.frustrated = false;
        s3State.alpha = 1.0;
        s3State.skewInit = false;
      } else if (p === 'strong') {
        s3State.J = 1.15;
        s3State.frustrated = false;
        s3State.alpha = 1.0;
        s3State.skewInit = false;
      } else {
        s3State.J = 1.5;
        s3State.frustrated = true;
        s3State.alpha = 1.0;
        s3State.skewInit = true;
      }
      slFg3J.value = s3State.J.toFixed(2);
      slFg3Alpha.value = s3State.alpha.toFixed(2);
      drawLoopy();
      startLoopPulse();
    });
  });

  btnFg3Loop.addEventListener('click', () => {
    s3State.loopOn = !s3State.loopOn;
    if (s3State.loopOn) startLoopPulse();
    else stopLoopPulse();
    drawLoopy();
  });

  slFg3J.addEventListener('input', () => {
    s3State.J = Number(slFg3J.value);
    drawLoopy();
  });

  slFg3Alpha.addEventListener('input', () => {
    s3State.alpha = Number(slFg3Alpha.value);
    drawLoopy();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches(): void {
    q('#sw-fg1-bp').style.background = rgba(T.teal, 0.9);
    q('#sw-fg1-ex').style.background = rgba(T.fg, 0.92);
    q('#sw-fg1-msg').style.background = rgba(T.blue, 0.9);
    q('#sw-fg1-obs').style.background = rgba(T.amber, 0.92);

    q('#sw-fg2-bf').style.background = rgba(T.crimson, 0.92);
    q('#sw-fg2-bp').style.background = rgba(T.teal, 0.92);
    q('#sw-fg2-gap').style.background = rgba(T.amber, 0.45);

    q('#sw-fg3-bp').style.background = rgba(T.amber, 0.95);
    q('#sw-fg3-ex').style.borderColor = rgba(T.blue, 0.95);
    q('#sw-fg3-err').style.background = rgba(T.crimson, 0.85);
    q('#sw-fg3-frust').style.background = rgba(T.crimson, 0.95);
  }

  function redrawAll(): void {
    syncSwatches();
    drawTree();
    drawComplexity();
    drawLoopy();
  }

  redrawAll();
  startLoopPulse();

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
    stopS1Anim();
    stopLoopPulse();
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    offMathHl();
    offTheme();
    offResize();
  };
}
