import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

interface MassPoint {
  x: number;
  w: number;
}

const BEAM_PRESETS: Record<string, { label: string; points: MassPoint[] }> = {
  die: {
    label: 'Fair Die (1–6)',
    points: [1, 2, 3, 4, 5, 6].map((x) => ({ x, w: 1 / 6 })),
  },
  skewed: {
    label: 'Skewed Outlier',
    points: [
      { x: 1, w: 0.30 },
      { x: 2, w: 0.25 },
      { x: 3, w: 0.20 },
      { x: 4, w: 0.15 },
      { x: 9, w: 0.10 },
    ],
  },
  bimodal: {
    label: 'Twin Peaks',
    points: [
      { x: 1.5, w: 0.22 },
      { x: 2.3, w: 0.28 },
      { x: 7.7, w: 0.28 },
      { x: 8.5, w: 0.22 },
    ],
  },
  bet: {
    label: 'Asymmetric Bet',
    points: [
      { x: 1.0, w: 0.75 },
      { x: 7.0, w: 0.20 },
      { x: 9.5, w: 0.05 },
    ],
  },
  heavy: {
    label: 'Heavy Tail',
    points: [
      { x: 0.8, w: 0.18 },
      { x: 2.0, w: 0.34 },
      { x: 3.1, w: 0.28 },
      { x: 5.5, w: 0.12 },
      { x: 9.6, w: 0.08 },
    ],
  },
};

const INERTIA_PRESETS: Record<string, MassPoint[]> = {
  two_weights: [
    { x: 3.5, w: 0.5 },
    { x: 6.5, w: 0.5 },
  ],
  bell: [
    { x: 3.2, w: 0.08 },
    { x: 4.1, w: 0.22 },
    { x: 5.0, w: 0.40 },
    { x: 5.9, w: 0.22 },
    { x: 6.8, w: 0.08 },
  ],
  outlier: [
    { x: 3.4, w: 0.34 },
    { x: 4.2, w: 0.34 },
    { x: 5.0, w: 0.20 },
    { x: 8.6, w: 0.12 },
  ],
  uniform: [2.5, 3.75, 5.0, 6.25, 7.5].map((x) => ({ x, w: 0.2 })),
};

const PYTHAG_PRESETS: Record<string, { sx: number; sy: number; rho: number }> = {
  indep: { sx: 3.0, sy: 4.0, rho: 0.0 },
  pos: { sx: 3.0, sy: 4.0, rho: 1.0 },
  neg: { sx: 3.0, sy: 4.0, rho: -0.8 },
  steps: { sx: 3.0, sy: 3.0, rho: 0.0 },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  c: 'Variance sums $p_i(x_i - \\mu)^2$, so tripling every lever arm multiplies each squared penalty by $3^2 = 9\\times$. Taking the square root brings $\\mathrm{SD}(X)$ right back to $3\\times$!',
  b: 'Because $X$ and $Y$ are independent ($\\rho = 0$), their standard deviations combine at a $90^\\circ$ angle: $\\mathrm{SD}(X + Y) = \\sqrt{3^2 + 4^2} = \\sqrt{25} = 5$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'beam-torque': {
    label: 'Torque Contribution',
    tip: 'Each block pulls with mass times signed lever arm from pivot $c$; a tiny outlier far out can match a heavy cluster near the fulcrum.',
    color: 'crimson',
  },
  'expectation-fulcrum': {
    label: 'Balance Point (Mean)',
    tip: 'The unique fulcrum where left and right torques cancel to zero; it minimizes squared loss and need not sit on any outcome with positive probability.',
    color: 'amber',
  },
  'total-inertia': {
    label: 'Total Squared Loss',
    tip: 'Expected squared distance from any probe pivot $c$; it traces a parabola above variance, matching mean squared error for a constant predictor.',
    color: 'purple',
  },
  'inertia-floor': {
    label: 'Variance Floor',
    tip: 'Rotational inertia around the true mean $\\mu$; no pivot choice $c$ can push squared loss below this floor without shrinking the spread itself.',
    color: 'teal',
  },
  'shift-penalty': {
    label: 'Off-Center Shift Penalty',
    tip: 'The exact squared-bias cost of pivoting off $\\mu$; sliding $c$ away adds $(\\mu - c)^2$ symmetrically on both sides of the inertia bowl.',
    color: 'amber',
  },
  'resultant-spread': {
    label: 'Resultant Sum Variance',
    tip: 'Squared hypotenuse of the spread triangle; its square root $\\mathrm{SD}(X + Y)$ matches the simulated histogram width instead of the naive sum $\\sigma_X + \\sigma_Y$.',
    color: 'teal',
  },
  'cov-cross-term': {
    label: 'Correlation Cross-Term',
    tip: 'The covariance term $2\\mathrm{Cov}(X, Y)$ tilting the triangle off $90^\\circ$; it vanishes at independence, amplifies spread when $\\rho > 0$, and hedges risk when $\\rho < 0$.',
    color: 'amber',
  },
};

function computeMean(pts: MassPoint[]): number {
  let wSum = 0;
  let wxSum = 0;
  for (const pt of pts) {
    wSum += pt.w;
    wxSum += pt.w * pt.x;
  }
  return wSum > 0 ? wxSum / wSum : 5;
}

function computeNormPoints(pts: MassPoint[]): Array<{ x: number; p: number }> {
  let wSum = 0;
  for (const pt of pts) wSum += pt.w;
  if (wSum <= 0) return [];
  return pts.map((pt) => ({ x: pt.x, p: pt.w / wSum }));
}

function computeMedian(pts: MassPoint[]): number {
  const sorted = computeNormPoints(pts).sort((a, b) => a.x - b.x);
  let acc = 0;
  for (const pt of sorted) {
    acc += pt.p;
    if (acc >= 0.5 - 1e-9) return pt.x;
  }
  return sorted.length ? sorted[sorted.length - 1].x : 5;
}

function computeVar(pts: Array<{ x: number; p: number }>, mu: number): number {
  let v = 0;
  for (const pt of pts) {
    const d = pt.x - mu;
    v += pt.p * d * d;
  }
  return v;
}

