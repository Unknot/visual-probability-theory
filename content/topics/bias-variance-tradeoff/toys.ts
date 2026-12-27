import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import { wireCodeDrawers, wireMathHighlights, wireQuizCards, type MathHighlightDef } from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

/** Orthogonal Legendre polynomial basis P_0(x)..P_deg(x) on [-1, 1]. */
function legendreBasis(xs: number[], deg: number): number[][] {
  const n = xs.length;
  const P: number[][] = Array.from({ length: n }, () => new Array(deg + 1).fill(0));
  for (let i = 0; i < n; i++) {
    const x = xs[i];
    P[i][0] = 1;
    if (deg >= 1) P[i][1] = x;
    for (let k = 2; k <= deg; k++) {
      P[i][k] = ((2 * k - 1) * x * P[i][k - 1] - (k - 1) * P[i][k - 2]) / k;
    }
  }
  return P;
}

/** Solve A x = b via Gaussian elimination with partial pivoting (returns null if singular). */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    let best = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const av = Math.abs(M[r][col]);
      if (av > best) {
        best = av;
        pivot = r;
      }
    }
    if (best < 1e-12) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / diag;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = s / M[r][r];
  }
  return x;
}

/** Invert symmetric positive-definite matrix using Cholesky L L^T = A (falls back to pivoting). */
function invertMatrix(A: number[][]): number[][] {
  const n = A.length;
  const inv: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let c = 0; c < n; c++) {
    const e = new Array(n).fill(0);
    e[c] = 1;
    const col = solveLinear(A, e);
    if (!col) return inv;
    for (let r = 0; r < n; r++) inv[r][c] = col[r];
  }
  return inv;
}

/** Log-determinant of symmetric positive-definite matrix via Cholesky factor. */
function spdLogDet(A: number[][]): number {
  const n = A.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  let logDet = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        const d = Math.max(s, 1e-14);
        L[i][j] = Math.sqrt(d);
        logDet += Math.log(d);
      } else {
        L[i][j] = s / L[j][j];
      }
    }
  }
  return logDet;
}

function matMul(A: number[][], B: number[][]): number[][] {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C: number[][] = Array.from({ length: m }, () => new Array(n).fill(0));
  for (let i = 0; i < m; i++) {
    for (let p = 0; p < k; p++) {
      const aip = A[i][p];
      for (let j = 0; j < n; j++) C[i][j] += aip * B[p][j];
    }
  }
  return C;
}

function transpose(A: number[][]): number[][] {
  const m = A.length;
  const n = A[0].length;
  const T: number[][] = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) T[j][i] = A[i][j];
  }
  return T;
}

function matVec(A: number[][], v: number[]): number[] {
  return A.map((row) => row.reduce((s, val, i) => s + val * v[i], 0));
}

