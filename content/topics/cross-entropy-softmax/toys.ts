import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import { wireCodeDrawers, wireMathHighlights, wireQuizCards, type MathHighlightDef } from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function softmax(logits: readonly number[], tau = 1): number[] {
  let m = -Infinity;
  for (let i = 0; i < logits.length; i++) {
    const v = logits[i] / tau;
    if (v > m) m = v;
  }
  const exps = new Array<number>(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = Math.exp(logits[i] / tau - m);
    exps[i] = e;
    sum += e;
  }
  return exps.map((e) => e / sum);
}

function entropyNats(p: readonly number[]): number {
  let h = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 1e-15) h -= p[i] * Math.log(p[i]);
  }
  return h;
}

function smoothedTarget(yIdx: number, k: number, eps: number): number[] {
  const out = new Array<number>(k).fill(eps / k);
  out[yIdx] += 1 - eps;
  return out;
}

function crossEntropy(target: readonly number[], probs: readonly number[]): number {
  let loss = 0;
  for (let i = 0; i < target.length; i++) {
    if (target[i] > 0) loss -= target[i] * Math.log(Math.max(1e-15, probs[i]));
  }
  return loss;
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  borderColor: string | null = null,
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
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, y, boxW, boxH);
  }
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

function drawVerticalSpring(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  topY: number,
  halfW: number,
  color: string,
  lineWidth = 2,
): void {
  const height = Math.max(6, baseY - topY);
  const coils = clamp(Math.round(height / 14), 3, 9);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  const stub = Math.min(5, height * 0.12);
  ctx.lineTo(cx, baseY - stub);
  const span = Math.max(2, height - stub * 2);
  const step = span / coils;
  for (let i = 0; i < coils; i++) {
    const yMid = baseY - stub - (i + 0.5) * step;
    const side = i % 2 === 0 ? 1 : -1;
    ctx.lineTo(cx + side * halfW, yMid);
  }
  ctx.lineTo(cx, topY + stub);
  ctx.lineTo(cx, topY);
  ctx.stroke();

  // Top plate cap
  ctx.lineWidth = lineWidth + 0.8;
  ctx.beginPath();
  ctx.moveTo(cx - halfW - 3, topY);
  ctx.lineTo(cx + halfW + 3, topY);
  ctx.stroke();
}

function formatScale(val: number): string {
  if (!Number.isFinite(val)) return 'OVERFLOW (∞)';
  if (val >= 1e5) return val.toExponential(2);
  if (val >= 100) return val.toFixed(0);
  if (val >= 10) return val.toFixed(1);
  return val.toFixed(2);
}

