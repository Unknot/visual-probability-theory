import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, createLogFactorialTable, normalPdf } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function softplus(x: number): number {
  return x > 0 ? x + Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x));
}

function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const e = Math.exp(x);
  return e / (1 + e);
}

function logCosh(x: number): number {
  const ax = Math.abs(x);
  return ax + Math.log1p(Math.exp(-2 * ax)) - Math.LN2;
}

/** Lanczos log-Gamma approximation accurate to ~1e-13 for z > 0. */
function logGamma(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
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

function studentTPdf(x: number, nu: number, sigma = 1): number {
  const u = x / sigma;
  const logC = logGamma(0.5 * (nu + 1)) - logGamma(0.5 * nu) - 0.5 * Math.log(nu * Math.PI) - Math.log(sigma);
  return Math.exp(logC - 0.5 * (nu + 1) * Math.log1p((u * u) / nu));
}

function gammaPdf(x: number, k: number, rate: number): number {
  if (x <= 0) return 0;
  return Math.exp(k * Math.log(rate) - logGamma(k) + (k - 1) * Math.log(x) - rate * x);
}

function cauchyPdf(x: number, x0: number, gamma: number): number {
  const u = (x - x0) / gamma;
  return 1 / (Math.PI * gamma * (1 + u * u));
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

function drawPanelFrame(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  title: string,
  T: ReturnType<typeof getThemeColors>,
): void {
  ctx.fillStyle = rgba(T.surface, 0.55);
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = rgba(T.border, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.fillStyle = rgba(T.muted, 1);
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, box.x, box.y - 10);
}

/** Ordinary least-squares fit of a basis function vector (linear or quadratic). */
function fitOls(xs: number[], ys: number[], basis: (x: number) => number[]): number[] {
  const m = basis(0).length;
  const A: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
  const b: number[] = new Array(m).fill(0);
  for (let i = 0; i < xs.length; i++) {
    const phi = basis(xs[i]);
    for (let r = 0; r < m; r++) {
      b[r] += phi[r] * ys[i];
      for (let c = 0; c < m; c++) A[r][c] += phi[r] * phi[c];
    }
  }
  for (let r = 0; r < m; r++) A[r][r] += 1e-9;
  // Gaussian elimination with partial pivoting
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    }
    [A[col], A[piv]] = [A[piv], A[col]];
    [b[col], b[piv]] = [b[piv], b[col]];
    const diag = A[col][col] || 1e-12;
    for (let r = col + 1; r < m; r++) {
      const f = A[r][col] / diag;
      b[r] -= f * b[col];
      for (let c = col; c < m; c++) A[r][c] -= f * A[col][c];
    }
  }
  const w = new Array(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let s = b[r];
    for (let c = r + 1; c < m; c++) s -= A[r][c] * w[c];
    w[r] = s / (A[r][r] || 1e-12);
  }
  return w;
}

const LOG_FACT = createLogFactorialTable(24);

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'ef-q1':
    'Differentiating the log-partition function twice yields $A\'\'(\\eta) = \\mathrm{Var}(T(X)) \\ge 0$ everywhere on the natural parameter space $\\Omega$. Non-negative second derivative guarantees global convexity—and equals the Fisher information $\\mathcal{I}(\\eta)$.',
  'ef-q2':
    'Under a uniform or flat Lebesgue base measure, substituting $\\log p^*(x) = \\eta^\\top T(x) - A(\\eta)$ into $D_{\\mathrm{KL}}(q \\parallel p^*)$ cancels the linear term whenever $\\mathbb{E}_q[T(X)] = \\mathbb{E}_{p^*}[T(X)]$, leaving $H(p^*) - H(q) = D_{\\mathrm{KL}}(q \\parallel p^*) \\ge 0$.',
  'ef-q3':
    'For $\\mathrm{Uniform}[0, \\theta]$, the density $\\theta^{-1}\\mathbf{1}_{0 \\le x \\le \\theta}$ couples $\\theta$ and $x$ inside the moving indicator boundary, so it cannot factor into $h(x)\\exp(\\eta T(x) - A(\\eta))$ with fixed support.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'log-partition': {
    label: 'Log-Partition Normalizer',
    tip: 'Absorbs the tilt integral so probabilities sum to 1; leaving the natural domain $\\Omega$—like $\\eta \\ge 0$ for Exponential—blows $A(\\eta)$ to $+\\infty$.',
    color: 'blue',
  },
  'mean-slope': {
    label: 'Mean as Tangent Slope',
    tip: 'Differentiating $A(\\eta)$ pulls out the exact tilted mean $\\mathbb{E}[T(X)]$, turning every nudge of $\\eta$ into the rise-over-run slope on the curve.',
    color: 'amber',
  },
  'fisher-curvature': {
    label: 'Curvature & Fisher Information',
    tip: 'Since $A\'\'(\\eta) = \\mathrm{Var}(T(X)) \\ge 0$, the log-partition stays convex—and steeper upward bend means data pins down $\\eta$ with sharper Fisher precision.',
    color: 'crimson',
  },
  'maxent-ceiling': {
    label: 'MaxEnt Boltzmann Ceiling',
    tip: 'Maximizing entropy under fixed $\\mathbb{E}_q[T(X)] = c$ forces the solution into $\\exp(\\eta^\\top T(x))$, where $\\eta$ acts as the constraint Lagrange multiplier.',
    color: 'blue',
  },
  'kl-entropy-tax': {
    label: 'Pythagorean Entropy Tax',
    tip: 'Any moment-matched departure from $p^*$ drops entropy by exactly $D_{\\mathrm{KL}}(q \\parallel p^*) \\ge 0$; non-flat base measures replace entropy with relative entropy.',
    color: 'crimson',
  },
  'canonical-inv-link': {
    label: 'Canonical Inverse Link',
    tip: 'Choosing $g^{-1}(\\eta) = A\'(\\eta)$ maps any real tilt $\\eta = b + wx$ into valid means and keeps every canonical GLM loss globally convex.',
    color: 'teal',
  },
  'log-ratio-test': {
    label: 'Log-Ratio Factorization Test',
    tip: 'Inside an exponential family, log-ratios stay strictly linear in $T(x)$ on fixed support; moving cliffs or curved tails instantly expose non-members.',
    color: 'crimson',
  },
};

