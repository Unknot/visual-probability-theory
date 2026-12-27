import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath, renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'collider-signal': {
    label: 'Shared Collider Signal',
    tip: 'Both independent parents drive $Z$ with strength $a$; larger $a$ pins $X + Y$ tightly inside any slice, amplifying the induced negative trade-off.',
    color: 'amber',
  },
  'noise-damp': {
    label: 'Collider Noise Variance',
    tip: 'Independent noise $\\varepsilon_Z$ blurs the gate $Z = aX + aY + \\varepsilon_Z$, softening the trade-off between parents so $\\rho(X, Y \\mid Z)$ pulls back toward zero.',
    color: 'purple',
  },
  'coll-rho': {
    label: 'Induced Collider Correlation',
    tip: 'Conditioning on a common effect forces independent parents to explain each other away, turning zero marginal correlation into a negative slope inside the slice.',
    color: 'crimson',
  },
  'do-intervention': {
    label: 'Interventional Distribution',
    tip: 'Unlike passively observing $X = x$, the operator $\\mathrm{do}(X = x)$ snips every incoming arrow into $X$ to isolate purely forward causal effects on $Y$.',
    color: 'teal',
  },
  'confounder-weight': {
    label: 'Marginal Confounder Weight',
    tip: 'Each stratum is weighted by the population share $\\mathbb{P}(Z = z)$, not the treated share $\\mathbb{P}(Z = z \\mid X = x)$, keeping confounding severed.',
    color: 'amber',
  },
  'ate-causal': {
    label: 'Average Causal Effect',
    tip: 'Compares mean outcomes when every unit is intervened to $X = 1$ versus $X = 0$, defining the true causal target $\\tau = 0.50$.',
    color: 'blue',
  },
  'rct-diff': {
    label: 'Observed Group Difference',
    tip: 'Under a fair coin flip, incoming arrows into $X$ are severed, so this plain difference of means recovers the true causal effect without hidden bias.',
    color: 'teal',
  },
};

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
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

function drawArrowSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rStart: number,
  rEnd: number,
  color: string,
  width: number,
  dash: number[] = [],
  headSize = 9,
): { sx: number; sy: number; ex: number; ey: number; ux: number; uy: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const sx = x1 + ux * rStart;
  const sy = y1 + uy * rStart;
  const ex = x2 - ux * rEnd;
  const ey = y2 - uy * rEnd;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - ux * headSize + uy * (headSize * 0.46), ey - uy * headSize - ux * (headSize * 0.46));
  ctx.lineTo(ex - ux * headSize - uy * (headSize * 0.46), ey - uy * headSize + ux * (headSize * 0.46));
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  return { sx, sy, ex, ey, ux, uy };
}

function drawScissorsMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, -7);
  ctx.lineTo(7, 7);
  ctx.moveTo(-7, 7);
  ctx.lineTo(7, -7);
  ctx.stroke();
  ctx.restore();
}

function sampleCorr(xs: number[], ys: number[]): { r: number; slope: number; intercept: number } {
  const n = xs.length;
  if (n < 3) return { r: 0, slope: 0, intercept: 0 };
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const r = sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  return { r, slope, intercept };
}

/** Solve A x = b via Gaussian elimination with partial pivoting (tiny dense systems). */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = Math.abs(M[col][col]) < 1e-12 ? 1e-12 : M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row) => row[n]);
}

/** Analytical population OLS coefficient of X in regressing Y on [X, ...controls]. */
function analyticalOlsBeta(
  cov: number[][],
  yIdx: number,
  xIdx: number,
  ctrlIndices: number[],
): number {
  const cols = [xIdx, ...ctrlIndices];
  const k = cols.length;
  const Sxx: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => cov[cols[i]][cols[j]] + (i === j ? 1e-12 : 0)),
  );
  const Sxy = cols.map((c) => cov[c][yIdx]);
  return solveLinear(Sxx, Sxy)[0];
}

/** Compute exact population covariance matrix of a linear-Gaussian DAG given topological order. */
function dagCovariance(
  n: number,
  edges: Array<{ from: number; to: number; w: number }>,
  noiseSd: number[],
): number[][] {
  // Compute structural matrix B so V = B V + eps => V = (I - B)^{-1} eps
  // Using iterative propagation in topological order: each node is expressed as linear combo of noises.
  const indeg = new Array(n).fill(0);
  const adj: Array<Array<{ to: number; w: number }>> = Array.from({ length: n }, () => []);
  for (const e of edges) {
    adj[e.from].push({ to: e.to, w: e.w });
    indeg[e.to]++;
  }
  const q: number[] = [];
  for (let i = 0; i < n; i++) if (indeg[i] === 0) q.push(i);
  const order: number[] = [];
  while (q.length > 0) {
    const u = q.shift()!;
    order.push(u);
    for (const e of adj[u]) {
      indeg[e.to]--;
      if (indeg[e.to] === 0) q.push(e.to);
    }
  }
  const L: number[][] = Array.from({ length: n }, (_, i) => {
    const row = new Array(n).fill(0);
    row[i] = noiseSd[i];
    return row;
  });
  for (const u of order) {
    for (const e of adj[u]) {
      for (let k = 0; k < n; k++) L[e.to][k] += e.w * L[u][k];
    }
  }
  const cov: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += L[i][k] * L[j][k];
      cov[i][j] = s;
    }
  }
  return cov;
}