const CLASSES = ['Cat', 'Dog', 'Fox', 'Owl'];
const DEFAULT_Z = [2.0, 1.0, 0.2, -0.5];
const MAX_ENTROPY = Math.log(4);

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'ce-q1':
    'Because $e^{(z_k + 10)/\\tau} = e^{10/\\tau} e^{z_k/\\tau}$, the common factor cancels exactly between numerator and denominator, leaving every $p_k$ and entropy $H(p)$ identical. In IEEE-754 arithmetic, subtracting $m = \\max_j z_j$ first prevents exp() overflow.',
  'ce-q2':
    'The negative gradient is $-\\partial \\mathcal{L}/\\partial z_k = y_k - p_k$. Subtracting $\\mathbf{p} = (0.10, 0.60, 0.20, 0.10)$ from $\\mathbf{y} = (1, 0, 0, 0)$ yields $(+0.90, -0.60, -0.20, -0.10)$, whose entries sum to $0$ exactly.',
  'ce-q3':
    'With $K = 4$ and $\\varepsilon = 0.20$, the smoothed true target is $\\tilde{y}_1 = 0.80 + 0.20/4 = 0.85$ (each wrong class gets $0.05$). Setting $p_1 = 0.85$ with three tied non-target logits gives $\\Delta^* = \\log\\frac{4 - 3(0.20)}{0.20} = \\log(17) \\approx 2.833$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'shift-anchor': {
    label: 'Shift-Invariant Max Anchor',
    tip: 'Subtracting $m = \\max_j z_j$ leaves every softmax ratio identical while keeping the largest exponent at $e^0 = 1$, preventing floating-point overflow.',
    color: 'gold',
  },
  'softmax-entropy': {
    label: 'Shannon Entropy Gauge',
    tip: 'Shannon entropy measures how spread out probability mass is, collapsing toward $0$ when cold ($\\tau \\to 0$) and peaking at $\\log 4$ when tied.',
    color: 'purple',
  },
  'nll-surprise': {
    label: 'Bankruptcy Surprise Penalty',
    tip: 'Negative log-likelihood charges steep surprise as $p_y \\to 0$, and its $1/p_y$ derivative cancels the softmax Jacobian so gradients never stall on confident errors.',
    color: 'blue',
  },
  'true-pull': {
    label: 'True-Class Upward Pull',
    tip: 'The upward force pulling the true logit increases linearly with mistake size $1 - p_y$, hitting nearly $+1$ when the model is confidently wrong.',
    color: 'teal',
  },
  'imposter-push': {
    label: 'Imposter Downward Push',
    tip: 'Each wrong class is pushed down in exact proportion to its probability $p_k$, so the loudest imposter absorbs the blame and total force sums to $0$.',
    color: 'amber',
  },
  'margin-penalty': {
    label: 'Linear Margin Penalty',
    tip: 'Label smoothing adds a linear penalty proportional to the logit gap $z_y - \\bar{z}$, bending the flat loss floor into a bowl with finite optimal margin $\\Delta^*$.',
    color: 'teal',
  },
  'gumbel-max': {
    label: 'Gumbel-Max Noisy Winner',
    tip: 'Adding independent $\\mathrm{Gumbel}(0,1)$ noise and taking $\\arg\\max$ samples from $\\mathrm{softmax}(\\mathbf{z})$ exactly without computing the normalizing denominator $\\sum_j e^{z_j}$.',
    color: 'amber',
  },
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  const classColors = (): RGB[] => [T.teal, T.blue, T.amber, T.purple];

  // =========================================================================
  // Stage 01 — Competing Springs, Temperature & Shift Invariance
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-ce-softmax');
  const ce1PresetBtns = qa<HTMLButtonElement>('.ce1-preset');
  const btnCe1Shift = q<HTMLButtonElement>('#btn-ce1-shift');
  const btnCe1Reset = q<HTMLButtonElement>('#btn-ce1-reset');
  const ce1Sliders = [
    q<HTMLInputElement>('#sl-ce1-z1'),
    q<HTMLInputElement>('#sl-ce1-z2'),
    q<HTMLInputElement>('#sl-ce1-z3'),
    q<HTMLInputElement>('#sl-ce1-z4'),
  ];
  const ce1Vals = [
    q<HTMLElement>('#val-ce1-z1'),
    q<HTMLElement>('#val-ce1-z2'),
    q<HTMLElement>('#val-ce1-z3'),
    q<HTMLElement>('#val-ce1-z4'),
  ];
  const slCe1Tau = q<HTMLInputElement>('#sl-ce1-tau');
  const valCe1Tau = q<HTMLElement>('#val-ce1-tau');
  const ce1Readout = q<HTMLElement>('#ce1-readout');
  const ce1Eq = q<HTMLElement>('#ce1-eq');

  const s1 = {
    zBase: [...DEFAULT_Z],
    shift: 0,
    tau: 1.0,
    pulseShift: 0,
  };
  let s1AnimId: number | null = null;

  function s1EffectiveZ(): number[] {
    return s1.zBase.map((v) => v + s1.shift);
  }

  function syncS1Controls() {
    for (let i = 0; i < 4; i++) {
      ce1Sliders[i].value = s1.zBase[i].toFixed(1);
      const eff = s1.zBase[i] + s1.shift;
      ce1Vals[i].textContent = s1.shift > 0 ? `${eff.toFixed(1)} (+${s1.shift})` : eff.toFixed(1);
    }
    slCe1Tau.value = s1.tau.toFixed(2);
    valCe1Tau.textContent = s1.tau.toFixed(2);
  }

  function triggerShiftPulse() {
    if (prefersReducedMotion()) {
      s1.pulseShift = 0;
      drawS1();
      return;
    }
    s1.pulseShift = 1.0;
    if (s1AnimId !== null) window.cancelAnimationFrame(s1AnimId);
    const tick = () => {
      s1.pulseShift = Math.max(0, s1.pulseShift - 0.045);
      drawS1();
      if (s1.pulseShift > 0.01) {
        s1AnimId = window.requestAnimationFrame(tick);
      } else {
        s1.pulseShift = 0;
        s1AnimId = null;
      }
    };
    s1AnimId = window.requestAnimationFrame(tick);
  }

  function drawS1() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 585 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const zEff = s1EffectiveZ();
    const probs = softmax(zEff, s1.tau);
    const H = entropyNats(probs);
    const cols = classColors();
    let topIdx = 0;
    for (let i = 1; i < 4; i++) {
      if (probs[i] > probs[topIdx]) topIdx = i;
    }
    const maxZ = Math.max(...zEff);
    const relSprings = zEff.map((v) => Math.exp((v - maxZ) / s1.tau));
    const shiftFactor = Math.exp(s1.shift / s1.tau);
    const hlShift = activeHl === 'shift-anchor';
    const hlEnt = activeHl === 'softmax-entropy';

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 40 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 244 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left Panel: Raw Logits + Coiled Exponential Springs
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Raw Logits zₖ & Springs exp((zₖ − m)/τ)`, lBox.x, lBox.y - 10);

    // Top half: signed raw logit bars centered dynamically around mean or 0
    const zBandTop = lBox.y + 30;
    const zBandH = Math.floor(lBox.h * 0.34);
    const barGap = 10;
    const rowH = Math.floor((zBandH - barGap * 0.6) / 4);
    const zMin = Math.min(-4, ...zEff) - 0.5;
    const zMax = Math.max(4, ...zEff) + 0.5;
    const zTrackX = lBox.x + 42;
    const zTrackW = lBox.w - 92;
    const toZX = (v: number) => zTrackX + ((v - zMin) / (zMax - zMin)) * zTrackW;
    const zeroX = toZX(0);

    // Subtle shift highlight overlay
    if (s1.pulseShift > 0.01 || hlShift) {
      ctx.fillStyle = rgba(T.gold, Math.max(s1.pulseShift * 0.16, hlShift ? 0.09 : 0));
      ctx.fillRect(lBox.x + 1, lBox.y + 1, lBox.w - 2, lBox.h - 2);
    }

    if (hlShift) {
      ctx.save();
      ctx.strokeStyle = rgba(T.gold, 0.85);
      ctx.lineWidth = 2;
      ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);
      const maxX = toZX(maxZ);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.gold, 0.95);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(maxX, zBandTop - 6);
      ctx.lineTo(maxX, zBandTop + zBandH + 4);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = rgba(T.gold, 1);
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('m', clamp(toZX(maxZ), zTrackX + 8, zTrackX + zTrackW - 8), zBandTop - 9);
    }

    ctx.strokeStyle = rgba(T.border, 0.95);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(zeroX, zBandTop - 4);
    ctx.lineTo(zeroX, zBandTop + zBandH + 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const ry = zBandTop + i * (rowH + 3);
      const isTop = i === topIdx;
      const barCol = isTop ? T.teal : cols[i];
      ctx.fillStyle = rgba(T.fg, hlEnt ? 0.58 : 0.92);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(CLASSES[i], lBox.x + 10, ry + rowH * 0.72);

      const x0 = Math.min(zeroX, toZX(zEff[i]));
      const bw = Math.max(2, Math.abs(toZX(zEff[i]) - zeroX));
      const baseAlpha = isTop ? 0.92 : 0.62;
      ctx.fillStyle = rgba(barCol, hlEnt ? baseAlpha * 0.45 : baseAlpha);
      ctx.fillRect(x0, ry + 2, bw, Math.max(7, rowH - 4));

      ctx.fillStyle = rgba(T.fg, hlEnt ? 0.58 : 0.9);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(zEff[i].toFixed(1), lBox.x + lBox.w - 10, ry + rowH * 0.72);
    }

    // Shift badge in top-right of left panel
    const badgeColor = s1.shift > 0 || hlShift ? rgba(T.gold, 1) : rgba(T.subtle, 1);
    const badgeText =
      s1.shift > 0
        ? `Shift +${s1.shift} · ×${formatScale(shiftFactor)}`
        : `m = max z = ${maxZ.toFixed(1)} · τ = ${s1.tau.toFixed(2)}`;
    drawTextPill(
      ctx,
      [{ text: badgeText, color: badgeColor }],
      lBox.x + lBox.w - 8,
      lBox.y + 6,
      rgba(T.bg, 0.94),
      s1.shift > 0 || hlShift ? rgba(T.gold, hlShift ? 0.95 : 0.6) : null,
      'right',
    );

    // Bottom half: coiled exponential springs sharing the rigid ceiling/floor
    const spFloorY = lBox.y + lBox.h - 24;
    const spMaxH = Math.max(58, spFloorY - (zBandTop + zBandH + 34));
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Relative Spring Tension  e^((zₖ−m)/τ)', lBox.x + 10, zBandTop + zBandH + 22);

    // Anchored e^0 = 1.00 ceiling line spotlight when hovering shift-anchor
    if (hlShift) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.gold, 0.95);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(lBox.x + 14, spFloorY - spMaxH);
      ctx.lineTo(lBox.x + lBox.w - 14, spFloorY - spMaxH);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = rgba(T.gold, 1);
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('e⁰ = 1.00 cap', lBox.x + lBox.w - 14, spFloorY - spMaxH - 5);
    }

    // Rigid floor line
    ctx.strokeStyle = rgba(T.fg, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lBox.x + 14, spFloorY);
    ctx.lineTo(lBox.x + lBox.w - 14, spFloorY);
    ctx.stroke();

    const colSpan = (lBox.w - 40) / 4;
    for (let i = 0; i < 4; i++) {
      const cx = lBox.x + 20 + colSpan * (i + 0.5);
      const isTop = i === topIdx;
      const springH = Math.max(6, relSprings[i] * spMaxH);
      const halfW = Math.min(13, colSpan * 0.24);
      const baseAlpha = isTop ? 0.96 : 0.72;
      drawVerticalSpring(
        ctx,
        cx,
        spFloorY,
        spFloorY - springH,
        halfW,
        rgba(isTop ? T.teal : cols[i], hlEnt ? baseAlpha * 0.45 : baseAlpha),
        isTop ? 2.4 : 1.9,
      );
      ctx.fillStyle = rgba(hlShift && isTop ? T.gold : T.fg, hlEnt ? 0.55 : 0.9);
      ctx.font = hlShift && isTop ? '700 10.5px ui-monospace, SFMono-Regular, monospace' : '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(relSprings[i].toFixed(2), cx, spFloorY - springH - 6);
      ctx.fillStyle = rgba(T.subtle, hlEnt ? 0.58 : 1);
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(CLASSES[i], cx, spFloorY + 14);
    }

    // Right Panel: Normalized Softmax Probabilities + Entropy Meter
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Softmax Probabilities pₖ (sum = 1.000)', rBox.x, rBox.y - 10);

    const pFloorY = rBox.y + rBox.h - 68;
    const pTopY = rBox.y + 32;
    const pH = pFloorY - pTopY;
    const pLeft = rBox.x + 34;
    const pW = rBox.w - 46;
    const toPY = (p: number) => pFloorY - clamp(p, 0, 1) * pH;

    // Grid & uniform 0.25 dashed reference line
    ctx.strokeStyle = rgba(T.border, 0.7);
    ctx.lineWidth = 1;
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const yv of [0, 0.5, 1.0]) {
      const py = toPY(yv);
      ctx.beginPath();
      ctx.moveTo(pLeft, py);
      ctx.lineTo(rBox.x + rBox.w - 10, py);
      ctx.stroke();
      ctx.fillText(yv.toFixed(1), pLeft - 5, py + 3.5);
    }

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.85);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pLeft, toPY(0.25));
    ctx.lineTo(rBox.x + rBox.w - 10, toPY(0.25));
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.amber, 0.96);
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('uniform 0.25', rBox.x + rBox.w - 12, toPY(0.25) - 4);

    // Probability bars
    const pColW = pW / 4;
    const barW = Math.min(46, pColW * 0.62);
    for (let i = 0; i < 4; i++) {
      const cx = pLeft + pColW * (i + 0.5);
      const isTop = i === topIdx;
      const by = toPY(probs[i]);
      const baseAlpha = isTop ? 0.92 : 0.62;
      ctx.fillStyle = rgba(isTop ? T.teal : cols[i], hlEnt ? baseAlpha * 0.42 : baseAlpha);
      ctx.fillRect(cx - barW / 2, by, barW, pFloorY - by);
      ctx.strokeStyle = rgba(isTop ? T.teal : cols[i], hlEnt ? 0.45 : 1);
      ctx.lineWidth = isTop ? 1.8 : 1.1;
      ctx.strokeRect(cx - barW / 2, by, barW, pFloorY - by);

      ctx.fillStyle = rgba(T.fg, hlEnt ? 0.55 : 0.95);
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${(probs[i] * 100).toFixed(1)}%`, cx, Math.max(rBox.y + 18, by - 5));
      ctx.fillStyle = rgba(T.subtle, hlEnt ? 0.58 : 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.fillText(CLASSES[i], cx, pFloorY + 15);
    }

    // Shift-invariant flash check mark
    if (s1.shift > 0) {
      drawTextPill(
        ctx,
        [{ text: `p unchanged! (shift +${s1.shift})`, color: rgba(T.teal, 1) }],
        rBox.x + rBox.w - 8,
        rBox.y + 6,
        rgba(T.bg, 0.92),
        rgba(T.teal, 0.55),
        'right',
      );
    }

    // Entropy H(p) bar at bottom of right panel
    const entY = rBox.y + rBox.h - 32;
    const entW = rBox.w - 28;
    const entX = rBox.x + 14;
    if (hlEnt) {
      ctx.fillStyle = rgba(T.purple, 0.14);
      ctx.fillRect(entX - 6, entY - 21, entW + 12, 42);
      ctx.strokeStyle = rgba(T.purple, 0.9);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(entX - 6, entY - 21, entW + 12, 42);
    }
    ctx.fillStyle = rgba(hlEnt ? T.purple : T.muted, 1);
    ctx.font = hlEnt ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Entropy H(p) = ${H.toFixed(3)} nats`, entX, entY - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(hlEnt ? T.purple : T.subtle, hlEnt ? 0.9 : 1);
    ctx.fillText(`max log(4) = ${MAX_ENTROPY.toFixed(3)}`, entX + entW, entY - 6);

    ctx.fillStyle = rgba(T.border, hlShift ? 0.35 : 0.55);
    ctx.fillRect(entX, entY, entW, 13);
    if (hlEnt) {
      ctx.fillStyle = rgba(T.purple, 0.3);
      ctx.fillRect(entX - 2, entY - 2, clamp(H / MAX_ENTROPY, 0, 1) * entW + 4, 17);
    }
    ctx.fillStyle = rgba(T.purple, hlShift ? 0.42 : hlEnt ? 1 : 0.88);
    ctx.fillRect(entX, entY, clamp(H / MAX_ENTROPY, 0, 1) * entW, 13);
    ctx.strokeStyle = rgba(hlEnt ? T.purple : T.border, 1);
    ctx.lineWidth = hlEnt ? 2 : 1;
    ctx.strokeRect(entX, entY, entW, 13);

    // Readout & Equation bridge
    const pStr = probs.map((v) => v.toFixed(3)).join(', ');
    const overflowMsg = !Number.isFinite(shiftFactor) ? ' · naive exp() OVERFLOW!' : '';
    ce1Readout.textContent = `z=(${zEff.map((v) => v.toFixed(1)).join(', ')}) · τ=${s1.tau.toFixed(2)} · p=(${pStr}) · H=${H.toFixed(3)} nats${overflowMsg}`;
    const shiftTex =
      s1.shift > 0
        ? `m = ${maxZ.toFixed(1)},\\; e^{${s1.shift}/${s1.tau.toFixed(2)}} ${Number.isFinite(shiftFactor) ? `\\approx ${formatScale(shiftFactor)}` : '= \\infty'}\\text{ cancels!}`
        : `m = ${maxZ.toFixed(1)}`;
    ce1Eq.innerHTML = renderInlineMath(
      `\\mathbf{p} = (${probs.map((v) => v.toFixed(3)).join(',\\, ')}), \\qquad \\hl{softmax-entropy}{purple}{H(p) = ${H.toFixed(3)}\\text{ nats}} \\;\\;(${((H / MAX_ENTROPY) * 100).toFixed(0)}\\%\\text{ of }\\log 4), \\qquad \\hl{shift-anchor}{gold}{${shiftTex}}`,
    );
  }

  function applyS1Preset(name: string) {
    s1.shift = 0;
    if (name === 'moderate') {
      s1.zBase = [...DEFAULT_Z];
      s1.tau = 1.0;
    } else if (name === 'sharp') {
      s1.zBase = [...DEFAULT_Z];
      s1.tau = 0.35;
    } else if (name === 'flat') {
      s1.zBase = [...DEFAULT_Z];
      s1.tau = 2.5;
    } else if (name === 'tie') {
      s1.zBase = [1.0, 1.0, 1.0, 1.0];
      s1.tau = 1.0;
    }
    ce1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === name ? 'true' : 'false'));
    syncS1Controls();
    drawS1();
  }

  ce1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyS1Preset(btn.dataset.preset ?? 'moderate'));
  });
  btnCe1Shift.addEventListener('click', () => {
    s1.shift += 5;
    syncS1Controls();
    triggerShiftPulse();
  });
  btnCe1Reset.addEventListener('click', () => applyS1Preset('moderate'));
  ce1Sliders.forEach((sl, idx) => {
    sl.addEventListener('input', () => {
      s1.zBase[idx] = Number(sl.value);
      ce1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      syncS1Controls();
      drawS1();
    });
  });
  slCe1Tau.addEventListener('input', () => {
    s1.tau = Number(slCe1Tau.value);
    ce1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    syncS1Controls();
    drawS1();
  });

  // =========================================================================
  // Stage 02 — Surprise Penalty & Zero-Sum Gradient Forces (y_k - p_k)
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-ce-grad');
  const ce2ClassBtns = qa<HTMLButtonElement>('.ce2-class');
  const btnCe2Wrong = q<HTMLButtonElement>('#btn-ce2-wrong');
  const btnCe2Step = q<HTMLButtonElement>('#btn-ce2-step');
  const btnCe2Step5 = q<HTMLButtonElement>('#btn-ce2-step5');
  const btnCe2Reset = q<HTMLButtonElement>('#btn-ce2-reset');
  const slCe2Zy = q<HTMLInputElement>('#sl-ce2-zy');
  const valCe2Zy = q<HTMLElement>('#val-ce2-zy');
  const slCe2Eta = q<HTMLInputElement>('#sl-ce2-eta');
  const valCe2Eta = q<HTMLElement>('#val-ce2-eta');
  const ce2Readout = q<HTMLElement>('#ce2-readout');
  const ce2Eq = q<HTMLElement>('#ce2-eq');

  const s2 = {
    z: [...DEFAULT_Z],
    yIdx: 0,
    eta: 0.6,
    steps: 0,
    dragging: false,
  };
  let s2PlotBox = { x: 0, y: 0, w: 1, h: 1, zMin: -4, zMax: 6 };

  function syncS2Controls() {
    ce2ClassBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Number(b.dataset.cls) === s2.yIdx ? 'true' : 'false'),
    );
    slCe2Zy.value = clamp(s2.z[s2.yIdx], -4, 6).toFixed(2);
    valCe2Zy.textContent = s2.z[s2.yIdx].toFixed(2);
    slCe2Eta.value = s2.eta.toFixed(2);
    valCe2Eta.textContent = s2.eta.toFixed(2);
  }

  function applyS2GradientSteps(count: number) {
    for (let s = 0; s < count; s++) {
      const p = softmax(s2.z, 1.0);
      for (let k = 0; k < 4; k++) {
        const yk = k === s2.yIdx ? 1 : 0;
        s2.z[k] = clamp(s2.z[k] + s2.eta * (yk - p[k]), -6, 6);
      }
      s2.steps++;
    }
    syncS2Controls();
    drawS2();
  }

  function drawS2() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const p = softmax(s2.z, 1.0);
    const loss = -Math.log(Math.max(1e-15, p[s2.yIdx]));
    const forces = p.map((pk, k) => (k === s2.yIdx ? 1 - pk : -pk));
    const forceSum = forces.reduce((a, b) => a + b, 0);
    const hlLoss = activeHl === 'nll-surprise';
    const hlPull = activeHl === 'true-pull';
    const hlPush = activeHl === 'imposter-push';

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 40 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 250 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 244 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left Panel: Loss L(z_y) = -log p_y vs draggable z_y
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Loss Curve L(z_${CLASSES[s2.yIdx]}) — drag glowing dot!`, lBox.x, lBox.y - 10);

    const pxL = lBox.x + 34;
    const pxR = lBox.x + lBox.w - 14;
    const pyT = lBox.y + 22;
    const pyB = lBox.y + lBox.h - 28;
    const plotW = pxR - pxL;
    const plotH = pyB - pyT;
    const zMin = -4;
    const zMax = 6;
    const maxL = 6.5;
    s2PlotBox = { x: pxL, y: pyT, w: plotW, h: plotH, zMin, zMax };

    const toLX = (zv: number) => pxL + ((zv - zMin) / (zMax - zMin)) * plotW;
    const toLY = (lv: number) => pyB - (clamp(lv, 0, maxL) / maxL) * plotH;

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.72);
    ctx.lineWidth = 1;
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const lv of [0, 2, 4, 6]) {
      const yy = toLY(lv);
      ctx.beginPath();
      ctx.moveTo(pxL, yy);
      ctx.lineTo(pxR, yy);
      ctx.stroke();
      ctx.fillText(lv.toFixed(0), pxL - 6, yy + 3.5);
    }
    ctx.textAlign = 'center';
    for (const zv of [-4, -2, 0, 2, 4, 6]) {
      const xx = toLX(zv);
      ctx.fillText(`${zv}`, xx, pyB + 16);
    }

    // Cross-entropy curve sweeping z_y while holding other 3 logits fixed
    const drawLossCurvePath = () => {
      ctx.beginPath();
      const steps = 120;
      for (let i = 0; i <= steps; i++) {
        const zv = zMin + (i / steps) * (zMax - zMin);
        const zTmp = [...s2.z];
        zTmp[s2.yIdx] = zv;
        const pv = softmax(zTmp, 1.0)[s2.yIdx];
        const lv = -Math.log(Math.max(1e-15, pv));
        const xx = toLX(zv);
        const yy = toLY(lv);
        if (i === 0) ctx.moveTo(xx, yy);
        else ctx.lineTo(xx, yy);
      }
    };
    if (hlLoss) {
      ctx.strokeStyle = rgba(T.blue, 0.25);
      ctx.lineWidth = 9.5;
      ctx.lineCap = 'round';
      drawLossCurvePath();
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, hlPull || hlPush ? 0.52 : hlLoss ? 1 : 0.96);
    ctx.lineWidth = hlLoss ? 3.6 : 2.6;
    drawLossCurvePath();
    ctx.stroke();

    // Tangent slope line: slope = dL/dz_y = p_y - 1
    const curZ = clamp(s2.z[s2.yIdx], zMin, zMax);
    const slope = p[s2.yIdx] - 1;
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlLoss ? 0.42 : 0.92);
    ctx.lineWidth = 1.9;
    const tx1 = Math.max(zMin, curZ - 1.45);
    const tx2 = Math.min(zMax, curZ + 1.45);
    ctx.beginPath();
    ctx.moveTo(toLX(tx1), toLY(loss + slope * (tx1 - curZ)));
    ctx.lineTo(toLX(tx2), toLY(loss + slope * (tx2 - curZ)));
    ctx.stroke();
    ctx.restore();

    // Drop guides
    const dotX = toLX(curZ);
    const dotY = toLY(loss);
    ctx.strokeStyle = rgba(T.muted, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dotX, dotY);
    ctx.lineTo(dotX, pyB);
    ctx.stroke();

    // Draggable handle
    if (hlLoss) {
      ctx.strokeStyle = rgba(T.blue, 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = rgba(T.teal, 0.24);
    ctx.beginPath();
    ctx.arc(dotX, dotY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: `L = ${loss.toFixed(3)} nats`, color: rgba(T.blue, 1) },
        { text: `slope dL/dz = ${slope.toFixed(3)}`, color: rgba(T.crimson, hlLoss ? 0.55 : 0.96) },
      ],
      lBox.x + lBox.w - 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      hlLoss ? rgba(T.blue, 0.95) : rgba(T.border, 0.8),
      'right',
    );

    // Right Panel: Gradient Force Vector (y_k - p_k) + Zero-Sum Conservation Bar
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Force Vector −∂L/∂zₖ = yₖ − pₖ', rBox.x, rBox.y - 10);

    const fTop = rBox.y + 34;
    const fRowH = Math.floor((rBox.h - 108) / 4);
    const fZeroX = rBox.x + Math.round(rBox.w * (stacked ? 0.58 : 0.54));
    const fHalfSpan = Math.min(Math.max(48, rBox.w * 0.30), Math.max(48, rBox.x + rBox.w - fZeroX - 18));

    // Zero baseline
    ctx.strokeStyle = rgba(T.fg, 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(fZeroX, fTop - 6);
    ctx.lineTo(fZeroX, fTop + fRowH * 4 + 8);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('−1.0 (push down)', fZeroX - fHalfSpan * 0.72, fTop - 12);
    ctx.fillText('0', fZeroX, fTop - 12);
    ctx.fillText('+1.0 (pull up)', fZeroX + fHalfSpan * 0.72, fTop - 12);

    for (let k = 0; k < 4; k++) {
      const cy = fTop + fRowH * (k + 0.5);
      const isTrue = k === s2.yIdx;
      const f = forces[k];
      const len = f * fHalfSpan;
      const col = isTrue ? T.teal : T.amber;
      const rowFocus = (isTrue && hlPull) || (!isTrue && hlPush);
      const rowDim = hlLoss || (isTrue && hlPush) || (!isTrue && hlPull);

      ctx.fillStyle = isTrue ? rgba(T.teal, rowDim ? 0.36 : 1) : rgba(T.fg, rowDim ? 0.36 : 0.9);
      ctx.font = isTrue || rowFocus ? '700 11px system-ui, -apple-system, sans-serif' : '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(isTrue ? `${CLASSES[k]} ★` : CLASSES[k], rBox.x + 10, cy + 4);

      if (Math.abs(len) > 2) {
        const xEnd = fZeroX + len;
        const dir = len >= 0 ? 1 : -1;
        if (rowFocus) {
          ctx.strokeStyle = rgba(col, 0.28);
          ctx.lineWidth = isTrue ? 14 : 13;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(fZeroX, cy);
          ctx.lineTo(xEnd, cy);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(col, rowDim ? 0.3 : rowFocus ? 1 : 0.96);
        ctx.lineWidth = rowFocus ? (isTrue ? 7.5 : 6.5) : isTrue ? 6 : 5;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(fZeroX, cy);
        ctx.lineTo(xEnd - dir * Math.min(5, Math.abs(len) * 0.4), cy);
        ctx.stroke();

        // Crisp arrowhead
        const ah = rowFocus ? 7.5 : 6;
        ctx.fillStyle = rgba(col, rowDim ? 0.32 : 1);
        ctx.beginPath();
        ctx.moveTo(xEnd + dir * 2.5, cy);
        ctx.lineTo(xEnd - dir * ah, cy - ah);
        ctx.lineTo(xEnd - dir * ah, cy + ah);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = rgba(col, rowDim ? 0.35 : 1);
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = isTrue ? 'left' : 'right';
      const labelX = isTrue ? fZeroX + Math.max(8, len + 7) : fZeroX + Math.min(-8, len - 7);
      const clampedX = clamp(labelX, rBox.x + 56, rBox.x + rBox.w - 48);
      if (isTrue && labelX > rBox.x + rBox.w - 50) {
        ctx.textAlign = 'right';
        ctx.fillText(`${f >= 0 ? '+' : ''}${f.toFixed(3)}`, rBox.x + rBox.w - 8, cy - 10);
      } else if (!isTrue && labelX < rBox.x + 62) {
        ctx.textAlign = 'left';
        ctx.fillText(`${f.toFixed(3)}`, rBox.x + 56, cy - 10);
      } else {
        ctx.fillText(`${f >= 0 ? '+' : ''}${f.toFixed(3)}`, clampedX, cy + 3.5);
      }
    }

    // Conservation balance bar showing exact sum = 0
    const consY = rBox.y + rBox.h - 42;
    const consW = rBox.w - 28;
    const consX = rBox.x + 14;
    const upPull = forces[s2.yIdx];
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Zero-Sum Conservation (step ${s2.steps})`, consX, consY - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText(`Σ force = ${forceSum >= 0 ? '+' : ''}${forceSum.toFixed(3)}`, consX + consW, consY - 6);

    const barH = 12;
    const midCons = consX + consW * 0.5;
    const halfCons = consW * 0.48;
    ctx.fillStyle = rgba(T.border, 0.45);
    ctx.fillRect(consX, consY, consW, barH);
    // Upward pull half (right of center)
    if (hlPull) {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.fillRect(midCons - 1, consY - 3, upPull * halfCons + 4, barH + 6);
    }
    ctx.fillStyle = rgba(T.teal, hlLoss || hlPush ? 0.34 : hlPull ? 1 : 0.9);
    ctx.fillRect(midCons, consY, upPull * halfCons, barH);
    if (hlPull) {
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(midCons, consY, upPull * halfCons, barH);
    }
    // Downward pushes stacked (left of center)
    const pushTotalW = upPull * halfCons;
    if (hlPush) {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.fillRect(midCons - pushTotalW - 3, consY - 3, pushTotalW + 4, barH + 6);
    }
    let cursor = midCons;
    for (let k = 0; k < 4; k++) {
      if (k === s2.yIdx) continue;
      const segW = Math.abs(forces[k]) * halfCons;
      ctx.fillStyle = rgba(classColors()[k], hlLoss || hlPull ? 0.3 : hlPush ? 1 : 0.85);
      ctx.fillRect(cursor - segW, consY, segW, barH);
      cursor -= segW;
    }
    if (hlPush) {
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(midCons - pushTotalW, consY, pushTotalW, barH);
    }
    ctx.strokeStyle = rgba(T.fg, 0.7);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(midCons, consY - 2);
    ctx.lineTo(midCons, consY + barH + 2);
    ctx.stroke();

    ctx.fillStyle = rgba(hlPush ? T.amber : T.subtle, hlPull ? 0.45 : 1);
    ctx.font = hlPush ? '700 10px ui-monospace, SFMono-Regular, monospace' : '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`push = -${upPull.toFixed(3)}`, consX, consY + 25);
    ctx.fillStyle = rgba(hlPull ? T.teal : T.subtle, hlPush ? 0.45 : 1);
    ctx.font = hlPull ? '700 10px ui-monospace, SFMono-Regular, monospace' : '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`pull = +${upPull.toFixed(3)}`, consX + consW, consY + 25);

    const wrongPushSum = forces.reduce((acc, v, k) => (k === s2.yIdx ? acc : acc + -v), 0);
    ce2Readout.textContent = `y=${CLASSES[s2.yIdx]} · p_y=${p[s2.yIdx].toFixed(4)} · loss=${loss.toFixed(3)} nats · forces=(${forces.map((v) => (v >= 0 ? '+' : '') + v.toFixed(3)).join(', ')}) · Σ=${forceSum.toFixed(3)}`;
    ce2Eq.innerHTML = renderInlineMath(
      `\\mathcal{L} = \\hl{nll-surprise}{blue}{-\\log(${p[s2.yIdx].toFixed(3)})} = ${loss.toFixed(3)}, \\qquad \\hl{true-pull}{teal}{+${forces[s2.yIdx].toFixed(2)}} - \\hl{imposter-push}{amber}{${wrongPushSum.toFixed(2)}} = 0, \\qquad \\mathbf{y} - \\mathbf{p} = (${forces.map((v) => (v >= 0 ? '+' : '') + v.toFixed(2)).join(',\\, ')})`,
    );
  }

  function setZyFromPointer(ev: PointerEvent) {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const frac = clamp((px - s2PlotBox.x) / s2PlotBox.w, 0, 1);
    const nextZ = s2PlotBox.zMin + frac * (s2PlotBox.zMax - s2PlotBox.zMin);
    s2.z[s2.yIdx] = Math.round(nextZ * 20) / 20;
    syncS2Controls();
    drawS2();
  }

  const onS2Down = (ev: PointerEvent) => {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= s2PlotBox.x - 16 &&
      px <= s2PlotBox.x + s2PlotBox.w + 16 &&
      py >= s2PlotBox.y - 16 &&
      py <= s2PlotBox.y + s2PlotBox.h + 16
    ) {
      s2.dragging = true;
      s2Canvas.setPointerCapture?.(ev.pointerId);
      setZyFromPointer(ev);
    }
  };
  const onS2Move = (ev: PointerEvent) => {
    if (!s2.dragging) return;
    setZyFromPointer(ev);
  };
  const onS2Up = () => {
    s2.dragging = false;
  };
  s2Canvas.addEventListener('pointerdown', onS2Down);
  s2Canvas.addEventListener('pointermove', onS2Move);
  s2Canvas.addEventListener('pointerup', onS2Up);
  s2Canvas.addEventListener('pointercancel', onS2Up);

  ce2ClassBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2.yIdx = Number(btn.dataset.cls);
      s2.steps = 0;
      syncS2Controls();
      drawS2();
    });
  });
  btnCe2Wrong.addEventListener('click', () => {
    s2.z = [3.0, 0.5, -1.5, 0.0];
    s2.yIdx = 2;
    s2.steps = 0;
    syncS2Controls();
    drawS2();
  });
  btnCe2Step.addEventListener('click', () => applyS2GradientSteps(1));
  btnCe2Step5.addEventListener('click', () => applyS2GradientSteps(5));
  btnCe2Reset.addEventListener('click', () => {
    s2.z = [...DEFAULT_Z];
    s2.yIdx = 0;
    s2.eta = 0.6;
    s2.steps = 0;
    syncS2Controls();
    drawS2();
  });
  slCe2Zy.addEventListener('input', () => {
    s2.z[s2.yIdx] = Number(slCe2Zy.value);
    syncS2Controls();
    drawS2();
  });
  slCe2Eta.addEventListener('input', () => {
    s2.eta = Number(slCe2Eta.value);
    syncS2Controls();
  });

  // =========================================================================
  // Stage 03 — Label Smoothing Bowl & Gumbel-Max Trick
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-ce-smooth');
  const ce3EpsBtns = qa<HTMLButtonElement>('.ce3-eps');
  const btnCe3Mislabel = q<HTMLButtonElement>('#btn-ce3-mislabel');
  const btnCe3Overconf = q<HTMLButtonElement>('#btn-ce3-overconf');
  const btnCe3Draw = q<HTMLButtonElement>('#btn-ce3-draw');
  const btnCe3Reset = q<HTMLButtonElement>('#btn-ce3-reset');
  const slCe3Eps = q<HTMLInputElement>('#sl-ce3-eps');
  const valCe3Eps = q<HTMLElement>('#val-ce3-eps');
  const slCe3Margin = q<HTMLInputElement>('#sl-ce3-margin');
  const valCe3Margin = q<HTMLElement>('#val-ce3-margin');
  const ce3Readout = q<HTMLElement>('#ce3-readout');
  const ce3Eq = q<HTMLElement>('#ce3-eq');

  const s3 = {
    eps: 0.1,
    margin: -4.0,
    seed: 42,
    nDraws: 1000,
    counts: [0, 0, 0, 0],
    totalDrawn: 0,
  };

  function runGumbelDraws(addBatch = 1000, reset = false) {
    if (reset) {
      s3.counts = [0, 0, 0, 0];
      s3.totalDrawn = 0;
    }
    const rng = createSeededRng(s3.seed + s3.totalDrawn * 17);
    const z = DEFAULT_Z;
    for (let i = 0; i < addBatch; i++) {
      let bestK = 0;
      let bestV = -Infinity;
      for (let k = 0; k < 4; k++) {
        const u = clamp(rng(), 1e-12, 1 - 1e-12);
        const g = -Math.log(-Math.log(u));
        const val = z[k] + g;
        if (val > bestV) {
          bestV = val;
          bestK = k;
        }
      }
      s3.counts[bestK]++;
    }
    s3.totalDrawn += addBatch;
  }
  runGumbelDraws(1000, true);

  function syncS3Controls() {
    slCe3Eps.value = s3.eps.toFixed(2);
    valCe3Eps.textContent = s3.eps.toFixed(2);
    slCe3Margin.value = s3.margin.toFixed(1);
    valCe3Margin.textContent = s3.margin >= 0 ? `+${s3.margin.toFixed(1)}` : s3.margin.toFixed(1);
    ce3EpsBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.eps) - s3.eps) < 1e-4 ? 'true' : 'false'),
    );
  }

  function drawS3() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { eps, margin } = s3;
    const yt = smoothedTarget(0, 4, eps);
    const yh = [1, 0, 0, 0];
    const pAtM = softmax([margin, 0, 0, 0], 1.0);
    const hardLoss = crossEntropy(yh, pAtM);
    const smoothLoss = crossEntropy(yt, pAtM);
    const deltaStar = eps > 0 ? Math.log((4 - 3 * eps) / eps) : Infinity;
    const hlSmooth = activeHl === 'margin-penalty';
    const hlGumbel = activeHl === 'gumbel-max';

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 40 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 250 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.54), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 244 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left Panel: Hard vs. Label-Smoothed Cross-Entropy across logit margin Delta
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Loss vs. Margin Δ = z₁ − z_other (K = 4)', lBox.x, lBox.y - 10);

    const pxL = lBox.x + 34;
    const pxR = lBox.x + lBox.w - 14;
    const pyT = lBox.y + 22;
    const pyB = lBox.y + lBox.h - 30;
    const plotW = pxR - pxL;
    const plotH = pyB - pyT;
    const dMin = -6;
    const dMax = 6;
    const maxL = 7.5;

    const toDX = (d: number) => pxL + ((d - dMin) / (dMax - dMin)) * plotW;
    const toLY = (lv: number) => pyB - (clamp(lv, 0, maxL) / maxL) * plotH;

    // Shaded mislabeled region (Delta < 0)
    ctx.fillStyle = rgba(T.crimson, 0.06);
    ctx.fillRect(pxL, pyT, toDX(0) - pxL, plotH);

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.72);
    ctx.lineWidth = 1;
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const lv of [0, 2, 4, 6]) {
      const yy = toLY(lv);
      ctx.beginPath();
      ctx.moveTo(pxL, yy);
      ctx.lineTo(pxR, yy);
      ctx.stroke();
      ctx.fillText(lv.toFixed(0), pxL - 6, yy + 3.5);
    }
    ctx.textAlign = 'center';
    for (const dv of [-6, -3, 0, 3, 6]) {
      ctx.fillText(dv > 0 ? `+${dv}` : `${dv}`, toDX(dv), pyB + 15);
    }
    ctx.fillStyle = rgba(T.crimson, 0.8);
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('mislabeled side', pxL + 6, pyB - 8);

    // Hard target curve (dashed crimson)
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlSmooth || hlGumbel ? 0.36 : 0.9);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const dv = dMin + (i / 120) * (dMax - dMin);
      const pv = softmax([dv, 0, 0, 0], 1.0);
      const lv = crossEntropy(yh, pv);
      const xx = toDX(dv);
      const yy = toLY(lv);
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.restore();

    // Smoothed target curve (solid teal)
    const drawSmoothPath = () => {
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const dv = dMin + (i / 120) * (dMax - dMin);
        const pv = softmax([dv, 0, 0, 0], 1.0);
        const lv = crossEntropy(yt, pv);
        const xx = toDX(dv);
        const yy = toLY(lv);
        if (i === 0) ctx.moveTo(xx, yy);
        else ctx.lineTo(xx, yy);
      }
    };
    if (hlSmooth) {
      ctx.strokeStyle = rgba(T.teal, 0.25);
      ctx.lineWidth = 9.5;
      ctx.lineCap = 'round';
      drawSmoothPath();
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlGumbel ? 0.45 : hlSmooth ? 1 : 0.98);
    ctx.lineWidth = hlSmooth ? 3.6 : 2.5;
    drawSmoothPath();
    ctx.stroke();

    // Optimal Delta* pin on smoothed bowl
    if (Number.isFinite(deltaStar) && deltaStar <= dMax) {
      const pOpt = softmax([deltaStar, 0, 0, 0], 1.0);
      const lOpt = crossEntropy(yt, pOpt);
      ctx.strokeStyle = rgba(T.gold, hlSmooth ? 1 : 0.8);
      ctx.lineWidth = hlSmooth ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(toDX(deltaStar), toLY(lOpt));
      ctx.lineTo(toDX(deltaStar), pyB);
      ctx.stroke();

      if (hlSmooth) {
        ctx.fillStyle = rgba(T.gold, 0.28);
        ctx.beginPath();
        ctx.arc(toDX(deltaStar), toLY(lOpt), 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.gold, hlGumbel ? 0.5 : 1);
      ctx.beginPath();
      ctx.arc(toDX(deltaStar), toLY(lOpt), hlSmooth ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Δ*=${deltaStar.toFixed(2)}`, clamp(toDX(deltaStar), pxL + 26, pxR - 26), pyB - 6);
    }

    // Current margin cursor dots
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(toDX(margin), pyT);
    ctx.lineTo(toDX(margin), pyB);
    ctx.stroke();

    // Visual vertical gap bracket between hard & smoothed loss when hovering margin-penalty
    if (hlSmooth && Math.abs(smoothLoss - hardLoss) > 0.03) {
      const mx = toDX(margin);
      const yHard = toLY(hardLoss);
      const ySm = toLY(smoothLoss);
      ctx.strokeStyle = rgba(T.teal, 0.95);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(mx, yHard);
      ctx.lineTo(mx, ySm);
      ctx.stroke();
    }

    ctx.fillStyle = rgba(T.crimson, hlSmooth || hlGumbel ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(toDX(margin), toLY(hardLoss), 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(T.teal, hlGumbel ? 0.5 : 1);
    ctx.beginPath();
    ctx.arc(toDX(margin), toLY(smoothLoss), hlSmooth ? 6.2 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: `Hard: ${hardLoss.toFixed(3)} nats`, color: rgba(T.crimson, hlSmooth ? 0.55 : 0.96) },
        { text: `Smooth: ${smoothLoss.toFixed(3)} nats`, color: rgba(T.teal, 1) },
      ],
      lBox.x + lBox.w - 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      hlSmooth ? rgba(T.teal, 0.95) : rgba(T.border, 0.8),
      'right',
    );

    // Right Panel: Gumbel-Max Trick empirical frequencies vs exact softmax
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = hlGumbel ? rgba(T.amber, 0.9) : rgba(T.border, 0.9);
    ctx.lineWidth = hlGumbel ? 2 : 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Gumbel-Max Trick (N = ${s3.totalDrawn.toLocaleString()})`, rBox.x, rBox.y - 10);

    const exactP = softmax(DEFAULT_Z, 1.0);
    const empP = s3.counts.map((c) => c / Math.max(1, s3.totalDrawn));
    let maxErr = 0;
    for (let k = 0; k < 4; k++) maxErr = Math.max(maxErr, Math.abs(empP[k] - exactP[k]));

    const gLeft = rBox.x + 34;
    const gW = rBox.w - 46;
    const gFloorY = rBox.y + rBox.h - 46;
    const gTopY = rBox.y + 38;
    const gH = gFloorY - gTopY;
    const toGY = (v: number) => gFloorY - (clamp(v, 0, 0.8) / 0.8) * gH;

    ctx.strokeStyle = rgba(T.border, 0.72);
    ctx.lineWidth = 1;
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const yv of [0, 0.25, 0.5, 0.75]) {
      const yy = toGY(yv);
      ctx.beginPath();
      ctx.moveTo(gLeft, yy);
      ctx.lineTo(rBox.x + rBox.w - 10, yy);
      ctx.stroke();
      ctx.fillText(yv.toFixed(2), gLeft - 5, yy + 3.5);
    }

    const colW = gW / 4;
    const barW = Math.min(38, colW * 0.54);
    for (let k = 0; k < 4; k++) {
      const cx = gLeft + colW * (k + 0.5);
      // Empirical filled bar (amber/gold)
      const ey = toGY(empP[k]);
      if (hlGumbel) {
        ctx.fillStyle = rgba(T.amber, 0.24);
        ctx.fillRect(cx - barW / 2 - 4, ey - 4, barW + 8, gFloorY - ey + 4);
      }
      ctx.fillStyle = rgba(T.amber, hlSmooth ? 0.36 : hlGumbel ? 0.95 : 0.72);
      ctx.fillRect(cx - barW / 2, ey, barW, gFloorY - ey);
      if (hlGumbel) {
        ctx.strokeStyle = rgba(T.amber, 1);
        ctx.lineWidth = 2.0;
        ctx.strokeRect(cx - barW / 2, ey, barW, gFloorY - ey);
      }
      // Exact softmax target outline cap (blue/teal)
      const ty = toGY(exactP[k]);
      ctx.strokeStyle = rgba(T.blue, hlSmooth ? 0.45 : hlGumbel ? 0.72 : 1);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - barW / 2 - 4, ty);
      ctx.lineTo(cx + barW / 2 + 4, ty);
      ctx.stroke();

      ctx.fillStyle = rgba(hlGumbel ? T.amber : T.fg, hlSmooth ? 0.55 : 0.94);
      ctx.font = hlGumbel ? '700 9.5px ui-monospace, SFMono-Regular, monospace' : '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${(empP[k] * 100).toFixed(1)}%`, cx, Math.max(gTopY - 6, Math.min(ey, ty) - 5));

      ctx.fillStyle = rgba(T.subtle, hlSmooth ? 0.55 : 1);
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(CLASSES[k], cx, gFloorY + 15);
    }

    drawTextPill(
      ctx,
      [{ text: `max |emp − p| = ${maxErr.toFixed(4)}`, color: rgba(T.blue, 1) }],
      rBox.x + rBox.w - 8,
      rBox.y + 6,
      rgba(T.bg, 0.9),
      rgba(T.border, 0.8),
      'right',
    );

    ctx.fillStyle = rgba(hlGumbel ? T.amber : T.subtle, 1);
    ctx.font = hlGumbel ? '700 10px system-ui, -apple-system, sans-serif' : '10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('argmax(zₖ + Gₖ) for z = (2.0, 1.0, 0.2, −0.5)', rBox.x + rBox.w / 2, rBox.y + rBox.h - 10);

    const optStr = Number.isFinite(deltaStar) ? deltaStar.toFixed(3) : '+∞';
    const marginPen = 0.75 * eps * margin;
    const penStr = `${marginPen >= 0 ? '+' : ''}${marginPen.toFixed(3)}`;
    ce3Readout.textContent = `ε=${eps.toFixed(2)} · Δ=${margin >= 0 ? '+' : ''}${margin.toFixed(1)} · hard=${hardLoss.toFixed(3)} · smooth=${smoothLoss.toFixed(3)} · Δ*=${optStr} · Gumbel N=${s3.totalDrawn} (max err=${maxErr.toFixed(4)})`;
    ce3Eq.innerHTML = renderInlineMath(
      `\\tilde{y}_1 = ${yt[0].toFixed(3)}, \\qquad \\Delta^* = ${Number.isFinite(deltaStar) ? deltaStar.toFixed(3) : '+\\infty'}, \\qquad \\tilde{\\mathcal{L}} = ${hardLoss.toFixed(3)} \\hl{margin-penalty}{teal}{${penStr}} = ${smoothLoss.toFixed(3)}, \\qquad \\hl{gumbel-max}{amber}{\\max|\\hat{p}-p|=${maxErr.toFixed(4)}}`,
    );
  }

  ce3EpsBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3.eps = Number(btn.dataset.eps);
      syncS3Controls();
      drawS3();
    });
  });
  btnCe3Mislabel.addEventListener('click', () => {
    s3.margin = -4.0;
    syncS3Controls();
    drawS3();
  });
  btnCe3Overconf.addEventListener('click', () => {
    s3.margin = 5.0;
    syncS3Controls();
    drawS3();
  });
  btnCe3Draw.addEventListener('click', () => {
    runGumbelDraws(1000, false);
    drawS3();
  });
  btnCe3Reset.addEventListener('click', () => {
    s3.eps = 0.1;
    s3.margin = -4.0;
    s3.seed = 42;
    runGumbelDraws(1000, true);
    syncS3Controls();
    drawS3();
  });
  slCe3Eps.addEventListener('input', () => {
    s3.eps = Number(slCe3Eps.value);
    syncS3Controls();
    drawS3();
  });
  slCe3Margin.addEventListener('input', () => {
    s3.margin = Number(slCe3Margin.value);
    syncS3Controls();
    drawS3();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-ce1-top').style.background = rgba(T.teal, 0.94);
    q('#sw-ce1-other').style.background = rgba(T.blue, 0.72);
    q('#sw-ce1-ent').style.background = rgba(T.purple, 0.9);
    q('#sw-ce1-shift').style.background = rgba(T.gold, 0.95);
    q('#sw-ce2-loss').style.background = rgba(T.blue, 0.95);
    q('#sw-ce2-pull').style.background = rgba(T.teal, 0.95);
    q('#sw-ce2-push').style.background = rgba(T.amber, 0.95);
    q('#sw-ce3-hard').style.background = rgba(T.crimson, 0.95);
    q('#sw-ce3-smooth').style.background = rgba(T.teal, 0.95);
    q('#sw-ce3-gumbel').style.background = rgba(T.amber, 0.85);
    q('#sw-ce3-exact').style.background = rgba(T.blue, 0.98);
  }

  function redrawAll() {
    syncSwatches();
    drawS1();
    drawS2();
    drawS3();
  }

  syncS1Controls();
  syncS2Controls();
  syncS3Controls();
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
    if (s1AnimId !== null) window.cancelAnimationFrame(s1AnimId);
    s2Canvas.removeEventListener('pointerdown', onS2Down);
    s2Canvas.removeEventListener('pointermove', onS2Move);
    s2Canvas.removeEventListener('pointerup', onS2Up);
    s2Canvas.removeEventListener('pointercancel', onS2Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
