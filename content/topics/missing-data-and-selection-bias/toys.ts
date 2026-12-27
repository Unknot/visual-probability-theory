import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalCdf, normalPdf, standardNormalSample } from '../../../src/lib/math';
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

function pearsonStats(xs: number[], ys: number[]): { r: number; slope: number; intercept: number; mx: number; my: number } {
  const n = xs.length;
  if (n < 2) return { r: 0, slope: 0, intercept: 0, mx: 0, my: 0 };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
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
  if (sxx < 1e-12 || syy < 1e-12) return { r: 0, slope: 0, intercept: my, mx, my };
  const r = clamp(sxy / Math.sqrt(sxx * syy), -1, 1);
  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  return { r, slope, intercept, mx, my };
}

/**
 * Exact correlation of bivariate standard normal (X, Y) with correlation rho0
 * after conditioning on the diagonal collider gate X + Y > c.
 * Using rotated independent normals U = (X+Y)/sqrt(2), V = (X-Y)/sqrt(2).
 */
function exactBerksonCorr(c: number, rho0: number): { r: number; keepProb: number; delta: number } {
  const sU = Math.sqrt(Math.max(1e-6, 1 + rho0));
  const t = c / (Math.SQRT2 * sU);
  // Numerically stable inverse Mills ratio lambda(t) = phi(t) / (1 - Phi(t))
  const tail = Math.max(1e-15, 1 - normalCdf(t));
  let lam: number;
  if (t > 6.5) {
    // Asymptotic expansion avoids 0 / 0 underflow in extreme upper tail
    lam = t + 1 / t - 2 / (t * t * t);
  } else {
    lam = normalPdf(t) / tail;
  }
  const delta = clamp(lam * (lam - t), 0, 0.9999);
  const num = 2 * rho0 - (1 + rho0) * delta;
  const den = 2 - (1 + rho0) * delta;
  return {
    r: clamp(num / Math.max(1e-9, den), -1, 1),
    keepProb: clamp(1 - normalCdf(t), 0, 1),
    delta,
  };
}

function sigmoid(u: number): number {
  if (u >= 0) {
    const e = Math.exp(-u);
    return 1 / (1 + e);
  }
  const e = Math.exp(u);
  return e / (1 + e);
}