type EfFamily = 'bernoulli' | 'poisson' | 'normal' | 'exponential';
type MaxEntMode = 'die' | 'gaussian' | 'exponential';
type GlmFamily = 'bernoulli' | 'poisson' | 'normal';
type CounterKind = 'uniform' | 'studentt' | 'cauchy' | 'mixture';

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — The Exponential Tilting Dial & Convex Log-Partition A(eta)
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-ef-tilt');
  const s1PresetBtns = qa<HTMLButtonElement>('.ef1-preset');
  const s1ActBtns = qa<HTMLButtonElement>('.ef1-act');
  const btnEf1Play = q<HTMLButtonElement>('#btn-ef1-play');
  const slEf1Eta = q<HTMLInputElement>('#sl-ef1-eta');
  const valEf1Eta = q<HTMLElement>('#val-ef1-eta');
  const ef1Readout = q<HTMLElement>('#ef1-readout');
  const ef1Eq = q<HTMLElement>('#ef1-eq');

  interface FamilySpec {
    label: string;
    discrete: boolean;
    minEta: number;
    maxEta: number;
    step: number;
    defaultEta: number;
    neutralEta: number;
    A: (eta: number) => number;
    d1: (eta: number) => number;
    d2: (eta: number) => number;
    natText: (eta: number) => string;
    formulaHint: string;
    domainNote: string;
    xMin: number;
    xMax: number;
    yMax: number;
    pmfOrPdf: (x: number, eta: number) => number;
  }

  const FAMILIES: Record<EfFamily, FamilySpec> = {
    bernoulli: {
      label: 'Bernoulli',
      discrete: true,
      minEta: -3.5,
      maxEta: 3.5,
      step: 0.05,
      defaultEta: 1.0,
      neutralEta: 0.0,
      A: (e) => softplus(e),
      d1: (e) => sigmoid(e),
      d2: (e) => {
        const p = sigmoid(e);
        return p * (1 - p);
      },
      natText: (e) => `p = ${sigmoid(e).toFixed(3)}`,
      formulaHint: 'A(\\eta) = \\log(1 + e^{\\eta})',
      domainNote: 'h(x)=1, T(x)=x, Ω=ℝ',
      xMin: 0,
      xMax: 1,
      yMax: 1.08,
      pmfOrPdf: (x, e) => (x === 1 ? sigmoid(e) : 1 - sigmoid(e)),
    },
    poisson: {
      label: 'Poisson',
      discrete: true,
      minEta: -1.2,
      maxEta: 2.0,
      step: 0.05,
      defaultEta: 0.8,
      neutralEta: 0.0,
      A: (e) => Math.exp(e),
      d1: (e) => Math.exp(e),
      d2: (e) => Math.exp(e),
      natText: (e) => `λ = ${Math.exp(e).toFixed(3)}`,
      formulaHint: 'A(\\eta) = e^{\\eta}',
      domainNote: 'h(x)=1/x!, η=log λ, Ω=ℝ',
      xMin: 0,
      xMax: 15,
      yMax: 0.78,
      pmfOrPdf: (k, e) => Math.exp(k * e - Math.exp(e) - LOG_FACT[k]),
    },
    normal: {
      label: 'Normal (σ=1)',
      discrete: false,
      minEta: -2.5,
      maxEta: 2.5,
      step: 0.05,
      defaultEta: 1.0,
      neutralEta: 0.0,
      A: (e) => 0.5 * e * e,
      d1: (e) => e,
      d2: () => 1.0,
      natText: (e) => `μ = ${e.toFixed(2)}`,
      formulaHint: 'A(\\eta) = \\tfrac{1}{2}\\eta^2',
      domainNote: 'η=μ, T(x)=x, σ=1 fixed',
      xMin: -4.8,
      xMax: 4.8,
      yMax: 0.48,
      pmfOrPdf: (x, e) => normalPdf(x, e, 1.0),
    },
    exponential: {
      label: 'Exponential',
      discrete: false,
      minEta: -3.0,
      maxEta: -0.35,
      step: 0.05,
      defaultEta: -1.5,
      neutralEta: -1.0,
      A: (e) => -Math.log(-e),
      d1: (e) => -1 / e,
      d2: (e) => 1 / (e * e),
      natText: (e) => `λ = ${(-e).toFixed(2)}`,
      formulaHint: 'A(\\eta) = -\\log(-\\eta)',
      domainNote: 'η=−λ < 0 strictly! T(x)=x',
      xMin: 0,
      xMax: 7.0,
      yMax: 3.1,
      pmfOrPdf: (x, e) => (x < 0 ? 0 : -e * Math.exp(e * x)),
    },
  };

  let s1Family: EfFamily = 'bernoulli';
  let s1Eta = FAMILIES.bernoulli.defaultEta;
  let s1Raf: number | null = null;
  let s1LastTick = 0;
  let s1SweepDir = 1;

  function syncS1Slider() {
    const f = FAMILIES[s1Family];
    slEf1Eta.min = f.minEta.toString();
    slEf1Eta.max = f.maxEta.toString();
    slEf1Eta.step = f.step.toString();
    slEf1Eta.value = s1Eta.toFixed(2);
    valEf1Eta.textContent = s1Eta.toFixed(2);
  }

  function stopS1Sweep() {
    if (s1Raf !== null) {
      cancelAnimationFrame(s1Raf);
      s1Raf = null;
    }
    btnEf1Play.setAttribute('aria-pressed', 'false');
    btnEf1Play.textContent = 'Sweep';
  }

  function drawTiltLever(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    normTilt: number,
    T_: ReturnType<typeof getThemeColors>,
    highlight = false,
  ) {
    const angle = clamp(-normTilt * 0.42, -0.45, 0.45);
    ctx.save();
    ctx.translate(cx, cy);
    // Fulcrum triangle
    ctx.fillStyle = rgba(T_.muted, 0.65);
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-7, 13);
    ctx.lineTo(7, 13);
    ctx.closePath();
    ctx.fill();
    // Tilting beam
    ctx.rotate(angle);
    if (highlight) {
      ctx.strokeStyle = rgba(T_.amber, 0.28);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T_.amber, highlight ? 1 : 0.95);
    ctx.lineWidth = highlight ? 3.8 : 3;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();
    ctx.fillStyle = rgba(T_.teal, 1);
    ctx.beginPath();
    ctx.arc(-20, 0, highlight ? 3.8 : 3.2, 0, Math.PI * 2);
    ctx.arc(20, 0, highlight ? 3.8 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTilt() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const fam = FAMILIES[s1Family];
    const AVal = fam.A(s1Eta);
    const mean = fam.d1(s1Eta);
    const variance = fam.d2(s1Eta);
    const sd = Math.sqrt(Math.max(0, variance));

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 40 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    drawPanelFrame(ctx, lBox, `${fam.label}: Tilted p(x | η) vs. Reference`, T);
    drawPanelFrame(ctx, rBox, 'Convex Log-Partition Curve A(η)', T);

    // ---------------------------------------------------------
    // Left Panel: Reference + Tilted distribution + mean/SD
    // ---------------------------------------------------------
    const baseY = lBox.y + lBox.h - 28;
    const plotH = lBox.h - 62;
    const plotL = lBox.x + 34;
    const plotR = lBox.x + lBox.w - 16;
    const plotW = plotR - plotL;

    // Horizontal axis
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotL, baseY);
    ctx.lineTo(plotR, baseY);
    ctx.stroke();

    const yMaxDyn =
      s1Family === 'exponential'
        ? Math.max(1.2, -s1Eta * 1.12)
        : s1Family === 'poisson'
          ? Math.max(0.45, Math.min(0.85, fam.pmfOrPdf(Math.round(mean), s1Eta) * 1.25))
          : fam.yMax;
    const toLY = (v: number) => baseY - clamp(v / yMaxDyn, 0, 1.05) * plotH;

    let meanPx = plotL;
    let sdLoPx = plotL;
    let sdHiPx = plotR;

    if (s1Family === 'bernoulli') {
      const bw = Math.min(72, plotW * 0.25);
      const cx0 = plotL + plotW * 0.28;
      const cx1 = plotL + plotW * 0.72;
      const cxs = [cx0, cx1];
      const pRef = [0.5, 0.5];
      const pNow = [1 - mean, mean];
      for (let i = 0; i < 2; i++) {
        // Dashed reference
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = rgba(T.subtle, 0.85);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cxs[i] - bw / 2, toLY(pRef[i]), bw, baseY - toLY(pRef[i]));
        ctx.setLineDash([]);
        // Solid tilted bar
        const yTop = toLY(pNow[i]);
        ctx.fillStyle = rgba(T.teal, 0.72);
        ctx.fillRect(cxs[i] - bw / 2 + 2, yTop, bw - 4, baseY - yTop);
        ctx.strokeStyle = rgba(T.teal, 1);
        ctx.lineWidth = 1.8;
        ctx.strokeRect(cxs[i] - bw / 2 + 2, yTop, bw - 4, baseY - yTop);
        // Labels
        ctx.fillStyle = rgba(T.fg, 0.95);
        ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pNow[i].toFixed(3), cxs[i], Math.max(lBox.y + 42, yTop - 6));
        ctx.fillStyle = rgba(T.subtle, 1);
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        ctx.fillText(`x = ${i}`, cxs[i], baseY + 16);
      }
      meanPx = cx0 + mean * (cx1 - cx0);
      sdLoPx = cx0 + clamp(mean - sd, 0, 1) * (cx1 - cx0);
      sdHiPx = cx0 + clamp(mean + sd, 0, 1) * (cx1 - cx0);
    } else if (s1Family === 'poisson') {
      const nK = 16;
      const stepX = plotW / nK;
      const bw = Math.max(6, stepX * 0.68);
      const toPX = (k: number) => plotL + (k + 0.5) * stepX;
      for (let k = 0; k < nK; k++) {
        const p0 = fam.pmfOrPdf(k, fam.neutralEta);
        const p1 = fam.pmfOrPdf(k, s1Eta);
        const cx = toPX(k);
        const y0 = toLY(p0);
        const y1 = toLY(p1);
        ctx.fillStyle = rgba(T.teal, 0.68);
        ctx.fillRect(cx - bw / 2, y1, bw, baseY - y1);
        ctx.strokeStyle = rgba(T.teal, 0.95);
        ctx.lineWidth = 1.1;
        ctx.strokeRect(cx - bw / 2, y1, bw, baseY - y1);
        // Reference top cap tick
        ctx.strokeStyle = rgba(T.subtle, 0.9);
        ctx.setLineDash([2, 2]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx - bw / 2 - 1, y0);
        ctx.lineTo(cx + bw / 2 + 1, y0);
        ctx.stroke();
        ctx.setLineDash([]);
        if (k % 3 === 0 || k === nK - 1) {
          ctx.fillStyle = rgba(T.subtle, 1);
          ctx.font = '11px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${k}`, cx, baseY + 16);
        }
      }
      meanPx = clamp(toPX(mean), plotL, plotR);
      sdLoPx = clamp(toPX(mean - sd), plotL, plotR);
      sdHiPx = clamp(toPX(mean + sd), plotL, plotR);
    } else {
      const toLX = (x: number) => plotL + ((x - fam.xMin) / (fam.xMax - fam.xMin)) * plotW;
      const samples = 160;
      // Reference curve
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.subtle, 0.88);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const x = fam.xMin + (i / samples) * (fam.xMax - fam.xMin);
        const y = toLY(fam.pmfOrPdf(x, fam.neutralEta));
        if (i === 0) ctx.moveTo(toLX(x), y);
        else ctx.lineTo(toLX(x), y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Tilted filled density
      ctx.beginPath();
      ctx.moveTo(toLX(fam.xMin), baseY);
      for (let i = 0; i <= samples; i++) {
        const x = fam.xMin + (i / samples) * (fam.xMax - fam.xMin);
        ctx.lineTo(toLX(x), toLY(fam.pmfOrPdf(x, s1Eta)));
      }
      ctx.lineTo(toLX(fam.xMax), baseY);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, 0.34);
      ctx.fill();

      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const x = fam.xMin + (i / samples) * (fam.xMax - fam.xMin);
        const y = toLY(fam.pmfOrPdf(x, s1Eta));
        if (i === 0) ctx.moveTo(toLX(x), y);
        else ctx.lineTo(toLX(x), y);
      }
      ctx.stroke();

      // Axis ticks
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const ticks = s1Family === 'normal' ? [-4, -2, 0, 2, 4] : [0, 1, 2, 3, 4, 5, 6, 7];
      for (const tx of ticks) ctx.fillText(`${tx}`, toLX(tx), baseY + 16);

      meanPx = clamp(toLX(mean), plotL, plotR);
      sdLoPx = clamp(toLX(mean - sd), plotL, plotR);
      sdHiPx = clamp(toLX(mean + sd), plotL, plotR);
    }

    // Y axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const frac of [0, 0.5, 1]) {
      const yv = frac * yMaxDyn;
      ctx.fillText(yv >= 1 ? yv.toFixed(1) : yv.toFixed(2), plotL - 5, toLY(yv) + 4);
    }

    // Mean marker & ±1 SD bar
    const hlLogP = activeHl === 'log-partition';
    const hlSlope = activeHl === 'mean-slope';
    const hlCurv = activeHl === 'fisher-curvature';

    ctx.save();
    if (hlSlope) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(meanPx, baseY);
      ctx.lineTo(meanPx, lBox.y + 42);
      ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.amber, hlSlope ? 1 : hlLogP || hlCurv ? 0.36 : 0.95);
    ctx.lineWidth = hlSlope ? 3.0 : 2;
    ctx.beginPath();
    ctx.moveTo(meanPx, baseY);
    ctx.lineTo(meanPx, lBox.y + 42);
    ctx.stroke();
    ctx.setLineDash([]);
    // ±1 SD bracket
    const brY = baseY - 12;
    if (hlCurv) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sdLoPx, brY);
      ctx.lineTo(sdHiPx, brY);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, hlCurv ? 1 : hlLogP || hlSlope ? 0.34 : 0.95);
    ctx.lineWidth = hlCurv ? 3.8 : 2.6;
    ctx.beginPath();
    ctx.moveTo(sdLoPx, brY);
    ctx.lineTo(sdHiPx, brY);
    ctx.moveTo(sdLoPx, brY - (hlCurv ? 6 : 4));
    ctx.lineTo(sdLoPx, brY + (hlCurv ? 6 : 4));
    ctx.moveTo(sdHiPx, brY - (hlCurv ? 6 : 4));
    ctx.lineTo(sdHiPx, brY + (hlCurv ? 6 : 4));
    ctx.stroke();
    if (hlSlope) {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(meanPx, brY, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlLogP || hlCurv ? 0.42 : 1);
    ctx.beginPath();
    ctx.arc(meanPx, brY, hlSlope ? 5.8 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Tilting lever icon & status pill
    const normTilt =
      (s1Eta - fam.neutralEta) / Math.max(0.5, Math.max(Math.abs(fam.maxEta - fam.neutralEta), Math.abs(fam.minEta - fam.neutralEta)));
    drawTiltLever(ctx, lBox.x + 34, lBox.y + 20, normTilt, T, hlSlope);
    drawTextPill(
      ctx,
      [
        { text: `${fam.natText(s1Eta)} · E[T]=${mean.toFixed(2)}`, color: rgba(T.amber, 0.98) },
        { text: `Var(T)=${variance.toFixed(3)} · ${fam.domainNote}`, color: rgba(T.muted, 1) },
      ],
      lBox.x + lBox.w - 8,
      lBox.y + 7,
      rgba(T.bg, 0.88),
      'right',
    );

    // ---------------------------------------------------------
    // Right Panel: Strictly convex log-partition curve A(eta)
    // ---------------------------------------------------------
    const rPlotL = rBox.x + 40;
    const rPlotR = rBox.x + rBox.w - 16;
    const rBaseY = rBox.y + rBox.h - 28;
    const rTopY = rBox.y + 44;
    const rPlotW = rPlotR - rPlotL;
    const rPlotH = rBaseY - rTopY;

    let aMin = Infinity;
    let aMax = -Infinity;
    const curvePts: Array<[number, number]> = [];
    for (let i = 0; i <= 120; i++) {
      const e = fam.minEta + (i / 120) * (fam.maxEta - fam.minEta);
      const a = fam.A(e);
      curvePts.push([e, a]);
      if (a < aMin) aMin = a;
      if (a > aMax) aMax = a;
    }
    const aPad = Math.max(0.25, (aMax - aMin) * 0.14);
    aMin -= aPad * 0.6;
    aMax += aPad;

    const toRX = (e: number) => rPlotL + ((e - fam.minEta) / (fam.maxEta - fam.minEta)) * rPlotW;
    const toRY = (a: number) => rBaseY - ((a - aMin) / (aMax - aMin)) * rPlotH;

    // Subtle horizontal grid
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = rTopY + (i / 3) * rPlotH;
      ctx.beginPath();
      ctx.moveTo(rPlotL, y);
      ctx.lineTo(rPlotR, y);
      ctx.stroke();
      const av = aMax - (i / 3) * (aMax - aMin);
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(av.toFixed(1), rPlotL - 6, y + 4);
    }

    // Forbidden boundary indicator for Exponential (eta >= 0)
    if (s1Family === 'exponential') {
      const xWall = toRX(fam.maxEta);
      ctx.fillStyle = rgba(T.crimson, 0.14);
      ctx.fillRect(xWall - 6, rTopY, rPlotR - xWall + 14, rPlotH);
      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('η→0⁻ blows up', rPlotR - 2, rTopY + 12);
    }

    // Vertical eta=0 guide when inside range
    if (fam.minEta < 0 && fam.maxEta > 0) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(toRX(0), rTopY);
      ctx.lineTo(toRX(0), rBaseY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Plot A(eta)
    ctx.save();
    ctx.beginPath();
    ctx.rect(rPlotL, rTopY - 4, rPlotW, rPlotH + 8);
    ctx.clip();

    if (hlLogP) {
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      curvePts.forEach(([e, a], i) => {
        if (i === 0) ctx.moveTo(toRX(e), toRY(a));
        else ctx.lineTo(toRX(e), toRY(a));
      });
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, hlLogP ? 1 : hlSlope || hlCurv ? 0.45 : 0.96);
    ctx.lineWidth = hlLogP ? 3.8 : 2.6;
    ctx.beginPath();
    curvePts.forEach(([e, a], i) => {
      if (i === 0) ctx.moveTo(toRX(e), toRY(a));
      else ctx.lineTo(toRX(e), toRY(a));
    });
    ctx.stroke();

    // Local second-order curvature parabola when fisher-curvature is active
    if (hlCurv) {
      const spanE = (fam.maxEta - fam.minEta) * 0.26;
      const traceOsc = () => {
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const de = -spanE + (2 * spanE * i) / 40;
          const e = s1Eta + de;
          const aOsc = AVal + mean * de + 0.5 * variance * de * de;
          if (i === 0) ctx.moveTo(toRX(e), toRY(aOsc));
          else ctx.lineTo(toRX(e), toRY(aOsc));
        }
      };
      ctx.strokeStyle = rgba(T.crimson, 0.24);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      traceOsc();
      ctx.stroke();
      ctx.strokeStyle = rgba(T.crimson, 0.98);
      ctx.lineWidth = 3.0;
      traceOsc();
      ctx.stroke();
    }

    // Tangent slope rise/run triangle
    const dEta = (fam.maxEta - fam.minEta) * 0.22;
    const eL = s1Eta - dEta;
    const eR = s1Eta + dEta;
    const aL = AVal - mean * dEta;
    const aR = AVal + mean * dEta;
    // Shaded rise/run wedge on right side if it fits, else left
    const wedgeRight = s1Eta + dEta * 0.85 <= fam.maxEta;
    const wSign = wedgeRight ? 1 : -1;
    const eW = s1Eta + wSign * dEta * 0.65;
    const aW = AVal + mean * (eW - s1Eta);
    ctx.fillStyle = rgba(T.amber, hlSlope ? 0.3 : hlLogP || hlCurv ? 0.08 : 0.16);
    ctx.beginPath();
    ctx.moveTo(toRX(s1Eta), toRY(AVal));
    ctx.lineTo(toRX(eW), toRY(AVal));
    ctx.lineTo(toRX(eW), toRY(aW));
    ctx.closePath();
    ctx.fill();
    if (hlSlope) {
      ctx.strokeStyle = rgba(T.amber, 0.72);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Tangent line
    if (hlSlope) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toRX(eL), toRY(aL));
      ctx.lineTo(toRX(eR), toRY(aR));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlSlope ? 1 : hlLogP || hlCurv ? 0.32 : 0.98);
    ctx.lineWidth = hlSlope ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(toRX(eL), toRY(aL));
    ctx.lineTo(toRX(eR), toRY(aR));
    ctx.stroke();

    // Drop guide to eta axis
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.crimson, hlCurv ? 0.96 : hlLogP || hlSlope ? 0.28 : 0.65);
    ctx.lineWidth = hlCurv ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(toRX(s1Eta), toRY(AVal));
    ctx.lineTo(toRX(s1Eta), rBaseY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active dot
    if (hlCurv) {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(s1Eta), toRY(AVal), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, hlLogP ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(toRX(s1Eta), toRY(AVal), hlCurv ? 6.8 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const ev = fam.minEta + (i / 4) * (fam.maxEta - fam.minEta);
      ctx.fillText(ev.toFixed(1), toRX(ev), rBaseY + 16);
    }
    ctx.fillText('η', rPlotR - 4, rBaseY + 25);

    drawTextPill(
      ctx,
      [
        { text: `slope A'(η) = E[T] = ${mean.toFixed(3)}`, color: rgba(T.amber, 0.98) },
        { text: `bend A''(η) = I(η) = ${variance.toFixed(3)}`, color: rgba(T.crimson, 0.96) },
      ],
      rBox.x + 8,
      rBox.y + 7,
      rgba(T.bg, 0.88),
    );

    valEf1Eta.textContent = s1Eta.toFixed(2);
    ef1Readout.textContent = `${fam.label} · η=${s1Eta.toFixed(2)} · A(η)=${AVal.toFixed(4)} · A'(η)=E[T]=${mean.toFixed(4)} · A''(η)=Var(T)=I(η)=${variance.toFixed(4)}`;
    ef1Eq.innerHTML = `<span>${renderTextWithMath(
      `$${fam.formulaHint}$, $\\;\\hl{log-partition}{blue}{A(${s1Eta.toFixed(2)}) = ${AVal.toFixed(3)}}$, $\\;\\hl{mean-slope}{amber}{A'(\\eta) = ${mean.toFixed(3)}}$, $\\;\\hl{fisher-curvature}{crimson}{A''(\\eta) = \\mathcal{I}(\\eta) = ${variance.toFixed(3)}}$`,
    )}</span>`;
  }

  function startS1Sweep() {
    if (prefersReducedMotion()) {
      const f = FAMILIES[s1Family];
      s1Eta = s1Eta < (f.minEta + f.maxEta) * 0.5 ? f.maxEta * 0.75 + f.minEta * 0.25 : f.minEta * 0.75 + f.maxEta * 0.25;
      syncS1Slider();
      drawTilt();
      return;
    }
    btnEf1Play.setAttribute('aria-pressed', 'true');
    btnEf1Play.textContent = 'Pause';
    s1LastTick = performance.now();
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - s1LastTick) / 1000));
      s1LastTick = now;
      const f = FAMILIES[s1Family];
      const span = f.maxEta - f.minEta;
      s1Eta += s1SweepDir * dt * span * 0.34;
      if (s1Eta >= f.maxEta) {
        s1Eta = f.maxEta;
        s1SweepDir = -1;
      } else if (s1Eta <= f.minEta) {
        s1Eta = f.minEta;
        s1SweepDir = 1;
      }
      syncS1Slider();
      drawTilt();
      s1Raf = requestAnimationFrame(tick);
    };
    s1Raf = requestAnimationFrame(tick);
  }

  s1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Sweep();
      s1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Family = (btn.dataset.family as EfFamily) ?? 'bernoulli';
      s1Eta = FAMILIES[s1Family].defaultEta;
      syncS1Slider();
      drawTilt();
    });
  });

  s1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Sweep();
      const act = btn.dataset.act;
      const f = FAMILIES[s1Family];
      s1Eta = act === 'zero' ? f.neutralEta : f.defaultEta;
      syncS1Slider();
      drawTilt();
    });
  });

  btnEf1Play.addEventListener('click', () => {
    if (s1Raf !== null) stopS1Sweep();
    else startS1Sweep();
  });

  slEf1Eta.addEventListener('input', () => {
    stopS1Sweep();
    s1Eta = Number(slEf1Eta.value);
    drawTilt();
  });

  // =========================================================================
  // Stage 02 — Jaynes' MaxEnt <-> Exponential Family Duality
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-ef-maxent');
  const s2PresetBtns = qa<HTMLButtonElement>('.ef2-preset');
  const s2AlphaBtns = qa<HTMLButtonElement>('.ef2-alpha');
  const slEf2Param = q<HTMLInputElement>('#sl-ef2-param');
  const lblEf2Param = q<HTMLElement>('#lbl-ef2-param');
  const valEf2Param = q<HTMLElement>('#val-ef2-param');
  const slEf2Alpha = q<HTMLInputElement>('#sl-ef2-alpha');
  const valEf2Alpha = q<HTMLElement>('#val-ef2-alpha');
  const ef2Readout = q<HTMLElement>('#ef2-readout');
  const ef2Eq = q<HTMLElement>('#ef2-eq');

  const s2State = { mode: 'die' as MaxEntMode, param: 4.5, alpha: 0.6 };
  let s2RightBox = { x: 0, y: 0, w: 1, h: 1 };
  let s2Scrubbing = false;

  function solveDieMaxEnt(targetMean: number): { eta: number; p: number[]; Hmax: number } {
    const xs = [1, 2, 3, 4, 5, 6];
    let lo = -5;
    let hi = 5;
    for (let i = 0; i < 64; i++) {
      const mid = 0.5 * (lo + hi);
      let s = 0;
      let m = 0;
      for (let k = 0; k < 6; k++) {
        const w = Math.exp(mid * xs[k]);
        s += w;
        m += xs[k] * w;
      }
      if (m / s < targetMean) lo = mid;
      else hi = mid;
    }
    const eta = 0.5 * (lo + hi);
    const w = xs.map((x) => Math.exp(eta * x));
    const sw = w.reduce((a, b) => a + b, 0);
    const p = w.map((v) => v / sw);
    const Hmax = -p.reduce((acc, pi) => acc + (pi > 0 ? pi * Math.log(pi) : 0), 0);
    return { eta, p, Hmax };
  }

  function evalDieCompetitor(pMax: number[], alpha: number): { q: number[]; H: number; KL: number; mean: number } {
    // d = (1, -1, 0, 0, -1, 1): orthogonal to 1 and (1,2,3,4,5,6)
    const d = [1, -1, 0, 0, -1, 1];
    let maxPos = Infinity;
    let maxNeg = Infinity;
    for (let i = 0; i < 6; i++) {
      if (d[i] < 0) maxPos = Math.min(maxPos, (pMax[i] - 0.002) / -d[i]);
      if (d[i] > 0) maxNeg = Math.min(maxNeg, (pMax[i] - 0.002) / d[i]);
    }
    const amp = alpha >= 0 ? alpha * maxPos : alpha * maxNeg;
    const qs = pMax.map((pi, i) => Math.max(1e-6, pi + amp * d[i]));
    let H = 0;
    let KL = 0;
    let mean = 0;
    for (let i = 0; i < 6; i++) {
      H -= qs[i] * Math.log(qs[i]);
      KL += qs[i] * Math.log(qs[i] / pMax[i]);
      mean += (i + 1) * qs[i];
    }
    return { q: qs, H, KL, mean };
  }

  // Precomputed unit-scale continuous grids for snappy rendering
  const G_N = 900;
  const G_MIN = -10;
  const G_MAX = 10;
  const G_DX = (G_MAX - G_MIN) / G_N;
  const G_X = new Float64Array(G_N);
  const G_NORM = new Float64Array(G_N);
  const G_LAPLACE = new Float64Array(G_N);
  const G_BIMODAL = new Float64Array(G_N);
  const BI_M = 0.9;
  const BI_S = Math.sqrt(1 - BI_M * BI_M);
  for (let i = 0; i < G_N; i++) {
    const x = G_MIN + (i + 0.5) * G_DX;
    G_X[i] = x;
    G_NORM[i] = normalPdf(x, 0, 1);
    G_LAPLACE[i] = Math.exp(-Math.abs(x) * Math.SQRT2) / Math.SQRT2;
    G_BIMODAL[i] = 0.5 * (normalPdf(x, -BI_M, BI_S) + normalPdf(x, BI_M, BI_S));
  }

  const E_N = 1000;
  const E_MAX = 24;
  const E_DX = E_MAX / E_N;
  const E_X = new Float64Array(E_N);
  const E_EXP = new Float64Array(E_N);
  const E_GAMMA = new Float64Array(E_N);
  const E_HYPER = new Float64Array(E_N);
  for (let i = 0; i < E_N; i++) {
    const x = (i + 0.5) * E_DX;
    E_X[i] = x;
    E_EXP[i] = Math.exp(-x);
    E_GAMMA[i] = gammaPdf(x, 4, 4);
    E_HYPER[i] = 0.5 * 3.0 * Math.exp(-3.0 * x) + 0.5 * 0.6 * Math.exp(-0.6 * x);
  }

  function evalContEntropy(
    base: Float64Array,
    compNeg: Float64Array,
    compPos: Float64Array,
    dx: number,
    alpha: number,
    shiftH: number,
  ): { Hmax: number; H: number; KL: number } {
    const t = Math.abs(alpha);
    const comp = alpha < 0 ? compNeg : compPos;
    let Hmax = 0;
    let H = 0;
    let KL = 0;
    for (let i = 0; i < base.length; i++) {
      const p = base[i];
      const qv = (1 - t) * p + t * comp[i];
      if (p > 1e-300) Hmax -= p * Math.log(p) * dx;
      if (qv > 1e-300) {
        H -= qv * Math.log(qv) * dx;
        if (p > 1e-300) KL += qv * Math.log(qv / p) * dx;
      }
    }
    return { Hmax: Hmax + shiftH, H: H + shiftH, KL: Math.max(0, KL) };
  }

  function syncS2Controls() {
    if (s2State.mode === 'die') {
      lblEf2Param.innerHTML = renderTextWithMath('Pinned mean $\\mathbb{E}[X]$');
      slEf2Param.min = '2.0';
      slEf2Param.max = '5.0';
      slEf2Param.step = '0.1';
    } else if (s2State.mode === 'gaussian') {
      lblEf2Param.innerHTML = renderTextWithMath('Pinned mean $\\mu$ ($\\mathrm{Var} = 1$)');
      slEf2Param.min = '-2.0';
      slEf2Param.max = '2.0';
      slEf2Param.step = '0.1';
    } else {
      lblEf2Param.innerHTML = renderTextWithMath('Pinned mean $\\mu$ on $\\mathbb{R}_+$');
      slEf2Param.min = '0.5';
      slEf2Param.max = '2.5';
      slEf2Param.step = '0.1';
    }
    slEf2Param.value = s2State.param.toFixed(1);
    valEf2Param.textContent = s2State.param.toFixed(2);
    slEf2Alpha.value = s2State.alpha.toFixed(2);
    valEf2Alpha.textContent = s2State.alpha.toFixed(2);
    s2AlphaBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.alpha) - s2State.alpha) < 1e-3 ? 'true' : 'false'),
    );
  }

  function drawMaxEnt() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 40 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };
    s2RightBox = rBox;

    const alphaSamples = 61;
    const archH: number[] = [];
    let Hmax = 0;
    let Hnow = 0;
    let KLnow = 0;
    let constraintLabel = '';
    let eqText = '';
    let readoutText = '';

    const plotL = lBox.x + 34;
    const plotR = lBox.x + lBox.w - 14;
    const baseY = lBox.y + lBox.h - 28;
    const plotH = lBox.h - 62;
    const plotW = plotR - plotL;

    const hlMax = activeHl === 'maxent-ceiling';
    const hlKl = activeHl === 'kl-entropy-tax';

    if (s2State.mode === 'die') {
      const sol = solveDieMaxEnt(s2State.param);
      const cur = evalDieCompetitor(sol.p, s2State.alpha);
      Hmax = sol.Hmax;
      Hnow = cur.H;
      KLnow = cur.KL;
      for (let i = 0; i < alphaSamples; i++) {
        const a = -1 + (2 * i) / (alphaSamples - 1);
        archH.push(evalDieCompetitor(sol.p, a).H);
      }

      drawPanelFrame(ctx, lBox, `Jaynes’ Loaded Die (E[X] = ${s2State.param.toFixed(2)} exact)`, T);
      const yMax = Math.max(0.45, Math.max(...sol.p, ...cur.q) * 1.24);
      const toLY = (v: number) => baseY - clamp(v / yMax, 0, 1.02) * plotH;
      const stepX = plotW / 6;
      const bw = Math.min(34, stepX * 0.64);

      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      ctx.lineTo(plotR, baseY);
      ctx.stroke();

      for (let k = 0; k < 6; k++) {
        const cx = plotL + (k + 0.5) * stepX;
        const yp = toLY(sol.p[k]);
        const yq = toLY(cur.q[k]);
        // Competitor solid bar
        ctx.fillStyle = rgba(T.teal, hlMax ? 0.28 : 0.7);
        ctx.fillRect(cx - bw / 2, yq, bw, baseY - yq);
        ctx.strokeStyle = rgba(T.teal, hlMax ? 0.4 : 1);
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cx - bw / 2, yq, bw, baseY - yq);
        // Highlight bar deviation gap when KL is active
        if (hlKl && Math.abs(yq - yp) > 1.5) {
          ctx.fillStyle = rgba(T.crimson, 0.26);
          ctx.fillRect(cx - bw / 2, Math.min(yp, yq), bw, Math.abs(yq - yp));
          ctx.strokeStyle = rgba(T.crimson, 0.85);
          ctx.lineWidth = 1.6;
          ctx.strokeRect(cx - bw / 2, Math.min(yp, yq), bw, Math.abs(yq - yp));
        }
        // MaxEnt dashed outline
        if (hlMax) {
          ctx.strokeStyle = rgba(T.blue, 0.24);
          ctx.lineWidth = 7;
          ctx.strokeRect(cx - bw / 2 - 2, yp, bw + 4, baseY - yp);
        }
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.blue, hlMax ? 1 : hlKl ? 0.68 : 0.96);
        ctx.lineWidth = hlMax ? 3.0 : 2.1;
        ctx.strokeRect(cx - bw / 2 - 2, yp, bw + 4, baseY - yp);
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(T.subtle, 1);
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${k + 1}`, cx, baseY + 16);
      }

      // Mean fulcrum triangle
      const meanPx = plotL + (s2State.param - 0.5) * stepX;
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.beginPath();
      ctx.moveTo(meanPx, baseY + 1);
      ctx.lineTo(meanPx - 5.5, baseY + 9);
      ctx.lineTo(meanPx + 5.5, baseY + 9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      for (const f of [0, 0.5, 1]) ctx.fillText((f * yMax).toFixed(2), plotL - 5, toLY(f * yMax) + 4);

      constraintLabel = `η=${sol.eta.toFixed(3)} · E[X]=${cur.mean.toFixed(3)}`;
      readoutText = `Loaded Die · E[X]=${cur.mean.toFixed(4)} · η=${sol.eta.toFixed(4)} · H(p*)=${Hmax.toFixed(4)} · H(q)=${Hnow.toFixed(4)} · gap=${(Hmax - Hnow).toFixed(4)} · KL=${KLnow.toFixed(4)}`;
      eqText = `\\hl{maxent-ceiling}{blue}{H(p^*)} - H(q) = ${Hmax.toFixed(4)} - ${Hnow.toFixed(4)} = ${(Hmax - Hnow).toFixed(4)} = \\hl{kl-entropy-tax}{crimson}{D_{\\mathrm{KL}}(q \\parallel p^*)}`;
    } else if (s2State.mode === 'gaussian') {
      const mu = s2State.param;
      const cur = evalContEntropy(G_NORM, G_LAPLACE, G_BIMODAL, G_DX, s2State.alpha, 0);
      Hmax = cur.Hmax;
      Hnow = cur.H;
      KLnow = cur.KL;
      for (let i = 0; i < alphaSamples; i++) {
        const a = -1 + (2 * i) / (alphaSamples - 1);
        archH.push(evalContEntropy(G_NORM, G_LAPLACE, G_BIMODAL, G_DX, a, 0).H);
      }

      drawPanelFrame(ctx, lBox, `MaxEnt on ℝ: E[X]=${mu.toFixed(1)}, Var(X)=1`, T);
      const xSpan = 3.8;
      const toLX = (u: number) => plotL + ((u + xSpan) / (2 * xSpan)) * plotW;
      const yMax = 0.78;
      const toLY = (v: number) => baseY - clamp(v / yMax, 0, 1.02) * plotH;

      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      ctx.lineTo(plotR, baseY);
      ctx.stroke();

      const t = Math.abs(s2State.alpha);
      // Filled competitor
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      for (let i = 0; i <= 180; i++) {
        const u = -xSpan + (2 * xSpan * i) / 180;
        const pN = normalPdf(u, 0, 1);
        const pC =
          s2State.alpha < 0
            ? Math.exp(-Math.abs(u) * Math.SQRT2) / Math.SQRT2
            : 0.5 * (normalPdf(u, -BI_M, BI_S) + normalPdf(u, BI_M, BI_S));
        const qv = (1 - t) * pN + t * pC;
        ctx.lineTo(toLX(u), toLY(qv));
      }
      ctx.lineTo(plotR, baseY);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlMax ? 0.14 : 0.34);
      ctx.fill();

      // Deviation ribbon when KL gap is active
      if (hlKl && t > 1e-3) {
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = -xSpan + (2 * xSpan * i) / 180;
          const pN = normalPdf(u, 0, 1);
          const pC =
            s2State.alpha < 0
              ? Math.exp(-Math.abs(u) * Math.SQRT2) / Math.SQRT2
              : 0.5 * (normalPdf(u, -BI_M, BI_S) + normalPdf(u, BI_M, BI_S));
          const qv = (1 - t) * pN + t * pC;
          if (i === 0) ctx.moveTo(toLX(u), toLY(qv));
          else ctx.lineTo(toLX(u), toLY(qv));
        }
        for (let i = 180; i >= 0; i--) {
          const u = -xSpan + (2 * xSpan * i) / 180;
          ctx.lineTo(toLX(u), toLY(normalPdf(u, 0, 1)));
        }
        ctx.closePath();
        ctx.fillStyle = rgba(T.crimson, 0.24);
        ctx.fill();
      }

      ctx.strokeStyle = rgba(T.teal, hlMax ? 0.45 : 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = -xSpan + (2 * xSpan * i) / 180;
        const pN = normalPdf(u, 0, 1);
        const pC =
          s2State.alpha < 0
            ? Math.exp(-Math.abs(u) * Math.SQRT2) / Math.SQRT2
            : 0.5 * (normalPdf(u, -BI_M, BI_S) + normalPdf(u, BI_M, BI_S));
        const qv = (1 - t) * pN + t * pC;
        if (i === 0) ctx.moveTo(toLX(u), toLY(qv));
        else ctx.lineTo(toLX(u), toLY(qv));
      }
      ctx.stroke();

      // Dashed Gaussian ceiling
      if (hlMax) {
        ctx.strokeStyle = rgba(T.blue, 0.25);
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = -xSpan + (2 * xSpan * i) / 180;
          const y = toLY(normalPdf(u, 0, 1));
          if (i === 0) ctx.moveTo(toLX(u), y);
          else ctx.lineTo(toLX(u), y);
        }
        ctx.stroke();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.blue, hlMax ? 1 : hlKl ? 0.65 : 0.95);
      ctx.lineWidth = hlMax ? 3.2 : 2.0;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = -xSpan + (2 * xSpan * i) / 180;
        const y = toLY(normalPdf(u, 0, 1));
        if (i === 0) ctx.moveTo(toLX(u), y);
        else ctx.lineTo(toLX(u), y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const du of [-3, -1.5, 0, 1.5, 3]) {
        ctx.fillText((mu + du).toFixed(1), toLX(du), baseY + 16);
      }
      ctx.textAlign = 'right';
      for (const yv of [0, 0.35, 0.7]) ctx.fillText(yv.toFixed(2), plotL - 5, toLY(yv) + 4);

      constraintLabel = s2State.alpha < 0 ? '← Laplace blend' : s2State.alpha > 0 ? 'Bimodal blend →' : 'Exact N(μ, 1)';
      readoutText = `Gaussian MaxEnt · h(N)=${Hmax.toFixed(4)} · h(q)=${Hnow.toFixed(4)} · gap=${(Hmax - Hnow).toFixed(4)} · KL=${KLnow.toFixed(4)}`;
      eqText = `\\hl{maxent-ceiling}{blue}{h(\\mathcal{N})} - h(q) = ${Hmax.toFixed(4)} - ${Hnow.toFixed(4)} = ${(Hmax - Hnow).toFixed(4)} \\approx \\hl{kl-entropy-tax}{crimson}{D_{\\mathrm{KL}}(q \\parallel p^*) = ${KLnow.toFixed(4)}}`;
    } else {
      const mu = s2State.param;
      const shiftH = Math.log(mu);
      const cur = evalContEntropy(E_EXP, E_GAMMA, E_HYPER, E_DX, s2State.alpha, shiftH);
      Hmax = cur.Hmax;
      Hnow = cur.H;
      KLnow = cur.KL;
      for (let i = 0; i < alphaSamples; i++) {
        const a = -1 + (2 * i) / (alphaSamples - 1);
        archH.push(evalContEntropy(E_EXP, E_GAMMA, E_HYPER, E_DX, a, shiftH).H);
      }

      drawPanelFrame(ctx, lBox, `MaxEnt on ℝ₊: E[X] = ${mu.toFixed(2)} exact`, T);
      const uMax = 4.6;
      const toLX = (u: number) => plotL + (u / uMax) * plotW;
      const yMax = 1.95 / mu;
      const toLY = (v: number) => baseY - clamp(v / yMax, 0, 1.02) * plotH;

      ctx.strokeStyle = rgba(T.border, 1);
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      ctx.lineTo(plotR, baseY);
      ctx.stroke();

      const t = Math.abs(s2State.alpha);
      // Filled competitor
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      for (let i = 0; i <= 180; i++) {
        const u = Math.max(1e-4, (uMax * i) / 180);
        const pE = Math.exp(-u) / mu;
        const pC =
          s2State.alpha < 0
            ? gammaPdf(u, 4, 4) / mu
            : (0.5 * 3.0 * Math.exp(-3.0 * u) + 0.5 * 0.6 * Math.exp(-0.6 * u)) / mu;
        ctx.lineTo(toLX(u), toLY((1 - t) * pE + t * pC));
      }
      ctx.lineTo(plotR, baseY);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlMax ? 0.14 : 0.34);
      ctx.fill();

      // Deviation ribbon when KL gap is active
      if (hlKl && t > 1e-3) {
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = Math.max(1e-4, (uMax * i) / 180);
          const pE = Math.exp(-u) / mu;
          const pC =
            s2State.alpha < 0
              ? gammaPdf(u, 4, 4) / mu
              : (0.5 * 3.0 * Math.exp(-3.0 * u) + 0.5 * 0.6 * Math.exp(-0.6 * u)) / mu;
          const y = toLY((1 - t) * pE + t * pC);
          if (i === 0) ctx.moveTo(toLX(u), y);
          else ctx.lineTo(toLX(u), y);
        }
        for (let i = 180; i >= 0; i--) {
          const u = (uMax * i) / 180;
          ctx.lineTo(toLX(u), toLY(Math.exp(-u) / mu));
        }
        ctx.closePath();
        ctx.fillStyle = rgba(T.crimson, 0.24);
        ctx.fill();
      }

      ctx.strokeStyle = rgba(T.teal, hlMax ? 0.45 : 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = Math.max(1e-4, (uMax * i) / 180);
        const pE = Math.exp(-u) / mu;
        const pC =
          s2State.alpha < 0
            ? gammaPdf(u, 4, 4) / mu
            : (0.5 * 3.0 * Math.exp(-3.0 * u) + 0.5 * 0.6 * Math.exp(-0.6 * u)) / mu;
        const y = toLY((1 - t) * pE + t * pC);
        if (i === 0) ctx.moveTo(toLX(u), y);
        else ctx.lineTo(toLX(u), y);
      }
      ctx.stroke();

      // Dashed Exp ceiling
      if (hlMax) {
        ctx.strokeStyle = rgba(T.blue, 0.25);
        ctx.lineWidth = 9;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = (uMax * i) / 180;
          const y = toLY(Math.exp(-u) / mu);
          if (i === 0) ctx.moveTo(toLX(u), y);
          else ctx.lineTo(toLX(u), y);
        }
        ctx.stroke();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.blue, hlMax ? 1 : hlKl ? 0.65 : 0.95);
      ctx.lineWidth = hlMax ? 3.2 : 2.0;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = (uMax * i) / 180;
        const y = toLY(Math.exp(-u) / mu);
        if (i === 0) ctx.moveTo(toLX(u), y);
        else ctx.lineTo(toLX(u), y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i <= 4; i++) {
        const xv = (i / 4) * uMax * mu;
        ctx.fillText(xv.toFixed(1), toLX((i / 4) * uMax), baseY + 16);
      }
      ctx.textAlign = 'right';
      for (const f of [0, 0.5, 1]) ctx.fillText((f * yMax).toFixed(2), plotL - 5, toLY(f * yMax) + 4);

      constraintLabel = s2State.alpha < 0 ? '← Gamma(4) blend' : s2State.alpha > 0 ? 'HyperExp blend →' : 'Exact Exp(1/μ)';
      readoutText = `Exp MaxEnt · h(Exp)=${Hmax.toFixed(4)} · h(q)=${Hnow.toFixed(4)} · gap=${(Hmax - Hnow).toFixed(4)} · KL=${KLnow.toFixed(4)}`;
      eqText = `\\hl{maxent-ceiling}{blue}{h(\\mathrm{Exp})} - h(q) = ${Hmax.toFixed(4)} - ${Hnow.toFixed(4)} = ${(Hmax - Hnow).toFixed(4)} \\approx \\hl{kl-entropy-tax}{crimson}{D_{\\mathrm{KL}}(q \\parallel p^*) = ${KLnow.toFixed(4)}}`;
    }

    drawTextPill(
      ctx,
      [{ text: constraintLabel, color: rgba(T.blue, 0.98) }],
      lBox.x + lBox.w - 8,
      lBox.y + 7,
      rgba(T.bg, 0.88),
      'right',
    );

    // ---------------------------------------------------------
    // Right Panel: Entropy Arch & Vertical KL Gap
    // ---------------------------------------------------------
    drawPanelFrame(ctx, rBox, 'Entropy Ceiling H(q_α) (click/drag to scrub α)', T);
    const rPlotL = rBox.x + 42;
    const rPlotR = rBox.x + rBox.w - 16;
    const rBaseY = rBox.y + rBox.h - 28;
    const rTopY = rBox.y + 42;
    const rPlotW = rPlotR - rPlotL;
    const rPlotH = rBaseY - rTopY;

    const minH = Math.min(...archH);
    const spanH = Math.max(0.08, Hmax - minH);
    const yLo = minH - spanH * 0.14;
    const yHi = Hmax + spanH * 0.24;

    const toRX = (a: number) => rPlotL + ((a + 1) / 2) * rPlotW;
    const toRY = (hv: number) => rBaseY - ((hv - yLo) / (yHi - yLo)) * rPlotH;

    // MaxEnt ceiling line
    if (hlMax) {
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(rPlotL, toRY(Hmax));
      ctx.lineTo(rPlotR, toRY(Hmax));
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.blue, hlMax ? 1 : hlKl ? 0.62 : 0.9);
    ctx.lineWidth = hlMax ? 3.0 : 1.8;
    ctx.beginPath();
    ctx.moveTo(rPlotL, toRY(Hmax));
    ctx.lineTo(rPlotR, toRY(Hmax));
    ctx.stroke();
    ctx.setLineDash([]);

    // Shaded area under ceiling gap
    ctx.beginPath();
    ctx.moveTo(toRX(-1), toRY(Hmax));
    for (let i = 0; i < alphaSamples; i++) {
      const a = -1 + (2 * i) / (alphaSamples - 1);
      ctx.lineTo(toRX(a), toRY(archH[i]));
    }
    ctx.lineTo(toRX(1), toRY(Hmax));
    ctx.closePath();
    ctx.fillStyle = rgba(T.crimson, hlKl ? 0.2 : hlMax ? 0.05 : 0.09);
    ctx.fill();

    // Arch curve
    ctx.strokeStyle = rgba(T.teal, hlMax ? 0.45 : hlKl ? 0.72 : 0.98);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < alphaSamples; i++) {
      const a = -1 + (2 * i) / (alphaSamples - 1);
      const y = toRY(archH[i]);
      if (i === 0) ctx.moveTo(toRX(a), y);
      else ctx.lineTo(toRX(a), y);
    }
    ctx.stroke();

    // Peak marker at alpha=0
    if (hlMax) {
      ctx.fillStyle = rgba(T.blue, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(0), toRY(Hmax), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.beginPath();
    ctx.arc(toRX(0), toRY(Hmax), hlMax ? 6.4 : 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Live vertical KL gap arrow
    const ax = toRX(s2State.alpha);
    const yCeil = toRY(Hmax);
    const yCur = toRY(Hnow);
    if (Math.abs(yCur - yCeil) > 4) {
      if (hlKl) {
        ctx.strokeStyle = rgba(T.crimson, 0.26);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, yCeil + 2);
        ctx.lineTo(ax, yCur - 2);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlKl ? 1 : hlMax ? 0.4 : 0.98);
      ctx.lineWidth = hlKl ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(ax, yCeil + 2);
      ctx.lineTo(ax, yCur - 2);
      ctx.stroke();
      // Arrow caps
      const aw = hlKl ? 5.5 : 4;
      const ah = hlKl ? 8 : 6;
      ctx.beginPath();
      ctx.moveTo(ax - aw, yCeil + ah);
      ctx.lineTo(ax, yCeil + 1);
      ctx.lineTo(ax + aw, yCeil + ah);
      ctx.moveTo(ax - aw, yCur - ah);
      ctx.lineTo(ax, yCur - 1);
      ctx.lineTo(ax + aw, yCur - ah);
      ctx.stroke();
    }

    // Active dot
    if (hlKl) {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(ax, yCur, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, hlMax ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(ax, yCur, hlKl ? 6.8 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Y ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(Hmax.toFixed(2), rPlotL - 6, toRY(Hmax) + 4);
    ctx.fillText(minH.toFixed(2), rPlotL - 6, toRY(minH) + 4);
    ctx.textAlign = 'center';
    for (const a of [-1, -0.5, 0, 0.5, 1]) ctx.fillText(a.toFixed(1), toRX(a), rBaseY + 16);
    ctx.fillText('α', rPlotR - 4, rBaseY + 25);

    drawTextPill(
      ctx,
      [
        { text: `ceiling H(p*) = ${Hmax.toFixed(4)}`, color: rgba(T.blue, 0.98) },
        { text: `gap = KL = ${KLnow.toFixed(4)} nats`, color: rgba(T.crimson, 0.96) },
      ],
      rBox.x + 8,
      rBox.y + 7,
      rgba(T.bg, 0.88),
    );

    valEf2Param.textContent = s2State.param.toFixed(2);
    valEf2Alpha.textContent = s2State.alpha.toFixed(2);
    ef2Readout.textContent = readoutText;
    ef2Eq.innerHTML = `<span>${renderTextWithMath(`$${eqText}$`)}</span>`;
  }

  function scrubS2(clientX: number) {
    const rect = s2Canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const rPlotL = s2RightBox.x + 42;
    const rPlotR = s2RightBox.x + s2RightBox.w - 16;
    const frac = clamp((px - rPlotL) / Math.max(1, rPlotR - rPlotL), 0, 1);
    s2State.alpha = Math.round((-1 + 2 * frac) / 0.02) * 0.02;
    syncS2Controls();
    drawMaxEnt();
  }

  const onS2Down = (ev: PointerEvent) => {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (px >= s2RightBox.x && px <= s2RightBox.x + s2RightBox.w && py >= s2RightBox.y && py <= s2RightBox.y + s2RightBox.h) {
      s2Scrubbing = true;
      s2Canvas.setPointerCapture(ev.pointerId);
      scrubS2(ev.clientX);
    }
  };
  const onS2Move = (ev: PointerEvent) => {
    if (s2Scrubbing) scrubS2(ev.clientX);
  };
  const onS2Up = (ev: PointerEvent) => {
    if (s2Scrubbing) {
      s2Scrubbing = false;
      if (s2Canvas.hasPointerCapture(ev.pointerId)) s2Canvas.releasePointerCapture(ev.pointerId);
    }
  };
  s2Canvas.addEventListener('pointerdown', onS2Down);
  s2Canvas.addEventListener('pointermove', onS2Move);
  s2Canvas.addEventListener('pointerup', onS2Up);
  s2Canvas.addEventListener('pointercancel', onS2Up);

  s2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.mode = (btn.dataset.mode as MaxEntMode) ?? 'die';
      s2State.param = s2State.mode === 'die' ? 4.5 : s2State.mode === 'gaussian' ? 0.0 : 1.0;
      s2State.alpha = 0.6;
      syncS2Controls();
      drawMaxEnt();
    });
  });
  s2AlphaBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2State.alpha = Number(btn.dataset.alpha);
      syncS2Controls();
      drawMaxEnt();
    });
  });
  slEf2Param.addEventListener('input', () => {
    s2State.param = Number(slEf2Param.value);
    drawMaxEnt();
  });
  slEf2Alpha.addEventListener('input', () => {
    s2State.alpha = Number(slEf2Alpha.value);
    s2AlphaBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.alpha) - s2State.alpha) < 1e-3 ? 'true' : 'false'),
    );
    drawMaxEnt();
  });

  // =========================================================================
  // Stage 03 — Canonical GLM Links & Outside-the-Family Counterexamples
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-ef-links');
  const s3ModeBtns = qa<HTMLButtonElement>('.ef3-mode');
  const s3GlmWrap = q<HTMLElement>('#ef3-glm-presets');
  const s3CounterWrap = q<HTMLElement>('#ef3-counter-presets');
  const s3GlmBtns = qa<HTMLButtonElement>('.ef3-glm');
  const s3CounterBtns = qa<HTMLButtonElement>('.ef3-counter');
  const lblEf3P1 = q<HTMLElement>('#lbl-ef3-p1');
  const valEf3P1 = q<HTMLElement>('#val-ef3-p1');
  const slEf3P1 = q<HTMLInputElement>('#sl-ef3-p1');
  const lblEf3P2 = q<HTMLElement>('#lbl-ef3-p2');
  const valEf3P2 = q<HTMLElement>('#val-ef3-p2');
  const slEf3P2 = q<HTMLInputElement>('#sl-ef3-p2');
  const lblEf3Sw1 = q<HTMLElement>('#lbl-ef3-sw1');
  const lblEf3Sw2 = q<HTMLElement>('#lbl-ef3-sw2');
  const lblEf3Sw3 = q<HTMLElement>('#lbl-ef3-sw3');
  const ef3Leg1 = q<HTMLElement>('#ef3-leg-1');
  const ef3Leg3 = q<HTMLElement>('#ef3-leg-3');
  const ef3Readout = q<HTMLElement>('#ef3-readout');
  const ef3Eq = q<HTMLElement>('#ef3-eq');

  const s3State = {
    mode: 'glm' as 'glm' | 'counter',
    glm: 'bernoulli' as GlmFamily,
    counter: 'uniform' as CounterKind,
    p1: 1.2,
    p2: 0.0,
  };

  function syncS3Controls() {
    s3GlmWrap.hidden = s3State.mode !== 'glm';
    s3CounterWrap.hidden = s3State.mode !== 'counter';
    if (s3State.mode === 'glm') {
      lblEf3P1.innerHTML = renderTextWithMath('Slope $w$ (feature sensitivity)');
      slEf3P1.min = '-2.0';
      slEf3P1.max = '2.0';
      slEf3P1.step = '0.05';
      lblEf3P2.innerHTML = renderTextWithMath('Intercept $b$ (baseline tilt)');
      slEf3P2.min = '-2.0';
      slEf3P2.max = '2.0';
      slEf3P2.step = '0.05';
      lblEf3Sw1.innerHTML = renderTextWithMath('Mean curve $\\hat{\\mu}(x) = A\'(b + wx)$');
      lblEf3Sw2.innerHTML = renderTextWithMath('Spread band ($\\pm 1\\,\\mathrm{SD}$)');
      lblEf3Sw3.innerHTML = renderTextWithMath('Probe point $x_0 = 1.0$ & slope $A\'\'(\\eta)$');
      ef3Leg1.dataset.hl = 'canonical-inv-link';
      ef3Leg1.setAttribute('tabindex', '0');
      ef3Leg1.setAttribute('aria-label', MATH_HIGHLIGHTS['canonical-inv-link'].label);
      ef3Leg3.dataset.hl = 'fisher-curvature';
      ef3Leg3.setAttribute('tabindex', '0');
      ef3Leg3.setAttribute('aria-label', MATH_HIGHLIGHTS['fisher-curvature'].label);
    } else {
      lblEf3Sw1.innerHTML = renderTextWithMath('Outside-family density / log-ratio');
      lblEf3Sw2.innerHTML = renderTextWithMath('Best-fit exponential-family curve');
      lblEf3Sw3.innerHTML = renderTextWithMath('Violation / support cliff');
      ef3Leg1.dataset.hl = 'log-ratio-test';
      ef3Leg1.setAttribute('tabindex', '0');
      ef3Leg1.setAttribute('aria-label', MATH_HIGHLIGHTS['log-ratio-test'].label);
      delete ef3Leg3.dataset.hl;
      ef3Leg3.classList.remove('is-hl-active');
      ef3Leg3.removeAttribute('tabindex');
      ef3Leg3.removeAttribute('aria-label');
      if (s3State.counter === 'uniform') {
        lblEf3P1.innerHTML = renderTextWithMath('Endpoint $\\theta$ (moving cliff)');
        slEf3P1.min = '0.8';
        slEf3P1.max = '3.8';
        slEf3P1.step = '0.05';
        lblEf3P2.innerHTML = renderTextWithMath('Reference endpoint $\\theta_0$');
        slEf3P2.min = '1.0';
        slEf3P2.max = '3.0';
        slEf3P2.step = '0.05';
      } else if (s3State.counter === 'studentt') {
        lblEf3P1.innerHTML = renderTextWithMath('Degrees of freedom $\\nu$');
        slEf3P1.min = '1.0';
        slEf3P1.max = '30.0';
        slEf3P1.step = '0.5';
        lblEf3P2.innerHTML = renderTextWithMath('Scale $\\sigma$');
        slEf3P2.min = '0.6';
        slEf3P2.max = '2.0';
        slEf3P2.step = '0.05';
      } else if (s3State.counter === 'cauchy') {
        lblEf3P1.innerHTML = renderTextWithMath('Location $x_0$');
        slEf3P1.min = '-2.0';
        slEf3P1.max = '2.0';
        slEf3P1.step = '0.05';
        lblEf3P2.innerHTML = renderTextWithMath('Scale $\\gamma$');
        slEf3P2.min = '0.5';
        slEf3P2.max = '2.0';
        slEf3P2.step = '0.05';
      } else {
        lblEf3P1.innerHTML = renderTextWithMath('Half-separation $\\delta$ ($0 \\Rightarrow$ Normal)');
        slEf3P1.min = '0.0';
        slEf3P1.max = '2.2';
        slEf3P1.step = '0.05';
        lblEf3P2.innerHTML = renderTextWithMath('Component SD $\\sigma$');
        slEf3P2.min = '0.6';
        slEf3P2.max = '1.6';
        slEf3P2.step = '0.05';
      }
    }
    slEf3P1.value = s3State.p1.toFixed(2);
    slEf3P2.value = s3State.p2.toFixed(2);
    valEf3P1.textContent = s3State.p1.toFixed(2);
    valEf3P2.textContent = s3State.p2.toFixed(2);
    syncS3Swatches();
  }

  function syncS3Swatches() {
    if (s3State.mode === 'glm') {
      q('#sw-ef3-primary').style.background = rgba(T.teal, 0.95);
      q('#sw-ef3-secondary').style.background = rgba(T.blue, 0.55);
      q('#sw-ef3-accent').style.background = rgba(T.crimson, 0.95);
    } else {
      q('#sw-ef3-primary').style.background = rgba(T.crimson, 0.95);
      q('#sw-ef3-secondary').style.background = rgba(T.blue, 0.85);
      q('#sw-ef3-accent').style.background = rgba(T.amber, 0.9);
    }
  }

  function drawStage3() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 40 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    valEf3P1.textContent = s3State.p1.toFixed(2);
    valEf3P2.textContent = s3State.p2.toFixed(2);

    if (s3State.mode === 'glm') {
      drawGlmMode(ctx, lBox, rBox);
    } else {
      drawCounterMode(ctx, lBox, rBox);
    }
  }

  function drawGlmMode(
    ctx: CanvasRenderingContext2D,
    lBox: { x: number; y: number; w: number; h: number },
    rBox: { x: number; y: number; w: number; h: number },
  ) {
    const wCoef = s3State.p1;
    const bCoef = s3State.p2;
    const x0 = 1.0;
    const eta0 = bCoef + wCoef * x0;

    const invLink = (e: number) =>
      s3State.glm === 'bernoulli' ? sigmoid(e) : s3State.glm === 'poisson' ? Math.exp(clamp(e, -4, 3.2)) : e;
    const varFn = (e: number) => {
      if (s3State.glm === 'bernoulli') {
        const p = sigmoid(e);
        return p * (1 - p);
      }
      if (s3State.glm === 'poisson') return Math.exp(clamp(e, -4, 3.2));
      return 1.0;
    };
    const linkName = s3State.glm === 'bernoulli' ? 'logit' : s3State.glm === 'poisson' ? 'log' : 'identity';
    const domainTag = s3State.glm === 'bernoulli' ? '(0, 1)' : s3State.glm === 'poisson' ? '(0, ∞)' : 'ℝ';

    drawPanelFrame(ctx, lBox, `Data Space: μ̂(x) = g⁻¹(b + w·x)  [${linkName}]`, T);
    drawPanelFrame(ctx, rBox, `Inverse Link A'(η) → ${domainTag}`, T);

    const pL = lBox.x + 38;
    const pR = lBox.x + lBox.w - 14;
    const pBase = lBox.y + lBox.h - 28;
    const pTop = lBox.y + 42;
    const pW = pR - pL;
    const pH = pBase - pTop;

    const yMin = s3State.glm === 'normal' ? -6.0 : 0.0;
    const yMax =
      s3State.glm === 'bernoulli'
        ? 1.05
        : s3State.glm === 'poisson'
          ? Math.max(6.0, Math.min(24.0, Math.max(invLink(bCoef - 2.5 * wCoef), invLink(bCoef + 2.5 * wCoef)) * 1.15))
          : 6.0;

    const toLX = (x: number) => pL + ((x + 2.5) / 5.0) * pW;
    const toLY = (y: number) => pBase - clamp((y - yMin) / (yMax - yMin), 0, 1.02) * pH;

    // Grid
    ctx.strokeStyle = rgba(T.border, 0.7);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const yv = yMin + (i / 4) * (yMax - yMin);
      const y = toLY(yv);
      ctx.beginPath();
      ctx.moveTo(pL, y);
      ctx.lineTo(pR, y);
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(yv.toFixed(s3State.glm === 'bernoulli' ? 2 : 1), pL - 5, y + 4);
    }

    const hlLink = activeHl === 'canonical-inv-link';
    const hlCurv = activeHl === 'fisher-curvature';

    // ±1 SD ribbon
    const N = 100;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const x = -2.5 + (5.0 * i) / N;
      const e = bCoef + wCoef * x;
      const mu = invLink(e);
      const sd = Math.sqrt(varFn(e));
      const y = toLY(mu + sd);
      if (i === 0) ctx.moveTo(toLX(x), y);
      else ctx.lineTo(toLX(x), y);
    }
    for (let i = N; i >= 0; i--) {
      const x = -2.5 + (5.0 * i) / N;
      const e = bCoef + wCoef * x;
      const mu = invLink(e);
      const sd = Math.sqrt(varFn(e));
      ctx.lineTo(toLX(x), toLY(mu - sd));
    }
    ctx.closePath();
    ctx.fillStyle = hlCurv ? rgba(T.crimson, 0.14) : rgba(T.blue, hlLink ? 0.1 : 0.18);
    ctx.fill();

    // Mean curve
    if (hlLink) {
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = -2.5 + (5.0 * i) / N;
        const y = toLY(invLink(bCoef + wCoef * x));
        if (i === 0) ctx.moveTo(toLX(x), y);
        else ctx.lineTo(toLX(x), y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlLink ? 1 : hlCurv ? 0.48 : 0.98);
    ctx.lineWidth = hlLink ? 3.7 : 2.6;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const x = -2.5 + (5.0 * i) / N;
      const y = toLY(invLink(bCoef + wCoef * x));
      if (i === 0) ctx.moveTo(toLX(x), y);
      else ctx.lineTo(toLX(x), y);
    }
    ctx.stroke();

    // Probe at x0 = 1.0
    const mu0 = invLink(eta0);
    const var0 = varFn(eta0);
    const sd0 = Math.sqrt(var0);
    const px0 = toLX(x0);
    if (hlCurv) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px0, toLY(mu0 - sd0));
      ctx.lineTo(px0, toLY(mu0 + sd0));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, hlCurv ? 1 : hlLink ? 0.36 : 0.9);
    ctx.lineWidth = hlCurv ? 3.4 : 2.4;
    ctx.beginPath();
    ctx.moveTo(px0, toLY(mu0 - sd0));
    ctx.lineTo(px0, toLY(mu0 + sd0));
    ctx.moveTo(px0 - (hlCurv ? 7 : 5), toLY(mu0 - sd0));
    ctx.lineTo(px0 + (hlCurv ? 7 : 5), toLY(mu0 - sd0));
    ctx.moveTo(px0 - (hlCurv ? 7 : 5), toLY(mu0 + sd0));
    ctx.lineTo(px0 + (hlCurv ? 7 : 5), toLY(mu0 + sd0));
    ctx.stroke();

    if (hlCurv) {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(px0, toLY(mu0), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, hlLink ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(px0, toLY(mu0), hlCurv ? 6.4 : 4.8, 0, Math.PI * 2);
    ctx.fill();

    // X ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const xv of [-2, -1, 0, 1, 2]) ctx.fillText(`${xv}`, toLX(xv), pBase + 16);

    drawTextPill(
      ctx,
      [{ text: `x₀=1 → η=${eta0.toFixed(2)}, μ̂=${mu0.toFixed(2)} ± ${sd0.toFixed(2)}`, color: rgba(T.crimson, 0.96) }],
      lBox.x + 8,
      lBox.y + 7,
      rgba(T.bg, 0.88),
    );

    // Right panel: Inverse link A'(eta) across eta in [-3.5, 3.5]
    const rL = rBox.x + 40;
    const rR = rBox.x + rBox.w - 14;
    const rBase = rBox.y + rBox.h - 28;
    const rTop = rBox.y + 42;
    const rW = rR - rL;
    const rH = rBase - rTop;

    const eMin = -3.5;
    const eMax = 3.5;
    const ryMin = s3State.glm === 'normal' ? -4.0 : 0.0;
    const ryMax = s3State.glm === 'bernoulli' ? 1.05 : s3State.glm === 'poisson' ? 20.0 : 4.0;
    const toRX = (e: number) => rL + ((e - eMin) / (eMax - eMin)) * rW;
    const toRY = (y: number) => rBase - clamp((y - ryMin) / (ryMax - ryMin), 0, 1.02) * rH;

    ctx.strokeStyle = rgba(T.border, 0.7);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const yv = ryMin + (i / 4) * (ryMax - ryMin);
      ctx.beginPath();
      ctx.moveTo(rL, toRY(yv));
      ctx.lineTo(rR, toRY(yv));
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(yv.toFixed(s3State.glm === 'bernoulli' ? 2 : 0), rL - 5, toRY(yv) + 4);
    }

    if (hlLink) {
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const e = eMin + ((eMax - eMin) * i) / 100;
        const y = toRY(invLink(e));
        if (i === 0) ctx.moveTo(toRX(e), y);
        else ctx.lineTo(toRX(e), y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(hlLink ? T.teal : T.blue, hlLink ? 1 : hlCurv ? 0.5 : 0.96);
    ctx.lineWidth = hlLink ? 3.5 : 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const e = eMin + ((eMax - eMin) * i) / 100;
      const y = toRY(invLink(e));
      if (i === 0) ctx.moveTo(toRX(e), y);
      else ctx.lineTo(toRX(e), y);
    }
    ctx.stroke();

    // Tangent slope = A''(eta0) = Var(Y | eta0)
    const eC = clamp(eta0, eMin, eMax);
    const dE = 1.0;
    if (hlCurv) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toRX(eC - dE), toRY(invLink(eC) - varFn(eC) * dE));
      ctx.lineTo(toRX(eC + dE), toRY(invLink(eC) + varFn(eC) * dE));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, hlCurv ? 1 : hlLink ? 0.36 : 0.95);
    ctx.lineWidth = hlCurv ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(toRX(eC - dE), toRY(invLink(eC) - varFn(eC) * dE));
    ctx.lineTo(toRX(eC + dE), toRY(invLink(eC) + varFn(eC) * dE));
    ctx.stroke();

    if (hlCurv) {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(eC), toRY(invLink(eC)), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, hlLink ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(toRX(eC), toRY(invLink(eC)), hlCurv ? 6.8 : 5.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const ev of [-3, -1.5, 0, 1.5, 3]) ctx.fillText(ev.toFixed(1), toRX(ev), rBase + 16);

    drawTextPill(
      ctx,
      [{ text: `slope A''(η₀) = Var = ${var0.toFixed(3)}`, color: rgba(T.crimson, 0.96) }],
      rBox.x + 8,
      rBox.y + 7,
      rgba(T.bg, 0.88),
    );

    const famLbl = s3State.glm === 'bernoulli' ? 'Bernoulli' : s3State.glm === 'poisson' ? 'Poisson' : 'Normal (σ=1)';
    ef3Readout.textContent = `GLM ${famLbl} (${linkName}) · w=${wCoef.toFixed(2)}, b=${bCoef.toFixed(2)} · at x₀=1: η=${eta0.toFixed(2)}, μ̂=${mu0.toFixed(3)}, Var=A''(η)=${var0.toFixed(3)}`;
    const linkEq =
      s3State.glm === 'bernoulli'
        ? `\\hl{canonical-inv-link}{teal}{\\log\\frac{\\hat{\\mu}}{1-\\hat{\\mu}}} = ${bCoef.toFixed(2)} + ${wCoef.toFixed(2)}x`
        : s3State.glm === 'poisson'
          ? `\\hl{canonical-inv-link}{teal}{\\log\\hat{\\mu}} = ${bCoef.toFixed(2)} + ${wCoef.toFixed(2)}x`
          : `\\hl{canonical-inv-link}{teal}{\\hat{\\mu}} = ${bCoef.toFixed(2)} + ${wCoef.toFixed(2)}x`;
    ef3Eq.innerHTML = `<span>${renderTextWithMath(`$${linkEq}$, $\\;\\hl{fisher-curvature}{crimson}{\\mathrm{Var}(Y \\mid x_0=1) = A''(${eta0.toFixed(2)}) = ${var0.toFixed(3)}}$`)}</span>`;
  }

  function drawCounterMode(
    ctx: CanvasRenderingContext2D,
    lBox: { x: number; y: number; w: number; h: number },
    rBox: { x: number; y: number; w: number; h: number },
  ) {
    const p1 = s3State.p1;
    const p2 = s3State.p2;
    const isInside = s3State.counter === 'mixture' && Math.abs(p1) < 1e-3;
    const mainCol: RGB = isInside ? T.teal : T.crimson;
    const hlRatio = activeHl === 'log-ratio-test';

    const pL = lBox.x + 36;
    const pR = lBox.x + lBox.w - 14;
    const pBase = lBox.y + lBox.h - 28;
    const pTop = lBox.y + 42;
    const pW = pR - pL;
    const pH = pBase - pTop;

    const rL = rBox.x + 40;
    const rR = rBox.x + rBox.w - 14;
    const rBase = rBox.y + rBox.h - 28;
    const rTop = rBox.y + 42;
    const rW = rR - rL;
    const rH = rBase - rTop;

    let lTitle = '';
    let rTitle = '';
    let badge = '';
    let readout = '';
    let eqStr = '';

    if (s3State.counter === 'uniform') {
      const th = p1;
      const th0 = p2;
      lTitle = `Uniform[0, θ=${th.toFixed(2)}] vs. Ref [0, ${th0.toFixed(2)}]`;
      rTitle = 'Log-Ratio log(p_θ / p_θ₀): Support Cliff!';
      const xMax = 4.2;
      const yMax = Math.max(1.25, 1.15 / Math.min(th, th0));
      const toLX = (x: number) => pL + (x / xMax) * pW;
      const toLY = (y: number) => pBase - clamp(y / yMax, 0, 1.02) * pH;

      drawPanelFrame(ctx, lBox, lTitle, T);
      drawPanelFrame(ctx, rBox, rTitle, T);

      // Reference box
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.blue, 0.92);
      ctx.lineWidth = 2.0;
      ctx.strokeRect(toLX(0), toLY(1 / th0), toLX(th0) - toLX(0), pBase - toLY(1 / th0));
      ctx.setLineDash([]);

      // Active uniform box
      ctx.fillStyle = rgba(T.crimson, hlRatio ? 0.34 : 0.24);
      ctx.fillRect(toLX(0), toLY(1 / th), toLX(th) - toLX(0), pBase - toLY(1 / th));
      if (hlRatio) {
        ctx.strokeStyle = rgba(T.crimson, 0.26);
        ctx.lineWidth = 8;
        ctx.strokeRect(toLX(0), toLY(1 / th), toLX(th) - toLX(0), pBase - toLY(1 / th));
      }
      ctx.strokeStyle = rgba(T.crimson, hlRatio ? 1 : 0.96);
      ctx.lineWidth = hlRatio ? 3.2 : 2.4;
      ctx.strokeRect(toLX(0), toLY(1 / th), toLX(th) - toLX(0), pBase - toLY(1 / th));

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let x = 0; x <= 4; x++) ctx.fillText(`${x}`, toLX(x), pBase + 16);
      ctx.textAlign = 'right';
      for (const f of [0, 0.5, 1]) ctx.fillText((f * yMax).toFixed(2), pL - 5, toLY(f * yMax) + 4);

      // Right: Log-ratio diagnostic
      const toRX = (x: number) => rL + (x / xMax) * rW;
      const lr = Math.log(th0 / th);
      const yLim = 1.6;
      const toRY = (v: number) => rBase - clamp((v + yLim) / (2 * yLim), 0, 1) * rH;
      const minT = Math.min(th, th0);
      const maxT = Math.max(th, th0);

      // Zero line
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.beginPath();
      ctx.moveTo(rL, toRY(0));
      ctx.lineTo(rR, toRY(0));
      ctx.stroke();

      // Mismatch region
      if (maxT - minT > 0.02) {
        ctx.fillStyle = rgba(T.amber, hlRatio ? 0.34 : 0.22);
        ctx.fillRect(toRX(minT), rTop, toRX(maxT) - toRX(minT), rH);
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(th > th0 ? '+∞ cliff' : '−∞ cliff', 0.5 * (toRX(minT) + toRX(maxT)), rTop + 16);
      }

      // Flat valid log-ratio inside overlap
      if (hlRatio) {
        ctx.strokeStyle = rgba(T.crimson, 0.26);
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toRX(0), toRY(lr));
        ctx.lineTo(toRX(minT), toRY(lr));
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlRatio ? 1 : 0.98);
      ctx.lineWidth = hlRatio ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(lr));
      ctx.lineTo(toRX(minT), toRY(lr));
      ctx.stroke();

      // Vertical cliff line
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(T.crimson, hlRatio ? 1 : 0.9);
      ctx.lineWidth = hlRatio ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.moveTo(toRX(minT), rTop);
      ctx.lineTo(toRX(minT), rBase);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let x = 0; x <= 4; x++) ctx.fillText(`${x}`, toRX(x), rBase + 16);
      ctx.textAlign = 'right';
      for (const yv of [-1, 0, 1]) ctx.fillText(yv.toFixed(0), rL - 5, toRY(yv) + 4);

      badge = 'OUTSIDE: Moving support [0, θ]';
      readout = `Uniform[0, ${th.toFixed(2)}] vs Ref [0, ${th0.toFixed(2)}] · overlap log-ratio = ${lr.toFixed(3)} · breaks at x ∈ (${minT.toFixed(2)}, ${maxT.toFixed(2)})`;
      eqStr = `p(x\\mid\\theta)=\\theta^{-1}\\hl{log-ratio-test}{crimson}{\\mathbf{1}_{0\\le x\\le\\theta}} \\text{ — indicator couples } x \\text{ and } \\theta`;
    } else {
      const xSpan = s3State.counter === 'cauchy' ? 5.2 : 4.5;
      const toLX = (x: number) => pL + ((x + xSpan) / (2 * xSpan)) * pW;
      const toRX = (x: number) => rL + ((x + xSpan) / (2 * xSpan)) * rW;

      let pdfCur: (x: number) => number;
      let pdfRef: (x: number) => number;
      let basisFn: (x: number) => number[];
      let basisDesc = '';

      if (s3State.counter === 'studentt') {
        const nu = p1;
        const sig = p2;
        lTitle = `Student-t (ν=${nu.toFixed(1)}, σ=${sig.toFixed(2)}) vs. Normal`;
        rTitle = 'Log-Ratio vs. Best-Fit Quadratic in x²';
        pdfCur = (x) => studentTPdf(x, nu, sig);
        pdfRef = (x) => normalPdf(x, 0, sig);
        basisFn = (x) => [1, x * x];
        basisDesc = 'quadratic in $x^2$';
        badge = nu > 25 ? 'Approaches Normal (still outside for unknown ν)' : 'OUTSIDE: ν trapped in log(1 + x²/ν)';
        readout = `Student-t(ν=${nu.toFixed(1)}, σ=${sig.toFixed(2)}) · log-ratio bends logarithmically away from any parabola in x²`;
        eqStr = `\\hl{log-ratio-test}{crimson}{\\log p(x\\mid\\nu)} = -\\tfrac{\\nu+1}{2}\\log(1+x^2/\\nu) + c(\\nu) \\text{ — non-separable!}`;
      } else if (s3State.counter === 'cauchy') {
        const x0 = p1;
        const gam = p2;
        lTitle = `Cauchy (x₀=${x0.toFixed(2)}, γ=${gam.toFixed(2)}) vs. Ref (x₀=0)`;
        rTitle = 'Log-Ratio vs. Best-Fit Line in x';
        pdfCur = (x) => cauchyPdf(x, x0, gam);
        pdfRef = (x) => cauchyPdf(x, 0, gam);
        basisFn = (x) => [1, x];
        basisDesc = 'linear in $x$';
        badge = Math.abs(x0) < 0.02 ? 'At x₀ = 0 (ref matches; shift x₀!)' : 'OUTSIDE: wavy log-ratio ≠ linear';
        readout = `Cauchy(x₀=${x0.toFixed(2)}, γ=${gam.toFixed(2)}) · shifting location bends log-ratio instead of tilting a straight line`;
        eqStr = `\\hl{log-ratio-test}{crimson}{\\log\\frac{p(x\\mid x_0)}{p(x\\mid 0)}} = \\log\\frac{\\gamma^2+x^2}{\\gamma^2+(x-x_0)^2} \\neq (\\eta-\\eta_0)T(x)`;
      } else {
        const delta = p1;
        const sig = p2;
        lTitle = `Gaussian Mix (δ=${delta.toFixed(2)}, σ=${sig.toFixed(2)}) vs. Single N`;
        rTitle = 'Log-Ratio log cosh(δx/σ²) vs. Parabola';
        pdfCur = (x) => 0.5 * (normalPdf(x, -delta, sig) + normalPdf(x, delta, sig));
        pdfRef = (x) => normalPdf(x, 0, sig);
        basisFn = (x) => [1, x * x];
        basisDesc = 'quadratic in $x^2$';
        badge = isInside ? 'δ = 0 → Collapses INSIDE Normal!' : 'OUTSIDE: δ & x coupled inside log cosh';
        readout = `Gaussian Mixture(δ=${delta.toFixed(2)}, σ=${sig.toFixed(2)}) · ${isInside ? 'degenerate N(0, σ²) inside family' : 'log cosh flattens linearly vs. parabola'}`;
        eqStr = `\\hl{log-ratio-test}{crimson}{\\log\\frac{p(x\\mid\\delta)}{p(x\\mid 0)}} = \\log\\cosh\\!\\left(\\frac{\\delta x}{\\sigma^2}\\right) - \\frac{\\delta^2}{2\\sigma^2}`;
      }

      drawPanelFrame(ctx, lBox, lTitle, T);
      drawPanelFrame(ctx, rBox, rTitle, T);

      const nS = 140;
      const xs: number[] = [];
      const ysCur: number[] = [];
      const ysRef: number[] = [];
      const lrs: number[] = [];
      let yMax = 0.05;
      for (let i = 0; i <= nS; i++) {
        const x = -xSpan + (2 * xSpan * i) / nS;
        const yc = pdfCur(x);
        const yr = pdfRef(x);
        xs.push(x);
        ysCur.push(yc);
        ysRef.push(yr);
        yMax = Math.max(yMax, yc, yr);
        const lr =
          s3State.counter === 'mixture'
            ? logCosh((p1 * x) / (p2 * p2)) - (p1 * p1) / (2 * p2 * p2)
            : Math.log(Math.max(1e-300, yc) / Math.max(1e-300, yr));
        lrs.push(lr);
      }
      yMax *= 1.18;
      const toLY = (y: number) => pBase - clamp(y / yMax, 0, 1.02) * pH;

      // Reference curve
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.blue, hlRatio ? 0.52 : 0.92);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i <= nS; i++) {
        if (i === 0) ctx.moveTo(toLX(xs[i]), toLY(ysRef[i]));
        else ctx.lineTo(toLX(xs[i]), toLY(ysRef[i]));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Active curve
      ctx.beginPath();
      ctx.moveTo(toLX(xs[0]), pBase);
      for (let i = 0; i <= nS; i++) ctx.lineTo(toLX(xs[i]), toLY(ysCur[i]));
      ctx.lineTo(toLX(xs[nS]), pBase);
      ctx.closePath();
      ctx.fillStyle = rgba(mainCol, hlRatio ? 0.3 : 0.2);
      ctx.fill();

      if (hlRatio) {
        ctx.strokeStyle = rgba(mainCol, 0.26);
        ctx.lineWidth = 9;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= nS; i++) {
          if (i === 0) ctx.moveTo(toLX(xs[i]), toLY(ysCur[i]));
          else ctx.lineTo(toLX(xs[i]), toLY(ysCur[i]));
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(mainCol, hlRatio ? 1 : 0.98);
      ctx.lineWidth = hlRatio ? 3.5 : 2.4;
      ctx.beginPath();
      for (let i = 0; i <= nS; i++) {
        if (i === 0) ctx.moveTo(toLX(xs[i]), toLY(ysCur[i]));
        else ctx.lineTo(toLX(xs[i]), toLY(ysCur[i]));
      }
      ctx.stroke();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const xv of [-4, -2, 0, 2, 4]) ctx.fillText(`${xv}`, toLX(xv), pBase + 16);
      ctx.textAlign = 'right';
      for (const f of [0, 0.5, 1]) ctx.fillText((f * yMax).toFixed(2), pL - 5, toLY(f * yMax) + 4);

      // Right panel: Log-ratio vs best-fit exp-family basis
      const coef = fitOls(xs, lrs, basisFn);
      const fitYs = xs.map((x) => {
        const phi = basisFn(x);
        return phi.reduce((acc, v, k) => acc + v * coef[k], 0);
      });
      let lrMin = Math.min(...lrs, ...fitYs, -0.5);
      let lrMax = Math.max(...lrs, ...fitYs, 0.5);
      const lrPad = Math.max(0.25, (lrMax - lrMin) * 0.16);
      lrMin -= lrPad;
      lrMax += lrPad;
      const toRY = (v: number) => rBase - ((v - lrMin) / (lrMax - lrMin)) * rH;

      // Zero axis
      if (lrMin < 0 && lrMax > 0) {
        ctx.strokeStyle = rgba(T.border, 0.9);
        ctx.beginPath();
        ctx.moveTo(rL, toRY(0));
        ctx.lineTo(rR, toRY(0));
        ctx.stroke();
      }

      // Compute RMS residual
      let rss = 0;
      for (let i = 0; i <= nS; i++) rss += (lrs[i] - fitYs[i]) ** 2;
      const rms = Math.sqrt(rss / (nS + 1));

      // Shaded mismatch area
      ctx.beginPath();
      for (let i = 0; i <= nS; i++) {
        if (i === 0) ctx.moveTo(toRX(xs[i]), toRY(lrs[i]));
        else ctx.lineTo(toRX(xs[i]), toRY(lrs[i]));
      }
      for (let i = nS; i >= 0; i--) ctx.lineTo(toRX(xs[i]), toRY(fitYs[i]));
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, hlRatio ? 0.34 : 0.22);
      ctx.fill();

      // Dashed EF fit
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.blue, 0.95);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (let i = 0; i <= nS; i++) {
        if (i === 0) ctx.moveTo(toRX(xs[i]), toRY(fitYs[i]));
        else ctx.lineTo(toRX(xs[i]), toRY(fitYs[i]));
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // True log-ratio
      if (hlRatio) {
        ctx.strokeStyle = rgba(mainCol, 0.26);
        ctx.lineWidth = 9;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= nS; i++) {
          if (i === 0) ctx.moveTo(toRX(xs[i]), toRY(lrs[i]));
          else ctx.lineTo(toRX(xs[i]), toRY(lrs[i]));
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(mainCol, hlRatio ? 1 : 0.98);
      ctx.lineWidth = hlRatio ? 3.5 : 2.5;
      ctx.beginPath();
      for (let i = 0; i <= nS; i++) {
        if (i === 0) ctx.moveTo(toRX(xs[i]), toRY(lrs[i]));
        else ctx.lineTo(toRX(xs[i]), toRY(lrs[i]));
      }
      ctx.stroke();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const xv of [-4, -2, 0, 2, 4]) ctx.fillText(`${xv}`, toRX(xv), rBase + 16);
      ctx.textAlign = 'right';
      ctx.fillText(lrMax.toFixed(1), rL - 5, toRY(lrMax) + 4);
      ctx.fillText(lrMin.toFixed(1), rL - 5, toRY(lrMin) + 4);

      drawTextPill(
        ctx,
        [{ text: `gap RMS = ${rms.toFixed(3)} vs. ${basisDesc.replace(/\$/g, '')}`, color: rgba(mainCol, 0.96) }],
        rBox.x + 8,
        rBox.y + 7,
        rgba(T.bg, 0.88),
      );
    }

    drawTextPill(ctx, [{ text: badge, color: rgba(mainCol, 0.96) }], lBox.x + 8, lBox.y + 7, rgba(T.bg, 0.88));
    ef3Readout.textContent = readout;
    ef3Eq.innerHTML = `<span>${renderTextWithMath(`$${eqStr}$`)}</span>`;
  }

  s3ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.mode = (btn.dataset.mode as 'glm' | 'counter') ?? 'glm';
      if (s3State.mode === 'glm') {
        s3State.p1 = 1.2;
        s3State.p2 = 0.0;
      } else {
        if (s3State.counter === 'uniform') {
          s3State.p1 = 3.0;
          s3State.p2 = 2.0;
        } else if (s3State.counter === 'studentt') {
          s3State.p1 = 2.5;
          s3State.p2 = 1.0;
        } else if (s3State.counter === 'cauchy') {
          s3State.p1 = 1.2;
          s3State.p2 = 1.0;
        } else {
          s3State.p1 = 1.5;
          s3State.p2 = 1.0;
        }
      }
      syncS3Controls();
      drawStage3();
    });
  });

  s3GlmBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3GlmBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.glm = (btn.dataset.glm as GlmFamily) ?? 'bernoulli';
      syncS3Controls();
      drawStage3();
    });
  });

  s3CounterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3CounterBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.counter = (btn.dataset.counter as CounterKind) ?? 'uniform';
      if (s3State.counter === 'uniform') {
        s3State.p1 = 3.0;
        s3State.p2 = 2.0;
      } else if (s3State.counter === 'studentt') {
        s3State.p1 = 2.5;
        s3State.p2 = 1.0;
      } else if (s3State.counter === 'cauchy') {
        s3State.p1 = 1.2;
        s3State.p2 = 1.0;
      } else {
        s3State.p1 = 1.5;
        s3State.p2 = 1.0;
      }
      syncS3Controls();
      drawStage3();
    });
  });

  slEf3P1.addEventListener('input', () => {
    s3State.p1 = Number(slEf3P1.value);
    drawStage3();
  });
  slEf3P2.addEventListener('input', () => {
    s3State.p2 = Number(slEf3P2.value);
    drawStage3();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-ef1-base').style.background = rgba(T.subtle, 0.72);
    q('#sw-ef1-tilt').style.background = rgba(T.teal, 0.9);
    q('#sw-ef1-A').style.background = rgba(T.blue, 0.95);
    q('#sw-ef1-tan').style.background = rgba(T.amber, 0.95);
    q('#sw-ef2-max').style.background = rgba(T.blue, 0.85);
    q('#sw-ef2-cand').style.background = rgba(T.teal, 0.9);
    q('#sw-ef2-gap').style.background = rgba(T.crimson, 0.92);
    syncS3Swatches();
  }

  function redrawAll() {
    syncSwatches();
    drawTilt();
    drawMaxEnt();
    drawStage3();
  }

  syncS1Slider();
  syncS2Controls();
  syncS3Controls();
  redrawAll();

  let lastW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawTilt();
    drawMaxEnt();
    drawStage3();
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
    stopS1Sweep();
    s2Canvas.removeEventListener('pointerdown', onS2Down);
    s2Canvas.removeEventListener('pointermove', onS2Move);
    s2Canvas.removeEventListener('pointerup', onS2Up);
    s2Canvas.removeEventListener('pointercancel', onS2Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
