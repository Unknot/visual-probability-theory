import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import { wireCodeDrawers, wireMathHighlights, wireQuizCards, type MathHighlightDef } from '../../../src/components/VizStage';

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

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  headLen = 8,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * (headLen * 0.45), y2 - uy * (headLen * 0.45));
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * headLen + uy * (headLen * 0.46), y2 - uy * headLen - ux * (headLen * 0.46));
  ctx.lineTo(x2 - ux * headLen - uy * (headLen * 0.46), y2 - uy * headLen + ux * (headLen * 0.46));
  ctx.closePath();
  ctx.fill();
}

interface SampleStats {
  mx: number;
  my: number;
  cov: number;
  varX: number;
  varY: number;
  sdX: number;
  sdY: number;
  r: number;
  posSum: number;
  negSum: number;
  slope: number;
}

function computeStats(xs: number[], ys: number[]): SampleStats {
  const n = xs.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;

  let covSum = 0;
  let vxSum = 0;
  let vySum = 0;
  let posSum = 0;
  let negSum = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    const prod = dx * dy;
    covSum += prod;
    if (prod >= 0) posSum += prod;
    else negSum += -prod;
    vxSum += dx * dx;
    vySum += dy * dy;
  }
  const cov = covSum / n;
  const varX = vxSum / n;
  const varY = vySum / n;
  const sdX = Math.sqrt(Math.max(1e-12, varX));
  const sdY = Math.sqrt(Math.max(1e-12, varY));
  const r = clamp(cov / (sdX * sdY), -1, 1);
  const slope = varX > 1e-12 ? cov / varX : 0;
  return { mx, my, cov, varX, varY, sdX, sdY, r, posSum: posSum / n, negSum: negSum / n, slope };
}

