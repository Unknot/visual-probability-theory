import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'gp-mean': {
    label: 'GP Posterior Mean μ*(x)',
    tip: 'Smooth weighted average $K_*^\\top K_y^{-1}\\mathbf{y}$ through the pinned observations.',
    color: 'blue',
  },
  'gp-ribbon': {
    label: 'Uncertainty Ribbon ±2σ*(x)',
    tip: 'Posterior spread $\\sqrt{K_{**} - K_*^\\top K_y^{-1}K_*}$: pinches to $\\sigma_n$ near data and widens back to $\\sigma_f$ in gaps.',
    color: 'teal',
  },
  'gp-samples': {
    label: 'Posterior Sample Curves',
    tip: 'Correlated draws $f_* \\sim \\mathcal{N}(\\mu^*, \\Sigma^*)$ via Cholesky factorization $LL^\\top = \\Sigma^* + \\epsilon I$.',
    color: 'amber',
  },
  'cov-band': {
    label: 'Covariance Matrix Band K_ij',
    tip: 'Diagonal thickness reflects length-scale $\\ell$: wider bands link distant inputs and produce smoother functions.',
    color: 'teal',
  },
  'kernel-slice': {
    label: '1D Kernel Slice k(d, 0)',
    tip: 'Correlation versus lag $d = |x - x^\\prime|$; compare RBF smoothness, Mat&eacute;rn 3/2 cusp, and Periodic echoes.',
    color: 'amber',
  },
  'gp-lml': {
    label: 'Log Marginal Likelihood',
    tip: 'Exact Bayesian evidence $\\log p(\\mathbf{y} \\mid \\mathbf{x}, \\ell)$ peaking at the goldilocks length-scale $\\ell^*$.',
    color: 'teal',
  },
  'gp-fit-term': {
    label: 'Data Fit Term',
    tip: '$-\\tfrac{1}{2}\\mathbf{y}^\\top K_y^{-1}\\mathbf{y}$: plunges steeply once $\\ell$ is too stiff to follow the data.',
    color: 'blue',
  },
  'gp-occam-term': {
    label: 'Occam Complexity Term',
    tip: '$-\\tfrac{1}{2}\\log|K_y|$: rewards smoother, lower-volume covariance matrices (higher for larger $\\ell$) and penalizes jittery short-$\\ell$ flexibility.',
    color: 'crimson',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'gp-q1':
    'Conditioning pins the function height at every observed $x_i$, collapsing $\\sigma^*(x_i) \\to 0$ when $\\sigma_n \\to 0$, while unobserved regions revert smoothly to the prior width $\\pm 2\\sigma_f$.',
  'gp-q2':
    'With period $p = 2.0$ and $\\ell = 1.0$, $k_{\\mathrm{Per}}(1.0) = e^{-2\\sin^2(\\pi/2)} = e^{-2} \\approx 0.1353$, bouncing straight back to $1.0$ at $d = 2.0$.',
  'gp-q3':
    'The $-\\tfrac{1}{2}\\log|K_y|$ determinant term shrinks sharply at short $\\ell$ because a twitchy GP wastes prior mass over thousands of rough curves, letting $\\ell^* = 1.76$ win cleanly.',
};

type KernType = 'rbf' | 'matern' | 'periodic';

function kernelVal(x1: number, x2: number, kern: KernType, ell: number, sf: number, period = 2.0): number {
  const d = Math.abs(x1 - x2);
  const sf2 = sf * sf;
  if (kern === 'matern') {
    const r = (Math.sqrt(3) * d) / ell;
    return sf2 * (1 + r) * Math.exp(-r);
  }
  if (kern === 'periodic') {
    const s = Math.sin((Math.PI * d) / period);
    return sf2 * Math.exp((-2 * s * s) / (ell * ell));
  }
  return sf2 * Math.exp((-0.5 * d * d) / (ell * ell));
}

function choleskyDecomp(A: number[][]): number[][] {
  const n = A.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i][j];
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
      if (i === j) {
        L[i][j] = Math.sqrt(Math.max(sum, 1e-10));
      } else {
        L[i][j] = sum / L[j][j];
      }
    }
  }
  return L;
}

function solveLower(L: number[][], b: number[]): number[] {
  const n = b.length;
  const x = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let j = 0; j < i; j++) s -= L[i][j] * x[j];
    x[i] = s / L[i][i];
  }
  return x;
}

