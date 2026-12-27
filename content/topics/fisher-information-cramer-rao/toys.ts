import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath, renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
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

function sampleBinomial(n: number, p: number, rng: () => number): number {
  let k = 0;
  for (let i = 0; i < n; i++) if (rng() < p) k++;
  return k;
}

/** Knuth exact sampler for modest lambda. */
function samplePoisson(lam: number, rng: () => number): number {
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= Math.max(1e-12, rng());
  } while (p > L);
  return k - 1;
}

function computeMedianSorted(sorted: number[]): number {
  const n = sorted.length;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

function computeTrimmedMeanSorted(sorted: number[], trimFrac: number): number {
  const n = sorted.length;
  const k = Math.floor(n * trimFrac);
  let s = 0;
  const count = n - 2 * k;
  for (let i = k; i < n - k; i++) s += sorted[i];
  return s / Math.max(1, count);
}

/** Beta(0.5, 0.5) CDF via arcsine identity: (2/pi)*asin(sqrt(p)). */
function jeffreysCoinCdf(p: number): number {
  return (2 / Math.PI) * Math.asin(Math.sqrt(clamp(p, 0, 1)));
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

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'fi-q1':
    'For $n$ Bernoulli flips, $\\mathcal{I}(p) = n / (p(1-p))$. At $p_0 = 0.50$, $\\mathcal{I}(0.50) = 40/0.25 = 160.0$ ($\\mathrm{SE} = 0.0791$). At $p_0 = 0.10$, $\\mathcal{I}(0.10) = 40/0.09 = 444.4$ ($\\mathrm{SE} = 0.0474$)&mdash;nearly $2.78\\times$ sharper!',
  'fi-q2':
    'The basic $1/\\mathcal{I}(\\theta)$ Cram&eacute;r&ndash;Rao speed limit applies to <em>unbiased</em> estimators. Shrinking $\\bar{x}$ by $0.75$ cuts variance to $0.75^2/n$ at the cost of bias $b(\\mu_0) = -0.25\\mu_0$. It wins near $\\mu_0 = 0$, but its squared bias $(\\alpha\\mu_0)^2$ ruins $\\mathrm{MSE}$ as soon as $\\mu_0$ shifts away from zero.',
  'fi-q3':
    'Under $p = \\sin^2\\phi$, the Jacobian is $dp/d\\phi = 2\\sqrt{p(1-p)}$, so Fisher information transforms to $\\mathcal{I}(\\phi) = \\mathcal{I}(p)(dp/d\\phi)^2 = \\frac{1}{p(1-p)}\\cdot 4p(1-p) = 4$. Thus Jeffreys&rsquo; prior $p_J(\\phi) \\propto \\sqrt{\\mathcal{I}(\\phi)}$ is a flat constant $2/\\pi$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'fisher-info': {
    label: 'Expected Fisher Information',
    tip: 'Average sharpness across repeated samples; each independent draw adds curvature, so $\\mathcal{I}(\\theta)$ grows linearly with $n$ and surges near rare-event boundaries.',
    color: 'purple',
  },
  'osculating-curvature': {
    label: 'Negative Curvature',
    tip: 'Downward bending at the summit measures how fast plausibility collapses; steeper parabola walls pin $\\hat{\\theta}$ tightly, unless a boundary spike sends curvature to $\\infty$.',
    color: 'amber',
  },
  'cr-se-band': {
    label: 'Half-Nat SE Band',
    tip: 'Half-width where the osculating parabola drops by $-0.5$ nats; shrinking only as $1/\\sqrt{n}$, quadrupling sample size cuts this uncertainty band merely in half.',
    color: 'blue',
  },
  'bias-discount': {
    label: 'Bias-Slope Factor',
    tip: 'Shrinking by $(1-\\alpha)$ sets $b\'(\\mu) = -\\alpha$, multiplying the variance floor by $(1-\\alpha)^2$ so biased estimators can legally undercut the unbiased limit near zero.',
    color: 'amber',
  },
  'bias-penalty': {
    label: 'Squared Bias Penalty',
    tip: 'Systematic offset $b(\\theta)^2$ vanishes at $\\mu_0 = 0$ but grows quadratically off-center, quickly pushing total $\\mathrm{MSE}$ past the unbiased Sample Mean.',
    color: 'crimson',
  },
  'jeffreys-density': {
    label: 'Jeffreys Prior Density',
    tip: 'Weighting by $\\sqrt{\\mathcal{I}(\\theta)}$ allocates equal prior mass per distinguishable Fisher step, keeping interval probabilities identical across any smooth coordinate relabeling.',
    color: 'teal',
  },
  'jacobian-stretch': {
    label: 'Jacobian Stretch Factor',
    tip: 'Tracks how relabeling stretches or squeezes axis ticks; multiplying by $|d\\theta/d\\psi|$ preserves probability area so Jeffreys stays invariant where naive flat priors warp.',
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

  // =========================================================================
  // Stage 01 — Log-Likelihood Crest & Osculating Curvature Parabola
  // =========================================================================
  type ModelKey = 'bernoulli' | 'normal' | 'poisson';
  const s1Canvas = q<HTMLCanvasElement>('#canvas-fi-crest');
  const fi1ModelBtns = qa<HTMLButtonElement>('.fi1-model');
  const btnFi1Resample = q<HTMLButtonElement>('#btn-fi1-resample');
  const slFi1N = q<HTMLInputElement>('#sl-fi1-n');
  const slFi1Theta = q<HTMLInputElement>('#sl-fi1-theta');
  const lblFi1Theta = q<HTMLElement>('#lbl-fi1-theta');
  const valFi1N = q<HTMLElement>('#val-fi1-n');
  const valFi1Theta = q<HTMLElement>('#val-fi1-theta');
  const fi1Readout = q<HTMLElement>('#fi1-readout');
  const fi1Eq = q<HTMLElement>('#fi1-eq');

  interface ModelSpec {
    label: string;
    paramLabel: string;
    sym: string;
    minT: number;
    maxT: number;
    stepT: number;
    defaultT: number;
    domMin: number;
    domMax: number;
    infoAt: (n: number, th: number) => number;
  }

  const MODELS: Record<ModelKey, ModelSpec> = {
    bernoulli: {
      label: 'Bernoulli Coin',
      paramLabel: 'True probability $p_0$',
      sym: 'p',
      minT: 0.06,
      maxT: 0.94,
      stepT: 0.02,
      defaultT: 0.5,
      domMin: 0.015,
      domMax: 0.985,
      infoAt: (n, p) => n / (p * (1 - p)),
    },
    normal: {
      label: 'Normal Mean (σ=1)',
      paramLabel: 'True mean $\\mu_0$',
      sym: '\\mu',
      minT: -2.0,
      maxT: 2.0,
      stepT: 0.1,
      defaultT: 0.0,
      domMin: -2.6,
      domMax: 2.6,
      infoAt: (n) => n,
    },
    poisson: {
      label: 'Poisson Rate',
      paramLabel: 'True rate $\\lambda_0$',
      sym: '\\lambda',
      minT: 0.6,
      maxT: 6.0,
      stepT: 0.2,
      defaultT: 2.0,
      domMin: 0.25,
      domMax: 7.5,
      infoAt: (n, lam) => n / lam,
    },
  };

  const s1State = {
    model: 'bernoulli' as ModelKey,
    n: 40,
    theta0: 0.5,
    seed: 1042,
    k: 24,
    sumX: 24,
    xBar: 0.12,
  };

  function resampleS1() {
    const rng = createSeededRng(s1State.seed);
    const { model, n, theta0 } = s1State;
    if (model === 'bernoulli') {
      // Initial default seed yields exact textbook k=24/40 (phat=0.60) matching code twin
      if (s1State.seed === 1042 && n === 40 && Math.abs(theta0 - 0.5) < 1e-6) {
        s1State.k = 24;
      } else {
        s1State.k = sampleBinomial(n, theta0, rng);
      }
    } else if (model === 'normal') {
      let s = 0;
      for (let i = 0; i < n; i++) s += theta0 + standardNormalSample(rng);
      s1State.xBar = s / n;
    } else {
      let s = 0;
      for (let i = 0; i < n; i++) s += samplePoisson(theta0, rng);
      s1State.sumX = s;
    }
  }
  resampleS1();

  function relLogLik(model: ModelKey, n: number, th: number, hat: number, k: number, sumX: number): number {
    if (model === 'bernoulli') {
      const p = clamp(th, 1e-6, 1 - 1e-6);
      const t1 = k > 0 ? k * Math.log(p / (k / n)) : 0;
      const t2 = n - k > 0 ? (n - k) * Math.log((1 - p) / ((n - k) / n)) : 0;
      return t1 + t2;
    }
    if (model === 'normal') {
      return -0.5 * n * (th - hat) * (th - hat);
    }
    const lam = Math.max(1e-6, th);
    const t1 = sumX > 0 ? sumX * Math.log(lam / (sumX / n)) : 0;
    return t1 - n * (lam - sumX / n);
  }

  function drawCrest() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const spec = MODELS[s1State.model];
    const { model, n, theta0, k, sumX, xBar } = s1State;

    const rawHat = model === 'bernoulli' ? k / n : model === 'normal' ? xBar : sumX / n;
    const atBoundary =
      (model === 'bernoulli' && (k === 0 || k === n)) ||
      (model === 'poisson' && sumX === 0);

    const iTrue = spec.infoAt(n, theta0);
    const seTrue = 1 / Math.sqrt(iTrue);
    const iObs = atBoundary ? Infinity : spec.infoAt(n, rawHat);
    const seObs = atBoundary ? 0 : 1 / Math.sqrt(iObs);

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 226 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Log-likelihood crest + osculating parabola
    const isHlFisher = activeHl === 'fisher-info';
    const isHlCurv = activeHl === 'osculating-curvature';
    const isHlBand = activeHl === 'cr-se-band';
    const dimS1Left = isHlFisher || isHlCurv || isHlBand;
    drawPanelFrame(ctx, lBox, `Log-Likelihood Hilltop & Osculating Parabola (n = ${n})`, T);
    if (isHlBand || isHlCurv) {
      ctx.strokeStyle = rgba(isHlBand ? T.blue : T.amber, 0.72);
      ctx.lineWidth = 2;
      ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);
    }

    const spanHalf = atBoundary
      ? Math.max(0.2, seTrue * 4.2)
      : Math.max(model === 'bernoulli' ? 0.14 : 0.35, seObs * 4.0);
    const center = atBoundary ? theta0 : rawHat;
    const xLo = Math.max(spec.domMin, center - spanHalf);
    const xHi = Math.min(spec.domMax, center + spanHalf);
    const yMin = -6.0;
    const yMax = 0.6;

    const plotL = lBox.x + 36;
    const plotR = lBox.x + lBox.w - 14;
    const plotT = lBox.y + 18;
    const plotB = lBox.y + lBox.h - 26;
    const toLX = (th: number) => plotL + ((th - xLo) / (xHi - xLo)) * (plotR - plotL);
    const toLY = (val: number) => plotB - ((val - yMin) / (yMax - yMin)) * (plotB - plotT);

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotL, plotT, plotR - plotL, plotB - plotT);
    ctx.clip();

    // Shaded +-1/sqrt(I_obs) band
    if (!atBoundary) {
      const bx1 = toLX(rawHat - seObs);
      const bx2 = toLX(rawHat + seObs);
      ctx.fillStyle = rgba(T.blue, isHlBand ? 0.28 : dimS1Left ? 0.06 : 0.14);
      ctx.fillRect(bx1, plotT, bx2 - bx1, plotB - plotT);
      if (isHlBand) {
        ctx.strokeStyle = rgba(T.blue, 0.26);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(bx1, plotT);
        ctx.lineTo(bx1, plotB);
        ctx.moveTo(bx2, plotT);
        ctx.lineTo(bx2, plotB);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.blue, isHlBand ? 0.98 : dimS1Left ? 0.25 : 0.55);
      ctx.lineWidth = isHlBand ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(bx1, plotT);
      ctx.lineTo(bx1, plotB);
      ctx.moveTo(bx2, plotT);
      ctx.lineTo(bx2, plotB);
      ctx.stroke();
    }

    // Horizontal reference at 0 and -0.5 nats
    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotL, toLY(0));
    ctx.lineTo(plotR, toLY(0));
    ctx.stroke();

    if (isHlBand) {
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(plotL, toLY(-0.5));
      ctx.lineTo(plotR, toLY(-0.5));
      ctx.stroke();
    }
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = rgba(T.blue, isHlBand ? 1.0 : dimS1Left ? 0.32 : 0.72);
    ctx.lineWidth = isHlBand ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(plotL, toLY(-0.5));
    ctx.lineTo(plotR, toLY(-0.5));
    ctx.stroke();
    ctx.setLineDash([]);

    // True theta_0 vertical guide
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.crimson, dimS1Left ? 0.38 : 0.85);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toLX(theta0), plotT);
    ctx.lineTo(toLX(theta0), plotB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Exact relative log-likelihood curve
    const steps = 160;
    ctx.strokeStyle = rgba(T.teal, dimS1Left ? 0.36 : 0.98);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const th = xLo + (i / steps) * (xHi - xLo);
      const val = relLogLik(model, n, th, rawHat, k, sumX);
      const px = toLX(th);
      const py = toLY(val);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Osculating parabola q(theta) = -0.5 * I_obs * (theta - hat)^2
    if (!atBoundary) {
      const drawParabola = () => {
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const th = xLo + (i / steps) * (xHi - xLo);
          const qv = -0.5 * iObs * (th - rawHat) * (th - rawHat);
          const px = toLX(th);
          const py = toLY(qv);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };
      if (isHlCurv) {
        ctx.strokeStyle = rgba(T.amber, 0.28);
        ctx.lineWidth = 8.5;
        drawParabola();
      }
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = rgba(T.amber, isHlCurv ? 1.0 : dimS1Left ? 0.28 : 0.96);
      ctx.lineWidth = isHlCurv ? 3.4 : 2.2;
      drawParabola();
      ctx.setLineDash([]);

      // Mark the exact half-nat kiss points at hat +/- 1/sqrt(I_obs)
      for (const sgn of [-1, 1]) {
        const px = toLX(rawHat + sgn * seObs);
        const py = toLY(-0.5);
        if (isHlBand) {
          ctx.fillStyle = rgba(T.blue, 0.28);
          ctx.beginPath();
          ctx.arc(px, py, 9.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.blue, isHlBand ? 1.0 : dimS1Left ? 0.35 : 1.0);
        ctx.beginPath();
        ctx.arc(px, py, isHlBand ? 5.8 : 4.0, 0, Math.PI * 2);
        ctx.fill();
        if (isHlBand) {
          ctx.strokeStyle = rgba(T.bg, 1);
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }

    // Peak dot at MLE
    ctx.fillStyle = rgba(T.teal, dimS1Left ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(toLX(rawHat), toLY(0), 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();

    // Axes ticks & labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [0, -0.5, -2, -4, -6]) {
      ctx.fillText(yv === -0.5 ? '-½' : `${yv}`, plotL - 5, toLY(yv) + 4);
    }
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const th = xLo + (i / 4) * (xHi - xLo);
      ctx.fillText(th.toFixed(2), toLX(th), plotB + 15);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.blue, isHlBand ? 1.0 : dimS1Left ? 0.4 : 0.92);
    ctx.font = `${isHlBand ? '700' : '600'} 10px system-ui, -apple-system, sans-serif`;
    ctx.fillText('Δq = −½ nat', plotL + 4, toLY(-0.5) - 5);

    const pillLines = atBoundary
      ? [
          { text: `Boundary MLE! I_obs = ∞`, color: rgba(T.crimson, 0.96) },
          { text: `True SE = ${seTrue.toFixed(4)}`, color: rgba(T.teal, 0.96) },
        ]
      : [
          { text: `I_obs = ${iObs.toFixed(1)}`, color: rgba(T.amber, 0.98) },
          { text: `±SE = ±${seObs.toFixed(4)}`, color: rgba(T.blue, 0.96) },
        ];
    drawTextPill(ctx, pillLines, lBox.x + lBox.w - 8, lBox.y + 8, rgba(T.bg, 0.88), 'right');

    // Right panel: Expected Fisher Information curve I(theta)
    drawPanelFrame(ctx, rBox, `Fisher Information I(θ) Across Domain`, T);
    if (isHlFisher) {
      ctx.strokeStyle = rgba(T.purple, 0.72);
      ctx.lineWidth = 2;
      ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);
    }

    const rpL = rBox.x + 42;
    const rpR = rBox.x + rBox.w - 14;
    const rpT = rBox.y + 20;
    const rpB = rBox.y + rBox.h - 26;

    const dLo = model === 'bernoulli' ? 0.06 : model === 'normal' ? -2.2 : 0.4;
    const dHi = model === 'bernoulli' ? 0.94 : model === 'normal' ? 2.2 : 6.5;
    let iMax = 0;
    for (let i = 0; i <= 100; i++) {
      const th = dLo + (i / 100) * (dHi - dLo);
      iMax = Math.max(iMax, spec.infoAt(n, th));
    }
    iMax = model === 'normal' ? n * 1.55 : iMax * 1.08;
    const toRX = (th: number) => rpL + ((th - dLo) / (dHi - dLo)) * (rpR - rpL);
    const toRY = (iv: number) => rpB - (clamp(iv, 0, iMax) / iMax) * (rpB - rpT);

    // Subtle shaded area under I(theta)
    ctx.beginPath();
    ctx.moveTo(toRX(dLo), rpB);
    for (let i = 0; i <= 100; i++) {
      const th = dLo + (i / 100) * (dHi - dLo);
      ctx.lineTo(toRX(th), toRY(spec.infoAt(n, th)));
    }
    ctx.lineTo(toRX(dHi), rpB);
    ctx.closePath();
    ctx.fillStyle = rgba(T.purple, isHlFisher ? 0.30 : dimS1Left ? 0.06 : 0.14);
    ctx.fill();

    // Curve line
    const drawInfoCurve = () => {
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const th = dLo + (i / 100) * (dHi - dLo);
        const px = toRX(th);
        const py = toRY(spec.infoAt(n, th));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (isHlFisher) {
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 8.5;
      drawInfoCurve();
    }
    ctx.strokeStyle = rgba(T.purple, isHlFisher ? 1.0 : dimS1Left ? 0.35 : 0.96);
    ctx.lineWidth = isHlFisher ? 3.6 : 2.4;
    drawInfoCurve();

    // True theta_0 dot
    const tx0 = toRX(clamp(theta0, dLo, dHi));
    const ty0 = toRY(iTrue);
    ctx.strokeStyle = rgba(T.crimson, isHlFisher ? 0.72 : dimS1Left ? 0.25 : 0.45);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tx0, rpB);
    ctx.lineTo(tx0, ty0);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = rgba(T.crimson, isHlFisher ? 1.0 : dimS1Left ? 0.42 : 1.0);
    ctx.beginPath();
    ctx.arc(tx0, ty0, isHlFisher ? 6.2 : 5.2, 0, Math.PI * 2);
    ctx.fill();

    // Observed hat marker
    if (!atBoundary) {
      const hx = toRX(clamp(rawHat, dLo, dHi));
      const hy = toRY(iObs);
      if (isHlCurv) {
        ctx.fillStyle = rgba(T.amber, 0.30);
        ctx.beginPath();
        ctx.arc(hx, hy, 11.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.amber, isHlCurv ? 1.0 : dimS1Left ? 0.35 : 1.0);
      ctx.beginPath();
      ctx.arc(hx, hy, isHlCurv ? 6.8 : 4.4, 0, Math.PI * 2);
      ctx.fill();
      if (isHlCurv) {
        ctx.strokeStyle = rgba(T.bg, 1);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    drawTextPill(
      ctx,
      [
        { text: `I(θ₀) = ${iTrue.toFixed(1)}`, color: rgba(T.crimson, 0.96) },
        { text: `CR SE = ${seTrue.toFixed(4)}`, color: rgba(T.purple, 0.98) },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('0', rpL - 5, rpB + 4);
    ctx.fillText(`${Math.round(iMax / 2)}`, rpL - 5, toRY(iMax / 2) + 4);
    ctx.fillText(`${Math.round(iMax)}`, rpL - 5, toRY(iMax) + 4);
    ctx.textAlign = 'center';
    for (let i = 0; i <= 3; i++) {
      const th = dLo + (i / 3) * (dHi - dLo);
      ctx.fillText(th.toFixed(model === 'normal' ? 1 : 2), toRX(th), rpB + 15);
    }

    const formulaTxt =
      model === 'bernoulli'
        ? `\\hl{fisher-info}{purple}{\\mathcal{I}(p)} = \\frac{n}{p(1-p)} = ${iTrue.toFixed(1)}`
        : model === 'normal'
          ? `\\hl{fisher-info}{purple}{\\mathcal{I}(\\mu)} = \\frac{n}{\\sigma^2} = ${iTrue.toFixed(1)}`
          : `\\hl{fisher-info}{purple}{\\mathcal{I}(\\lambda)} = \\frac{n}{\\lambda} = ${iTrue.toFixed(1)}`;
    const sampleTxt =
      model === 'bernoulli'
        ? `k=${k}/${n} (p̂=${rawHat.toFixed(3)})`
        : model === 'normal'
          ? `x̄=${rawHat.toFixed(3)}`
          : `∑x=${sumX} (λ̂=${rawHat.toFixed(3)})`;

    valFi1N.textContent = `${n}`;
    valFi1Theta.textContent = theta0.toFixed(model === 'normal' ? 1 : 2);
    lblFi1Theta.innerHTML = renderTextWithMath(spec.paramLabel);
    fi1Readout.textContent = `${spec.label} · ${sampleTxt} · I(θ₀)=${iTrue.toFixed(1)} · SE_CR=${seTrue.toFixed(4)} · ${atBoundary ? 'I_obs=∞ (boundary!)' : `I_obs=${iObs.toFixed(1)}, SE_obs=${seObs.toFixed(4)}`}`;
    fi1Eq.innerHTML = renderInlineMath(
      `${formulaTxt}, \\qquad \\mathrm{SE}_{\\mathrm{CR}} = \\hl{cr-se-band}{blue}{\\frac{1}{\\sqrt{${iTrue.toFixed(1)}}}} = ${seTrue.toFixed(4)}${atBoundary ? ', \\qquad \\hat{' + spec.sym + '}\\text{ on boundary!}' : `, \\qquad \\hl{osculating-curvature}{amber}{\\mathcal{I}_{\\mathrm{obs}}(\\hat{${spec.sym}})} = ${iObs.toFixed(1)}`}`,
    );
  }

  function applyModel(m: ModelKey) {
    s1State.model = m;
    const spec = MODELS[m];
    s1State.theta0 = spec.defaultT;
    slFi1Theta.min = `${spec.minT}`;
    slFi1Theta.max = `${spec.maxT}`;
    slFi1Theta.step = `${spec.stepT}`;
    slFi1Theta.value = `${spec.defaultT}`;
    fi1ModelBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.model === m ? 'true' : 'false'));
    resampleS1();
    drawCrest();
  }

  fi1ModelBtns.forEach((btn) => {
    btn.addEventListener('click', () => applyModel((btn.dataset.model as ModelKey) ?? 'bernoulli'));
  });
  btnFi1Resample.addEventListener('click', () => {
    s1State.seed += 37;
    resampleS1();
    drawCrest();
  });
  slFi1N.addEventListener('input', () => {
    s1State.n = Number(slFi1N.value);
    resampleS1();
    drawCrest();
  });
  slFi1Theta.addEventListener('input', () => {
    s1State.theta0 = Number(slFi1Theta.value);
    resampleS1();
    drawCrest();
  });

  // =========================================================================
  // Stage 02 — Monte Carlo Estimator Race (1,000 draws vs. CR Floor)
  // =========================================================================
  type DistKey = 'normal' | 'laplace';
  const s2Canvas = q<HTMLCanvasElement>('#canvas-fi-race');
  const fi2DistBtns = qa<HTMLButtonElement>('.fi2-dist');
  const btnFi2Bias = q<HTMLButtonElement>('#btn-fi2-biastrip');
  const btnFi2Reseed = q<HTMLButtonElement>('#btn-fi2-reseed');
  const slFi2N = q<HTMLInputElement>('#sl-fi2-n');
  const slFi2Alpha = q<HTMLInputElement>('#sl-fi2-alpha');
  const slFi2Mu = q<HTMLInputElement>('#sl-fi2-mu');
  const valFi2N = q<HTMLElement>('#val-fi2-n');
  const valFi2Alpha = q<HTMLElement>('#val-fi2-alpha');
  const valFi2Mu = q<HTMLElement>('#val-fi2-mu');
  const fi2Readout = q<HTMLElement>('#fi2-readout');
  const fi2Eq = q<HTMLElement>('#fi2-eq');

  const s2State = {
    dist: 'normal' as DistKey,
    n: 20,
    alpha: 0.25,
    mu0: 0.0,
    seed: 20261,
  };

  interface EstResult {
    name: string;
    short: string;
    color: RGB;
    vals: Float64Array;
    variance: number;
    bias: number;
    bias2: number;
    mse: number;
  }

  // Cache base centered draws for fast slider response when only alpha/mu0 move
  let cachedKey = '';
  let cachedMean = new Float64Array(0);
  let cachedMed = new Float64Array(0);
  let cachedTrim = new Float64Array(0);

  function getBaseDraws(dist: DistKey, n: number, seed: number): void {
    const key = `${dist}|${n}|${seed}`;
    if (key === cachedKey) return;
    cachedKey = key;
    const R = 1000;
    const rng = createSeededRng(seed);
    cachedMean = new Float64Array(R);
    cachedMed = new Float64Array(R);
    cachedTrim = new Float64Array(R);
    const bLap = 1 / Math.SQRT2;
    const buf = new Array<number>(n);

    for (let r = 0; r < R; r++) {
      let s = 0;
      for (let i = 0; i < n; i++) {
        let v: number;
        if (dist === 'normal') {
          v = standardNormalSample(rng);
        } else {
          const u = rng() - 0.5;
          const mag = Math.max(1e-12, 1 - 2 * Math.abs(u));
          v = -bLap * Math.sign(u) * Math.log(mag);
        }
        buf[i] = v;
        s += v;
      }
      buf.sort((a, b) => a - b);
      cachedMean[r] = s / n;
      cachedMed[r] = computeMedianSorted(buf);
      cachedTrim[r] = computeTrimmedMeanSorted(buf, 0.2);
    }
  }

  function summarize(vals: Float64Array, mu0: number): { variance: number; bias: number; bias2: number; mse: number } {
    const R = vals.length;
    let s = 0;
    for (let i = 0; i < R; i++) s += vals[i];
    const m = s / R;
    let v = 0;
    for (let i = 0; i < R; i++) v += (vals[i] - m) ** 2;
    const variance = v / (R - 1);
    const bias = m - mu0;
    const bias2 = bias * bias;
    return { variance, bias, bias2, mse: variance + bias2 };
  }

  function drawRace() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 355;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { dist, n, alpha, mu0, seed } = s2State;
    getBaseDraws(dist, n, seed);
    const R = cachedMean.length;

    const meanVals = new Float64Array(R);
    const medVals = new Float64Array(R);
    const trimVals = new Float64Array(R);
    const shrVals = new Float64Array(R);
    for (let r = 0; r < R; r++) {
      const m = cachedMean[r] + mu0;
      meanVals[r] = m;
      medVals[r] = cachedMed[r] + mu0;
      trimVals[r] = cachedTrim[r] + mu0;
      shrVals[r] = (1 - alpha) * m;
    }

    const crFloor = dist === 'normal' ? 1 / n : 0.5 / n;
    const crSe = Math.sqrt(crFloor);

    const ests: EstResult[] = [
      { name: 'Sample Mean', short: 'Mean', color: T.teal, vals: meanVals, ...summarize(meanVals, mu0) },
      { name: '20% Trimmed', short: 'Trim20', color: T.blue, vals: trimVals, ...summarize(trimVals, mu0) },
      { name: 'Sample Median', short: 'Median', color: T.purple, vals: medVals, ...summarize(medVals, mu0) },
      { name: `Shrink (1−${alpha.toFixed(2)})`, short: 'Shrink', color: T.amber, vals: shrVals, ...summarize(shrVals, mu0) },
    ];

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.52), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: Sampling distributions (smooth KDE ridges + true mu0 + CR band)
    const isHlDiscount = activeHl === 'bias-discount';
    const isHlPenalty = activeHl === 'bias-penalty';
    const isHlFisher2 = activeHl === 'fisher-info';
    const dimS2Sib = isHlDiscount || isHlPenalty || isHlFisher2;
    drawPanelFrame(ctx, lBox, `1,000 Sampling Draws (${dist === 'normal' ? 'Normal σ=1' : 'Laplace b=1/√2'}, n=${n})`, T);

    const span = Math.max(0.75, crSe * 4.4, Math.abs(alpha * mu0) * 1.8 + crSe * 3.0);
    const xLo = mu0 - span;
    const xHi = mu0 + span;
    const plotL = lBox.x + 70;
    const plotR = lBox.x + lBox.w - 14;
    const plotT = lBox.y + 18;
    const plotB = lBox.y + lBox.h - 26;
    const toLX = (v: number) => plotL + ((v - xLo) / (xHi - xLo)) * (plotR - plotL);

    // Shaded CR +-1/sqrt(I) band
    ctx.fillStyle = rgba(isHlFisher2 ? T.purple : T.blue, isHlFisher2 ? 0.24 : dimS2Sib ? 0.06 : 0.12);
    ctx.fillRect(toLX(mu0 - crSe), plotT, toLX(mu0 + crSe) - toLX(mu0 - crSe), plotB - plotT);
    if (isHlFisher2) {
      ctx.strokeStyle = rgba(T.purple, 0.78);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(toLX(mu0 - crSe), plotT);
      ctx.lineTo(toLX(mu0 - crSe), plotB);
      ctx.moveTo(toLX(mu0 + crSe), plotT);
      ctx.lineTo(toLX(mu0 + crSe), plotB);
      ctx.stroke();
    }
    if (isHlPenalty) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(toLX(mu0), plotT);
      ctx.lineTo(toLX(mu0), plotB);
      ctx.stroke();
    }
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.crimson, isHlPenalty ? 1.0 : dimS2Sib ? 0.42 : 0.8);
    ctx.lineWidth = isHlPenalty ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(toLX(mu0), plotT);
    ctx.lineTo(toLX(mu0), plotB);
    ctx.stroke();
    ctx.setLineDash([]);

    const rowH = (plotB - plotT) / 4;
    const bw = Math.max(0.035, crSe * 0.34);

    ests.forEach((est, idx) => {
      const baseY = plotT + (idx + 1) * rowH - 8;
      const isShrinkRow = idx === 3;
      const spotRidge = (isHlDiscount && isShrinkRow) || (isHlPenalty && isShrinkRow);
      // Label on left margin
      ctx.fillStyle = rgba(T.fg, spotRidge ? 1.0 : dimS2Sib ? 0.48 : 0.92);
      ctx.font = `${spotRidge ? '700' : '600'} 11px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(est.short, plotL - 8, baseY - 6);

      // KDE ridge across 72 grid points
      const bins = 72;
      const ys = new Float64Array(bins);
      let yMax = 1e-6;
      for (let b = 0; b < bins; b++) {
        const xv = xLo + (b / (bins - 1)) * (xHi - xLo);
        let d = 0;
        for (let r = 0; r < R; r += 2) {
          const u = (xv - est.vals[r]) / bw;
          if (Math.abs(u) < 3.4) d += Math.exp(-0.5 * u * u);
        }
        ys[b] = d;
        if (d > yMax) yMax = d;
      }

      const maxRidgeH = rowH * 0.72;
      const traceRidge = () => {
        ctx.beginPath();
        ctx.moveTo(plotL, baseY);
        for (let b = 0; b < bins; b++) {
          const px = plotL + (b / (bins - 1)) * (plotR - plotL);
          const py = baseY - (ys[b] / yMax) * maxRidgeH;
          ctx.lineTo(px, py);
        }
        ctx.lineTo(plotR, baseY);
      };
      traceRidge();
      ctx.closePath();
      ctx.fillStyle = rgba(est.color, isHlDiscount && isShrinkRow ? 0.42 : dimS2Sib && !spotRidge ? 0.09 : 0.28);
      ctx.fill();
      if (isHlDiscount && isShrinkRow) {
        traceRidge();
        ctx.strokeStyle = rgba(T.amber, 0.30);
        ctx.lineWidth = 7.5;
        ctx.stroke();
      }
      traceRidge();
      ctx.strokeStyle = rgba(est.color, isHlDiscount && isShrinkRow ? 1.0 : dimS2Sib && !spotRidge ? 0.28 : 0.96);
      ctx.lineWidth = isHlDiscount && isShrinkRow ? 3.0 : 2.0;
      ctx.stroke();

      // Baseline + estimator mean dot
      ctx.strokeStyle = rgba(T.border, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotL, baseY);
      ctx.lineTo(plotR, baseY);
      ctx.stroke();

      const meanX = toLX(clamp(est.bias + mu0, xLo, xHi));
      // Spotlight crimson bias offset vector from true mu0 to shrinkage mean
      if (isHlPenalty && isShrinkRow && Math.abs(est.bias) > 0.015) {
        const muX = toLX(mu0);
        ctx.strokeStyle = rgba(T.crimson, 0.32);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(muX, baseY);
        ctx.lineTo(meanX, baseY);
        ctx.stroke();

        ctx.strokeStyle = rgba(T.crimson, 1.0);
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(muX, baseY);
        ctx.lineTo(meanX, baseY);
        ctx.stroke();

        ctx.fillStyle = rgba(T.crimson, 1.0);
        ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`b=${est.bias.toFixed(2)}`, 0.5 * (muX + meanX), baseY - 12);
      }

      ctx.fillStyle = rgba(est.color, spotRidge ? 1.0 : dimS2Sib ? 0.38 : 1.0);
      ctx.beginPath();
      ctx.arc(meanX, baseY, spotRidge ? 5.2 : 3.8, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 4; i++) {
      const xv = xLo + (i / 4) * (xHi - xLo);
      ctx.fillText(xv.toFixed(2), toLX(xv), plotB + 15);
    }

    // Right panel: Variance + Bias^2 = MSE stacked bars vs. CR floor line
    drawPanelFrame(ctx, rBox, `MSE = Var + Bias² vs. Floor (1/I = ${crFloor.toFixed(4)})`, T);

    const rpL = rBox.x + 62;
    const rpR = rBox.x + rBox.w - 18;
    const rpT = rBox.y + 26;
    const rpB = rBox.y + rBox.h - 28;
    const maxMse = Math.max(crFloor * 2.1, ...ests.map((e) => e.mse * 1.18));
    const toRX = (m: number) => rpL + (clamp(m, 0, maxMse) / maxMse) * (rpR - rpL);
    const barGap = (rpB - rpT) / 4;
    const barH = Math.min(26, barGap * 0.56);

    // Subtle vertical grid
    ctx.strokeStyle = rgba(T.border, 0.45);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const gv = (i / 3) * maxMse;
      ctx.beginPath();
      ctx.moveTo(toRX(gv), rpT - 6);
      ctx.lineTo(toRX(gv), rpB);
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(gv.toFixed(3), toRX(gv), rpB + 15);
    }

    ests.forEach((est, idx) => {
      const cy = rpT + (idx + 0.5) * barGap;
      const by = cy - barH / 2;
      const isShrinkBar = idx === 3;

      ctx.fillStyle = rgba(T.fg, (isHlDiscount && isShrinkBar) || !dimS2Sib ? 0.92 : isHlPenalty && est.bias2 > 0.002 ? 0.96 : 0.45);
      ctx.font = `${(isHlDiscount && isShrinkBar) ? '700' : '600'} 11px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(est.short, rpL - 8, cy + 4);

      const vw = Math.max(1, toRX(est.variance) - rpL);
      const bwPx = est.bias2 > 1e-6 ? toRX(est.variance + est.bias2) - toRX(est.variance) : 0;

      if (isHlDiscount && isShrinkBar) {
        ctx.strokeStyle = rgba(T.amber, 0.34);
        ctx.lineWidth = 7;
        ctx.strokeRect(rpL, by, vw, barH);
      }
      ctx.fillStyle = rgba(est.color, isHlDiscount && isShrinkBar ? 1.0 : dimS2Sib ? 0.28 : 0.88);
      ctx.fillRect(rpL, by, vw, barH);
      if (isHlDiscount && isShrinkBar) {
        ctx.strokeStyle = rgba(T.amber, 1.0);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(rpL, by, vw, barH);
      }
      if (bwPx > 0.8) {
        if (isHlPenalty) {
          ctx.strokeStyle = rgba(T.crimson, 0.36);
          ctx.lineWidth = 7;
          ctx.strokeRect(rpL + vw, by, bwPx, barH);
        }
        ctx.fillStyle = rgba(T.crimson, isHlPenalty ? 1.0 : dimS2Sib ? 0.35 : 0.88);
        ctx.fillRect(rpL + vw, by, bwPx, barH);
        if (isHlPenalty) {
          ctx.strokeStyle = rgba(T.fg, 0.9);
          ctx.lineWidth = 1.6;
          ctx.strokeRect(rpL + vw, by, bwPx, barH);
        }
      }

      const endX = rpL + vw + bwPx;
      const beatsFloor = est.mse < crFloor * 0.985;
      ctx.fillStyle = beatsFloor
        ? rgba(T.amber, dimS2Sib && !isHlDiscount ? 0.45 : 1)
        : rgba(T.fg, dimS2Sib && !(isHlPenalty && est.bias2 > 0.002) ? 0.42 : 0.9);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      const label = est.mse.toFixed(4);
      const tw = ctx.measureText(label).width;
      if (endX + tw + 8 < rpR) {
        ctx.textAlign = 'left';
        ctx.fillText(label, endX + 5, cy + 3.5);
      } else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, endX - 4, cy + 3.5);
      }
    });

    // Vertical Cramér-Rao floor line
    const crX = toRX(crFloor);
    if (isHlFisher2) {
      ctx.strokeStyle = rgba(T.purple, 0.30);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(crX, rpT - 10);
      ctx.lineTo(crX, rpB + 2);
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = isHlFisher2 ? rgba(T.purple, 1.0) : rgba(T.fg, dimS2Sib ? 0.42 : 0.9);
    ctx.lineWidth = isHlFisher2 ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.moveTo(crX, rpT - 10);
    ctx.lineTo(crX, rpB + 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isHlFisher2 ? rgba(T.purple, 1.0) : rgba(T.fg, dimS2Sib ? 0.45 : 0.95);
    ctx.font = '700 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = crX > rBox.x + rBox.w * 0.65 ? 'right' : 'left';
    ctx.fillText(
      dist === 'normal' ? `CR Floor ${crFloor.toFixed(4)}` : `1/I (cusp) ${crFloor.toFixed(4)}`,
      crX + (crX > rBox.x + rBox.w * 0.65 ? -4 : 4),
      rpT - 10,
    );

    const shrinkNote =
      ests[3].mse < crFloor
        ? 'Shrinkage undercuts CR via zero-center bias!'
        : ests[3].bias2 > 0.01
          ? `Bias² = ${ests[3].bias2.toFixed(4)} pushes Shrinkage above Mean!`
          : 'Mean hugs the CR floor on smooth Normal.';

    valFi2N.textContent = `${n}`;
    valFi2Alpha.textContent = alpha.toFixed(2);
    valFi2Mu.textContent = mu0.toFixed(1);
    fi2Readout.textContent = `1/I=${crFloor.toFixed(4)} · Mean MSE=${ests[0].mse.toFixed(4)} · Trim=${ests[1].mse.toFixed(4)} · Med=${ests[2].mse.toFixed(4)} · Shrink MSE=${ests[3].mse.toFixed(4)} (Bias²=${ests[3].bias2.toFixed(4)})`;
    fi2Eq.innerHTML = renderInlineMath(
      `\\frac{1}{\\hl{fisher-info}{purple}{\\mathcal{I}}} = ${crFloor.toFixed(4)}, \\qquad \\mathrm{MSE}_{\\mathrm{mean}} = ${ests[0].mse.toFixed(4)}, \\qquad \\mathrm{MSE}_{\\mathrm{med}} = ${ests[2].mse.toFixed(4)}, \\qquad \\mathrm{MSE}_{\\mathrm{shrink}} = \\hl{bias-discount}{amber}{${ests[3].variance.toFixed(4)}} + \\hl{bias-penalty}{crimson}{${ests[3].bias2.toFixed(4)}} = ${ests[3].mse.toFixed(4)} \\quad \\text{(${shrinkNote})}`,
    );
  }

  fi2DistBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      fi2DistBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.dist = (btn.dataset.dist as DistKey) ?? 'normal';
      drawRace();
    });
  });
  btnFi2Bias.addEventListener('click', () => {
    s2State.dist = 'normal';
    s2State.mu0 = 0.8;
    s2State.alpha = 0.25;
    slFi2Mu.value = '0.8';
    slFi2Alpha.value = '0.25';
    fi2DistBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.dist === 'normal' ? 'true' : 'false'));
    drawRace();
  });
  btnFi2Reseed.addEventListener('click', () => {
    s2State.seed += 41;
    drawRace();
  });
  slFi2N.addEventListener('input', () => {
    s2State.n = Number(slFi2N.value);
    drawRace();
  });
  slFi2Alpha.addEventListener('input', () => {
    s2State.alpha = Number(slFi2Alpha.value);
    drawRace();
  });
  slFi2Mu.addEventListener('input', () => {
    s2State.mu0 = Number(slFi2Mu.value);
    drawRace();
  });

  // =========================================================================
  // Stage 03 — Jeffreys' Invariant Prior & Reparameterization Ruler
  // =========================================================================
  type CoordKey = 'p' | 'phi' | 'eta' | 'sigma';
  const s3Canvas = q<HTMLCanvasElement>('#canvas-fi-jeffreys');
  const fi3CoordBtns = qa<HTMLButtonElement>('.fi3-coord');
  const slFi3A = q<HTMLInputElement>('#sl-fi3-a');
  const slFi3W = q<HTMLInputElement>('#sl-fi3-w');
  const lblFi3A = q<HTMLElement>('#lbl-fi3-a');
  const valFi3A = q<HTMLElement>('#val-fi3-a');
  const valFi3W = q<HTMLElement>('#val-fi3-w');
  const fi3Readout = q<HTMLElement>('#fi3-readout');
  const fi3Eq = q<HTMLElement>('#fi3-eq');

  const s3State = {
    coord: 'p' as CoordKey,
    pA: 0.05,
    pW: 0.15,
  };

  function coordForward(coord: CoordKey, p: number): number {
    if (coord === 'p') return p;
    if (coord === 'phi') return Math.asin(Math.sqrt(clamp(p, 1e-6, 1 - 1e-6)));
    return Math.log(clamp(p, 1e-5, 1 - 1e-5) / (1 - clamp(p, 1e-5, 1 - 1e-5)));
  }

  function coinCoordDomain(coord: CoordKey): [number, number] {
    if (coord === 'p') return [0.005, 0.995];
    if (coord === 'phi') return [0, Math.PI / 2];
    return [-4.2, 4.2];
  }

  function coinJeffreysPdf(coord: CoordKey, x: number): number {
    if (coord === 'p') {
      const p = clamp(x, 0.006, 0.994);
      return 1 / (Math.PI * Math.sqrt(p * (1 - p)));
    }
    if (coord === 'phi') return 2 / Math.PI;
    return 1 / (2 * Math.PI * Math.cosh(x / 2));
  }

  function coinUnifPPdf(coord: CoordKey, x: number): number {
    if (coord === 'p') return 1.0;
    if (coord === 'phi') return Math.sin(2 * x);
    const s = 1 / (1 + Math.exp(-x));
    return s * (1 - s);
  }

  function drawJeffreys() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { coord, pA, pW } = s3State;
    const isSigma = coord === 'sigma';
    const pB = clamp(pA + pW, pA + 0.02, 0.98);

    const padL = 22;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 244 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.44), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // -----------------------------------------------------------------------
    // Left Panel: Probability Paper Ruler (distinguishable Fisher steps)
    // -----------------------------------------------------------------------
    const isHlJef = activeHl === 'jeffreys-density';
    const isHlJac = activeHl === 'jacobian-stretch';
    const isHlFisher3 = activeHl === 'fisher-info';
    const dimS3Sib = isHlJef || isHlJac || isHlFisher3;
    drawPanelFrame(
      ctx,
      lBox,
      isSigma ? 'Scale Ruler: σ vs. log(σ) (Jaynes)' : 'Probability Paper: Fisher vs. Raw p Ticks',
      T,
    );

    const rl = lBox.x + 20;
    const rr = lBox.x + lBox.w - 20;
    const rw = rr - rl;

    if (!isSigma) {
      const [dMin, dMax] = coinCoordDomain(coord);
      const toRulerX = (xv: number) => rl + ((xv - dMin) / (dMax - dMin)) * rw;

      const yTop = lBox.y + 68;
      const yBot = lBox.y + lBox.h - 68;

      // Top bar: Active coordinate with 10 equal-Fisher-distance (phi) ticks
      ctx.fillStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.42 : 0.96);
      ctx.font = `${isHlJef ? '700' : '600'} 11px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('Equal Fisher steps (Δφ = const)', rl, yTop - 22);

      if (isHlJef) {
        ctx.strokeStyle = rgba(T.teal, 0.25);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(rl, yTop);
        ctx.lineTo(rr, yTop);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.border, isHlJef ? 1.0 : dimS3Sib ? 0.45 : 1.0);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rl, yTop);
      ctx.lineTo(rr, yTop);
      ctx.stroke();

      // Highlight tracked interval on top ruler
      const xA = toRulerX(coordForward(coord, pA));
      const xB = toRulerX(coordForward(coord, pB));
      ctx.fillStyle = rgba(T.purple, dimS3Sib ? 0.14 : 0.28);
      ctx.fillRect(xA, yTop - 12, xB - xA, 24);

      const nTicks = 10;
      for (let i = 0; i <= nTicks; i++) {
        const phiTick = (i / nTicks) * (Math.PI / 2);
        const pTick = Math.sin(phiTick) ** 2;
        const tx = toRulerX(coordForward(coord, pTick));
        ctx.strokeStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.35 : 0.95);
        ctx.lineWidth = (i === 0 || i === nTicks ? 2.4 : 1.7) + (isHlJef ? 1.1 : 0);
        ctx.beginPath();
        ctx.moveTo(tx, yTop - (isHlJef ? 14 : 11));
        ctx.lineTo(tx, yTop + (isHlJef ? 14 : 11));
        ctx.stroke();

        // Connecting rubber-band line from Fisher tick down to uniform-p tick
        const pUnif = i / nTicks;
        const bx = rl + pUnif * rw;
        if (isHlJac) {
          ctx.strokeStyle = rgba(T.amber, 0.22);
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(tx, yTop + 11);
          ctx.lineTo(bx, yBot - 11);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.amber, isHlJac ? 0.94 : dimS3Sib ? 0.14 : 0.34);
        ctx.lineWidth = isHlJac ? 2.0 : 1.0;
        ctx.beginPath();
        ctx.moveTo(tx, yTop + 11);
        ctx.lineTo(bx, yBot - 11);
        ctx.stroke();
      }

      // Bottom bar: Raw uniform p ticks for direct visual contrast
      ctx.fillStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.38 : 0.98);
      ctx.font = `${isHlJac ? '700' : '600'} 11px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('Equal raw p steps (Δp = 0.10)', rl, yBot + 30);

      if (isHlJac) {
        ctx.strokeStyle = rgba(T.amber, 0.26);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(rl, yBot);
        ctx.lineTo(rr, yBot);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.border, isHlJac ? 1.0 : dimS3Sib ? 0.45 : 1.0);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rl, yBot);
      ctx.lineTo(rr, yBot);
      ctx.stroke();

      ctx.fillStyle = rgba(T.purple, dimS3Sib ? 0.14 : 0.28);
      ctx.fillRect(rl + pA * rw, yBot - 12, (pB - pA) * rw, 24);

      for (let i = 0; i <= nTicks; i++) {
        const bx = rl + (i / nTicks) * rw;
        ctx.strokeStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.32 : 0.95);
        ctx.lineWidth = (i === 0 || i === nTicks ? 2.4 : 1.7) + (isHlJac ? 1.0 : 0);
        ctx.beginPath();
        ctx.moveTo(bx, yBot - (isHlJac ? 13 : 11));
        ctx.lineTo(bx, yBot + (isHlJac ? 13 : 11));
        ctx.stroke();
      }

      const jMass = jeffreysCoinCdf(pB) - jeffreysCoinCdf(pA);
      drawTextPill(
        ctx,
        [
          {
            text: coord === 'p' ? 'Coord: p ∈ (0, 1)' : coord === 'phi' ? 'Coord: φ = arcsin(√p)' : 'Coord: η = logit(p)',
            color: rgba(T.teal, 0.96),
          },
          { text: `Jeffreys mass = ${jMass.toFixed(4)}`, color: rgba(T.purple, 0.98) },
        ],
        lBox.x + 10,
        lBox.y + 8,
        rgba(T.bg, 0.88),
      );
    } else {
      // Scale sigma vs log(sigma) ruler: doubling steps (1, 2, 4, 8)
      const sigs = [0.25, 0.5, 1, 2, 4, 8];
      const yTop = lBox.y + 68;
      const yBot = lBox.y + lBox.h - 68;

      ctx.fillStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.42 : 0.96);
      ctx.font = `${isHlJef ? '700' : '600'} 11px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('Equal Fisher steps: log(σ) (doublings!)', rl, yTop - 22);

      if (isHlJef) {
        ctx.strokeStyle = rgba(T.teal, 0.25);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(rl, yTop);
        ctx.lineTo(rr, yTop);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rl, yTop);
      ctx.lineTo(rr, yTop);
      ctx.stroke();

      ctx.fillStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.38 : 0.98);
      ctx.fillText('Linear σ axis (crowded near 0)', rl, yBot + 30);
      ctx.beginPath();
      ctx.moveTo(rl, yBot);
      ctx.lineTo(rr, yBot);
      ctx.stroke();

      sigs.forEach((sv, idx) => {
        const tx = rl + (idx / (sigs.length - 1)) * rw;
        const bx = rl + (sv / 8) * rw;
        ctx.strokeStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.35 : 0.96);
        ctx.lineWidth = isHlJef ? 3.2 : 2;
        ctx.beginPath();
        ctx.moveTo(tx, yTop - (isHlJef ? 13 : 10));
        ctx.lineTo(tx, yTop + (isHlJef ? 13 : 10));
        ctx.stroke();

        ctx.strokeStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.32 : 0.96);
        ctx.lineWidth = isHlJac ? 3.0 : 2;
        ctx.beginPath();
        ctx.moveTo(bx, yBot - 10);
        ctx.lineTo(bx, yBot + 10);
        ctx.stroke();

        ctx.strokeStyle = isHlJac ? rgba(T.amber, 0.92) : rgba(T.purple, dimS3Sib ? 0.16 : 0.36);
        ctx.lineWidth = isHlJac ? 2.2 : 1.1;
        ctx.beginPath();
        ctx.moveTo(tx, yTop + 10);
        ctx.lineTo(bx, yBot - 10);
        ctx.stroke();

        ctx.fillStyle = rgba(T.muted, 1);
        ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${sv}`, tx, yTop - 14);
      });

      drawTextPill(
        ctx,
        [
          { text: 'I(σ) = 2/σ² ⇒ √I ∝ 1/σ', color: rgba(T.teal, 0.98) },
          { text: 'Flat on log(σ) ruler', color: rgba(T.purple, 0.98) },
        ],
        lBox.x + 10,
        lBox.y + 8,
        rgba(T.bg, 0.88),
      );
    }

    // -----------------------------------------------------------------------
    // Right Panel: Prior Densities in Active Coordinate
    // -----------------------------------------------------------------------
    drawPanelFrame(
      ctx,
      rBox,
      isSigma ? 'Prior Density p(σ): 1/σ vs. Flat σ' : `Prior Density in ${coord === 'p' ? 'p' : coord === 'phi' ? 'φ' : 'η'} Coordinates`,
      T,
    );
    if (isHlFisher3) {
      ctx.strokeStyle = rgba(T.purple, 0.65);
      ctx.lineWidth = 2;
      ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);
    }

    const rpL = rBox.x + 36;
    const rpR = rBox.x + rBox.w - 14;
    const rpT = rBox.y + 20;
    const rpB = rBox.y + rBox.h - 26;

    if (!isSigma) {
      const [dMin, dMax] = coinCoordDomain(coord);
      const yMax = coord === 'p' ? 3.2 : coord === 'phi' ? 1.25 : 0.32;
      const toRX = (x: number) => rpL + ((x - dMin) / (dMax - dMin)) * (rpR - rpL);
      const toRY = (d: number) => rpB - (clamp(d, 0, yMax) / yMax) * (rpB - rpT);

      const xA = coordForward(coord, pA);
      const xB = coordForward(coord, pB);
      const samples = 160;

      // Shaded tracked interval under Jeffreys curve
      ctx.beginPath();
      ctx.moveTo(toRX(xA), rpB);
      for (let i = 0; i <= 60; i++) {
        const xv = xA + (i / 60) * (xB - xA);
        ctx.lineTo(toRX(xv), toRY(coinJeffreysPdf(coord, xv)));
      }
      ctx.lineTo(toRX(xB), rpB);
      ctx.closePath();
      ctx.fillStyle = rgba(T.purple, isHlJac ? 0.14 : 0.32);
      ctx.fill();

      // Soft full-area fill under Jeffreys
      ctx.beginPath();
      ctx.moveTo(toRX(dMin), rpB);
      for (let i = 0; i <= samples; i++) {
        const xv = dMin + (i / samples) * (dMax - dMin);
        ctx.lineTo(toRX(xv), toRY(coinJeffreysPdf(coord, xv)));
      }
      ctx.lineTo(toRX(dMax), rpB);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, isHlJef ? 0.28 : isHlJac ? 0.05 : 0.14);
      ctx.fill();

      // Naive flat-in-p prior mapped through Jacobian
      const drawUnifCurve = () => {
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const xv = dMin + (i / samples) * (dMax - dMin);
          const px = toRX(xv);
          const py = toRY(coinUnifPPdf(coord, xv));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };
      if (isHlJac) {
        ctx.strokeStyle = rgba(T.amber, 0.28);
        ctx.lineWidth = 8;
        drawUnifCurve();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.28 : 0.96);
      ctx.lineWidth = isHlJac ? 3.2 : 2.2;
      drawUnifCurve();
      ctx.setLineDash([]);

      // Jeffreys invariant prior curve
      const drawJefCurve = () => {
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
          const xv = dMin + (i / samples) * (dMax - dMin);
          const px = toRX(xv);
          const py = toRY(coinJeffreysPdf(coord, xv));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };
      if (isHlJef || isHlFisher3) {
        ctx.strokeStyle = rgba(isHlFisher3 ? T.purple : T.teal, 0.28);
        ctx.lineWidth = 8.5;
        drawJefCurve();
      }
      ctx.strokeStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.34 : 0.98);
      ctx.lineWidth = isHlJef || isHlFisher3 ? 3.6 : 2.6;
      drawJefCurve();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('0', rpL - 5, rpB + 4);
      ctx.fillText((yMax / 2).toFixed(2), rpL - 5, toRY(yMax / 2) + 4);
      ctx.fillText(yMax.toFixed(2), rpL - 5, toRY(yMax) + 4);
      ctx.textAlign = 'center';
      const ticks = coord === 'phi' ? [0, Math.PI / 4, Math.PI / 2] : coord === 'p' ? [0, 0.5, 1] : [-4, 0, 4];
      const tickLabels = coord === 'phi' ? ['0', 'π/4', 'π/2'] : coord === 'p' ? ['0', '0.5', '1'] : ['-4', '0', '+4'];
      ticks.forEach((tv, idx) => ctx.fillText(tickLabels[idx], toRX(clamp(tv, dMin, dMax)), rpB + 15));

      const jMass = jeffreysCoinCdf(pB) - jeffreysCoinCdf(pA);
      const uMass = pB - pA;
      drawTextPill(
        ctx,
        [
          { text: coord === 'phi' ? 'p_J(φ) = 2/π = 0.637' : coord === 'p' ? 'Beta(½, ½)' : '1/(2π cosh(η/2))', color: rgba(T.teal, 0.98) },
          { text: `J: ${jMass.toFixed(4)} · Unif-p: ${uMass.toFixed(4)}`, color: rgba(T.purple, 0.98) },
        ],
        rBox.x + rBox.w - 8,
        rBox.y + 8,
        rgba(T.bg, 0.88),
        'right',
      );

      lblFi3A.innerHTML = renderTextWithMath('Tracked interval start $p_a$');
      valFi3A.textContent = pA.toFixed(2);
      valFi3W.textContent = pW.toFixed(2);
      fi3Readout.textContent = `Interval p ∈ [${pA.toFixed(2)}, ${pB.toFixed(2)}] · Jeffreys mass = ${jMass.toFixed(4)} (identical in p, φ, η!) · Uniform-in-p mass = ${uMass.toFixed(4)}`;
      fi3Eq.innerHTML = renderInlineMath(
        coord === 'p'
          ? `\\hl{jeffreys-density}{teal}{p_J(p)} = \\frac{1}{\\pi\\sqrt{p(1-p)}} = \\mathrm{Beta}(\\tfrac{1}{2}, \\tfrac{1}{2}), \\qquad \\mathbb{P}_J(${pA.toFixed(2)} \\le p \\le ${pB.toFixed(2)}) = ${jMass.toFixed(4)}`
          : coord === 'phi'
            ? `\\phi = \\arcsin\\sqrt{p} \\implies \\hl{fisher-info}{purple}{\\mathcal{I}(\\phi)} = 4, \\qquad \\hl{jeffreys-density}{teal}{p_J(\\phi)} = \\frac{2}{\\pi} \\approx 0.6366, \\qquad \\mathbb{P}_J = ${jMass.toFixed(4)}`
            : `\\eta = \\log\\frac{p}{1-p} \\implies \\hl{jeffreys-density}{teal}{p_J(\\eta)} = \\frac{1}{2\\pi\\cosh(\\eta/2)}, \\qquad \\mathbb{P}_J = ${jMass.toFixed(4)}`,
      );
    } else {
      // Scale sigma plot on [0.25, 4.5], normalized arbitrarily over [0.25, 8] for display
      const sMin = 0.25;
      const sMax = 4.5;
      const normJ = Math.log(8 / 0.25);
      const pdfJ = (s: number) => (1 / s) / normJ;
      const pdfU = 1 / (8 - 0.25);
      const yMax = pdfJ(sMin) * 1.08;
      const toRX = (s: number) => rpL + ((s - sMin) / (sMax - sMin)) * (rpR - rpL);
      const toRY = (d: number) => rpB - (clamp(d, 0, yMax) / yMax) * (rpB - rpT);

      // Fill under 1/sigma
      ctx.beginPath();
      ctx.moveTo(toRX(sMin), rpB);
      for (let i = 0; i <= 140; i++) {
        const sv = sMin + (i / 140) * (sMax - sMin);
        ctx.lineTo(toRX(sv), toRY(pdfJ(sv)));
      }
      ctx.lineTo(toRX(sMax), rpB);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, isHlJef ? 0.30 : isHlJac ? 0.06 : 0.16);
      ctx.fill();

      // Compare equal-ratio octaves [0.5, 1] and [2, 4]
      for (const [lo, hi] of [[0.5, 1.0], [2.0, 4.0]] as const) {
        ctx.beginPath();
        ctx.moveTo(toRX(lo), rpB);
        for (let i = 0; i <= 40; i++) {
          const sv = lo + (i / 40) * (hi - lo);
          ctx.lineTo(toRX(sv), toRY(pdfJ(sv)));
        }
        ctx.lineTo(toRX(hi), rpB);
        ctx.closePath();
        ctx.fillStyle = rgba(T.purple, isHlJac ? 0.14 : 0.28);
        ctx.fill();
      }

      if (isHlJac) {
        ctx.strokeStyle = rgba(T.amber, 0.28);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(toRX(sMin), toRY(pdfU));
        ctx.lineTo(toRX(sMax), toRY(pdfU));
        ctx.stroke();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.amber, isHlJac ? 1.0 : dimS3Sib ? 0.28 : 0.95);
      ctx.lineWidth = isHlJac ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(toRX(sMin), toRY(pdfU));
      ctx.lineTo(toRX(sMax), toRY(pdfU));
      ctx.stroke();
      ctx.setLineDash([]);

      const drawSigJef = () => {
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const sv = sMin + (i / 140) * (sMax - sMin);
          if (i === 0) ctx.moveTo(toRX(sv), toRY(pdfJ(sv)));
          else ctx.lineTo(toRX(sv), toRY(pdfJ(sv)));
        }
        ctx.stroke();
      };
      if (isHlJef || isHlFisher3) {
        ctx.strokeStyle = rgba(isHlFisher3 ? T.purple : T.teal, 0.28);
        ctx.lineWidth = 8.5;
        drawSigJef();
      }
      ctx.strokeStyle = rgba(T.teal, isHlJef || isHlFisher3 ? 1.0 : dimS3Sib ? 0.34 : 0.98);
      ctx.lineWidth = isHlJef || isHlFisher3 ? 3.6 : 2.6;
      drawSigJef();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const sv of [0.5, 1, 2, 3, 4]) ctx.fillText(`${sv}`, toRX(sv), rpB + 15);
      ctx.textAlign = 'right';
      ctx.fillText('0', rpL - 5, rpB + 4);
      ctx.fillText('∝1/σ', rpL - 5, rpT + 8);

      drawTextPill(
        ctx,
        [
          { text: 'Same mass in [0.5, 1] & [2, 4]', color: rgba(T.purple, 0.98) },
          { text: 'Improper: ∫ dσ/σ = ∞', color: rgba(T.crimson, 0.96) },
        ],
        rBox.x + rBox.w - 8,
        rBox.y + 8,
        rgba(T.bg, 0.88),
        'right',
      );

      lblFi3A.innerHTML = renderTextWithMath('Coin interval start $p_a$ (switches to $p$)');
      fi3Readout.textContent = `Normal scale N(0, σ²): I(σ)=2/σ² ⇒ p_J(σ) ∝ 1/σ (flat in log σ; shaded octaves [0.5, 1] and [2, 4] carry identical mass log 2!)`;
      fi3Eq.innerHTML = renderInlineMath(
        `\\hl{fisher-info}{purple}{\\mathcal{I}(\\sigma)} = \\frac{2}{\\sigma^2} \\implies p_J(\\sigma) \\propto \\hl{jeffreys-density}{teal}{\\sqrt{\\mathcal{I}(\\sigma)}} \\propto \\frac{1}{\\sigma} \\iff p_J(\\log\\sigma) = \\text{const}`,
      );
    }
  }

  fi3CoordBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      fi3CoordBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.coord = (btn.dataset.coord as CoordKey) ?? 'p';
      drawJeffreys();
    });
  });
  slFi3A.addEventListener('input', () => {
    s3State.pA = Number(slFi3A.value);
    if (s3State.coord === 'sigma') s3State.coord = 'p';
    fi3CoordBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.coord === s3State.coord ? 'true' : 'false'));
    drawJeffreys();
  });
  slFi3W.addEventListener('input', () => {
    s3State.pW = Number(slFi3W.value);
    if (s3State.coord === 'sigma') s3State.coord = 'p';
    fi3CoordBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.coord === s3State.coord ? 'true' : 'false'));
    drawJeffreys();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-fi1-ell').style.background = rgba(T.teal, 0.95);
    q('#sw-fi1-par').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-fi1-band').style.background = rgba(T.blue, 0.65);
    q('#sw-fi1-true').style.background = rgba(T.crimson, 0.9);
    q('#sw-fi2-var').style.background = rgba(T.teal, 0.9);
    q('#sw-fi2-bias').style.background = rgba(T.crimson, 0.9);
    q('#sw-fi2-cr').style.borderColor = rgba(T.fg, 0.9);
    q('#sw-fi3-jef').style.background = rgba(T.teal, 0.95);
    q('#sw-fi3-uni').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-fi3-band').style.background = rgba(T.purple, 0.7);
  }

  function redrawAll() {
    syncSwatches();
    drawCrest();
    drawRace();
    drawJeffreys();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawCrest();
    drawRace();
    drawJeffreys();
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
    offMathHl();
    offTheme();
    offResize();
  };
}