function computeDiscreteMI(
  xs: number[],
  ys: number[],
  k = 6,
): {
  joint: number[][];
  px: number[];
  py: number[];
  mi: number;
  hx: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
} {
  const n = xs.length;
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let i = 0; i < n; i++) {
    if (xs[i] < xMin) xMin = xs[i];
    if (xs[i] > xMax) xMax = xs[i];
    if (ys[i] < yMin) yMin = ys[i];
    if (ys[i] > yMax) yMax = ys[i];
  }
  const xSpan = Math.max(1e-6, xMax - xMin);
  const ySpan = Math.max(1e-6, yMax - yMin);

  const joint: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  for (let i = 0; i < n; i++) {
    const bx = Math.min(k - 1, Math.max(0, Math.floor(((xs[i] - xMin) / xSpan) * k)));
    const by = Math.min(k - 1, Math.max(0, Math.floor(((ys[i] - yMin) / ySpan) * k)));
    joint[bx][by] += 1 / n;
  }

  const px = new Array<number>(k).fill(0);
  const py = new Array<number>(k).fill(0);
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      px[i] += joint[i][j];
      py[j] += joint[i][j];
    }
  }

  let mi = 0;
  let hx = 0;
  for (let i = 0; i < k; i++) {
    if (px[i] > 0) hx -= px[i] * Math.log2(px[i]);
    for (let j = 0; j < k; j++) {
      const p = joint[i][j];
      const prod = px[i] * py[j];
      if (p > 0 && prod > 0) {
        mi += p * Math.log2(p / prod);
      }
    }
  }
  return { joint, px, py, mi: Math.max(0, mi), hx: Math.max(1e-6, hx), xMin, xMax, yMin, yMax };
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'cov-q1':
    'Scaling $X \\mapsto 2.5\\,X$ widens every signed corner rectangle by $2.5\\times$, so $\\widehat{\\mathrm{Cov}}(X, Y)$ multiplies by $2.5$. Because $\\widehat{\\mathrm{Var}}(X)$ grows by $2.5^2 = 6.25$, the OLS slope $\\beta_1 = \\widehat{\\mathrm{Cov}}(X, Y) / \\widehat{\\mathrm{Var}}(X)$ divides by $2.5$. Pearson $r = \\cos\\theta$ divides out both standard deviations and stays identically unchanged.',
  'cov-q2':
    'Covariance averages the signed areas $(x_i - \\bar{x})(y_i - \\bar{y})$. A point sitting far from the centroid contributes quadratically larger area than points near the middle, hijacking both the net rectangle sum and the angle $\\theta$ between centered data vectors in $\\mathbb{R}^n$.',
  'cov-q3':
    'On a unit circle $X^2 + Y^2 = 1$, positive and negative corner rectangles cancel by symmetry, giving $r \\approx 0$ and a flat regression line. Discrete Mutual Information $I(X; Y) = D_{\\mathrm{KL}}(P_{XY} \\parallel P_X P_Y)$ measures how sharply the binned joint distribution departs from the independence product $p_{i\\cdot}\\,p_{\\cdot j}$, cleanly detecting the circular structure in bits.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'signed-area': {
    label: 'Signed corner area',
    color: 'teal',
    tip: 'Each point forms a rectangle from the centroid $(\\mu_X, \\mu_Y)$: matching signs add teal area, while opposing signs subtract amber area; outliers dominate quadratically.',
  },
  'unit-scale': {
    label: 'Unit-canceling spreads',
    color: 'blue',
    tip: 'Dividing by both spreads cancels measurement units: stretching $X$ multiplies $\\mathrm{Cov}(X, Y)$ and $\\mathrm{SD}(X)$ equally, keeping Pearson $r$ frozen.',
  },
  'cos-angle': {
    label: 'Cosine of vector angle',
    color: 'amber',
    tip: 'Correlation ignores both arrow lengths and measures pure alignment: $0^\\circ$ yields $r = +1$, $90^\\circ$ yields $r = 0$, and $180^\\circ$ yields $r = -1$.',
  },
  'shadow-proj': {
    label: 'Orthogonal shadow projection',
    color: 'teal',
    tip: 'The orthogonal shadow $\\hat{\\mathbf{y}}$ onto $\\tilde{\\mathbf{x}}$ captures the explained variance: by Pythagoras, its squared length equals $r^2 = \\cos^2\\theta$ of $\\|\\tilde{\\mathbf{y}}\\|^2$.',
  },
  'resid-orth': {
    label: 'Perpendicular residual energy',
    color: 'crimson',
    tip: 'The leftover residual $\\mathbf{e}$ stands perpendicular to the shadow, carrying the unexplained variance fraction $(1 - r^2)\\|\\tilde{\\mathbf{y}}\\|^2$ visible as vertical scatter stems.',
  },
  'mutual-info': {
    label: 'Mutual information (bits)',
    color: 'teal',
    tip: 'Discrete $D_{\\mathrm{KL}}$ averages log-lift across all $6 \\times 6$ bins in bits, exposing curved or circular dependence even when Pearson $r$ vanishes.',
  },
  'indep-product': {
    label: 'Independence product baseline',
    color: 'blue',
    tip: 'The independence baseline multiplies marginal probabilities from the top and right bars; cells matching $p_{i\\cdot}\\,p_{\\cdot j}$ contribute zero log-lift and zero bits.',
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
  // Stage 01 — Signed Corner Rectangles & Draggable Outlier Hijack
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-cov-rect');
  const cov1PresetBtns = qa<HTMLButtonElement>('.cov1-preset');
  const btnCov1Reset = q<HTMLButtonElement>('#btn-cov1-reset');
  const slCov1Rho = q<HTMLInputElement>('#sl-cov1-rho');
  const slCov1Sx = q<HTMLInputElement>('#sl-cov1-sx');
  const valCov1Rho = q<HTMLElement>('#val-cov1-rho');
  const valCov1Sx = q<HTMLElement>('#val-cov1-sx');
  const cov1Readout = q<HTMLElement>('#cov1-readout');
  const cov1Eq = q<HTMLElement>('#cov1-eq');

  // Fixed standardized base draws (z1, z2) so dragging rho morphs smoothly
  const S1_N = 26;
  const s1Rng = createSeededRng(4201);
  const s1Z1: number[] = [];
  const s1Z2: number[] = [];
  for (let i = 0; i < S1_N; i++) {
    s1Z1.push(clamp(standardNormalSample(s1Rng), -1.85, 1.85));
    s1Z2.push(clamp(standardNormalSample(s1Rng), -1.85, 1.85));
  }
  // Center and normalize base orthogonal components cleanly
  const meanZ1 = s1Z1.reduce((a, b) => a + b, 0) / S1_N;
  const meanZ2 = s1Z2.reduce((a, b) => a + b, 0) / S1_N;
  for (let i = 0; i < S1_N; i++) {
    s1Z1[i] -= meanZ1;
    s1Z2[i] -= meanZ2;
  }
  // Gram-Schmidt z2 orthogonal to z1 so base correlation is exactly 0
  const dot12 = s1Z1.reduce((a, v, i) => a + v * s1Z2[i], 0);
  const dot11 = s1Z1.reduce((a, v) => a + v * v, 0);
  for (let i = 0; i < S1_N; i++) s1Z2[i] -= (dot12 / dot11) * s1Z1[i];
  const sd1 = Math.sqrt(s1Z1.reduce((a, v) => a + v * v, 0) / S1_N);
  const sd2 = Math.sqrt(s1Z2.reduce((a, v) => a + v * v, 0) / S1_N);
  for (let i = 0; i < S1_N; i++) {
    s1Z1[i] /= sd1;
    s1Z2[i] /= sd2;
  }

  interface S1PresetCfg {
    rho: number;
    sx: number;
    dragX: number; // in unscaled base X coordinates
    dragY: number;
    label: string;
  }

  const S1_PRESETS: Record<string, S1PresetCfg> = {
    pos: { rho: 0.85, sx: 1.0, dragX: 1.4, dragY: 1.25, label: 'Strong Positive' },
    neg: { rho: -0.8, sx: 1.0, dragX: 1.3, dragY: -1.15, label: 'Negative Tilt' },
    uncorr: { rho: 0.0, sx: 1.0, dragX: 0.9, dragY: 0.55, label: 'Uncorrelated Cloud' },
    outlier: { rho: 0.0, sx: 1.0, dragX: 3.3, dragY: 2.9, label: 'Outlier Hijack' },
  };

  const s1State = {
    preset: 'pos',
    rho: 0.85,
    sx: 1.0,
    dragX: 1.4,
    dragY: 1.25,
    dragging: false,
  };

  // Cached transform for pointer hit-testing on Stage 01 left scatter box
  let s1Geom = {
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    cx: 0,
    cy: 0,
    unitX: 1,
    unitY: 1,
  };

  function getS1Points() {
    const { rho, sx, dragX, dragY } = s1State;
    const orth = Math.sqrt(Math.max(0, 1 - rho * rho));
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < S1_N; i++) {
      xs.push(s1Z1[i] * sx);
      ys.push(rho * s1Z1[i] + orth * s1Z2[i]);
    }
    xs.push(dragX * sx);
    ys.push(dragY);
    return { xs, ys };
  }

  function drawStage1() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { xs, ys } = getS1Points();
    const st = computeStats(xs, ys);
    const dragIdx = xs.length - 1;
    const ddx = xs[dragIdx] - st.mx;
    const ddy = ys[dragIdx] - st.my;
    const dragArea = ddx * ddy;
    const dragSharePct =
      Math.abs(st.cov * xs.length) > 1e-6 ? clamp((dragArea / (st.cov * xs.length)) * 100, -999, 999) : 0;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 274 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 214 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: scatter + signed corner rectangles
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Signed Corner Rectangles (drag the gold point P*)', lBox.x, lBox.y - 10);

    // Fixed world bounds so scaling sigma_X visibly widens rectangles!
    const xSpan = Math.max(4.0, Math.abs(s1State.dragX * s1State.sx) + 0.8, 2.2 * s1State.sx + 0.8);
    const ySpan = 3.8;
    const plotPad = 14;
    const unitX = (lBox.w * 0.5 - plotPad) / xSpan;
    const unitY = (lBox.h * 0.5 - plotPad) / ySpan;
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    s1Geom = { x: lBox.x, y: lBox.y, w: lBox.w, h: lBox.h, cx, cy, unitX, unitY };

    const toX = (vx: number) => cx + vx * unitX;
    const toY = (vy: number) => cy - vy * unitY;
    const mxPx = toX(st.mx);
    const myPx = toY(st.my);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x + 1, lBox.y + 1, lBox.w - 2, lBox.h - 2);
    ctx.clip();

    // Faint quadrant washes centered on (xbar, ybar)
    ctx.fillStyle = rgba(T.teal, 0.045);
    ctx.fillRect(mxPx, lBox.y, lBox.x + lBox.w - mxPx, myPx - lBox.y); // Q1 (+)
    ctx.fillRect(lBox.x, myPx, mxPx - lBox.x, lBox.y + lBox.h - myPx); // Q3 (+)
    ctx.fillStyle = rgba(T.amber, 0.045);
    ctx.fillRect(lBox.x, lBox.y, mxPx - lBox.x, myPx - lBox.y); // Q2 (-)
    ctx.fillRect(mxPx, myPx, lBox.x + lBox.w - mxPx, lBox.y + lBox.h - myPx); // Q4 (-)

    // Subtle quadrant signs
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.teal, 0.65);
    ctx.textAlign = 'right';
    ctx.fillText('(+)', lBox.x + lBox.w - 8, lBox.y + 18);
    ctx.textAlign = 'left';
    ctx.fillText('(+)', lBox.x + 8, lBox.y + lBox.h - 8);
    ctx.fillStyle = rgba(T.amber, 0.72);
    ctx.textAlign = 'left';
    ctx.fillText('(−)', lBox.x + 8, lBox.y + 18);
    ctx.textAlign = 'right';
    ctx.fillText('(−)', lBox.x + lBox.w - 8, lBox.y + lBox.h - 8);

    const hlSigned = activeHl === 'signed-area';
    const hlScale = activeHl === 'unit-scale';

    // Draw subtle background rectangles for the 26 cloud points
    for (let i = 0; i < S1_N; i++) {
      const px = toX(xs[i]);
      const py = toY(ys[i]);
      const pos = (xs[i] - st.mx) * (ys[i] - st.my) >= 0;
      const rx = Math.min(mxPx, px);
      const ry = Math.min(myPx, py);
      const rw = Math.abs(px - mxPx);
      const rh = Math.abs(py - myPx);
      ctx.fillStyle = rgba(pos ? T.teal : T.amber, hlSigned ? 0.17 : hlScale ? 0.035 : 0.075);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = rgba(pos ? T.teal : T.amber, hlSigned ? 0.62 : hlScale ? 0.1 : 0.22);
      ctx.lineWidth = hlSigned ? 1.35 : 0.8;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    // Highlighted draggable point rectangle
    const pStarX = toX(xs[dragIdx]);
    const pStarY = toY(ys[dragIdx]);
    const starPos = dragArea >= 0;
    const starCol: RGB = starPos ? T.teal : T.amber;
    ctx.fillStyle = rgba(starCol, hlSigned ? 0.34 : hlScale ? 0.14 : 0.24);
    ctx.fillRect(Math.min(mxPx, pStarX), Math.min(myPx, pStarY), Math.abs(pStarX - mxPx), Math.abs(pStarY - myPx));
    if (hlSigned) {
      ctx.strokeStyle = rgba(T.gold, 0.28);
      ctx.lineWidth = 6.0;
      ctx.strokeRect(Math.min(mxPx, pStarX), Math.min(myPx, pStarY), Math.abs(pStarX - mxPx), Math.abs(pStarY - myPx));
    }
    ctx.strokeStyle = rgba(T.gold, hlScale ? 0.55 : 0.96);
    ctx.lineWidth = hlSigned ? 2.4 : 2.0;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(Math.min(mxPx, pStarX), Math.min(myPx, pStarY), Math.abs(pStarX - mxPx), Math.abs(pStarY - myPx));
    ctx.setLineDash([]);

    // Label P*'s signed rectangle area inside its rectangle if large enough
    const starRw = Math.abs(pStarX - mxPx);
    const starRh = Math.abs(pStarY - myPx);
    if (starRw >= 44 && starRh >= 22) {
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.fg, hlSigned ? 1 : 0.92);
      const sign = dragArea >= 0 ? '+' : '−';
      ctx.fillText(`${sign}${Math.abs(dragArea).toFixed(2)}`, (mxPx + pStarX) / 2, (myPx + pStarY) / 2 + 3.5);
    }

    // Centroid crosshairs
    ctx.strokeStyle = rgba(T.fg, hlSigned ? 0.85 : 0.42);
    ctx.lineWidth = hlSigned ? 1.8 : 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(mxPx, lBox.y);
    ctx.lineTo(mxPx, lBox.y + lBox.h);
    ctx.moveTo(lBox.x, myPx);
    ctx.lineTo(lBox.x + lBox.w, myPx);
    ctx.stroke();
    ctx.setLineDash([]);

    // Spotlight SD(X) and SD(Y) spread calipers when unit-scale is highlighted
    if (hlScale) {
      const xL = clamp(toX(st.mx - st.sdX), lBox.x + 6, lBox.x + lBox.w - 6);
      const xR = clamp(toX(st.mx + st.sdX), lBox.x + 6, lBox.x + lBox.w - 6);
      const yB = clamp(myPx + 22, lBox.y + 24, lBox.y + lBox.h - 22);
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(xL, yB);
      ctx.lineTo(xR, yB);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.blue, 0.98);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(xL, yB - 5);
      ctx.lineTo(xL, yB + 5);
      ctx.moveTo(xL, yB);
      ctx.lineTo(xR, yB);
      ctx.moveTo(xR, yB - 5);
      ctx.lineTo(xR, yB + 5);
      ctx.stroke();
      drawTextPill(ctx, [{ text: `±SD(X)=${st.sdX.toFixed(2)}`, color: rgba(T.blue, 1) }], (xL + xR) / 2, yB + 7, rgba(T.bg, 0.92), 'center', 13);

      const yTop = clamp(toY(st.my + st.sdY), lBox.y + 8, lBox.y + lBox.h - 8);
      const yBot = clamp(toY(st.my - st.sdY), lBox.y + 8, lBox.y + lBox.h - 8);
      const xV = clamp(mxPx + 18, lBox.x + 12, lBox.x + lBox.w - 12);
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(xV, yTop);
      ctx.lineTo(xV, yBot);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.blue, 0.98);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(xV - 5, yTop);
      ctx.lineTo(xV + 5, yTop);
      ctx.moveTo(xV, yTop);
      ctx.lineTo(xV, yBot);
      ctx.moveTo(xV - 5, yBot);
      ctx.lineTo(xV + 5, yBot);
      ctx.stroke();
      drawTextPill(
        ctx,
        [{ text: `±SD(Y)=${st.sdY.toFixed(2)}`, color: rgba(T.blue, 1) }],
        xV > lBox.x + lBox.w - 98 ? xV - 8 : xV + 8,
        yTop + 2,
        rgba(T.bg, 0.92),
        xV > lBox.x + lBox.w - 98 ? 'right' : 'left',
        13,
      );
    }

    // Cloud points
    for (let i = 0; i < S1_N; i++) {
      const pos = (xs[i] - st.mx) * (ys[i] - st.my) >= 0;
      ctx.beginPath();
      ctx.arc(toX(xs[i]), toY(ys[i]), 3.8, 0, Math.PI * 2);
      ctx.fillStyle = rgba(pos ? T.teal : T.amber, 0.88);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 0.85);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Centroid marker
    ctx.beginPath();
    ctx.arc(mxPx, myPx, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Draggable P* handle
    ctx.beginPath();
    ctx.arc(pStarX, pStarY, 12, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.gold, 0.22);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pStarX, pStarY, 6.8, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.gold, 0.98);
    ctx.fill();
    ctx.strokeStyle = rgba(T.fg, 0.92);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = pStarX > lBox.x + lBox.w - 46 ? 'right' : 'left';
    const lblX = pStarX > lBox.x + lBox.w - 46 ? pStarX - 11 : pStarX + 11;
    const lblY = pStarY < lBox.y + 24 ? pStarY + 15 : pStarY - 9;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.fillText('P*', lblX, lblY);

    ctx.restore();

    // Axis scale caption
    ctx.fillStyle = hlScale ? rgba(T.blue, 1) : rgba(T.subtle, 1);
    ctx.font = `${hlScale ? '700' : '400'} 10.5px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`X scale: ±${xSpan.toFixed(1)} (σ_X=${s1State.sx.toFixed(1)})`, lBox.x + lBox.w / 2, lBox.y + lBox.h + 14);

    // Right panel: Net Area Cov balance & Scale-Free r gauge
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Area Balance vs. Scale-Free r', rBox.x, rBox.y - 10);

    const barL = rBox.x + 14;
    const barW = rBox.w - 28;
    const maxArea = Math.max(1.2, st.posSum, st.negSum, Math.abs(st.cov)) * 1.15;

    // 1. Positive / Negative area bars
    const drawMetricBar = (label: string, valText: string, frac: number, col: RGB, by: number, signed = false) => {
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, barL, by);
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(valText, barL + barW, by);

      const trackY = by + 6;
      const trackH = 12;
      ctx.fillStyle = rgba(T.border, 0.5);
      ctx.fillRect(barL, trackY, barW, trackH);

      if (signed) {
        const mid = barL + barW / 2;
        ctx.strokeStyle = rgba(T.fg, 0.45);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mid, trackY - 2);
        ctx.lineTo(mid, trackY + trackH + 2);
        ctx.stroke();
        const len = clamp(frac, -1, 1) * (barW / 2);
        ctx.fillStyle = rgba(col, 0.92);
        ctx.fillRect(len >= 0 ? mid : mid + len, trackY, Math.abs(len), trackH);
      } else {
        ctx.fillStyle = rgba(col, 0.9);
        ctx.fillRect(barL, trackY, clamp(frac, 0, 1) * barW, trackH);
      }
    };

    const y0 = rBox.y + 24;
    const stepY = stacked ? 38 : 44;
    if (hlSigned) {
      ctx.strokeStyle = rgba(T.teal, 0.25);
      ctx.lineWidth = 6;
      ctx.strokeRect(barL - 4, y0 - 13, barW + 8, 36);
      ctx.strokeStyle = rgba(T.amber, 0.25);
      ctx.lineWidth = 6;
      ctx.strokeRect(barL - 4, y0 + stepY - 13, barW + 8, 36);
    }
    ctx.save();
    ctx.globalAlpha = hlScale ? 0.55 : 1;
    drawMetricBar('Positive area / n', `+${st.posSum.toFixed(2)}`, st.posSum / maxArea, T.teal, y0);
    drawMetricBar('Negative area / n', `−${st.negSum.toFixed(2)}`, st.negSum / maxArea, T.amber, y0 + stepY);
    ctx.restore();
    if (hlScale) {
      ctx.strokeStyle = rgba(T.blue, 0.25);
      ctx.lineWidth = 6;
      ctx.strokeRect(barL - 4, y0 + stepY * 2 - 13, barW + 8, 36);
    }
    drawMetricBar(
      'Net Cov(X, Y)',
      `${st.cov >= 0 ? '+' : '−'}${Math.abs(st.cov).toFixed(3)}`,
      st.cov / maxArea,
      st.cov >= 0 ? T.blue : T.crimson,
      y0 + stepY * 2,
      true,
    );

    // 2. Pearson r needle gauge [-1, +1]
    const gY = y0 + stepY * 3 + 6;
    ctx.save();
    ctx.globalAlpha = hlSigned ? 0.55 : 1;
    if (hlScale) {
      ctx.strokeStyle = rgba(T.blue, 0.35);
      ctx.lineWidth = 2;
      ctx.strokeRect(barL - 4, gY - 13, barW + 8, 44);
    }
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Scale-free Pearson r', barL, gY);
    ctx.fillStyle = rgba(st.r >= 0 ? T.teal : T.amber, 1);
    ctx.font = '700 11.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${st.r >= 0 ? '+' : ''}${st.r.toFixed(3)}`, barL + barW, gY);

    const trackGY = gY + 8;
    ctx.fillStyle = rgba(T.border, 0.55);
    ctx.fillRect(barL, trackGY, barW, 8);
    const gMid = barL + barW / 2;
    const rPos = gMid + st.r * (barW / 2);
    ctx.fillStyle = rgba(st.r >= 0 ? T.teal : T.amber, 0.9);
    ctx.fillRect(Math.min(gMid, rPos), trackGY, Math.abs(rPos - gMid), 8);

    ctx.beginPath();
    ctx.arc(rPos, trackGY + 4, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.fg, 0.96);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('−1', barL, trackGY + 20);
    ctx.textAlign = 'center';
    ctx.fillText('0', gMid, trackGY + 20);
    ctx.textAlign = 'right';
    ctx.fillText('+1', barL + barW, trackGY + 20);
    ctx.restore();

    // P* single-point leverage readout pill
    const pillY = rBox.y + rBox.h - 46;
    drawTextPill(
      ctx,
      [
        {
          text: `P* area: ${dragArea >= 0 ? '+' : '−'}${Math.abs(dragArea).toFixed(2)}`,
          color: rgba(starCol, 0.98),
        },
        {
          text:
            Math.abs(st.cov * xs.length) < 0.15
              ? 'Near-zero net sum (balanced!)'
              : `P* share of net sum: ${dragSharePct > 0 ? '+' : ''}${dragSharePct.toFixed(0)}%`,
          color: rgba(T.muted, 1),
        },
      ],
      barL,
      pillY,
      rgba(T.bg, 0.88),
    );

    valCov1Rho.textContent = s1State.rho.toFixed(2);
    valCov1Sx.textContent = s1State.sx.toFixed(1);
    cov1Readout.textContent = `Cov=${st.cov.toFixed(3)} · r=${st.r.toFixed(3)} · SD(X)=${st.sdX.toFixed(2)} · SD(Y)=${st.sdY.toFixed(2)} · P*=(${xs[dragIdx].toFixed(2)}, ${ys[dragIdx].toFixed(2)})`;
    cov1Eq.innerHTML = renderInlineMath(
      `\\hl{signed-area}{teal}{\\widehat{\\mathrm{Cov}}(X,Y) = ${st.cov.toFixed(3)}}, \\qquad r = \\frac{${st.cov.toFixed(3)}}{\\hl{unit-scale}{blue}{${st.sdX.toFixed(2)} \\times ${st.sdY.toFixed(2)}}} = ${st.r.toFixed(3)}`,
    );
  }

  function updateDragFromEvent(ev: PointerEvent) {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const wx = (px - s1Geom.cx) / s1Geom.unitX;
    const wy = (s1Geom.cy - py) / s1Geom.unitY;
    s1State.dragX = clamp(wx / s1State.sx, -3.6, 3.6);
    s1State.dragY = clamp(wy, -3.4, 3.4);
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px < s1Geom.x || px > s1Geom.x + s1Geom.w || py < s1Geom.y || py > s1Geom.y + s1Geom.h) return;
    s1State.dragging = true;
    s1Canvas.style.cursor = 'grabbing';
    s1Canvas.setPointerCapture?.(ev.pointerId);
    updateDragFromEvent(ev);
    drawStage1();
  };
  const onS1Move = (ev: PointerEvent) => {
    if (!s1State.dragging) return;
    updateDragFromEvent(ev);
    drawStage1();
  };
  const onS1Up = (ev: PointerEvent) => {
    if (!s1State.dragging) return;
    s1State.dragging = false;
    s1Canvas.style.cursor = 'grab';
    s1Canvas.releasePointerCapture?.(ev.pointerId);
  };

  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerup', onS1Up);
  s1Canvas.addEventListener('pointercancel', onS1Up);

  cov1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset ?? 'pos';
      const cfg = S1_PRESETS[key];
      if (!cfg) return;
      s1State.preset = key;
      s1State.rho = cfg.rho;
      s1State.sx = cfg.sx;
      s1State.dragX = cfg.dragX;
      s1State.dragY = cfg.dragY;
      slCov1Rho.value = cfg.rho.toFixed(2);
      slCov1Sx.value = cfg.sx.toFixed(1);
      cov1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawStage1();
    });
  });
  btnCov1Reset.addEventListener('click', () => {
    const cfg = S1_PRESETS[s1State.preset] ?? S1_PRESETS.pos;
    s1State.dragX = cfg.dragX;
    s1State.dragY = cfg.dragY;
    drawStage1();
  });
  slCov1Rho.addEventListener('input', () => {
    s1State.rho = Number(slCov1Rho.value);
    cov1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawStage1();
  });
  slCov1Sx.addEventListener('input', () => {
    s1State.sx = Number(slCov1Sx.value);
    drawStage1();
  });

  // =========================================================================
  // Stage 02 — Correlation as Cosine Angle & Orthogonal Shadow Projection
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-cov-cos');
  const cov2PresetBtns = qa<HTMLButtonElement>('.cov2-preset');
  const slCov2Theta = q<HTMLInputElement>('#sl-cov2-theta');
  const slCov2Sx = q<HTMLInputElement>('#sl-cov2-sx');
  const valCov2Theta = q<HTMLElement>('#val-cov2-theta');
  const valCov2Sx = q<HTMLElement>('#val-cov2-sx');
  const cov2Readout = q<HTMLElement>('#cov2-readout');
  const cov2Eq = q<HTMLElement>('#cov2-eq');

  const S2_N = 40;
  const s2Rng = createSeededRng(7302);
  const s2U1: number[] = [];
  const s2U2: number[] = [];
  for (let i = 0; i < S2_N; i++) {
    s2U1.push(clamp(standardNormalSample(s2Rng), -2.2, 2.2));
    s2U2.push(clamp(standardNormalSample(s2Rng), -2.2, 2.2));
  }
  const m1 = s2U1.reduce((a, b) => a + b, 0) / S2_N;
  const m2 = s2U2.reduce((a, b) => a + b, 0) / S2_N;
  for (let i = 0; i < S2_N; i++) {
    s2U1[i] -= m1;
    s2U2[i] -= m2;
  }
  const d12 = s2U1.reduce((a, v, i) => a + v * s2U2[i], 0);
  const d11 = s2U1.reduce((a, v) => a + v * v, 0);
  for (let i = 0; i < S2_N; i++) s2U2[i] -= (d12 / d11) * s2U1[i];
  const n1 = Math.sqrt(s2U1.reduce((a, v) => a + v * v, 0) / S2_N);
  const n2 = Math.sqrt(s2U2.reduce((a, v) => a + v * v, 0) / S2_N);
  for (let i = 0; i < S2_N; i++) {
    s2U1[i] /= n1;
    s2U2[i] /= n2;
  }

  const s2State = { thetaDeg: 53, sx: 1.0 };

  function drawStage2() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const thRad = (s2State.thetaDeg * Math.PI) / 180;
    const rExact = Math.cos(thRad);
    const sinTh = Math.sin(thRad);
    const r2 = rExact * rExact;
    const sx = s2State.sx;
    const covVal = rExact * sx; // sdX = sx, sdY = 1
    const slope = rExact / sx;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: R^n vector angle + orthogonal projection shadow
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Centered Vectors in ℝⁿ (r = cos θ)', lBox.x, lBox.y - 10);

    const oX = lBox.x + lBox.w * 0.44;
    const oY = lBox.y + lBox.h * 0.72;
    const vecR = Math.min(lBox.w * 0.36, lBox.h * 0.52);

    // Span line of x-tilde
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(lBox.x + 14, oY);
    ctx.lineTo(lBox.x + lBox.w - 14, oY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Length of x-tilde grows visibly with sx (clamped gently so arrowhead fits inside panel)
    const xLenPx = clamp(vecR * (0.48 + 0.28 * sx), vecR * 0.5, lBox.x + lBox.w - oX - 18);
    const yTipX = oX + rExact * vecR;
    const yTipY = oY - sinTh * vecR;
    const projX = yTipX;
    const projY = oY;

    const hlAngle = activeHl === 'cos-angle';
    const hlProj = activeHl === 'shadow-proj';
    const hlResid = activeHl === 'resid-orth';
    const hlScale2 = activeHl === 'unit-scale';

    // Semicircle reference for unit y-tilde tip
    ctx.strokeStyle = hlAngle ? rgba(T.amber, 0.55) : rgba(T.muted, 0.25);
    ctx.lineWidth = hlAngle ? 1.6 : 1;
    ctx.beginPath();
    ctx.arc(oX, oY, vecR, Math.PI, 0);
    ctx.stroke();

    // Right-triangle fill showing Pythagoras 1 = r^2 + (1 - r^2)
    ctx.fillStyle = hlProj
      ? rgba(T.teal, 0.18)
      : hlResid
        ? rgba(T.crimson, 0.12)
        : rgba(T.teal, 0.08);
    ctx.beginPath();
    ctx.moveTo(oX, oY);
    ctx.lineTo(projX, projY);
    ctx.lineTo(yTipX, yTipY);
    ctx.closePath();
    ctx.fill();

    // Perpendicular residual drop e = y - yhat
    if (sinTh > 0.05) {
      if (hlResid) {
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 9.0;
        ctx.beginPath();
        ctx.moveTo(yTipX, yTipY);
        ctx.lineTo(projX, projY);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlAngle || hlProj || hlScale2 ? 0.42 : 0.92);
      ctx.lineWidth = hlResid ? 3.2 : 2.0;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(yTipX, yTipY);
      ctx.lineTo(projX, projY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Right-angle square marker
      const sq = hlResid ? 10 : 8;
      const sqDir = rExact >= 0 ? -1 : 1;
      if (hlResid) {
        ctx.fillStyle = rgba(T.crimson, 0.22);
        ctx.fillRect(Math.min(projX, projX + sqDir * sq), projY - sq, sq, sq);
      }
      ctx.strokeStyle = rgba(T.crimson, hlAngle || hlProj || hlScale2 ? 0.4 : hlResid ? 1 : 0.85);
      ctx.lineWidth = hlResid ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(projX + sqDir * sq, projY);
      ctx.lineTo(projX + sqDir * sq, projY - sq);
      ctx.lineTo(projX, projY - sq);
      ctx.stroke();
    }

    // x-tilde vector (blue)
    if (hlScale2) {
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(oX, oY);
      ctx.lineTo(oX + xLenPx, oY);
      ctx.stroke();
    }
    drawArrow(ctx, oX, oY, oX + xLenPx, oY, rgba(T.blue, hlProj || hlResid ? 0.5 : 0.94), hlScale2 ? 3.6 : 2.4, 8);
    ctx.fillStyle = rgba(T.blue, hlProj || hlResid ? 0.58 : 1);
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`x̃ (‖x̃‖∝${sx.toFixed(1)})`, Math.min(lBox.x + lBox.w - 42, oX + xLenPx * 0.72), oY + 20);

    // Shadow projection yhat (teal) overlaid along span of x-tilde
    if (Math.abs(rExact) > 0.03) {
      if (hlProj) {
        ctx.strokeStyle = rgba(T.teal, 0.3);
        ctx.lineWidth = 11.0;
        ctx.beginPath();
        ctx.moveTo(oX, oY);
        ctx.lineTo(projX, projY);
        ctx.stroke();
      }
      drawArrow(
        ctx,
        oX,
        oY,
        projX,
        projY,
        rgba(T.teal, hlAngle || hlResid || hlScale2 ? 0.48 : 0.98),
        hlProj ? 5.2 : 4.0,
        hlProj ? 10 : 9,
      );
      ctx.fillStyle = rgba(T.teal, hlAngle || hlResid || hlScale2 ? 0.58 : 1);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`ŷ = r=${rExact.toFixed(2)}`, (oX + projX) / 2, oY + 35);
    } else {
      ctx.fillStyle = rgba(T.teal, hlProj ? 1 : 0.8);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('shadow = 0', oX, oY + 35);
    }

    // y-tilde vector (amber)
    if (hlAngle) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(oX, oY);
      ctx.lineTo(yTipX, yTipY);
      ctx.stroke();
    }
    drawArrow(
      ctx,
      oX,
      oY,
      yTipX,
      yTipY,
      rgba(T.amber, hlProj || hlResid || hlScale2 ? 0.5 : 0.96),
      hlAngle ? 3.8 : 2.6,
      8,
    );
    ctx.fillStyle = rgba(T.amber, hlProj || hlResid || hlScale2 ? 0.58 : 1);
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = rExact >= 0 ? 'left' : 'right';
    ctx.fillText('ỹ', yTipX + (rExact >= 0 ? 8 : -8), yTipY - 4);

    // Angle arc theta
    const arcR = Math.min(34, vecR * 0.36);
    if (hlAngle) {
      ctx.fillStyle = rgba(T.amber, 0.24);
      ctx.beginPath();
      ctx.moveTo(oX, oY);
      ctx.arc(oX, oY, arcR, -thRad, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(T.amber, 0.32);
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.arc(oX, oY, arcR, -thRad, 0);
      ctx.stroke();
    }
    ctx.strokeStyle = hlAngle ? rgba(T.amber, 1) : rgba(T.fg, hlProj || hlResid ? 0.45 : 0.72);
    ctx.lineWidth = hlAngle ? 2.8 : 1.6;
    ctx.beginPath();
    ctx.arc(oX, oY, arcR, -thRad, 0);
    ctx.stroke();
    ctx.fillStyle = hlAngle ? rgba(T.amber, 1) : rgba(T.fg, 0.92);
    ctx.font = `${hlAngle ? '700' : '600'} 10.5px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'left';
    const midA = -thRad / 2;
    ctx.fillText(`θ=${s2State.thetaDeg}°`, oX + Math.cos(midA) * (arcR + 8), oY + Math.sin(midA) * (arcR + 8) + 3);

    drawTextPill(
      ctx,
      [
        { text: `r² = ${(r2 * 100).toFixed(1)}% (shadow²)`, color: rgba(T.teal, 0.98) },
        { text: `1−r² = ${((1 - r2) * 100).toFixed(1)}% (resid²)`, color: rgba(T.crimson, 0.95) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: Data-space scatter & OLS line
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Data Space Scatter & OLS Line', rBox.x, rBox.y - 10);

    const rSpanX = 6.2; // fixed scale so stretching sigma_X visibly widens cloud!
    const rSpanY = 3.2;
    const rCx = rBox.x + rBox.w / 2;
    const rCy = rBox.y + rBox.h / 2;
    const toRX = (vx: number) => rCx + (vx / rSpanX) * (rBox.w * 0.45);
    const toRY = (vy: number) => rCy - (vy / rSpanY) * (rBox.h * 0.44);

    ctx.save();
    ctx.beginPath();
    ctx.rect(rBox.x + 1, rBox.y + 1, rBox.w - 2, rBox.h - 2);
    ctx.clip();

    // Axes
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rCy);
    ctx.lineTo(rBox.x + rBox.w, rCy);
    ctx.moveTo(rCx, rBox.y);
    ctx.lineTo(rCx, rBox.y + rBox.h);
    ctx.stroke();

    // Residual stems + points
    for (let i = 0; i < S2_N; i++) {
      const xi = s2U1[i] * sx;
      const yi = rExact * s2U1[i] + sinTh * s2U2[i];
      const yHat = slope * xi;
      ctx.strokeStyle = rgba(T.crimson, hlResid ? 0.88 : hlProj ? 0.16 : 0.34);
      ctx.lineWidth = hlResid ? 1.9 : 1;
      ctx.beginPath();
      ctx.moveTo(toRX(xi), toRY(yi));
      ctx.lineTo(toRX(xi), toRY(yHat));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(toRX(xi), toRY(yi), hlScale2 ? 3.8 : 3.3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, hlResid ? 0.62 : 0.85);
      ctx.fill();
    }

    // OLS regression line
    if (hlProj) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.moveTo(toRX(-rSpanX), toRY(-rSpanX * slope));
      ctx.lineTo(toRX(rSpanX), toRY(rSpanX * slope));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlResid ? 0.55 : 0.96);
    ctx.lineWidth = hlProj ? 3.4 : 2.4;
    ctx.beginPath();
    ctx.moveTo(toRX(-rSpanX), toRY(-rSpanX * slope));
    ctx.lineTo(toRX(rSpanX), toRY(rSpanX * slope));
    ctx.stroke();

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: `Cov(X,Y) = ${covVal.toFixed(2)}`, color: rgba(T.blue, 0.96) },
        { text: `slope β₁ = ${slope.toFixed(2)}`, color: rgba(T.teal, 0.98) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );

    valCov2Theta.textContent = `${s2State.thetaDeg}°`;
    valCov2Sx.textContent = sx.toFixed(1);
    cov2Readout.textContent = `θ=${s2State.thetaDeg}° · r=cos θ=${rExact.toFixed(3)} · r²=${r2.toFixed(3)} · Cov=${covVal.toFixed(3)} · β₁=${slope.toFixed(3)}`;
    cov2Eq.innerHTML = renderInlineMath(
      `r = \\hl{cos-angle}{amber}{\\cos(${s2State.thetaDeg}^\\circ) = ${rExact.toFixed(3)}}, \\qquad \\beta_1 = \\frac{${covVal.toFixed(2)}}{${(sx * sx).toFixed(2)}} = ${slope.toFixed(3)}, \\qquad \\hl{shadow-proj}{teal}{r^2 = ${r2.toFixed(3)}}`,
    );
  }

  cov2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2State.thetaDeg = Number(btn.dataset.theta);
      slCov2Theta.value = String(s2State.thetaDeg);
      cov2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawStage2();
    });
  });
  slCov2Theta.addEventListener('input', () => {
    s2State.thetaDeg = Number(slCov2Theta.value);
    cov2PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Number(b.dataset.theta) === s2State.thetaDeg ? 'true' : 'false'),
    );
    drawStage2();
  });
  slCov2Sx.addEventListener('input', () => {
    s2State.sx = Number(slCov2Sx.value);
    drawStage2();
  });

  // =========================================================================
  // Stage 03 — The r = 0 Circle/Parabola Trap & Mutual Information Heatmap
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-cov-trap');
  const cov3PresetBtns = qa<HTMLButtonElement>('.cov3-preset');
  const btnCov3Reseed = q<HTMLButtonElement>('#btn-cov3-reseed');
  const slCov3Noise = q<HTMLInputElement>('#sl-cov3-noise');
  const valCov3Noise = q<HTMLElement>('#val-cov3-noise');
  const cov3Readout = q<HTMLElement>('#cov3-readout');
  const cov3Eq = q<HTMLElement>('#cov3-eq');

  type ShapeKind = 'circle' | 'parabola' | 'xcross' | 'line';
  const DEFAULT_NOISE: Record<ShapeKind, number> = {
    circle: 0.06,
    parabola: 0.08,
    xcross: 0.08,
    line: 0.25,
  };

  const s3State = { shape: 'circle' as ShapeKind, noise: 0.06, seed: 42 };

  function generateTrapCloud(): { xs: number[]; ys: number[] } {
    const n = 360;
    const rng = createSeededRng(s3State.seed);
    const xs: number[] = [];
    const ys: number[] = [];
    const s = s3State.noise;

    for (let i = 0; i < n; i++) {
      if (s3State.shape === 'circle') {
        const phi = rng() * Math.PI * 2;
        xs.push(Math.cos(phi) + s * standardNormalSample(rng));
        ys.push(Math.sin(phi) + s * standardNormalSample(rng));
      } else if (s3State.shape === 'parabola') {
        const u = (rng() - 0.5) * 3.0;
        xs.push(u);
        ys.push(u * u - 0.75 + s * standardNormalSample(rng));
      } else if (s3State.shape === 'xcross') {
        const u = (rng() - 0.5) * 3.0;
        const sign = rng() < 0.5 ? -1 : 1;
        xs.push(u);
        ys.push(sign * u + s * standardNormalSample(rng));
      } else {
        const z = clamp(standardNormalSample(rng), -2.4, 2.4);
        xs.push(z);
        ys.push(0.9 * z + s * standardNormalSample(rng));
      }
    }
    return { xs, ys };
  }

  function drawStage3() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 595 : 365;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { xs, ys } = generateTrapCloud();
    const st = computeStats(xs, ys);
    const K = 6;
    const info = computeDiscreteMI(xs, ys, K);
    const nmi = clamp(info.mi / info.hx, 0, 1);

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 250 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left panel: nonlinear scatter + flat regression line + slice
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Scatter Cloud & Linear OLS Line (n = 360)', lBox.x, lBox.y - 10);

    const padX = (info.xMax - info.xMin) * 0.08;
    const padY = (info.yMax - info.yMin) * 0.08;
    const xLo = info.xMin - padX;
    const xHi = info.xMax + padX;
    const yLo = info.yMin - padY;
    const yHi = info.yMax + padY;
    const toLX = (vx: number) => lBox.x + 12 + ((vx - xLo) / (xHi - xLo)) * (lBox.w - 24);
    const toLY = (vy: number) => lBox.y + lBox.h - 14 - ((vy - yLo) / (yHi - yLo)) * (lBox.h - 28);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x + 1, lBox.y + 1, lBox.w - 2, lBox.h - 2);
    ctx.clip();

    const hlMI = activeHl === 'mutual-info';
    const hlIndep = activeHl === 'indep-product';

    // Subtle vertical X-slice showing conditional predictability
    const sliceCenter = s3State.shape === 'parabola' ? 0.55 : s3State.shape === 'circle' ? 0.0 : 0.6;
    const sliceHalf = (xHi - xLo) * 0.055;
    const slL = toLX(sliceCenter - sliceHalf);
    const slR = toLX(sliceCenter + sliceHalf);
    ctx.fillStyle = rgba(T.teal, hlMI ? 0.24 : 0.11);
    ctx.fillRect(slL, lBox.y, slR - slL, lBox.h);
    ctx.strokeStyle = rgba(T.teal, hlMI ? 0.95 : 0.42);
    ctx.lineWidth = hlMI ? 2.0 : 1;
    ctx.beginPath();
    ctx.moveTo(slL, lBox.y);
    ctx.lineTo(slL, lBox.y + lBox.h);
    ctx.moveTo(slR, lBox.y);
    ctx.lineTo(slR, lBox.y + lBox.h);
    ctx.stroke();

    // Points (highlight those inside slice)
    for (let i = 0; i < xs.length; i++) {
      const inSlice = Math.abs(xs[i] - sliceCenter) <= sliceHalf;
      ctx.beginPath();
      ctx.arc(toLX(xs[i]), toLY(ys[i]), inSlice ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = inSlice ? rgba(T.teal, 0.95) : rgba(T.blue, 0.6);
      ctx.fill();
    }

    // OLS regression line
    ctx.strokeStyle = rgba(T.crimson, 0.95);
    ctx.lineWidth = 2.4;
    if (Math.abs(st.r) < 0.2) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(toLX(xLo), toLY(st.my + st.slope * (xLo - st.mx)));
    ctx.lineTo(toLX(xHi), toLY(st.my + st.slope * (xHi - st.mx)));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();

    drawTextPill(
      ctx,
      [{ text: `Pearson r = ${st.r >= 0 ? '+' : ''}${st.r.toFixed(3)}`, color: rgba(T.crimson, 0.96) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: 6x6 joint-vs-product heatmap + marginals + comparison bars
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('6×6 Joint vs. Product Heatmap  log₂(pᵢⱼ / pᵢpⱼ)', rBox.x, rBox.y - 10);

    const hmPadL = 16;
    const hmPadT = 26;
    const hmPadR = 28;
    const barsH = 62;
    const availW = rBox.w - hmPadL - hmPadR;
    const availH = rBox.h - hmPadT - barsH - 12;
    const gridSz = Math.min(availW, availH);
    const gX = rBox.x + Math.floor((rBox.w - gridSz - 24) / 2);
    const gY = rBox.y + hmPadT;
    const cell = gridSz / K;

    const maxPx = Math.max(...info.px, 0.01);
    const maxPy = Math.max(...info.py, 0.01);

    // Top marginal p(X)
    for (let i = 0; i < K; i++) {
      const mh = (info.px[i] / maxPx) * 14;
      if (hlIndep) {
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fillRect(gX + i * cell + 0.5, gY - 5.5 - mh, cell - 1, mh + 3);
      }
      ctx.fillStyle = rgba(T.blue, hlIndep ? 0.96 : 0.62);
      ctx.fillRect(gX + i * cell + 2, gY - 4 - mh, cell - 4, mh);
      if (hlIndep) {
        ctx.strokeStyle = rgba(T.blue, 1);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(gX + i * cell + 2, gY - 4 - mh, cell - 4, mh);
      }
    }
    // Right marginal p(Y)
    for (let j = 0; j < K; j++) {
      const mw = (info.py[j] / maxPy) * 14;
      const row = K - 1 - j;
      if (hlIndep) {
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fillRect(gX + gridSz + 2.5, gY + row * cell + 0.5, mw + 3, cell - 1);
      }
      ctx.fillStyle = rgba(T.blue, hlIndep ? 0.96 : 0.62);
      ctx.fillRect(gX + gridSz + 4, gY + row * cell + 2, mw, cell - 4);
      if (hlIndep) {
        ctx.strokeStyle = rgba(T.blue, 1);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(gX + gridSz + 4, gY + row * cell + 2, mw, cell - 4);
      }
    }
    if (hlIndep) {
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('p(X)', gX - 5, gY - 6);
      ctx.textAlign = 'left';
      ctx.fillText('p(Y)', gX + gridSz + 2, gY - 6);
    }

    // 6x6 log-lift cells
    for (let i = 0; i < K; i++) {
      for (let j = 0; j < K; j++) {
        const p = info.joint[i][j];
        const prod = info.px[i] * info.py[j];
        const row = K - 1 - j;
        const cxCell = gX + i * cell;
        const cyCell = gY + row * cell;

        let fillCol: string;
        let strongLift = false;
        if (prod <= 1e-6) {
          fillCol = rgba(T.border, 0.16);
        } else if (p <= 1e-6) {
          strongLift = prod > 0.015;
          fillCol = rgba(T.amber, hlIndep ? 0.12 : 0.28);
        } else {
          const lift = Math.log2(p / prod); // positive = excess mass, negative = depleted
          strongLift = Math.abs(lift) > 0.6;
          const intensity = clamp(Math.abs(lift) / 2.2, 0.05, 0.92);
          fillCol = rgba(lift >= 0 ? T.teal : T.amber, hlIndep ? intensity * 0.42 : hlMI ? Math.min(1, intensity * 1.15) : intensity);
        }
        ctx.fillStyle = fillCol;
        ctx.fillRect(cxCell + 1, cyCell + 1, cell - 2, cell - 2);
        ctx.strokeStyle =
          hlMI && strongLift
            ? rgba(p > prod ? T.teal : T.amber, 0.95)
            : hlIndep
              ? rgba(T.blue, 0.35)
              : rgba(T.bg, 0.72);
        ctx.lineWidth = hlMI && strongLift ? 1.8 : 1;
        ctx.strokeRect(cxCell + 1, cyCell + 1, cell - 2, cell - 2);

        // Inner dot scaled by observed joint mass p_ij
        if (p > 0.005) {
          const dotR = clamp(Math.sqrt(p) * cell * 0.72, 1.5, cell * 0.34);
          ctx.beginPath();
          ctx.arc(cxCell + cell / 2, cyCell + cell / 2, dotR, 0, Math.PI * 2);
          ctx.fillStyle = rgba(T.fg, hlIndep ? 0.14 : 0.26);
          ctx.fill();
        }
      }
    }

    ctx.strokeStyle = hlIndep ? rgba(T.blue, 0.95) : rgba(T.border, 1);
    ctx.lineWidth = hlIndep ? 2.0 : 1;
    if (hlIndep) ctx.setLineDash([4, 3]);
    ctx.strokeRect(gX, gY, gridSz, gridSz);
    ctx.setLineDash([]);

    // Bottom comparison bars: Linear |r| vs. Normalized MI
    const bTop = rBox.y + rBox.h - 48;
    const bL = rBox.x + 14;
    const bMaxW = rBox.w - 148;
    const compRows = [
      { label: 'Linear |r|', val: Math.abs(st.r), txt: Math.abs(st.r).toFixed(3), col: T.crimson, dim: hlMI },
      { label: 'I(X;Y) bits', val: clamp(info.mi / 1.5, 0, 1), txt: `${info.mi.toFixed(3)} b`, col: T.teal, boost: hlMI },
    ];
    compRows.forEach((row, idx) => {
      const ry = bTop + idx * 22;
      ctx.save();
      ctx.globalAlpha = row.dim ? 0.5 : 1;
      if (row.boost) {
        ctx.strokeStyle = rgba(T.teal, 0.32);
        ctx.lineWidth = 4.5;
        ctx.strokeRect(bL - 4, ry - 1, rBox.w - 20, 17);
      }
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, bL, ry + 11);
      ctx.fillStyle = rgba(T.border, 0.5);
      ctx.fillRect(bL + 74, ry + 2, Math.max(40, bMaxW), 11);
      ctx.fillStyle = rgba(row.col, 0.92);
      ctx.fillRect(bL + 74, ry + 2, clamp(row.val * Math.max(40, bMaxW), 2, Math.max(40, bMaxW)), 11);
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.txt, rBox.x + rBox.w - 12, ry + 11);
      ctx.restore();
    });

    valCov3Noise.textContent = s3State.noise.toFixed(2);
    cov3Readout.textContent = `Shape=${s3State.shape} · σ=${s3State.noise.toFixed(2)} · r=${st.r.toFixed(3)} · I(X;Y)=${info.mi.toFixed(3)} bits (NMI=${(nmi * 100).toFixed(0)}%)`;
    cov3Eq.innerHTML = renderInlineMath(
      `r = ${st.r.toFixed(3)}, \\qquad I(X;Y) = \\hl{mutual-info}{teal}{D_{\\mathrm{KL}}(P_{XY} \\parallel P_X P_Y) = ${info.mi.toFixed(3)}\\,\\text{bits}}`,
    );
  }

  cov3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const shape = (btn.dataset.shape as ShapeKind) ?? 'circle';
      s3State.shape = shape;
      s3State.noise = DEFAULT_NOISE[shape];
      slCov3Noise.value = s3State.noise.toFixed(2);
      cov3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawStage3();
    });
  });
  btnCov3Reseed.addEventListener('click', () => {
    s3State.seed += 17;
    drawStage3();
  });
  slCov3Noise.addEventListener('input', () => {
    s3State.noise = Number(slCov3Noise.value);
    drawStage3();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-cov1-pos').style.background = rgba(T.teal, 0.88);
    q('#sw-cov1-neg').style.background = rgba(T.amber, 0.88);
    q('#sw-cov1-drag').style.background = rgba(T.gold, 0.96);
    q('#sw-cov2-x').style.background = rgba(T.blue, 0.92);
    q('#sw-cov2-y').style.background = rgba(T.amber, 0.92);
    q('#sw-cov2-proj').style.background = rgba(T.teal, 0.95);
    q('#sw-cov2-res').style.background = rgba(T.crimson, 0.92);
    q('#sw-cov3-pos').style.background = rgba(T.teal, 0.88);
    q('#sw-cov3-neg').style.background = rgba(T.amber, 0.88);
    q('#sw-cov3-ols').style.background = rgba(T.crimson, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawStage1();
    drawStage2();
    drawStage3();
  }

  redrawAll();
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
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerup', onS1Up);
    s1Canvas.removeEventListener('pointercancel', onS1Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