export function mountToys(root: HTMLElement): () => void {
  const reducedMotion = prefersReducedMotion();
  let T = getThemeColors();

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // ---------------------------------------------------------------------------
  // Stage 1: Interactive Balance Beam
  // ---------------------------------------------------------------------------
  const beamCanvas = q<HTMLCanvasElement>('#canvas-beam');
  const slFulcrum = q<HTMLInputElement>('#sl-fulcrum');
  const valFulcrum = q<HTMLElement>('#val-fulcrum');
  const beamReadout = q<HTMLElement>('#beam-readout');
  const beamEq = q<HTMLElement>('#beam-eq');
  const beamAutoBtn = q<HTMLButtonElement>('#beam-auto-btn');
  const beamMedianBtn = q<HTMLButtonElement>('#beam-median-btn');
  const beamResetBtn = q<HTMLButtonElement>('#beam-reset-btn');
  const beamPresetBtns = qa<HTMLButtonElement>('.beam-preset');

  let beamPresetKey = 'die';
  let beamPoints: MassPoint[] = BEAM_PRESETS.die.points.map((pt) => ({ ...pt }));
  let autoBalance = true;
  let showMedian = true;
  let fulcrumTarget = computeMean(beamPoints);
  let fulcrumDraw = fulcrumTarget;
  let beamTilt = 0;
  let beamRaf: number | null = null;
  let draggingIdx: number | null = null;

  function syncBeamSwatches() {
    q('#sw-beam-mass').style.background = rgba(T.blue, 0.85);
    q('#sw-beam-mu').style.background = rgba(T.amber, 0.95);
    q('#sw-beam-med').style.borderColor = rgba(T.teal, 0.95);
  }

  function getBeamGeom(w: number, h: number) {
    const padL = w < 420 ? 22 : 34;
    const padR = w < 420 ? 22 : 34;
    const beamY = h - 78;
    const span = w - padL - padR;
    const xToPx = (x: number) => padL + (x / 10) * span;
    const pxToX = (px: number) => clamp(((px - padL) / span) * 10, 0.3, 9.7);
    return { padL, padR, beamY, span, xToPx, pxToX };
  }

  function drawBeam() {
    const cssH = 315;
    const { ctx, w, h } = fitCanvas(beamCanvas, cssH);
    const { padL, beamY, span, xToPx } = getBeamGeom(w, h);
    const norm = computeNormPoints(beamPoints);
    const mu = computeMean(beamPoints);
    const med = computeMedian(beamPoints);
    const torque = mu - fulcrumDraw;
    const balanced = Math.abs(mu - fulcrumTarget) < 0.06;
    const hlTorque = activeHl === 'beam-torque';
    const hlMu = activeHl === 'expectation-fulcrum';
    const beamDim = hlTorque || hlMu;

    ctx.clearRect(0, 0, w, h);

    // Subtle ground baseline
    const groundY = h - 34;
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL - 8, groundY);
    ctx.lineTo(w - padL + 8, groundY);
    ctx.stroke();

    // Subtle number-line ticks on ground
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.subtle, 0.9);
    for (let x = 0; x <= 10; x += w < 400 ? 2 : 1) {
      const px = xToPx(x);
      ctx.beginPath();
      ctx.moveTo(px, groundY);
      ctx.lineTo(px, groundY + 5);
      ctx.stroke();
      ctx.fillText(String(x), px, groundY + 18);
    }

    // Pivot location in world coords
    const pivotX = xToPx(fulcrumDraw);
    const pivotY = beamY;
    const fulcrumCol = balanced ? T.teal : T.crimson;

    // Fulcrum triangle resting on ground
    if (hlTorque) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 8;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY + 3);
      ctx.lineTo(pivotX - 18, groundY);
      ctx.lineTo(pivotX + 18, groundY);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = rgba(fulcrumCol, hlTorque ? 0.26 : 0.16);
    ctx.strokeStyle = rgba(fulcrumCol, hlMu && !balanced ? 0.55 : 0.95);
    ctx.lineWidth = hlTorque ? 2.6 : 2;
    ctx.beginPath();
    ctx.moveTo(pivotX, pivotY + 3);
    ctx.lineTo(pivotX - 18, groundY);
    ctx.lineTo(pivotX + 18, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (hlMu && balanced) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, 0.45);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY + 3, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw rotated beam + mass blocks + torque arrows + markers
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(beamTilt);

    const beamLeft = xToPx(0) - pivotX;
    const beamRight = xToPx(10) - pivotX;

    // Rigid ruler beam
    ctx.fillStyle = rgba(T.surface, 1);
    ctx.strokeStyle = rgba(T.fg, 0.45);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(beamLeft, -5, beamRight - beamLeft, 10, 4);
    ctx.fill();
    ctx.stroke();

    // Beam tick marks
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    for (let x = 0; x <= 10; x++) {
      const bx = xToPx(x) - pivotX;
      ctx.beginPath();
      ctx.moveTo(bx, -5);
      ctx.lineTo(bx, x % 5 === 0 ? 5 : 1);
      ctx.stroke();
    }

    // Lever-arm guide when highlighting torque
    if (hlTorque) {
      let minBx = 0;
      let maxBx = 0;
      for (const pt of norm) {
        const bx = xToPx(pt.x) - pivotX;
        if (bx < minBx) minBx = bx;
        if (bx > maxBx) maxBx = bx;
      }
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.24);
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(minBx, 0);
      ctx.lineTo(maxBx, 0);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.crimson, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(minBx, 0);
      ctx.lineTo(maxBx, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Weighted mass blocks
    const maxP = Math.max(0.25, ...norm.map((n) => n.p));
    const maxBlockH = 112;
    const blockW = clamp(span / 16.5, 22, 42);

    norm.forEach((pt, idx) => {
      const bx = xToPx(pt.x) - pivotX;
      const bh = Math.max(18, (pt.p / maxP) * maxBlockH);
      const active = draggingIdx === idx;
      const blockAlpha = hlMu ? 0.46 : active ? 0.92 : 0.78;

      ctx.fillStyle = rgba(T.blue, blockAlpha);
      ctx.strokeStyle = hlTorque
        ? rgba(T.crimson, 0.92)
        : active
          ? rgba(T.fg, 0.95)
          : rgba(T.blue, hlMu ? 0.55 : 1);
      ctx.lineWidth = active ? 2.2 : hlTorque ? 1.9 : 1.4;
      ctx.beginPath();
      ctx.roundRect(bx - blockW / 2, -5 - bh, blockW, bh, [5, 5, 1, 1]);
      ctx.fill();
      ctx.stroke();

      // Percentage label inside or above block
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const pctText = `${Math.round(pt.p * 100)}%`;
      if (bh >= 28) {
        ctx.fillStyle = hlMu ? 'rgba(255,255,255,0.7)' : '#ffffff';
        ctx.fillText(pctText, bx, -5 - bh / 2 + 4);
      } else {
        ctx.fillStyle = rgba(T.fg, hlMu ? 0.55 : 0.9);
        ctx.fillText(pctText, bx, -10 - bh);
      }

      // Lever-arm arrow showing torque direction when unbalanced OR when highlighting torque
      const arm = pt.x - fulcrumDraw;
      const showArrow = (!balanced && Math.abs(arm) > 0.35 && Math.abs(pt.p * arm) > 0.08)
        || (hlTorque && Math.abs(arm) > 0.25 && Math.abs(pt.p * arm) > 0.04);
      if (showArrow) {
        const arrowLen = clamp(Math.abs(arm) * (hlTorque ? 5.2 : 4.5), 11, hlTorque ? 30 : 26);
        const ax = bx;
        const ay = 10;
        const arrowCol = hlTorque ? T.crimson : arm > 0 ? T.amber : T.purple;
        if (hlTorque) {
          ctx.strokeStyle = rgba(T.crimson, 0.24);
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax, ay + arrowLen);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(arrowCol, hlMu ? 0.4 : hlTorque ? 0.98 : 0.75);
        ctx.fillStyle = rgba(arrowCol, hlMu ? 0.4 : hlTorque ? 0.98 : 0.85);
        ctx.lineWidth = hlTorque ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax, ay + arrowLen);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax, ay + arrowLen + 4);
        ctx.lineTo(ax - 3.8, ay + arrowLen - 2);
        ctx.lineTo(ax + 3.8, ay + arrowLen - 2);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Mean marker pin (amber) on beam
    const muX = xToPx(mu) - pivotX;
    if (hlMu) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(muX, -138);
      ctx.lineTo(muX, -5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.amber, hlTorque ? 0.42 : 0.95);
    ctx.lineWidth = hlMu ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(muX, -138);
    ctx.lineTo(muX, -5);
    ctx.stroke();
    if (hlMu) {
      ctx.fillStyle = rgba(T.amber, 0.24);
      ctx.beginPath();
      ctx.arc(muX, -138, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlTorque ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(muX, -138, hlMu ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = hlMu ? '800 12px system-ui, -apple-system, sans-serif' : '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = mu > 8.6 ? 'right' : mu < 1.4 ? 'left' : 'center';
    ctx.fillText(`μ = ${mu.toFixed(2)}`, muX, -148);

    // Optional median dashed marker (teal)
    if (showMedian) {
      const medX = xToPx(med) - pivotX;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.teal, beamDim ? 0.35 : 0.95);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(medX, -124);
      ctx.lineTo(medX, -5);
      ctx.stroke();
      ctx.restore();
      const tooClose = Math.abs(medX - muX) < 58;
      ctx.fillStyle = rgba(T.teal, beamDim ? 0.38 : 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = med > 8.6 ? 'right' : med < 1.4 ? 'left' : 'center';
      ctx.fillText(`m = ${med.toFixed(2)}`, medX, tooClose ? -164 : -132);
    }

    ctx.restore();

    // Status pill inside top-right corner
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = balanced ? rgba(T.teal, 1) : rgba(T.crimson, 1);
    ctx.fillText(
      balanced ? 'Balanced! Torque = 0' : torque > 0 ? 'Tips right (+torque)' : 'Tips left (−torque)',
      w - padL,
      24,
    );

    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.fillText('Drag any bar: left/right moves x, up/down changes weight', padL, 24);

    // Readouts & equation bridge
    valFulcrum.textContent = fulcrumTarget.toFixed(2);
    slFulcrum.value = fulcrumTarget.toFixed(2);
    beamReadout.textContent = balanced
      ? `E[X] = ${mu.toFixed(2)} | m = ${med.toFixed(2)}`
      : `Torque = ${torque >= 0 ? '+' : ''}${torque.toFixed(2)}`;

    const signStr = torque >= 0 ? '+' : '-';
    beamEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Fulcrum</span>${renderInlineMath(`\\hl{expectation-fulcrum}{amber}{\\mathbb{E}[X]} = \\sum_i x_i p_i = \\mathbf{${mu.toFixed(2)}}, \\qquad \\text{median } m = \\mathbf{${med.toFixed(2)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Net Torque</span>${renderInlineMath(`\\tau(${fulcrumTarget.toFixed(2)}) = \\sum_i \\hl{beam-torque}{crimson}{p_i(x_i - ${fulcrumTarget.toFixed(2)})} = \\mathbf{${signStr}${Math.abs(mu - fulcrumTarget).toFixed(2)}}`, false)}</div>`;
  }

  function stepBeamAnim() {
    const mu = computeMean(beamPoints);
    const desiredFulcrum = autoBalance ? mu : fulcrumTarget;
    const desiredTilt = autoBalance ? 0 : clamp((mu - desiredFulcrum) * 0.055, -0.21, 0.21);

    if (reducedMotion) {
      fulcrumDraw = desiredFulcrum;
      beamTilt = desiredTilt;
      drawBeam();
      beamRaf = null;
      return;
    }

    fulcrumDraw += (desiredFulcrum - fulcrumDraw) * 0.18;
    beamTilt += (desiredTilt - beamTilt) * 0.16;
    drawBeam();

    if (Math.abs(desiredFulcrum - fulcrumDraw) > 0.002 || Math.abs(desiredTilt - beamTilt) > 0.001) {
      beamRaf = window.requestAnimationFrame(stepBeamAnim);
    } else {
      fulcrumDraw = desiredFulcrum;
      beamTilt = desiredTilt;
      drawBeam();
      beamRaf = null;
    }
  }

  function kickBeam() {
    if (autoBalance) {
      fulcrumTarget = computeMean(beamPoints);
    }
    if (beamRaf !== null) window.cancelAnimationFrame(beamRaf);
    beamRaf = window.requestAnimationFrame(stepBeamAnim);
  }

  function applyBeamPreset(key: string) {
    const preset = BEAM_PRESETS[key];
    if (!preset) return;
    beamPresetKey = key;
    beamPoints = preset.points.map((pt) => ({ ...pt }));
    beamPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.beam === key ? 'true' : 'false'));
    if (autoBalance) {
      fulcrumTarget = computeMean(beamPoints);
    }
    kickBeam();
  }

  beamPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      if (btn.dataset.beam) applyBeamPreset(btn.dataset.beam);
    }),
  );

  beamAutoBtn.addEventListener('click', () => {
    autoBalance = !autoBalance;
    beamAutoBtn.setAttribute('aria-pressed', autoBalance ? 'true' : 'false');
    if (autoBalance) {
      fulcrumTarget = computeMean(beamPoints);
    }
    kickBeam();
  });

  beamMedianBtn.addEventListener('click', () => {
    showMedian = !showMedian;
    beamMedianBtn.setAttribute('aria-pressed', showMedian ? 'true' : 'false');
    drawBeam();
  });

  beamResetBtn.addEventListener('click', () => applyBeamPreset(beamPresetKey));

  slFulcrum.addEventListener('input', () => {
    autoBalance = false;
    beamAutoBtn.setAttribute('aria-pressed', 'false');
    fulcrumTarget = parseFloat(slFulcrum.value);
    kickBeam();
  });

  // Pointer drag on mass blocks
  const onPointerDown = (ev: PointerEvent) => {
    const rect = beamCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const { beamY, span, xToPx } = getBeamGeom(rect.width, 315);
    const hitHalf = clamp(span / 16.5, 22, 42) * 0.65;

    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < beamPoints.length; i++) {
      const bx = xToPx(beamPoints[i].x);
      const dx = Math.abs(px - bx);
      if (dx <= hitHalf && py >= 40 && py <= beamY + 25 && dx < bestDist) {
        bestDist = dx;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      draggingIdx = bestIdx;
      beamCanvas.setPointerCapture(ev.pointerId);
      beamCanvas.style.cursor = 'grabbing';
      drawBeam();
    }
  };

  const onPointerMove = (ev: PointerEvent) => {
    const rect = beamCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const { beamY, pxToX } = getBeamGeom(rect.width, 315);

    if (draggingIdx === null) {
      const { span, xToPx } = getBeamGeom(rect.width, 315);
      const hitHalf = clamp(span / 16.5, 22, 42) * 0.65;
      const over = beamPoints.some((pt) => Math.abs(px - xToPx(pt.x)) <= hitHalf && py >= 40 && py <= beamY + 25);
      beamCanvas.style.cursor = over ? 'grab' : 'default';
      return;
    }

    const pt = beamPoints[draggingIdx];
    pt.x = pxToX(px);
    const rawH = clamp((beamY - 5 - py) / 115, 0.06, 1.0);
    pt.w = rawH;
    if (autoBalance) {
      fulcrumTarget = computeMean(beamPoints);
    }
    kickBeam();
  };

  const onPointerUp = (ev: PointerEvent) => {
    if (draggingIdx !== null) {
      if (beamCanvas.hasPointerCapture(ev.pointerId)) {
        beamCanvas.releasePointerCapture(ev.pointerId);
      }
      draggingIdx = null;
      beamCanvas.style.cursor = 'default';
      drawBeam();
    }
  };

  beamCanvas.addEventListener('pointerdown', onPointerDown);
  beamCanvas.addEventListener('pointermove', onPointerMove);
  beamCanvas.addEventListener('pointerup', onPointerUp);
  beamCanvas.addEventListener('pointercancel', onPointerUp);

  // ---------------------------------------------------------------------------
  // Stage 2: Variance as Rotational Inertia & Parallel-Axis Theorem
  // ---------------------------------------------------------------------------
  const inertiaCanvas = q<HTMLCanvasElement>('#canvas-inertia');
  const slSpread = q<HTMLInputElement>('#sl-spread');
  const valSpread = q<HTMLElement>('#val-spread');
  const slCenter = q<HTMLInputElement>('#sl-center');
  const valCenter = q<HTMLElement>('#val-center');
  const inertiaSnapBtn = q<HTMLButtonElement>('#inertia-snap-btn');
  const inertiaReadout = q<HTMLElement>('#inertia-readout');
  const inertiaEq = q<HTMLElement>('#inertia-eq');
  const inertiaPresetBtns = qa<HTMLButtonElement>('.inertia-preset');

  let inertiaKey = 'two_weights';
  let spreadMult = 1.0;
  let probeC = 5.0;

  function syncInertiaSwatches() {
    q('#sw-in-var').style.background = rgba(T.teal, 0.78);
    q('#sw-in-bias').style.background = rgba(T.amber, 0.85);
    q('#sw-in-curve').style.background = rgba(T.purple, 0.92);
  }

  function getScaledInertiaPoints(): Array<{ x: number; p: number }> {
    const base = computeNormPoints(INERTIA_PRESETS[inertiaKey]);
    const baseMu = base.reduce((acc, pt) => acc + pt.p * pt.x, 0);
    return base.map((pt) => ({
      x: baseMu + (pt.x - baseMu) * spreadMult,
      p: pt.p,
    }));
  }

  function drawInertia() {
    const hostW = Math.max(260, Math.floor(inertiaCanvas.getBoundingClientRect().width));
    const stacked = hostW < 560;
    const cssH = stacked ? 420 : 300;
    inertiaCanvas.style.height = `${cssH}px`;
    const { ctx, w, h } = fitCanvas(inertiaCanvas, cssH);

    const pts = getScaledInertiaPoints();
    const mu = pts.reduce((acc, pt) => acc + pt.p * pt.x, 0);
    const variance = computeVar(pts, mu);
    const sd = Math.sqrt(variance);
    const shift = mu - probeC;
    const shiftSq = shift * shift;
    const totalMse = variance + shiftSq;
    const hlFloor = activeHl === 'inertia-floor';
    const hlShift = activeHl === 'shift-penalty';
    const hlTotal = activeHl === 'total-inertia';
    const inertiaDim = hlFloor || hlShift || hlTotal;

    ctx.clearRect(0, 0, w, h);

    // Panel boxes
    const leftBox = stacked
      ? { x: 18, y: 12, w: w - 36, h: 178 }
      : { x: 16, y: 12, w: w * 0.47 - 20, h: h - 24 };
    const rightBox = stacked
      ? { x: 24, y: 212, w: w - 44, h: 184 }
      : { x: w * 0.51, y: 12, w: w * 0.47 - 12, h: h - 24 };

    // --- Left Panel: Beam + Squared-Distance Penalty Squares ---
    {
      const bx = leftBox.x;
      const bw = leftBox.w;
      const beamY = leftBox.y + leftBox.h * 0.54;
      const xMin = 0;
      const xMax = 10;
      const toX = (x: number) => bx + 12 + ((x - xMin) / (xMax - xMin)) * (bw - 24);

      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText('Squared Lever-Arm Penalties', bx + 4, leftBox.y + 15);

      // Axis line
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(xMin), beamY);
      ctx.lineTo(toX(xMax), beamY);
      ctx.stroke();

      // Axis ticks
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.subtle, 0.9);
      for (let x = 0; x <= 10; x += 2) {
        const px = toX(x);
        ctx.beginPath();
        ctx.moveTo(px, beamY);
        ctx.lineTo(px, beamY + 4);
        ctx.stroke();
        ctx.fillText(String(x), px, beamY + 17);
      }

      // Draw translucent penalty squares between probe c and each mass x_i
      const maxSqPx = leftBox.h * 0.36;
      for (const pt of pts) {
        const px = toX(pt.x);
        const pc = toX(probeC);
        const dist = Math.abs(px - pc);
        const side = Math.min(dist, maxSqPx);
        const sx = Math.min(px, pc);

        // Squared-distance penalty relative to probe c (amber if shifted, teal if centered)
        const isAtMu = Math.abs(probeC - mu) < 0.08;
        const sqCol = isAtMu ? T.teal : T.amber;
        const sqBoost = (hlFloor && isAtMu) || (hlShift && !isAtMu) || hlTotal;
        const sqFillA = sqBoost ? 0.14 + pt.p * 0.42 : inertiaDim ? 0.04 + pt.p * 0.18 : 0.08 + pt.p * 0.34;
        ctx.fillStyle = rgba(sqCol, sqFillA);
        ctx.strokeStyle = rgba(sqCol, sqBoost ? 0.85 : inertiaDim ? 0.25 : 0.45);
        ctx.lineWidth = sqBoost ? 1.8 : 1;
        ctx.fillRect(sx, beamY - side, side, side);
        ctx.strokeRect(sx, beamY - side, side, side);

        // Mass dot sitting on the beam
        const rad = 5 + Math.sqrt(pt.p) * 9;
        if (hlFloor) {
          ctx.fillStyle = rgba(T.teal, 0.22);
          ctx.beginPath();
          ctx.arc(px, beamY, rad + 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.blue, inertiaDim && !hlFloor ? 0.58 : 0.92);
        ctx.strokeStyle = rgba(T.bg, 1);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, beamY, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // True mean fulcrum triangle (teal)
      const muX = toX(mu);
      if (hlFloor) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.32);
        ctx.lineWidth = 7;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(muX, beamY + 3);
        ctx.lineTo(muX - 8, beamY + 16);
        ctx.lineTo(muX + 8, beamY + 16);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = rgba(T.teal, inertiaDim && !hlFloor && !hlShift ? 0.45 : 0.95);
      ctx.beginPath();
      ctx.moveTo(muX, beamY + 3);
      ctx.lineTo(muX - 7, beamY + 15);
      ctx.lineTo(muX + 7, beamY + 15);
      ctx.closePath();
      ctx.fill();
      ctx.font = hlFloor ? '700 12px system-ui, -apple-system, sans-serif' : '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`μ`, muX, beamY + 30);

      // Probe pivot line c (purple)
      const cX = toX(probeC);
      if (hlTotal) {
        ctx.save();
        ctx.strokeStyle = rgba(T.purple, 0.24);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(cX, leftBox.y + 28);
        ctx.lineTo(cX, beamY + 24);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.purple, hlFloor ? 0.38 : 0.95);
      ctx.lineWidth = hlTotal ? 2.8 : 2;
      ctx.beginPath();
      ctx.moveTo(cX, leftBox.y + 28);
      ctx.lineTo(cX, beamY + 24);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = rgba(T.purple, hlFloor ? 0.42 : 1);
      ctx.fillText(`c = ${probeC.toFixed(1)}`, clamp(cX, bx + 28, bx + bw - 28), leftBox.y + 38);

      // Shift bracket between μ and c when highlighting shift penalty
      if (hlShift && Math.abs(cX - muX) > 4) {
        const brY = beamY + 42;
        ctx.save();
        ctx.strokeStyle = rgba(T.amber, 0.3);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(muX, brY);
        ctx.lineTo(cX, brY);
        ctx.stroke();
        ctx.strokeStyle = rgba(T.amber, 0.98);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(muX, brY - 5);
        ctx.lineTo(muX, brY + 5);
        ctx.moveTo(cX, brY - 5);
        ctx.lineTo(cX, brY + 5);
        ctx.moveTo(muX, brY);
        ctx.lineTo(cX, brY);
        ctx.stroke();
        ctx.restore();
      }

      // Caption below
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(`SD = ${sd.toFixed(2)}  |  Var = ${variance.toFixed(2)}`, bx + bw / 2, leftBox.y + leftBox.h - 4);
    }

    // --- Right Panel: Parallel-Axis Quadratic Bowl ---
    {
      const rx = rightBox.x + 28;
      const rw = rightBox.w - 38;
      const ry = rightBox.y + 30;
      const rh = rightBox.h - 58;
      const cMin = 1;
      const cMax = 9;
      const maxY = Math.max(22, variance + 18, totalMse * 1.15);

      const toX = (c: number) => rx + ((c - cMin) / (cMax - cMin)) * rw;
      const toY = (val: number) => ry + rh - (val / maxY) * rh;

      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText('Parallel-Axis Bowl  E[(X − c)²]', rightBox.x + 4, rightBox.y + 15);

      // Variance floor band (teal)
      ctx.fillStyle = rgba(T.teal, hlFloor ? 0.28 : inertiaDim ? 0.08 : 0.14);
      ctx.fillRect(rx, toY(variance), rw, toY(0) - toY(variance));

      // Axes
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx, ry + rh);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.stroke();

      // Floor dashed line
      if (hlFloor) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.25);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(rx, toY(variance));
        ctx.lineTo(rx + rw, toY(variance));
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.teal, hlFloor ? 1 : inertiaDim ? 0.45 : 0.9);
      ctx.lineWidth = hlFloor ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, toY(variance));
      ctx.lineTo(rx + rw, toY(variance));
      ctx.stroke();
      ctx.restore();

      // X ticks
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.subtle, 0.9);
      for (let c = 1; c <= 9; c += 2) {
        ctx.fillText(String(c), toX(c), ry + rh + 16);
      }

      // Y ticks
      ctx.textAlign = 'right';
      ctx.fillText('0', rx - 6, ry + rh + 4);
      ctx.fillText(Math.round(maxY).toString(), rx - 6, ry + 8);

      // Quadratic curve
      const traceParabola = () => {
        ctx.beginPath();
        for (let i = 0; i <= 100; i++) {
          const c = cMin + (i / 100) * (cMax - cMin);
          const loss = variance + (mu - c) * (mu - c);
          const px = toX(c);
          const py = toY(Math.min(loss, maxY));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };
      if (hlTotal) {
        ctx.save();
        ctx.strokeStyle = rgba(T.purple, 0.24);
        ctx.lineWidth = 9;
        traceParabola();
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.purple, inertiaDim && !hlTotal ? 0.36 : 0.95);
      ctx.lineWidth = hlTotal ? 3.2 : 2.4;
      traceParabola();
      ctx.stroke();

      // Stacked bar at probe c: teal Var(X) + amber (mu - c)^2
      const barX = toX(probeC);
      const y0 = toY(0);
      const yVar = toY(variance);
      const yTot = toY(Math.min(totalMse, maxY));

      if (hlFloor) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(barX, y0);
        ctx.lineTo(barX, yVar);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, inertiaDim && !hlFloor ? 0.42 : 0.95);
      ctx.lineWidth = hlFloor ? 9 : 7;
      ctx.beginPath();
      ctx.moveTo(barX, y0);
      ctx.lineTo(barX, yVar);
      ctx.stroke();

      if (shiftSq > 0.01) {
        if (hlShift) {
          ctx.strokeStyle = rgba(T.amber, 0.28);
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(barX, yVar);
          ctx.lineTo(barX, yTot);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.amber, inertiaDim && !hlShift ? 0.38 : 0.92);
        ctx.lineWidth = hlShift ? 9 : 7;
        ctx.beginPath();
        ctx.moveTo(barX, yVar);
        ctx.lineTo(barX, yTot);
        ctx.stroke();
      } else if (hlShift) {
        // Subtle indicator at zero-shift point so hovering c = μ still responds clearly
        ctx.strokeStyle = rgba(T.amber, 0.95);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(barX, yVar, 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active point marker
      if (hlTotal) {
        ctx.fillStyle = rgba(T.purple, 0.25);
        ctx.beginPath();
        ctx.arc(barX, yTot, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.purple, inertiaDim && !hlTotal ? 0.48 : 1);
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(barX, yTot, hlTotal ? 6.5 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Vertex dot at mu
      if (hlFloor) {
        ctx.fillStyle = rgba(T.teal, 0.28);
        ctx.beginPath();
        ctx.arc(toX(mu), toY(variance), 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.teal, inertiaDim && !hlFloor ? 0.45 : 1);
      ctx.beginPath();
      ctx.arc(toX(mu), toY(variance), hlFloor ? 5.2 : 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.teal, 1);
      const floorLblY = toY(variance) + 14 < ry + rh - 4 ? toY(variance) + 14 : Math.max(ry + 14, toY(variance) - 6);
      ctx.fillText(`min = Var = ${variance.toFixed(2)}`, rx + 6, floorLblY);
    }

    valSpread.textContent = `${spreadMult.toFixed(2)}×`;
    valCenter.textContent = probeC.toFixed(2);
    inertiaReadout.textContent = `Var = ${variance.toFixed(2)} | SD = ${sd.toFixed(2)} | Loss = ${totalMse.toFixed(2)}`;
    inertiaEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Inertia</span>${renderInlineMath(`\\hl{inertia-floor}{teal}{\\mathrm{Var}(X)} = \\mathbf{${variance.toFixed(2)}}, \\qquad \\mathrm{SD}(X) = \\sqrt{${variance.toFixed(2)}} = \\mathbf{${sd.toFixed(2)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Parallel Axis</span>${renderInlineMath(`\\hl{total-inertia}{purple}{\\mathbb{E}[(X - ${probeC.toFixed(2)})^2]} = \\hl{inertia-floor}{teal}{\\underbrace{${variance.toFixed(2)}}_{\\mathrm{Var}(X)}} + \\hl{shift-penalty}{amber}{\\underbrace{${shiftSq.toFixed(2)}}_{(\\mu - c)^2}} = \\mathbf{${totalMse.toFixed(2)}}`, false)}</div>`;
  }

  inertiaPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      const key = btn.dataset.inertia;
      if (!key || !INERTIA_PRESETS[key]) return;
      inertiaKey = key;
      inertiaPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.inertia === key ? 'true' : 'false'));
      drawInertia();
    }),
  );

  slSpread.addEventListener('input', () => {
    spreadMult = parseFloat(slSpread.value);
    drawInertia();
  });

  slCenter.addEventListener('input', () => {
    probeC = parseFloat(slCenter.value);
    drawInertia();
  });

  inertiaSnapBtn.addEventListener('click', () => {
    const pts = getScaledInertiaPoints();
    const mu = pts.reduce((acc, pt) => acc + pt.p * pt.x, 0);
    probeC = clamp(mu, 1, 9);
    slCenter.value = probeC.toFixed(2);
    drawInertia();
  });

  // ---------------------------------------------------------------------------
  // Stage 3: Pythagorean Standard Deviations & Law of Cosines
  // ---------------------------------------------------------------------------
  const pythagCanvas = q<HTMLCanvasElement>('#canvas-pythag');
  const slSx = q<HTMLInputElement>('#sl-sx');
  const valSx = q<HTMLElement>('#val-sx');
  const slSy = q<HTMLInputElement>('#sl-sy');
  const valSy = q<HTMLElement>('#val-sy');
  const slRho = q<HTMLInputElement>('#sl-rho');
  const valRho = q<HTMLElement>('#val-rho');
  const pythagIndepBtn = q<HTMLButtonElement>('#pythag-indep-btn');
  const pythagResampleBtn = q<HTMLButtonElement>('#pythag-resample-btn');
  const pythagReadout = q<HTMLElement>('#pythag-readout');
  const pythagEq = q<HTMLElement>('#pythag-eq');
  const pythagPresetBtns = qa<HTMLButtonElement>('.pythag-preset');

  let sx = 3.0;
  let sy = 4.0;
  let rho = 0.0;
  let pythagSeed = 101;
  let z1Samples = new Float64Array(2000);
  let z2Samples = new Float64Array(2000);

  function generateDraws(seed: number) {
    const rng = createSeededRng(seed);
    for (let i = 0; i < z1Samples.length; i++) {
      z1Samples[i] = standardNormalSample(rng);
      z2Samples[i] = standardNormalSample(rng);
    }
  }
  generateDraws(pythagSeed);

  function syncPythagSwatches() {
    q('#sw-py-x').style.background = rgba(T.blue, 0.9);
    q('#sw-py-y').style.background = rgba(T.amber, 0.9);
    q('#sw-py-sum').style.background = rgba(T.teal, 0.95);
  }

  function syncPythagPresetButtons() {
    pythagPresetBtns.forEach((b) => {
      const p = b.dataset.pythag ? PYTHAG_PRESETS[b.dataset.pythag] : undefined;
      const match = p && Math.abs(p.sx - sx) < 0.02 && Math.abs(p.sy - sy) < 0.02 && Math.abs(p.rho - rho) < 0.02;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function drawPythag() {
    const hostW = Math.max(260, Math.floor(pythagCanvas.getBoundingClientRect().width));
    const stacked = hostW < 560;
    const cssH = stacked ? 430 : 300;
    pythagCanvas.style.height = `${cssH}px`;
    const { ctx, w, h } = fitCanvas(pythagCanvas, cssH);

    const varSum = Math.max(0, sx * sx + sy * sy + 2 * rho * sx * sy);
    const sdSum = Math.sqrt(varSum);
    const naiveSum = sx + sy;
    const sinT = Math.sqrt(Math.max(0, 1 - rho * rho));
    const thetaDeg = (Math.acos(clamp(rho, -1, 1)) * 180) / Math.PI;
    const hlRes = activeHl === 'resultant-spread';
    const hlCov = activeHl === 'cov-cross-term';
    const pythagDim = hlRes || hlCov;

    ctx.clearRect(0, 0, w, h);

    const leftBox = stacked
      ? { x: 16, y: 12, w: w - 32, h: 192 }
      : { x: 16, y: 12, w: w * 0.47 - 20, h: h - 24 };
    const rightBox = stacked
      ? { x: 18, y: 220, w: w - 36, h: 190 }
      : { x: w * 0.50, y: 12, w: w * 0.48 - 12, h: h - 24 };

    // --- Left Panel: Vector Triangle ---
    {
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText(`SD Vector Triangle (θ = ${thetaDeg.toFixed(0)}°)`, leftBox.x + 4, leftBox.y + 15);

      // Tip-to-tail vectors: p0 = (0,0), p1 = (sx,0), p2 = (sx + sy*rho, -sy*sinT)
      const p0x = 0;
      const p0y = 0;
      const p1x = sx;
      const p1y = 0;
      const p2x = sx + sy * rho;
      const p2y = -sy * sinT;

      const minX = Math.min(p0x, p1x, p2x);
      const maxX = Math.max(p0x, p1x, p2x);
      const minY = Math.min(p0y, p1y, p2y);
      const maxY = Math.max(p0y, p1y, p2y);

      const spanX = Math.max(1.5, maxX - minX);
      const spanY = Math.max(1.5, maxY - minY);
      const padX = 36;
      const padTop = 44;
      const padBot = 36;
      const availW = leftBox.w - padX * 2;
      const availH = leftBox.h - padTop - padBot;
      const scale = Math.min(availW / spanX, availH / spanY);

      const cxWorld = (minX + maxX) / 2;
      const cyWorld = (minY + maxY) / 2;
      const cxPx = leftBox.x + leftBox.w / 2;
      const cyPx = leftBox.y + padTop + availH / 2;

      const tx = (wx: number) => cxPx + (wx - cxWorld) * scale;
      const ty = (wy: number) => cyPx + (wy - cyWorld) * scale;

      const A = { x: tx(p0x), y: ty(p0y) };
      const B = { x: tx(p1x), y: ty(p1y) };
      const C = { x: tx(p2x), y: ty(p2y) };

      // Faint triangle fill
      if (sinT > 0.04) {
        ctx.fillStyle = rgba(T.teal, hlRes ? 0.16 : pythagDim ? 0.04 : 0.08);
        ctx.beginPath();
        ctx.moveTo(A.x, A.y);
        ctx.lineTo(B.x, B.y);
        ctx.lineTo(C.x, C.y);
        ctx.closePath();
        ctx.fill();
      }

      // Exterior angle θ = arccos(ρ) wedge at B when highlighting correlation cross-term
      if (hlCov) {
        const extLen = Math.min(34, Math.max(18, scale * Math.min(sx, sy) * 0.65));
        const angY = Math.atan2(C.y - B.y, C.x - B.x);
        // Dashed continuation of Leg X along +x
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(T.amber, 0.72);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(B.x, B.y);
        ctx.lineTo(B.x + extLen + 10, B.y);
        ctx.stroke();
        ctx.restore();

        if (rho < 0.995) {
          const endAngle = sinT < 0.03 ? -Math.PI : angY;
          ctx.fillStyle = rgba(T.amber, 0.22);
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.arc(B.x, B.y, extLen, 0, endAngle, true);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = rgba(T.amber, 0.98);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(B.x, B.y, extLen, 0, endAngle, true);
          ctx.stroke();
        }
        const lblAng = rho >= 0.995 ? -0.45 : (sinT < 0.03 ? -Math.PI / 2 : angY / 2);
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.fillText(
          `θ=${thetaDeg.toFixed(0)}°`,
          B.x + Math.cos(lblAng) * (extLen + 16),
          B.y + Math.sin(lblAng) * (extLen + 14) + 3,
        );
      }

      // Right-angle box when orthogonal (rho ≈ 0)
      if (Math.abs(rho) < 0.015) {
        const s = Math.min(12, scale * Math.min(sx, sy) * 0.25);
        ctx.strokeStyle = rgba(hlCov ? T.amber : T.muted, hlCov ? 0.95 : pythagDim ? 0.4 : 0.8);
        ctx.lineWidth = hlCov ? 2 : 1.4;
        ctx.strokeRect(B.x - s, B.y - s, s, s);
      }

      // Leg X (blue)
      ctx.strokeStyle = rgba(T.blue, pythagDim ? 0.4 : 0.95);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();

      // Leg Y (amber) — slightly offset when rho == +-1 so both segments stay visible
      const yOffset = sinT < 0.03 ? -6 : 0;
      if (hlCov) {
        ctx.strokeStyle = rgba(T.amber, 0.26);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(B.x, B.y + yOffset);
        ctx.lineTo(C.x, C.y + yOffset);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.amber, hlRes ? 0.4 : 0.95);
      ctx.lineWidth = hlCov ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.moveTo(B.x, B.y + yOffset);
      ctx.lineTo(C.x, C.y + yOffset);
      ctx.stroke();

      // Resultant SD(X+Y) (teal)
      const rOffset = sinT < 0.03 ? 6 : 0;
      if (hlRes) {
        ctx.strokeStyle = rgba(T.teal, 0.26);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(A.x, A.y + rOffset);
        ctx.lineTo(C.x, C.y + rOffset);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, hlCov ? 0.42 : 0.98);
      ctx.lineWidth = hlRes ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.moveTo(A.x, A.y + rOffset);
      ctx.lineTo(C.x, C.y + rOffset);
      ctx.stroke();

      // Vertices
      for (const pt of [A, B, C]) {
        ctx.fillStyle = rgba(T.fg, 0.88);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp leg labels
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.blue, pythagDim ? 0.45 : 1);
      ctx.fillText(`σX = ${sx.toFixed(1)}`, (A.x + B.x) / 2, A.y + 18);

      ctx.fillStyle = rgba(T.amber, hlRes ? 0.45 : 1);
      const yMidX = (B.x + C.x) / 2;
      const yMidY = (B.y + C.y) / 2;
      ctx.fillText(`σY = ${sy.toFixed(1)}`, yMidX + (rho >= 0 ? 28 : -28), yMidY - 8 + yOffset);

      ctx.fillStyle = rgba(T.teal, hlCov ? 0.45 : 1);
      const rMidX = (A.x + C.x) / 2;
      const rMidY = (A.y + C.y) / 2;
      ctx.fillText(`SD = ${sdSum.toFixed(2)}`, rMidX - (sinT > 0.15 ? 24 : 0), rMidY + (sinT > 0.15 ? -10 : 28));
    }

    // --- Right Panel: 2,000-Draw Monte Carlo Histogram of X + Y ---
    {
      const rx = rightBox.x + 12;
      const rw = rightBox.w - 22;
      const ry = rightBox.y + 30;
      const rh = rightBox.h - 56;
      const halfSpan = Math.max(11, naiveSum * 2.2);
      const bins = 36;
      const binW = (2 * halfSpan) / bins;
      const counts = new Float64Array(bins);

      let sumVal = 0;
      let sumSq = 0;
      const n = z1Samples.length;
      for (let i = 0; i < n; i++) {
        const x = sx * z1Samples[i];
        const y = sy * (rho * z1Samples[i] + sinT * z2Samples[i]);
        const s = x + y;
        sumVal += s;
        sumSq += s * s;
        const idx = Math.floor((s + halfSpan) / binW);
        if (idx >= 0 && idx < bins) counts[idx]++;
      }
      const empMean = sumVal / n;
      const empSd = Math.sqrt(Math.max(0, sumSq / n - empMean * empMean));

      let maxDens = normalPdf(0, 0, Math.max(0.25, sdSum));
      for (let i = 0; i < bins; i++) {
        const d = counts[i] / (n * binW);
        if (d > maxDens) maxDens = d;
      }
      maxDens = Math.max(0.08, maxDens * 1.15);

      const toX = (z: number) => rx + ((z + halfSpan) / (2 * halfSpan)) * rw;
      const toY = (d: number) => ry + rh - (d / maxDens) * rh;

      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText(`2,000 Draws of X + Y (sim SD = ${empSd.toFixed(2)})`, rightBox.x + 4, rightBox.y + 15);

      // Histogram bars
      const barPx = rw / bins;
      ctx.fillStyle = rgba(T.blue, pythagDim ? 0.2 : 0.35);
      ctx.strokeStyle = rgba(T.blue, pythagDim ? 0.35 : 0.65);
      ctx.lineWidth = 0.8;
      for (let i = 0; i < bins; i++) {
        const d = counts[i] / (n * binW);
        const y = toY(d);
        ctx.fillRect(rx + i * barPx, y, barPx - 0.5, ry + rh - y);
      }

      // Naive sum reference ticks (±(σX + σY))
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.crimson, hlRes ? 0.4 : 0.72);
      ctx.lineWidth = hlCov ? 1.8 : 1.4;
      for (const sgn of [-1, 1]) {
        const nx = toX(sgn * naiveSum);
        ctx.beginPath();
        ctx.moveTo(nx, ry + 12);
        ctx.lineTo(nx, ry + rh);
        ctx.stroke();
      }
      ctx.restore();

      // Exact Normal overlay
      if (sdSum > 0.05) {
        const traceNormal = () => {
          ctx.beginPath();
          for (let i = 0; i <= 120; i++) {
            const z = -halfSpan + (i / 120) * 2 * halfSpan;
            const px = toX(z);
            const py = toY(normalPdf(z, 0, sdSum));
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        };
        if (hlRes) {
          ctx.save();
          ctx.strokeStyle = rgba(T.teal, 0.26);
          ctx.lineWidth = 8;
          traceNormal();
          ctx.stroke();
          ctx.restore();
        }
        ctx.strokeStyle = rgba(T.teal, hlCov ? 0.75 : 0.98);
        ctx.lineWidth = hlRes ? 3.2 : 2.2;
        traceNormal();
        ctx.stroke();

        // ±1 SD bracket along bottom
        const brY = ry + rh - 6;
        const bxL = toX(-sdSum);
        const bxR = toX(sdSum);
        if (hlRes) {
          ctx.strokeStyle = rgba(T.teal, 0.28);
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(bxL, brY);
          ctx.lineTo(bxR, brY);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.teal, hlCov ? 0.72 : 1);
        ctx.lineWidth = hlRes ? 3.2 : 2.4;
        ctx.beginPath();
        ctx.moveTo(bxL, brY);
        ctx.lineTo(bxR, brY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bxL, brY - 5);
        ctx.lineTo(bxL, brY + 5);
        ctx.moveTo(bxR, brY - 5);
        ctx.lineTo(bxR, brY + 5);
        ctx.stroke();
      }

      // X axis
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry + rh);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.stroke();

      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.subtle, 0.9);
      ctx.fillText('0', toX(0), ry + rh + 16);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText(`±${sdSum.toFixed(1)}`, toX(sdSum), ry + rh + 16);
      if (Math.abs(naiveSum - sdSum) > 0.7) {
        ctx.fillStyle = rgba(T.crimson, 0.9);
        ctx.fillText(`naive ±${naiveSum.toFixed(1)}`, toX(naiveSum) - 8, ry + 10);
      }
    }

    valSx.textContent = sx.toFixed(1);
    valSy.textContent = sy.toFixed(1);
    valRho.textContent = rho.toFixed(2);
    pythagReadout.textContent = `SD(X+Y) = ${sdSum.toFixed(2)} vs. naive ${naiveSum.toFixed(2)}`;

    const covTerm = 2 * rho * sx * sy;
    const covSign = covTerm >= 0 ? '+' : '-';
    pythagEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Law of Cosines</span>${renderInlineMath(`\\hl{resultant-spread}{teal}{\\mathrm{Var}(X+Y)} = ${sx.toFixed(1)}^2 + ${sy.toFixed(1)}^2 ${covSign} \\hl{cov-cross-term}{amber}{${Math.abs(covTerm).toFixed(2)}} = \\mathbf{${varSum.toFixed(2)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Spread</span>${renderInlineMath(`\\hl{resultant-spread}{teal}{\\mathrm{SD}(X+Y)} = \\sqrt{${varSum.toFixed(2)}} = \\mathbf{${sdSum.toFixed(2)}} \\quad\\text{vs. naive}\\quad \\sigma_X + \\sigma_Y = \\mathbf{${naiveSum.toFixed(2)}}`, false)}</div>`;
  }

  pythagPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      const p = btn.dataset.pythag ? PYTHAG_PRESETS[btn.dataset.pythag] : undefined;
      if (!p) return;
      sx = p.sx;
      sy = p.sy;
      rho = p.rho;
      slSx.value = String(sx);
      slSy.value = String(sy);
      slRho.value = String(rho);
      syncPythagPresetButtons();
      drawPythag();
    }),
  );

  pythagIndepBtn.addEventListener('click', () => {
    rho = 0.0;
    slRho.value = '0.00';
    syncPythagPresetButtons();
    drawPythag();
  });

  pythagResampleBtn.addEventListener('click', () => {
    pythagSeed += 17;
    generateDraws(pythagSeed);
    drawPythag();
  });

  slSx.addEventListener('input', () => {
    sx = parseFloat(slSx.value);
    syncPythagPresetButtons();
    drawPythag();
  });

  slSy.addEventListener('input', () => {
    sy = parseFloat(slSy.value);
    syncPythagPresetButtons();
    drawPythag();
  });

  slRho.addEventListener('input', () => {
    rho = parseFloat(slRho.value);
    syncPythagPresetButtons();
    drawPythag();
  });

  // Initial sync & render
  function renderAll() {
    T = getThemeColors();
    syncBeamSwatches();
    syncInertiaSwatches();
    syncPythagSwatches();
    drawBeam();
    drawInertia();
    drawPythag();
  }

  renderAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawBeam();
    drawInertia();
    drawPythag();
  });
  const stopTheme = onThemeChange(() => renderAll());
  const stopResize = observeResize([beamCanvas, inertiaCanvas, pythagCanvas], () => {
    drawBeam();
    drawInertia();
    drawPythag();
  });

  return () => {
    if (beamRaf !== null) window.cancelAnimationFrame(beamRaf);
    offMathHl();
    stopTheme();
    stopResize();
    beamCanvas.removeEventListener('pointerdown', onPointerDown);
    beamCanvas.removeEventListener('pointermove', onPointerMove);
    beamCanvas.removeEventListener('pointerup', onPointerUp);
    beamCanvas.removeEventListener('pointercancel', onPointerUp);
  };
}
