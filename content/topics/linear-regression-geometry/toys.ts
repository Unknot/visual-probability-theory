import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const SH_X = [-1.2, 0.2, 1.0] as const;
const SH_X_NORM2 = SH_X[0] * SH_X[0] + SH_X[1] * SH_X[1] + SH_X[2] * SH_X[2]; // 2.48
const SH_X_NORM = Math.sqrt(SH_X_NORM2);
const SH_UX = SH_X.map((v) => v / SH_X_NORM);
const SH_PERP_RAW = [0.8, -2.2, 1.4] as const;
const SH_PERP_NORM = Math.sqrt(0.8 * 0.8 + 2.2 * 2.2 + 1.4 * 1.4); // sqrt(7.44)
const SH_UP = SH_PERP_RAW.map((v) => v / SH_PERP_NORM);
const SH_Y_LEN = 2.6;

const BASE_PTS: ReadonlyArray<[number, number]> = [
  [1.0, 1.6], [1.4, 2.2], [1.9, 2.1], [2.3, 2.8], [2.7, 2.7],
  [3.1, 3.4], [3.6, 3.3], [4.0, 4.0], [4.4, 3.9], [4.9, 4.6],
];

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

type Vec3 = [number, number, number];

function project3D(
  p: Vec3,
  azRad: number,
  elRad: number,
  cx: number,
  cy: number,
  scale: number,
): { x: number; y: number; depth: number } {
  const cosA = Math.cos(azRad);
  const sinA = Math.sin(azRad);
  const cosE = Math.cos(elRad);
  const sinE = Math.sin(elRad);
  // Rotate around vertical z-axis by azimuth, then tilt by elevation
  const rx = p[0] * cosA - p[1] * sinA;
  const ry = p[0] * sinA + p[1] * cosA;
  const rz = p[2];
  const px = rx;
  const py = ry * sinE - rz * cosE;
  const depth = ry * cosE + rz * sinE;
  return { x: cx + px * scale, y: cy + py * scale, depth };
}

function drawArrow2D(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.2,
  headLen = 8,
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * headLen - uy * headLen * 0.45, y2 - uy * headLen + ux * headLen * 0.45);
  ctx.lineTo(x2 - ux * headLen + uy * headLen * 0.45, y2 - uy * headLen - ux * headLen * 0.45);
  ctx.closePath();
  ctx.fill();
}

