import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  type MathHighlightDef,
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
} from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

/** Lanczos approximation of ln Gamma(z) for z > 0 (accurate to ~1e-12). */
function logGamma(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) x += p[i] / (zm + i + 1);
  const t = zm + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Exact chi radial density p_R(r) for ||x|| where x ~ N(0, I_D). */
function chiPdf(r: number, d: number): number {
  if (r <= 0) return d === 1 ? Math.sqrt(2 / Math.PI) : 0;
  const logP =
    Math.LN2 -
    (0.5 * d) * Math.LN2 -
    logGamma(0.5 * d) +
    (d - 1) * Math.log(r) -
    0.5 * r * r;
  return Math.exp(clamp(logP, -700, 50));
}

/** Regularized lower incomplete gamma P(a, x) via series/continued fraction. */
function lowerGammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    return clamp(sum * Math.exp(-x + a * Math.log(x) - logGamma(a)), 0, 1);
  }
  // Lentz continued fraction for Q(a, x) = 1 - P(a, x)
  const fpMin = 1e-30;
  let b = x + 1 - a;
  let c = 1 / fpMin;
  let d = 1 / Math.max(b, fpMin);
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = b + an / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  const q = Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
  return clamp(1 - q, 0, 1);
}

function chiCdf(r: number, d: number): number {
  if (r <= 0) return 0;
  return lowerGammaP(0.5 * d, 0.5 * r * r);
}

/** Symmetric 3x3 matrix inverse via adjugate / determinant. */
function inv3(m: number[][]): number[][] {
  const [
    [a, b, c],
    [d, e, f],
    [g, h, i],
  ] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const D = -(b * i - c * h);
  const E = a * i - c * g;
  const F = -(a * h - b * g);
  const G = b * f - c * e;
  const H = -(a * f - c * d);
  const I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  return [
    [A / det, D / det, G / det],
    [B / det, E / det, H / det],
    [C / det, F / det, I / det],
  ];
}