/** Solve intercept alpha so mean_i sigmoid(alpha + score_i) == targetRate via bisection. */
function calibrateIntercept(scores: number[], targetRate: number): number {
  let lo = -12;
  let hi = 12;
  for (let iter = 0; iter < 38; iter++) {
    const mid = 0.5 * (lo + hi);
    let sum = 0;
    for (let i = 0; i < scores.length; i++) sum += sigmoid(mid + scores[i]);
    const avg = sum / Math.max(1, scores.length);
    if (avg < targetRate) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

function sampleMean(vals: number[]): number {
  if (vals.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < vals.length; i++) s += vals[i];
  return s / vals.length;
}

function sampleSe(vals: number[]): number {
  if (vals.length < 2) return 0;
  const m = sampleMean(vals);
  let ss = 0;
  for (let i = 0; i < vals.length; i++) {
    const d = vals[i] - m;
    ss += d * d;
  }
  return Math.sqrt(ss / ((vals.length - 1) * vals.length));
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'sel-q1':
    'Rotating by $45^\\circ$ turns independent $(X, Y)$ into independent sum $U = (X+Y)/\\sqrt{2}$ and difference $V = (X-Y)/\\sqrt{2}$. Conditioning on $X + Y > 0$ ($U > 0$) shrinks $\\mathrm{Var}(U)$ by $\\delta(0) = 2/\\pi$ while leaving $\\mathrm{Var}(V) = 1$, producing $r = -1/(\\pi - 1) \\approx -0.467$.',
  'sel-q2':
    'Returning planes are a survivorship-filtered sample. Assuming uniform gunfire density per unit area, the near-absence of engine and cockpit holes among survivors indicates hits there almost always caused planes to go down, flipping armor priority to the engines and cockpit.',
  'sel-q3':
    'When missingness depends directly on the unobserved value $Y$ itself (MNAR), the upper tail disappears inside every stratum of $Z$. Because IPW only reweights observed rows using $Z$, it cannot reconstruct the missing upper tail without external domain assumptions or follow-up sampling.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'collider-gate': {
    label: 'Collider Selection Gate',
    tip: 'Conditioning on the sum $X + Y > c$ slices away the lower-left corner, coupling independent traits inside the surviving upper-right region.',
    color: 'crimson',
  },
  'survivor-corr': {
    label: 'Induced Survivor Correlation',
    tip: 'Compressing the sum axis while leaving the difference axis intact forces $r_{\\mathrm{surv}}(c)$ negative even when population correlation $\\rho_0 = 0$.',
    color: 'amber',
  },
  'wald-obs-share': {
    label: 'Observed Survivor Hit Share',
    tip: 'What the hangar records: bullet holes on returning planes only, which hides fatal hits and artificially inflates safe zones like the fuselage.',
    color: 'teal',
  },
  'wald-zone-survival': {
    label: 'Zone Survival Probability',
    tip: 'The unseen lethality complement $1 - \\mathbb{P}(\\text{Downed} \\mid \\text{Hit in } z)$: when zone survival drops near zero, almost every hit there downs the plane.',
    color: 'crimson',
  },
  'mnar-unseen-y': {
    label: 'Outcome-Dependent Missingness',
    tip: 'When missingness depends directly on the unseen outcome $Y$, the upper tail vanishes inside every stratum and observed-data weighting cannot reconstruct it.',
    color: 'crimson',
  },
  'ipw-estimate': {
    label: 'IPW Adjusted Mean',
    tip: 'Reweights observed rows by inverse retention within each $Z$ stratum, eliminating MAR bias completely while staying blind to MNAR censoring on $Y$.',
    color: 'amber',
  },
  'ipw-weight': {
    label: 'Inverse-Probability Weight',
    tip: 'Each survivor stands in for missing peers sharing its covariate $Z$; as retention shrinks toward zero, $w_i$ explodes and effective sample size collapses.',
    color: 'teal',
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
  // Stage 01 — Talent vs. Luck Corner Cropper (Berkson's Paradox)
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-sel-berkson');
  const sel1PresetBtns = qa<HTMLButtonElement>('.sel1-preset');
  const btnSel1Reseed = q<HTMLButtonElement>('#btn-sel1-reseed');
  const slSel1C = q<HTMLInputElement>('#sl-sel1-c');
  const slSel1Rho = q<HTMLInputElement>('#sl-sel1-rho');
  const valSel1C = q<HTMLElement>('#val-sel1-c');
  const valSel1Rho = q<HTMLElement>('#val-sel1-rho');
  const sel1Readout = q<HTMLElement>('#sel1-readout');
  const sel1Eq = q<HTMLElement>('#sel1-eq');

  const s1State = { c: 1.2, rho0: 0.0, seed: 4201 };
  const N_BERK = 900;
  let z1Base: number[] = [];
  let z2Base: number[] = [];

  // Drag hit-geometry cache for the diagonal blade X + Y = c
  let s1DragMeta = {
    x0: 0,
    y0: 0,
    w: 0,
    h: 0,
    cx: 0,
    cy: 0,
    scale: 1,
  };
  let s1Dragging = false;

  function genBerksonPoints() {
    const rng = createSeededRng(s1State.seed);
    z1Base = [];
    z2Base = [];
    for (let i = 0; i < N_BERK; i++) {
      z1Base.push(standardNormalSample(rng));
      z2Base.push(standardNormalSample(rng));
    }
  }
  genBerksonPoints();

  function drawBerkson() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { c, rho0 } = s1State;
    const sOrth = Math.sqrt(Math.max(1e-6, 1 - rho0 * rho0));
    const survX: number[] = [];
    const survY: number[] = [];
    const dropX: number[] = [];
    const dropY: number[] = [];

    for (let i = 0; i < N_BERK; i++) {
      const x = z1Base[i];
      const y = rho0 * z1Base[i] + sOrth * z2Base[i];
      if (x + y > c) {
        survX.push(x);
        survY.push(y);
      } else {
        dropX.push(x);
        dropY.push(y);
      }
    }

    const fullStats = pearsonStats([...survX, ...dropX], [...survY, ...dropY]);
    const survStats = pearsonStats(survX, survY);
    const exact = exactBerksonCorr(c, rho0);
    const keepPct = (survX.length / N_BERK) * 100;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.54), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 224 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Scatter square + draggable Bayes scissors blade
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Scatter Square (drag dashed blade!)', lBox.x, lBox.y - 10);

    const span = 3.2;
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    const scale = (Math.min(lBox.w, lBox.h) * 0.46) / span;
    s1DragMeta = { x0: lBox.x, y0: lBox.y, w: lBox.w, h: lBox.h, cx, cy, scale };
    const toLX = (vx: number) => cx + vx * scale;
    const toLY = (vy: number) => cy - vy * scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const hlGate = activeHl === 'collider-gate';
    const hlSurv = activeHl === 'survivor-corr';
    const dimOtherS1 = hlGate || hlSurv;

    // Shade cropped lower-left discarded region (x + y < c)
    const far = 10;
    ctx.fillStyle = rgba(T.crimson, hlGate ? (T.dark ? 0.24 : 0.16) : T.dark ? 0.12 : 0.08);
    ctx.beginPath();
    ctx.moveTo(toLX(-far), toLY(c + far));
    ctx.lineTo(toLX(c + far), toLY(-far));
    ctx.lineTo(toLX(-far), toLY(-far));
    ctx.closePath();
    ctx.fill();

    // Subtle zero axes
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.moveTo(toLX(0), lBox.y);
    ctx.lineTo(toLX(0), lBox.y + lBox.h);
    ctx.stroke();

    // Full-population reference line (faint dashed blue)
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.blue, dimOtherS1 ? 0.22 : 0.45);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toLX(-span), toLY(fullStats.intercept + fullStats.slope * -span));
    ctx.lineTo(toLX(span), toLY(fullStats.intercept + fullStats.slope * span));
    ctx.stroke();
    ctx.restore();

    // Dropped points (faded muted dots)
    ctx.fillStyle = rgba(T.subtle, hlGate ? (T.dark ? 0.48 : 0.42) : dimOtherS1 ? 0.20 : T.dark ? 0.36 : 0.32);
    for (let i = 0; i < dropX.length; i++) {
      ctx.beginPath();
      ctx.arc(toLX(dropX[i]), toLY(dropY[i]), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Surviving points (crisp teal dots)
    ctx.fillStyle = rgba(T.teal, dimOtherS1 ? 0.36 : T.dark ? 0.85 : 0.78);
    for (let i = 0; i < survX.length; i++) {
      ctx.beginPath();
      ctx.arc(toLX(survX[i]), toLY(survY[i]), 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Diagonal Bayes scissors gate X + Y = c
    if (c > -6.0 && c < 6.0) {
      if (hlGate) {
        ctx.save();
        ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.32 : 0.24);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(toLX(c - far), toLY(far));
        ctx.lineTo(toLX(far), toLY(c - far));
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.setLineDash([7, 4]);
      ctx.strokeStyle = rgba(T.crimson, hlSurv ? 0.42 : 0.95);
      ctx.lineWidth = hlGate ? 3.4 : 2.2;
      ctx.beginPath();
      ctx.moveTo(toLX(c - far), toLY(far));
      ctx.lineTo(toLX(far), toLY(c - far));
      ctx.stroke();
      ctx.restore();

      // Blade midpoint grab handle dot
      const hx = clamp(c / 2, -2.1, 2.1);
      const hy = c - hx;
      const px = toLX(hx);
      const py = toLY(hy);
      if (px > lBox.x + 12 && px < lBox.x + lBox.w - 12 && py > lBox.y + 12 && py < lBox.y + lBox.h - 12) {
        if (hlGate) {
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.28 : 0.22);
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.bg, 0.95);
        ctx.beginPath();
        ctx.arc(px, py, hlGate ? 9.5 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(T.crimson, hlSurv ? 0.45 : 0.98);
        ctx.lineWidth = hlGate ? 2.6 : 2;
        ctx.stroke();
        ctx.fillStyle = rgba(T.crimson, hlSurv ? 0.5 : 1);
        ctx.font = '700 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✂', px, py + 3.5);
      }
    }

    // Survivor OLS regression line (bold amber)
    if (survX.length >= 6) {
      const minX = Math.max(-span, Math.min(...survX) - 0.15);
      const maxX = Math.min(span, Math.max(...survX) + 0.15);
      if (hlSurv) {
        ctx.save();
        ctx.strokeStyle = rgba(T.amber, T.dark ? 0.34 : 0.26);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toLX(minX), toLY(survStats.intercept + survStats.slope * minX));
        ctx.lineTo(toLX(maxX), toLY(survStats.intercept + survStats.slope * maxX));
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.amber, hlGate ? 0.38 : 0.98);
      ctx.lineWidth = hlSurv ? 4.0 : 2.8;
      ctx.beginPath();
      ctx.moveTo(toLX(minX), toLY(survStats.intercept + survStats.slope * minX));
      ctx.lineTo(toLX(maxX), toLY(survStats.intercept + survStats.slope * maxX));
      ctx.stroke();
    }

    ctx.restore();

    // Axis labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Talent (X)', cx, lBox.y + lBox.h + 15);
    ctx.save();
    ctx.translate(lBox.x - 10, cy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Luck (Y)', 0, 0);
    ctx.restore();

    // Compact Collider DAG + sample correlation overlay pills
    drawTextPill(
      ctx,
      [
        { text: 'Collider: X → [S] ← Y', color: rgba(T.crimson, 0.95) },
        { text: `Keep: ${survX.length}/${N_BERK} (${keepPct.toFixed(1)}%)`, color: rgba(T.teal, 0.95) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    if (survX.length >= 6) {
      drawTextPill(
        ctx,
        [{ text: `r_surv = ${survStats.r >= 0 ? '+' : ''}${survStats.r.toFixed(2)}`, color: rgba(T.amber, 1) }],
        lBox.x + lBox.w - 8,
        lBox.y + 8,
        rgba(T.bg, 0.9),
        'right',
      );
    }

    // Right panel: exact r_surv(c) curve vs threshold c
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Phantom Correlation r_surv vs. Gate c', rBox.x, rBox.y - 10);

    const cMin = -3.5;
    const cMax = 3.0;
    const pLeft = rBox.x + 36;
    const pRight = rBox.x + rBox.w - 14;
    const pTop = rBox.y + 18;
    const pBot = rBox.y + rBox.h - 26;
    const toRX = (cv: number) => pLeft + ((cv - cMin) / (cMax - cMin)) * (pRight - pLeft);
    const toRY = (rv: number) => pTop + ((0.9 - rv) / 1.9) * (pBot - pTop);

    // Zero correlation reference line
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pLeft, toRY(0));
    ctx.lineTo(pRight, toRY(0));
    ctx.stroke();

    // True rho0 line (dashed blue)
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.65);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pLeft, toRY(rho0));
    ctx.lineTo(pRight, toRY(rho0));
    ctx.stroke();
    ctx.restore();

    // Exact theoretical curve r_surv(c, rho0)
    if (hlSurv) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.30 : 0.24);
      ctx.lineWidth = 9;
      ctx.beginPath();
      const gSteps = 80;
      for (let i = 0; i <= gSteps; i++) {
        const cv = cMin + (i / gSteps) * (cMax - cMin);
        const val = exactBerksonCorr(cv, rho0).r;
        if (i === 0) ctx.moveTo(toRX(cv), toRY(val));
        else ctx.lineTo(toRX(cv), toRY(val));
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.amber, hlGate ? 0.40 : 0.96);
    ctx.lineWidth = hlSurv ? 3.5 : 2.4;
    ctx.beginPath();
    const steps = 80;
    for (let i = 0; i <= steps; i++) {
      const cv = cMin + (i / steps) * (cMax - cMin);
      const val = exactBerksonCorr(cv, rho0).r;
      if (i === 0) ctx.moveTo(toRX(cv), toRY(val));
      else ctx.lineTo(toRX(cv), toRY(val));
    }
    ctx.stroke();

    // Vertical marker at active c
    const cClamped = clamp(c, cMin, cMax);
    if (hlGate) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.30 : 0.22);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(toRX(cClamped), pTop);
      ctx.lineTo(toRX(cClamped), pBot);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.crimson, hlSurv ? 0.35 : hlGate ? 0.98 : 0.72);
    ctx.lineWidth = hlGate ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(toRX(cClamped), pTop);
    ctx.lineTo(toRX(cClamped), pBot);
    ctx.stroke();
    ctx.restore();

    // Exact marker dot (amber ring) + Sample marker dot (solid teal)
    if (hlSurv) {
      ctx.fillStyle = rgba(T.amber, T.dark ? 0.32 : 0.24);
      ctx.beginPath();
      ctx.arc(toRX(cClamped), toRY(exact.r), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlGate ? 0.42 : 1);
    ctx.beginPath();
    ctx.arc(toRX(cClamped), toRY(exact.r), hlSurv ? 6.2 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    if (survX.length >= 6) {
      ctx.fillStyle = rgba(T.teal, dimOtherS1 ? 0.38 : 1);
      ctx.beginPath();
      ctx.arc(toRX(cClamped), toRY(survStats.r), 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Y-axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const rv of [-0.8, -0.4, 0, 0.4, 0.8]) {
      ctx.fillText(rv.toFixed(1), pLeft - 6, toRY(rv) + 4);
    }
    // X-axis ticks
    ctx.textAlign = 'center';
    for (const cv of [-3, -1.5, 0, 1.5, 2.8]) {
      ctx.fillText(cv.toFixed(cv % 1 === 0 ? 0 : 1), toRX(cv), pBot + 15);
    }

    drawTextPill(
      ctx,
      [
        { text: `Exact r = ${exact.r >= 0 ? '+' : ''}${exact.r.toFixed(3)}`, color: rgba(T.amber, 1) },
        { text: `Sample r = ${survStats.r >= 0 ? '+' : ''}${survStats.r.toFixed(3)}`, color: rgba(T.teal, 1) },
      ],
      rBox.x + 10,
      rBox.y + rBox.h - 46,
      rgba(T.bg, 0.88),
    );

    valSel1C.textContent = c.toFixed(2);
    valSel1Rho.textContent = rho0.toFixed(2);
    sel1Readout.textContent = `c=${c.toFixed(2)} · keep=${keepPct.toFixed(1)}% (${survX.length}/${N_BERK}) · true ρ₀=${rho0 >= 0 ? '+' : ''}${rho0.toFixed(2)} · sample r_surv=${survStats.r >= 0 ? '+' : ''}${survStats.r.toFixed(3)} (exact ${exact.r >= 0 ? '+' : ''}${exact.r.toFixed(3)})`;
    sel1Eq.innerHTML = renderInlineMath(
      `c = ${c.toFixed(2)},\\quad \\rho_0 = ${rho0 >= 0 ? '+' : ''}${rho0.toFixed(2)} \\implies \\mathbb{P}(\\hl{collider-gate}{crimson}{X+Y>${c.toFixed(2)}}) = ${exact.keepProb.toFixed(3)},\\quad \\hl{survivor-corr}{amber}{r_{\\mathrm{surv}}} = ${exact.r >= 0 ? '+' : ''}${exact.r.toFixed(3)}`,
    );
  }

  function updateCFromPointer(ev: PointerEvent) {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const vx = (px - s1DragMeta.cx) / s1DragMeta.scale;
    const vy = -(py - s1DragMeta.cy) / s1DragMeta.scale;
    s1State.c = clamp(Math.round((vx + vy) * 20) / 20, -3.5, 2.8);
    slSel1C.value = s1State.c.toFixed(2);
    sel1PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.c) - s1State.c) < 0.03 ? 'true' : 'false'),
    );
    drawBerkson();
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px >= s1DragMeta.x0 && px <= s1DragMeta.x0 + s1DragMeta.w && py >= s1DragMeta.y0 && py <= s1DragMeta.y0 + s1DragMeta.h) {
      s1Dragging = true;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      updateCFromPointer(ev);
    }
  };
  const onS1Move = (ev: PointerEvent) => {
    if (s1Dragging) {
      updateCFromPointer(ev);
      s1Canvas.style.cursor = 'grabbing';
      return;
    }
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px >= s1DragMeta.x0 && px <= s1DragMeta.x0 + s1DragMeta.w && py >= s1DragMeta.y0 && py <= s1DragMeta.y0 + s1DragMeta.h) {
      s1Canvas.style.cursor = 'grab';
    } else {
      s1Canvas.style.cursor = 'default';
    }
  };
  const onS1Up = () => {
    s1Dragging = false;
    s1Canvas.style.cursor = 'grab';
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerup', onS1Up);
  s1Canvas.addEventListener('pointercancel', onS1Up);

  sel1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sel1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.c = Number(btn.dataset.c);
      slSel1C.value = s1State.c.toFixed(2);
      drawBerkson();
    });
  });
  btnSel1Reseed.addEventListener('click', () => {
    s1State.seed += 37;
    genBerksonPoints();
    drawBerkson();
  });
  slSel1C.addEventListener('input', () => {
    s1State.c = Number(slSel1C.value);
    sel1PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.c) - s1State.c) < 0.03 ? 'true' : 'false'),
    );
    drawBerkson();
  });
  slSel1Rho.addEventListener('input', () => {
    s1State.rho0 = Number(slSel1Rho.value);
    drawBerkson();
  });

  // =========================================================================
  // Stage 02 — Abraham Wald's Bullet-Hole Survivorship Bias
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-sel-wald');
  const sel2ViewBtns = qa<HTMLButtonElement>('.sel2-view');
  const sel2PresetBtns = qa<HTMLButtonElement>('.sel2-preset');
  const btnSel2Reseed = q<HTMLButtonElement>('#btn-sel2-reseed');
  const slSel2Leth = q<HTMLInputElement>('#sl-sel2-leth');
  const slSel2N = q<HTMLInputElement>('#sl-sel2-n');
  const valSel2Leth = q<HTMLElement>('#val-sel2-leth');
  const valSel2N = q<HTMLElement>('#val-sel2-n');
  const sel2Readout = q<HTMLElement>('#sel2-readout');
  const sel2Eq = q<HTMLElement>('#sel2-eq');

  type ZoneKey = 'Fuselage' | 'Wings' | 'Engine' | 'Cockpit' | 'Tail';
  const ZONES: ZoneKey[] = ['Engine', 'Cockpit', 'Fuselage', 'Wings', 'Tail'];
  const ZONE_HIT_PROBS: Record<ZoneKey, number> = {
    Fuselage: 0.40,
    Wings: 0.30,
    Engine: 0.12,
    Cockpit: 0.08,
    Tail: 0.10,
  };

  const s2State = {
    view: 'returning' as 'returning' | 'both' | 'downed',
    leth: 0.92,
    nPlanes: 600,
    seed: 1943,
  };

  interface BulletHit {
    zone: ZoneKey;
    nx: number; // normalized plane coords [-1, 1] x (wingspan), [-1, 1] y (nose=-1 to tail=+1)
    ny: number;
    returned: boolean;
  }

  function simulateSorties(): BulletHit[] {
    const rng = createSeededRng(s2State.seed);
    const hits: BulletHit[] = [];
    const cumProbs: Array<[ZoneKey, number]> = [];
    let acc = 0;
    for (const zk of ['Fuselage', 'Wings', 'Engine', 'Cockpit', 'Tail'] as ZoneKey[]) {
      acc += ZONE_HIT_PROBS[zk];
      cumProbs.push([zk, acc]);
    }
    const lethMap: Record<ZoneKey, number> = {
      Engine: s2State.leth,
      Cockpit: clamp(s2State.leth + 0.03, 0, 0.99),
      Fuselage: 0.09,
      Wings: 0.13,
      Tail: 0.11,
    };

    for (let i = 0; i < s2State.nPlanes; i++) {
      const u = rng();
      let zone: ZoneKey = 'Fuselage';
      for (const [zk, cp] of cumProbs) {
        if (u <= cp) {
          zone = zk;
          break;
        }
      }
      const survived = rng() >= lethMap[zone];
      let nx = 0;
      let ny = 0;
      if (zone === 'Fuselage') {
        nx = (rng() - 0.5) * 0.15;
        ny = -0.30 + rng() * 0.96;
      } else if (zone === 'Cockpit') {
        nx = (rng() - 0.5) * 0.11;
        ny = -0.56 + rng() * 0.22;
      } else if (zone === 'Engine') {
        const side = rng() < 0.5 ? -1 : 1;
        nx = side * (0.29 + (rng() - 0.5) * 0.10);
        ny = -0.33 + rng() * 0.22;
      } else if (zone === 'Wings') {
        const side = rng() < 0.5 ? -1 : 1;
        const t = rng();
        nx = side * (0.14 + t * 0.72);
        const wingCenter = -0.14 + t * 0.12;
        const chord = 0.25 * (1 - 0.42 * t);
        ny = wingCenter + (rng() - 0.5) * chord;
      } else {
        nx = (rng() - 0.5) * 0.54;
        ny = 0.68 + rng() * 0.17;
      }
      hits.push({ zone, nx, ny, returned: survived });
    }
    return hits;
  }

  function drawAircraftSilhouette(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    s: number,
    ghosted: boolean,
  ) {
    const px = (nx: number) => cx + nx * s;
    const py = (ny: number) => cy + ny * s;

    ctx.save();
    ctx.fillStyle = ghosted ? rgba(T.crimson, 0.08) : rgba(T.card, 0.94);
    ctx.strokeStyle = ghosted ? rgba(T.crimson, 0.72) : rgba(T.fg, 0.52);
    ctx.lineWidth = ghosted ? 1.6 : 1.8;
    if (ghosted) ctx.setLineDash([5, 4]);

    // Main wings
    ctx.beginPath();
    ctx.moveTo(px(-0.92), py(-0.08));
    ctx.lineTo(px(-0.10), py(-0.28));
    ctx.lineTo(px(0.10), py(-0.28));
    ctx.lineTo(px(0.92), py(-0.08));
    ctx.lineTo(px(0.90), py(0.08));
    ctx.lineTo(px(0.10), py(0.04));
    ctx.lineTo(px(-0.10), py(0.04));
    ctx.lineTo(px(-0.90), py(0.08));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tail stabilizer
    ctx.beginPath();
    ctx.moveTo(px(-0.34), py(0.68));
    ctx.lineTo(px(0.34), py(0.68));
    ctx.lineTo(px(0.28), py(0.84));
    ctx.lineTo(px(-0.28), py(0.84));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fuselage body
    ctx.beginPath();
    ctx.moveTo(px(0), py(-0.84));
    ctx.quadraticCurveTo(px(0.12), py(-0.74), px(0.12), py(-0.52));
    ctx.lineTo(px(0.11), py(0.45));
    ctx.quadraticCurveTo(px(0.08), py(0.82), px(0), py(0.89));
    ctx.quadraticCurveTo(px(-0.08), py(0.82), px(-0.11), py(0.45));
    ctx.lineTo(px(-0.12), py(-0.52));
    ctx.quadraticCurveTo(px(-0.12), py(-0.74), px(0), py(-0.84));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin engine nacelles
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(px(side * 0.29 - 0.065), py(-0.37), 0.13 * s, 0.30 * s, 6);
      ctx.fillStyle = ghosted ? rgba(T.crimson, 0.14) : rgba(T.amber, T.dark ? 0.18 : 0.14);
      ctx.fill();
      ctx.stroke();
      // Propeller bar
      ctx.beginPath();
      ctx.moveTo(px(side * 0.29 - 0.12), py(-0.39));
      ctx.lineTo(px(side * 0.29 + 0.12), py(-0.39));
      ctx.stroke();
    }

    // Cockpit canopy
    ctx.beginPath();
    ctx.ellipse(px(0), py(-0.45), 0.065 * s, 0.12 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = ghosted ? rgba(T.crimson, 0.18) : rgba(T.blue, T.dark ? 0.24 : 0.18);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawWald() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const hits = simulateSorties();
    const nRet = hits.filter((x) => x.returned).length;
    const nDown = hits.length - nRet;
    const survRate = nRet / Math.max(1, hits.length);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 228 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Top-down aircraft hit-map
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const viewLbl =
      s2State.view === 'returning'
        ? `Hangar View: Returning Only (${nRet})`
        : s2State.view === 'downed'
          ? `Missing Tail: Downed Planes (${nDown})`
          : `All Sorties Overlaid (${hits.length})`;
    ctx.fillText(viewLbl, lBox.x, lBox.y - 10);

    const planeCx = lBox.x + lBox.w / 2;
    const planeCy = lBox.y + lBox.h * 0.52;
    const planeS = Math.min(lBox.w * 0.46, lBox.h * 0.49);

    const hlObsS2 = activeHl === 'wald-obs-share';
    const hlZoneS2 = activeHl === 'wald-zone-survival';

    drawAircraftSilhouette(ctx, planeCx, planeCy, planeS, s2State.view === 'downed');

    // Highlight lethal engine/cockpit zones on silhouette when hovering Zone Survival
    if (hlZoneS2) {
      const px = (nx: number) => planeCx + nx * planeS;
      const py = (ny: number) => planeCy + ny * planeS;
      ctx.save();
      ctx.fillStyle = rgba(T.crimson, T.dark ? 0.24 : 0.16);
      ctx.strokeStyle = rgba(T.crimson, 0.96);
      ctx.lineWidth = 2.6;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(px(side * 0.29 - 0.075), py(-0.385), 0.15 * planeS, 0.33 * planeS, 7);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(px(0), py(-0.45), 0.078 * planeS, 0.135 * planeS, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Draw bullet holes
    const showSurv = s2State.view === 'returning' || s2State.view === 'both';
    const showDown = s2State.view === 'downed' || s2State.view === 'both';
    for (const hPt of hits) {
      if (hPt.returned && !showSurv) continue;
      if (!hPt.returned && !showDown) continue;
      const hx = planeCx + hPt.nx * planeS;
      const hy = planeCy + hPt.ny * planeS;
      if (hPt.returned) {
        if (hlObsS2) {
          ctx.fillStyle = rgba(T.teal, T.dark ? 0.28 : 0.22);
          ctx.beginPath();
          ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.teal, hlZoneS2 ? 0.28 : hlObsS2 ? 0.96 : 0.72);
        ctx.beginPath();
        ctx.arc(hx, hy, hlObsS2 ? 3.2 : 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (hlZoneS2) {
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.30 : 0.22);
          ctx.beginPath();
          ctx.arc(hx, hy, 5.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.crimson, hlObsS2 ? 0.28 : hlZoneS2 ? 0.98 : 0.78);
        ctx.beginPath();
        ctx.arc(hx, hy, hlZoneS2 ? 3.6 : 2.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Minimal clean zone tags placed away from dense clusters
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText('Cockpit', planeCx + planeS * 0.16, planeCy - planeS * 0.52);
    ctx.fillText('Engines', planeCx + planeS * 0.42, planeCy - planeS * 0.34);
    ctx.textAlign = 'center';
    ctx.fillText('Wings', planeCx - planeS * 0.66, planeCy + planeS * 0.22);
    ctx.fillText('Tail', planeCx + planeS * 0.48, planeCy + planeS * 0.78);

    drawTextPill(
      ctx,
      [
        {
          text: s2State.view === 'returning' ? 'Naive: armor fuselage/wings?' : 'Wald: armor engines/cockpit!',
          color: s2State.view === 'returning' ? rgba(T.amber, 1) : rgba(T.crimson, 1),
        },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: Zone bars + Truncated vs True Survivability bar
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s2State.view === 'returning' ? 'Observed Hit Share (Returning)' : 'Observed Hit Share vs. True Fatal Rate',
      rBox.x,
      rBox.y - 10,
    );

    const lblW = 64;
    const valW = s2State.view === 'returning' ? 46 : 86;
    const barX = rBox.x + lblW + 10;
    const barMaxW = Math.max(60, rBox.w - lblW - valW - 22);
    const topY = rBox.y + 20;
    const rowStep = stacked ? 28 : 38;

    const stats: Record<ZoneKey, { obsShare: number; fatalRate: number; total: number }> = {
      Engine: { obsShare: 0, fatalRate: 0, total: 0 },
      Cockpit: { obsShare: 0, fatalRate: 0, total: 0 },
      Fuselage: { obsShare: 0, fatalRate: 0, total: 0 },
      Wings: { obsShare: 0, fatalRate: 0, total: 0 },
      Tail: { obsShare: 0, fatalRate: 0, total: 0 },
    };

    for (const z of ZONES) {
      const zHits = hits.filter((x) => x.zone === z);
      const zRet = zHits.filter((x) => x.returned).length;
      stats[z] = {
        total: zHits.length,
        obsShare: zRet / Math.max(1, nRet),
        fatalRate: (zHits.length - zRet) / Math.max(1, zHits.length),
      };
    }

    ZONES.forEach((z, idx) => {
      const ry = topY + idx * rowStep;
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(z, rBox.x + lblW, ry + (s2State.view === 'returning' ? 12 : 15));

      const bh = s2State.view === 'returning' ? 12 : 9;
      // Observed survivor share bar (teal)
      const obsW = clamp(stats[z].obsShare * barMaxW, 2, barMaxW);
      if (hlObsS2) {
        ctx.fillStyle = rgba(T.teal, T.dark ? 0.26 : 0.20);
        ctx.fillRect(barX - 2, ry, obsW + 4, bh + 4);
      }
      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fillRect(barX, ry + 2, barMaxW, bh);
      ctx.fillStyle = rgba(T.teal, hlZoneS2 ? 0.30 : hlObsS2 ? 1 : 0.9);
      ctx.fillRect(barX, ry + 2, obsW, bh);
      if (hlObsS2) {
        ctx.strokeStyle = rgba(T.teal, 0.95);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(barX, ry + 2, obsW, bh);
      }

      if (s2State.view !== 'returning') {
        // True fatal downed probability bar (crimson)
        const fatW = clamp(stats[z].fatalRate * barMaxW, 2, barMaxW);
        if (hlZoneS2) {
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.26 : 0.20);
          ctx.fillRect(barX - 2, ry + 11, fatW + 4, bh + 4);
        }
        ctx.fillStyle = rgba(T.border, 0.45);
        ctx.fillRect(barX, ry + 13, barMaxW, bh);
        ctx.fillStyle = rgba(T.crimson, hlObsS2 ? 0.32 : hlZoneS2 ? 1 : 0.92);
        ctx.fillRect(barX, ry + 13, fatW, bh);
        if (hlZoneS2) {
          ctx.strokeStyle = rgba(T.crimson, 0.98);
          ctx.lineWidth = 1.6;
          ctx.strokeRect(barX, ry + 13, fatW, bh);
        }
      }

      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      if (s2State.view === 'returning') {
        ctx.fillStyle = rgba(T.teal, 1);
        ctx.fillText(`${(stats[z].obsShare * 100).toFixed(1)}%`, rBox.x + rBox.w - 10, ry + 12);
      } else {
        ctx.fillStyle = rgba(T.crimson, 1);
        ctx.fillText(
          `${(stats[z].obsShare * 100).toFixed(0)}% / ${(stats[z].fatalRate * 100).toFixed(0)}%`,
          rBox.x + rBox.w - 10,
          ry + 16,
        );
      }
    });

    // Bottom inside right panel: Truncated-Mean Fleet Survivability comparison
    const footY = rBox.y + rBox.h - 46;
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x + 12, footY - 8);
    ctx.lineTo(rBox.x + rBox.w - 12, footY - 8);
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Fleet Return Rate:', rBox.x + 12, footY + 10);

    const sbX = rBox.x + 114;
    const sbW = Math.max(60, rBox.w - 178);
    // Naive observed sample always looks 100% survived!
    ctx.fillStyle = rgba(T.teal, 0.25);
    ctx.fillRect(sbX, footY + 1, sbW, 10);
    ctx.fillStyle = rgba(T.blue, 0.9);
    ctx.fillRect(sbX, footY + 16, clamp(survRate * sbW, 2, sbW), 10);
    ctx.fillStyle = rgba(T.border, 0.45);
    ctx.fillRect(sbX + clamp(survRate * sbW, 2, sbW), footY + 16, Math.max(0, sbW - survRate * sbW), 10);

    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.fillText('Obs: 100%', rBox.x + rBox.w - 10, footY + 10);
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText(`True: ${(survRate * 100).toFixed(0)}%`, rBox.x + rBox.w - 10, footY + 25);

    valSel2Leth.textContent = s2State.leth.toFixed(2);
    valSel2N.textContent = String(s2State.nPlanes);
    sel2Readout.textContent = `Returned ${nRet}/${hits.length} (${(survRate * 100).toFixed(1)}%) · Obs share: Fuselage ${(stats.Fuselage.obsShare * 100).toFixed(1)}%, Engine ${(stats.Engine.obsShare * 100).toFixed(1)}% · True fatal: Engine ${(stats.Engine.fatalRate * 100).toFixed(0)}%, Cockpit ${(stats.Cockpit.fatalRate * 100).toFixed(0)}%`;
    sel2Eq.innerHTML = renderInlineMath(
      `\\hl{wald-obs-share}{teal}{\\mathbb{P}(\\text{Engine} \\mid \\text{Survived})} = ${stats.Engine.obsShare.toFixed(3)}, \\qquad \\hl{wald-zone-survival}{crimson}{\\mathbb{P}(\\text{Downed} \\mid \\text{Engine Hit})} = ${stats.Engine.fatalRate.toFixed(3)}`,
    );
  }

  sel2ViewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sel2ViewBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.view = (btn.dataset.view as 'returning' | 'both' | 'downed') ?? 'returning';
      drawWald();
    });
  });
  sel2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sel2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.leth = Number(btn.dataset.leth);
      slSel2Leth.value = s2State.leth.toFixed(2);
      drawWald();
    });
  });
  btnSel2Reseed.addEventListener('click', () => {
    s2State.seed += 19;
    drawWald();
  });
  slSel2Leth.addEventListener('input', () => {
    s2State.leth = Number(slSel2Leth.value);
    sel2PresetBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.leth) - s2State.leth) < 0.01 ? 'true' : 'false'),
    );
    drawWald();
  });
  slSel2N.addEventListener('input', () => {
    s2State.nPlanes = Number(slSel2N.value);
    drawWald();
  });

  // =========================================================================
  // Stage 03 — MCAR vs. MAR vs. MNAR Missingness Lab (Zero Lies)
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-sel-missing');
  const sel3MechBtns = qa<HTMLButtonElement>('.sel3-mech');
  const btnSel3Reveal = q<HTMLButtonElement>('#btn-sel3-reveal');
  const btnSel3Ipw = q<HTMLButtonElement>('#btn-sel3-ipw');
  const btnSel3Reseed = q<HTMLButtonElement>('#btn-sel3-reseed');
  const slSel3Str = q<HTMLInputElement>('#sl-sel3-str');
  const slSel3Rate = q<HTMLInputElement>('#sl-sel3-rate');
  const valSel3Str = q<HTMLElement>('#val-sel3-str');
  const valSel3Rate = q<HTMLElement>('#val-sel3-rate');
  const sel3Readout = q<HTMLElement>('#sel3-readout');
  const sel3Eq = q<HTMLElement>('#sel3-eq');

  const s3State = {
    mech: 'MAR' as 'MCAR' | 'MAR' | 'MNAR',
    reveal: true,
    showIpw: false,
    strength: 1.8,
    missRate: 0.4,
    seed: 2027,
  };

  const N_MISS = 560;
  interface MissRow {
    z: 0 | 1;
    jx: number;
    y: number;
    u: number;
  }
  let missRows: MissRow[] = [];

  function genMissRows() {
    const rng = createSeededRng(s3State.seed);
    missRows = [];
    for (let i = 0; i < N_MISS; i++) {
      const z: 0 | 1 = i < N_MISS / 2 ? 0 : 1;
      const jx = (rng() - 0.5) * 0.62;
      const y = (z === 0 ? 40 : 60) + 6 * standardNormalSample(rng);
      missRows.push({ z, jx, y, u: rng() });
    }
  }
  genMissRows();

  function drawMissing() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 585 : 355;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { mech, reveal, showIpw, strength, missRate } = s3State;
    const scores = missRows.map((row) => {
      if (mech === 'MCAR') return 0;
      if (mech === 'MAR') return strength * (row.z === 1 ? 1.0 : -1.0);
      // MNAR depends directly on unobserved Y centered at 50
      return strength * 0.14 * (row.y - 50);
    });
    const alpha = calibrateIntercept(scores, missRate);

    const obs: boolean[] = new Array(N_MISS);
    let n0 = 0;
    let n1 = 0;
    let o0 = 0;
    let o1 = 0;
    const allY: number[] = [];
    const obsY: number[] = [];

    for (let i = 0; i < N_MISS; i++) {
      const pMiss = sigmoid(alpha + scores[i]);
      const isObs = missRows[i].u >= pMiss;
      obs[i] = isObs;
      allY.push(missRows[i].y);
      if (missRows[i].z === 0) {
        n0++;
        if (isObs) o0++;
      } else {
        n1++;
        if (isObs) o1++;
      }
      if (isObs) obsY.push(missRows[i].y);
    }

    const pHat0 = clamp(o0 / Math.max(1, n0), 0.04, 1);
    const pHat1 = clamp(o1 / Math.max(1, n1), 0.04, 1);
    const w0 = 1 / pHat0;
    const w1 = 1 / pHat1;

    const fullMean = sampleMean(allY);
    const fullSe = sampleSe(allY);
    const ccMean = sampleMean(obsY);
    const ccSe = sampleSe(obsY);

    // IPW / post-stratified mean + Kish effective sample size SE
    let wSum = 0;
    let wySum = 0;
    let w2Sum = 0;
    const obsWeights: number[] = [];
    for (let i = 0; i < N_MISS; i++) {
      if (!obs[i]) continue;
      const wi = missRows[i].z === 0 ? w0 : w1;
      obsWeights.push(wi);
      wSum += wi;
      wySum += wi * missRows[i].y;
      w2Sum += wi * wi;
    }
    const ipwMean = wSum > 0 ? wySum / wSum : ccMean;
    let ipwVar = 0;
    for (let i = 0; i < N_MISS; i++) {
      if (!obs[i]) continue;
      const wi = missRows[i].z === 0 ? w0 : w1;
      const d = missRows[i].y - ipwMean;
      ipwVar += wi * wi * d * d;
    }
    const ipwSe = wSum > 0 ? Math.sqrt(ipwVar) / wSum : ccSe;
    const actualMissPct = ((N_MISS - obsY.length) / N_MISS) * 100;
    const ess = w2Sum > 0 ? (wSum * wSum) / w2Sum : 0;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.50), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 232 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Two-stratum (Z=0, Z=1) cloud with missing dots
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Strata Cloud · ${mech} (${actualMissPct.toFixed(0)}% missing)`, lBox.x, lBox.y - 10);

    const pLeft = lBox.x + 34;
    const pRight = lBox.x + lBox.w - 14;
    const pTop = lBox.y + 18;
    const pBot = lBox.y + lBox.h - 28;
    const yMin = 20;
    const yMax = 82;
    const toLY = (yv: number) => pBot - clamp((yv - yMin) / (yMax - yMin), 0, 1) * (pBot - pTop);
    const zCenter = (z: 0 | 1) => pLeft + (z === 0 ? 0.27 : 0.73) * (pRight - pLeft);
    const zSpread = (pRight - pLeft) * 0.42;

    // Stratum separator line
    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo((pLeft + pRight) / 2, pTop);
    ctx.lineTo((pLeft + pRight) / 2, pBot);
    ctx.stroke();

    // True overall mean mu = 50 dashed line
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.75);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pLeft, toLY(50));
    ctx.lineTo(pRight, toLY(50));
    ctx.stroke();
    ctx.restore();

    // Y-axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [25, 40, 50, 60, 75]) {
      ctx.fillText(String(yv), pLeft - 6, toLY(yv) + 4);
    }

    const hlMnarS3 = activeHl === 'mnar-unseen-y';
    const hlIpwEstS3 = activeHl === 'ipw-estimate';
    const hlIpwWtS3 = activeHl === 'ipw-weight';
    const dimOtherS3 = hlMnarS3 || hlIpwEstS3 || hlIpwWtS3;

    // Draw missing points first (if Reveal Hidden enabled)
    if (reveal) {
      for (let i = 0; i < N_MISS; i++) {
        if (obs[i]) continue;
        const row = missRows[i];
        const px = zCenter(row.z) + row.jx * zSpread;
        const py = toLY(row.y);
        if (hlMnarS3) {
          ctx.fillStyle = rgba(T.crimson, T.dark ? 0.24 : 0.16);
          ctx.beginPath();
          ctx.arc(px, py, 5.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = rgba(T.crimson, hlMnarS3 ? 0.98 : dimOtherS3 ? 0.24 : T.dark ? 0.72 : 0.65);
        ctx.lineWidth = hlMnarS3 ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.arc(px, py, hlMnarS3 ? 3.8 : 3.0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Draw observed points (scaled by IPW weight when Show IPW Weights or weight highlight active)
    const maxW = Math.max(w0, w1, 1);
    const scaleByW = showIpw || hlIpwWtS3;
    for (let i = 0; i < N_MISS; i++) {
      if (!obs[i]) continue;
      const row = missRows[i];
      const px = zCenter(row.z) + row.jx * zSpread;
      const py = toLY(row.y);
      const wi = row.z === 0 ? w0 : w1;
      const rad = scaleByW ? clamp(2.1 + 3.0 * (wi / maxW), 2.1, 5.2) : 2.8;
      if (hlIpwWtS3) {
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.45 : 0.36);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, py, rad + 2.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(T.teal, hlIpwWtS3 ? 0.92 : dimOtherS3 ? 0.32 : showIpw ? 0.72 : 0.80);
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // X-axis group labels + observed retention percentages
    ctx.textAlign = 'center';
    ctx.font = hlIpwWtS3 ? '700 11px system-ui, -apple-system, sans-serif' : '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = hlIpwWtS3 ? rgba(T.teal, 1) : rgba(T.fg, 0.9);
    ctx.fillText(`Z=0 (obs ${(pHat0 * 100).toFixed(0)}%)`, zCenter(0), pBot + 16);
    ctx.fillText(`Z=1 (obs ${(pHat1 * 100).toFixed(0)}%)`, zCenter(1), pBot + 16);

    const mechTag =
      mech === 'MCAR'
        ? 'Dropped evenly everywhere'
        : mech === 'MAR'
          ? 'Thinner Z=1, full vertical span'
          : 'Top of BOTH clouds severed!';
    drawTextPill(
      ctx,
      [{ text: mechTag, color: mech === 'MNAR' ? rgba(T.crimson, 1) : rgba(T.teal, 1) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: Estimator Shootout (Naive vs IPW vs Oracle against mu = 50)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Estimator Shootout (±1 SE) vs. μ = 50', rBox.x, rBox.y - 10);

    const eLeft = rBox.x + 20;
    const eRight = rBox.x + rBox.w - 20;
    const muMin = 40;
    const muMax = 58;
    const toEX = (mv: number) => eLeft + clamp((mv - muMin) / (muMax - muMin), 0, 1) * (eRight - eLeft);

    // Vertical true mean line at 50
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, 0.85);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(toEX(50), rBox.y + 16);
    ctx.lineTo(toEX(50), rBox.y + rBox.h - 68);
    ctx.stroke();
    ctx.restore();

    const estRows: Array<{ label: string; mean: number; se: number; color: RGB; note: string }> = [
      { label: 'Naive Complete-Case', mean: ccMean, se: ccSe, color: T.crimson, note: `bias ${(ccMean - 50 >= 0 ? '+' : '')}${(ccMean - 50).toFixed(2)}` },
      { label: 'IPW Adjusted (on Z)', mean: ipwMean, se: ipwSe, color: T.amber, note: `bias ${(ipwMean - 50 >= 0 ? '+' : '')}${(ipwMean - 50).toFixed(2)}` },
      { label: 'Oracle Full Sample', mean: fullMean, se: fullSe, color: T.blue, note: `SE ${fullSe.toFixed(2)}` },
    ];

    estRows.forEach((row, idx) => {
      const ry = rBox.y + 42 + idx * 48;
      const isFocusedRow = (idx === 0 && hlMnarS3) || (idx === 1 && hlIpwEstS3);
      const rowAlpha = dimOtherS3 && !isFocusedRow ? 0.34 : 1;

      if (isFocusedRow) {
        ctx.save();
        ctx.fillStyle = rgba(row.color, T.dark ? 0.14 : 0.10);
        ctx.strokeStyle = rgba(row.color, 0.65);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(eLeft - 8, ry - 24, eRight - eLeft + 16, 42, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = rgba(T.fg, isFocusedRow ? 1 : 0.92 * rowAlpha);
      ctx.font = isFocusedRow ? '700 11px system-ui, -apple-system, sans-serif' : '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, eLeft, ry - 10);

      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(row.color, rowAlpha);
      ctx.fillText(`${row.mean.toFixed(2)}  (${row.note})`, eRight, ry - 10);

      // Horizontal axis track
      ctx.strokeStyle = rgba(T.border, 0.7 * rowAlpha);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(eLeft, ry + 6);
      ctx.lineTo(eRight, ry + 6);
      ctx.stroke();

      // Error whisker ±1 SE
      const loX = toEX(row.mean - row.se);
      const hiX = toEX(row.mean + row.se);
      if (isFocusedRow) {
        ctx.strokeStyle = rgba(row.color, T.dark ? 0.34 : 0.25);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(loX, ry + 6);
        ctx.lineTo(hiX, ry + 6);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(row.color, isFocusedRow ? 1 : 0.95 * rowAlpha);
      ctx.lineWidth = isFocusedRow ? 4.2 : 3.2;
      ctx.beginPath();
      ctx.moveTo(loX, ry + 6);
      ctx.lineTo(hiX, ry + 6);
      ctx.stroke();

      // Caps
      ctx.lineWidth = isFocusedRow ? 2.5 : 2;
      ctx.beginPath();
      ctx.moveTo(loX, ry);
      ctx.lineTo(loX, ry + 12);
      ctx.moveTo(hiX, ry);
      ctx.lineTo(hiX, ry + 12);
      ctx.stroke();

      // Mean dot
      if (isFocusedRow) {
        ctx.fillStyle = rgba(row.color, T.dark ? 0.34 : 0.25);
        ctx.beginPath();
        ctx.arc(toEX(row.mean), ry + 6, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(row.color, rowAlpha);
      ctx.beginPath();
      ctx.arc(toEX(row.mean), ry + 6, isFocusedRow ? 6.4 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    // Axis ticks under estimators
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const mv of [42, 46, 50, 54, 58]) {
      ctx.fillText(String(mv), toEX(mv), rBox.y + rBox.h - 52);
    }

    // Bottom status note (Zero Lies summary)
    const statusText =
      mech === 'MCAR'
        ? 'MCAR: Naive & IPW unbiased; only SE grows.'
        : mech === 'MAR'
          ? `MAR: IPW rescues bias (w₀=${w0.toFixed(1)}, w₁=${w1.toFixed(1)}).`
          : 'MNAR: No Z-weighting rescues hidden self-censoring!';
    drawTextPill(
      ctx,
      [
        { text: statusText, color: mech === 'MNAR' ? rgba(T.crimson, 1) : rgba(T.teal, 1) },
        { text: `Kish ESS = ${ess.toFixed(0)} / ${obsY.length} observed`, color: hlIpwWtS3 ? rgba(T.teal, 1) : rgba(T.muted, 1) },
      ],
      rBox.x + 12,
      rBox.y + rBox.h - 42,
      hlIpwWtS3 ? rgba(T.teal, T.dark ? 0.16 : 0.10) : rgba(T.bg, 0.9),
    );

    valSel3Str.textContent = strength.toFixed(2);
    valSel3Rate.textContent = `${Math.round(missRate * 100)}%`;
    sel3Readout.textContent = `${mech} · miss=${actualMissPct.toFixed(1)}% · Naive=${ccMean.toFixed(2)}±${ccSe.toFixed(2)} · IPW=${ipwMean.toFixed(2)}±${ipwSe.toFixed(2)} · Oracle=${fullMean.toFixed(2)} · w=(${w0.toFixed(2)}, ${w1.toFixed(2)})`;
    sel3Eq.innerHTML = renderInlineMath(
      `\\text{${mech}}:\\quad \\bar{Y}_{\\mathrm{naive}} = ${ccMean.toFixed(2)},\\quad \\hl{ipw-estimate}{amber}{\\hat{\\mu}_{\\mathrm{IPW}}} = ${ipwMean.toFixed(2)},\\quad \\mathrm{Bias}_{\\mathrm{IPW}} = ${ipwMean - 50 >= 0 ? '+' : ''}${(ipwMean - 50).toFixed(2)}`,
    );
  }

  sel3MechBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sel3MechBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.mech = (btn.dataset.mech as 'MCAR' | 'MAR' | 'MNAR') ?? 'MAR';
      drawMissing();
    });
  });
  btnSel3Reveal.addEventListener('click', () => {
    s3State.reveal = !s3State.reveal;
    btnSel3Reveal.setAttribute('aria-pressed', s3State.reveal ? 'true' : 'false');
    drawMissing();
  });
  btnSel3Ipw.addEventListener('click', () => {
    s3State.showIpw = !s3State.showIpw;
    btnSel3Ipw.setAttribute('aria-pressed', s3State.showIpw ? 'true' : 'false');
    drawMissing();
  });
  btnSel3Reseed.addEventListener('click', () => {
    s3State.seed += 41;
    genMissRows();
    drawMissing();
  });
  slSel3Str.addEventListener('input', () => {
    s3State.strength = Number(slSel3Str.value);
    drawMissing();
  });
  slSel3Rate.addEventListener('input', () => {
    s3State.missRate = Number(slSel3Rate.value);
    drawMissing();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-sel1-surv').style.background = rgba(T.teal, 0.85);
    q('#sw-sel1-drop').style.background = rgba(T.subtle, 0.45);
    q('#sw-sel1-reg').style.background = rgba(T.amber, 0.95);
    q('#sw-sel1-cut').style.background = rgba(T.crimson, 0.95);

    q('#sw-sel2-surv').style.background = rgba(T.teal, 0.85);
    q('#sw-sel2-down').style.background = rgba(T.crimson, 0.9);
    q('#sw-sel2-true').style.background = rgba(T.blue, 0.9);

    q('#sw-sel3-obs').style.background = rgba(T.teal, 0.85);
    q('#sw-sel3-miss').style.background = 'transparent';
    q('#sw-sel3-miss').style.border = `2px solid ${rgba(T.crimson, 0.85)}`;
    q('#sw-sel3-ipw').style.background = rgba(T.amber, 0.95);
    q('#sw-sel3-true').style.background = rgba(T.blue, 0.9);
  }

  function redrawAll() {
    syncSwatches();
    drawBerkson();
    drawWald();
    drawMissing();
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
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerup', onS1Up);
    s1Canvas.removeEventListener('pointercancel', onS1Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