function linspace(a: number, b: number, n: number): number[] {
  if (n <= 1) return [a];
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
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

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'bv-q1':
    'Increasing degree from 3 to 9 on 12 noisy sine points leaves irreducible noise fixed at 0.160 and nudges bias squared from 0.004 to 0.000, while variance across parallel training worlds explodes from 0.046 to 0.210. That pushes Test MSE from 0.210 up to 0.370 even as Training MSE drops to 0.027.',
  'bv-q2':
    'Because every model must satisfy $\\int p(\\mathbf{y} \\mid M)\\,d\\mathbf{y} = 1$, a flexible degree-8 polynomial spreads its predictive mass thinly across far more possible datasets than degree 3. On the Cubic / Sine data, that Occam volume penalty drops log evidence from -11.19 ($M_3$) to -16.36 ($M_8$), a Bayes factor of about 175.7 in favor of $M_3$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'bias-squared': {
    label: 'Systematic Bias Squared',
    color: 'teal',
    tip: 'Squared distance from the average prediction $\\mathbb{E}[\\hat{f}]$ to the truth $f$—a systematic aim offset that shrinks with model flexibility, not with more data.',
  },
  'variance-scatter': {
    label: 'Model Variance Across Worlds',
    color: 'amber',
    tip: 'Expected spread of fits around their own average across parallel training worlds; in 2D it adds per-axis scatter as $\\mathrm{Var}(\\hat{\\theta}_x) + \\mathrm{Var}(\\hat{\\theta}_y) = 2s^2$.',
  },
  'irreducible-noise': {
    label: 'Irreducible Noise Floor',
    color: 'purple',
    tip: 'Random target motion after prediction sets a hard lower bound $\\sigma^2$ on test error; neither richer models nor infinite training data can erase it.',
  },
  'hat-leverage': {
    label: 'Hat-Matrix Variance Factor',
    color: 'amber',
    tip: 'Squared norm of the projection row $H_d(x_j)$ measures how strongly noisy labels yank the degree-$d$ fit at $x_j$; it spikes as $d$ nears $n$.',
  },
  'marginal-evidence': {
    label: 'Bayesian Log Evidence',
    color: 'teal',
    tip: 'Exact log probability of the data under $M_d$ after integrating out all weights; because predictive mass sums to 1, wasted flexibility automatically lowers it.',
  },
  'occam-volume': {
    label: 'Occam Volume Penalty',
    color: 'crimson',
    tip: 'Log volume of datasets $M_d$ can plausibly generate under its prior; extra unconstrained basis columns swell $\\det C_d$ and pull evidence below OLS log-likelihood.',
  },
  'prior-covariance': {
    label: 'Prior Predictive Spread',
    color: 'amber',
    tip: 'Covariance induced by Gaussian weights of SD $\\tau$; raising $\\tau$ spreads $M_d$ probability mass thinner over wilder datasets, sharpening the Occam penalty.',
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
  // Stage 01 — Archery & Parallel Worlds: Bias^2 + Variance + Noise
  // =========================================================================
  const archCanvas = q<HTMLCanvasElement>('#canvas-bv-archery');
  const bvaPresetBtns = qa<HTMLButtonElement>('.bva-preset');
  const btnBvaReseed = q<HTMLButtonElement>('#btn-bva-reseed');
  const slBvaB = q<HTMLInputElement>('#sl-bva-b');
  const slBvaS = q<HTMLInputElement>('#sl-bva-s');
  const slBvaSig = q<HTMLInputElement>('#sl-bva-sig');
  const valBvaB = q<HTMLElement>('#val-bva-b');
  const valBvaS = q<HTMLElement>('#val-bva-s');
  const valBvaSig = q<HTMLElement>('#val-bva-sig');
  const bvaReadout = q<HTMLElement>('#bva-readout');
  const bvaEq = q<HTMLElement>('#bva-eq');

  const ARCH_SHOTS = 40;
  let archSeed = 20262;
  const archState = { bx: 1.2 * Math.cos(0.45), by: 1.2 * Math.sin(0.45), s: 0.5, sig: 0.4 };
  let archZx: number[] = [];
  let archZy: number[] = [];
  let archNoise: number[] = [];

  function rebuildArchSamples() {
    const rng = createSeededRng(archSeed);
    archZx = [];
    archZy = [];
    archNoise = [];
    for (let i = 0; i < ARCH_SHOTS; i++) {
      archZx.push(standardNormalSample(rng));
      archZy.push(standardNormalSample(rng));
      archNoise.push(standardNormalSample(rng));
    }
  }
  rebuildArchSamples();

  let archBox = { cx: 0, cy: 0, rPx: 1, span: 2.8, x: 0, y: 0, w: 1, h: 1 };
  let draggingAim = false;

  function drawArchery() {
    const rectW = Math.max(260, Math.floor(archCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 545 : 335;
    syncCanvasHeight(archCanvas, cssH);
    const { ctx, w, h } = fitCanvas(archCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { bx, by, s, sig } = archState;
    const bMag = Math.hypot(bx, by);
    const bias2Th = bMag * bMag;
    const varTh = 2 * s * s;
    const noiseTh = sig * sig;
    const mseTh = bias2Th + varTh + noiseTh;

    // Sample stats from 40 arrows
    let sx = 0;
    let sy = 0;
    let empMse = 0;
    for (let i = 0; i < ARCH_SHOTS; i++) {
      const fx = bx + s * archZx[i];
      const fy = by + s * archZy[i];
      sx += fx;
      sy += fy;
      const yx = sig * archNoise[i];
      empMse += (yx - fx) * (yx - fx) + fy * fy;
    }
    const meanX = sx / ARCH_SHOTS;
    const meanY = sy / ARCH_SHOTS;
    const empBias2 = meanX * meanX + meanY * meanY;
    let empVar = 0;
    for (let i = 0; i < ARCH_SHOTS; i++) {
      const fx = bx + s * archZx[i];
      const fy = by + s * archZy[i];
      empVar += (fx - meanX) * (fx - meanX) + (fy - meanY) * (fy - meanY);
    }
    empVar /= ARCH_SHOTS;
    empMse /= ARCH_SHOTS;

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 244 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.54), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 214 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    const span = 2.6;
    const rPx = Math.min(lBox.w, lBox.h) * 0.44;
    const toX = (vx: number) => cx + (vx / span) * rPx;
    const toY = (vy: number) => cy - (vy / span) * rPx;
    archBox = { cx, cy, rPx, span, ...lBox };

    // Left panel: Bullseye target
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('2D Bullseye Target (40 Parallel Worlds)', lBox.x, lBox.y - 10);

    // Concentric rings
    const rings = [2.4, 1.8, 1.2, 0.6];
    for (let i = 0; i < rings.length; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (rings[i] / span) * rPx, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? rgba(T.bg, 0.65) : rgba(T.blue, 0.08);
      ctx.fill();
      ctx.strokeStyle = rgba(T.border, 0.95);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const archHl =
      activeHl === 'bias-squared' || activeHl === 'variance-scatter' || activeHl === 'irreducible-noise'
        ? activeHl
        : null;
    const biasDim = archHl && archHl !== 'bias-squared' ? 0.25 : 1;
    const varDim = archHl && archHl !== 'variance-scatter' ? 0.25 : 1;
    const noiseDim = archHl && archHl !== 'irreducible-noise' ? 0.25 : 1;

    // Bullseye center
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, archHl ? 0.55 : 0.95);
    ctx.fill();

    // Irreducible target noise disk (sigma)
    if (sig > 0.02) {
      const nR = (sig / span) * rPx;
      if (archHl === 'irreducible-noise') {
        ctx.beginPath();
        ctx.arc(cx, cy, nR, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.purple, 0.22);
        ctx.fill();
        ctx.strokeStyle = rgba(T.purple, 0.28);
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, nR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(T.purple, (archHl === 'irreducible-noise' ? 0.98 : 0.72) * noiseDim);
      ctx.lineWidth = archHl === 'irreducible-noise' ? 2.6 : 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // 1-sigma scatter circle around aim point b
    const sR = (s / span) * rPx;
    if (archHl === 'variance-scatter') {
      ctx.beginPath();
      ctx.arc(toX(bx), toY(by), sR, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, 0.14);
      ctx.fill();
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 8;
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(toX(bx), toY(by), sR, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(T.amber, (archHl === 'variance-scatter' ? 1.0 : 0.85) * varDim);
    ctx.lineWidth = archHl === 'variance-scatter' ? 2.8 : 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    // Right-triangle bias components (subtle) with Pythagorean right-angle square
    ctx.strokeStyle = rgba(T.teal, (archHl === 'bias-squared' ? 0.85 : 0.45) * biasDim);
    ctx.lineWidth = archHl === 'bias-squared' ? 2.1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(toX(bx), cy);
    ctx.lineTo(toX(bx), toY(by));
    ctx.stroke();
    if (Math.abs(bx) > 0.25 && Math.abs(by) > 0.25) {
      const sq = 7;
      const sxDir = bx >= 0 ? -sq : sq;
      const syDir = by >= 0 ? -sq : sq;
      const rx = toX(bx);
      ctx.beginPath();
      ctx.moveTo(rx + sxDir, cy);
      ctx.lineTo(rx + sxDir, cy + syDir);
      ctx.lineTo(rx, cy + syDir);
      ctx.stroke();
    }

    // Bias vector (0 -> b)
    if (archHl === 'bias-squared') {
      ctx.strokeStyle = rgba(T.teal, 0.3);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(toX(bx), toY(by));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, 0.95 * biasDim);
    ctx.lineWidth = archHl === 'bias-squared' ? 3.6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(toX(bx), toY(by));
    ctx.stroke();

    // 40 arrows
    const arrowR = archHl === 'variance-scatter' ? 3.8 : 3.0;
    for (let i = 0; i < ARCH_SHOTS; i++) {
      const ax = toX(bx + s * archZx[i]);
      const ay = toY(by + s * archZy[i]);
      ctx.beginPath();
      ctx.arc(ax, ay, arrowR, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, (archHl === 'variance-scatter' ? 0.94 : 0.68) * varDim);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 0.75 * varDim);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Empirical mean marker (diamond)
    const mx = toX(meanX);
    const my = toY(meanY);
    ctx.fillStyle = rgba(T.fg, archHl && archHl !== 'bias-squared' ? 0.35 : 0.9);
    ctx.beginPath();
    ctx.moveTo(mx, my - 5);
    ctx.lineTo(mx + 5, my);
    ctx.lineTo(mx, my + 5);
    ctx.lineTo(mx - 5, my);
    ctx.closePath();
    ctx.fill();

    // Draggable aim knob b
    if (archHl === 'bias-squared') {
      ctx.beginPath();
      ctx.arc(toX(bx), toY(by), 11.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(toX(bx), toY(by), archHl === 'bias-squared' ? 7.5 : 6.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, biasDim);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, biasDim);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    drawTextPill(
      ctx,
      [{ text: `b = ${bMag.toFixed(2)}  (drag teal dot)`, color: rgba(T.teal, 1) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.86),
    );
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('target', cx, cy + 16);

    // Right panel: Stacked MSE bars (Theoretical vs 40-shot Sample)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Pythagorean MSE Breakdown', rBox.x, rBox.y - 10);

    const maxBar = Math.max(2.5, mseTh * 1.18, empMse * 1.12);
    const barBase = rBox.y + rBox.h - 32;
    const barMaxH = rBox.h - 70;
    const barW = Math.min(72, Math.floor(rBox.w * 0.25));
    const bx1 = rBox.x + Math.floor(rBox.w * 0.30) - barW / 2;
    const bx2 = rBox.x + Math.floor(rBox.w * 0.72) - barW / 2;

    const toBarH = (v: number) => (v / maxBar) * barMaxH;

    // Baseline
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(rBox.x + 12, barBase);
    ctx.lineTo(rBox.x + rBox.w - 12, barBase);
    ctx.stroke();

    const drawStack = (
      x: number,
      label: string,
      noiseV: number,
      biasV: number,
      varV: number,
      total: number,
    ) => {
      let yTop = barBase;
      const segs = [
        { v: noiseV, base: T.purple, alpha: 0.78, name: 'σ²', key: 'irreducible-noise' },
        { v: biasV, base: T.teal, alpha: 0.85, name: 'Bias²', key: 'bias-squared' },
        { v: varV, base: T.amber, alpha: 0.88, name: 'Var', key: 'variance-scatter' },
      ];
      let hlSeg: { y: number; h: number; base: typeof T.teal } | null = null;
      for (const seg of segs) {
        const sh = toBarH(seg.v);
        if (sh < 0.8) continue;
        yTop -= sh;
        const isHl = archHl === seg.key;
        const isDim = archHl !== null && !isHl;
        ctx.fillStyle = rgba(seg.base, isHl ? 1.0 : isDim ? 0.2 : seg.alpha);
        ctx.fillRect(x, yTop, barW, sh);
        if (isHl) hlSeg = { y: yTop, h: sh, base: seg.base };
        if (sh >= 16) {
          ctx.fillStyle = isDim ? rgba(T.muted, 0.55) : '#ffffff';
          ctx.font = '600 11px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(seg.v.toFixed(2), x + barW / 2, yTop + sh / 2 + 4);
        }
      }
      ctx.strokeStyle = rgba(T.fg, archHl ? 0.16 : 0.25);
      ctx.lineWidth = 1;
      ctx.strokeRect(x, yTop, barW, barBase - yTop);
      if (hlSeg) {
        ctx.strokeStyle = rgba(hlSeg.base, 0.42);
        ctx.lineWidth = 6;
        ctx.strokeRect(x - 1, hlSeg.y - 1, barW + 2, hlSeg.h + 2);
        ctx.strokeStyle = rgba(T.fg, 0.92);
        ctx.lineWidth = 2;
        ctx.strokeRect(x, hlSeg.y, barW, hlSeg.h);
      }

      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(total.toFixed(2), x + barW / 2, yTop - 7);

      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, x + barW / 2, barBase + 16);
    };

    drawStack(bx1, 'Exact Theory', noiseTh, bias2Th, varTh, mseTh);
    drawStack(bx2, '40 Arrows', Math.max(0, empMse - empBias2 - empVar), empBias2, empVar, empMse);

    // Compact legend ratios at top-right of panel
    drawTextPill(
      ctx,
      [
        { text: `Bias² ${bias2Th.toFixed(2)} + Var ${varTh.toFixed(2)} + σ² ${noiseTh.toFixed(2)} = ${mseTh.toFixed(2)}`, color: rgba(T.fg, 0.9) },
      ],
      rBox.x + rBox.w / 2,
      rBox.y + 8,
      rgba(T.bg, 0.85),
      'center',
    );

    valBvaB.textContent = bMag.toFixed(2);
    valBvaS.textContent = s.toFixed(2);
    valBvaSig.textContent = sig.toFixed(2);
    bvaReadout.textContent = `Bias²=${bias2Th.toFixed(2)} · Var(2s²)=${varTh.toFixed(2)} · σ²=${noiseTh.toFixed(2)} · Exact MSE=${mseTh.toFixed(2)} (40-shot=${empMse.toFixed(2)})`;
    bvaEq.innerHTML = renderInlineMath(
      `\\mathbb{E}[\\|y - \\hat{f}\\|^2] = \\hl{bias-squared}{teal}{\\underbrace{${bias2Th.toFixed(2)}}_{\\mathrm{Bias}^2}} + \\hl{variance-scatter}{amber}{\\underbrace{${varTh.toFixed(2)}}_{\\mathrm{Var}\\,=\\,2s^2}} + \\hl{irreducible-noise}{purple}{\\underbrace{${noiseTh.toFixed(2)}}_{\\sigma^2}} = ${mseTh.toFixed(2)}`,
    );
  }

  function setAimFromPointer(ev: PointerEvent) {
    const rect = archCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    let vx = ((px - archBox.cx) / archBox.rPx) * archBox.span;
    let vy = -((py - archBox.cy) / archBox.rPx) * archBox.span;
    const mag = Math.hypot(vx, vy);
    if (mag > 1.8) {
      vx = (vx / mag) * 1.8;
      vy = (vy / mag) * 1.8;
    }
    archState.bx = vx;
    archState.by = vy;
    slBvaB.value = clamp(mag, 0, 1.8).toFixed(2);
    bvaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawArchery();
  }

  const onArchDown = (ev: PointerEvent) => {
    const rect = archCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px >= archBox.x && px <= archBox.x + archBox.w && py >= archBox.y && py <= archBox.y + archBox.h) {
      draggingAim = true;
      archCanvas.setPointerCapture(ev.pointerId);
      setAimFromPointer(ev);
    }
  };
  const onArchMove = (ev: PointerEvent) => {
    if (draggingAim) setAimFromPointer(ev);
  };
  const onArchUp = () => {
    draggingAim = false;
  };
  archCanvas.addEventListener('pointerdown', onArchDown);
  archCanvas.addEventListener('pointermove', onArchMove);
  archCanvas.addEventListener('pointerup', onArchUp);
  archCanvas.addEventListener('pointercancel', onArchUp);

  bvaPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bvaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const p = btn.dataset.preset;
      let mag = 1.2;
      let ang = 0.45;
      if (p === 'balanced') {
        mag = 0.2;
        archState.s = 0.3;
        archState.sig = 0.3;
      } else if (p === 'highbias') {
        mag = 1.4;
        ang = 0.55;
        archState.s = 0.25;
        archState.sig = 0.3;
      } else if (p === 'highvar') {
        mag = 0.1;
        archState.s = 0.95;
        archState.sig = 0.3;
      } else if (p === 'both') {
        mag = 1.2;
        ang = 0.45;
        archState.s = 0.5;
        archState.sig = 0.4;
      }
      archState.bx = mag * Math.cos(ang);
      archState.by = mag * Math.sin(ang);
      slBvaB.value = mag.toFixed(2);
      slBvaS.value = archState.s.toFixed(2);
      slBvaSig.value = archState.sig.toFixed(2);
      drawArchery();
    });
  });
  btnBvaReseed.addEventListener('click', () => {
    archSeed += 13;
    rebuildArchSamples();
    drawArchery();
  });
  slBvaB.addEventListener('input', () => {
    const newMag = Number(slBvaB.value);
    const oldMag = Math.hypot(archState.bx, archState.by);
    const ang = oldMag > 1e-4 ? Math.atan2(archState.by, archState.bx) : 0.45;
    archState.bx = newMag * Math.cos(ang);
    archState.by = newMag * Math.sin(ang);
    bvaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawArchery();
  });
  slBvaS.addEventListener('input', () => {
    archState.s = Number(slBvaS.value);
    bvaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawArchery();
  });
  slBvaSig.addEventListener('input', () => {
    archState.sig = Number(slBvaSig.value);
    bvaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawArchery();
  });

  // =========================================================================
  // Stage 02 — 30 Parallel Training Worlds & the Classic U-Curve
  // =========================================================================
  const uCanvas = q<HTMLCanvasElement>('#canvas-bv-ucurve');
  const bvuPresetBtns = qa<HTMLButtonElement>('.bvu-preset');
  const btnBvuReseed = q<HTMLButtonElement>('#btn-bvu-reseed');
  const slBvuD = q<HTMLInputElement>('#sl-bvu-d');
  const slBvuSig = q<HTMLInputElement>('#sl-bvu-sig');
  const slBvuN = q<HTMLInputElement>('#sl-bvu-n');
  const valBvuD = q<HTMLElement>('#val-bvu-d');
  const valBvuSig = q<HTMLElement>('#val-bvu-sig');
  const valBvuN = q<HTMLElement>('#val-bvu-n');
  const bvuReadout = q<HTMLElement>('#bvu-readout');
  const bvuEq = q<HTMLElement>('#bvu-eq');

  const BV_WORLDS = 30;
  const BV_MAX_N = 28;
  const BV_MAX_D = 9;
  const xTe = linspace(-0.95, 0.95, 101);
  const fTe = xTe.map((x) => Math.sin(Math.PI * x));

  let uSeed = 20265;
  let uState = { d: 3, sig: 0.4, n: 12 };
  let worldNoise: number[][] = [];

  function rebuildWorldNoise() {
    const rng = createSeededRng(uSeed);
    worldNoise = Array.from({ length: BV_WORLDS }, () =>
      Array.from({ length: BV_MAX_N }, () => standardNormalSample(rng)),
    );
  }
  rebuildWorldNoise();

  function computeHatMatrix(xTr: number[], deg: number): { Hte: number[][]; Htr: number[][] } {
    const PhiTr = legendreBasis(xTr, deg);
    const PhiTe = legendreBasis(xTe, deg);
    const PhiTrT = transpose(PhiTr);
    const gram = matMul(PhiTrT, PhiTr);
    const gramInv = invertMatrix(gram);
    const proj = matMul(gramInv, PhiTrT);
    return {
      Hte: matMul(PhiTe, proj),
      Htr: matMul(PhiTr, proj),
    };
  }

  function drawUCurve() {
    const rectW = Math.max(260, Math.floor(uCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(uCanvas, cssH);
    const { ctx, w, h } = fitCanvas(uCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { d, sig, n } = uState;
    const sig2 = sig * sig;
    const xTr = linspace(-0.95, 0.95, n);
    const fTr = xTr.map((x) => Math.sin(Math.PI * x));

    // Exact bias-variance stats across degrees 0..9
    const stats: Array<{ bias2: number; variance: number; testMse: number; trainMse: number; Hte: number[][] }> = [];
    let bestD = 0;
    let bestMse = Infinity;
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      const { Hte, Htr } = computeHatMatrix(xTr, deg);
      const meanPred = matVec(Hte, fTr);
      let b2 = 0;
      let vSum = 0;
      for (let j = 0; j < xTe.length; j++) {
        const diff = meanPred[j] - fTe[j];
        b2 += diff * diff;
        let row2 = 0;
        for (let i = 0; i < n; i++) row2 += Hte[j][i] * Hte[j][i];
        vSum += row2;
      }
      b2 /= xTe.length;
      const variance = sig2 * (vSum / xTe.length);
      const testMse = b2 + variance + sig2;
      const trPred = matVec(Htr, fTr);
      let trB2 = 0;
      for (let i = 0; i < n; i++) {
        const diff = trPred[i] - fTr[i];
        trB2 += diff * diff;
      }
      trB2 /= n;
      const trainMse = trB2 + (1 - (deg + 1) / n) * sig2;
      stats.push({ bias2: b2, variance, testMse, trainMse, Hte });
      if (testMse < bestMse) {
        bestMse = testMse;
        bestD = deg;
      }
    }

    const cur = stats[d];
    const meanCur = matVec(cur.Hte, fTr);
    const curSd = xTe.map((_, j) => {
      let row2 = 0;
      for (let i = 0; i < n; i++) row2 += cur.Hte[j][i] * cur.Hte[j][i];
      return sig * Math.sqrt(row2);
    });
    const uHl =
      activeHl === 'bias-squared' ||
      activeHl === 'variance-scatter' ||
      activeHl === 'hat-leverage' ||
      activeHl === 'irreducible-noise'
        ? activeHl
        : null;
    const isVarHl = uHl === 'variance-scatter' || uHl === 'hat-leverage';

    const padL = 34;
    const padR = 16;
    const gap = stacked ? 42 : 42;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 228 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 224 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: 30 world fits
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`30 Parallel Worlds — Degree d = ${d}`, lBox.x, lBox.y - 10);

    const yLim = 2.05;
    const toLX = (xv: number) => lBox.x + ((xv + 1.0) / 2.0) * lBox.w;
    const toLY = (yv: number) => lBox.y + lBox.h / 2 - (yv / yLim) * (lBox.h * 0.45);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // Zero line
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.stroke();

    // Irreducible noise ±sigma ribbon around true sine when highlighted
    if (uHl === 'irreducible-noise') {
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(fTe[j] + sig);
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let j = xTe.length - 1; j >= 0; j--) {
        ctx.lineTo(toLX(xTe[j]), toLY(fTe[j] - sig));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.purple, 0.2);
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.purple, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(fTe[j] + sig);
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(fTe[j] - sig);
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bias gap shading between true curve and mean fit when highlighted
    if (uHl === 'bias-squared') {
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(meanCur[j]);
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let j = xTe.length - 1; j >= 0; j--) {
        ctx.lineTo(toLX(xTe[j]), toLY(fTe[j]));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, 0.26);
      ctx.fill();
    }

    // Hat-leverage ±1 SD envelope around mean fit when highlighted
    if (uHl === 'hat-leverage') {
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(clamp(meanCur[j] + curSd[j], -3, 3));
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let j = xTe.length - 1; j >= 0; j--) {
        ctx.lineTo(toLX(xTe[j]), toLY(clamp(meanCur[j] - curSd[j], -3, 3)));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, 0.24);
      ctx.fill();
      ctx.strokeStyle = rgba(T.amber, 0.92);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(clamp(meanCur[j] + curSd[j], -3, 3));
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(clamp(meanCur[j] - curSd[j], -3, 3));
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 30 translucent world curves
    ctx.strokeStyle = rgba(
      T.amber,
      uHl === 'variance-scatter' ? 0.46 : uHl === 'hat-leverage' ? 0.34 : uHl ? 0.08 : 0.24,
    );
    ctx.lineWidth = uHl === 'variance-scatter' ? 1.7 : 1.25;
    for (let wi = 0; wi < BV_WORLDS; wi++) {
      const yW = fTr.map((fv, i) => fv + sig * worldNoise[wi][i]);
      const pred = matVec(cur.Hte, yW);
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(clamp(pred[j], -3, 3));
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // World #1 training points
    ctx.fillStyle = rgba(T.amber, uHl === 'variance-scatter' ? 1.0 : uHl && !isVarHl ? 0.24 : 0.92);
    ctx.strokeStyle = rgba(T.bg, uHl && !isVarHl ? 0.3 : 1);
    ctx.lineWidth = 1;
    const ptR = uHl === 'variance-scatter' ? 3.8 : 3.0;
    for (let i = 0; i < n; i++) {
      const py = toLY(fTr[i] + sig * worldNoise[0][i]);
      ctx.beginPath();
      ctx.arc(toLX(xTr[i]), py, ptR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // True sine curve
    ctx.strokeStyle = rgba(T.fg, uHl === 'bias-squared' || uHl === 'irreducible-noise' ? 1.0 : uHl ? 0.55 : 0.92);
    ctx.lineWidth = uHl === 'bias-squared' || uHl === 'irreducible-noise' ? 2.8 : 2.4;
    ctx.beginPath();
    for (let j = 0; j < xTe.length; j++) {
      const px = toLX(xTe[j]);
      const py = toLY(fTe[j]);
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Expected fit curve (mean across worlds)
    if (uHl === 'bias-squared') {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let j = 0; j < xTe.length; j++) {
        const px = toLX(xTe[j]);
        const py = toLY(meanCur[j]);
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.teal, uHl === 'bias-squared' ? 1.0 : uHl ? 0.45 : 0.98);
    ctx.lineWidth = uHl === 'bias-squared' ? 3.4 : 2.4;
    ctx.beginPath();
    for (let j = 0; j < xTe.length; j++) {
      const px = toLX(xTe[j]);
      const py = toLY(meanCur[j]);
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: 'solid = sin(πx)', color: rgba(T.fg, 0.92) },
        { text: 'dashed = mean fit E[f̂]', color: rgba(T.teal, 1) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.86),
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const tx of [-0.8, 0, 0.8]) ctx.fillText(tx.toFixed(1), toLX(tx), lBox.y + lBox.h + 15);
    ctx.textAlign = 'right';
    for (const ty of [-1, 0, 1]) ctx.fillText(`${ty}`, lBox.x - 6, toLY(ty) + 4);

    // Right panel: Stacked Bias^2 + Var + Noise U-curve
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Exact MSE U-Curve vs. Degree d', rBox.x, rBox.y - 10);

    const maxY = Math.max(0.75, ...stats.map((s) => s.testMse)) * 1.1;
    const baseR = rBox.y + rBox.h - 26;
    const plotH = rBox.h - 40;
    const padRX = 14;
    const toRX = (deg: number) => rBox.x + padRX + (deg / BV_MAX_D) * (rBox.w - 2 * padRX);
    const toRY = (v: number) => baseR - (Math.min(v, maxY) / maxY) * plotH;

    // Stacked area 1: Noise floor [0, sig2]
    ctx.beginPath();
    ctx.moveTo(toRX(0), baseR);
    ctx.lineTo(toRX(BV_MAX_D), baseR);
    ctx.lineTo(toRX(BV_MAX_D), toRY(sig2));
    ctx.lineTo(toRX(0), toRY(sig2));
    ctx.closePath();
    ctx.fillStyle = rgba(T.purple, uHl === 'irreducible-noise' ? 0.52 : uHl ? 0.09 : 0.25);
    ctx.fill();
    if (uHl === 'irreducible-noise') {
      ctx.strokeStyle = rgba(T.purple, 0.98);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(sig2));
      ctx.lineTo(toRX(BV_MAX_D), toRY(sig2));
      ctx.stroke();
    }

    // Stacked area 2: Bias^2 [sig2, sig2 + bias2]
    ctx.beginPath();
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(sig2 + stats[deg].bias2);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(toRX(BV_MAX_D), toRY(sig2));
    ctx.lineTo(toRX(0), toRY(sig2));
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, uHl === 'bias-squared' ? 0.54 : uHl ? 0.09 : 0.28);
    ctx.fill();
    if (uHl === 'bias-squared') {
      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let deg = 0; deg <= BV_MAX_D; deg++) {
        const px = toRX(deg);
        const py = toRY(sig2 + stats[deg].bias2);
        if (deg === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Stacked area 3: Var [sig2 + bias2, testMse]
    ctx.beginPath();
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(stats[deg].testMse);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let deg = BV_MAX_D; deg >= 0; deg--) {
      ctx.lineTo(toRX(deg), toRY(sig2 + stats[deg].bias2));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, isVarHl ? 0.56 : uHl ? 0.09 : 0.32);
    ctx.fill();
    if (isVarHl) {
      ctx.strokeStyle = rgba(T.amber, 0.98);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let deg = 0; deg <= BV_MAX_D; deg++) {
        const px = toRX(deg);
        const py = toRY(stats[deg].testMse);
        if (deg === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      for (let deg = 0; deg <= BV_MAX_D; deg++) {
        const px = toRX(deg);
        const py = toRY(sig2 + stats[deg].bias2);
        if (deg === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Train MSE (dashed)
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, uHl ? 0.32 : 0.92);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(stats[deg].trainMse);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Total Test MSE curve
    ctx.strokeStyle = rgba(T.fg, uHl ? 0.55 : 0.92);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(stats[deg].testMse);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Best d marker
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(toRX(bestD), toRY(bestMse), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Active d vertical cursor & dot
    const cxD = toRX(d);
    ctx.strokeStyle = rgba(T.crimson, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cxD, rBox.y + 8);
    ctx.lineTo(cxD, baseR);
    ctx.stroke();

    // Vertical slice spotlight at active degree d for the hovered component
    if (uHl === 'irreducible-noise' || uHl === 'bias-squared' || isVarHl) {
      const yLo = uHl === 'irreducible-noise' ? baseR : uHl === 'bias-squared' ? toRY(sig2) : toRY(sig2 + cur.bias2);
      const yHi =
        uHl === 'irreducible-noise' ? toRY(sig2) : uHl === 'bias-squared' ? toRY(sig2 + cur.bias2) : toRY(cur.testMse);
      const segColor = uHl === 'irreducible-noise' ? T.purple : uHl === 'bias-squared' ? T.teal : T.amber;
      ctx.strokeStyle = rgba(segColor, 0.35);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cxD, yLo);
      ctx.lineTo(cxD, yHi);
      ctx.stroke();
      ctx.strokeStyle = rgba(segColor, 1);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cxD, yLo);
      ctx.lineTo(cxD, yHi);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(cxD, toRY(cur.testMse), 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: `Best: d*=${bestD} (MSE ${bestMse.toFixed(3)})`, color: rgba(T.teal, 1) },
        { text: `Active d=${d}: Test ${cur.testMse.toFixed(3)}`, color: rgba(T.crimson, 0.95) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );

    // Direct in-band labels inside the stacked U-curve
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    if (baseR - toRY(sig2) >= 16) {
      ctx.fillStyle = rgba(T.purple, 0.95);
      ctx.fillText('Noise σ²', toRX(7.2), (baseR + toRY(sig2)) / 2 + 3.5);
    }
    const bMid = (toRY(sig2) + toRY(sig2 + stats[1].bias2)) / 2;
    if (toRY(sig2) - toRY(sig2 + stats[1].bias2) >= 16) {
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText('Bias²', toRX(1.0), bMid + 3.5);
    }
    const vMid = (toRY(sig2 + stats[8].bias2) + toRY(stats[8].testMse)) / 2;
    if (toRY(sig2 + stats[8].bias2) - toRY(stats[8].testMse) >= 16) {
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.fillText('Var', toRX(8.2), vMid + 3.5);
    }
    ctx.fillStyle = rgba(T.blue, 0.95);
    ctx.textAlign = 'right';
    ctx.fillText('Train MSE', toRX(8.8), Math.min(baseR - 5, toRY(stats[8].trainMse) - 6));

    // Axis ticks right
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let deg = 0; deg <= BV_MAX_D; deg++) {
      ctx.fillText(`${deg}`, toRX(deg), baseR + 15);
    }
    ctx.textAlign = 'right';
    ctx.fillText('0', rBox.x - 5, baseR + 4);
    ctx.fillText((maxY * 0.5).toFixed(2), rBox.x - 5, toRY(maxY * 0.5) + 4);

    valBvuD.textContent = `d = ${d}`;
    valBvuSig.textContent = sig.toFixed(2);
    valBvuN.textContent = `n = ${n}`;
    bvuReadout.textContent = `d=${d}: Bias²=${cur.bias2.toFixed(3)} · Var=${cur.variance.toFixed(3)} · σ²=${sig2.toFixed(3)} · Test=${cur.testMse.toFixed(3)} · Train=${cur.trainMse.toFixed(3)}`;
    bvuEq.innerHTML = renderInlineMath(
      `d = ${d}:\\quad \\mathrm{MSE}_{\\mathrm{test}} = \\hl{bias-squared}{teal}{\\underbrace{${cur.bias2.toFixed(3)}}_{\\mathrm{Bias}^2}} + \\hl{variance-scatter}{amber}{\\underbrace{${cur.variance.toFixed(3)}}_{\\mathrm{Var}}} + \\hl{irreducible-noise}{purple}{\\underbrace{${sig2.toFixed(3)}}_{\\sigma^2}} = ${cur.testMse.toFixed(3)} \\qquad (\\mathrm{Train} = ${cur.trainMse.toFixed(3)})`,
    );
  }

  bvuPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bvuPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      uState.d = Number(btn.dataset.d);
      slBvuD.value = String(uState.d);
      drawUCurve();
    });
  });
  btnBvuReseed.addEventListener('click', () => {
    uSeed += 19;
    rebuildWorldNoise();
    drawUCurve();
  });
  slBvuD.addEventListener('input', () => {
    uState.d = Number(slBvuD.value);
    bvuPresetBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.d) === uState.d ? 'true' : 'false'));
    drawUCurve();
  });
  slBvuSig.addEventListener('input', () => {
    uState.sig = Number(slBvuSig.value);
    drawUCurve();
  });
  slBvuN.addEventListener('input', () => {
    uState.n = Number(slBvuN.value);
    drawUCurve();
  });

  // =========================================================================
  // Stage 03 — MacKay's Bayesian Occam's Razor & Exact Model Evidence
  // =========================================================================
  const occCanvas = q<HTMLCanvasElement>('#canvas-bv-occam');
  const bvoPresetBtns = qa<HTMLButtonElement>('.bvo-preset');
  const slBvoDobs = q<HTMLInputElement>('#sl-bvo-dobs');
  const slBvoTau = q<HTMLInputElement>('#sl-bvo-tau');
  const valBvoDobs = q<HTMLElement>('#val-bvo-dobs');
  const valBvoTau = q<HTMLElement>('#val-bvo-tau');
  const bvoReadout = q<HTMLElement>('#bvo-readout');
  const bvoEq = q<HTMLElement>('#bvo-eq');

  const OCC_N = 14;
  const OCC_SIG = 0.35;
  const OCC_MAX_D = 8;
  const xOcc = linspace(-0.95, 0.95, OCC_N);
  const OCC_DATA: Record<string, number[]> = {
    linear: xOcc.map((x) => 0.9 * x + 0.3 * Math.cos(13 * x)),
    cubic: xOcc.map((x) => Math.sin(Math.PI * x) + 0.35 * Math.cos(13 * x)),
    high: xOcc.map((x) => Math.sin(2.2 * Math.PI * x) + 0.25 * Math.cos(13 * x)),
  };

  const occState = { preset: 'cubic', dObs: 0.45, tau: 1.4142 };
  let occLeftBox = { x: 0, y: 0, w: 1, h: 1, span: 3.6 };
  let draggingDobs = false;

  function drawOccam() {
    const rectW = Math.max(260, Math.floor(occCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(occCanvas, cssH);
    const { ctx, w, h } = fitCanvas(occCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 34;
    const padR = 16;
    const gap = stacked ? 42 : 44;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 224 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.47), h: h - 64 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 64 };

    // Left panel: MacKay Fig. 28.3 conceptual Occam curves (area = 1 each)
    const span = 3.6;
    occLeftBox = { ...lBox, span };
    const sSimple = 0.62;
    const sComplex = 1.65;
    const baseL = lBox.y + lBox.h - 24;
    const plotHL = lBox.h - 40;
    const maxP = normalPdf(0, 0, sSimple) * 1.12;
    const toLX = (xv: number) => lBox.x + ((xv + span) / (2 * span)) * lBox.w;
    const toLY = (pv: number) => baseL - (pv / maxP) * plotHL;

    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MacKay’s Occam Razor (Area = 1 each)', lBox.x, lBox.y - 10);

    const occHl =
      activeHl === 'marginal-evidence' || activeHl === 'occam-volume' || activeHl === 'prior-covariance'
        ? activeHl
        : null;

    // Crossover points where p(D | H1) == p(D | H2)
    const xCross = Math.sqrt((2 * Math.log(sComplex / sSimple)) / (1 / (sSimple * sSimple) - 1 / (sComplex * sComplex)));
    // Subtle shading for C1 (center: H1 wins) vs C2 (tails: H2 wins)
    ctx.fillStyle = rgba(T.teal, occHl === 'marginal-evidence' ? 0.13 : 0.06);
    ctx.fillRect(toLX(-xCross), lBox.y + 4, toLX(xCross) - toLX(-xCross), baseL - (lBox.y + 4));
    ctx.fillStyle = rgba(T.amber, occHl === 'prior-covariance' ? 0.14 : 0.05);
    ctx.fillRect(lBox.x + 1, lBox.y + 4, toLX(-xCross) - (lBox.x + 1), baseL - (lBox.y + 4));
    ctx.fillRect(toLX(xCross), lBox.y + 4, lBox.x + lBox.w - 1 - toLX(xCross), baseL - (lBox.y + 4));

    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = occHl === 'occam-volume' ? rgba(T.crimson, 0.78) : rgba(T.muted, 0.55);
    ctx.lineWidth = occHl === 'occam-volume' ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(toLX(-xCross), lBox.y + 26);
    ctx.lineTo(toLX(-xCross), baseL);
    ctx.moveTo(toLX(xCross), lBox.y + 26);
    ctx.lineTo(toLX(xCross), baseL);
    ctx.stroke();
    ctx.setLineDash([]);

    // Complex curve H2 (wide, shallow)
    ctx.beginPath();
    ctx.moveTo(toLX(-span), baseL);
    for (let i = 0; i <= 140; i++) {
      const xv = -span + (i / 140) * (2 * span);
      ctx.lineTo(toLX(xv), toLY(normalPdf(xv, 0, sComplex)));
    }
    ctx.lineTo(toLX(span), baseL);
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, occHl === 'prior-covariance' ? 0.36 : occHl === 'marginal-evidence' ? 0.07 : occHl === 'occam-volume' ? 0.12 : 0.22);
    ctx.fill();
    if (occHl === 'prior-covariance') {
      ctx.strokeStyle = rgba(T.amber, 0.25);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const xv = -span + (i / 140) * (2 * span);
        const px = toLX(xv);
        const py = toLY(normalPdf(xv, 0, sComplex));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, occHl === 'marginal-evidence' ? 0.35 : 0.95);
    ctx.lineWidth = occHl === 'prior-covariance' ? 3.0 : 2;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xv = -span + (i / 140) * (2 * span);
      const px = toLX(xv);
      const py = toLY(normalPdf(xv, 0, sComplex));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Simple curve H1 (tall, narrow)
    ctx.beginPath();
    ctx.moveTo(toLX(-span), baseL);
    for (let i = 0; i <= 140; i++) {
      const xv = -span + (i / 140) * (2 * span);
      ctx.lineTo(toLX(xv), toLY(normalPdf(xv, 0, sSimple)));
    }
    ctx.lineTo(toLX(span), baseL);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, occHl === 'marginal-evidence' ? 0.38 : occHl === 'prior-covariance' ? 0.08 : occHl === 'occam-volume' ? 0.12 : 0.25);
    ctx.fill();
    if (occHl === 'marginal-evidence') {
      ctx.strokeStyle = rgba(T.teal, 0.25);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const xv = -span + (i / 140) * (2 * span);
        const px = toLX(xv);
        const py = toLY(normalPdf(xv, 0, sSimple));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, occHl === 'prior-covariance' ? 0.35 : 0.98);
    ctx.lineWidth = occHl === 'marginal-evidence' ? 3.2 : 2.3;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xv = -span + (i / 140) * (2 * span);
      const px = toLX(xv);
      const py = toLY(normalPdf(xv, 0, sSimple));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Observed dataset marker D_obs
    const dObs = occState.dObs;
    const p1 = normalPdf(dObs, 0, sSimple);
    const p2 = normalPdf(dObs, 0, sComplex);
    const bfConceptual = p1 / Math.max(p2, 1e-12);
    const ox = toLX(dObs);

    if (occHl === 'occam-volume') {
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(ox, lBox.y + 8);
      ctx.lineTo(ox, baseL);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, occHl === 'occam-volume' ? 1.0 : occHl ? 0.45 : 0.85);
    ctx.lineWidth = occHl === 'occam-volume' ? 3.0 : 2;
    ctx.beginPath();
    ctx.moveTo(ox, lBox.y + 8);
    ctx.lineTo(ox, baseL);
    ctx.stroke();

    if (occHl === 'occam-volume') {
      ctx.strokeStyle = rgba(T.crimson, 0.95);
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(ox, toLY(p1));
      ctx.lineTo(ox, toLY(p2));
      ctx.stroke();
    }

    if (occHl === 'marginal-evidence') {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(ox, toLY(p1), 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, occHl === 'prior-covariance' ? 0.4 : 1);
    ctx.beginPath();
    ctx.arc(ox, toLY(p1), occHl === 'marginal-evidence' ? 5.6 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (occHl === 'prior-covariance') {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(ox, toLY(p2), 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, occHl === 'marginal-evidence' ? 0.4 : 1);
    ctx.beginPath();
    ctx.arc(ox, toLY(p2), occHl === 'prior-covariance' ? 5.6 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    const winLabel = bfConceptual >= 1
      ? `H₁ wins (BF ${bfConceptual.toFixed(1)}×)`
      : `H₂ wins (BF ${(1 / bfConceptual).toFixed(1)}×)`;
    drawTextPill(
      ctx,
      [{ text: winLabel, color: bfConceptual >= 1 ? rgba(T.teal, 1) : rgba(T.amber, 0.98) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Zone labels C1 / C2
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.teal, 0.95);
    ctx.fillText('C₁ (H₁)', toLX(0), baseL - 6);
    ctx.fillStyle = rgba(T.amber, 0.95);
    ctx.fillText('C₂ (H₂)', toLX(-(xCross + span) / 2), baseL - 6);
    ctx.fillText('C₂ (H₂)', toLX((xCross + span) / 2), baseL - 6);

    // Axis label left
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('All Possible Datasets D  (C₁ simple center · C₂ complex tails)', lBox.x + lBox.w / 2, baseL + 16);

    // Right panel: Exact Bayesian log-evidence vs OLS log-likelihood across M0..M8
    const yObs = OCC_DATA[occState.preset];
    const alpha = 1 / (occState.tau * occState.tau);
    const sig2 = OCC_SIG * OCC_SIG;
    const logEvs: number[] = [];
    const logLiks: number[] = [];

    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      const Phi = legendreBasis(xOcc, deg);
      const PhiT = transpose(Phi);
      // C = sig^2 I_n + (1/alpha) Phi Phi^T
      const PPt = matMul(Phi, PhiT);
      const C: number[][] = PPt.map((row, i) =>
        row.map((val, j) => val / alpha + (i === j ? sig2 : 0)),
      );
      const ld = spdLogDet(C);
      const invCy = solveLinear(C, yObs) ?? yObs.map(() => 0);
      let quad = 0;
      for (let i = 0; i < OCC_N; i++) quad += yObs[i] * invCy[i];
      logEvs.push(-0.5 * (OCC_N * Math.log(2 * Math.PI) + ld + quad));

      // OLS best-fit log-likelihood
      const gram = matMul(PhiT, Phi);
      const rhs = matVec(PhiT, yObs);
      const wOls = solveLinear(gram, rhs) ?? rhs.map(() => 0);
      const yHat = matVec(Phi, wOls);
      let rss = 0;
      for (let i = 0; i < OCC_N; i++) {
        const e = yObs[i] - yHat[i];
        rss += e * e;
      }
      logLiks.push(-0.5 * OCC_N * Math.log(2 * Math.PI * sig2) - 0.5 * (rss / sig2));
    }

    let bestDeg = 0;
    for (let d = 1; d <= OCC_MAX_D; d++) {
      if (logEvs[d] > logEvs[bestDeg]) bestDeg = d;
    }
    const maxEv = logEvs[bestDeg];
    const exps = logEvs.map((v) => Math.exp(v - maxEv));
    const sumExp = exps.reduce((a, b) => a + b, 0);
    const postBest = exps[bestDeg] / sumExp;
    const bfVsM8 = Math.exp(logEvs[bestDeg] - logEvs[OCC_MAX_D]);

    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Exact Log Evidence vs. Best-Fit Log-Lik', rBox.x, rBox.y - 10);

    const minY = Math.min(-36, ...logEvs) - 1.5;
    const maxY = Math.max(2.5, ...logLiks) + 2.5;
    const baseR = rBox.y + rBox.h - 26;
    const plotHR = rBox.h - 42;
    const padRX = 16;
    const toRX = (deg: number) => rBox.x + padRX + (deg / OCC_MAX_D) * (rBox.w - 2 * padRX);
    const toRY = (v: number) => baseR - ((clamp(v, minY, maxY) - minY) / (maxY - minY)) * plotHR;

    // Shaded Occam penalty gap between OLS log-lik and log evidence
    ctx.beginPath();
    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(logLiks[deg]);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let deg = OCC_MAX_D; deg >= 0; deg--) {
      ctx.lineTo(toRX(deg), toRY(logEvs[deg]));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(
      T.crimson,
      occHl === 'occam-volume' ? 0.3 : occHl === 'prior-covariance' ? 0.22 : occHl === 'marginal-evidence' ? 0.06 : 0.14,
    );
    ctx.fill();
    if (occHl === 'occam-volume') {
      ctx.strokeStyle = rgba(T.crimson, 0.72);
      ctx.lineWidth = 1.6;
      for (let deg = 0; deg <= OCC_MAX_D; deg++) {
        const px = toRX(deg);
        ctx.beginPath();
        ctx.moveTo(px, toRY(logLiks[deg]));
        ctx.lineTo(px, toRY(logEvs[deg]));
        ctx.stroke();
      }
      const x8 = toRX(OCC_MAX_D);
      ctx.strokeStyle = rgba(T.crimson, 0.98);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x8, toRY(logLiks[OCC_MAX_D]));
      ctx.lineTo(x8, toRY(logEvs[OCC_MAX_D]));
      ctx.stroke();
    }

    // OLS log-likelihood (dashed amber)
    if (occHl === 'prior-covariance') {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let deg = 0; deg <= OCC_MAX_D; deg++) {
        const px = toRX(deg);
        const py = toRY(logLiks[deg]);
        if (deg === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, occHl === 'marginal-evidence' ? 0.35 : occHl === 'occam-volume' ? 0.65 : 0.95);
    ctx.lineWidth = occHl === 'prior-covariance' ? 3.0 : 2;
    ctx.beginPath();
    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(logLiks[deg]);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Log Evidence (solid teal)
    if (occHl === 'marginal-evidence') {
      ctx.strokeStyle = rgba(T.teal, 0.26);
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let deg = 0; deg <= OCC_MAX_D; deg++) {
        const px = toRX(deg);
        const py = toRY(logEvs[deg]);
        if (deg === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, occHl === 'prior-covariance' ? 0.45 : occHl === 'occam-volume' ? 0.65 : 0.98);
    ctx.lineWidth = occHl === 'marginal-evidence' ? 3.2 : 2.5;
    ctx.beginPath();
    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      const px = toRX(deg);
      const py = toRY(logEvs[deg]);
      if (deg === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Data point dots
    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      const isWin = deg === bestDeg;
      if (isWin && occHl === 'marginal-evidence') {
        ctx.fillStyle = rgba(T.teal, 0.28);
        ctx.beginPath();
        ctx.arc(toRX(deg), toRY(logEvs[deg]), 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = isWin ? rgba(T.teal, 1) : rgba(T.bg, 1);
      ctx.strokeStyle = rgba(T.teal, occHl === 'prior-covariance' ? 0.45 : 1);
      ctx.lineWidth = isWin ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(toRX(deg), toRY(logEvs[deg]), isWin ? (occHl === 'marginal-evidence' ? 6.6 : 5.8) : 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const bfStr = bfVsM8 >= 1000 ? `${(bfVsM8 / 1000).toFixed(1)}k` : bfVsM8.toFixed(1);
    drawTextPill(
      ctx,
      [
        { text: `Winner: M_${bestDeg} (${(postBest * 100).toFixed(1)}%)`, color: rgba(T.teal, 1) },
        { text: `BF vs M₈: ${bfStr}×`, color: rgba(T.crimson, 0.95) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + rBox.h - 68,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let deg = 0; deg <= OCC_MAX_D; deg++) {
      ctx.fillText(`M${deg}`, toRX(deg), baseR + 15);
    }
    ctx.textAlign = 'right';
    for (const ty of [-30, -20, -10, 0]) {
      if (ty >= minY && ty <= maxY) ctx.fillText(`${ty}`, rBox.x - 5, toRY(ty) + 4);
    }

    valBvoDobs.textContent = dObs.toFixed(2);
    valBvoTau.textContent = occState.tau.toFixed(2);
    bvoReadout.textContent = `Winner M_${bestDeg}: logEv=${logEvs[bestDeg].toFixed(2)} (${(postBest * 100).toFixed(1)}%) · M_8 logEv=${logEvs[OCC_MAX_D].toFixed(2)} · BF=${bfStr}×`;
    bvoEq.innerHTML = renderInlineMath(
      `\\hl{marginal-evidence}{teal}{\\log p(\\mathbf{y} \\mid M_${bestDeg})} = ${logEvs[bestDeg].toFixed(2)} \\;>\\; \\hl{marginal-evidence}{teal}{\\log p(\\mathbf{y} \\mid M_8)} = ${logEvs[OCC_MAX_D].toFixed(2)}, \\qquad \\mathrm{BF}_{${bestDeg},8} = ${bfStr}`,
    );
  }

  function setDobsFromPointer(ev: PointerEvent) {
    const rect = occCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const vx = ((px - occLeftBox.x) / occLeftBox.w) * 2 * occLeftBox.span - occLeftBox.span;
    occState.dObs = clamp(Math.round(vx * 20) / 20, -3.5, 3.5);
    slBvoDobs.value = occState.dObs.toFixed(2);
    drawOccam();
  }

  const onOccDown = (ev: PointerEvent) => {
    const rect = occCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= occLeftBox.x &&
      px <= occLeftBox.x + occLeftBox.w &&
      py >= occLeftBox.y &&
      py <= occLeftBox.y + occLeftBox.h
    ) {
      draggingDobs = true;
      occCanvas.setPointerCapture(ev.pointerId);
      setDobsFromPointer(ev);
    }
  };
  const onOccMove = (ev: PointerEvent) => {
    if (draggingDobs) setDobsFromPointer(ev);
  };
  const onOccUp = () => {
    draggingDobs = false;
  };
  occCanvas.addEventListener('pointerdown', onOccDown);
  occCanvas.addEventListener('pointermove', onOccMove);
  occCanvas.addEventListener('pointerup', onOccUp);
  occCanvas.addEventListener('pointercancel', onOccUp);

  bvoPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      bvoPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      occState.preset = btn.dataset.preset ?? 'cubic';
      if (occState.preset === 'linear') occState.dObs = 0.15;
      else if (occState.preset === 'cubic') occState.dObs = 0.45;
      else occState.dObs = 2.05;
      slBvoDobs.value = occState.dObs.toFixed(2);
      drawOccam();
    });
  });
  slBvoDobs.addEventListener('input', () => {
    occState.dObs = Number(slBvoDobs.value);
    drawOccam();
  });
  slBvoTau.addEventListener('input', () => {
    occState.tau = Number(slBvoTau.value);
    drawOccam();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-bva-bias').style.background = rgba(T.teal, 0.88);
    q('#sw-bva-var').style.background = rgba(T.amber, 0.88);
    q('#sw-bva-noise').style.background = rgba(T.purple, 0.8);
    q('#sw-bva-mean').style.background = rgba(T.fg, 0.9);
    q('#sw-bvu-world').style.background = rgba(T.amber, 0.72);
    q('#sw-bvu-mean').style.background = rgba(T.teal, 0.85);
    q('#sw-bvu-noise').style.background = rgba(T.purple, 0.72);
    q('#sw-bvu-train').style.borderColor = rgba(T.blue, 0.92);
    q('#sw-bvo-simple').style.background = rgba(T.teal, 0.9);
    q('#sw-bvo-complex').style.background = rgba(T.amber, 0.9);
    q('#sw-bvo-gap').style.background = rgba(T.crimson, 0.45);
  }

  function redrawAll() {
    syncSwatches();
    drawArchery();
    drawUCurve();
    drawOccam();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });
  let lastW = Math.max(260, Math.floor(archCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([archCanvas, uCanvas, occCanvas], () => {
    const nextW = Math.max(260, Math.floor(archCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    archCanvas.removeEventListener('pointerdown', onArchDown);
    archCanvas.removeEventListener('pointermove', onArchMove);
    archCanvas.removeEventListener('pointerup', onArchUp);
    archCanvas.removeEventListener('pointercancel', onArchUp);
    occCanvas.removeEventListener('pointerdown', onOccDown);
    occCanvas.removeEventListener('pointermove', onOccMove);
    occCanvas.removeEventListener('pointerup', onOccUp);
    occCanvas.removeEventListener('pointercancel', onOccUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
