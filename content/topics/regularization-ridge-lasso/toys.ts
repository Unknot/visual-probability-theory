import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import { wireCodeDrawers, wireQuizCards } from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function linspace(a: number, b: number, n: number): number[] {
  if (n <= 1) return [a];
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

function standardizeColumns(raw: number[][]): number[][] {
  const n = raw.length;
  const p = raw[0].length;
  const out: number[][] = Array.from({ length: n }, () => new Array(p).fill(0));
  for (let j = 0; j < p; j++) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += raw[i][j];
    mean /= n;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const d = raw[i][j] - mean;
      v += d * d;
    }
    const sd = Math.sqrt(Math.max(1e-12, v / n));
    for (let i = 0; i < n; i++) out[i][j] = (raw[i][j] - mean) / sd;
  }
  return out;
}

function solveLinear(A: number[][], b: number[]): number[] {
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
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const diag = Math.abs(M[col][col]) < 1e-12 ? 1e-12 : M[col][col];
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / diag;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let c = r + 1; c < n; c++) s -= M[r][c] * x[c];
    x[r] = s / (Math.abs(M[r][r]) < 1e-12 ? 1e-12 : M[r][r]);
  }
  return x;
}

function invertMatrix(A: number[][]): number[][] {
  const n = A.length;
  const inv: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let c = 0; c < n; c++) {
    const e = new Array(n).fill(0);
    e[c] = 1;
    const col = solveLinear(A, e);
    for (let r = 0; r < n; r++) inv[r][c] = col[r];
  }
  return inv;
}

function spdLogDet(A: number[][]): number {
  const n = A.length;
  const L: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  let ld = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) {
        const d = Math.max(s, 1e-14);
        L[i][j] = Math.sqrt(d);
        ld += Math.log(d);
      } else {
        L[i][j] = s / L[j][j];
      }
    }
  }
  return ld;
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
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) T[j][i] = A[i][j];
  return T;
}

function matVec(A: number[][], v: number[]): number[] {
  return A.map((row) => row.reduce((s, val, i) => s + val * v[i], 0));
}

function softThresh(z: number, g: number): number {
  if (z > g) return z - g;
  if (z < -g) return z + g;
  return 0;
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

/** Exact 2D Ridge on H = [[1, r], [r, 1]] subject to ||b||_2 <= t. */
function solveRidge2D(bOls: [number, number], r: number, t: number): [number, number] {
  if (Math.hypot(bOls[0], bOls[1]) <= t) return [bOls[0], bOls[1]];
  const h0 = bOls[0] + r * bOls[1];
  const h1 = r * bOls[0] + bOls[1];
  const at = (lam: number): [number, number] => {
    const a = 1 + lam;
    const det = a * a - r * r;
    return [(a * h0 - r * h1) / det, (-r * h0 + a * h1) / det];
  };
  let lo = 0;
  let hi = 200;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (lo + hi);
    const p = at(mid);
    if (Math.hypot(p[0], p[1]) > t) lo = mid;
    else hi = mid;
  }
  return at(0.5 * (lo + hi));
}

function quadLoss2D(b: [number, number], bOls: [number, number], r: number): number {
  const dx = b[0] - bOls[0];
  const dy = b[1] - bOls[1];
  return dx * dx + 2 * r * dx * dy + dy * dy;
}

/** Exact 2D Lasso on H = [[1, r], [r, 1]] subject to ||b||_1 <= t. */
function solveLasso2D(bOls: [number, number], r: number, t: number): [number, number] {
  if (Math.abs(bOls[0]) + Math.abs(bOls[1]) <= t) return [bOls[0], bOls[1]];
  const candidates: Array<[number, number]> = [
    [t, 0],
    [-t, 0],
    [0, t],
    [0, -t],
  ];
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      const v0 = s1;
      const v1 = -s2;
      const p0 = 0;
      const p1 = s2 * t;
      const d0 = p0 - bOls[0];
      const d1 = p1 - bOls[1];
      const hd0 = d0 + r * d1;
      const hd1 = r * d0 + d1;
      const hv0 = v0 + r * v1;
      const hv1 = r * v0 + v1;
      const num = -(v0 * hd0 + v1 * hd1);
      const den = v0 * hv0 + v1 * hv1;
      const u = clamp(num / Math.max(den, 1e-12), 0, t);
      candidates.push([p0 + u * v0, p1 + u * v1]);
    }
  }
  let best = candidates[0];
  let bestQ = quadLoss2D(best, bOls, r);
  for (let i = 1; i < candidates.length; i++) {
    const qv = quadLoss2D(candidates[i], bOls, r);
    if (qv < bestQ) {
      bestQ = qv;
      best = candidates[i];
    }
  }
  return best;
}