/** Draw a 2D covariance ellipse x^T S^{-1} x = c^2 centered at (0,0) in data coords. */
function traceEllipse(
  ctx: CanvasRenderingContext2D,
  s11: number,
  s12: number,
  s22: number,
  c: number,
  toX: (x: number) => number,
  toY: (y: number) => number,
): void {
  const l11 = Math.sqrt(Math.max(1e-9, s11));
  const l21 = s12 / l11;
  const l22 = Math.sqrt(Math.max(1e-9, s22 - l21 * l21));
  const steps = 96;
  ctx.beginPath();
  for (let k = 0; k <= steps; k++) {
    const th = (k / steps) * Math.PI * 2;
    const u = Math.cos(th) * c;
    const v = Math.sin(th) * c;
    const x = l11 * u;
    const y = l21 * u + l22 * v;
    const px = toX(x);
    const py = toY(y);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'mvn-q1':
    'In a multivariate Gaussian, $\\Lambda_{13} = 0$ means no direct rubber spring connects $X_1$ and $X_3$. Covariance $\\Sigma_{13} = 0.45$ is positive only because influence travels through $X_2$. Conditioning on $X_2$ pins that bridge node, yielding $\\rho_{13 \\mid 2} = -\\Lambda_{13}/\\sqrt{\\Lambda_{11}\\Lambda_{33}} = 0$ and an axis-aligned conditional ellipse.',
  'mvn-q2':
    'Pointwise density $p(\\mathbf{x}) \\propto e^{-r^2/2}$ is highest at $r = 0$, but spherical shell volume grows like $r^{99}$. Their product $p_R(r) \\propto r^{99} e^{-r^2/2}$ concentrates into a narrow shell around radius $\\sqrt{100} = 10$ with $\\mathrm{SD}(R) \\approx 0.706$, putting roughly $84.3\\%$ of draws inside $9 \\le r \\le 11$ and almost none near the origin.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'cond-mean-shift': {
    label: 'Conditional Mean Line',
    tip: 'Slicing at $x_1$ shifts $\\mathbb{E}[X_2 \\mid x_1]$ linearly with slope $\\rho\\,\\sigma_2/\\sigma_1$; standardizing reveals regression to the mean because $|\\rho| < 1$.',
    color: 'amber',
  },
  'cond-variance': {
    label: 'Conditional Slice Variance',
    tip: 'Notice $x_1$ disappears here: every vertical knife slice shares the same variance $\\sigma_2^2(1 - \\rho^2)$, which collapses toward zero as $|\\rho| \\to 1$.',
    color: 'teal',
  },
  'spring-coupling': {
    label: 'Pairwise Spring Coupling',
    tip: 'Each rubber spring penalizes disagreement $(x_i - x_j)^2$ and sets $\\Lambda_{ij} = -\\kappa_{ij}$; setting $\\kappa_{13} = 0$ removes the direct link between $X_1$ and $X_3$.',
    color: 'amber',
  },
  'partial-corr': {
    label: 'Partial Correlation',
    tip: 'The minus sign turns negative off-diagonal precision $\\Lambda_{13} = -\\kappa_{13}$ into positive correlation; $\\Lambda_{13} = 0$ makes $X_1$ and $X_3$ independent given $X_2$.',
    color: 'teal',
  },
  'shell-volume': {
    label: 'Shell Volume Factor',
    tip: 'Spherical shell area grows like $r^{D-1}$ in $D$ dimensions, overwhelming the peak near zero and pushing random draws out toward $\\sqrt{D}$.',
    color: 'amber',
  },
  'point-density': {
    label: 'Pointwise Density Decay',
    tip: 'Pointwise density always peaks at the origin $r = 0$ and drops like $e^{-r^2/2}$, yet almost no volume lives there in high dimensions.',
    color: 'blue',
  },
  'shell-thickness': {
    label: 'Constant Shell Thickness',
    tip: 'Even as the bubble radius grows like $\\sqrt{D}$, its radial spread $\\mathrm{SD}(R)$ stays near $1/\\sqrt{2} \\approx 0.707$, thinning the shell relatively.',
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
  // Stage 01 — Sliced Gaussian Hill: Marginal Shadow vs. Conditional Ribbon
  // =========================================================================
  const sliceCanvas = q<HTMLCanvasElement>('#canvas-mvn-slice');
  const mvnPresetBtns = qa<HTMLButtonElement>('.mvn-preset');
  const slRho = q<HTMLInputElement>('#sl-mvn-rho');
  const slS2 = q<HTMLInputElement>('#sl-mvn-s2');
  const slX1 = q<HTMLInputElement>('#sl-mvn-x1');
  const valRho = q<HTMLElement>('#val-mvn-rho');
  const valS2 = q<HTMLElement>('#val-mvn-s2');
  const valX1 = q<HTMLElement>('#val-mvn-x1');
  const sliceReadout = q<HTMLElement>('#mvn-slice-readout');
  const sliceEq = q<HTMLElement>('#mvn-slice-eq');

  const sliceState = { rho: 0.8, s1: 1.0, s2: 1.0, x1: 1.5 };
  const sliceRng = createSeededRng(20261);
  const SLICE_DOTS = 220;
  const sliceZ1: number[] = [];
  const sliceZ2: number[] = [];
  for (let i = 0; i < SLICE_DOTS; i++) {
    sliceZ1.push(standardNormalSample(sliceRng));
    sliceZ2.push(standardNormalSample(sliceRng));
  }

  let sliceBox = { x: 0, y: 0, w: 1, h: 1, spanX: 3.1, spanY: 3.1 };
  let draggingKnife = false;

  function drawSlice() {
    const rectW = Math.max(260, Math.floor(sliceCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 540 : 335;
    syncCanvasHeight(sliceCanvas, cssH);
    const { ctx, w, h } = fitCanvas(sliceCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { rho, s1, s2, x1 } = sliceState;
    const condMean = rho * (s2 / s1) * x1;
    const condSd = s2 * Math.sqrt(Math.max(1e-6, 1 - rho * rho));
    const spanX = 3.1;
    const spanY = Math.max(3.1, s2 * 2.7);

    // Panel geometry
    const padL = stacked ? 34 : 38;
    const padR = stacked ? 16 : 18;
    const gap = stacked ? 42 : 46;
    const lBox = stacked
      ? { x: padL, y: 30, w: w - padL - padR, h: 222 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 68 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 214 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 68 };

    sliceBox = { ...lBox, spanX, spanY };

    const toLX = (vx: number) => lBox.x + ((vx + spanX) / (2 * spanX)) * lBox.w;
    const toLY = (vy: number) => lBox.y + lBox.h - ((vy + spanY) / (2 * spanY)) * lBox.h;

    // Left panel frame & axes
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('2D Gaussian Hill (x₁, x₂)', lBox.x, lBox.y - 10);

    // Axes lines
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.moveTo(toLX(0), lBox.y);
    ctx.lineTo(toLX(0), lBox.y + lBox.h);
    ctx.stroke();

    // Sample dots (seeded)
    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const s11 = s1 * s1;
    const s22 = s2 * s2;
    const s12 = rho * s1 * s2;

    // Filled Mahalanobis contours: c = 2.448 (95%), 1.515 (68.3%), 1.0 (39.3%)
    const hlMean = activeHl === 'cond-mean-shift';
    const hlVar = activeHl === 'cond-variance';
    const dimSlice = hlMean || hlVar;
    const contours: Array<{ c: number; alpha: number; dash: number[]; label: string }> = [
      { c: 2.448, alpha: 0.08, dash: [4, 4], label: '95%' },
      { c: 1.515, alpha: 0.14, dash: [], label: '68%' },
      { c: 1.0, alpha: 0.22, dash: [], label: 'c=1' },
    ];
    for (const ct of contours) {
      traceEllipse(ctx, s11, s12, s22, ct.c, toLX, toLY);
      ctx.fillStyle = rgba(T.blue, dimSlice ? ct.alpha * 0.5 : ct.alpha);
      ctx.fill();
      ctx.setLineDash(ct.dash);
      ctx.strokeStyle = rgba(T.blue, (ct.c === 1.0 ? 0.92 : 0.62) * (dimSlice ? 0.5 : 1));
      ctx.lineWidth = ct.c === 1.0 ? 2 : 1.3;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Dots
    const root1m = Math.sqrt(Math.max(1e-6, 1 - rho * rho));
    ctx.fillStyle = rgba(T.blue, dimSlice ? 0.18 : 0.34);
    for (let i = 0; i < SLICE_DOTS; i++) {
      const sx = s1 * sliceZ1[i];
      const sy = s2 * (rho * sliceZ1[i] + root1m * sliceZ2[i]);
      const px = toLX(sx);
      const py = toLY(sy);
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Regression line E[X2 | X1 = x1]
    if (hlMean) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(toLX(-spanX), toLY(rho * (s2 / s1) * -spanX));
      ctx.lineTo(toLX(spanX), toLY(rho * (s2 / s1) * spanX));
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, hlVar ? 0.35 : hlMean ? 1 : 0.95);
    ctx.lineWidth = hlMean ? 3.0 : 2;
    ctx.beginPath();
    ctx.moveTo(toLX(-spanX), toLY(rho * (s2 / s1) * -spanX));
    ctx.lineTo(toLX(spanX), toLY(rho * (s2 / s1) * spanX));
    ctx.stroke();
    ctx.setLineDash([]);

    // Knife slice vertical line and ±1 cond SD highlight ribbon
    const kx = toLX(x1);
    ctx.strokeStyle = rgba(T.teal, hlVar ? 0.34 : hlMean ? 0.14 : 0.3);
    ctx.lineWidth = hlVar ? 16 : 10;
    ctx.beginPath();
    ctx.moveTo(kx, lBox.y);
    ctx.lineTo(kx, lBox.y + lBox.h);
    ctx.stroke();

    ctx.strokeStyle = rgba(T.teal, hlMean ? 0.5 : 0.98);
    ctx.lineWidth = hlVar ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(kx, lBox.y);
    ctx.lineTo(kx, lBox.y + lBox.h);
    ctx.stroke();

    // ±1 conditional SD bracket & conditional mean dot
    const ymTop = toLY(condMean + condSd);
    const ymBot = toLY(condMean - condSd);
    if (hlVar) {
      ctx.strokeStyle = rgba(T.teal, 0.38);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(kx, ymTop);
      ctx.lineTo(kx, ymBot);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlMean ? 0.45 : 0.98);
    ctx.lineWidth = hlVar ? 4.4 : 3;
    ctx.beginPath();
    ctx.moveTo(kx, ymTop);
    ctx.lineTo(kx, ymBot);
    ctx.stroke();

    if (hlMean) {
      ctx.fillStyle = rgba(T.amber, 0.32);
      ctx.beginPath();
      ctx.arc(kx, toLY(condMean), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = hlMean ? rgba(T.amber, 1) : rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(kx, toLY(condMean), hlMean || hlVar ? 6.2 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Contour labels
    ctx.fillStyle = rgba(T.blue, 0.95);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const lx95 = toLX(0.18);
    const ly95 = toLY(2.448 * s2 * 0.94);
    if (ly95 > lBox.y + 12) ctx.fillText('95% (c=2.45)', lx95, ly95);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.textAlign = x1 > 1.0 ? 'right' : 'left';
    ctx.fillText(`x₁=${x1.toFixed(1)}`, kx + (x1 > 1.0 ? -8 : 8), lBox.y + 16);

    ctx.restore();

    // Axis ticks left
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let tx = -2; tx <= 2; tx++) {
      ctx.fillText(`${tx}`, toLX(tx), lBox.y + lBox.h + 14);
    }
    ctx.fillText('x₁', lBox.x + lBox.w - 8, lBox.y + lBox.h + 26);
    ctx.textAlign = 'right';
    for (let ty = -2; ty <= 2; ty++) {
      const py = toLY(ty);
      if (py > lBox.y + 8 && py < lBox.y + lBox.h - 6) ctx.fillText(`${ty}`, lBox.x - 6, py + 4);
    }
    ctx.fillText('x₂', lBox.x - 16, lBox.y + 12);

    // Right panel — vertically aligned 1D bells on desktop (!stacked), horizontal on mobile
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1D Comparison: p(x₂) vs. p(x₂ | x₁*)', rBox.x, rBox.y - 10);

    const maxPdf = Math.max(normalPdf(0, 0, s2), normalPdf(0, 0, condSd)) * 1.12;
    if (!stacked) {
      const baseRX = rBox.x + 14;
      const plotW = rBox.w - 28;
      const toRXd = (d: number) => baseRX + (d / maxPdf) * plotW;

      // Baseline vertical axis
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(baseRX, rBox.y);
      ctx.lineTo(baseRX, rBox.y + rBox.h);
      ctx.stroke();

      // Clip vertically inside rBox
      ctx.save();
      ctx.beginPath();
      ctx.rect(rBox.x, rBox.y, rBox.w, rBox.h);
      ctx.clip();

      // Marginal bell p(x2)
      ctx.beginPath();
      ctx.moveTo(baseRX, toLY(-spanY));
      for (let i = 0; i <= 120; i++) {
        const xv = -spanY + (i / 120) * (2 * spanY);
        ctx.lineTo(toRXd(normalPdf(xv, 0, s2)), toLY(xv));
      }
      ctx.lineTo(baseRX, toLY(spanY));
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, dimSlice ? 0.07 : 0.16);
      ctx.fill();
      ctx.strokeStyle = rgba(T.blue, dimSlice ? 0.38 : 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Conditional slice bell p(x2 | x1*)
      ctx.beginPath();
      ctx.moveTo(baseRX, toLY(-spanY));
      for (let i = 0; i <= 140; i++) {
        const xv = -spanY + (i / 140) * (2 * spanY);
        ctx.lineTo(toRXd(normalPdf(xv, condMean, condSd)), toLY(xv));
      }
      ctx.lineTo(baseRX, toLY(spanY));
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlVar ? 0.38 : hlMean ? 0.12 : 0.25);
      ctx.fill();
      if (hlVar) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 7.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, hlMean ? 0.5 : 1);
      ctx.lineWidth = hlVar ? 3.2 : 2.4;
      ctx.stroke();

      // Mean guide lines inside right panel
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.blue, dimSlice ? 0.3 : 0.7);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(baseRX, toLY(0));
      ctx.lineTo(toRXd(normalPdf(0, 0, s2)), toLY(0));
      ctx.stroke();
      ctx.setLineDash([]);

      if (hlMean) {
        ctx.strokeStyle = rgba(T.amber, 0.3);
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(baseRX, toLY(condMean));
        ctx.lineTo(toRXd(normalPdf(condMean, condMean, condSd)), toLY(condMean));
        ctx.stroke();
      }
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.amber, hlVar ? 0.35 : hlMean ? 1 : 0.95);
      ctx.lineWidth = hlMean ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.moveTo(baseRX, toLY(condMean));
      ctx.lineTo(toRXd(normalPdf(condMean, condMean, condSd)), toLY(condMean));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Horizontal projection guide ray from left conditional mean dot across gap to right bell peak
      const projY = toLY(condMean);
      if (projY > lBox.y + 4 && projY < lBox.y + lBox.h - 4) {
        if (hlMean) {
          ctx.strokeStyle = rgba(T.amber, 0.24);
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(kx + 6, projY);
          ctx.lineTo(baseRX, projY);
          ctx.stroke();
        }
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = hlMean ? rgba(T.amber, 0.95) : rgba(T.teal, hlVar ? 0.5 : 0.65);
        ctx.lineWidth = hlMean ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(kx + 6, projY);
        ctx.lineTo(baseRX, projY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Labels in crisp top-right backdrop pill
      const mTag = `Marginal SD=${s2.toFixed(2)}`;
      const sTag = `Slice SD=${condSd.toFixed(2)}`;
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      const pW = Math.max(ctx.measureText(mTag).width, ctx.measureText(sTag).width) + 12;
      ctx.fillStyle = rgba(T.bg, 0.86);
      ctx.fillRect(rBox.x + rBox.w - pW - 6, rBox.y + 6, pW, 34);
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(T.blue, 0.95);
      ctx.fillText(mTag, rBox.x + rBox.w - 12, rBox.y + 19);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText(sTag, rBox.x + rBox.w - 12, rBox.y + 34);

      // Axis ticks right (aligned x2)
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      for (let ty = -2; ty <= 2; ty++) {
        const py = toLY(ty);
        if (py > rBox.y + 8 && py < rBox.y + rBox.h - 6) ctx.fillText(`${ty}`, rBox.x - 6, py + 4);
      }
      ctx.textAlign = 'center';
      ctx.fillText('density', baseRX + plotW * 0.55, rBox.y + rBox.h + 14);
    } else {
      const baseR = rBox.y + rBox.h - 24;
      const plotH = rBox.h - 40;
      const toRX = (x2: number) => rBox.x + ((x2 + spanY) / (2 * spanY)) * rBox.w;
      const toRY = (d: number) => baseR - (d / maxPdf) * plotH;

      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(rBox.x, baseR);
      ctx.lineTo(rBox.x + rBox.w, baseR);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toRX(-spanY), baseR);
      for (let i = 0; i <= 120; i++) {
        const xv = -spanY + (i / 120) * (2 * spanY);
        ctx.lineTo(toRX(xv), toRY(normalPdf(xv, 0, s2)));
      }
      ctx.lineTo(toRX(spanY), baseR);
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, dimSlice ? 0.07 : 0.16);
      ctx.fill();
      ctx.strokeStyle = rgba(T.blue, dimSlice ? 0.38 : 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(toRX(-spanY), baseR);
      for (let i = 0; i <= 140; i++) {
        const xv = -spanY + (i / 140) * (2 * spanY);
        ctx.lineTo(toRX(xv), toRY(normalPdf(xv, condMean, condSd)));
      }
      ctx.lineTo(toRX(spanY), baseR);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlVar ? 0.38 : hlMean ? 0.12 : 0.25);
      ctx.fill();
      if (hlVar) {
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 7.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, hlMean ? 0.5 : 1);
      ctx.lineWidth = hlVar ? 3.2 : 2.4;
      ctx.stroke();

      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.blue, dimSlice ? 0.3 : 0.7);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(toRX(0), baseR);
      ctx.lineTo(toRX(0), toRY(normalPdf(0, 0, s2)));
      ctx.stroke();
      ctx.setLineDash([]);

      if (hlMean) {
        ctx.strokeStyle = rgba(T.amber, 0.3);
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(toRX(condMean), baseR);
        ctx.lineTo(toRX(condMean), toRY(normalPdf(condMean, condMean, condSd)));
        ctx.stroke();
      }
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.amber, hlVar ? 0.35 : hlMean ? 1 : 0.95);
      ctx.lineWidth = hlMean ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.moveTo(toRX(condMean), baseR);
      ctx.lineTo(toRX(condMean), toRY(normalPdf(condMean, condMean, condSd)));
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = rgba(T.blue, 0.95);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Marginal SD=${s2.toFixed(2)}`, rBox.x + 10, rBox.y + 18);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText(`Slice SD=${condSd.toFixed(2)}`, rBox.x + 10, rBox.y + 34);

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let tx = -2; tx <= 2; tx++) {
        const px = toRX(tx);
        if (px > rBox.x + 10 && px < rBox.x + rBox.w - 10) ctx.fillText(`${tx}`, px, baseR + 14);
      }
      ctx.fillText('x₂', rBox.x + rBox.w - 10, baseR + 14);
    }

    // DOM readouts & KaTeX bridge
    valRho.textContent = `${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`;
    valS2.textContent = s2.toFixed(2);
    valX1.textContent = x1.toFixed(2);
    const varPct = ((1 - rho * rho) * 100).toFixed(0);
    sliceReadout.textContent = `E[X₂|x₁]=${condMean.toFixed(2)} · SD=${condSd.toFixed(2)} · Var kept=${varPct}% · 2D c=1 mass=39.3%`;
    sliceEq.innerHTML = renderInlineMath(
      `X_2 \\mid (X_1 = ${x1.toFixed(2)}) \\sim \\mathcal{N}\\!\\left(\\hl{cond-mean-shift}{amber}{${condMean.toFixed(2)}},\\; \\hl{cond-variance}{teal}{${(condSd * condSd).toFixed(2)}}\\right), \\qquad \\frac{\\mathrm{Var}(X_2 \\mid x_1)}{\\mathrm{Var}(X_2)} = \\hl{cond-variance}{teal}{1 - \\rho^2} = ${(1 - rho * rho).toFixed(2)}`,
    );
  }

  function updateKnifeFromPointer(ev: PointerEvent) {
    const rect = sliceCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const vx = ((px - sliceBox.x) / sliceBox.w) * 2 * sliceBox.spanX - sliceBox.spanX;
    sliceState.x1 = clamp(Math.round(vx * 20) / 20, -2.6, 2.6);
    slX1.value = sliceState.x1.toFixed(2);
    mvnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawSlice();
  }

  const onSliceDown = (ev: PointerEvent) => {
    const rect = sliceCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px >= sliceBox.x && px <= sliceBox.x + sliceBox.w && py >= sliceBox.y && py <= sliceBox.y + sliceBox.h) {
      draggingKnife = true;
      sliceCanvas.setPointerCapture(ev.pointerId);
      updateKnifeFromPointer(ev);
    }
  };
  const onSliceMove = (ev: PointerEvent) => {
    if (draggingKnife) updateKnifeFromPointer(ev);
  };
  const onSliceUp = () => {
    draggingKnife = false;
  };
  sliceCanvas.addEventListener('pointerdown', onSliceDown);
  sliceCanvas.addEventListener('pointermove', onSliceMove);
  sliceCanvas.addEventListener('pointerup', onSliceUp);
  sliceCanvas.addEventListener('pointercancel', onSliceUp);

  mvnPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mvnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const p = btn.dataset.preset;
      if (p === 'uncorr') Object.assign(sliceState, { rho: 0, s2: 1.0, x1: 1.5 });
      else if (p === 'strong') Object.assign(sliceState, { rho: 0.8, s2: 1.0, x1: 1.5 });
      else if (p === 'inverse') Object.assign(sliceState, { rho: -0.75, s2: 1.1, x1: 1.2 });
      else if (p === 'extreme') Object.assign(sliceState, { rho: 0.8, s2: 1.0, x1: 2.0 });
      slRho.value = sliceState.rho.toFixed(2);
      slS2.value = sliceState.s2.toFixed(2);
      slX1.value = sliceState.x1.toFixed(2);
      drawSlice();
    });
  });
  slRho.addEventListener('input', () => {
    sliceState.rho = Number(slRho.value);
    mvnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawSlice();
  });
  slS2.addEventListener('input', () => {
    sliceState.s2 = Number(slS2.value);
    mvnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawSlice();
  });
  slX1.addEventListener('input', () => {
    sliceState.x1 = Number(slX1.value);
    mvnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawSlice();
  });

  // =========================================================================
  // Stage 02 — Covariance Sigma vs. Precision Lambda (Rubber Springs)
  // =========================================================================
  const prCanvas = q<HTMLCanvasElement>('#canvas-mvn-precision');
  const prPresetBtns = qa<HTMLButtonElement>('.pr-preset');
  const btnPrPin = q<HTMLButtonElement>('#btn-pr-pin');
  const slK12 = q<HTMLInputElement>('#sl-pr-k12');
  const slK13 = q<HTMLInputElement>('#sl-pr-k13');
  const slA = q<HTMLInputElement>('#sl-pr-a');
  const valK12 = q<HTMLElement>('#val-pr-k12');
  const valK13 = q<HTMLElement>('#val-pr-k13');
  const valA = q<HTMLElement>('#val-pr-a');
  const prReadout = q<HTMLElement>('#pr-readout');
  const prEq = q<HTMLElement>('#pr-eq');

  const prState = { k12: 1.5, k13: 0.0, a: 0.5, pinned: false, tugX1: 0 };
  let prN1 = { x: 0, y: 0, baseY: 0 };
  let draggingX1 = false;

  function drawSpring(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stiffness: number,
    color: string,
    extraWidth = 0,
  ) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    ctx.strokeStyle = color;
    ctx.lineWidth = clamp(1.2 + stiffness * 0.75, 1.2, 4.2) + extraWidth;
    ctx.beginPath();
    const coils = 7;
    const amp = 6;
    const lead = 22;
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + ux * lead, y1 + uy * lead);
    const body = Math.max(10, len - 2 * lead);
    for (let i = 1; i < coils * 2; i++) {
      const t = i / (coils * 2);
      const side = i % 2 === 1 ? amp : -amp;
      ctx.lineTo(x1 + ux * (lead + t * body) + nx * side, y1 + uy * (lead + t * body) + ny * side);
    }
    ctx.lineTo(x2 - ux * lead, y2 - uy * lead);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawMiniMatrix(
    ctx: CanvasRenderingContext2D,
    mat: number[][],
    title: string,
    x: number,
    y: number,
    w: number,
    highlightZero: boolean,
    focusMode: 'none' | 'spring' | 'partial' = 'none',
  ) {
    const cellW = Math.floor(w / 3);
    const cellH = 26;
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y - 6);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const v = mat[r][c];
        const cx = x + c * cellW;
        const cy = y + r * cellH;
        const isOff13 = (r === 0 && c === 2) || (r === 2 && c === 0);
        const isDiag13 = (r === 0 && c === 0) || (r === 2 && c === 2);
        const isZero = Math.abs(v) < 1e-4;
        if (highlightZero && isOff13 && focusMode === 'partial') {
          ctx.fillStyle = rgba(T.teal, 0.36);
        } else if (isOff13 && focusMode === 'spring') {
          ctx.fillStyle = rgba(T.amber, isZero ? 0.22 : 0.3);
        } else if (highlightZero && isOff13 && isZero) {
          ctx.fillStyle = rgba(T.teal, 0.25);
        } else if (isOff13) {
          ctx.fillStyle = rgba(T.amber, 0.16);
        } else {
          ctx.fillStyle = rgba(T.card, 0.85);
        }
        ctx.fillRect(cx + 1, cy + 1, cellW - 2, cellH - 2);
        const emphTeal = highlightZero && isOff13 && (focusMode === 'partial' || isZero);
        const emphAmber = isOff13 && focusMode === 'spring';
        ctx.strokeStyle = emphTeal
          ? rgba(T.teal, focusMode === 'partial' ? 1 : 0.9)
          : emphAmber
            ? rgba(T.amber, 1)
            : highlightZero && isDiag13 && focusMode === 'partial'
              ? rgba(T.teal, 0.7)
              : rgba(T.border, 0.85);
        ctx.lineWidth =
          (emphTeal && focusMode === 'partial') || emphAmber
            ? 2.2
            : highlightZero && isOff13 && isZero
              ? 1.5
              : highlightZero && isDiag13 && focusMode === 'partial'
                ? 1.6
                : 1;
        ctx.strokeRect(cx + 1, cy + 1, cellW - 2, cellH - 2);

        ctx.fillStyle = emphTeal
          ? rgba(T.teal, 1)
          : emphAmber
            ? rgba(T.amber, 1)
            : rgba(T.fg, 0.92);
        ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        const txt = isZero ? '0.00' : v.toFixed(2);
        ctx.fillText(txt, cx + cellW / 2, cy + 17);
      }
    }
  }

  function drawPrecision() {
    const rectW = Math.max(260, Math.floor(prCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(prCanvas, cssH);
    const { ctx, w, h } = fitCanvas(prCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { k12, k13, a, pinned, tugX1 } = prState;
    const L: number[][] = [
      [a + k12 + k13, -k12, -k13],
      [-k12, a + k12 + k12, -k12],
      [-k13, -k12, a + k12 + k13],
    ];
    const S = inv3(L);
    const rMarg = S[0][2] / Math.sqrt(S[0][0] * S[2][2]);
    const rCond = -L[0][2] / Math.sqrt(L[0][0] * L[2][2]);

    // Conditional covariance of (X1, X3) given X2 = 0 is inv(L_{13,13})
    const l11 = L[0][0];
    const l13 = L[0][2];
    const l33 = L[2][2];
    const detC = l11 * l33 - l13 * l13;
    const Sc = [
      [l33 / detC, -l13 / detC],
      [-l13 / detC, l11 / detC],
    ];

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.53), h: h - 54 };
    const rBox = stacked
      ? { x: padL + 16, y: lBox.y + lBox.h + gap, w: w - padL - padR - 32, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 54 };

    // Left panel: spring network + matrices
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Spring Web (Energy = ½ xᵀ Λ x)', lBox.x, lBox.y - 10);

    const nY = lBox.y + 88;
    const disp1 = -tugX1 * 18;
    const disp2 = pinned ? 0 : -(S[0][1] / Math.max(S[0][0], 1e-6)) * tugX1 * 18;
    const disp3 = pinned
      ? -(-L[0][2] / Math.max(L[2][2], 1e-6)) * tugX1 * 18
      : -(S[0][2] / Math.max(S[0][0], 1e-6)) * tugX1 * 18;
    const n1 = { x: lBox.x + Math.max(44, lBox.w * 0.19), y: nY + disp1 };
    const n2 = { x: lBox.x + lBox.w * 0.5, y: lBox.y + 42 + disp2 };
    const n3 = { x: lBox.x + Math.min(lBox.w - 44, lBox.w * 0.81), y: nY + disp3 };
    prN1 = { x: n1.x, y: n1.y, baseY: nY };

    // Draw springs
    const hlCouple = activeHl === 'spring-coupling';
    const hlPartial = activeHl === 'partial-corr';
    const prFocus: 'none' | 'spring' | 'partial' = hlCouple
      ? 'spring'
      : hlPartial
        ? 'partial'
        : 'none';
    if (k12 > 0.01) {
      const bridgeAlpha = hlPartial ? (pinned ? 0.2 : 0.38) : hlCouple ? (pinned ? 0.4 : 0.95) : (pinned ? 0.35 : 0.85);
      if (hlCouple && !pinned) {
        drawSpring(ctx, n1.x, n1.y, n2.x, n2.y, k12, rgba(T.blue, 0.24), 6);
        drawSpring(ctx, n2.x, n2.y, n3.x, n3.y, k12, rgba(T.blue, 0.24), 6);
      }
      drawSpring(ctx, n1.x, n1.y, n2.x, n2.y, k12, rgba(T.blue, bridgeAlpha));
      drawSpring(ctx, n2.x, n2.y, n3.x, n3.y, k12, rgba(T.blue, bridgeAlpha));
    }
    if (k13 > 0.01) {
      if (hlCouple) {
        drawSpring(ctx, n1.x, n1.y, n3.x, n3.y, k13, rgba(T.amber, 0.32), 8);
      }
      drawSpring(
        ctx,
        n1.x,
        n1.y,
        n3.x,
        n3.y,
        k13,
        rgba(T.amber, hlPartial ? 0.42 : 1),
        hlCouple ? 1.2 : 0,
      );
    } else {
      if (hlCouple || hlPartial) {
        ctx.strokeStyle = hlCouple ? rgba(T.amber, 0.26) : rgba(T.teal, 0.26);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(n1.x + 22, n1.y);
        ctx.lineTo(n3.x - 22, n3.y);
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = hlCouple ? rgba(T.amber, 0.95) : rgba(T.teal, hlPartial ? 1 : 0.65);
      ctx.lineWidth = hlCouple || hlPartial ? 2.2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(n1.x + 22, n1.y);
      ctx.lineTo(n3.x - 22, n3.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hlCouple ? rgba(T.amber, 1) : rgba(T.teal, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('no direct spring (Λ₁₃=0)', (n1.x + n3.x) / 2, n1.y + 18);
    }

    // Draw nodes
    const drawNode = (pt: { x: number; y: number }, label: string, isPinned: boolean) => {
      ctx.fillStyle = isPinned ? rgba(T.crimson, 0.92) : rgba(T.card, 1);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isPinned ? rgba(T.crimson, 1) : rgba(T.blue, 0.92);
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = isPinned ? '#ffffff' : rgba(T.fg, 1);
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, pt.x, pt.y + 4);
      if (isPinned) {
        ctx.fillStyle = rgba(T.crimson, 1);
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        ctx.fillText('PINNED', pt.x, pt.y - 24);
      }
    };
    drawNode(n1, 'X₁', false);
    drawNode(n2, 'X₂', pinned);
    drawNode(n3, 'X₃', false);

    // Drag X1 affordance pill
    const tugHint = Math.abs(tugX1) > 0.05
      ? pinned && Math.abs(k13) < 1e-4
        ? 'X₁ tugged · X₃ FROZEN!'
        : `X₁ tugged (${tugX1 > 0 ? '+' : ''}${tugX1.toFixed(1)})`
      : 'drag X₁ ↕';
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    const thW = ctx.measureText(tugHint).width + 10;
    ctx.fillStyle = rgba(T.bg, 0.86);
    ctx.fillRect(lBox.x + 6, lBox.y + 6, thW, 18);
    ctx.fillStyle = Math.abs(tugX1) > 0.05 ? rgba(T.teal, 1) : rgba(T.muted, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(tugHint, lBox.x + 11, lBox.y + 18);

    // Side-by-side 3x3 matrices below the spring graph
    const matGap = 14;
    const matW = Math.min(148, Math.floor((lBox.w - 24 - matGap) / 2));
    const totalMatW = matW * 2 + matGap;
    const mx0 = lBox.x + Math.floor((lBox.w - totalMatW) / 2);
    const my0 = lBox.y + lBox.h - 94;
    drawMiniMatrix(ctx, S, 'Covariance Σ', mx0, my0, matW, false, hlCouple ? 'spring' : 'none');
    drawMiniMatrix(ctx, L, 'Precision Λ = Σ⁻¹', mx0 + matW + matGap, my0, matW, true, prFocus);

    // Right panel: (X1, X3) Marginal vs Conditional ellipse
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('(X₁, X₃) Ellipses (c = 1.52, 68%)', rBox.x, rBox.y - 10);

    const maxVar = Math.max(S[0][0], S[2][2], 1.2);
    const span = Math.sqrt(maxVar) * 2.1;
    const toRX = (vx: number) => rBox.x + rBox.w / 2 + (vx / (2 * span)) * Math.min(rBox.w, rBox.h) * 0.92;
    const toRY = (vy: number) => rBox.y + rBox.h / 2 - (vy / (2 * span)) * Math.min(rBox.w, rBox.h) * 0.92;

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h / 2);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h / 2);
    ctx.moveTo(rBox.x + rBox.w / 2, rBox.y);
    ctx.lineTo(rBox.x + rBox.w / 2, rBox.y + rBox.h);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.clip();

    // Marginal ellipse (Σ_{13})
    traceEllipse(ctx, S[0][0], S[0][2], S[2][2], 1.515, toRX, toRY);
    ctx.fillStyle = rgba(T.amber, hlCouple ? 0.25 : hlPartial ? 0.05 : pinned ? 0.08 : 0.16);
    ctx.fill();
    if (hlCouple) {
      ctx.strokeStyle = rgba(T.amber, 0.25);
      ctx.lineWidth = 8;
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlPartial ? 0.3 : hlCouple ? 1 : pinned ? 0.55 : 0.95);
    ctx.lineWidth = hlCouple ? 2.8 : 2;
    ctx.stroke();
    ctx.setLineDash([]);

    // Conditional ellipse (inv(Λ_{13}))
    traceEllipse(ctx, Sc[0][0], Sc[0][1], Sc[1][1], 1.515, toRX, toRY);
    ctx.fillStyle = rgba(T.teal, hlPartial ? 0.38 : hlCouple ? 0.07 : pinned ? 0.28 : 0.16);
    ctx.fill();
    if (hlPartial) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 9;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlCouple ? 0.42 : hlPartial ? 1 : pinned ? 1 : 0.85);
    ctx.lineWidth = hlPartial ? 3.2 : pinned ? 2.8 : 2.1;
    ctx.stroke();

    ctx.restore();

    ctx.fillStyle = rgba(T.amber, hlPartial ? 0.45 : 0.98);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Marginal r₁₃ = ${rMarg.toFixed(3)}`, rBox.x + 10, rBox.y + 18);
    ctx.fillStyle = rgba(T.teal, hlCouple ? 0.45 : 1);
    ctx.fillText(`Cond r₁₃|₂ = ${rCond.toFixed(3)}`, rBox.x + 10, rBox.y + 34);

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('x₁', rBox.x + rBox.w - 8, rBox.y + rBox.h / 2 + 14);
    ctx.textAlign = 'left';
    ctx.fillText('x₃', rBox.x + rBox.w / 2 + 6, rBox.y + 16);

    valK12.textContent = k12.toFixed(2);
    valK13.textContent = k13.toFixed(2);
    valA.textContent = a.toFixed(2);
    btnPrPin.setAttribute('aria-pressed', pinned ? 'true' : 'false');
    btnPrPin.textContent = pinned ? 'X₂ Pinned (=0)' : 'Pin X₂ = 0';

    prReadout.textContent = `Σ₁₃=${S[0][2].toFixed(2)} (r=${rMarg.toFixed(3)}) · Λ₁₃=${(-k13).toFixed(2)} (r₁₃|₂=${rCond.toFixed(3)})`;
    prEq.innerHTML = renderInlineMath(
      `\\Sigma_{13} = ${S[0][2].toFixed(2)} \\;\\;(\\rho_{13} = ${rMarg.toFixed(3)}), \\qquad \\hl{spring-coupling}{amber}{\\Lambda_{13} = ${Math.abs(k13) < 1e-4 ? '0' : (-k13).toFixed(2)}} \\;\\;(\\hl{partial-corr}{teal}{\\rho_{13 \\mid 2} = ${rCond.toFixed(3)}})`,
    );
  }

  prPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      prPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const p = btn.dataset.preset;
      if (p === 'chain') Object.assign(prState, { k12: 1.5, k13: 0.0, a: 0.5, pinned: false, tugX1: 0 });
      else if (p === 'direct') Object.assign(prState, { k12: 1.5, k13: 1.0, a: 0.5, pinned: true, tugX1: 0 });
      else if (p === 'tight') Object.assign(prState, { k12: 3.0, k13: 0.0, a: 0.5, pinned: true, tugX1: 0 });
      slK12.value = prState.k12.toFixed(2);
      slK13.value = prState.k13.toFixed(2);
      slA.value = prState.a.toFixed(2);
      drawPrecision();
    });
  });
  const onPrDown = (ev: PointerEvent) => {
    const rect = prCanvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (Math.hypot(px - prN1.x, py - prN1.y) <= 26) {
      draggingX1 = true;
      prCanvas.setPointerCapture(ev.pointerId);
      prState.tugX1 = clamp((prN1.baseY - py) / 18, -1.35, 1.35);
      drawPrecision();
    }
  };
  const onPrMove = (ev: PointerEvent) => {
    if (!draggingX1) return;
    const rect = prCanvas.getBoundingClientRect();
    const py = ev.clientY - rect.top;
    prState.tugX1 = clamp((prN1.baseY - py) / 18, -1.35, 1.35);
    drawPrecision();
  };
  const onPrUp = () => {
    draggingX1 = false;
  };
  prCanvas.addEventListener('pointerdown', onPrDown);
  prCanvas.addEventListener('pointermove', onPrMove);
  prCanvas.addEventListener('pointerup', onPrUp);
  prCanvas.addEventListener('pointercancel', onPrUp);

  btnPrPin.addEventListener('click', () => {
    prState.pinned = !prState.pinned;
    drawPrecision();
  });
  slK12.addEventListener('input', () => {
    prState.k12 = Number(slK12.value);
    prPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawPrecision();
  });
  slK13.addEventListener('input', () => {
    prState.k13 = Number(slK13.value);
    prPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawPrecision();
  });
  slA.addEventListener('input', () => {
    prState.a = Number(slA.value);
    prPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawPrecision();
  });

  // =========================================================================
  // Stage 03 — MacKay's High-D Gaussian Soap Bubble (radius sqrt(D))
  // =========================================================================
  const sbCanvas = q<HTMLCanvasElement>('#canvas-mvn-bubble');
  const sbPresetBtns = qa<HTMLButtonElement>('.sb-preset');
  const btnSbReseed = q<HTMLButtonElement>('#btn-sb-reseed');
  const slSbD = q<HTMLInputElement>('#sl-sb-d');
  const valSbD = q<HTMLElement>('#val-sb-d');
  const sbReadout = q<HTMLElement>('#sb-readout');
  const sbEq = q<HTMLElement>('#sb-eq');

  const SB_DOTS = 360;
  const SB_MAX_D = 200;
  let sbSeed = 20263;
  let sbD = 50;
  let sbAngles: number[] = [];
  let sbCumR2: Float64Array = new Float64Array(SB_DOTS * SB_MAX_D);

  function rebuildSoapSamples() {
    const rng = createSeededRng(sbSeed);
    sbAngles = [];
    sbCumR2 = new Float64Array(SB_DOTS * SB_MAX_D);
    for (let i = 0; i < SB_DOTS; i++) {
      sbAngles.push(rng() * Math.PI * 2);
      let acc = 0;
      const base = i * SB_MAX_D;
      for (let d = 0; d < SB_MAX_D; d++) {
        const z = standardNormalSample(rng);
        acc += z * z;
        sbCumR2[base + d] = acc;
      }
    }
  }
  rebuildSoapSamples();

  function drawBubble() {
    const rectW = Math.max(260, Math.floor(sbCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 545 : 340;
    syncCanvasHeight(sbCanvas, cssH);
    const { ctx, w, h } = fitCanvas(sbCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const d = sbD;
    const rRms = Math.sqrt(d);
    const rMode = d >= 1 ? Math.sqrt(d - 1) : 0;
    const rMean = Math.SQRT2 * Math.exp(logGamma((d + 1) / 2) - logGamma(d / 2));
    const rSd = Math.sqrt(Math.max(1e-6, d - rMean * rMean));
    const rMax = Math.max(4.5, rRms + 3.6);
    const pHalf = chiCdf(rRms / 2, d);
    const pBand = chiCdf(rRms + 1, d) - chiCdf(Math.max(0, rRms - 1), d);

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 38 : 38;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 238 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 60 };
    const rBox = stacked
      ? { x: padL + 22, y: lBox.y + lBox.h + gap, w: w - padL - padR - 28, h: 214 }
      : { x: lBox.x + lBox.w + gap + 8, y: 34, w: w - (lBox.x + lBox.w + gap + 8) - padR, h: h - 60 };

    // Left panel: Polar radial projection
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Polar Radial View (radius = ‖x‖)', lBox.x, lBox.y - 10);

    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    const maxPxR = Math.min(lBox.w, lBox.h) * 0.44;
    const pxOf = (r: number) => (r / rMax) * maxPxR;

    const hlVol = activeHl === 'shell-volume';
    const hlPdf = activeHl === 'point-density';
    const hlThick = activeHl === 'shell-thickness';
    const dimSb = hlVol || hlPdf || hlThick;

    // Band annulus [sqrt(D)-1, sqrt(D)+1]
    const rIn = Math.max(0, rRms - 1);
    const rOut = rRms + 1;
    ctx.beginPath();
    ctx.arc(cx, cy, pxOf(rOut), 0, Math.PI * 2);
    if (rIn > 0) ctx.arc(cx, cy, pxOf(rIn), 0, Math.PI * 2, true);
    ctx.fillStyle = rgba(T.teal, hlThick ? 0.3 : dimSb ? 0.05 : 0.14);
    ctx.fill();
    if (hlThick) {
      ctx.strokeStyle = rgba(T.teal, 0.85);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, pxOf(rOut), 0, Math.PI * 2);
      ctx.stroke();
      if (rIn > 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, pxOf(rIn), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Inner half-radius warning ring
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.crimson, dimSb ? 0.2 : 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, pxOf(rRms / 2), 0, Math.PI * 2);
    ctx.stroke();

    // sqrt(D) ring
    ctx.setLineDash([]);
    if (hlVol) {
      ctx.strokeStyle = rgba(T.amber, 0.3);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, pxOf(rRms), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlVol ? 1 : dimSb ? 0.3 : 0.95);
    ctx.lineWidth = hlVol ? 3 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, pxOf(rRms), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Origin peak dot
    if (hlPdf) {
      ctx.fillStyle = rgba(T.blue, 0.25);
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.blue, 0.46);
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.blue, hlPdf ? 1 : dimSb ? 0.35 : 0.85);
    ctx.beginPath();
    ctx.arc(cx, cy, hlPdf ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (hlPdf) {
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Samples
    ctx.fillStyle = rgba(T.teal, hlThick ? 0.8 : dimSb ? 0.26 : 0.62);
    for (let i = 0; i < SB_DOTS; i++) {
      const r = Math.sqrt(sbCumR2[i * SB_MAX_D + (d - 1)]);
      if (r > rMax) continue;
      const pr = pxOf(r);
      const px = cx + Math.cos(sbAngles[i]) * pr;
      const py = cy + Math.sin(sbAngles[i]) * pr;
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = rgba(T.amber, hlVol ? 1 : dimSb ? 0.38 : 0.98);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`√D = ${rRms.toFixed(2)}`, cx, lBox.y + lBox.h - 10);
    ctx.fillStyle = rgba(T.blue, hlPdf ? 1 : dimSb ? 0.38 : 0.95);
    ctx.fillText('peak r=0', cx, cy - (hlPdf ? 18 : 8));
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    const pHint = 'radius = ‖x‖, angle random';
    const phW = ctx.measureText(pHint).width + 10;
    ctx.fillStyle = rgba(T.bg, 0.85);
    ctx.fillRect(lBox.x + 6, lBox.y + 6, phW, 18);
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(pHint, lBox.x + 11, lBox.y + 18);

    // Right panel: normalized p(x), r^(D-1), and p_R(r)
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Normalized Factors vs. Radius r', rBox.x, rBox.y - 10);

    const baseR = rBox.y + rBox.h - 24;
    const plotH = rBox.h - 40;
    const toRX = (r: number) => rBox.x + (r / rMax) * rBox.w;
    const toRY = (val: number) => baseR - val * plotH;

    // Band shading [sqrt(D)-1, sqrt(D)+1]
    ctx.fillStyle = rgba(T.teal, hlThick ? 0.28 : dimSb ? 0.05 : 0.14);
    ctx.fillRect(toRX(rIn), rBox.y + 8, toRX(Math.min(rMax, rOut)) - toRX(rIn), baseR - (rBox.y + 8));
    if (hlThick) {
      ctx.strokeStyle = rgba(T.teal, 0.72);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(toRX(rIn), rBox.y + 8);
      ctx.lineTo(toRX(rIn), baseR);
      if (rOut <= rMax) {
        ctx.moveTo(toRX(rOut), rBox.y + 8);
        ctx.lineTo(toRX(rOut), baseR);
      }
      ctx.stroke();
    }

    // Peak chiPdf for normalization
    const peakChi = Math.max(chiPdf(rMode, d), chiPdf(0.05, d), 1e-6);
    // Plot volume factor normalized to 1 at rMax
    ctx.beginPath();
    ctx.moveTo(toRX(0), baseR);
    for (let i = 0; i <= 120; i++) {
      const r = (i / 120) * rMax;
      const v = d === 1 ? 1 : Math.pow(Math.max(r / rMax, 0), d - 1);
      ctx.lineTo(toRX(r), toRY(clamp(v, 0, 1)));
    }
    if (hlVol) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 8.5;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlVol ? 1 : dimSb ? 0.25 : 0.85);
    ctx.lineWidth = hlVol ? 3.2 : 1.8;
    ctx.stroke();

    // Pointwise density e^{-r^2/2}
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    for (let i = 1; i <= 120; i++) {
      const r = (i / 120) * rMax;
      ctx.lineTo(toRX(r), toRY(Math.exp(-0.5 * r * r)));
    }
    if (hlPdf) {
      ctx.strokeStyle = rgba(T.blue, 0.26);
      ctx.lineWidth = 8.5;
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, hlPdf ? 1 : dimSb ? 0.25 : 0.95);
    ctx.lineWidth = hlPdf ? 3.2 : 2;
    ctx.stroke();
    ctx.setLineDash([]);
    if (hlPdf) {
      ctx.fillStyle = rgba(T.blue, 1);
      ctx.beginPath();
      ctx.arc(toRX(0), toRY(1), 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Radial mass p_R(r)
    ctx.beginPath();
    ctx.moveTo(toRX(0), baseR);
    for (let i = 0; i <= 160; i++) {
      const r = (i / 160) * rMax;
      ctx.lineTo(toRX(r), toRY(clamp(chiPdf(r, d) / peakChi, 0, 1)));
    }
    ctx.lineTo(toRX(rMax), baseR);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlThick ? 0.36 : dimSb ? 0.07 : 0.25);
    ctx.fill();
    if (hlThick) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlThick ? 1 : dimSb ? 0.32 : 0.98);
    ctx.lineWidth = hlThick ? 3.2 : 2.4;
    ctx.stroke();

    if (hlThick) {
      // ±SD(R) horizontal width indicator across the bell
      const wy = toRY(0.61);
      const xLo = toRX(Math.max(0, rMean - rSd));
      const xHi = toRX(Math.min(rMax, rMean + rSd));
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(xLo, wy);
      ctx.lineTo(xHi, wy);
      ctx.moveTo(xLo, wy - 5);
      ctx.lineTo(xLo, wy + 5);
      ctx.moveTo(xHi, wy - 5);
      ctx.lineTo(xHi, wy + 5);
      ctx.stroke();
    }

    // Axis ticks right
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const step = rMax > 12 ? 5 : rMax > 7 ? 2 : 1;
    for (let t = 0; t <= Math.floor(rMax); t += step) {
      ctx.fillText(`${t}`, toRX(t), baseR + 14);
    }
    ctx.textAlign = 'right';
    ctx.fillText('r', rBox.x + rBox.w - 6, baseR + 14);

    // Inline annotations with subtle backdrop for crisp legibility over curves
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const halfText = pHalf < 0.0001 ? pHalf.toExponential(1) : `${(pHalf * 100).toFixed(2)}%`;
    const tag1 = `±1 shell: ${(pBand * 100).toFixed(1)}%`;
    const tag2 = `r < √D/2: ${halfText}`;
    const tagW = Math.max(ctx.measureText(tag1).width, ctx.measureText(tag2).width) + 12;
    ctx.fillStyle = rgba(T.bg, 0.86);
    ctx.fillRect(rBox.x + 6, rBox.y + 6, tagW, 34);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText(tag1, rBox.x + 12, rBox.y + 19);
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.fillText(tag2, rBox.x + 12, rBox.y + 34);

    // Peak callout at rMode
    const pkX = toRX(rMode);
    const pkY = toRY(1);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(pkX, pkY, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    const pkLabel = 'density × volume peak';
    const alignRight = pkX > rBox.x + rBox.w * 0.56;
    const pkW = ctx.measureText(pkLabel).width + 8;
    const lblX = alignRight ? pkX - pkW - 5 : pkX + 5;
    ctx.fillStyle = rgba(T.bg, 0.84);
    ctx.fillRect(lblX, pkY + 2, pkW, 15);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.textAlign = 'left';
    ctx.fillText(pkLabel, lblX + 4, pkY + 13);

    valSbD.textContent = `D = ${d}`;
    const relSd = ((rSd / rRms) * 100).toFixed(1);
    const halfFmt = pHalf < 0.001 ? pHalf.toExponential(1) : `${(pHalf * 100).toFixed(1)}%`;
    sbReadout.textContent = `√D=${rRms.toFixed(2)} · mode=${rMode.toFixed(2)} · SD(R)=${rSd.toFixed(3)} (${relSd}%) · P(r<√D/2)=${halfFmt}`;
    const logRatio = -0.5 * d;
    sbEq.innerHTML = renderInlineMath(
      `D = ${d}:\\quad \\hl{shell-volume}{amber}{r_{\\mathrm{rms}} = \\sqrt{${d}} \\approx ${rRms.toFixed(2)}}, \\quad \\hl{shell-thickness}{teal}{\\mathrm{SD}(R) \\approx ${rSd.toFixed(3)}}, \\quad \\hl{point-density}{blue}{\\frac{p(\\sqrt{D})}{p(\\mathbf{0})} = e^{${logRatio.toFixed(1)}}}`,
    );
  }

  sbPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sbPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      sbD = Number(btn.dataset.d);
      slSbD.value = String(sbD);
      drawBubble();
    });
  });
  btnSbReseed.addEventListener('click', () => {
    sbSeed += 17;
    rebuildSoapSamples();
    drawBubble();
  });
  slSbD.addEventListener('input', () => {
    sbD = Number(slSbD.value);
    sbPresetBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.d) === sbD ? 'true' : 'false'));
    drawBubble();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-mvn-marg').style.background = rgba(T.blue, 0.85);
    q('#sw-mvn-cond').style.background = rgba(T.teal, 0.88);
    q('#sw-mvn-line').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-pr-marg').style.background = rgba(T.amber, 0.88);
    q('#sw-pr-cond').style.background = rgba(T.teal, 0.92);
    q('#sw-pr-zero').style.background = rgba(T.teal, 0.35);
    q('#sw-sb-mass').style.background = rgba(T.teal, 0.85);
    q('#sw-sb-pdf').style.borderColor = rgba(T.blue, 0.95);
    q('#sw-sb-vol').style.background = rgba(T.amber, 0.88);
  }

  function redrawAll() {
    syncSwatches();
    drawSlice();
    drawPrecision();
    drawBubble();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawSlice();
    drawPrecision();
    drawBubble();
  });
  let lastW = Math.max(260, Math.floor(sliceCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([sliceCanvas, prCanvas, sbCanvas], () => {
    const nextW = Math.max(260, Math.floor(sliceCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    sliceCanvas.removeEventListener('pointerdown', onSliceDown);
    sliceCanvas.removeEventListener('pointermove', onSliceMove);
    sliceCanvas.removeEventListener('pointerup', onSliceUp);
    sliceCanvas.removeEventListener('pointercancel', onSliceUp);
    prCanvas.removeEventListener('pointerdown', onPrDown);
    prCanvas.removeEventListener('pointermove', onPrMove);
    prCanvas.removeEventListener('pointerup', onPrUp);
    prCanvas.removeEventListener('pointercancel', onPrUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