function fitOLS1D(pts: ReadonlyArray<[number, number]>): {
  b0: number;
  b1: number;
  xBar: number;
  yBar: number;
  sxx: number;
  h: number[];
  res: number[];
  rss: number;
} {
  const n = pts.length;
  const xBar = pts.reduce((s, p) => s + p[0], 0) / n;
  const yBar = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = pts[i][0] - xBar;
    sxx += dx * dx;
    sxy += dx * (pts[i][1] - yBar);
  }
  const b1 = sxx > 1e-12 ? sxy / sxx : 0;
  const b0 = yBar - b1 * xBar;
  const h = pts.map((p) => 1 / n + ((p[0] - xBar) * (p[0] - xBar)) / Math.max(sxx, 1e-12));
  const res = pts.map((p) => p[1] - (b0 + b1 * p[0]));
  const rss = res.reduce((s, e) => s + e * e, 0);
  return { b0, b1, xBar, yBar, sxx, h, res, rss };
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'Dropping a perpendicular line from $\\mathbf{y}$ onto $\\mathrm{col}(X)$ uniquely minimizes $\\|\\mathbf{e}\\|^2$. Orthogonality $X^\\top \\mathbf{e} = \\mathbf{0}$ creates a right triangle satisfying Pythagoras: $\\|\\mathbf{y}\\|^2 = \\|\\hat{\\mathbf{y}}\\|^2 + \\|\\mathbf{e}\\|^2$.',
  c: 'The shadow $\\hat{\\mathbf{y}} = (1.3, 0.9, 0)$ stays pinned to the exact same spot on the plane, but expressing it along two nearly parallel rulers forces huge canceling slopes ($\\hat{\\beta}_1 \\approx -3.80, \\hat{\\beta}_2 \\approx +5.18$) and inflates coefficient variance by $\\mathrm{VIF} = 1/\\sin^2(10^\\circ) \\approx 33.2\\times$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'ortho-zero': {
    label: 'Orthogonality Condition',
    color: 'crimson',
    tip: 'Setting $\\mathbf{x}^\\top \\mathbf{e} = 0$ drops the residual straight onto $\\mathrm{span}(\\mathbf{x})$ at $90^\\circ$, minimizing $\\|\\mathbf{e}\\|^2$ uniquely with zero derivatives.',
  },
  'r2-cosine': {
    label: 'Explained Variance as Angle',
    color: 'blue',
    tip: 'For centered columns, $\\cos^2\\gamma$ turns the angle between $\\mathbf{y}$ and $\\mathbf{x}$ into $R^2$; as $\\gamma \\to 90^\\circ$, signal collapses into pure noise.',
  },
  'hat-matrix': {
    label: 'Hat Matrix Projection',
    color: 'amber',
    tip: 'The projector $H$ maps any $\\mathbf{y}$ straight onto $\\mathrm{col}(X)$ and is idempotent ($H^2 = H$): projecting an already-flat shadow never moves it.',
  },
  'vif-collinearity': {
    label: 'Collinearity Inflation Factor',
    color: 'purple',
    tip: 'As $\\phi \\to 0^\\circ$, $\\sin^2\\phi$ vanishes and $\\mathrm{VIF}$ explodes: two nearly parallel predictors need huge canceling slopes, amplifying noise without moving $\\hat{\\mathbf{y}}$.',
  },
  'leverage-arm': {
    label: 'Distance-Only Lever Arm',
    color: 'crimson',
    tip: 'Because $h_{ii}$ uses only $(x_i - \\bar{x})^2$ and never $y_i$, a far-out predictor value acts as a crowbar regardless of its outcome.',
  },
  'trace-budget': {
    label: 'Fixed Leverage Budget',
    color: 'blue',
    tip: 'The trace $\\sum h_{ii} = p$ locks total leverage across all $n$ points, so one extreme crowbar steals leverage from everyone else.',
  },
  'cooks-amplifier': {
    label: 'Self-Masking Influence Factor',
    color: 'amber',
    tip: 'High leverage pulls the line onto point $i$ and shrinks $e_i$; dividing by $(1 - h_{ii})^2$ exposes hidden pull before $h_{ii} \\to 1$.',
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
  // Stage 01 — Data Space vs. R³ Observation Space (90° Shadow)
  // =========================================================================
  const shCanvas = q<HTMLCanvasElement>('#canvas-shadow');
  const shPresetBtns = qa<HTMLButtonElement>('.sh-preset');
  const slShBeta = q<HTMLInputElement>('#sl-sh-beta');
  const slShGamma = q<HTMLInputElement>('#sl-sh-gamma');
  const slShPsi = q<HTMLInputElement>('#sl-sh-psi');
  const valShBeta = q<HTMLElement>('#val-sh-beta');
  const valShGamma = q<HTMLElement>('#val-sh-gamma');
  const valShPsi = q<HTMLElement>('#val-sh-psi');
  const shReadout = q<HTMLElement>('#sh-readout');
  const shEq = q<HTMLElement>('#sh-eq');

  let shGammaDeg = 32;
  let shBeta = 1.40;
  let shPsiDeg = 32;
  let shEqKey = '';
  let shRightRect = { x: 0, y: 0, w: 1, h: 1 };
  let shDragX: number | null = null;
  let shDragStartPsi = 32;

  function computeShadowState() {
    const gRad = (shGammaDeg * Math.PI) / 180;
    const y = [0, 1, 2].map((i) => SH_Y_LEN * (Math.cos(gRad) * SH_UX[i] + Math.sin(gRad) * SH_UP[i]));
    const yHatLen = SH_Y_LEN * Math.cos(gRad);
    const betaHat = yHatLen / SH_X_NORM;
    const yCand = SH_X.map((xi) => shBeta * xi);
    const e = [0, 1, 2].map((i) => y[i] - yCand[i]);
    const rss = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
    const yHat = SH_X.map((xi) => betaHat * xi);
    const rssMin = SH_Y_LEN * SH_Y_LEN * Math.sin(gRad) * Math.sin(gRad);
    const dotXE = SH_X[0] * e[0] + SH_X[1] * e[1] + SH_X[2] * e[2];
    const eLen = Math.sqrt(rss);
    const cosAng = eLen > 1e-8 ? clamp(dotXE / (SH_X_NORM * eLen), -1, 1) : 0;
    const angleDeg = (Math.acos(cosAng) * 180) / Math.PI;
    const r2 = Math.cos(gRad) * Math.cos(gRad);
    return { gRad, y, yHat, yHatLen, betaHat, yCand, e, rss, rssMin, dotXE, eLen, angleDeg, r2 };
  }

  function drawShadow() {
    const st = computeShadowState();
    const rectW = Math.max(260, Math.floor(shCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 530 : 335;
    syncCanvasHeight(shCanvas, cssH);
    const { ctx, w, h } = fitCanvas(shCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 36;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 205 }
      : { x: padL, y: padT, w: (w - padL - padR - 36) * 0.48, h: h - padT - padB };
    const rightBox = stacked
      ? { x: 18, y: leftBox.y + leftBox.h + 52, w: w - 36, h: h - (leftBox.y + leftBox.h + 52) - 24 }
      : { x: leftBox.x + leftBox.w + 36, y: padT, w: w - (leftBox.x + leftBox.w + 36) - padR, h: h - padT - padB };
    shRightRect = rightBox;

    // --- Left panel: Data Space with squared-error squares ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Data Space — RSS = ${st.rss.toFixed(2)} (min ${st.rssMin.toFixed(2)})`, leftBox.x, leftBox.y - 22);

    const xLo = -2.2;
    const xHi = 2.2;
    const yLo = -2.4;
    const yHi = 2.4;
    const aspect = Math.min(leftBox.w / (xHi - xLo), leftBox.h / (yHi - yLo));
    const cxL = leftBox.x + leftBox.w / 2;
    const cyL = leftBox.y + leftBox.h / 2;
    const toLX = (xv: number) => cxL + xv * aspect;
    const toLY = (yv: number) => cyL - yv * aspect;

    // Axes
    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftBox.x, toLY(0));
    ctx.lineTo(leftBox.x + leftBox.w, toLY(0));
    ctx.moveTo(toLX(0), leftBox.y);
    ctx.lineTo(toLX(0), leftBox.y + leftBox.h);
    ctx.stroke();

    const isOls = Math.abs(shBeta - st.betaHat) < 0.03;
    const hlOrtho = activeHl === 'ortho-zero';
    const hlR2 = activeHl === 'r2-cosine';

    // Ghost OLS line when tilted away
    if (!isOls) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.teal, hlR2 ? 0.85 : hlOrtho ? 0.35 : 0.55);
      ctx.lineWidth = hlR2 ? 2.1 : 1.6;
      ctx.beginPath();
      ctx.moveTo(toLX(-1.8), toLY(st.betaHat * -1.8));
      ctx.lineTo(toLX(1.8), toLY(st.betaHat * 1.8));
      ctx.stroke();
      ctx.restore();
    }

    // Residual squares (translucent crimson) clipped cleanly inside leftBox
    ctx.save();
    ctx.beginPath();
    ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.clip();
    for (let i = 0; i < 3; i++) {
      const px = toLX(SH_X[i]);
      const py = toLY(st.y[i]);
      const ly = toLY(st.yCand[i]);
      const side = Math.abs(py - ly);
      const topY = Math.min(py, ly);
      const sqX = i === 2 ? px - side : px;
      if (side > 1.5) {
        ctx.fillStyle = rgba(T.crimson, hlOrtho ? 0.28 : hlR2 ? 0.08 : 0.16);
        ctx.fillRect(sqX, topY, side, side);
        ctx.strokeStyle = rgba(T.crimson, hlOrtho ? 0.92 : hlR2 ? 0.30 : 0.55);
        ctx.lineWidth = hlOrtho ? 1.8 : 1;
        ctx.strokeRect(sqX, topY, side, side);
      }
      if (hlOrtho) {
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, ly);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlR2 ? 0.45 : 0.96);
      ctx.lineWidth = hlOrtho ? 3.0 : 2.2;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, ly);
      ctx.stroke();
    }

    // Candidate line
    ctx.strokeStyle = rgba(isOls ? T.teal : T.amber, hlOrtho ? 0.62 : 0.98);
    ctx.lineWidth = hlR2 ? 2.9 : 2.4;
    ctx.beginPath();
    ctx.moveTo(toLX(-1.8), toLY(shBeta * -1.8));
    ctx.lineTo(toLX(1.8), toLY(shBeta * 1.8));
    ctx.stroke();
    ctx.restore();

    // Points
    for (let i = 0; i < 3; i++) {
      const px = toLX(SH_X[i]);
      const py = toLY(st.y[i]);
      if (hlR2) {
        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, hlR2 ? 6.0 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, hlOrtho ? 0.60 : 0.95);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Axis ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-1, 1].forEach((xv) => ctx.fillText(String(xv), toLX(xv), leftBox.y + leftBox.h + 6));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-1, 1].forEach((yv) => ctx.fillText(String(yv), leftBox.x - 5, toLY(yv)));

    // --- Right panel: Observation Space (orthonormal u_x, u_perp, u_1) ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Observation Space ℝ³ — drag to orbit', rightBox.x, rightBox.y - 22);

    const az = (shPsiDeg * Math.PI) / 180;
    const el = 0.42;
    const rcx = rightBox.x + rightBox.w * 0.44;
    const rcy = rightBox.y + rightBox.h * 0.78;
    const rScale = Math.min(rightBox.w, rightBox.h) * 0.24;
    const proj = (p: Vec3) => project3D(p, az, el, rcx, rcy, rScale);

    // Subtle 3D floor grid for centered subspace (u_x, u_perp)
    ctx.strokeStyle = rgba(T.border, 0.42);
    ctx.lineWidth = 1;
    for (let g = -1; g <= 3; g++) {
      const a1 = proj([g, -0.5, 0]);
      const a2 = proj([g, 2.5, 0]);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();
    }
    for (let g = 0; g <= 2; g++) {
      const a1 = proj([-1.0, g, 0]);
      const a2 = proj([3.0, g, 0]);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();
    }

    const orig = proj([0, 0, 0]);
    const yCoord: Vec3 = [SH_Y_LEN * Math.cos(st.gRad), 0, SH_Y_LEN * Math.sin(st.gRad)];
    const hatCoord: Vec3 = [st.yHatLen, 0, 0];
    const candCoord: Vec3 = [shBeta * SH_X_NORM, 0, 0];

    // Faint span(x) ray
    const rayA = proj([-1.0, 0, 0]);
    const rayB = proj([3.1, 0, 0]);
    ctx.strokeStyle = rgba(T.teal, 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rayA.x, rayA.y);
    ctx.lineTo(rayB.x, rayB.y);
    ctx.stroke();

    // Right-angle symbol at OLS foot when near OLS
    const pHat = proj(hatCoord);
    const pY = proj(yCoord);
    const pCand = proj(candCoord);

    // Angle gamma wedge between span(x) and y (subtle normally, spotlighted for r2-cosine)
    const gArcR = hlR2 ? 1.05 : 0.72;
    const arcSteps = 16;
    ctx.beginPath();
    ctx.moveTo(orig.x, orig.y);
    for (let s = 0; s <= arcSteps; s++) {
      const a = (st.gRad * s) / arcSteps;
      const pt = proj([gArcR * Math.cos(a), 0, gArcR * Math.sin(a)]);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, hlR2 ? 0.24 : 0.07);
    ctx.fill();
    ctx.beginPath();
    for (let s = 0; s <= arcSteps; s++) {
      const a = (st.gRad * s) / arcSteps;
      const pt = proj([gArcR * Math.cos(a), 0, gArcR * Math.sin(a)]);
      if (s === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = rgba(T.blue, hlR2 ? 0.98 : hlOrtho ? 0.20 : 0.42);
    ctx.lineWidth = hlR2 ? 2.6 : 1.2;
    ctx.stroke();
    if (hlR2) {
      const midA = st.gRad * 0.5;
      const gLbl = proj([(gArcR + 0.34) * Math.cos(midA), 0, (gArcR + 0.34) * Math.sin(midA)]);
      ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`γ=${shGammaDeg}°`, gLbl.x, gLbl.y);
    }

    if (isOls && st.yHatLen > 0.25 && yCoord[2] > 0.25) {
      const sq = 0.28;
      const r1 = proj([hatCoord[0] - sq, 0, 0]);
      const r2 = proj([hatCoord[0] - sq, 0, sq]);
      const r3 = proj([hatCoord[0], 0, sq]);
      if (hlOrtho) {
        ctx.strokeStyle = rgba(T.crimson, 0.30);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(r1.x, r1.y);
        ctx.lineTo(r2.x, r2.y);
        ctx.lineTo(r3.x, r3.y);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(hlOrtho ? T.crimson : T.teal, 0.95);
      ctx.lineWidth = hlOrtho ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.lineTo(r3.x, r3.y);
      ctx.stroke();
    }

    // Vector arrows: y (blue), shadow y_hat (teal), candidate beta*x (amber), residual e (crimson)
    if (hlR2) {
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(orig.x, orig.y);
      ctx.lineTo(pY.x, pY.y);
      ctx.stroke();
    }
    if (hlOrtho) {
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(pCand.x, pCand.y);
      ctx.lineTo(pY.x, pY.y);
      ctx.stroke();
    }
    drawArrow2D(ctx, orig.x, orig.y, pHat.x, pHat.y, rgba(T.teal, hlOrtho ? 0.55 : 0.95), hlR2 ? 3.0 : 2.4, 8);
    if (!isOls) {
      drawArrow2D(ctx, orig.x, orig.y, pCand.x, pCand.y, rgba(T.amber, hlOrtho || hlR2 ? 0.50 : 0.92), 2.2, 7);
    }
    drawArrow2D(ctx, orig.x, orig.y, pY.x, pY.y, rgba(T.blue, hlOrtho ? 0.55 : 0.96), hlR2 ? 3.3 : 2.6, 9);
    drawArrow2D(ctx, pCand.x, pCand.y, pY.x, pY.y, rgba(T.crimson, hlR2 ? 0.45 : 0.96), hlOrtho ? 3.2 : 2.4, 8);

    // Points
    ctx.beginPath();
    ctx.arc(pHat.x, pHat.y, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, hlOrtho ? 0.60 : 1);
    ctx.fill();
    if (!isOls) {
      ctx.beginPath();
      ctx.arc(pCand.x, pCand.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, hlOrtho ? 0.60 : 1);
      ctx.fill();
    }

    // Crisp vector labels
    ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.blue, 0.98);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('y', pY.x - 10, pY.y - 6);
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.textBaseline = 'top';
    ctx.fillText('ŷ', pHat.x, pHat.y + 8);
    ctx.fillStyle = rgba(T.crimson, 0.98);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('e', (pCand.x + pY.x) / 2 + 8, (pCand.y + pY.y) / 2);

    // Live angle badge in top-right headroom
    const badgeTxt = `∠(x, e) = ${st.angleDeg.toFixed(1)}°${isOls ? ' ✓' : ''}`;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const bw = ctx.measureText(badgeTxt).width + 14;
    const bx = rightBox.x + rightBox.w - bw;
    const by = rightBox.y + 4;
    if (hlOrtho) {
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 5.5;
      ctx.strokeRect(bx - 1, by - 1, bw + 2, 26);
    }
    ctx.fillStyle = rgba(T.surface, 0.92);
    ctx.strokeStyle = rgba(hlOrtho ? T.crimson : isOls ? T.teal : T.amber, hlOrtho ? 0.98 : 0.85);
    ctx.lineWidth = hlOrtho ? 1.8 : 1.2;
    ctx.fillRect(bx, by, bw, 24);
    ctx.strokeRect(bx, by, bw, 24);
    ctx.fillStyle = rgba(hlOrtho ? T.crimson : isOls ? T.teal : T.amber, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, bx + bw / 2, by + 12);

    // Update readouts
    valShBeta.textContent = `β = ${shBeta.toFixed(2)}`;
    valShGamma.textContent = `γ = ${shGammaDeg}°`;
    valShPsi.textContent = `ψ = ${shPsiDeg}°`;
    shReadout.textContent = `β̂ = ${st.betaHat.toFixed(2)} | xᵀe = ${st.dotXE.toFixed(2)} | R² = ${(st.r2 * 100).toFixed(1)}%`;

    const eqKey = `${shBeta.toFixed(2)}|${shGammaDeg}`;
    if (eqKey !== shEqKey) {
      shEqKey = eqKey;
      shEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Orthogonality</span>${renderInlineMath(`\\hl{ortho-zero}{crimson}{\\mathbf{x}^\\top \\mathbf{e} = \\mathbf{${st.dotXE.toFixed(2)}}}`, false)}, &nbsp;${renderInlineMath(`\\hl{ortho-zero}{crimson}{\\angle(\\mathbf{x}, \\mathbf{e}) = ${st.angleDeg.toFixed(1)}^\\circ}`, false)} &nbsp;(OLS at ${renderInlineMath(`\\hat{\\beta} = ${st.betaHat.toFixed(2)}`, false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Pythagoras</span>${renderInlineMath(`\\|\\mathbf{y}\\|^2 = ${(SH_Y_LEN * SH_Y_LEN).toFixed(2)}`, false)} vs. ${renderInlineMath(`\\|\\hat{\\mathbf{y}}\\|^2 + \\|\\mathbf{e}\\|^2 = ${(st.yHatLen * st.yHatLen).toFixed(2)} + ${st.rssMin.toFixed(2)}`, false)} &nbsp;(${renderInlineMath(`R^2 = \\hl{r2-cosine}{blue}{\\cos^2 ${shGammaDeg}^\\circ} = ${st.r2.toFixed(3)}`, false)})</div>`;
    }
  }

  const onShDown = (ev: PointerEvent) => {
    const rect = shCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    if (lx < shRightRect.x || lx > shRightRect.x + shRightRect.w || ly < shRightRect.y || ly > shRightRect.y + shRightRect.h) return;
    shDragX = ev.clientX;
    shDragStartPsi = shPsiDeg;
    shCanvas.setPointerCapture(ev.pointerId);
  };
  const onShMove = (ev: PointerEvent) => {
    if (shDragX === null) return;
    const next = clamp(Math.round(shDragStartPsi + (ev.clientX - shDragX) * 0.7), -180, 180);
    if (next !== shPsiDeg) {
      shPsiDeg = next;
      slShPsi.value = String(shPsiDeg);
      drawShadow();
    }
  };
  const onShUp = () => {
    shDragX = null;
  };
  shCanvas.addEventListener('pointerdown', onShDown);
  shCanvas.addEventListener('pointermove', onShMove);
  shCanvas.addEventListener('pointerup', onShUp);
  shCanvas.addEventListener('pointercancel', onShUp);

  shPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'ols') {
        shBeta = Number(computeShadowState().betaHat.toFixed(2));
      } else if (p === 'steep') {
        shBeta = 2.24;
      } else if (p === 'flat') {
        shBeta = 0.24;
      } else if (p === 'tight') {
        shGammaDeg = 14;
        shBeta = Number(computeShadowState().betaHat.toFixed(2));
      } else if (p === 'noisy') {
        shGammaDeg = 64;
        shBeta = Number(computeShadowState().betaHat.toFixed(2));
      }
      slShBeta.value = shBeta.toFixed(2);
      slShGamma.value = String(shGammaDeg);
      drawShadow();
    });
  });

  slShBeta.addEventListener('input', () => {
    shBeta = Number(slShBeta.value);
    drawShadow();
  });
  slShGamma.addEventListener('input', () => {
    shGammaDeg = Number(slShGamma.value);
    drawShadow();
  });
  slShPsi.addEventListener('input', () => {
    shPsiDeg = Number(slShPsi.value);
    drawShadow();
  });

  // =========================================================================
  // Stage 02 — Multiple Regression 3D Plane & Collinearity Collapse
  // =========================================================================
  const plCanvas = q<HTMLCanvasElement>('#canvas-plane');
  const plPresetBtns = qa<HTMLButtonElement>('.pl-preset');
  const slPlPhi = q<HTMLInputElement>('#sl-pl-phi');
  const slPlYp = q<HTMLInputElement>('#sl-pl-yp');
  const slPlCam = q<HTMLInputElement>('#sl-pl-cam');
  const valPlPhi = q<HTMLElement>('#val-pl-phi');
  const valPlYp = q<HTMLElement>('#val-pl-yp');
  const valPlCam = q<HTMLElement>('#val-pl-cam');
  const plReadout = q<HTMLElement>('#pl-readout');
  const plEq = q<HTMLElement>('#pl-eq');

  let plPhiDeg = 55;
  let plYp = 1.20;
  let plCamDeg = -38;
  let plEqKey = '';
  let plLeftRect = { x: 0, y: 0, w: 1, h: 1 };
  let plDragX: number | null = null;
  let plDragStartCam = -38;

  // Deterministic 18 noise bumps in the xy-plane (sigma = 0.08)
  const PL_NOISE: ReadonlyArray<[number, number]> = (() => {
    const rng = createSeededRng(9103);
    return Array.from({ length: 18 }, () => [
      standardNormalSample(rng) * 0.08,
      standardNormalSample(rng) * 0.08,
    ]);
  })();

  function solvePlane(phiRad: number, y1: number, y2: number): [number, number] {
    const s = Math.sin(phiRad);
    const b2 = y2 / s;
    const b1 = y1 - b2 * Math.cos(phiRad);
    return [b1, b2];
  }

  function drawPlane() {
    const phiRad = (plPhiDeg * Math.PI) / 180;
    const [b1, b2] = solvePlane(phiRad, 1.3, 0.9);
    const vif = 1 / (Math.sin(phiRad) * Math.sin(phiRad));
    const x2Vec: Vec3 = [Math.cos(phiRad), Math.sin(phiRad), 0];

    const rectW = Math.max(260, Math.floor(plCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 545 : 340;
    syncCanvasHeight(plCanvas, cssH);
    const { ctx, w, h } = fitCanvas(plCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 18;
    const padR = 16;
    const padT = 30;
    const padB = 28;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 225 }
      : { x: padL, y: padT, w: (w - padL - padR - 36) * 0.54, h: h - padT - padB };
    const rightBox = stacked
      ? { x: 24, y: leftBox.y + leftBox.h + 50, w: w - 48, h: h - (leftBox.y + leftBox.h + 50) - 24 }
      : { x: leftBox.x + leftBox.w + 36, y: padT, w: w - (leftBox.x + leftBox.w + 36) - padR, h: h - padT - padB };
    plLeftRect = leftBox;

    // --- Left panel: 3D Span Plane ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('col(X) plane & 90° residual drop — drag to orbit', leftBox.x, leftBox.y - 22);

    const az = (plCamDeg * Math.PI) / 180;
    const el = 0.50;
    const lcx = leftBox.x + leftBox.w * 0.48;
    const lcy = leftBox.y + leftBox.h * 0.66;
    const lScale = Math.min(leftBox.w, leftBox.h) * 0.30;
    const proj = (p: Vec3) => project3D(p, az, el, lcx, lcy, lScale);

    const hlHat = activeHl === 'hat-matrix';
    const hlVif = activeHl === 'vif-collinearity';

    // Tiled plane floor z = 0 spanning [-0.6, 2.0] x [-0.5, 1.8]
    const c1 = proj([-0.6, -0.5, 0]);
    const c2 = proj([2.0, -0.5, 0]);
    const c3 = proj([2.0, 1.7, 0]);
    const c4 = proj([-0.6, 1.7, 0]);
    ctx.fillStyle = hlHat ? rgba(T.amber, 0.14) : rgba(T.surface, 0.85);
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.closePath();
    ctx.fill();
    if (hlHat) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.strokeStyle = hlHat ? rgba(T.amber, 0.92) : rgba(T.border, 0.85);
    ctx.lineWidth = hlHat ? 2.0 : 1;
    ctx.stroke();

    // Subtle grid lines aligned to (x1, x2) basis showing shearing parallelogram!
    ctx.strokeStyle = rgba(T.purple, hlVif ? 0.50 : 0.16);
    ctx.lineWidth = hlVif ? 1.6 : 1;
    for (let u = -1; u <= 2; u++) {
      const a = proj([u * 0.7 - 0.5 * x2Vec[0], -0.5 * x2Vec[1], 0]);
      const b = proj([u * 0.7 + 1.6 * x2Vec[0], 1.6 * x2Vec[1], 0]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    const orig = proj([0, 0, 0]);
    const pX1 = proj([1, 0, 0]);
    const pX2 = proj(x2Vec);
    const pHat = proj([1.3, 0.9, 0]);
    const pY = proj([1.3, 0.9, plYp]);

    // Angle phi wedge between x1 and x2 on floor (subtle normally, spotlighted for vif-collinearity)
    const phiArcR = hlVif ? 0.62 : 0.44;
    const phiSteps = 16;
    ctx.beginPath();
    ctx.moveTo(orig.x, orig.y);
    for (let s = 0; s <= phiSteps; s++) {
      const a = (phiRad * s) / phiSteps;
      const pt = proj([phiArcR * Math.cos(a), phiArcR * Math.sin(a), 0]);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.purple, hlVif ? 0.28 : 0.08);
    ctx.fill();
    ctx.beginPath();
    for (let s = 0; s <= phiSteps; s++) {
      const a = (phiRad * s) / phiSteps;
      const pt = proj([phiArcR * Math.cos(a), phiArcR * Math.sin(a), 0]);
      if (s === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = rgba(T.purple, hlVif ? 0.98 : hlHat ? 0.16 : 0.42);
    ctx.lineWidth = hlVif ? 2.5 : 1.1;
    ctx.stroke();
    if (hlVif) {
      const midP = phiRad * 0.5;
      const pLbl = proj([(phiArcR + 0.28) * Math.cos(midP), (phiArcR + 0.28) * Math.sin(midP), 0]);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`φ=${plPhiDeg}°`, pLbl.x, pLbl.y);
    }

    // Dashed parallelogram legs (clamped slightly visually if huge)
    if (Math.abs(b1) < 3.6 && Math.abs(b2) < 3.6) {
      const leg1 = proj([b1, 0, 0]);
      const leg2 = proj([b2 * x2Vec[0], b2 * x2Vec[1], 0]);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(hlVif ? T.purple : T.amber, hlHat ? 0.85 : hlVif ? 0.85 : 0.58);
      ctx.lineWidth = hlVif ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.moveTo(leg1.x, leg1.y);
      ctx.lineTo(pHat.x, pHat.y);
      ctx.lineTo(leg2.x, leg2.y);
      ctx.stroke();
      ctx.restore();
    }

    // 90° right-angle box on plane at y_hat
    if (plYp > 0.15) {
      const sq = 0.22;
      const r1 = proj([1.3 - sq, 0.9, 0]);
      const r2 = proj([1.3 - sq, 0.9, sq]);
      const r3 = proj([1.3, 0.9, sq]);
      ctx.strokeStyle = rgba(T.crimson, hlVif ? 0.45 : 0.9);
      ctx.lineWidth = hlHat ? 2.0 : 1.4;
      ctx.beginPath();
      ctx.moveTo(r1.x, r1.y);
      ctx.lineTo(r2.x, r2.y);
      ctx.lineTo(r3.x, r3.y);
      ctx.stroke();
    }

    // Arrows with spotlight halos
    if (hlVif) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(orig.x, orig.y);
      ctx.lineTo(pX1.x, pX1.y);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.purple, 0.30);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(orig.x, orig.y);
      ctx.lineTo(pX2.x, pX2.y);
      ctx.stroke();
    }
    if (hlHat) {
      ctx.strokeStyle = rgba(T.amber, 0.30);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(orig.x, orig.y);
      ctx.lineTo(pHat.x, pHat.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pHat.x, pHat.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, 0.26);
      ctx.fill();
    }
    drawArrow2D(ctx, orig.x, orig.y, pX1.x, pX1.y, rgba(T.teal, hlHat ? 0.50 : 0.95), hlVif ? 3.1 : 2.2, 7);
    drawArrow2D(ctx, orig.x, orig.y, pX2.x, pX2.y, rgba(T.purple, hlHat ? 0.50 : 0.95), hlVif ? 3.1 : 2.2, 7);
    drawArrow2D(ctx, orig.x, orig.y, pHat.x, pHat.y, rgba(T.amber, hlVif ? 0.55 : 0.95), hlHat ? 3.4 : 2.4, 8);
    drawArrow2D(ctx, orig.x, orig.y, pY.x, pY.y, rgba(T.blue, hlVif ? 0.48 : 0.96), 2.6, 9);
    if (plYp > 0.05) {
      drawArrow2D(ctx, pHat.x, pHat.y, pY.x, pY.y, rgba(T.crimson, hlVif ? 0.45 : 0.96), 2.4, 8);
    }

    // Labels
    ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('x₁', pX1.x, pX1.y + 6);
    ctx.fillStyle = rgba(T.purple, 0.98);
    ctx.textBaseline = 'bottom';
    ctx.fillText('x₂', pX2.x - 6, pX2.y - 4);
    ctx.fillStyle = rgba(T.blue, 0.98);
    ctx.fillText('y', pY.x + 10, pY.y - 4);
    ctx.fillStyle = rgba(T.amber, 0.98);
    ctx.textBaseline = 'top';
    ctx.fillText('ŷ', pHat.x + 10, pHat.y + 4);
    if (plYp > 0.25) {
      ctx.fillStyle = rgba(T.crimson, 0.98);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('e', (pHat.x + pY.x) / 2 + 8, (pHat.y + pY.y) / 2);
    }

    // --- Right panel: Coefficient Explosion Bars + VIF Badge + Noise Scatter ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Coefficients & noise scatter', rightBox.x, rightBox.y - 22);

    // VIF badge cleanly in dedicated top headroom
    const badgeH = 26;
    const badgeTxt = `VIF = 1/sin²${plPhiDeg}° = ${vif.toFixed(1)}×`;
    if (hlVif) {
      ctx.strokeStyle = rgba(T.purple, 0.30);
      ctx.lineWidth = 5.5;
      ctx.strokeRect(rightBox.x - 1, rightBox.y - 1, rightBox.w + 2, badgeH + 2);
    }
    ctx.fillStyle = rgba(T.surface, 0.94);
    ctx.strokeStyle = rgba(hlVif ? T.purple : vif > 8 ? T.crimson : T.teal, hlVif ? 0.98 : 0.85);
    ctx.lineWidth = hlVif ? 1.8 : 1.2;
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.strokeRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(hlVif ? T.purple : vif > 8 ? T.crimson : T.teal, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, rightBox.x + rightBox.w / 2, rightBox.y + badgeH / 2);

    // Signed bars for beta1, beta2
    const barTop = rightBox.y + badgeH + 14;
    const barSpan = 22;
    const bScale = Math.max(2.0, Math.abs(b1), Math.abs(b2)) * 1.32;
    const midX = rightBox.x + rightBox.w * 0.5;
    const drawSignedBar = (y: number, label: string, val: number, col: [number, number, number]) => {
      const pxLen = (val / bScale) * (rightBox.w * 0.44);
      ctx.strokeStyle = rgba(T.border, 0.75);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(midX, y - 2);
      ctx.lineTo(midX, y + barSpan + 2);
      ctx.stroke();

      ctx.fillStyle = rgba(col, 0.82);
      if (pxLen >= 0) ctx.fillRect(midX, y + 3, pxLen, barSpan - 6);
      else ctx.fillRect(midX + pxLen, y + 3, -pxLen, barSpan - 6);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textBaseline = 'middle';
      ctx.textAlign = val >= 0 ? 'right' : 'left';
      ctx.fillText(`${label}=${val.toFixed(2)}`, val >= 0 ? midX - 6 : midX + 6, y + barSpan / 2);
    };
    drawSignedBar(barTop, 'β̂₁', b1, T.teal);
    drawSignedBar(barTop + barSpan + 6, 'β̂₂', b2, T.purple);

    // Noise-perturbed (beta1, beta2) scatter box
    const scTop = barTop + 2 * barSpan + 24;
    const scH = rightBox.y + rightBox.h - scTop;
    const scBox = { x: rightBox.x, y: scTop, w: rightBox.w, h: Math.max(85, scH) };
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(scBox.x, scBox.y, scBox.w, scBox.h);
    if (hlVif) {
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 5;
      ctx.strokeRect(scBox.x, scBox.y, scBox.w, scBox.h);
    }
    ctx.strokeStyle = hlVif ? rgba(T.purple, 0.95) : rgba(T.border, 0.85);
    ctx.lineWidth = hlVif ? 1.8 : 1;
    ctx.strokeRect(scBox.x, scBox.y, scBox.w, scBox.h);

    const pts = PL_NOISE.map(([dx, dy]) => solvePlane(phiRad, 1.3 + dx, 0.9 + dy));
    const maxOff = 6.5;
    const toSX = (v: number) => scBox.x + scBox.w * 0.5 + (v / maxOff) * (scBox.w * 0.45);
    const toSY = (v: number) => scBox.y + scBox.h * 0.5 - (v / maxOff) * (scBox.h * 0.42);

    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.beginPath();
    ctx.moveTo(scBox.x, toSY(0));
    ctx.lineTo(scBox.x + scBox.w, toSY(0));
    ctx.moveTo(toSX(0), scBox.y);
    ctx.lineTo(toSX(0), scBox.y + scBox.h);
    ctx.stroke();

    pts.forEach(([pb1, pb2]) => {
      ctx.beginPath();
      ctx.arc(clamp(toSX(pb1), scBox.x + 4, scBox.x + scBox.w - 4), clamp(toSY(pb2), scBox.y + 4, scBox.y + scBox.h - 4), hlVif ? 4.0 : 3.1, 0, Math.PI * 2);
      ctx.fillStyle = rgba(hlVif ? T.purple : T.amber, hlHat ? 0.35 : hlVif ? 0.85 : 0.68);
      ctx.fill();
    });

    ctx.beginPath();
    ctx.arc(clamp(toSX(b1), scBox.x + 5, scBox.x + scBox.w - 5), clamp(toSY(b2), scBox.y + 5, scBox.y + scBox.h - 5), 4.6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.blue, 0.98);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('(β̂₁, β̂₂) jitter (σ=0.08)', scBox.x + 6, scBox.y + 5);

    // Update UI
    valPlPhi.textContent = `φ = ${plPhiDeg}°`;
    valPlYp.textContent = plYp.toFixed(2);
    valPlCam.textContent = `${plCamDeg}°`;
    plReadout.textContent = `β̂ = (${b1.toFixed(2)}, ${b2.toFixed(2)}) | ‖e‖ = ${plYp.toFixed(2)} | VIF = ${vif.toFixed(1)}×`;

    const eqKey = `${plPhiDeg}|${plYp.toFixed(2)}`;
    if (eqKey !== plEqKey) {
      plEqKey = eqKey;
      plEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Shadow</span>${renderInlineMath(`\\hl{hat-matrix}{amber}{\\hat{\\mathbf{y}} = (1.30,\\, 0.90,\\, 0)}`, false)} &nbsp;(unchanged!), &nbsp;${renderInlineMath(`\\|\\mathbf{e}\\| = ${plYp.toFixed(2)}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Coordinates</span>${renderInlineMath(`\\hat{\\beta}_1 = \\mathbf{${b1.toFixed(2)}},\\quad \\hat{\\beta}_2 = \\mathbf{${b2.toFixed(2)}},\\quad \\mathrm{VIF} = \\hl{vif-collinearity}{purple}{\\frac{1}{\\sin^2 ${plPhiDeg}^\\circ}} = \\mathbf{${vif.toFixed(1)}\\times}`, false)}</div>`;
    }
  }

  const onPlDown = (ev: PointerEvent) => {
    const rect = plCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    if (lx < plLeftRect.x || lx > plLeftRect.x + plLeftRect.w || ly < plLeftRect.y || ly > plLeftRect.y + plLeftRect.h) return;
    plDragX = ev.clientX;
    plDragStartCam = plCamDeg;
    plCanvas.setPointerCapture(ev.pointerId);
  };
  const onPlMove = (ev: PointerEvent) => {
    if (plDragX === null) return;
    const next = clamp(Math.round(plDragStartCam + (ev.clientX - plDragX) * 0.7), -180, 180);
    if (next !== plCamDeg) {
      plCamDeg = next;
      slPlCam.value = String(plCamDeg);
      drawPlane();
    }
  };
  const onPlUp = () => {
    plDragX = null;
  };
  plCanvas.addEventListener('pointerdown', onPlDown);
  plCanvas.addEventListener('pointermove', onPlMove);
  plCanvas.addEventListener('pointerup', onPlUp);
  plCanvas.addEventListener('pointercancel', onPlUp);

  plPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      plPhiDeg = Number(btn.dataset.phi ?? 55);
      plYp = Number(btn.dataset.yp ?? 1.2);
      slPlPhi.value = String(plPhiDeg);
      slPlYp.value = plYp.toFixed(2);
      drawPlane();
    });
  });

  slPlPhi.addEventListener('input', () => {
    plPhiDeg = Number(slPlPhi.value);
    drawPlane();
  });
  slPlYp.addEventListener('input', () => {
    plYp = Number(slPlYp.value);
    drawPlane();
  });
  slPlCam.addEventListener('input', () => {
    plCamDeg = Number(slPlCam.value);
    drawPlane();
  });

  // =========================================================================
  // Stage 03 — Hat-Matrix Leverage h_ii & Draggable Outlier Crowbar
  // =========================================================================
  const levCanvas = q<HTMLCanvasElement>('#canvas-leverage');
  const levPresetBtns = qa<HTMLButtonElement>('.lev-preset');
  const slLevX = q<HTMLInputElement>('#sl-lev-x');
  const slLevY = q<HTMLInputElement>('#sl-lev-y');
  const valLevX = q<HTMLElement>('#val-lev-x');
  const valLevY = q<HTMLElement>('#val-lev-y');
  const levReadout = q<HTMLElement>('#lev-readout');
  const levEq = q<HTMLElement>('#lev-eq');

  const baseFit = fitOLS1D(BASE_PTS);
  let outX = 9.5;
  let outY = 2.0;
  let levEqKey = '';
  let levScatterRect = { x: 0, y: 0, w: 1, h: 1, xLo: 0, xHi: 11.5, yLo: -1.5, yHi: 10.5 };
  let draggingOut = false;

  function drawLeverage() {
    const pts: Array<[number, number]> = [...BASE_PTS, [outX, outY]];
    const fullFit = fitOLS1D(pts);
    const h11 = fullFit.h[10];
    const e11 = fullFit.res[10];
    const dSlope = fullFit.b1 - baseFit.b1;
    const s2 = Math.max(fullFit.rss / (pts.length - 2), 1e-6);
    const cookD = ((e11 * e11) / (2 * s2)) * (h11 / Math.max((1 - h11) * (1 - h11), 1e-6));
    const trH = fullFit.h.reduce((a, b) => a + b, 0);

    const rectW = Math.max(260, Math.floor(levCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 515 : 330;
    syncCanvasHeight(levCanvas, cssH);
    const { ctx, w, h } = fitCanvas(levCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 36;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 205 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.56, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 52, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    const xLo = 0;
    const xHi = 11.5;
    const yLo = -1.5;
    const yHi = 10.5;
    levScatterRect = { ...leftBox, xLo, xHi, yLo, yHi };
    const toLX = (xv: number) => leftBox.x + ((xv - xLo) / (xHi - xLo)) * leftBox.w;
    const toLY = (yv: number) => leftBox.y + leftBox.h - ((yv - yLo) / (yHi - yLo)) * leftBox.h;

    // --- Left panel: Draggable Scatterplot ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Drag crimson point #11 anywhere', leftBox.x, leftBox.y - 22);

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const gv of [0, 3, 6, 9]) {
      ctx.beginPath();
      ctx.moveTo(leftBox.x, toLY(gv));
      ctx.lineTo(leftBox.x + leftBox.w, toLY(gv));
      ctx.stroke();
    }

    const hlLev = activeHl === 'leverage-arm';
    const hlTrace = activeHl === 'trace-budget';
    const hlCook = activeHl === 'cooks-amplifier';

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.clip();

    // Subtle amber slope-pull wedge between base OLS and full OLS when highlighting Cook's amplifier
    if (hlCook) {
      ctx.fillStyle = rgba(T.amber, 0.16);
      ctx.beginPath();
      ctx.moveTo(toLX(xLo), toLY(baseFit.b0 + baseFit.b1 * xLo));
      ctx.lineTo(toLX(xHi), toLY(baseFit.b0 + baseFit.b1 * xHi));
      ctx.lineTo(toLX(xHi), toLY(fullFit.b0 + fullFit.b1 * xHi));
      ctx.lineTo(toLX(xLo), toLY(fullFit.b0 + fullFit.b1 * xLo));
      ctx.closePath();
      ctx.fill();
    }

    // Horizontal lever arm from xBar to x11 when highlighting leverage-arm
    if (hlLev) {
      const meanX = toLX(fullFit.xBar);
      const oyArm = toLY(outY);
      const oxArm = toLX(outX);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.crimson, 0.58);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(meanX, leftBox.y);
      ctx.lineTo(meanX, leftBox.y + leftBox.h);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(meanX, oyArm);
      ctx.lineTo(oxArm, oyArm);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.crimson, 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(meanX, oyArm);
      ctx.lineTo(oxArm, oyArm);
      ctx.stroke();

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = oyArm < leftBox.y + 26 ? 'top' : 'bottom';
      ctx.fillText('x₁₁ − x̄', (meanX + oxArm) / 2, oyArm + (oyArm < leftBox.y + 26 ? 6 : -6));
    }

    // Base OLS line (dashed blue)
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.blue, hlCook ? 0.95 : 0.85);
    ctx.lineWidth = hlCook ? 2.5 : 2.0;
    ctx.beginPath();
    ctx.moveTo(toLX(xLo), toLY(baseFit.b0 + baseFit.b1 * xLo));
    ctx.lineTo(toLX(xHi), toLY(baseFit.b0 + baseFit.b1 * xHi));
    ctx.stroke();
    ctx.restore();

    // Full OLS line (solid teal)
    ctx.strokeStyle = rgba(T.teal, 0.98);
    ctx.lineWidth = hlCook ? 3.0 : 2.5;
    ctx.beginPath();
    ctx.moveTo(toLX(xLo), toLY(fullFit.b0 + fullFit.b1 * xLo));
    ctx.lineTo(toLX(xHi), toLY(fullFit.b0 + fullFit.b1 * xHi));
    ctx.stroke();

    // Residual vertical line on #11
    if (hlCook) {
      ctx.strokeStyle = rgba(T.amber, 0.34);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(toLX(outX), toLY(outY));
      ctx.lineTo(toLX(outX), toLY(fullFit.b0 + fullFit.b1 * outX));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(hlCook ? T.amber : T.crimson, 0.95);
    ctx.lineWidth = hlCook ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.moveTo(toLX(outX), toLY(outY));
    ctx.lineTo(toLX(outX), toLY(fullFit.b0 + fullFit.b1 * outX));
    ctx.stroke();
    ctx.restore();

    // Base points with subtle leverage halos
    for (let i = 0; i < BASE_PTS.length; i++) {
      const px = toLX(BASE_PTS[i][0]);
      const py = toLY(BASE_PTS[i][1]);
      if (hlTrace) {
        ctx.beginPath();
        ctx.arc(px, py, 8.2, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, hlTrace ? 5.0 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, hlLev || hlCook ? 0.50 : 0.92);
      ctx.fill();
    }

    // Draggable point #11 with leverage ring
    const ox = toLX(outX);
    const oy = toLY(outY);
    ctx.beginPath();
    ctx.arc(ox, oy, (hlLev ? 11 : 8) + h11 * 18, 0, Math.PI * 2);
    ctx.fillStyle = rgba(hlCook ? T.amber : T.crimson, hlLev || hlCook ? 0.28 : 0.16);
    ctx.fill();
    ctx.strokeStyle = rgba(hlCook ? T.amber : T.crimson, hlLev || hlCook ? 0.92 : 0.45);
    ctx.lineWidth = hlLev || hlCook ? 2.2 : 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(ox, oy, hlLev ? 7.0 : 6.2, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, 0.98);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Axes ticks
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftBox.x, leftBox.y + leftBox.h);
    ctx.lineTo(leftBox.x + leftBox.w, leftBox.y + leftBox.h);
    ctx.stroke();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, 3, 6, 9].forEach((xv) => {
      ctx.textAlign = 'center';
      ctx.fillText(String(xv), toLX(xv), leftBox.y + leftBox.h + 6);
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 3, 6, 9].forEach((yv) => ctx.fillText(String(yv), leftBox.x - 5, toLY(yv)));

    // --- Right panel: Leverage Budget h_ii ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Hat-matrix leverage hᵢᵢ (Σhᵢᵢ = 2)', rightBox.x, rightBox.y - 22);

    // Cook's distance badge in top headroom
    const badgeY = rightBox.y + 2;
    const badgeTxt = `Cook's D₁₁ = ${cookD.toFixed(2)}  |  Δβ₁ = ${dSlope >= 0 ? '+' : ''}${dSlope.toFixed(2)}`;
    if (hlCook) {
      ctx.strokeStyle = rgba(T.amber, 0.30);
      ctx.lineWidth = 5.5;
      ctx.strokeRect(rightBox.x - 1, badgeY - 1, rightBox.w + 2, 28);
    }
    ctx.fillStyle = rgba(T.surface, 0.94);
    ctx.strokeStyle = rgba(hlCook ? T.amber : cookD > 1 ? T.crimson : T.teal, hlCook ? 0.98 : 0.85);
    ctx.lineWidth = hlCook ? 1.8 : 1.2;
    ctx.fillRect(rightBox.x, badgeY, rightBox.w, 26);
    ctx.strokeRect(rightBox.x, badgeY, rightBox.w, 26);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(hlCook ? T.amber : cookD > 1 ? T.crimson : T.teal, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, rightBox.x + rightBox.w / 2, badgeY + 13);

    const chartTop = badgeY + 40;
    const chartH = rightBox.y + rightBox.h - chartTop;
    const maxH = 1.0;
    const toRY = (hv: number) => chartTop + chartH - (clamp(hv, 0, maxH) / maxH) * chartH;

    // Reference lines: p/n = 0.18, 2p/n = 0.36 (lines behind bars, labels cleanly on top)
    const drawRefLine = (val: number, col: [number, number, number], boost = false) => {
      const ry = toRY(val);
      if (boost) {
        ctx.strokeStyle = rgba(col, 0.25);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(rightBox.x, ry);
        ctx.lineTo(rightBox.x + rightBox.w, ry);
        ctx.stroke();
      }
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(col, boost ? 1 : 0.82);
      ctx.lineWidth = boost ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, ry);
      ctx.lineTo(rightBox.x + rightBox.w, ry);
      ctx.stroke();
      ctx.restore();
    };
    const drawRefLabel = (val: number, lbl: string, col: [number, number, number], boost = false) => {
      const ry = toRY(val);
      ctx.font = `${boost ? '700 ' : ''}11px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(lbl).width + 6;
      const lx = rightBox.x + rightBox.w * 0.34;
      ctx.fillStyle = rgba(T.card, 0.94);
      ctx.fillRect(lx, ry - 15, tw, 13);
      ctx.fillStyle = rgba(col, boost ? 1 : 0.96);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(lbl, lx + 3, ry - 2);
    };
    drawRefLine(2 / 11, hlTrace ? T.blue : T.muted, hlTrace);
    drawRefLine(4 / 11, T.amber, hlCook);

    const slotW = rightBox.w / 11;
    const bw = Math.max(8, slotW * 0.66);
    for (let i = 0; i < 11; i++) {
      const cx = rightBox.x + (i + 0.5) * slotW;
      const by = toRY(fullFit.h[i]);
      const bh = chartTop + chartH - by;
      if ((i === 10 && hlLev) || (i < 10 && hlTrace)) {
        ctx.fillStyle = rgba(i === 10 ? T.crimson : T.blue, 0.24);
        ctx.fillRect(cx - bw / 2 - 2.5, by - 2.5, bw + 5, bh + 2.5);
      }
      ctx.fillStyle = i === 10
        ? rgba(T.crimson, hlTrace ? 0.85 : hlCook ? 0.72 : 0.94)
        : rgba(T.blue, hlTrace ? 0.95 : hlLev || hlCook ? 0.36 : 0.72);
      ctx.fillRect(cx - bw / 2, by, bw, bh);
      if (i === 10 && hlLev) {
        ctx.strokeStyle = rgba(T.crimson, 1);
        ctx.lineWidth = 1.8;
        ctx.strokeRect(cx - bw / 2, by, bw, bh);
      }
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = i === 10 ? rgba(T.crimson, 0.98) : rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      if (i === 0 || i === 4 || i === 9 || i === 10) {
        ctx.fillText(String(i + 1), cx, chartTop + chartH + 6);
      }
    }
    drawRefLabel(2 / 11, 'p/n = 0.18', hlTrace ? T.blue : T.muted, hlTrace);
    drawRefLabel(4 / 11, '2p/n = 0.36', T.amber, hlCook);

    // Value label cleanly above #11 bar
    const cx11 = rightBox.x + 10.5 * slotW;
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.crimson, 0.98);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(h11.toFixed(2), cx11 + bw / 2, Math.max(chartTop + 12, toRY(h11) - 3));

    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, chartTop + chartH);
    ctx.lineTo(rightBox.x + rightBox.w, chartTop + chartH);
    ctx.stroke();

    valLevX.textContent = `x = ${outX.toFixed(2)}`;
    valLevY.textContent = `y = ${outY.toFixed(2)}`;
    levReadout.textContent = `h₁₁ = ${h11.toFixed(3)} | e₁₁ = ${e11.toFixed(2)} | Δβ₁ = ${dSlope >= 0 ? '+' : ''}${dSlope.toFixed(3)} | D₁₁ = ${cookD.toFixed(2)}`;

    const eqKey = `${outX.toFixed(2)}|${outY.toFixed(2)}`;
    if (eqKey !== levEqKey) {
      levEqKey = eqKey;
      levEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Leverage</span>${renderInlineMath(`\\hl{leverage-arm}{crimson}{h_{11} = \\mathbf{${h11.toFixed(3)}}},\\quad \\hl{trace-budget}{blue}{\\sum_{i=1}^{11} h_{ii}} = ${trH.toFixed(2)} = p`, false)} &nbsp;(avg ${renderInlineMath('2/11 = 0.182', false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Influence</span>${renderInlineMath(`e_{11} = ${e11.toFixed(2)},\\quad \\Delta\\hat{\\beta}_1 = \\mathbf{${dSlope >= 0 ? '+' : ''}${dSlope.toFixed(3)}},\\quad \\hl{cooks-amplifier}{amber}{D_{11} = \\mathbf{${cookD.toFixed(2)}}}`, false)}</div>`;
    }
  }

  function updateOutFromPointer(ev: PointerEvent) {
    const rect = levCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    const { x, y, w, h, xLo, xHi, yLo, yHi } = levScatterRect;
    const rawX = xLo + ((lx - x) / w) * (xHi - xLo);
    const rawY = yLo + ((y + h - ly) / h) * (yHi - yLo);
    outX = clamp(Math.round(rawX * 4) / 4, 0.5, 11.0);
    outY = clamp(Math.round(rawY * 4) / 4, -1.0, 10.0);
    slLevX.value = outX.toFixed(2);
    slLevY.value = outY.toFixed(2);
    drawLeverage();
  }

  const onLevDown = (ev: PointerEvent) => {
    const rect = levCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    const { x, y, w, h } = levScatterRect;
    if (lx < x || lx > x + w || ly < y || ly > y + h) return;
    draggingOut = true;
    levCanvas.setPointerCapture(ev.pointerId);
    updateOutFromPointer(ev);
  };
  const onLevMove = (ev: PointerEvent) => {
    if (draggingOut) updateOutFromPointer(ev);
  };
  const onLevUp = () => {
    draggingOut = false;
  };
  levCanvas.addEventListener('pointerdown', onLevDown);
  levCanvas.addEventListener('pointermove', onLevMove);
  levCanvas.addEventListener('pointerup', onLevUp);
  levCanvas.addEventListener('pointercancel', onLevUp);

  levPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      outX = Number(btn.dataset.x ?? 9.5);
      outY = Number(btn.dataset.y ?? 2.0);
      slLevX.value = outX.toFixed(2);
      slLevY.value = outY.toFixed(2);
      drawLeverage();
    });
  });

  slLevX.addEventListener('input', () => {
    outX = Number(slLevX.value);
    drawLeverage();
  });
  slLevY.addEventListener('input', () => {
    outY = Number(slLevY.value);
    drawLeverage();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-sh-data').style.background = rgba(T.blue, 0.92);
    q('#sw-sh-hat').style.background = rgba(T.teal, 0.92);
    q('#sw-sh-cand').style.background = rgba(T.amber, 0.92);
    q('#sw-sh-res').style.background = rgba(T.crimson, 0.92);
    q('#sw-pl-y').style.background = rgba(T.blue, 0.92);
    q('#sw-pl-hat').style.background = rgba(T.amber, 0.92);
    q('#sw-pl-e').style.background = rgba(T.crimson, 0.92);
    q('#sw-pl-x1').style.background = rgba(T.teal, 0.92);
    q('#sw-pl-x2').style.background = rgba(T.purple, 0.92);
    q('#sw-lev-base').style.borderColor = rgba(T.blue, 0.92);
    q('#sw-lev-with').style.background = rgba(T.teal, 0.92);
    q('#sw-lev-out').style.background = rgba(T.crimson, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawShadow();
    drawPlane();
    drawLeverage();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });
  let lastW = Math.max(260, Math.floor(shCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([shCanvas, plCanvas, levCanvas], () => {
    const nextW = Math.max(260, Math.floor(shCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    shCanvas.removeEventListener('pointerdown', onShDown);
    shCanvas.removeEventListener('pointermove', onShMove);
    shCanvas.removeEventListener('pointerup', onShUp);
    shCanvas.removeEventListener('pointercancel', onShUp);
    plCanvas.removeEventListener('pointerdown', onPlDown);
    plCanvas.removeEventListener('pointermove', onPlMove);
    plCanvas.removeEventListener('pointerup', onPlUp);
    plCanvas.removeEventListener('pointercancel', onPlUp);
    levCanvas.removeEventListener('pointerdown', onLevDown);
    levCanvas.removeEventListener('pointermove', onLevMove);
    levCanvas.removeEventListener('pointerup', onLevUp);
    levCanvas.removeEventListener('pointercancel', onLevUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