function olsWithSe(y: number[], Xcols: number[][]): { beta: number; se: number } {
  const n = y.length;
  const p = Xcols.length + 1; // intercept + X + controls
  const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty: number[] = new Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [1, ...Xcols.map((c) => c[i])];
    for (let a = 0; a < p; a++) {
      Xty[a] += row[a] * y[i];
      for (let b = 0; b < p; b++) XtX[a][b] += row[a] * row[b];
    }
  }
  for (let a = 0; a < p; a++) XtX[a][a] += 1e-10;
  const betaVec = solveLinear(XtX, Xty);

  let rss = 0;
  for (let i = 0; i < n; i++) {
    let pred = betaVec[0];
    for (let c = 0; c < Xcols.length; c++) pred += betaVec[c + 1] * Xcols[c][i];
    rss += (y[i] - pred) ** 2;
  }
  const sigma2 = rss / Math.max(1, n - p);
  const e1 = new Array(p).fill(0);
  e1[1] = 1;
  const invCol1 = solveLinear(XtX, e1);
  const se = Math.sqrt(Math.max(1e-12, sigma2 * invCol1[1]));
  return { beta: betaVec[1], se };
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'dag-q1':
    'Conditioning on a collider ($X \\to Z \\leftarrow Y$) opens the previously blocked path through $Z$. Once you filter to $Z \\approx 1$, knowing $X$ is low forces $Y$ to be high to reach the sum — creating strong negative correlation ($r \\approx -0.812$ in the Code Twin) from two independent parents.',
  'dag-q2':
    'In the M-bias graph, $C$ is a collider along $X \\leftarrow U_1 \\to C \\leftarrow U_2 \\to Y$. With $\\mathbf{S} = \\emptyset$ that backdoor path is already blocked at $C$, so naive regression recovers $\\tau = 0.60$. Conditioning on $C$ opens the path and injects severe downward bias.',
  'dag-q3':
    'Increasing $n$ only tightens sampling precision ($\\mathrm{SE} \\propto 1/\\sqrt{n}$). Because the arrow $U \\to X$ stays intact in observational data, adjusting for $Z$ alone leaves the backdoor $X \\leftarrow U \\to Y$ wide open, yielding a razor-sharp interval centered on the wrong value.',
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — 3-Node Triad Traffic-Valve Simulator
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-dag-triad');
  const s1TriadBtns = qa<HTMLButtonElement>('.dag1-triad');
  const btnS1Cond = q<HTMLButtonElement>('#btn-dag1-cond');
  const slS1Z0 = q<HTMLInputElement>('#sl-dag1-z0');
  const slS1A = q<HTMLInputElement>('#sl-dag1-a');
  const valS1Z0 = q<HTMLElement>('#val-dag1-z0');
  const valS1A = q<HTMLElement>('#val-dag1-a');
  const s1Readout = q<HTMLElement>('#dag1-readout');
  const s1Eq = q<HTMLElement>('#dag1-eq');

  type TriadKind = 'fork' | 'chain' | 'collider';
  const s1State = {
    triad: 'fork' as TriadKind,
    condOnZ: false,
    z0: 1.0,
    a: 0.8,
  };
  let s1NodeZ = { x: 0, y: 0, r: 28 };
  let s1Phase = 0;
  let s1CacheKey = '';
  let s1Cached: { xs: number[]; ys: number[]; zs: number[]; statsAll: { r: number; slope: number; intercept: number } } | null = null;
  s1Canvas.style.cursor = 'pointer';

  // Pre-generate deterministic standard normals once so sliders smoothly morph the same dots
  const S1_N = 450;
  const s1Rng = createSeededRng(202601);
  const s1E1 = Array.from({ length: S1_N }, () => standardNormalSample(s1Rng));
  const s1E2 = Array.from({ length: S1_N }, () => standardNormalSample(s1Rng));
  const s1E3 = Array.from({ length: S1_N }, () => standardNormalSample(s1Rng));

  function s1Sample() {
    const key = `${s1State.triad}:${s1State.a.toFixed(3)}`;
    if (s1Cached && s1CacheKey === key) return s1Cached;
    const a = s1State.a;
    const xs = new Array<number>(S1_N);
    const ys = new Array<number>(S1_N);
    const zs = new Array<number>(S1_N);
    const epsSd = Math.sqrt(Math.max(0.08, 1 - a * a * 0.92));

    for (let i = 0; i < S1_N; i++) {
      if (s1State.triad === 'fork') {
        const z = s1E1[i];
        zs[i] = z;
        xs[i] = a * z + epsSd * s1E2[i];
        ys[i] = a * z + epsSd * s1E3[i];
      } else if (s1State.triad === 'chain') {
        const x = s1E1[i];
        const z = a * x + epsSd * s1E2[i];
        const y = a * z + epsSd * s1E3[i];
        xs[i] = x;
        zs[i] = z;
        ys[i] = y;
      } else {
        const x = s1E1[i];
        const y = s1E2[i];
        xs[i] = x;
        ys[i] = y;
        zs[i] = a * x + a * y + 0.35 * s1E3[i];
      }
    }
    s1CacheKey = key;
    s1Cached = { xs, ys, zs, statsAll: sampleCorr(xs, ys) };
    return s1Cached;
  }

  function s1ValveOpen(): boolean {
    return s1State.triad === 'collider' ? s1State.condOnZ : !s1State.condOnZ;
  }

  function drawTriad(updateDom = true) {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 590 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 32;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 242 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Traffic-valve triad DAG
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    const titleMap: Record<TriadKind, string> = {
      fork: 'Fork: Common Cause (click Z to toggle)',
      chain: 'Chain: Mediator (click Z to toggle)',
      collider: 'Collider: Common Effect (click Z to toggle)',
    };
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titleMap[s1State.triad], lBox.x, lBox.y - 10);

    const gCx = lBox.x + lBox.w / 2;
    const gCy = lBox.y + lBox.h * 0.54;
    const nodeR = Math.min(28, Math.max(23, lBox.w * 0.088));
    const dx = Math.min(lBox.w * 0.34, 118);
    const dy = s1State.triad === 'fork' ? -58 : s1State.triad === 'collider' ? 58 : -16;

    const nodeX = { x: gCx - dx, y: gCy + (s1State.triad === 'chain' ? 20 : s1State.triad === 'fork' ? 42 : -40), r: nodeR };
    const nodeY = { x: gCx + dx, y: nodeX.y, r: nodeR };
    const nodeZ = { x: gCx, y: gCy + dy, r: nodeR };
    s1NodeZ = nodeZ;

    const isOpen = s1ValveOpen();
    const flowCol: RGB = isOpen
      ? (s1State.triad === 'collider' ? T.crimson : T.teal)
      : T.subtle;

    // Edges per triad
    const edgeDefs: Array<{ a: typeof nodeX; b: typeof nodeX }> =
      s1State.triad === 'fork'
        ? [
            { a: nodeZ, b: nodeX },
            { a: nodeZ, b: nodeY },
          ]
        : s1State.triad === 'chain'
          ? [
              { a: nodeX, b: nodeZ },
              { a: nodeZ, b: nodeY },
            ]
          : [
              { a: nodeX, b: nodeZ },
              { a: nodeY, b: nodeZ },
            ];

    // If collider is opened by conditioning on Z, draw the glowing phantom arc X <-> Y
    const s1Hl = activeHl === 'collider-signal' || activeHl === 'noise-damp' || activeHl === 'coll-rho' ? activeHl : null;
    if (s1State.triad === 'collider' && s1State.condOnZ) {
      ctx.save();
      if (s1Hl === 'coll-rho') {
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(nodeX.x, nodeX.y - nodeR - 4);
        ctx.quadraticCurveTo(gCx, nodeX.y - 68, nodeY.x, nodeY.y - nodeR - 4);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, s1Hl === 'coll-rho' ? 1 : 0.85);
      ctx.lineWidth = s1Hl === 'coll-rho' ? 3.8 : 2.6;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -s1Phase * 28;
      ctx.beginPath();
      ctx.moveTo(nodeX.x, nodeX.y - nodeR - 4);
      ctx.quadraticCurveTo(gCx, nodeX.y - 68, nodeY.x, nodeY.y - nodeR - 4);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(T.crimson, 0.96);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPURIOUS PATH OPENED!', gCx, nodeX.y - 43);
      ctx.restore();
    }

    // Highlight coupling edges for collider-signal
    if (s1Hl === 'collider-signal') {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      for (const { a, b } of edgeDefs) {
        const dxE = b.x - a.x;
        const dyE = b.y - a.y;
        const lenE = Math.hypot(dxE, dyE) || 1;
        const uxE = dxE / lenE;
        const uyE = dyE / lenE;
        ctx.beginPath();
        ctx.moveTo(a.x + uxE * (a.r + 3), a.y + uyE * (a.r + 3));
        ctx.lineTo(b.x - uxE * (b.r + 5), b.y - uyE * (b.r + 5));
        ctx.stroke();
      }
      ctx.restore();
    }

    const segs = edgeDefs.map(({ a, b }) =>
      drawArrowSegment(
        ctx,
        a.x,
        a.y,
        b.x,
        b.y,
        a.r + 3,
        b.r + 5,
        s1Hl === 'collider-signal'
          ? rgba(T.amber, 0.98)
          : rgba(flowCol, isOpen ? 0.92 : 0.48),
        s1Hl === 'collider-signal' ? 3.8 : isOpen ? 2.9 : 2.0,
        isOpen || s1Hl === 'collider-signal' ? [] : [5, 5],
      ),
    );
    if (s1Hl === 'collider-signal') {
      for (const seg of segs) {
        const mx = (seg.sx + seg.ex) * 0.5;
        const my = (seg.sy + seg.ey) * 0.5;
        const lbl = `a=${s1State.a.toFixed(2)}`;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = rgba(T.bg, 0.94);
        ctx.fillRect(mx - tw / 2, my - 8, tw, 15);
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.textAlign = 'center';
        ctx.fillText(lbl, mx, my + 3);
      }
    }

    // Animated flow particles
    const PCOUNT = 4;
    for (let ei = 0; ei < segs.length; ei++) {
      const seg = segs[ei];
      for (let p = 0; p < PCOUNT; p++) {
        const rawT = (s1Phase * 0.48 + p / PCOUNT + ei * 0.13) % 1;
        const t = ((rawT % 1) + 1) % 1;
        if (!isOpen && s1State.triad !== 'collider') {
          // Blocked at Z: fork emits near Z and bounces, chain stops before Z
          const clampedT = s1State.triad === 'chain' && ei === 0 ? Math.min(t, 0.78) : s1State.triad === 'fork' ? 0.15 + 0.1 * Math.sin(s1Phase * 3 + p) : 0.85;
          if (s1State.triad === 'chain' && ei === 1) continue;
          const px = seg.sx + (seg.ex - seg.sx) * clampedT;
          const py = seg.sy + (seg.ey - seg.sy) * clampedT;
          ctx.fillStyle = rgba(T.subtle, 0.5);
          ctx.beginPath();
          ctx.arc(px, py, 3.0, 0, Math.PI * 2);
          ctx.fill();
        } else if (!isOpen && s1State.triad === 'collider') {
          // Particles arrive at Z from both parents and halt cleanly at the closed valve
          const clampedT = t * 0.84;
          const px = seg.sx + (seg.ex - seg.sx) * clampedT;
          const py = seg.sy + (seg.ey - seg.sy) * clampedT;
          ctx.fillStyle = rgba(T.amber, 0.72);
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Active open traffic flow!
          const px = seg.sx + (seg.ex - seg.sx) * t;
          const py = seg.sy + (seg.ey - seg.sy) * t;
          ctx.fillStyle = rgba(flowCol, 0.96);
          ctx.beginPath();
          ctx.arc(px, py, 4.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = rgba(T.bg, 0.9);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // Draw nodes X, Y, Z
    const drawTriadNode = (nd: typeof nodeX, label: string, sub: string, col: RGB, conditioned = false) => {
      if (conditioned) {
        ctx.save();
        ctx.fillStyle = rgba(T.bg, 0.92);
        ctx.strokeStyle = rgba(s1State.triad === 'collider' ? T.crimson : T.blue, 0.95);
        ctx.lineWidth = 2.6;
        ctx.fillRect(nd.x - nd.r - 6, nd.y - nd.r - 6, (nd.r + 6) * 2, (nd.r + 6) * 2);
        ctx.strokeRect(nd.x - nd.r - 6, nd.y - nd.r - 6, (nd.r + 6) * 2, (nd.r + 6) * 2);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2);
      ctx.fillStyle = conditioned ? rgba(col, 0.24) : rgba(T.card, 0.98);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.96);
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = rgba(T.fg, 0.98);
      ctx.font = '700 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, nd.x, nd.y + 2);
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillText(sub, nd.x, nd.y + 15);
    };

    drawTriadNode(nodeX, 'X', 'cause', T.blue);
    drawTriadNode(nodeY, 'Y', 'effect', T.blue);
    const zSub = s1State.condOnZ ? 'sliced' : s1State.triad === 'fork' ? 'confounder' : s1State.triad === 'chain' ? 'mediator' : 'collider';
    if (s1Hl === 'noise-damp') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(nodeZ.x, nodeZ.y, nodeZ.r + 12, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.purple, 0.14);
      ctx.fill();
      ctx.strokeStyle = rgba(T.purple, 0.92);
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.textAlign = 'center';
      ctx.fillText('±ε_Z', nodeZ.x, nodeZ.y + nodeZ.r + 24);
      ctx.restore();
    } else if (s1Hl === 'coll-rho' && s1State.triad === 'collider' && !s1State.condOnZ) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(nodeZ.x, nodeZ.y, nodeZ.r + 9, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(T.crimson, 0.9);
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.restore();
    } else if (s1Hl === 'collider-signal') {
      ctx.save();
      ctx.beginPath();
      ctx.arc(nodeZ.x, nodeZ.y, nodeZ.r + 9, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(T.amber, 0.72);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
    drawTriadNode(
      nodeZ,
      'Z',
      zSub,
      s1Hl === 'noise-damp'
        ? T.purple
        : s1Hl === 'collider-signal'
          ? T.amber
          : isOpen && s1State.triad === 'collider'
            ? T.crimson
            : s1State.condOnZ
              ? T.blue
              : T.amber,
      s1State.condOnZ,
    );

    // Valve badge
    const valveTxt =
      s1State.triad === 'collider'
        ? (s1State.condOnZ ? 'VALVE BLASTED OPEN (collider bias!)' : 'VALVE SHUT (blocked at Z)')
        : (s1State.condOnZ ? 'VALVE SHUT (conditioned on Z)' : 'VALVE OPEN (flow passes via Z)');
    drawTextPill(
      ctx,
      [{ text: valveTxt, color: rgba(isOpen ? (s1State.triad === 'collider' ? T.crimson : T.teal) : T.muted, 1) }],
      lBox.x + 10,
      lBox.y + 10,
      rgba(T.bg, 0.9),
    );

    // Bottom hint inside left panel
    ctx.fillStyle = rgba(T.subtle, 0.95);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      s1State.condOnZ ? 'Click [Z] to release conditioning' : 'Click Z to condition / slice',
      gCx,
      lBox.y + lBox.h - 12,
    );

    // Right panel: Scatter cloud X vs Y
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s1State.condOnZ ? `Scatter Slice |Z - (${s1State.z0.toFixed(1)})| < 0.30` : 'Unconditional Scatter Cloud (X vs. Y)',
      rBox.x,
      rBox.y - 10,
    );

    const data = s1Sample();
    const span = 2.9;
    const pl = rBox.x + 30;
    const pr = rBox.x + rBox.w - 14;
    const pt = rBox.y + 18;
    const pb = rBox.y + rBox.h - 26;
    const toPX = (vx: number) => pl + ((vx + span) / (2 * span)) * (pr - pl);
    const toPY = (vy: number) => pb - ((vy + span) / (2 * span)) * (pb - pt);

    // Axes
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pl, toPY(0));
    ctx.lineTo(pr, toPY(0));
    ctx.moveTo(toPX(0), pt);
    ctx.lineTo(toPX(0), pb);
    ctx.stroke();

    const halfBand = 0.3;
    const selX: number[] = [];
    const selY: number[] = [];
    ctx.save();
    ctx.beginPath();
    ctx.rect(pl, pt, pr - pl, pb - pt);
    ctx.clip();

    // Draw background dots
    for (let i = 0; i < S1_N; i++) {
      const inSlice = Math.abs(data.zs[i] - s1State.z0) < halfBand;
      if (s1State.condOnZ && inSlice) {
        selX.push(data.xs[i]);
        selY.push(data.ys[i]);
        continue;
      }
      const px = toPX(data.xs[i]);
      const py = toPY(data.ys[i]);
      const zNorm = clamp((data.zs[i] + 2) / 4, 0, 1);
      const col = zNorm > 0.5 ? T.amber : T.blue;
      ctx.fillStyle = rgba(col, s1State.condOnZ ? (s1Hl === 'coll-rho' ? 0.08 : 0.14) : 0.55);
      ctx.beginPath();
      ctx.arc(px, py, s1State.condOnZ ? 2.5 : 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlight conditioned slice dots
    if (s1State.condOnZ) {
      const sliceCol = s1State.triad === 'collider' ? T.crimson : T.teal;
      for (let i = 0; i < selX.length; i++) {
        if (s1Hl === 'coll-rho') {
          ctx.fillStyle = rgba(T.crimson, 0.25);
          ctx.beginPath();
          ctx.arc(toPX(selX[i]), toPY(selY[i]), 7.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(sliceCol, 0.92);
        ctx.beginPath();
        ctx.arc(toPX(selX[i]), toPY(selY[i]), s1Hl === 'coll-rho' ? 4.4 : 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(T.bg, 0.85);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Regression line
    const statsAll = data.statsAll;
    const statsSel = s1State.condOnZ ? sampleCorr(selX, selY) : statsAll;
    const lineCol = s1State.condOnZ
      ? (s1State.triad === 'collider' ? T.crimson : T.teal)
      : (s1State.triad === 'collider' ? T.subtle : T.amber);

    // Purple residual-spread band for noise-damp spotlight
    if (s1Hl === 'noise-damp') {
      const rx = s1State.condOnZ ? selX : data.xs;
      const ry = s1State.condOnZ ? selY : data.ys;
      let sse = 0;
      for (let i = 0; i < rx.length; i++) {
        const res = ry[i] - (statsSel.intercept + statsSel.slope * rx[i]);
        sse += res * res;
      }
      const resSd = rx.length > 2 ? Math.sqrt(sse / (rx.length - 2)) : 0.45;
      ctx.save();
      ctx.fillStyle = rgba(T.purple, 0.16);
      ctx.beginPath();
      ctx.moveTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span + resSd));
      ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span + resSd));
      ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span - resSd));
      ctx.lineTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span - resSd));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(T.purple, 0.86);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span + resSd));
      ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span + resSd));
      ctx.moveTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span - resSd));
      ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span - resSd));
      ctx.stroke();
      ctx.restore();
    }

    if (s1Hl === 'coll-rho') {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 9.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span));
      ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span));
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(s1Hl === 'coll-rho' ? T.crimson : lineCol, 0.96);
    ctx.lineWidth = s1Hl === 'coll-rho' ? 3.6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(toPX(-span), toPY(statsSel.intercept + statsSel.slope * -span));
    ctx.lineTo(toPX(span), toPY(statsSel.intercept + statsSel.slope * span));
    ctx.stroke();

    ctx.restore();

    // Axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const v of [-2, 0, 2]) ctx.fillText(`${v}`, toPX(v), pb + 16);
    ctx.textAlign = 'right';
    for (const v of [-2, 0, 2]) ctx.fillText(`${v}`, pl - 6, toPY(v) + 4);

    // Pill showing r(X,Y) vs r(X,Y | Z)
    drawTextPill(
      ctx,
      [
        { text: `Uncond r = ${statsAll.r >= 0 ? '+' : ''}${statsAll.r.toFixed(2)}`, color: rgba(T.muted, 1) },
        ...(s1State.condOnZ
          ? [{ text: `Slice r = ${statsSel.r >= 0 ? '+' : ''}${statsSel.r.toFixed(2)} (n=${selX.length})`, color: rgba(lineCol, 1) }]
          : []),
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
    );

    if (!updateDom) return;
    valS1Z0.textContent = `z₀ = ${s1State.z0.toFixed(2)}`;
    valS1A.textContent = s1State.a.toFixed(2);
    const theoCond = s1State.triad === 'collider'
      ? -(s1State.a * s1State.a) / (s1State.a * s1State.a + 0.35 * 0.35)
      : 0;
    s1Readout.textContent =
      `${s1State.triad.toUpperCase()} · Z ${s1State.condOnZ ? `conditioned (z₀=${s1State.z0.toFixed(1)}, n=${selX.length})` : 'unobserved'} · ` +
      `r(all)=${statsAll.r >= 0 ? '+' : ''}${statsAll.r.toFixed(3)}` +
      (s1State.condOnZ ? ` · r(slice)=${statsSel.r >= 0 ? '+' : ''}${statsSel.r.toFixed(3)} · theory=${theoCond.toFixed(3)}` : '');

    s1Eq.innerHTML = renderInlineMath(
      s1State.triad === 'collider'
        ? (s1State.condOnZ
            ? `X \\not\\perp\\!\\!\\!\\perp Y \\mid Z \\quad \\text{(collider opened!)}:\\; \\hl{coll-rho}{crimson}{\\rho(X,Y\\mid Z)} = -\\frac{\\hl{collider-signal}{amber}{a^2}}{a^2 + \\hl{noise-damp}{purple}{\\sigma_{\\varepsilon}^2}} = ${theoCond.toFixed(2)}`
            : `X \\perp\\!\\!\\!\\perp Y \\quad \\text{(collider shut)}:\\; \\rho(X,Y) = 0.00`)
        : (s1State.condOnZ
            ? `X \\perp\\!\\!\\!\\perp Y \\mid Z \\quad \\text{(valve closed)}:\\; \\rho(X,Y\\mid Z) = 0.00`
            : `X \\not\\perp\\!\\!\\!\\perp Y \\quad \\text{(${s1State.triad} open)}:\\; r(X,Y) = ${statsAll.r >= 0 ? '+' : ''}${statsAll.r.toFixed(2)}`),
    );
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (Math.hypot(px - s1NodeZ.x, py - s1NodeZ.y) <= s1NodeZ.r + 12) {
      s1State.condOnZ = !s1State.condOnZ;
      btnS1Cond.setAttribute('aria-pressed', s1State.condOnZ ? 'true' : 'false');
      btnS1Cond.textContent = `Condition on Z: ${s1State.condOnZ ? 'ON' : 'OFF'}`;
      drawTriad();
    }
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);

  s1TriadBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1TriadBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.triad = (btn.dataset.triad as TriadKind) ?? 'fork';
      drawTriad();
    });
  });
  btnS1Cond.addEventListener('click', () => {
    s1State.condOnZ = !s1State.condOnZ;
    btnS1Cond.setAttribute('aria-pressed', s1State.condOnZ ? 'true' : 'false');
    btnS1Cond.textContent = `Condition on Z: ${s1State.condOnZ ? 'ON' : 'OFF'}`;
    drawTriad();
  });
  slS1Z0.addEventListener('input', () => {
    s1State.z0 = Number(slS1Z0.value);
    if (!s1State.condOnZ) {
      s1State.condOnZ = true;
      btnS1Cond.setAttribute('aria-pressed', 'true');
      btnS1Cond.textContent = 'Condition on Z: ON';
    }
    drawTriad();
  });
  slS1A.addEventListener('input', () => {
    s1State.a = Number(slS1A.value);
    drawTriad();
  });

  // =========================================================================
  // Stage 02 — Backdoor Paths & Graph Surgery do(X)
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-dag-surgery');
  const s2PresetBtns = qa<HTMLButtonElement>('.dag2-preset');
  const btnS2Do = q<HTMLButtonElement>('#btn-dag2-do');
  const btnS2Reset = q<HTMLButtonElement>('#btn-dag2-reset');
  const s2NodePills = q<HTMLElement>('#dag2-node-pills');
  const s2Readout = q<HTMLElement>('#dag2-readout');
  const s2Eq = q<HTMLElement>('#dag2-eq');

  interface DagNode {
    id: string;
    label: string;
    sub: string;
    fx: number; // normalized [0..1] in left panel
    fy: number;
    observed: boolean;
    role: 'x' | 'y' | 'cand';
    noiseSd: number;
  }
  interface DagEdge {
    from: number;
    to: number;
    w: number;
    kind: 'causal' | 'backdoor' | 'collider';
  }
  interface DagPreset {
    title: string;
    nodes: DagNode[];
    edges: DagEdge[];
    trueTau: number;
    defaultDo: boolean;
    defaultAdj: string[];
    isFrontDoor?: boolean;
    statusFn: (adj: Set<string>, doOn: boolean) => { text: string; openBackdoor: boolean; formula: string };
  }

  const DAG_PRESETS: Record<string, DagPreset> = {
    classic: {
      title: 'Classic Confounder & Mediator',
      nodes: [
        { id: 'Z', label: 'Z', sub: 'confounder', fx: 0.5, fy: 0.22, observed: true, role: 'cand', noiseSd: 1.0 },
        { id: 'X', label: 'X', sub: 'treatment', fx: 0.18, fy: 0.68, observed: true, role: 'x', noiseSd: 0.6 },
        { id: 'M', label: 'M', sub: 'mediator', fx: 0.5, fy: 0.58, observed: true, role: 'cand', noiseSd: 0.5 },
        { id: 'Y', label: 'Y', sub: 'outcome', fx: 0.82, fy: 0.68, observed: true, role: 'y', noiseSd: 0.5 },
      ],
      edges: [
        { from: 0, to: 1, w: 0.8, kind: 'backdoor' },
        { from: 0, to: 3, w: 0.9, kind: 'backdoor' },
        { from: 1, to: 2, w: 0.7, kind: 'causal' },
        { from: 2, to: 3, w: 0.5, kind: 'causal' },
        { from: 1, to: 3, w: 0.25, kind: 'causal' },
      ],
      trueTau: 0.6,
      defaultDo: false,
      defaultAdj: [],
      statusFn: (adj, doOn) => {
        if (doOn) {
          if (adj.has('M')) return { text: 'do(X) severed Z→X, but adjusting M blocks X→M→Y!', openBackdoor: false, formula: '\\hl{do-intervention}{teal}{\\mathrm{do}(X)} \\text{ applied; drop } M \\text{ to keep total effect } 0.60' };
          return { text: 'Graph surgery do(X) snipped Z→X: zero backdoors remain!', openBackdoor: false, formula: '\\hl{do-intervention}{teal}{\\mathbb{P}(Y\\mid \\mathrm{do}(X))} = 0.25 + 0.70(0.50) = 0.60' };
        }
        if (adj.has('Z') && adj.has('M')) return { text: 'Z blocks backdoor, but M blocks mediator X→M→Y (overcontrol = 0.25)!', openBackdoor: false, formula: '\\mathbf{S}=\\{Z,M\\}:\\; \\text{direct effect only } = 0.25 \\neq 0.60' };
        if (adj.has('Z')) return { text: 'Valid backdoor set S={Z}: backdoor blocked, full effect 0.60 recovered!', openBackdoor: false, formula: '\\mathbf{S}=\\{Z\\}:\\; \\sum_z \\mathbb{P}(Y\\mid X,Z=z)\\,\\hl{confounder-weight}{amber}{\\mathbb{P}(Z=z)} = 0.60' };
        if (adj.has('M')) return { text: 'Double trap! Backdoor X←Z→Y is OPEN AND M blocks mediator X→M→Y!', openBackdoor: true, formula: '\\mathbf{S}=\\{M\\}:\\; \\text{open backdoor } Z + \\text{overcontrol } M' };
        return { text: 'Backdoor X←Z→Y is OPEN! Adjust for Z or Apply do(X).', openBackdoor: true, formula: '\\text{Open backdoor } X \\leftarrow Z \\rightarrow Y \\;\\text{(naive bias!)}' };
      },
    },
    mbias: {
      title: 'M-Bias Collider Trap',
      nodes: [
        { id: 'U1', label: 'U₁', sub: 'unobserved', fx: 0.22, fy: 0.24, observed: false, role: 'cand', noiseSd: 1.0 },
        { id: 'U2', label: 'U₂', sub: 'unobserved', fx: 0.78, fy: 0.24, observed: false, role: 'cand', noiseSd: 1.0 },
        { id: 'C', label: 'C', sub: 'collider', fx: 0.5, fy: 0.44, observed: true, role: 'cand', noiseSd: 0.35 },
        { id: 'X', label: 'X', sub: 'treatment', fx: 0.22, fy: 0.76, observed: true, role: 'x', noiseSd: 0.6 },
        { id: 'Y', label: 'Y', sub: 'outcome', fx: 0.78, fy: 0.76, observed: true, role: 'y', noiseSd: 0.5 },
      ],
      edges: [
        { from: 0, to: 3, w: 0.8, kind: 'collider' },
        { from: 0, to: 2, w: 0.8, kind: 'collider' },
        { from: 1, to: 2, w: 0.8, kind: 'collider' },
        { from: 1, to: 4, w: 0.8, kind: 'collider' },
        { from: 3, to: 4, w: 0.6, kind: 'causal' },
      ],
      trueTau: 0.6,
      defaultDo: false,
      defaultAdj: [],
      statusFn: (adj, doOn) => {
        if (doOn) return { text: 'do(X) severed U₁→X: M-path stays dead even if you touch C!', openBackdoor: false, formula: '\\hl{do-intervention}{teal}{\\mathrm{do}(X)} \\text{ breaks } U_1 \\to X:\\; \\hat{\\tau} = 0.60' };
        if (adj.has('C')) return { text: 'M-BIAS! Conditioning on C blasted open X←U₁→C←U₂→Y!', openBackdoor: true, formula: '\\mathbf{S}=\\{C\\}:\\; \\text{collider opened! Bias drags } \\hat{\\tau} \\text{ down}' };
        return { text: 'Safe! S=∅ leaves collider C shut, recovering exact 0.60.', openBackdoor: false, formula: '\\mathbf{S}=\\emptyset:\\; C \\text{ blocks the M-path naturally } = 0.60' };
      },
    },
    frontdoor: {
      title: 'Front-Door Mediation (U Hidden)',
      nodes: [
        { id: 'U', label: 'U', sub: 'unobserved', fx: 0.5, fy: 0.22, observed: false, role: 'cand', noiseSd: 1.0 },
        { id: 'X', label: 'X', sub: 'treatment', fx: 0.18, fy: 0.72, observed: true, role: 'x', noiseSd: 0.55 },
        { id: 'M', label: 'M', sub: 'mediator', fx: 0.5, fy: 0.72, observed: true, role: 'cand', noiseSd: 0.5 },
        { id: 'Y', label: 'Y', sub: 'outcome', fx: 0.82, fy: 0.72, observed: true, role: 'y', noiseSd: 0.5 },
      ],
      edges: [
        { from: 0, to: 1, w: 0.85, kind: 'backdoor' },
        { from: 0, to: 3, w: 0.95, kind: 'backdoor' },
        { from: 1, to: 2, w: 0.8, kind: 'causal' },
        { from: 2, to: 3, w: 0.75, kind: 'causal' },
      ],
      trueTau: 0.6,
      defaultDo: false,
      defaultAdj: [],
      isFrontDoor: true,
      statusFn: (adj, doOn) => {
        if (doOn) return { text: 'do(X) severed U→X: full front-door path X→M→Y yields 0.60!', openBackdoor: false, formula: '\\hl{do-intervention}{teal}{\\mathrm{do}(X)} \\implies \\beta_{M\\sim X}\\beta_{Y\\sim M} = 0.80(0.75) = 0.60' };
        if (adj.has('M')) return { text: 'Adjusting M blocks causal pipe X→M→Y while U stays open!', openBackdoor: true, formula: '\\mathbf{S}=\\{M\\}:\\; \\text{pure confounding bias remains!}' };
        return { text: 'Backdoor via hidden U is unblocked, yet Front-Door X→M & M→Y|X recovers 0.60!', openBackdoor: true, formula: '\\text{Front-door: } \\beta_{M\\sim X}\\cdot \\beta_{Y\\sim M\\mid X} = 0.80\\times 0.75 = 0.60' };
      },
    },
    rct: {
      title: 'Randomized Experiment (Coin → X)',
      nodes: [
        { id: 'Z', label: 'Z', sub: 'covariate', fx: 0.5, fy: 0.22, observed: true, role: 'cand', noiseSd: 1.0 },
        { id: 'X', label: 'X', sub: 'coin flip', fx: 0.18, fy: 0.68, observed: true, role: 'x', noiseSd: 0.6 },
        { id: 'M', label: 'M', sub: 'mediator', fx: 0.5, fy: 0.58, observed: true, role: 'cand', noiseSd: 0.5 },
        { id: 'Y', label: 'Y', sub: 'outcome', fx: 0.82, fy: 0.68, observed: true, role: 'y', noiseSd: 0.5 },
      ],
      edges: [
        { from: 0, to: 1, w: 0.8, kind: 'backdoor' },
        { from: 0, to: 3, w: 0.9, kind: 'backdoor' },
        { from: 1, to: 2, w: 0.7, kind: 'causal' },
        { from: 2, to: 3, w: 0.5, kind: 'causal' },
        { from: 1, to: 3, w: 0.25, kind: 'causal' },
      ],
      trueTau: 0.6,
      defaultDo: true,
      defaultAdj: [],
      statusFn: (adj, doOn) => {
        if (!doOn) return { text: 'Randomization turned off — backdoor X←Z→Y re-opens!', openBackdoor: true, formula: '\\text{Surgery off: backdoor } X \\leftarrow Z \\rightarrow Y \\text{ open}' };
        if (adj.has('M')) return { text: 'Even in an RCT, adjusting post-treatment mediator M causes overcontrol bias!', openBackdoor: false, formula: '\\text{Post-treatment } M \\text{ blocks } X \\to M \\to Y \\;(= 0.25)' };
        return { text: adj.has('Z') ? 'RCT + adjust Z: unbiased 0.60 with tighter precision!' : 'RCT cuts Z→X automatically: naive difference = exact 0.60!', openBackdoor: false, formula: '\\mathrm{RCT}:\\; \\mathbb{E}[Y\\mid X] = \\hl{do-intervention}{teal}{\\mathbb{E}[Y\\mid \\mathrm{do}(X)]} = 0.60' };
      },
    },
  };

  let s2PresetKey = 'classic';
  let s2DoOn = false;
  let s2Adj = new Set<string>();
  let s2HitNodes: Array<{ id: string; x: number; y: number; r: number; observed: boolean; role: string }> = [];
  s2Canvas.style.cursor = 'pointer';

  function syncS2NodePills() {
    const preset = DAG_PRESETS[s2PresetKey];
    s2NodePills.innerHTML = '';
    for (const nd of preset.nodes) {
      if (nd.role !== 'cand' || !nd.observed) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill dag2-adj-pill';
      const active = s2Adj.has(nd.id);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.textContent = `Adjust ${nd.label}: ${active ? 'ON' : 'OFF'}`;
      b.addEventListener('click', () => {
        if (s2Adj.has(nd.id)) s2Adj.delete(nd.id);
        else s2Adj.add(nd.id);
        syncS2NodePills();
        drawSurgery();
      });
      s2NodePills.appendChild(b);
    }
    btnS2Do.setAttribute('aria-pressed', s2DoOn ? 'true' : 'false');
    btnS2Do.textContent = s2DoOn ? 'do(X) Applied ✓' : 'Apply do(X)';
  }

  function loadS2Preset(key: string) {
    s2PresetKey = key;
    const p = DAG_PRESETS[key];
    s2DoOn = p.defaultDo;
    s2Adj = new Set(p.defaultAdj);
    syncS2NodePills();
    drawSurgery();
  }

  function drawSurgery(updateDom = true) {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 600 : 365;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const p = DAG_PRESETS[s2PresetKey];
    const xIdx = p.nodes.findIndex((n) => n.role === 'x');
    const yIdx = p.nodes.findIndex((n) => n.role === 'y');

    // Compute exact analytical covariance matrices: observational vs. post-surgery do(X)
    const activeEdges = p.edges.filter((e) => !(s2DoOn && e.to === xIdx));
    const covObs = dagCovariance(p.nodes.length, p.edges, p.nodes.map((n) => n.noiseSd));
    const covCur = dagCovariance(p.nodes.length, activeEdges, p.nodes.map((n) => n.noiseSd));
    const ctrlIdx = p.nodes.map((n, i) => (s2Adj.has(n.id) ? i : -1)).filter((i) => i >= 0);

    const betaNaive = analyticalOlsBeta(covObs, yIdx, xIdx, []);
    const betaCur = analyticalOlsBeta(covCur, yIdx, xIdx, ctrlIdx);
    const betaFrontDoor = p.isFrontDoor
      ? analyticalOlsBeta(covCur, 2, xIdx, []) * analyticalOlsBeta(covCur, yIdx, 2, [xIdx])
      : null;

    const status = p.statusFn(s2Adj, s2DoOn);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 32;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 270 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 232 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Interactive DAG
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${p.title} (click observed nodes)`, lBox.x, lBox.y - 10);

    const nodeR = Math.min(27, Math.max(22, lBox.w * 0.068));
    const coords = p.nodes.map((nd) => ({
      ...nd,
      x: lBox.x + nd.fx * lBox.w,
      y: lBox.y + 18 + nd.fy * (lBox.h - 28),
      r: nodeR,
    }));
    s2HitNodes = coords.map((c) => ({ id: c.id, x: c.x, y: c.y, r: c.r, observed: c.observed, role: c.role }));

    // Draw edges
    const s2Hl = activeHl === 'do-intervention' || activeHl === 'confounder-weight' ? activeHl : null;
    for (const e of p.edges) {
      const a = coords[e.from];
      const b = coords[e.to];
      const isCut = s2DoOn && e.to === xIdx;

      let col = rgba(T.teal, 0.9);
      let width = 2.6;
      let dash: number[] = [];

      if (isCut) {
        col = rgba(T.subtle, 0.38);
        width = 1.9;
        dash = [5, 5];
      } else if (e.kind === 'causal') {
        const blockedByM = s2Adj.has('M') && (a.id === 'M' || b.id === 'M');
        col = blockedByM ? rgba(T.subtle, 0.48) : rgba(T.teal, 0.95);
        width = blockedByM ? 2.0 : 2.9;
        dash = blockedByM ? [4, 4] : [];
        if (s2Hl === 'do-intervention' && !blockedByM) {
          ctx.save();
          ctx.strokeStyle = rgba(T.teal, 0.28);
          ctx.lineWidth = 11;
          ctx.lineCap = 'round';
          const dxE = b.x - a.x;
          const dyE = b.y - a.y;
          const lenE = Math.hypot(dxE, dyE) || 1;
          ctx.beginPath();
          ctx.moveTo(a.x + (dxE / lenE) * (a.r + 3), a.y + (dyE / lenE) * (a.r + 3));
          ctx.lineTo(b.x - (dxE / lenE) * (b.r + 5), b.y - (dyE / lenE) * (b.r + 5));
          ctx.stroke();
          ctx.restore();
          width = 3.8;
        }
      } else if (e.kind === 'backdoor') {
        const blockedByZ = s2Adj.has('Z') && (a.id === 'Z' || b.id === 'Z');
        col = blockedByZ ? rgba(T.subtle, 0.48) : rgba(T.crimson, 0.92);
        width = blockedByZ ? 2.0 : 2.8;
        dash = blockedByZ ? [5, 4] : [];
        if (s2Hl === 'confounder-weight') {
          ctx.save();
          ctx.strokeStyle = rgba(T.amber, 0.22);
          ctx.lineWidth = 9;
          ctx.lineCap = 'round';
          const dxE = b.x - a.x;
          const dyE = b.y - a.y;
          const lenE = Math.hypot(dxE, dyE) || 1;
          ctx.beginPath();
          ctx.moveTo(a.x + (dxE / lenE) * (a.r + 3), a.y + (dyE / lenE) * (a.r + 3));
          ctx.lineTo(b.x - (dxE / lenE) * (b.r + 5), b.y - (dyE / lenE) * (b.r + 5));
          ctx.stroke();
          ctx.restore();
        }
      } else if (e.kind === 'collider') {
        const opened = s2Adj.has('C') && !s2DoOn;
        col = opened ? rgba(T.crimson, 0.95) : rgba(T.subtle, 0.62);
        width = opened ? 3.0 : 1.9;
        dash = opened ? [] : [4, 4];
      }

      const seg = drawArrowSegment(ctx, a.x, a.y, b.x, b.y, a.r + 3, b.r + 5, col, width, dash, 8.5);
      if (isCut) {
        const mx = (seg.sx + seg.ex) * 0.5;
        const my = (seg.sy + seg.ey) * 0.5;
        if (s2Hl === 'do-intervention') {
          ctx.fillStyle = rgba(T.teal, 0.28);
          ctx.beginPath();
          ctx.arc(mx, my, 15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.bg, 0.95);
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.fill();
        drawScissorsMark(ctx, mx, my, rgba(s2Hl === 'do-intervention' ? T.teal : T.crimson, 0.98), 0.9);
      } else if (e.w > 0 && Math.hypot(b.x - a.x, b.y - a.y) > 70) {
        // Show edge coefficient cleanly near midpoint
        const mx = (seg.sx + seg.ex) * 0.5;
        const my = (seg.sy + seg.ey) * 0.5;
        const lbl = e.w.toFixed(2);
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        const tw = ctx.measureText(lbl).width + 6;
        ctx.fillStyle = rgba(T.bg, 0.88);
        ctx.fillRect(mx - tw / 2, my - 6.5, tw, 13);
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.fillText(lbl, mx, my + 3.2);
      }
    }

    // Draw nodes
    for (const nd of coords) {
      const isAdj = s2Adj.has(nd.id);
      const isX = nd.role === 'x';
      const isY = nd.role === 'y';

      if (isAdj) {
        ctx.strokeStyle = rgba(T.blue, 0.98);
        ctx.lineWidth = 2.6;
        ctx.fillStyle = rgba(T.bg, 0.9);
        ctx.fillRect(nd.x - nd.r - 5, nd.y - nd.r - 5, (nd.r + 5) * 2, (nd.r + 5) * 2);
        ctx.strokeRect(nd.x - nd.r - 5, nd.y - nd.r - 5, (nd.r + 5) * 2, (nd.r + 5) * 2);
      }
      const isConfounderNode = nd.id === 'Z' || nd.id === 'U' || nd.id === 'U1' || nd.id === 'U2';
      if (s2Hl === 'confounder-weight' && isConfounderNode) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, nd.r + 11, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.amber, 0.22);
        ctx.fill();
        ctx.strokeStyle = rgba(T.amber, 0.92);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.textAlign = 'center';
        ctx.fillText(`P(${nd.label})`, nd.x, nd.y - nd.r - 14);
        ctx.restore();
      } else if (s2Hl === 'do-intervention' && (isX || isY)) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(nd.x, nd.y, nd.r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(T.teal, 0.55);
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2);
      ctx.fillStyle = isAdj
        ? rgba(T.blue, 0.2)
        : isX && s2DoOn
          ? rgba(T.teal, 0.2)
          : rgba(T.card, nd.observed ? 0.98 : 0.82);
      ctx.fill();
      if (!nd.observed) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = isX && s2DoOn
        ? rgba(T.teal, 0.98)
        : isX || isY
          ? rgba(T.blue, 0.96)
          : !nd.observed
            ? rgba(T.crimson, 0.82)
            : rgba(T.amber, 0.92);
      ctx.lineWidth = isX || isY || isAdj ? 2.5 : 2.0;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 13.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isX && s2DoOn ? 'do(X)' : nd.label, nd.x, nd.y + 1);
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(isAdj ? 'adjusted' : nd.sub, nd.x, nd.y + 13);
    }

    drawTextPill(
      ctx,
      [{ text: status.openBackdoor ? 'PATH WARNING' : 'BACKDOOR SAFE', color: rgba(status.openBackdoor ? T.crimson : T.teal, 1) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
    );

    // Right panel: Effect comparison bars
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Estimated vs. True Causal Effect τ', rBox.x, rBox.y - 10);

    const bars: Array<{ label: string; val: number; col: RGB }> = [
      { label: 'Naive Obs.', val: betaNaive, col: Math.abs(betaNaive - p.trueTau) < 0.02 ? T.teal : T.amber },
      { label: s2DoOn ? 'After do(X)' : (ctrlIdx.length ? `Adj {${[...s2Adj].join(',')}}` : 'Current (S=∅)'), val: betaCur, col: Math.abs(betaCur - p.trueTau) < 0.02 ? T.teal : T.crimson },
      ...(betaFrontDoor !== null ? [{ label: 'Front-Door', val: betaFrontDoor, col: T.purple }] : []),
      { label: 'True do(X)', val: p.trueTau, col: T.blue },
    ];

    const maxScale = Math.max(1.5, ...bars.map((b) => Math.abs(b.val) + 0.15));
    const bl = rBox.x + 86;
    const br = rBox.x + rBox.w - 48;
    const bwMax = Math.max(60, br - bl);
    const toBX = (v: number) => bl + (clamp(v, 0, maxScale) / maxScale) * bwMax;

    // Reference dashed vertical line at true tau = 0.60
    const tx = toBX(p.trueTau);
    ctx.save();
    ctx.strokeStyle = rgba(T.blue, 0.72);
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, rBox.y + 24);
    ctx.lineTo(tx, rBox.y + rBox.h - 28);
    ctx.stroke();
    ctx.restore();

    const rowGap = Math.min(48, (rBox.h - 68) / bars.length);
    bars.forEach((b, idx) => {
      const by = rBox.y + 38 + idx * rowGap;
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(b.label, bl - 10, by + 16);

      ctx.fillStyle = rgba(T.border, 0.4);
      ctx.fillRect(bl, by + 4, bwMax, 18);

      const barW = Math.max(2, (clamp(b.val, 0, maxScale) / maxScale) * bwMax);
      const isDoBar = b.label === 'True do(X)' || b.label === 'After do(X)';
      const isNaiveBar = b.label === 'Naive Obs.';
      const barAlpha =
        s2Hl === 'do-intervention'
          ? (isDoBar ? 1.0 : 0.36)
          : s2Hl === 'confounder-weight'
            ? (isNaiveBar ? 1.0 : 0.42)
            : 0.9;
      if ((s2Hl === 'do-intervention' && isDoBar) || (s2Hl === 'confounder-weight' && isNaiveBar)) {
        ctx.strokeStyle = rgba(s2Hl === 'do-intervention' ? T.teal : T.amber, 0.95);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(bl - 2, by + 1, barW + 4, 24);
      }
      ctx.fillStyle = rgba(b.col, barAlpha);
      ctx.fillRect(bl, by + 4, barW, 18);

      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(b.val.toFixed(2), bl + bwMax + 6, by + 17);
    });

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const v of [0, 0.6, 1.2]) {
      ctx.fillText(v.toFixed(1), toBX(v), rBox.y + rBox.h - 10);
    }

    if (!updateDom) return;
    s2Readout.textContent = `${status.text} · Naive=${betaNaive.toFixed(2)} · Current=${betaCur.toFixed(2)} · True=${p.trueTau.toFixed(2)}`;
    s2Eq.innerHTML = renderInlineMath(status.formula);
  }

  const onS2Down = (ev: PointerEvent) => {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (const nd of s2HitNodes) {
      if (Math.hypot(px - nd.x, py - nd.y) <= nd.r + 8) {
        if (nd.role === 'x') {
          s2DoOn = !s2DoOn;
          syncS2NodePills();
          drawSurgery();
          return;
        }
        if (nd.role === 'cand' && nd.observed) {
          if (s2Adj.has(nd.id)) s2Adj.delete(nd.id);
          else s2Adj.add(nd.id);
          syncS2NodePills();
          drawSurgery();
          return;
        }
      }
    }
  };
  s2Canvas.addEventListener('pointerdown', onS2Down);

  s2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      loadS2Preset(btn.dataset.preset ?? 'classic');
    });
  });
  btnS2Do.addEventListener('click', () => {
    s2DoOn = !s2DoOn;
    syncS2NodePills();
    drawSurgery();
  });
  btnS2Reset.addEventListener('click', () => {
    loadS2Preset(s2PresetKey);
  });

  // =========================================================================
  // Stage 03 — RCT Randomization vs. Observational Adjustment (Zero Lies)
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-dag-rct');
  const s3ModeBtns = qa<HTMLButtonElement>('.dag3-mode');
  const btnS3Reseed = q<HTMLButtonElement>('#btn-dag3-reseed');
  const slS3U = q<HTMLInputElement>('#sl-dag3-u');
  const slS3N = q<HTMLInputElement>('#sl-dag3-n');
  const valS3U = q<HTMLElement>('#val-dag3-u');
  const valS3N = q<HTMLElement>('#val-dag3-n');
  const s3Readout = q<HTMLElement>('#dag3-readout');
  const s3Eq = q<HTMLElement>('#dag3-eq');

  const s3State = {
    mode: 'compare' as 'compare' | 'obs' | 'rct',
    gammaU: 0.75,
    n: 400,
    seed: 9021,
  };

  function runS3Simulation() {
    const { gammaU, n, seed } = s3State;
    const rng = createSeededRng(seed);
    const tau = 0.5;
    const Z: number[] = [];
    const U: number[] = [];
    const Xo: number[] = [];
    const Yo: number[] = [];
    const Xr: number[] = [];
    const Yr: number[] = [];

    for (let i = 0; i < n; i++) {
      const z = standardNormalSample(rng);
      const u = standardNormalSample(rng);
      const eXo = 0.5 * standardNormalSample(rng);
      const eYo = 0.5 * standardNormalSample(rng);
      const eYr = 0.5 * standardNormalSample(rng);
      const xo = 0.6 * z + gammaU * u + eXo;
      const yo = tau * xo + 0.6 * z + 0.85 * u + eYo;
      const xr = rng() < 0.5 ? 1 : 0;
      const yr = tau * xr + 0.6 * z + 0.85 * u + eYr;

      Z.push(z);
      U.push(u);
      Xo.push(xo);
      Yo.push(yo);
      Xr.push(xr);
      Yr.push(yr);
    }

    const obsNaive = olsWithSe(Yo, [Xo]);
    const obsAdj = olsWithSe(Yo, [Xo, Z]);
    const rctEst = olsWithSe(Yr, [Xr]);
    return { tau, obsNaive, obsAdj, rctEst };
  }

  function drawRct(updateDom = true) {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const res = runS3Simulation();
    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 32;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.46), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Dual/Active DAG schematic with unobserved U
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const dagTitle = s3State.mode === 'rct'
      ? 'RCT: Coin Flip Severs Z→X & U→X'
      : s3State.mode === 'obs'
        ? 'Obs.: U→X Stays Open After Adj. Z'
        : 'Obs. vs. RCT: Who Cuts Arrow U→X?';
    ctx.fillText(dagTitle, lBox.x, lBox.y - 10);

    const showRct = s3State.mode === 'rct' || s3State.mode === 'compare';
    const rctCut = s3State.mode === 'rct';
    const r = 24;
    const cx = lBox.x + lBox.w * 0.5;
    const nZ = { x: cx - 54, y: lBox.y + 68 };
    const nU = { x: cx + 54, y: lBox.y + 68 };
    const nX = { x: lBox.x + lBox.w * 0.22, y: lBox.y + lBox.h - 68 };
    const nY = { x: lBox.x + lBox.w * 0.78, y: lBox.y + lBox.h - 68 };

    // Z -> X (blocked in obs adj or cut in RCT)
    const zxSeg = drawArrowSegment(ctx, nZ.x, nZ.y, nX.x, nX.y, r + 3, r + 5, rgba(T.subtle, rctCut ? 0.36 : 0.6), 2.0, [5, 5]);
    if (rctCut) drawScissorsMark(ctx, (zxSeg.sx + zxSeg.ex) / 2, (zxSeg.sy + zxSeg.ey) / 2, rgba(T.teal, 0.98), 0.95);

    // Z -> Y
    drawArrowSegment(ctx, nZ.x, nZ.y, nY.x, nY.y, r + 3, r + 5, rgba(T.blue, 0.55), 1.9, [4, 4]);

    // U -> X (THE KEY ZERO LIES ARROW)
    const uxActive = s3State.gammaU > 0.01;
    const uxSeg = drawArrowSegment(
      ctx,
      nU.x,
      nU.y,
      nX.x,
      nX.y,
      r + 3,
      r + 5,
      rctCut ? rgba(T.subtle, 0.35) : uxActive ? rgba(T.crimson, 0.95) : rgba(T.subtle, 0.4),
      rctCut ? 1.8 : uxActive ? 3.0 : 1.6,
      rctCut ? [5, 5] : [],
    );
    if (rctCut) {
      drawScissorsMark(ctx, (uxSeg.sx + uxSeg.ex) / 2, (uxSeg.sy + uxSeg.ey) / 2, rgba(T.teal, 0.98), 1.0);
    }

    // U -> Y
    drawArrowSegment(ctx, nU.x, nU.y, nY.x, nY.y, r + 3, r + 5, uxActive ? rgba(T.crimson, 0.72) : rgba(T.subtle, 0.45), 2.2, [4, 3]);

    // X -> Y (true causal arrow tau = 0.50)
    const s3Hl = activeHl === 'ate-causal' || activeHl === 'rct-diff' ? activeHl : null;
    if (s3Hl) {
      const hCol = s3Hl === 'ate-causal' ? T.blue : T.teal;
      ctx.save();
      ctx.strokeStyle = rgba(hCol, 0.28);
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nX.x + r + 3, nX.y);
      ctx.lineTo(nY.x - r - 5, nY.y);
      ctx.stroke();
      ctx.restore();
    }
    const xySeg = drawArrowSegment(
      ctx,
      nX.x,
      nX.y,
      nY.x,
      nY.y,
      r + 3,
      r + 5,
      rgba(s3Hl === 'ate-causal' ? T.blue : T.teal, 0.98),
      s3Hl ? 4.0 : 3.1,
    );
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    const tauLbl = 'τ = 0.50';
    const tw = ctx.measureText(tauLbl).width + 8;
    const mx = (xySeg.sx + xySeg.ex) / 2;
    const my = (xySeg.sy + xySeg.ey) / 2 + 16;
    ctx.fillStyle = rgba(T.bg, 0.92);
    ctx.fillRect(mx - tw / 2, my - 8, tw, 15);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.textAlign = 'center';
    ctx.fillText(tauLbl, mx, my + 3);

    // Draw nodes
    const drawN = (pos: { x: number; y: number }, lbl: string, sub: string, col: RGB, dashed = false, boxed = false) => {
      if (boxed) {
        ctx.strokeStyle = rgba(T.blue, 0.92);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(pos.x - r - 5, pos.y - r - 5, (r + 5) * 2, (r + 5) * 2);
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 0.97);
      ctx.fill();
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(col, 0.96);
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = rgba(T.fg, 0.98);
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, pos.x, pos.y + 1);
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(sub, pos.x, pos.y + 13);
    };

    if (s3Hl === 'rct-diff' && rctCut) {
      ctx.save();
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc((zxSeg.sx + zxSeg.ex) / 2, (zxSeg.sy + zxSeg.ey) / 2, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc((uxSeg.sx + uxSeg.ex) / 2, (uxSeg.sy + uxSeg.ey) / 2, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (s3Hl) {
      ctx.save();
      ctx.strokeStyle = rgba(s3Hl === 'ate-causal' ? T.blue : T.teal, 0.55);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(nX.x, nX.y, r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(nY.x, nY.y, r + 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawN(nZ, 'Z', 'observed', T.blue, false, s3State.mode !== 'rct');
    drawN(nU, 'U', 'hidden!', T.crimson, true, false);
    drawN(nX, rctCut ? 'do(X)' : 'X', rctCut ? 'coin flip' : 'treatment', rctCut ? T.teal : T.blue);
    drawN(nY, 'Y', 'outcome', T.blue);

    // Bottom status note inside left panel
    ctx.fillStyle = rgba(rctCut ? T.teal : T.crimson, 0.95);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      rctCut
        ? 'Coin flip severs BOTH Z→X and hidden U→X'
        : showRct
          ? 'Compare: Obs. keeps U→X open; RCT cuts it'
          : 'Hidden backdoor X←U→Y defeats Z adjustment',
      cx,
      lBox.y + lBox.h - 12,
    );

    // Right panel: Forest plot with 95% CIs vs True tau = 0.50
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Estimates & 95% CIs (n = ${s3State.n})`, rBox.x, rBox.y - 10);

    const xMin = -0.1;
    const xMax = 2.0;
    const pl = rBox.x + 88;
    const pr = rBox.x + rBox.w - 16;
    const toFX = (v: number) => pl + ((clamp(v, xMin, xMax) - xMin) / (xMax - xMin)) * (pr - pl);

    // Vertical true tau = 0.50 line
    const tx = toFX(res.tau);
    ctx.save();
    if (s3Hl === 'ate-causal') {
      ctx.fillStyle = rgba(T.blue, 0.16);
      ctx.fillRect(tx - 8, rBox.y + 22, 16, rBox.h - 54);
    }
    ctx.strokeStyle = rgba(T.blue, s3Hl === 'ate-causal' ? 1 : 0.88);
    ctx.lineWidth = s3Hl === 'ate-causal' ? 3.2 : 2.0;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(tx, rBox.y + 22);
    ctx.lineTo(tx, rBox.y + rBox.h - 32);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.blue, 0.96);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('True τ=0.50', tx, rBox.y + 16);

    const rows: Array<{ label: string; beta: number; se: number; col: RGB; visible: boolean }> = [
      { label: 'Obs. Naive', beta: res.obsNaive.beta, se: res.obsNaive.se, col: T.amber, visible: s3State.mode !== 'rct' },
      { label: 'Obs. Adj Z', beta: res.obsAdj.beta, se: res.obsAdj.se, col: T.crimson, visible: s3State.mode !== 'rct' },
      { label: 'RCT Coin', beta: res.rctEst.beta, se: res.rctEst.se, col: T.teal, visible: s3State.mode !== 'obs' },
    ];

    const visRows = rows.filter((row) => row.visible);
    const stepY = Math.min(54, (rBox.h - 68) / Math.max(1, visRows.length));
    visRows.forEach((row, idx) => {
      const ry = rBox.y + 52 + idx * stepY;
      const lo = row.beta - 1.96 * row.se;
      const hi = row.beta + 1.96 * row.se;

      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(row.label, pl - 10, ry + 4);

      // Horizontal baseline guide
      ctx.strokeStyle = rgba(T.border, 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pl, ry);
      ctx.lineTo(pr, ry);
      ctx.stroke();

      // 95% CI whisker
      const isRctRow = row.label === 'RCT Coin';
      const rowAlpha =
        s3Hl === 'rct-diff'
          ? (isRctRow ? 1 : 0.34)
          : s3Hl === 'ate-causal'
            ? 0.48
            : 0.96;
      if (s3Hl === 'rct-diff' && isRctRow) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toFX(lo), ry);
        ctx.lineTo(toFX(hi), ry);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(row.col, rowAlpha);
      ctx.lineWidth = s3Hl === 'rct-diff' && isRctRow ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.moveTo(toFX(lo), ry);
      ctx.lineTo(toFX(hi), ry);
      ctx.stroke();

      // Whisker caps
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(toFX(lo), ry - 6);
      ctx.lineTo(toFX(lo), ry + 6);
      ctx.moveTo(toFX(hi), ry - 6);
      ctx.lineTo(toFX(hi), ry + 6);
      ctx.stroke();

      // Point estimate dot
      if (s3Hl === 'rct-diff' && isRctRow) {
        ctx.fillStyle = rgba(T.teal, 0.28);
        ctx.beginPath();
        ctx.arc(toFX(row.beta), ry, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(row.col, rowAlpha);
      ctx.beginPath();
      ctx.arc(toFX(row.beta), ry, s3Hl === 'rct-diff' && isRctRow ? 6.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Label above point
      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${row.beta.toFixed(2)} ±${(1.96 * row.se).toFixed(2)}`, clamp(toFX(row.beta), pl + 38, pr - 38), ry - 11);
    });

    // Axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const v of [0, 0.5, 1.0, 1.5, 2.0]) ctx.fillText(v.toFixed(1), toFX(v), rBox.y + rBox.h - 10);

    if (!updateDom) return;
    // Exact theoretical bias of Obs Adj Z when gamma_U != 0
    const theoBias = (s3State.gammaU * 0.85) / (s3State.gammaU * s3State.gammaU + 0.25);

    valS3U.textContent = s3State.gammaU.toFixed(2);
    valS3N.textContent = `n = ${s3State.n}`;
    s3Readout.textContent =
      `Obs Naive=${res.obsNaive.beta.toFixed(2)} · Obs Adj Z=${res.obsAdj.beta.toFixed(2)} (bias≈+${theoBias.toFixed(2)}) · ` +
      `RCT=${res.rctEst.beta.toFixed(2)} · True τ=0.50`;
    s3Eq.innerHTML = `<span>${renderTextWithMath(
      `True $\\hl{ate-causal}{blue}{\\tau = 0.50}$: hidden bias in $\\hat{\\beta}_{Y\\sim X\\mid Z}$ is $\\approx +${theoBias.toFixed(2)}$, while $\\hl{rct-diff}{teal}{\\mathrm{RCT}\\;(\\mathbb{E}[Y\\mid X = 1] - \\mathbb{E}[Y\\mid X = 0])}$ stays centered on 0.50 regardless of $\\gamma_U$.`,
    )}</span>`;
  }

  s3ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.mode = (btn.dataset.mode as 'compare' | 'obs' | 'rct') ?? 'compare';
      drawRct();
    });
  });
  btnS3Reseed.addEventListener('click', () => {
    s3State.seed += 17;
    drawRct();
  });
  slS3U.addEventListener('input', () => {
    s3State.gammaU = Number(slS3U.value);
    drawRct();
  });
  slS3N.addEventListener('input', () => {
    s3State.n = Number(slS3N.value);
    drawRct();
  });

  // =========================================================================
  // Swatches, Animation Loop (Stage 01 particles), Theme & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-dag1-flow').style.background = rgba(T.teal, 0.92);
    q('#sw-dag1-block').style.background = rgba(T.subtle, 0.72);
    q('#sw-dag1-cond').style.background = rgba(T.crimson, 0.92);
    q('#sw-dag2-causal').style.background = rgba(T.teal, 0.95);
    q('#sw-dag2-backdoor').style.background = rgba(T.crimson, 0.95);
    q('#sw-dag2-cut').style.background = rgba(T.subtle, 0.6);
    q('#sw-dag3-naive').style.background = rgba(T.amber, 0.92);
    q('#sw-dag3-adj').style.background = rgba(T.crimson, 0.92);
    q('#sw-dag3-rct').style.background = rgba(T.teal, 0.92);
    q('#sw-dag3-true').style.background = rgba(T.blue, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawTriad();
    drawSurgery();
    drawRct();
  }

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawTriad(false);
    drawSurgery(false);
    drawRct(false);
  });

  syncS2NodePills();
  redrawAll();

  let rafId = 0;
  let lastTick = performance.now();
  const loop = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - lastTick) / 1000));
    lastTick = now;
    if (!prefersReducedMotion()) {
      s1Phase += dt;
      drawTriad(false);
      rafId = requestAnimationFrame(loop);
    }
  };
  if (!prefersReducedMotion()) {
    rafId = requestAnimationFrame(loop);
  }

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
    if (rafId) cancelAnimationFrame(rafId);
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s2Canvas.removeEventListener('pointerdown', onS2Down);
    offMathHl();
    offTheme();
    offResize();
  };
}