function solveUpper(U: number[][], b: number[]): number[] {
  const n = b.length;
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s -= U[i][j] * x[j];
    x[i] = s / U[i][i];
  }
  return x;
}

function transpose(M: number[][]): number[][] {
  const r = M.length;
  const c = M[0].length;
  const out: number[][] = Array.from({ length: c }, () => new Array(r).fill(0));
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) out[j][i] = M[i][j];
  return out;
}

function solveSpd(L: number[][], b: number[]): number[] {
  const z = solveLower(L, b);
  return solveUpper(transpose(L), z);
}

const WAVE_PTS: Array<{ x: number; y: number }> = [
  { x: -3.2, y: 0.18 },
  { x: -2.3, y: 0.72 },
  { x: -1.5, y: 0.96 },
  { x: -0.7, y: 0.52 },
  { x: 0.1, y: -0.15 },
  { x: 0.9, y: -0.84 },
  { x: 1.8, y: -0.92 },
  { x: 2.7, y: -0.25 },
  { x: 3.4, y: 0.56 },
];

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const u = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-gp-mean').style.background = rgba(T.blue, 0.95);
    q('#sw-gp-band').style.background = rgba(T.teal, 0.45);
    q('#sw-gp-samp').style.background = rgba(T.amber, 0.85);
    q('#sw-gpc-hi').style.background = rgba(T.teal, 0.9);
    q('#sw-gpc-sl').style.background = rgba(T.amber, 0.9);
    q('#sw-gpm-lml').style.background = rgba(T.teal, 0.95);
    q('#sw-gpm-fit').style.background = rgba(T.blue, 0.9);
    q('#sw-gpm-occ').style.background = rgba(T.crimson, 0.9);
  }

  // =========================================================================
  // Stage 01 — Click-to-Pin Gaussian Process Function Space
  // =========================================================================
  const fnCanvas = q<HTMLCanvasElement>('#canvas-gp-fn');
  const gpKernBtns = qa<HTMLButtonElement>('.gp-kern');
  const btnWave = q<HTMLButtonElement>('#btn-gp-wave');
  const btnResample = q<HTMLButtonElement>('#btn-gp-resample');
  const btnClear = q<HTMLButtonElement>('#btn-gp-clear');
  const slEll = q<HTMLInputElement>('#sl-gp-ell');
  const slSn = q<HTMLInputElement>('#sl-gp-sn');
  const slSf = q<HTMLInputElement>('#sl-gp-sf');
  const valEll = q('#val-gp-ell');
  const valSn = q('#val-gp-sn');
  const valSf = q('#val-gp-sf');
  const fnReadout = q('#gp-fn-readout');
  const fnEq = q('#gp-fn-eq');

  let fnKern: KernType = 'rbf';
  let fnEll = 1.1;
  let fnSn = 0.12;
  let fnSf = 1.0;
  let fnPts = WAVE_PTS.slice(0, 5).map((p) => ({ ...p }));
  let fnSeed = 101;
  let lastBox = { x: 40, y: 26, w: 400, h: 270 };
  const xMin = -4;
  const xMax = 4;
  const yMin = -2.2;
  const yMax = 2.2;
  const M_GRID = 56;
  const xsGrid = Array.from({ length: M_GRID }, (_, i) => xMin + (i / (M_GRID - 1)) * (xMax - xMin));

  function drawFn() {
    const cssH = 340;
    syncCanvasHeight(fnCanvas, cssH);
    const { ctx, w, h } = fitCanvas(fnCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlMean = activeHl === 'gp-mean';
    const hlBand = activeHl === 'gp-ribbon';
    const hlSamp = activeHl === 'gp-samples';

    const padL = 40;
    const padR = 18;
    const padT = 30;
    const padB = 30;
    lastBox = { x: padL, y: padT, w: w - padL - padR, h: h - padT - padB };
    const toX = (x: number) => lastBox.x + ((x - xMin) / (xMax - xMin)) * lastBox.w;
    const toY = (y: number) => lastBox.y + lastBox.h - ((y - yMin) / (yMax - yMin)) * lastBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      w < 460 ? 'Click to pin / remove dots' : 'Click anywhere to pin a dot (click near a dot to remove)',
      lastBox.x,
      lastBox.y - 22,
    );

    // Axes & zero line
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(lastBox.x, lastBox.y, lastBox.w, lastBox.h);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.beginPath();
    ctx.moveTo(lastBox.x, toY(0));
    ctx.lineTo(lastBox.x + lastBox.w, toY(0));
    ctx.stroke();
    ctx.restore();

    // Compute exact posterior mean & covariance on xsGrid
    const n = fnPts.length;
    let mu: number[] = new Array(M_GRID).fill(0);
    let postCov: number[][] = Array.from({ length: M_GRID }, (_, i) =>
      Array.from({ length: M_GRID }, (_, j) => kernelVal(xsGrid[i], xsGrid[j], fnKern, fnEll, fnSf) + (i === j ? 1e-4 : 0)),
    );

    if (n > 0) {
      const Ky: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) =>
          kernelVal(fnPts[i].x, fnPts[j].x, fnKern, fnEll, fnSf) + (i === j ? fnSn * fnSn + 1e-5 : 0),
        ),
      );
      const Ly = choleskyDecomp(Ky);
      const yVec = fnPts.map((p) => p.y);
      const alpha = solveSpd(Ly, yVec);

      // Ks columns (n x M)
      const Ks: number[][] = Array.from({ length: M_GRID }, (_, m) =>
        fnPts.map((p) => kernelVal(p.x, xsGrid[m], fnKern, fnEll, fnSf)),
      );
      const V: number[][] = Ks.map((col) => solveLower(Ly, col)); // M x n
      mu = Ks.map((col) => col.reduce((s, v, i) => s + v * alpha[i], 0));
      postCov = Array.from({ length: M_GRID }, (_, i) =>
        Array.from({ length: M_GRID }, (_, j) => {
          let dot = 0;
          for (let k = 0; k < n; k++) dot += V[i][k] * V[j][k];
          return kernelVal(xsGrid[i], xsGrid[j], fnKern, fnEll, fnSf) - dot + (i === j ? 1e-4 : 0);
        }),
      );
    }

    const sd = postCov.map((row, i) => Math.sqrt(Math.max(0, row[i])));
    const Lpost = choleskyDecomp(postCov);

    // Shaded ±2σ ribbon
    ctx.beginPath();
    for (let i = 0; i < M_GRID; i++) {
      const px = toX(xsGrid[i]);
      const py = toY(clamp(mu[i] + 2 * sd[i], yMin, yMax));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = M_GRID - 1; i >= 0; i--) {
      ctx.lineTo(toX(xsGrid[i]), toY(clamp(mu[i] - 2 * sd[i], yMin, yMax)));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlBand ? 0.36 : 0.17);
    ctx.fill();

    // 5 correlated posterior sample draws
    const rng = createSeededRng(fnSeed);
    const drawColors: RGB[] = [T.amber, T.purple, T.crimson, T.gold, T.teal];
    ctx.save();
    ctx.beginPath();
    ctx.rect(lastBox.x, lastBox.y, lastBox.w, lastBox.h);
    ctx.clip();
    for (let s = 0; s < 5; s++) {
      const z = Array.from({ length: M_GRID }, () => standardNormalSample(rng));
      ctx.beginPath();
      for (let i = 0; i < M_GRID; i++) {
        let sum = mu[i];
        for (let j = 0; j <= i; j++) sum += Lpost[i][j] * z[j];
        const px = toX(xsGrid[i]);
        const py = toY(sum);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(drawColors[s % drawColors.length], hlSamp ? 0.92 : hlMean || hlBand ? 0.25 : 0.56);
      ctx.lineWidth = hlSamp ? 2.2 : 1.4;
      ctx.stroke();
    }

    // Posterior mean curve
    ctx.beginPath();
    for (let i = 0; i < M_GRID; i++) {
      const px = toX(xsGrid[i]);
      const py = toY(mu[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, hlSamp || hlBand ? 0.5 : 0.98);
    ctx.lineWidth = hlMean ? 3.8 : 2.6;
    ctx.stroke();
    ctx.restore();

    // Pinned observation dots
    for (const p of fnPts) {
      const px = toX(p.x);
      const py = toY(p.y);
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Ticks
    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toX(xt), lastBox.y + lastBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-2, -1, 0, 1, 2].forEach((yt) => ctx.fillText(String(yt), lastBox.x - 6, toY(yt)));

    const avgSd = sd.reduce((a, b) => a + b, 0) / sd.length;
    valEll.textContent = `ℓ = ${fnEll.toFixed(2)}`;
    valSn.innerHTML = `σ<sub>n</sub> = ${fnSn.toFixed(2)}`;
    valSf.innerHTML = `σ<sub>f</sub> = ${fnSf.toFixed(2)}`;
    fnReadout.textContent = `${n} pinned point${n === 1 ? '' : 's'} | kernel = ${fnKern} | avg σ*(x) = ${avgSd.toFixed(3)}`;
    fnEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Posterior</span>` +
      renderInlineMath(
        `n=${n}, \\; \\ell=${fnEll.toFixed(2)}, \\; \\hl{gp-ribbon}{teal}{\\overline{\\sigma^*}=${avgSd.toFixed(2)}}, \\; \\hl{gp-mean}{blue}{\\mu^*(0)=${mu[Math.floor(M_GRID / 2)].toFixed(2)}}`,
        false,
      ) +
      `</div>`;
  }

  fnCanvas.style.cursor = 'crosshair';
  fnCanvas.addEventListener('click', (ev) => {
    const rect = fnCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px < lastBox.x || px > lastBox.x + lastBox.w || py < lastBox.y || py > lastBox.y + lastBox.h) return;
    const x = xMin + ((px - lastBox.x) / lastBox.w) * (xMax - xMin);
    const y = yMax - ((py - lastBox.y) / lastBox.h) * (yMax - yMin);
    const hitIdx = fnPts.findIndex(
      (p) => Math.hypot(((p.x - x) / (xMax - xMin)) * lastBox.w, ((p.y - y) / (yMax - yMin)) * lastBox.h) < 14,
    );
    if (hitIdx >= 0) {
      fnPts.splice(hitIdx, 1);
    } else if (fnPts.length < 18) {
      fnPts.push({ x: clamp(x, xMin + 0.1, xMax - 0.1), y: clamp(y, yMin + 0.1, yMax - 0.1) });
    }
    drawFn();
  });

  gpKernBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      fnKern = (btn.dataset.kern as KernType) ?? 'rbf';
      gpKernBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawFn();
    });
  });
  btnWave.addEventListener('click', () => {
    fnPts = WAVE_PTS.slice(0, 7).map((p) => ({ ...p }));
    drawFn();
  });
  btnResample.addEventListener('click', () => {
    fnSeed += 17;
    drawFn();
  });
  btnClear.addEventListener('click', () => {
    fnPts = [];
    drawFn();
  });
  [slEll, slSn, slSf].forEach((sl) => {
    sl.addEventListener('input', () => {
      fnEll = Number(slEll.value);
      fnSn = Number(slSn.value);
      fnSf = Number(slSf.value);
      drawFn();
    });
  });

  // =========================================================================
  // Stage 02 — Synchronized Covariance Matrix Heatmap & 1D Kernel Slice
  // =========================================================================
  const covCanvas = q<HTMLCanvasElement>('#canvas-gp-cov');
  const gpcKernBtns = qa<HTMLButtonElement>('.gpc-kern');
  const slGpcEll = q<HTMLInputElement>('#sl-gpc-ell');
  const slGpcPer = q<HTMLInputElement>('#sl-gpc-per');
  const valGpcEll = q('#val-gpc-ell');
  const valGpcPer = q('#val-gpc-per');
  const gpcReadout = q('#gpc-readout');
  const gpcEq = q('#gpc-eq');

  let gpcKern: KernType = 'rbf';
  let gpcEll = 1.0;
  let gpcPer = 2.0;
  let hoverCell: { i: number; j: number } | null = null;
  let heatBox = { x: 0, y: 0, size: 180 };
  const N_COV = 24;
  const covXs = Array.from({ length: N_COV }, (_, i) => -3 + (i / (N_COV - 1)) * 6);

  function drawCov() {
    const rectW = Math.max(260, Math.floor(covCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 330;
    syncCanvasHeight(covCanvas, cssH);
    const { ctx, w, h } = fitCanvas(covCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlBand = activeHl === 'cov-band';
    const hlSlice = activeHl === 'kernel-slice';

    const padL = 24;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 40) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 195 + 52, w: w - padL - padR, h: h - (padT + 195 + 52) - padB }
      : { x: lBox.x + lBox.w + 40, y: padT, w: w - (lBox.x + lBox.w + 40) - padR, h: h - padT - padB };

    // Left: heatmap
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Covariance Matrix K(xᵢ, xⱼ)  (hover!)', lBox.x, lBox.y - 22);

    const sq = Math.min(lBox.w, lBox.h - 12);
    const hx = lBox.x + (lBox.w - sq) / 2;
    const hy = lBox.y + 2;
    heatBox = { x: hx, y: hy, size: sq };
    const cell = sq / N_COV;

    for (let i = 0; i < N_COV; i++) {
      for (let j = 0; j < N_COV; j++) {
        const kv = kernelVal(covXs[i], covXs[j], gpcKern, gpcEll, 1.0, gpcPer);
        const col = lerpRgb(T.surface, hlBand ? T.teal : T.blue, kv);
        ctx.fillStyle = rgba(col, 1);
        ctx.fillRect(hx + j * cell, hy + i * cell, cell + 0.5, cell + 0.5);
      }
    }
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(hx, hy, sq, sq);

    if (hoverCell) {
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(hx + hoverCell.j * cell, hy + hoverCell.i * cell, cell, cell);
    }

    // Right: 1D kernel slice k(d, 0) vs RBF reference
    const pL = 32;
    const toRX = (d: number) => rBox.x + pL + (d / 4.0) * (rBox.w - pL - 10);
    const toRY = (k: number) => rBox.y + rBox.h - 22 - k * (rBox.h - 32);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Correlation Decay Slice k(d, 0)', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    ctx.lineTo(toRX(0), toRY(0));
    ctx.lineTo(toRX(4), toRY(0));
    ctx.stroke();

    // Dashed RBF reference
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const d = (i / 80) * 4.0;
      const kv = kernelVal(d, 0, 'rbf', gpcEll, 1.0, gpcPer);
      if (i === 0) ctx.moveTo(toRX(d), toRY(kv));
      else ctx.lineTo(toRX(d), toRY(kv));
    }
    ctx.strokeStyle = rgba(T.blue, 0.65);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // Active kernel curve
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const d = (i / 100) * 4.0;
      const kv = kernelVal(d, 0, gpcKern, gpcEll, 1.0, gpcPer);
      if (i === 0) ctx.moveTo(toRX(d), toRY(kv));
      else ctx.lineTo(toRX(d), toRY(kv));
    }
    ctx.strokeStyle = rgba(T.amber, 0.98);
    ctx.lineWidth = hlSlice ? 3.4 : 2.5;
    ctx.stroke();

    const kAt1 = kernelVal(1.0, 0, gpcKern, gpcEll, 1.0, gpcPer);
    ctx.beginPath();
    ctx.arc(toRX(1.0), toRY(kAt1), 5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fill();

    if (hoverCell) {
      const hd = clamp(Math.abs(covXs[hoverCell.i] - covXs[hoverCell.j]), 0, 4);
      const hk = kernelVal(hd, 0, gpcKern, gpcEll, 1.0, gpcPer);
      ctx.beginPath();
      ctx.arc(toRX(hd), toRY(hk), 5.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fill();
    }

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 1, 2, 3, 4].forEach((dt) => ctx.fillText(String(dt), toRX(dt), toRY(0) + 6));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.5, 1.0].forEach((kt) => ctx.fillText(kt.toFixed(1), toRX(0) - 6, toRY(kt)));

    valGpcEll.textContent = `ℓ = ${gpcEll.toFixed(2)}`;
    valGpcPer.textContent = `p = ${gpcPer.toFixed(1)}`;
    const dHover = hoverCell ? Math.abs(covXs[hoverCell.i] - covXs[hoverCell.j]) : 1.0;
    const kHover = kernelVal(dHover, 0, gpcKern, gpcEll, 1.0, gpcPer);
    gpcReadout.textContent = `kernel = ${gpcKern} | lag d = ${dHover.toFixed(2)} → k(d) = ${kHover.toFixed(4)}`;
    gpcEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Kernel</span>` +
      renderInlineMath(
        `\\hl{cov-band}{teal}{\\ell=${gpcEll.toFixed(2)}}, \\; \\hl{kernel-slice}{amber}{k(1)=${kAt1.toFixed(3)}} \\; (\\text{RBF: }${kernelVal(1.0, 0, 'rbf', gpcEll, 1.0).toFixed(3)})`,
        false,
      ) +
      `</div>`;
  }

  covCanvas.addEventListener('pointermove', (ev) => {
    const rect = covCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= heatBox.x &&
      px < heatBox.x + heatBox.size &&
      py >= heatBox.y &&
      py < heatBox.y + heatBox.size
    ) {
      const j = clamp(Math.floor(((px - heatBox.x) / heatBox.size) * N_COV), 0, N_COV - 1);
      const i = clamp(Math.floor(((py - heatBox.y) / heatBox.size) * N_COV), 0, N_COV - 1);
      hoverCell = { i, j };
      drawCov();
    } else if (hoverCell) {
      hoverCell = null;
      drawCov();
    }
  });
  covCanvas.addEventListener('pointerleave', () => {
    if (hoverCell) {
      hoverCell = null;
      drawCov();
    }
  });

  gpcKernBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      gpcKern = (btn.dataset.kern as KernType) ?? 'rbf';
      gpcKernBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawCov();
    });
  });
  [slGpcEll, slGpcPer].forEach((sl) => {
    sl.addEventListener('input', () => {
      gpcEll = Number(slGpcEll.value);
      gpcPer = Number(slGpcPer.value);
      drawCov();
    });
  });

  // =========================================================================
  // Stage 03 — Marginal Likelihood Hyperparameter Tuning
  // =========================================================================
  const mllCanvas = q<HTMLCanvasElement>('#canvas-gp-mll');
  const gpmPresetBtns = qa<HTMLButtonElement>('.gpm-preset');
  const slGpmEll = q<HTMLInputElement>('#sl-gpm-ell');
  const valGpmEll = q('#val-gpm-ell');
  const gpmReadout = q('#gpm-readout');
  const gpmEq = q('#gpm-eq');

  let gpmEll = 1.76;
  const MLL_SN = 0.12;

  function evalLml(ell: number) {
    const n = WAVE_PTS.length;
    const K: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        kernelVal(WAVE_PTS[i].x, WAVE_PTS[j].x, 'rbf', ell, 1.0) + (i === j ? MLL_SN * MLL_SN : 0),
      ),
    );
    const L = choleskyDecomp(K);
    const yVec = WAVE_PTS.map((p) => p.y);
    const alpha = solveSpd(L, yVec);
    let yAlpha = 0;
    let logDet = 0;
    for (let i = 0; i < n; i++) {
      yAlpha += yVec[i] * alpha[i];
      logDet += 2 * Math.log(L[i][i]);
    }
    const fit = -0.5 * yAlpha;
    const comp = -0.5 * logDet;
    const lml = fit + comp - 0.5 * n * Math.log(2 * Math.PI);
    return { fit, comp, lml, L, alpha };
  }

  function drawMll() {
    const rectW = Math.max(260, Math.floor(mllCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 335;
    syncCanvasHeight(mllCanvas, cssH);
    const { ctx, w, h } = fitCanvas(mllCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlLml = activeHl === 'gp-lml';
    const hlFit = activeHl === 'gp-fit-term';
    const hlOcc = activeHl === 'gp-occam-term';

    const padL = 38;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 175 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 38) * 0.54), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 175 + 52, w: w - padL - padR, h: h - (padT + 175 + 52) - padB }
      : { x: lBox.x + lBox.w + 38, y: padT, w: w - (lBox.x + lBox.w + 38) - padR, h: h - padT - padB };

    // Sweep curve
    const eMin = 0.25;
    const eMax = 3.0;
    const S = 56;
    const es: number[] = [];
    const lmls: number[] = [];
    const fits: number[] = [];
    const comps: number[] = [];
    let bestE = 1.76;
    let bestL = -Infinity;
    for (let i = 0; i < S; i++) {
      const e = eMin + (i / (S - 1)) * (eMax - eMin);
      const r = evalLml(e);
      es.push(e);
      lmls.push(r.lml);
      fits.push(r.fit);
      comps.push(r.comp);
      if (r.lml > bestL) {
        bestL = r.lml;
        bestE = e;
      }
    }

    const yLo = -20;
    const yHi = 13;
    const toLX = (e: number) => lBox.x + ((e - eMin) / (eMax - eMin)) * lBox.w;
    const toLY = (v: number) => lBox.y + lBox.h - ((clamp(v, yLo, yHi) - yLo) / (yHi - yLo)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Evidence Decomposition vs. Length-Scale ℓ', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.moveTo(lBox.x, lBox.y);
    ctx.lineTo(lBox.x, lBox.y + lBox.h);
    ctx.stroke();

    const drawCurve = (vals: number[], col: RGB, lw: number, dim: boolean) => {
      ctx.beginPath();
      vals.forEach((v, i) => {
        if (i === 0) ctx.moveTo(toLX(es[i]), toLY(v));
        else ctx.lineTo(toLX(es[i]), toLY(v));
      });
      ctx.strokeStyle = rgba(col, dim ? 0.3 : 0.96);
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    drawCurve(fits, T.blue, hlFit ? 3.2 : 1.9, hlLml || hlOcc);
    drawCurve(comps, T.crimson, hlOcc ? 3.2 : 1.9, hlLml || hlFit);
    drawCurve(lmls, T.teal, hlLml ? 3.6 : 2.7, hlFit || hlOcc);

    // Optimal vertical tick
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.amber, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toLX(bestE), lBox.y);
    ctx.lineTo(toLX(bestE), lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    // Active vertical marker
    const cur = evalLml(gpmEll);
    ctx.strokeStyle = rgba(T.fg, 0.55);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(toLX(gpmEll), lBox.y);
    ctx.lineTo(toLX(gpmEll), lBox.y + lBox.h);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(toLX(gpmEll), toLY(cur.lml), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0.5, 1.0, 1.76, 2.5, 3.0].forEach((et) => ctx.fillText(et.toFixed(1), toLX(et), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-20, -10, 0, 5, 10].forEach((vt) => ctx.fillText(String(vt), lBox.x - 6, toLY(vt)));

    // Right: mini posterior at active gpmEll
    const toRX = (x: number) => rBox.x + ((x + 4) / 8) * rBox.w;
    const toRY = (y: number) => rBox.y + rBox.h - ((y + 1.6) / 3.2) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const tag = gpmEll < 0.7 ? 'Overfit' : gpmEll > 2.3 ? 'Underfit' : 'Near Optimal';
    ctx.fillText(`Fit at ℓ = ${gpmEll.toFixed(2)} (${tag})`, rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    const MG = 44;
    const gx = Array.from({ length: MG }, (_, i) => -3.8 + (i / (MG - 1)) * 7.6);
    const muG: number[] = [];
    const sdG: number[] = [];
    for (let m = 0; m < MG; m++) {
      const ks = WAVE_PTS.map((p) => kernelVal(p.x, gx[m], 'rbf', gpmEll, 1.0));
      muG.push(ks.reduce((s, v, i) => s + v * cur.alpha[i], 0));
      const v = solveLower(cur.L, ks);
      const vn = v.reduce((s, a) => s + a * a, 0);
      sdG.push(Math.sqrt(Math.max(0, 1.0 - vn)));
    }

    ctx.beginPath();
    for (let m = 0; m < MG; m++) {
      const px = toRX(gx[m]);
      const py = toRY(clamp(muG[m] + 2 * sdG[m], -1.6, 1.6));
      if (m === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let m = MG - 1; m >= 0; m--) ctx.lineTo(toRX(gx[m]), toRY(clamp(muG[m] - 2 * sdG[m], -1.6, 1.6)));
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, 0.2);
    ctx.fill();

    ctx.beginPath();
    for (let m = 0; m < MG; m++) {
      const px = toRX(gx[m]);
      const py = toRY(clamp(muG[m], -1.6, 1.6));
      if (m === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, 0.96);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (const p of WAVE_PTS) {
      ctx.beginPath();
      ctx.arc(toRX(p.x), toRY(p.y), 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.fill();
    }

    valGpmEll.textContent = `ℓ = ${gpmEll.toFixed(2)}`;
    gpmReadout.textContent = `fit = ${cur.fit.toFixed(3)} | comp = ${cur.comp >= 0 ? '+' : ''}${cur.comp.toFixed(3)} | log p(y|ℓ) = ${cur.lml.toFixed(3)}`;
    gpmEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Evidence</span>` +
      renderInlineMath(
        `\\hl{gp-fit-term}{blue}{${cur.fit.toFixed(2)}} + \\hl{gp-occam-term}{crimson}{(${cur.comp >= 0 ? '+' : ''}${cur.comp.toFixed(2)})} - 8.27 = \\hl{gp-lml}{teal}{${cur.lml.toFixed(2)}}`,
        false,
      ) +
      `</div>`;
  }

  gpmPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      gpmEll = Number(btn.dataset.ell ?? '1.76');
      slGpmEll.value = String(gpmEll);
      gpmPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawMll();
    });
  });
  slGpmEll.addEventListener('input', () => {
    gpmEll = Number(slGpmEll.value);
    gpmPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawMll();
  });

  function drawAll() {
    drawFn();
    drawCov();
    drawMll();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([fnCanvas, covCanvas, mllCanvas], drawAll);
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