function traceQuadEllipse(
  ctx: CanvasRenderingContext2D,
  center: [number, number],
  r: number,
  qLevel: number,
  toX: (x: number) => number,
  toY: (y: number) => number,
): void {
  // H = [[1, r], [r, 1]] has eigenvectors (1,1)/sqrt(2) with eval 1+r, (1,-1)/sqrt(2) with eval 1-r
  const a1 = Math.sqrt(Math.max(0, qLevel / (1 + r)));
  const a2 = Math.sqrt(Math.max(0, qLevel / (1 - r)));
  const s = Math.SQRT1_2;
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const th = (i / 96) * Math.PI * 2;
    const u = Math.cos(th) * a1;
    const v = Math.sin(th) * a2;
    const bx = center[0] + s * (u + v);
    const by = center[1] + s * (u - v);
    const px = toX(bx);
    const py = toY(by);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'reg-q1':
    'The $L_1$ diamond has sharp corners perched directly on the coordinate axes, so an expanding squared-error ellipse hits a corner (setting a coefficient to exact zero) for a wide range of orientations. The smooth $L_2$ circle has no corners, so tangency almost always falls off-axis with every weight nonzero.',
  'reg-q2':
    'Even though each prior $\\beta_j \\sim \\mathcal{N}(0, \\alpha_j^{-1})$ is smooth and Gaussian, optimizing marginal likelihood $p(\\mathbf{y} \\mid \\boldsymbol{\\alpha})$ sends $\\alpha_j \\to \\infty$ whenever a predictor fails to pay for its Occam volume penalty. That collapses prior variance $\\alpha_j^{-1} \\to 0$ and pins posterior mean $\\mu_j \\to 0$.',
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Expanding Loss Ellipses: Smooth L2 Ball vs. Pointy L1 Diamond
  // =========================================================================
  const geoCanvas = q<HTMLCanvasElement>('#canvas-reg-geo');
  const regPresetBtns = qa<HTMLButtonElement>('.reg-preset');
  const slRegT = q<HTMLInputElement>('#sl-reg-t');
  const slRegR = q<HTMLInputElement>('#sl-reg-r');
  const valRegT = q<HTMLElement>('#val-reg-t');
  const valRegR = q<HTMLElement>('#val-reg-r');
  const regGeoReadout = q<HTMLElement>('#reg-geo-readout');
  const regGeoEq = q<HTMLElement>('#reg-geo-eq');

  const geoState = { b1: 2.1, b2: 0.7, r: 0.65, t: 1.25 };
  let geoLeftBox = { x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, scale: 1 };
  let geoRightBox = { x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, scale: 1 };
  let draggingGeo: 'none' | 'left' | 'right' = 'none';

  function drawGeo() {
    const rectW = Math.max(260, Math.floor(geoCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(geoCanvas, cssH);
    const { ctx, w, h } = fitCanvas(geoCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { b1, b2, r, t } = geoState;
    const bOls: [number, number] = [b1, b2];
    const bRidge = solveRidge2D(bOls, r, t);
    const bLasso = solveLasso2D(bOls, r, t);
    const qRidge = quadLoss2D(bRidge, bOls, r);
    const qLasso = quadLoss2D(bLasso, bOls, r);
    const isSparse = Math.abs(bLasso[0]) < 1e-4 || Math.abs(bLasso[1]) < 1e-4;

    const padL = 18;
    const padR = 18;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 246 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) / 2), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 246 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    const span = 2.95;
    const setupPanel = (
      box: { x: number; y: number; w: number; h: number },
      title: string,
      isLasso: boolean,
    ) => {
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const scale = (Math.min(box.w, box.h) * 0.46) / span;
      const toX = (vx: number) => cx + vx * scale;
      const toY = (vy: number) => cy - vy * scale;

      ctx.fillStyle = rgba(T.surface, 0.55);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x, box.y, box.w, box.h);

      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(title, box.x, box.y - 10);

      // Axes
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(box.x, cy);
      ctx.lineTo(box.x + box.w, cy);
      ctx.moveTo(cx, box.y);
      ctx.lineTo(cx, box.y + box.h);
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();

      // Constraint region
      if (!isLasso) {
        ctx.beginPath();
        ctx.arc(cx, cy, t * scale, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.blue, 0.2);
        ctx.fill();
        ctx.strokeStyle = rgba(T.blue, 0.95);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(toX(t), cy);
        ctx.lineTo(cx, toY(t));
        ctx.lineTo(toX(-t), cy);
        ctx.lineTo(cx, toY(-t));
        ctx.closePath();
        ctx.fillStyle = rgba(T.teal, 0.22);
        ctx.fill();
        ctx.strokeStyle = rgba(T.teal, 0.95);
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // Expanding loss contours
      const qSol = isLasso ? qLasso : qRidge;
      const mults = [0.18, 0.5, 1.0, 1.65];
      for (const m of mults) {
        if (qSol < 1e-4) continue;
        traceQuadEllipse(ctx, bOls, r, qSol * m, toX, toY);
        const isKiss = m === 1.0;
        ctx.setLineDash(isKiss ? [] : [4, 4]);
        ctx.strokeStyle = isKiss ? rgba(T.amber, 0.98) : rgba(T.amber, 0.36);
        ctx.lineWidth = isKiss ? 2.2 : 1.2;
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // OLS center (draggable) with affordance ring
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = rgba(T.crimson, 0.55);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(toX(bOls[0]), toY(bOls[1]), 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.beginPath();
      ctx.arc(toX(bOls[0]), toY(bOls[1]), 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      const olsPx = toX(bOls[0]);
      const olsPy = toY(bOls[1]);
      ctx.textAlign = bOls[0] > 1.2 ? 'right' : 'left';
      ctx.fillText('OLS (drag)', olsPx + (bOls[0] > 1.2 ? -12 : 12), olsPy + (bOls[1] > 1.8 ? 14 : -9));

      // Solution point + outward normal / Lasso normal-cone wedge
      const sol = isLasso ? bLasso : bRidge;
      const onBound = qSol > 1e-4;
      if (onBound) {
        const sx = toX(sol[0]);
        const sy = toY(sol[1]);
        const gx = -(sol[0] - bOls[0] + r * (sol[1] - bOls[1]));
        const gy = -(r * (sol[0] - bOls[0]) + (sol[1] - bOls[1]));
        const gLen = Math.hypot(gx, gy) || 1;
        const gux = gx / gLen;
        const guy = gy / gLen;
        if (isLasso && isSparse) {
          // 90-degree outward normal cone wedge at diamond corner
          const ang = Math.atan2(-sol[1], sol[0]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.arc(sx, sy, 34, ang - Math.PI / 4, ang + Math.PI / 4);
          ctx.closePath();
          ctx.fillStyle = rgba(T.teal, 0.22);
          ctx.fill();
          ctx.strokeStyle = rgba(T.teal, 0.65);
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          // Smooth outward normal ray (unique tangent direction)
          const nx = isLasso ? (sol[0] >= 0 ? 1 : -1) * Math.SQRT1_2 : sol[0] / Math.max(t, 1e-6);
          const ny = isLasso ? (sol[1] >= 0 ? 1 : -1) * Math.SQRT1_2 : sol[1] / Math.max(t, 1e-6);
          ctx.strokeStyle = isLasso ? rgba(T.teal, 0.85) : rgba(T.blue, 0.85);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + nx * 28, sy - ny * 28);
          ctx.stroke();
        }
        // Negative loss gradient direction (-∇Q)
        ctx.strokeStyle = rgba(T.crimson, 0.9);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + gux * 26, sy - guy * 26);
        ctx.stroke();
      }

      ctx.fillStyle = isLasso ? rgba(T.teal, 1) : rgba(T.blue, 1);
      ctx.beginPath();
      ctx.arc(toX(sol[0]), toY(sol[1]), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();

      const labelLines = isLasso
        ? [
            { text: `β̂ = (${sol[0].toFixed(2)}, ${sol[1].toFixed(2)})`, color: rgba(T.teal, 1) },
            ...(isSparse ? [{ text: 'Corner hit: EXACT ZERO!', color: rgba(T.crimson, 0.95) }] : []),
          ]
        : [{ text: `β̂ = (${sol[0].toFixed(2)}, ${sol[1].toFixed(2)})`, color: rgba(T.blue, 0.95) }];

      drawTextPill(ctx, labelLines, box.x + 8, box.y + 8, rgba(T.bg, 0.88));

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('β₁', box.x + box.w - 6, cy + 14);
      ctx.textAlign = 'left';
      ctx.fillText('β₂', cx + 6, box.y + 14);

      return { ...box, cx, cy, scale };
    };

    geoLeftBox = setupPanel(lBox, 'Ridge (L₂ Circle — Smooth Shrink)', false);
    geoRightBox = setupPanel(rBox, 'Lasso (L₁ Diamond — Sparse Corner)', true);

    valRegT.textContent = t.toFixed(2);
    valRegR.textContent = `${r >= 0 ? '+' : ''}${r.toFixed(2)}`;
    regGeoReadout.textContent = `OLS=(${b1.toFixed(2)}, ${b2.toFixed(2)}) · Ridge=(${bRidge[0].toFixed(3)}, ${bRidge[1].toFixed(3)}) Q=${qRidge.toFixed(2)} · Lasso=(${bLasso[0].toFixed(3)}, ${bLasso[1].toFixed(3)}) Q=${qLasso.toFixed(2)}`;
    regGeoEq.innerHTML = renderInlineMath(
      `\\hat{\\boldsymbol{\\beta}}_{\\mathrm{Ridge}} = (${bRidge[0].toFixed(3)},\\; ${bRidge[1].toFixed(3)}), \\qquad \\hat{\\boldsymbol{\\beta}}_{\\mathrm{Lasso}} = (${bLasso[0].toFixed(3)},\\; ${bLasso[1].toFixed(3)})`,
    );
  }

  function setOlsFromPointer(ev: PointerEvent, box: typeof geoLeftBox) {
    const rect = geoCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    geoState.b1 = clamp(Math.round(((px - box.cx) / box.scale) * 20) / 20, -2.5, 2.5);
    geoState.b2 = clamp(Math.round((-(py - box.cy) / box.scale) * 20) / 20, -2.5, 2.5);
    regPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawGeo();
  }

  const onGeoDown = (ev: PointerEvent) => {
    const rect = geoCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= geoLeftBox.x && px <= geoLeftBox.x + geoLeftBox.w &&
      py >= geoLeftBox.y && py <= geoLeftBox.y + geoLeftBox.h
    ) {
      draggingGeo = 'left';
      geoCanvas.setPointerCapture(ev.pointerId);
      setOlsFromPointer(ev, geoLeftBox);
    } else if (
      px >= geoRightBox.x && px <= geoRightBox.x + geoRightBox.w &&
      py >= geoRightBox.y && py <= geoRightBox.y + geoRightBox.h
    ) {
      draggingGeo = 'right';
      geoCanvas.setPointerCapture(ev.pointerId);
      setOlsFromPointer(ev, geoRightBox);
    }
  };
  const onGeoMove = (ev: PointerEvent) => {
    if (draggingGeo === 'left') setOlsFromPointer(ev, geoLeftBox);
    else if (draggingGeo === 'right') setOlsFromPointer(ev, geoRightBox);
  };
  const onGeoUp = () => {
    draggingGeo = 'none';
  };
  geoCanvas.addEventListener('pointerdown', onGeoDown);
  geoCanvas.addEventListener('pointermove', onGeoMove);
  geoCanvas.addEventListener('pointerup', onGeoUp);
  geoCanvas.addEventListener('pointercancel', onGeoUp);

  regPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      regPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const p = btn.dataset.preset;
      if (p === 'corner') Object.assign(geoState, { b1: 2.1, b2: 0.7, r: 0.65, t: 1.25 });
      else if (p === 'uncorr') Object.assign(geoState, { b1: 2.0, b2: 0.8, r: 0.0, t: 1.25 });
      else if (p === 'collinear') Object.assign(geoState, { b1: 2.2, b2: -0.5, r: 0.85, t: 1.1 });
      else if (p === 'active') Object.assign(geoState, { b1: 1.6, b2: 1.5, r: 0.2, t: 1.4 });
      slRegT.value = geoState.t.toFixed(2);
      slRegR.value = geoState.r.toFixed(2);
      drawGeo();
    });
  });
  slRegT.addEventListener('input', () => {
    geoState.t = Number(slRegT.value);
    regPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawGeo();
  });
  slRegR.addEventListener('input', () => {
    geoState.r = Number(slRegR.value);
    regPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawGeo();
  });

  // =========================================================================
  // Stage 02 — 1D Shrinkage Rules & 5-Feature Regularization Paths
  // =========================================================================
  const rpCanvas = q<HTMLCanvasElement>('#canvas-reg-path');
  const rpModeBtns = qa<HTMLButtonElement>('.rp-mode');
  const slRpLam = q<HTMLInputElement>('#sl-rp-lam');
  const slRpSig = q<HTMLInputElement>('#sl-rp-sig');
  const valRpLam = q<HTMLElement>('#val-rp-lam');
  const valRpSig = q<HTMLElement>('#val-rp-sig');
  const rpReadout = q<HTMLElement>('#rp-readout');
  const rpEq = q<HTMLElement>('#rp-eq');

  const RP_N = 24;
  const RP_P = 5;
  const rpT = linspace(-1, 1, RP_N);
  const rpX = standardizeColumns(
    rpT.map((t) => [
      Math.sin(2.0 * t),
      Math.cos(3.1 * t),
      0.55 * Math.sin(2.0 * t) + 0.835 * Math.sin(4.8 * t),
      Math.cos(6.7 * t),
      Math.sin(8.9 * t),
    ]),
  );
  const rpEpsRaw = rpT.map((t) => Math.sin(13.7 * t * t + 3.1 * t) + 0.7 * Math.cos(29.3 * t - 0.5));
  const rpEpsMean = rpEpsRaw.reduce((a, b) => a + b, 0) / RP_N;
  const rpEpsSd = Math.sqrt(rpEpsRaw.reduce((s, v) => s + (v - rpEpsMean) ** 2, 0) / (RP_N - 1));
  const rpEps = rpEpsRaw.map((v) => (v - rpEpsMean) / rpEpsSd);
  const rpWTrue = [1.5, -1.1, 0, 0, 0];
  const rpXT = transpose(rpX);
  const rpXtXn = matMul(rpXT, rpX).map((row) => row.map((v) => v / RP_N));

  function solveRidgePath(y: number[], lam: number): number[] {
    const A = rpXtXn.map((row, i) => row.map((v, j) => v + (i === j ? lam : 0)));
    const b = matVec(rpXT, y).map((v) => v / RP_N);
    return solveLinear(A, b);
  }

  function solveLassoPath(y: number[], lam: number): number[] {
    const beta = new Array(RP_P).fill(0);
    const pred = new Array(RP_N).fill(0);
    for (let it = 0; it < 120; it++) {
      for (let j = 0; j < RP_P; j++) {
        const old = beta[j];
        let z = 0;
        for (let i = 0; i < RP_N; i++) {
          const rNoJ = y[i] - pred[i] + rpX[i][j] * old;
          z += rpX[i][j] * rNoJ;
        }
        const next = softThresh(z / RP_N, lam);
        const diff = next - old;
        if (Math.abs(diff) > 1e-12) {
          for (let i = 0; i < RP_N; i++) pred[i] += rpX[i][j] * diff;
          beta[j] = next;
        }
      }
    }
    return beta;
  }

  const rpState = { mode: 'lasso' as 'lasso' | 'ridge' | 'both', lam: 0.35, sig: 0.55 };

  function drawPaths() {
    const rectW = Math.max(260, Math.floor(rpCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(rpCanvas, cssH);
    const { ctx, w, h } = fitCanvas(rpCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { mode, lam, sig } = rpState;
    const y = rpX.map((row, i) =>
      row.reduce((s, v, j) => s + v * rpWTrue[j], 0) + sig * rpEps[i],
    );

    const padL = 34;
    const padR = 16;
    const gap = stacked ? 42 : 42;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 224 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.45), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: 1D shrinkage curves (Gaussian L2 vs Laplace L1)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1D Shrinkage Rule & Prior Shapes', lBox.x, lBox.y - 10);

    // Compact top prior-shape inset (Gaussian bell vs Laplace cusp)
    const insetH = 52;
    const insetBase = lBox.y + insetH - 8;
    const insetPlotH = insetH - 18;
    const spanX = 2.4;
    const toLX = (vx: number) => lBox.x + ((vx + spanX) / (2 * spanX)) * lBox.w;
    const shrinkTop = lBox.y + insetH + 4;
    const shrinkH = lBox.h - insetH - 8;
    const toLY = (vy: number) => shrinkTop + shrinkH / 2 - (vy / spanX) * (shrinkH * 0.44);

    // Inset separator & prior curves
    ctx.strokeStyle = rgba(T.border, 0.75);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, insetBase);
    ctx.lineTo(lBox.x + lBox.w, insetBase);
    ctx.stroke();

    // Gaussian prior p(b) ~ exp(-b^2 / 2)
    ctx.strokeStyle = rgba(T.blue, 0.92);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const z = -spanX + (i / 80) * (2 * spanX);
      const yv = insetBase - Math.exp(-0.5 * z * z) * insetPlotH * 0.78;
      if (i === 0) ctx.moveTo(toLX(z), yv);
      else ctx.lineTo(toLX(z), yv);
    }
    ctx.stroke();

    // Laplace prior p(b) ~ exp(-|b|) (sharp cusp at 0)
    ctx.strokeStyle = rgba(T.teal, 0.98);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const z = -spanX + (i / 80) * (2 * spanX);
      const yv = insetBase - Math.exp(-Math.abs(z) * 1.15) * insetPlotH * 0.96;
      if (i === 0) ctx.moveTo(toLX(z), yv);
      else ctx.lineTo(toLX(z), yv);
    }
    ctx.stroke();

    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.blue, 0.95);
    ctx.fillText('Gaussian bell', lBox.x + 8, lBox.y + 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText('Laplace cusp', lBox.x + lBox.w - 8, lBox.y + 13);

    // Dead-zone [-lam, +lam]
    ctx.fillStyle = rgba(T.teal, 0.14);
    ctx.fillRect(
      toLX(-Math.min(lam, spanX)),
      shrinkTop,
      toLX(Math.min(lam, spanX)) - toLX(-Math.min(lam, spanX)),
      shrinkH,
    );

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.moveTo(toLX(0), shrinkTop);
    ctx.lineTo(toLX(0), lBox.y + lBox.h);
    ctx.stroke();

    // 45-degree OLS reference
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toLX(-spanX), toLY(-spanX));
    ctx.lineTo(toLX(spanX), toLY(spanX));
    ctx.stroke();
    ctx.setLineDash([]);

    // Ridge curve
    ctx.strokeStyle = rgba(T.blue, 0.92);
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const z = -spanX + (i / 80) * (2 * spanX);
      const px = toLX(z);
      const py = toLY(z / (1 + lam));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Lasso soft-threshold curve
    ctx.strokeStyle = rgba(T.teal, 0.98);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const z = -spanX + (i / 120) * (2 * spanX);
      const px = toLX(z);
      const py = toLY(softThresh(z, lam));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: 'Lasso: dead-zone = 0', color: rgba(T.teal, 1) },
        { text: 'Ridge: scale 1/(1+λ)', color: rgba(T.blue, 0.95) },
      ],
      lBox.x + 8,
      shrinkTop + 4,
      rgba(T.bg, 0.88),
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const tx of [-2, 0, 2]) ctx.fillText(`${tx}`, toLX(tx), lBox.y + lBox.h + 15);
    ctx.textAlign = 'right';
    for (const ty of [-2, 0, 2]) ctx.fillText(`${ty}`, lBox.x - 5, toLY(ty) + 4);

    // Right panel: 5-feature path vs lambda
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const rTitle =
      mode === 'lasso'
        ? 'Lasso Path (Noise Snaps to Zero)'
        : mode === 'ridge'
          ? 'Ridge Path (Smooth Decay)'
          : 'Lasso (Solid) vs. Ridge (Dashed)';
    ctx.fillText(rTitle, rBox.x, rBox.y - 10);

    const maxLam = 1.65;
    const gridN = 34;
    const lams = linspace(0, maxLam, gridN);
    const lassoGrid = lams.map((l) => solveLassoPath(y, l));
    const ridgeGrid = lams.map((l) => solveRidgePath(y, l));
    const curLasso = solveLassoPath(y, lam);
    const curRidge = solveRidgePath(y, lam);
    const activeLasso = curLasso.filter((v) => Math.abs(v) > 1e-4).length;

    const toRX = (lv: number) => rBox.x + 12 + (lv / maxLam) * (rBox.w - 24);
    const ySpan = 1.85;
    const toRY = (bv: number) => rBox.y + rBox.h / 2 - (bv / ySpan) * (rBox.h * 0.43);

    // Zero baseline
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(rBox.x, toRY(0));
    ctx.lineTo(rBox.x + rBox.w, toRY(0));
    ctx.stroke();

    const drawFeaturePaths = (grid: number[][], dashed: boolean, alpha: number) => {
      ctx.setLineDash(dashed ? [4, 4] : []);
      for (let j = 0; j < RP_P; j++) {
        const isSignal = j < 2;
        ctx.strokeStyle = isSignal ? rgba(j === 0 ? T.teal : T.blue, alpha) : rgba(T.amber, alpha * 0.85);
        ctx.lineWidth = isSignal ? 2.3 : 1.7;
        ctx.beginPath();
        for (let k = 0; k < gridN; k++) {
          const px = toRX(lams[k]);
          const py = toRY(clamp(grid[k][j], -2.2, 2.2));
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    };

    if (mode === 'lasso') drawFeaturePaths(lassoGrid, false, 0.95);
    else if (mode === 'ridge') drawFeaturePaths(ridgeGrid, false, 0.95);
    else {
      drawFeaturePaths(ridgeGrid, true, 0.65);
      drawFeaturePaths(lassoGrid, false, 0.95);
    }

    // Label true signal lines x1, x2 at lambda = 0
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText('x₁', toRX(0) + 4, toRY(lassoGrid[0][0]) - 5);
    ctx.fillStyle = rgba(T.blue, 0.95);
    ctx.fillText('x₂', toRX(0) + 4, toRY(lassoGrid[0][1]) + 13);

    // Active lambda cursor
    const cxL = toRX(lam);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.crimson, 0.88);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cxL, rBox.y + 6);
    ctx.lineTo(cxL, rBox.y + rBox.h - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    const curVec = mode === 'ridge' ? curRidge : curLasso;
    for (let j = 0; j < RP_P; j++) {
      ctx.fillStyle = j < 2 ? rgba(j === 0 ? T.teal : T.blue, 1) : rgba(T.amber, 1);
      ctx.beginPath();
      ctx.arc(cxL, toRY(clamp(curVec[j], -2.2, 2.2)), 4.0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawTextPill(
      ctx,
      [
        {
          text: mode === 'ridge' ? `Active: 5 / 5 (never 0)` : `Lasso active: ${activeLasso} / 5`,
          color: rgba(T.crimson, 0.95),
        },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const lv of [0, 0.4, 0.8, 1.2, 1.6]) ctx.fillText(lv.toFixed(1), toRX(lv), rBox.y + rBox.h + 15);
    ctx.textAlign = 'right';
    for (const ty of [-1, 0, 1]) ctx.fillText(`${ty}`, rBox.x - 5, toRY(ty) + 4);

    valRpLam.textContent = lam.toFixed(2);
    valRpSig.textContent = sig.toFixed(2);
    rpReadout.textContent = `λ=${lam.toFixed(2)} · Lasso=(${curLasso.map((v) => v.toFixed(2)).join(', ')}) [${activeLasso}/5 active] · Ridge=[5/5 active]`;
    rpEq.innerHTML = renderInlineMath(
      `\\lambda = ${lam.toFixed(2)}:\\quad \\text{Lasso nonzero} = ${activeLasso}/5, \\qquad \\text{Ridge} = (${curRidge[0].toFixed(2)},\\, ${curRidge[1].toFixed(2)},\\, ${curRidge[2].toFixed(2)},\\, ${curRidge[3].toFixed(2)},\\, ${curRidge[4].toFixed(2)})`,
    );
  }

  rpModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rpModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      rpState.mode = (btn.dataset.mode as 'lasso' | 'ridge' | 'both') ?? 'lasso';
      drawPaths();
    });
  });
  slRpLam.addEventListener('input', () => {
    rpState.lam = Number(slRpLam.value);
    drawPaths();
  });
  slRpSig.addEventListener('input', () => {
    rpState.sig = Number(slRpSig.value);
    drawPaths();
  });

  // =========================================================================
  // Stage 03 — MacKay's Evidence Tuning & Automatic Relevance Determination
  // =========================================================================
  const ardCanvas = q<HTMLCanvasElement>('#canvas-reg-ard');
  const ardPresetBtns = qa<HTMLButtonElement>('.ard-preset');
  const ardActBtns = qa<HTMLButtonElement>('.ard-act');
  const slArdIter = q<HTMLInputElement>('#sl-ard-iter');
  const slArdSig = q<HTMLInputElement>('#sl-ard-sig');
  const valArdIter = q<HTMLElement>('#val-ard-iter');
  const valArdSig = q<HTMLElement>('#val-ard-sig');
  const ardReadout = q<HTMLElement>('#ard-readout');
  const ardEq = q<HTMLElement>('#ard-eq');

  const ARD_N = 16;
  const ARD_P = 6;
  const ardT = linspace(-1, 1, ARD_N);
  const ardX = standardizeColumns(
    ardT.map((t) => [
      Math.sin(2.0 * t),
      Math.cos(3.1 * t),
      0.8 * Math.sin(2.0 * t) + 0.6 * Math.sin(4.7 * t),
      0.75 * Math.cos(3.1 * t) + 0.66 * Math.cos(6.5 * t),
      0.7 * Math.sin(4.7 * t) + 0.71 * Math.sin(8.3 * t),
      Math.cos(10.1 * t),
    ]),
  );
  const ardEpsRaw = ardT.map((t) => Math.sin(13.7 * t * t + 3.1 * t) + 0.7 * Math.cos(29.3 * t - 0.5));
  const ardEpsMean = ardEpsRaw.reduce((a, b) => a + b, 0) / ARD_N;
  const ardEpsSd = Math.sqrt(ardEpsRaw.reduce((s, v) => s + (v - ardEpsMean) ** 2, 0) / (ARD_N - 1));
  const ardEps = ardEpsRaw.map((v) => (v - ardEpsMean) / ardEpsSd);
  const ardXT = transpose(ardX);
  const ardXtX = matMul(ardXT, ardX);
  const ardXXt = matMul(ardX, ardXT);

  // Eigenvalues of X^T X via Jacobi iterations (small 6x6 symmetric matrix)
  function symEigenvalues(M: number[][]): number[] {
    const n = M.length;
    const A = M.map((row) => [...row]);
    for (let sweep = 0; sweep < 40; sweep++) {
      let maxOff = 0;
      let p = 0;
      let qIdx = 1;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const v = Math.abs(A[i][j]);
          if (v > maxOff) {
            maxOff = v;
            p = i;
            qIdx = j;
          }
        }
      }
      if (maxOff < 1e-12) break;
      const app = A[p][p];
      const aqq = A[qIdx][qIdx];
      const apq = A[p][qIdx];
      const tau = (aqq - app) / (2 * apq);
      const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;
      A[p][p] = app - t * apq;
      A[qIdx][qIdx] = aqq + t * apq;
      A[p][qIdx] = 0;
      A[qIdx][p] = 0;
      for (let r = 0; r < n; r++) {
        if (r === p || r === qIdx) continue;
        const arp = A[r][p];
        const arq = A[r][qIdx];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][qIdx] = s * arp + c * arq;
        A[qIdx][r] = A[r][qIdx];
      }
    }
    return A.map((row, i) => Math.max(0, row[i]));
  }
  const ardEigVals = symEigenvalues(ardXtX);

  const ARD_W: Record<string, number[]> = {
    '2sig': [1.0, -0.8, 0, 0, 0, 0],
    '3sig': [1.0, -0.8, 0.65, 0, 0, 0],
    high: [1.0, -0.8, 0, 0, 0, 0],
  };
  const ardState = { preset: '2sig', iter: 20, sig: 1.0 };

  function drawArd() {
    const rectW = Math.max(260, Math.floor(ardCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(ardCanvas, cssH);
    const { ctx, w, h } = fitCanvas(ardCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const wTrue = ARD_W[ardState.preset];
    const sig = ardState.sig;
    const sig2 = sig * sig;
    const y = ardX.map((row, i) =>
      row.reduce((s, v, j) => s + v * wTrue[j], 0) + sig * ardEps[i],
    );
    const Xty = matVec(ardXT, y);
    const XtXw = matVec(ardXtX, wTrue);
    const wOls = solveLinear(
      ardXtX.map((row, i) => row.map((v, j) => v + (i === j ? 1e-6 : 0))),
      Xty,
    );

    // Isotropic log-evidence & oracle expected test MSE over log10(lambda) in [-1, 2.5]
    const nLam = 61;
    const logLams = linspace(-1, 2.5, nLam);
    const lams = logLams.map((lv) => Math.pow(10, lv));
    const logEvs: number[] = [];
    const expMses: number[] = [];
    for (let k = 0; k < nLam; k++) {
      const lam = lams[k];
      const C = ardXXt.map((row, i) => row.map((v, j) => sig2 * (v / lam + (i === j ? 1 : 0))));
      const ld = spdLogDet(C);
      const invCy = solveLinear(C, y);
      let quad = 0;
      for (let i = 0; i < ARD_N; i++) quad += y[i] * invCy[i];
      logEvs.push(-0.5 * (ARD_N * Math.log(2 * Math.PI) + ld + quad));

      const A = ardXtX.map((row, i) => row.map((v, j) => v + (i === j ? lam : 0)));
      const bMean = solveLinear(A, XtXw);
      const diff = bMean.map((v, j) => v - wTrue[j]);
      const xDiff = matVec(ardX, diff);
      let bias2 = 0;
      for (let i = 0; i < ARD_N; i++) bias2 += xDiff[i] * xDiff[i];
      bias2 /= ARD_N;
      let vSum = 0;
      for (let j = 0; j < ARD_P; j++) {
        const s = ardEigVals[j] / (ardEigVals[j] + lam);
        vSum += s * s;
      }
      expMses.push(bias2 + (sig2 / ARD_N) * vSum + sig2);
    }

    let iEv = 0;
    let iMse = 0;
    for (let k = 1; k < nLam; k++) {
      if (logEvs[k] > logEvs[iEv]) iEv = k;
      if (expMses[k] < expMses[iMse]) iMse = k;
    }
    const lamStar = lams[iEv];
    const gammaIso = ardEigVals.reduce((s, ev) => s + ev / (ev + lamStar), 0);

    // Run MacKay ARD fixed-point updates for ardState.iter steps
    const alpha = new Array(ARD_P).fill(1.0);
    let mu = new Array(ARD_P).fill(0);
    let gam = new Array(ARD_P).fill(0);
    for (let it = 0; it <= ardState.iter; it++) {
      const A = ardXtX.map((row, i) =>
        row.map((v, j) => v / sig2 + (i === j ? alpha[i] : 0)),
      );
      const S = invertMatrix(A);
      mu = matVec(S, Xty.map((v) => v / sig2));
      gam = alpha.map((aj, j) => clamp(1 - aj * S[j][j], 0, 1));
      if (it < ardState.iter) {
        for (let j = 0; j < ARD_P; j++) {
          alpha[j] = Math.min(1e6, Math.max(1e-6, gam[j]) / Math.max(mu[j] * mu[j], 1e-12));
        }
      }
    }
    const sumGam = gam.reduce((a, b) => a + b, 0);

    const padL = 34;
    const padR = 16;
    const gap = stacked ? 42 : 42;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 224 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.49), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: Evidence peak vs. Oracle Expected Test MSE
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Evidence Peak vs. Test MSE Valley', lBox.x, lBox.y - 10);

    const toLX = (ll: number) => lBox.x + 12 + ((ll + 1) / 3.5) * (lBox.w - 24);
    const evMin = Math.min(...logEvs);
    const evMax = Math.max(...logEvs);
    const evSpan = Math.max(1e-3, evMax - evMin);
    const mseMin = Math.min(...expMses);
    const mseMax = Math.max(...expMses);
    const mseSpan = Math.max(1e-3, mseMax - mseMin);

    const toEvY = (v: number) => lBox.y + lBox.h - 24 - ((v - evMin) / evSpan) * (lBox.h - 46);
    const toMseY = (v: number) => lBox.y + lBox.h - 24 - ((v - mseMin) / mseSpan) * (lBox.h - 46);

    // Oracle MSE curve (dashed amber)
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < nLam; k++) {
      const px = toLX(logLams[k]);
      const py = toMseY(expMses[k]);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Log-evidence curve (solid teal)
    ctx.strokeStyle = rgba(T.teal, 0.98);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let k = 0; k < nLam; k++) {
      const px = toLX(logLams[k]);
      const py = toEvY(logEvs[k]);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Peak markers
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(toLX(logLams[iEv]), toEvY(logEvs[iEv]), 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = rgba(T.amber, 1);
    ctx.beginPath();
    ctx.arc(toLX(logLams[iMse]), toMseY(expMses[iMse]), 4.6, 0, Math.PI * 2);
    ctx.fill();

    drawTextPill(
      ctx,
      [
        { text: `λ* = ${lamStar.toFixed(2)} (γ=${gammaIso.toFixed(2)})`, color: rgba(T.teal, 1) },
        { text: `Oracle λ = ${lams[iMse].toFixed(2)}`, color: rgba(T.amber, 0.98) },
      ],
      lBox.x + 8,
      lBox.y + lBox.h - 60,
      rgba(T.bg, 0.88),
    );

    // Dual-axis scale pills so learners never confuse independent y-axes
    drawTextPill(
      ctx,
      [{ text: '↑ Log Evidence', color: rgba(T.teal, 1) }],
      lBox.x + 6,
      lBox.y + 6,
      rgba(T.bg, 0.86),
    );
    drawTextPill(
      ctx,
      [{ text: '↓ Test MSE', color: rgba(T.amber, 0.98) }],
      lBox.x + lBox.w - 6,
      lBox.y + 6,
      rgba(T.bg, 0.86),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const ll of [-1, 0, 1, 2]) ctx.fillText(`10^${ll}`, toLX(ll), lBox.y + lBox.h + 15);
    ctx.fillText('λ', lBox.x + lBox.w - 8, lBox.y + lBox.h - 6);

    // Right panel: 6-feature OLS vs ARD weights
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`MacKay ARD Weights (iter = ${ardState.iter})`, rBox.x, rBox.y - 10);

    const maxAbs = Math.max(1.25, ...wOls.map(Math.abs), ...mu.map(Math.abs)) * 1.15;
    const zeroY = rBox.y + rBox.h * 0.52;
    const halfH = rBox.h * 0.36;
    const toBY = (v: number) => zeroY - (v / maxAbs) * halfH;

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(rBox.x + 8, zeroY);
    ctx.lineTo(rBox.x + rBox.w - 8, zeroY);
    ctx.stroke();

    const slotW = (rBox.w - 24) / ARD_P;
    const barW = Math.min(18, Math.floor(slotW * 0.34));
    for (let j = 0; j < ARD_P; j++) {
      const cx = rBox.x + 12 + (j + 0.5) * slotW;
      // OLS bar
      const oTop = Math.min(zeroY, toBY(wOls[j]));
      const oH = Math.abs(toBY(wOls[j]) - zeroY);
      ctx.fillStyle = rgba(T.muted, 0.42);
      ctx.fillRect(cx - barW - 1, oTop, barW, Math.max(1, oH));

      // ARD bar
      const isTrue = Math.abs(wTrue[j]) > 1e-4;
      const aTop = Math.min(zeroY, toBY(mu[j]));
      const aH = Math.abs(toBY(mu[j]) - zeroY);
      ctx.fillStyle = isTrue ? rgba(T.teal, 0.92) : rgba(T.crimson, 0.85);
      ctx.fillRect(cx + 1, aTop, barW, Math.max(1.5, aH));

      // Feature label & pruned badge
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`x${j + 1}`, cx, rBox.y + rBox.h - 10);

      // Dashed ground-truth target tick on true signals
      if (isTrue) {
        const ty = toBY(wTrue[j]);
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = rgba(T.fg, 0.82);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx - barW - 3, ty);
        ctx.lineTo(cx + barW + 3, ty);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const pruned = Math.abs(mu[j]) < 0.005;
      ctx.fillStyle = pruned ? rgba(T.muted, 0.9) : rgba(T.teal, 1);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(pruned ? '0' : `γ=${gam[j].toFixed(1)}`, cx, rBox.y + 18);
    }

    drawTextPill(
      ctx,
      [{ text: '--- = w_true', color: rgba(T.fg, 0.85) }],
      rBox.x + rBox.w - 6,
      rBox.y + rBox.h - 46,
      rgba(T.bg, 0.86),
      'right',
    );

    const activeArd = mu.filter((v) => Math.abs(v) >= 0.005).length;
    valArdIter.textContent = `iter = ${ardState.iter}`;
    valArdSig.textContent = sig.toFixed(2);
    ardReadout.textContent = `Evidence λ*=${lamStar.toFixed(2)} (γ=${gammaIso.toFixed(2)}) · ARD iter=${ardState.iter}: ${activeArd}/6 active, Σγ=${sumGam.toFixed(2)}`;
    ardEq.innerHTML = renderInlineMath(
      `\\lambda^* = ${lamStar.toFixed(2)}, \\qquad \\sum_j \\gamma_j = ${sumGam.toFixed(2)}, \\qquad \\boldsymbol{\\mu}_{\\mathrm{ARD}} = (${mu.map((v) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2))).join(',\\, ')})`,
    );
  }

  ardPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ardPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      ardState.preset = btn.dataset.preset ?? '2sig';
      if (ardState.preset === 'high') {
        ardState.sig = 1.4;
        slArdSig.value = '1.40';
      } else {
        ardState.sig = 1.0;
        slArdSig.value = '1.00';
      }
      drawArd();
    });
  });
  ardActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'step') ardState.iter = Math.min(25, ardState.iter + 1);
      else if (act === 'reset') ardState.iter = 0;
      else if (act === 'conv') ardState.iter = 25;
      slArdIter.value = String(ardState.iter);
      drawArd();
    });
  });
  slArdIter.addEventListener('input', () => {
    ardState.iter = Number(slArdIter.value);
    drawArd();
  });
  slArdSig.addEventListener('input', () => {
    ardState.sig = Number(slArdSig.value);
    drawArd();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-reg-l2').style.background = rgba(T.blue, 0.85);
    q('#sw-reg-l1').style.background = rgba(T.teal, 0.88);
    q('#sw-reg-ols').style.background = rgba(T.crimson, 0.92);
    q('#sw-rp-sig').style.background = rgba(T.teal, 0.88);
    q('#sw-rp-noise').style.background = rgba(T.amber, 0.88);
    q('#sw-rp-cur').style.borderColor = rgba(T.crimson, 0.92);
    q('#sw-ard-ev').style.background = rgba(T.teal, 0.9);
    q('#sw-ard-mse').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-ard-ols').style.background = rgba(T.muted, 0.55);
  }

  function redrawAll() {
    syncSwatches();
    drawGeo();
    drawPaths();
    drawArd();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(geoCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([geoCanvas, rpCanvas, ardCanvas], () => {
    const nextW = Math.max(260, Math.floor(geoCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    geoCanvas.removeEventListener('pointerdown', onGeoDown);
    geoCanvas.removeEventListener('pointermove', onGeoMove);
    geoCanvas.removeEventListener('pointerup', onGeoUp);
    geoCanvas.removeEventListener('pointercancel', onGeoUp);
    offTheme();
    offResize();
  };
}
