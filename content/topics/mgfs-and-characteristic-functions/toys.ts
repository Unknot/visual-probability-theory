import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath, renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, discreteConvolve, normalPdf } from '../../../src/lib/math';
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

interface Cpx {
  re: number;
  im: number;
}

function cMul(a: Cpx, b: Cpx): Cpx {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function cPow(base: Cpx, n: number): Cpx {
  const r = Math.hypot(base.re, base.im);
  const th = Math.atan2(base.im, base.re);
  const rn = Math.pow(r, n);
  return { re: rn * Math.cos(n * th), im: rn * Math.sin(n * th) };
}

function cAbs(a: Cpx): number {
  return Math.hypot(a.re, a.im);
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

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  lineWidth: number,
  headSize = 7,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1 - ux * Math.min(headSize * 0.55, len * 0.35), y1 - uy * Math.min(headSize * 0.55, len * 0.35));
  ctx.stroke();

  const hs = Math.min(headSize, Math.max(4, len * 0.45));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - ux * hs + uy * (hs * 0.48), y1 - uy * hs - ux * (hs * 0.48));
  ctx.lineTo(x1 - ux * hs - uy * (hs * 0.48), y1 - uy * hs + ux * (hs * 0.48));
  ctx.closePath();
  ctx.fill();
}

function logGammaInt(n: number): number {
  let s = 0;
  for (let i = 2; i < n; i++) s += Math.log(i);
  return s;
}

function binomPmf(n: number, p: number): Float64Array {
  const out = new Float64Array(n + 1);
  out[0] = Math.pow(1 - p, n);
  const ratio = p / (1 - p);
  for (let k = 0; k < n; k++) {
    out[k + 1] = out[k] * ((n - k) / (k + 1)) * ratio;
  }
  return out;
}

/** Precompute Log-Normal(0,1) CF via fine quadrature in z-space (exact to <1e-5 for |t| <= 4.5). */
const LN_DZ = 0.005;
const LN_ZS: number[] = [];
const LN_WS: number[] = [];
const LN_XS: number[] = [];
for (let z = -5.5; z <= 5.50001; z += LN_DZ) {
  LN_ZS.push(z);
  LN_WS.push(normalPdf(z, 0, 1) * LN_DZ);
  LN_XS.push(Math.exp(z));
}

function evalLogNormalCf(t: number): Cpx {
  let re = 0;
  let im = 0;
  for (let i = 0; i < LN_XS.length; i++) {
    const w = LN_WS[i];
    const ang = t * LN_XS[i];
    re += w * Math.cos(ang);
    im += w * Math.sin(ang);
  }
  return { re, im };
}

function evalLogNormalMgfNeg(t: number): number {
  if (t >= 0) return t === 0 ? 1 : Infinity;
  let s = 0;
  for (let i = 0; i < LN_XS.length; i++) {
    s += LN_WS[i] * Math.exp(t * LN_XS[i]);
  }
  return s;
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'cf-q1':
    'Uniform $[-1, 1]$ is symmetric around zero, so every $+x$ phasor cancels the vertical part of its $-x$ mirror, leaving $\\varphi_X(t) = \\sin(t)/t$ purely real (and negative past $t = \\pi$, e.g. $-0.217$ at $t = 4.5$). The Fair Die sits on $\\{1, 2, 3, 4, 5, 6\\}$ with mean $3.5 \\neq 0$, so its centroid spirals with a nonzero imaginary part.',
  'cf-q2':
    'Because $\\varphi_X(0) = 1$, $\\varphi_X\'(0) = 0$, and $\\varphi_X\'\'(0) = -\\mathrm{Var}(X) = -1$, we get $\\varphi_X(t/\\sqrt{n}) = 1 - t^2/(2n) + o(1/n)$, whose $n$-th power converges to $e^{-t^2/2}$. Cauchy has $\\varphi(t) = e^{-|t|}$ with a cusp at $t = 0$ and no quadratic term, so $[\\varphi(t/\\sqrt{n})]^n = e^{-\\sqrt{n}|t|} \\to 0$.',
  'cf-q3':
    'For Log-Normal $X = e^Z$ with $Z \\sim \\mathcal{N}(0,1)$, every moment $\\mathbb{E}[X^k] = e^{k^2/2}$ is finite, yet $e^{t e^z}$ grows doubly exponentially so $M_X(t) = +\\infty$ for every $t > 0$ (finite only for $t \\le 0$). On the unit circle, $|e^{itX}| = 1$ always bounds $|\\varphi_X(t)| \\le 1$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'cf-re-part': {
    label: 'Real Cosine Average',
    tip: 'Horizontal average of the unit phasors; stays positive near $0$ and dips negative once opposing angles dominate, as in Uniform$[-1, 1]$ past $t = \\pi$.',
    color: 'teal',
  },
  'cf-im-part': {
    label: 'Imaginary Sine Imbalance',
    tip: 'Vertical imbalance of the compass arrows; symmetry about zero pairs every $+x$ arrow with $-x$, canceling this component identically across every frequency $t$.',
    color: 'amber',
  },
  'zoomed-factor': {
    label: 'Zoomed Single Factor',
    tip: 'Dividing frequency by $\\sqrt{n}$ zooms near the origin so any finite-variance curve flattens into $1 - t^2/(2n)$, erasing skewness and higher-order shape details.',
    color: 'blue',
  },
  'gaussian-attractor': {
    label: 'Gaussian Attractor Limit',
    tip: 'Raising $(1 - t^2/(2n))^n$ converges pointwise to $e^{-t^2/2}$; without finite variance, Cauchy\'s cusp drops the $t^2$ term so this bell limit never forms.',
    color: 'crimson',
  },
  'mgf-real-exp': {
    label: 'Unbounded Real Exponential',
    tip: 'Unbounded real weighting $e^{tX}$ amplifies right tails faster than heavy densities decay, failing even when every polynomial moment $\\mathbb{E}[X^k]$ stays finite.',
    color: 'amber',
  },
  'mgf-divergence': {
    label: 'Tail Divergence Wall',
    tip: 'Past the convergence threshold the tail integral blows up: Exponential hits a pole at $t = \\lambda$, Log-Normal diverges for $t > 0$, and Cauchy everywhere off zero.',
    color: 'crimson',
  },
  'unit-circle-leash': {
    label: 'Unit-Circle Modulus Leash',
    tip: 'Because $|e^{itX}| = 1$ for every real $t$ and $X$, complex winding trades runaway growth for phase cancellation, keeping $|\\varphi_X(t)|$ finite everywhere.',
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
  // Stage 01 — Spinning Phasor Compasses on the Unit Circle
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-cf-phasor');
  const s1PresetBtns = qa<HTMLButtonElement>('.cf1-preset');
  const btnS1Play = q<HTMLButtonElement>('#btn-cf1-play');
  const slS1T = q<HTMLInputElement>('#sl-cf1-t');
  const valS1T = q<HTMLElement>('#val-cf1-t');
  const s1Readout = q<HTMLElement>('#cf1-readout');
  const s1Eq = q<HTMLElement>('#cf1-eq');

  type Dist1 = 'die' | 'bernoulli' | 'normal' | 'uniform' | 'cauchy';

  interface Dist1Spec {
    label: string;
    formulaTex: string;
    mean: number;
    variance: number | null;
    secondMoment: number | null;
    symmetricZero: boolean;
    discrete: Array<{ x: number; p: number }> | null;
    samplePhasors: Array<{ x: number; w: number }>;
    phi: (t: number) => Cpx;
  }

  function buildContinuousSamples(kind: 'normal' | 'uniform' | 'cauchy'): Array<{ x: number; w: number }> {
    const out: Array<{ x: number; w: number }> = [];
    const M = 29;
    if (kind === 'normal') {
      for (let i = 0; i < M; i++) {
        const x = -2.8 + (i / (M - 1)) * 5.6;
        out.push({ x, w: normalPdf(x, 0, 1) });
      }
    } else if (kind === 'uniform') {
      for (let i = 0; i < M; i++) {
        const x = -1 + (i / (M - 1)) * 2;
        out.push({ x, w: 0.5 });
      }
    } else {
      for (let i = 0; i < M; i++) {
        const x = -4.2 + (i / (M - 1)) * 8.4;
        out.push({ x, w: 1 / (Math.PI * (1 + x * x)) });
      }
    }
    const maxW = Math.max(...out.map((s) => s.w));
    return out.map((s) => ({ x: s.x, w: s.w / maxW }));
  }

  const DISTS_1: Record<Dist1, Dist1Spec> = {
    die: {
      label: 'Fair Die {1..6}',
      formulaTex: '\\tfrac{1}{6}\\sum_{k=1}^6 e^{itk}',
      mean: 3.5,
      variance: 35 / 12,
      secondMoment: 91 / 6,
      symmetricZero: false,
      discrete: [1, 2, 3, 4, 5, 6].map((x) => ({ x, p: 1 / 6 })),
      samplePhasors: [],
      phi: (t) => {
        let re = 0;
        let im = 0;
        for (let k = 1; k <= 6; k++) {
          re += Math.cos(t * k);
          im += Math.sin(t * k);
        }
        return { re: re / 6, im: im / 6 };
      },
    },
    bernoulli: {
      label: 'Bernoulli(0.3)',
      formulaTex: '0.7 + 0.3e^{it}',
      mean: 0.3,
      variance: 0.21,
      secondMoment: 0.3,
      symmetricZero: false,
      discrete: [
        { x: 0, p: 0.7 },
        { x: 1, p: 0.3 },
      ],
      samplePhasors: [],
      phi: (t) => ({ re: 0.7 + 0.3 * Math.cos(t), im: 0.3 * Math.sin(t) }),
    },
    normal: {
      label: 'Standard Normal',
      formulaTex: 'e^{-t^2/2}',
      mean: 0,
      variance: 1,
      secondMoment: 1,
      symmetricZero: true,
      discrete: null,
      samplePhasors: buildContinuousSamples('normal'),
      phi: (t) => ({ re: Math.exp(-0.5 * t * t), im: 0 }),
    },
    uniform: {
      label: 'Uniform[-1, 1]',
      formulaTex: '\\sin(t)/t',
      mean: 0,
      variance: 1 / 3,
      secondMoment: 1 / 3,
      symmetricZero: true,
      discrete: null,
      samplePhasors: buildContinuousSamples('uniform'),
      phi: (t) => ({ re: Math.abs(t) < 1e-7 ? 1 : Math.sin(t) / t, im: 0 }),
    },
    cauchy: {
      label: 'Cauchy(0, 1)',
      formulaTex: 'e^{-|t|}',
      mean: 0,
      variance: null,
      secondMoment: null,
      symmetricZero: true,
      discrete: null,
      samplePhasors: buildContinuousSamples('cauchy'),
      phi: (t) => ({ re: Math.exp(-Math.abs(t)), im: 0 }),
    },
  };

  let s1Dist: Dist1 = 'die';
  let s1T = 1.2;
  let s1Playing = false;
  let s1Dir = 1;
  let s1Raf = 0;
  let s1Last = 0;

  function stopS1() {
    s1Playing = false;
    if (s1Raf) {
      cancelAnimationFrame(s1Raf);
      s1Raf = 0;
    }
    btnS1Play.setAttribute('aria-pressed', 'false');
    btnS1Play.textContent = 'Play';
  }

  function stepS1(now: number) {
    if (!s1Playing) return;
    const dt = Math.max(0, Math.min(0.1, (now - s1Last) / 1000));
    s1Last = now;
    s1T += s1Dir * dt * 1.35;
    if (s1T >= 6) {
      s1T = 6;
      s1Dir = -1;
    } else if (s1T <= -6) {
      s1T = -6;
      s1Dir = 1;
    }
    slS1T.value = s1T.toFixed(2);
    drawPhasor();
    s1Raf = requestAnimationFrame(stepS1);
  }

  function drawPhasor() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const spec = DISTS_1[s1Dist];
    const phi = spec.phi(s1T);
    const mod = cAbs(phi);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 40 : 32;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.45), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Panel frames
    for (const box of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.55);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Unit Circle Winding (t = ${s1T.toFixed(2)})`, lBox.x, lBox.y - 10);
    ctx.fillText('Characteristic Curve vs. Curvature at t = 0', rBox.x, rBox.y - 10);

    // Left panel: unit circle + phasor compasses + locus + centroid
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h * 0.53;
    const rad = Math.min(lBox.w * 0.37, lBox.h * 0.38, 108);

    // Axes inside unit disk
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - rad - 16, cy);
    ctx.lineTo(cx + rad + 16, cy);
    ctx.moveTo(cx, cy - rad - 16);
    ctx.lineTo(cx, cy + rad + 16);
    ctx.stroke();

    // Unit circle disk
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.card, 0.65);
    ctx.fill();
    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Axis ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('1', cx + rad + 5, cy + 4);
    ctx.textAlign = 'center';
    ctx.fillText('i', cx, cy - rad - 6);
    ctx.textAlign = 'right';
    ctx.fillText('−1', cx - rad - 5, cy + 4);

    // Faint trajectory locus of phi(u) for u in [-6, 6]
    ctx.strokeStyle = rgba(T.crimson, 0.24);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const locusN = 180;
    for (let i = 0; i <= locusN; i++) {
      const u = -6 + (i / locusN) * 12;
      const pv = spec.phi(u);
      const px = cx + pv.re * rad;
      const py = cy - pv.im * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Weighted phasor compass arrows
    if (spec.discrete) {
      for (let i = 0; i < spec.discrete.length; i++) {
        const d = spec.discrete[i];
        const ang = s1T * d.x;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const ex = cx + ux * rad;
        const ey = cy - uy * rad;
        const col = i % 2 === 0 ? T.blue : T.teal;
        drawArrow(ctx, cx, cy, ex, ey, rgba(col, 0.34 + 0.45 * d.p), 1.6 + d.p * 2.2, 6);
        const dotR = 4.2 + d.p * 5.2;
        ctx.fillStyle = rgba(col, 0.92);
        ctx.beginPath();
        ctx.arc(ex, ey, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgba(T.bg, 0.9);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Outcome label just outside circle
        const lx = cx + ux * (rad + 14);
        const ly = cy - uy * (rad + 14);
        ctx.fillStyle = rgba(T.muted, 0.9);
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(d.x), lx, ly + 3.5);
      }
    } else {
      for (const s of spec.samplePhasors) {
        const ang = s1T * s.x;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const ex = cx + ux * rad;
        const ey = cy - uy * rad;
        ctx.strokeStyle = rgba(T.blue, 0.08 + s.w * 0.42);
        ctx.lineWidth = 1 + s.w * 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = rgba(T.teal, 0.16 + s.w * 0.72);
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 + s.w * 4.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Origin dot
    ctx.fillStyle = rgba(T.fg, 0.65);
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Centroid components (Re & Im projections)
    const hlRe = activeHl === 'cf-re-part';
    const hlIm = activeHl === 'cf-im-part';
    const tipX = cx + phi.re * rad;
    const tipY = cy - phi.im * rad;
    if (hlRe) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tipX, cy);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tipX, cy);
      ctx.stroke();
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.beginPath();
      ctx.arc(tipX, cy, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (hlIm) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(tipX, cy);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(tipX, cy);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.beginPath();
      ctx.arc(tipX, tipY, 4.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(T.amber, hlRe ? 0.22 : 0.65);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(tipX, cy);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bold crimson centroid vector phi_X(t)
    drawArrow(ctx, cx, cy, tipX, tipY, rgba(T.crimson, 0.98), 3.1, 9);
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        {
          text: spec.symmetricZero ? 'Symmetric: Im φ(t) = 0' : 'Uncentered: Im φ(t) ≠ 0',
          color: spec.symmetricZero ? rgba(T.teal, 0.98) : rgba(T.amber, 0.98),
        },
        { text: `|φ(t)| = ${mod.toFixed(3)}`, color: rgba(T.crimson, 0.98) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Right panel: Re phi(t), Im phi(t), and osculating parabola at t = 0
    const pL = rBox.x + 36;
    const pR = rBox.x + rBox.w - 14;
    const pT = rBox.y + 18;
    const pB = rBox.y + rBox.h - 26;
    const pW = pR - pL;
    const pH = pB - pT;
    const toRX = (u: number) => pL + ((u + 6) / 12) * pW;
    const toRY = (yv: number) => pB - ((yv + 1.05) / 2.15) * pH;

    // Zero axes
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pL, toRY(0));
    ctx.lineTo(pR, toRY(0));
    ctx.moveTo(toRX(0), pT);
    ctx.lineTo(toRX(0), pB);
    ctx.stroke();

    // Clip curves cleanly inside plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(pL, pT, pW, pH);
    ctx.clip();

    // Osculating parabola 1 - 0.5 * E[X^2] * t^2
    if (spec.secondMoment !== null) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.purple, hlRe || hlIm ? 0.24 : 0.88);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 240; i++) {
        const u = -6 + (i / 240) * 12;
        const yv = 1 - 0.5 * spec.secondMoment * u * u;
        if (yv < -1.4) {
          started = false;
          continue;
        }
        const px = toRX(u);
        const py = toRY(yv);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Im phi(t)
    const traceIm = () => {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const u = -6 + (i / 240) * 12;
        const pv = spec.phi(u);
        const px = toRX(u);
        const py = toRY(pv.im);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlIm) {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 7.5;
      traceIm();
    }
    ctx.strokeStyle = rgba(T.amber, hlRe ? 0.24 : hlIm ? 1.0 : 0.9);
    ctx.lineWidth = hlIm ? 3.8 : 2.0;
    traceIm();

    // Re phi(t)
    const traceRe = () => {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const u = -6 + (i / 240) * 12;
        const pv = spec.phi(u);
        const px = toRX(u);
        const py = toRY(pv.re);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlRe) {
      ctx.strokeStyle = rgba(T.teal, 0.26);
      ctx.lineWidth = 7.5;
      traceRe();
    }
    ctx.strokeStyle = rgba(T.teal, hlIm ? 0.26 : hlRe ? 1.0 : 0.98);
    ctx.lineWidth = hlRe ? 3.9 : 2.4;
    traceRe();

    // Active t cursor
    ctx.strokeStyle = rgba(T.crimson, hlRe || hlIm ? 0.35 : 0.65);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toRX(s1T), pT);
    ctx.lineTo(toRX(s1T), pB);
    ctx.stroke();

    if (hlRe) {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(s1T), toRY(phi.re), 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, hlIm ? 0.32 : 1);
    ctx.beginPath();
    ctx.arc(toRX(s1T), toRY(phi.re), hlRe ? 5.8 : 4.6, 0, Math.PI * 2);
    ctx.fill();
    if (hlIm) {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(s1T), toRY(phi.im), 9.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlRe ? 0.3 : 1);
    ctx.beginPath();
    ctx.arc(toRX(s1T), toRY(phi.im), hlIm ? 5.6 : 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const u of [-6, -3, 0, 3, 6]) ctx.fillText(String(u), toRX(u), pB + 16);
    ctx.textAlign = 'right';
    for (const yv of [-1, -0.5, 0, 0.5, 1]) ctx.fillText(yv.toFixed(1), pL - 6, toRY(yv) + 4);

    if (spec.secondMoment === null) {
      drawTextPill(
        ctx,
        [{ text: 'No parabola: E[X²] = ∞ (cusp at 0!)', color: rgba(T.crimson, 0.96) }],
        pR - 4,
        pT + 2,
        rgba(T.bg, 0.9),
        'right',
      );
    } else {
      drawTextPill(
        ctx,
        [
          {
            text: spec.mean === 0 ? `φ''(0) = −Var(X) = −${spec.variance!.toFixed(2)}` : `Re φ''(0) = −E[X²] = −${spec.secondMoment.toFixed(2)}`,
            color: rgba(T.purple, 0.96),
          },
          { text: `Var(X) = ${spec.variance!.toFixed(2)}`, color: rgba(T.muted, 1) },
        ],
        pR - 4,
        pT + 2,
        rgba(T.bg, 0.9),
        'right',
      );
    }

    valS1T.textContent = s1T.toFixed(2);
    const imSign = phi.im >= 0 ? '+' : '−';
    s1Readout.textContent = `${spec.label} · t=${s1T.toFixed(2)} · Re=${phi.re.toFixed(3)} · Im=${phi.im.toFixed(3)} · |φ|=${mod.toFixed(3)}`;
    s1Eq.innerHTML = `<span>${renderTextWithMath(
      `${spec.label}: $\\varphi_X(t) = ${spec.formulaTex}$, at $t = ${s1T.toFixed(2)}$: $\\varphi_X(${s1T.toFixed(2)}) = \\hl{cf-re-part}{teal}{${phi.re.toFixed(3)}} \\hl{cf-im-part}{amber}{${imSign} ${Math.abs(phi.im).toFixed(3)}i}$`,
    )}</span>`;
  }

  s1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Dist = (btn.dataset.dist as Dist1) ?? 'die';
      drawPhasor();
    });
  });

  slS1T.addEventListener('input', () => {
    stopS1();
    s1T = Number(slS1T.value);
    drawPhasor();
  });

  btnS1Play.addEventListener('click', () => {
    if (s1Playing) {
      stopS1();
      return;
    }
    if (prefersReducedMotion()) {
      const snaps = [-4.5, -1.2, 0, 1.2, Math.PI, 4.5];
      const next = snaps.find((v) => v > s1T + 0.08) ?? snaps[0];
      s1T = next;
      slS1T.value = s1T.toFixed(2);
      drawPhasor();
      return;
    }
    s1Playing = true;
    btnS1Play.setAttribute('aria-pressed', 'true');
    btnS1Play.textContent = 'Pause';
    s1Last = performance.now();
    s1Raf = requestAnimationFrame(stepS1);
  });

  // =========================================================================
  // Stage 02 — Convolution Turns Into Multiplication (Visual CLT Proof)
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-cf-conv');
  const s2PresetBtns = qa<HTMLButtonElement>('.cf2-preset');
  const btnS2Play = q<HTMLButtonElement>('#btn-cf2-play');
  const slS2N = q<HTMLInputElement>('#sl-cf2-n');
  const valS2N = q<HTMLElement>('#val-cf2-n');
  const s2Readout = q<HTMLElement>('#cf2-readout');
  const s2Eq = q<HTMLElement>('#cf2-eq');

  type Dist2 = 'uniform' | 'bernoulli' | 'exponential';

  // Precompute standardized Uniform[-sqrt(3), sqrt(3)] sum densities via discreteConvolve for n = 1..16
  const UNIF_BASE_LEN = 49;
  const unifBase = new Float64Array(UNIF_BASE_LEN).fill(1 / UNIF_BASE_LEN);
  const unifSums: Float64Array[] = [unifBase];
  for (let n = 2; n <= 16; n++) {
    unifSums.push(discreteConvolve(unifSums[unifSums.length - 1], unifBase));
  }

  function phi2Unit(dist: Dist2, u: number): Cpx {
    if (dist === 'uniform') {
      const a = Math.sqrt(3) * u;
      return { re: Math.abs(a) < 1e-8 ? 1 : Math.sin(a) / a, im: 0 };
    }
    if (dist === 'bernoulli') {
      const p = 0.3;
      const sig = Math.sqrt(p * (1 - p));
      const a0 = (-p * u) / sig;
      const a1 = ((1 - p) * u) / sig;
      return {
        re: (1 - p) * Math.cos(a0) + p * Math.cos(a1),
        im: (1 - p) * Math.sin(a0) + p * Math.sin(a1),
      };
    }
    // Exponential(1) centered: X = E - 1 => phi(u) = e^{-iu} / (1 - iu)
    const denom = 1 + u * u;
    const invRe = 1 / denom;
    const invIm = u / denom;
    return cMul({ re: Math.cos(-u), im: Math.sin(-u) }, { re: invRe, im: invIm });
  }

  const DIST2_META: Record<Dist2, { label: string; skew1: number; tex: string }> = {
    uniform: {
      label: 'Uniform[-√3, √3]',
      skew1: 0,
      tex: '\\frac{\\sin(\\sqrt{3}\\,t/\\sqrt{n})}{\\sqrt{3}\\,t/\\sqrt{n}}',
    },
    bernoulli: {
      label: 'Bernoulli(0.3) std.',
      skew1: 0.4 / Math.sqrt(0.21),
      tex: '0.7e^{-0.3it/\\sigma\\sqrt{n}} + 0.3e^{0.7it/\\sigma\\sqrt{n}}',
    },
    exponential: {
      label: 'Exponential(1) − 1',
      skew1: 2,
      tex: '\\frac{e^{-it/\\sqrt{n}}}{1 - it/\\sqrt{n}}',
    },
  };

  let s2Dist: Dist2 = 'exponential';
  let s2N = 3;
  let s2Timer: number | null = null;

  function stopS2() {
    if (s2Timer !== null) {
      window.clearInterval(s2Timer);
      s2Timer = null;
    }
    btnS2Play.setAttribute('aria-pressed', 'false');
    btnS2Play.textContent = 'Animate 1→16';
  }

  function drawConv() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const n = s2N;
    const meta = DIST2_META[s2Dist];

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 40 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 250 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 234 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    for (const box of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.55);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Physical Space: Density of Zₙ (n = ${n})`, lBox.x, lBox.y - 10);
    ctx.fillText(`Frequency Space: [φ(t/√${n})]^${n}`, rBox.x, rBox.y - 10);

    // Left panel: density convolution vs N(0,1)
    const lpL = lBox.x + 34;
    const lpR = lBox.x + lBox.w - 14;
    const lpT = lBox.y + 20;
    const lpB = lBox.y + lBox.h - 26;
    const zMin = -3.8;
    const zMax = 3.8;
    const yMaxL = s2Dist === 'exponential' && n === 1 ? 1.05 : s2Dist === 'bernoulli' && n === 1 ? 0.8 : 0.6;
    const toLX = (z: number) => lpL + ((z - zMin) / (zMax - zMin)) * (lpR - lpL);
    const toLY = (d: number) => lpB - clamp(d / yMaxL, 0, 1.02) * (lpB - lpT);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lpL, lpB);
    ctx.lineTo(lpR, lpB);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(lpL, lpT - 4, lpR - lpL, lpB - lpT + 5);
    ctx.clip();

    const hlSingle = activeHl === 'zoomed-factor';
    const hlGauss = activeHl === 'gaussian-attractor';
    const s2Dim = hlSingle || hlGauss;

    if (s2Dist === 'bernoulli') {
      const p = 0.3;
      const pmf = binomPmf(n, p);
      const sd = Math.sqrt(n * p * (1 - p));
      const bw = Math.max(4, ((1 / sd) / (zMax - zMin)) * (lpR - lpL) * 0.72);
      for (let k = 0; k <= n; k++) {
        const z = (k - n * p) / sd;
        const dens = pmf[k] * sd;
        const px = toLX(z);
        const py = toLY(dens);
        ctx.fillStyle = rgba(T.teal, s2Dim ? 0.14 : 0.36);
        ctx.fillRect(px - bw / 2, py, bw, lpB - py);
        ctx.strokeStyle = rgba(T.teal, s2Dim ? 0.36 : 0.96);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(px - bw / 2, py, bw, lpB - py);
      }
    } else if (s2Dist === 'uniform') {
      const arr = unifSums[n - 1];
      const m = arr.length;
      const binW = (2 * Math.sqrt(3)) / UNIF_BASE_LEN;
      const dz = binW / Math.sqrt(n);
      ctx.beginPath();
      ctx.moveTo(toLX(zMin), lpB);
      for (let i = 0; i < m; i++) {
        const z = (i - (m - 1) / 2) * dz;
        if (z < zMin - 0.1 || z > zMax + 0.1) continue;
        ctx.lineTo(toLX(z), toLY(arr[i] / dz));
      }
      ctx.lineTo(toLX(zMax), lpB);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, s2Dim ? 0.1 : 0.24);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, s2Dim ? 0.36 : 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < m; i++) {
        const z = (i - (m - 1) / 2) * dz;
        if (z < zMin - 0.1 || z > zMax + 0.1) continue;
        const px = toLX(z);
        const py = toLY(arr[i] / dz);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else ctx.lineTo(px, py);
      }
      ctx.stroke();
    } else {
      // Shifted & scaled Gamma(n, 1) PDF for sum of n Exp(1) - 1
      const lg = logGammaInt(n);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= 260; i++) {
        const z = zMin + (i / 260) * (zMax - zMin);
        const s = n + z * Math.sqrt(n);
        let d = 0;
        if (s > 1e-6) {
          d = Math.exp(0.5 * Math.log(n) + (n - 1) * Math.log(s) - s - lg);
        }
        pts.push([toLX(z), toLY(d)]);
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], lpB);
      for (const [px, py] of pts) ctx.lineTo(px, py);
      ctx.lineTo(pts[pts.length - 1][0], lpB);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, s2Dim ? 0.1 : 0.24);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, s2Dim ? 0.36 : 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Dashed reference N(0,1)
    const traceNormL = () => {
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const z = zMin + (i / 180) * (zMax - zMin);
        const px = toLX(z);
        const py = toLY(normalPdf(z, 0, 1));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlGauss) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 7.5;
      traceNormL();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlSingle ? 0.32 : hlGauss ? 1.0 : 0.92);
    ctx.lineWidth = hlGauss ? 3.3 : 2.0;
    traceNormL();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const z of [-3, -2, -1, 0, 1, 2, 3]) ctx.fillText(String(z), toLX(z), lpB + 16);
    ctx.textAlign = 'right';
    ctx.fillText('0', lpL - 6, lpB + 4);
    ctx.fillText((yMaxL * 0.5).toFixed(2), lpL - 6, toLY(yMaxL * 0.5) + 4);
    ctx.fillText(yMaxL.toFixed(1), lpL - 6, toLY(yMaxL) + 4);

    drawTextPill(
      ctx,
      [{ text: `Skew = ${(meta.skew1 / Math.sqrt(n)).toFixed(2)}`, color: rgba(T.amber, 0.98) }],
      lpR - 4,
      lpT - 12,
      rgba(T.bg, 0.88),
      'right',
    );

    // Right panel: frequency space multiplication
    const rpL = rBox.x + 36;
    const rpR = rBox.x + rBox.w - 14;
    const rpT = rBox.y + 20;
    const rpB = rBox.y + rBox.h - 26;
    const tMin = -4.5;
    const tMax = 4.5;
    const toRX = (t: number) => rpL + ((t - tMin) / (tMax - tMin)) * (rpR - rpL);
    const toRY = (yv: number) => rpB - ((yv + 0.6) / 1.72) * (rpB - rpT);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rpL, toRY(0));
    ctx.lineTo(rpR, toRY(0));
    ctx.moveTo(toRX(0), rpT);
    ctx.lineTo(toRX(0), rpB);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(rpL, rpT - 2, rpR - rpL, rpB - rpT + 4);
    ctx.clip();

    // Faint single factor Re phi(t/sqrt(n))
    const traceSingle = () => {
      ctx.beginPath();
      for (let i = 0; i <= 260; i++) {
        const t = tMin + (i / 260) * (tMax - tMin);
        const pv = phi2Unit(s2Dist, t / Math.sqrt(n));
        if (i === 0) ctx.moveTo(toRX(t), toRY(pv.re));
        else ctx.lineTo(toRX(t), toRY(pv.re));
      }
      ctx.stroke();
    };
    if (hlSingle) {
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 8;
      traceSingle();
    }
    ctx.strokeStyle = rgba(T.blue, hlSingle ? 1.0 : hlGauss ? 0.16 : 0.42);
    ctx.lineWidth = hlSingle ? 3.8 : 1.6;
    traceSingle();

    // Reference Gaussian CF e^{-t^2/2}
    const traceGaussR = () => {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const t = tMin + (i / 240) * (tMax - tMin);
        const py = toRY(Math.exp(-0.5 * t * t));
        if (i === 0) ctx.moveTo(toRX(t), py);
        else ctx.lineTo(toRX(t), py);
      }
      ctx.stroke();
    };
    if (hlGauss) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 7.5;
      traceGaussR();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlSingle ? 0.28 : hlGauss ? 1.0 : 0.92);
    ctx.lineWidth = hlGauss ? 3.3 : 2.0;
    traceGaussR();

    // Im phi_Zn(t)
    ctx.strokeStyle = rgba(T.amber, s2Dim ? 0.24 : 0.92);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let i = 0; i <= 260; i++) {
      const t = tMin + (i / 260) * (tMax - tMin);
      const pzn = cPow(phi2Unit(s2Dist, t / Math.sqrt(n)), n);
      if (i === 0) ctx.moveTo(toRX(t), toRY(pzn.im));
      else ctx.lineTo(toRX(t), toRY(pzn.im));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Re phi_Zn(t)
    ctx.strokeStyle = rgba(T.teal, s2Dim ? 0.28 : 0.98);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 260; i++) {
      const t = tMin + (i / 260) * (tMax - tMin);
      const pzn = cPow(phi2Unit(s2Dist, t / Math.sqrt(n)), n);
      if (i === 0) ctx.moveTo(toRX(t), toRY(pzn.re));
      else ctx.lineTo(toRX(t), toRY(pzn.re));
    }
    ctx.stroke();
    ctx.restore();

    // Sup-norm error on |t| <= 4 matching code twin
    let supErr = 0;
    for (let i = 0; i <= 800; i++) {
      const t = -4 + (i / 800) * 8;
      const pzn = cPow(phi2Unit(s2Dist, t / Math.sqrt(n)), n);
      const g = Math.exp(-0.5 * t * t);
      supErr = Math.max(supErr, Math.hypot(pzn.re - g, pzn.im));
    }

    drawTextPill(
      ctx,
      [{ text: `sup |φ_Zₙ − e^(−t²/2)| = ${supErr.toFixed(4)}`, color: rgba(T.crimson, 0.96) }],
      rpR - 4,
      rpT - 12,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const t of [-4, -2, 0, 2, 4]) ctx.fillText(String(t), toRX(t), rpB + 16);
    ctx.textAlign = 'right';
    for (const yv of [-0.5, 0, 0.5, 1.0]) ctx.fillText(yv.toFixed(1), rpL - 6, toRY(yv) + 4);

    valS2N.textContent = `n = ${n}`;
    s2Readout.textContent = `${meta.label} · n=${n} · skew=${(meta.skew1 / Math.sqrt(n)).toFixed(2)} · sup |φ_Zₙ − e^(−t²/2)| = ${supErr.toFixed(4)}`;
    s2Eq.innerHTML = renderInlineMath(
      `\\varphi_{Z_{${n}}}(t) = \\left[\\hl{zoomed-factor}{blue}{${meta.tex}}\\right]^{${n}}, \\qquad \\sup_{|t|\\le 4}\\bigl|\\varphi_{Z_{${n}}}(t) - \\hl{gaussian-attractor}{crimson}{e^{-t^2/2}}\\bigr| = ${supErr.toFixed(4)}`,
    );
  }

  s2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2Dist = (btn.dataset.dist as Dist2) ?? 'exponential';
      drawConv();
    });
  });

  slS2N.addEventListener('input', () => {
    stopS2();
    s2N = Number(slS2N.value);
    drawConv();
  });

  btnS2Play.addEventListener('click', () => {
    if (s2Timer !== null) {
      stopS2();
      return;
    }
    if (prefersReducedMotion()) {
      s2N = s2N >= 16 ? 1 : 16;
      slS2N.value = String(s2N);
      drawConv();
      return;
    }
    s2N = 1;
    slS2N.value = '1';
    drawConv();
    btnS2Play.setAttribute('aria-pressed', 'true');
    btnS2Play.textContent = 'Pause';
    s2Timer = window.setInterval(() => {
      s2N++;
      if (s2N > 16) {
        stopS2();
        return;
      }
      slS2N.value = String(s2N);
      drawConv();
    }, 360);
  });

  // =========================================================================
  // Stage 03 — Where MGFs Explode While |phi_X(t)| Always Survives
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-cf-mgf');
  const s3PresetBtns = qa<HTMLButtonElement>('.cf3-preset');
  const slS3T = q<HTMLInputElement>('#sl-cf3-t');
  const valS3T = q<HTMLElement>('#val-cf3-t');
  const s3Readout = q<HTMLElement>('#cf3-readout');
  const s3Eq = q<HTMLElement>('#cf3-eq');

  type Dist3 = 'normal' | 'exponential' | 'lognormal' | 'cauchy';

  // Precompute Log-Normal curves on grids for crisp real-time dragging
  const LN_T_MIN = -2.0;
  const LN_T_MAX = 2.5;
  const LN_N = 90;
  const lnMgfNegTable = new Float64Array(LN_N + 1);
  const lnCfModTable = new Float64Array(LN_N + 1);
  for (let i = 0; i <= LN_N; i++) {
    const t = LN_T_MIN + (i / LN_N) * (LN_T_MAX - LN_T_MIN);
    lnMgfNegTable[i] = t <= 0 ? evalLogNormalMgfNeg(t) : Infinity;
    lnCfModTable[i] = cAbs(evalLogNormalCf(t));
  }

  function interpTable(table: Float64Array, t: number): number {
    const pos = clamp(((t - LN_T_MIN) / (LN_T_MAX - LN_T_MIN)) * LN_N, 0, LN_N);
    const i0 = Math.floor(pos);
    const i1 = Math.min(LN_N, i0 + 1);
    const frac = pos - i0;
    return table[i0] * (1 - frac) + table[i1] * frac;
  }

  interface Dist3Spec {
    label: string;
    mgfTex: string;
    cfTex: string;
    status: string;
    mgf: (t: number) => number;
    cfMod: (t: number) => number;
    divRegion: [number, number] | 'everywhere_nonzero' | null;
    poleX: number | null;
  }

  const DISTS_3: Record<Dist3, Dist3Spec> = {
    normal: {
      label: 'Normal(0, 1)',
      mgfTex: 'e^{t^2/2}',
      cfTex: 'e^{-t^2/2}',
      status: 'MGF finite everywhere',
      mgf: (t) => Math.exp(0.5 * t * t),
      cfMod: (t) => Math.exp(-0.5 * t * t),
      divRegion: null,
      poleX: null,
    },
    exponential: {
      label: 'Exponential(1)',
      mgfTex: '1/(1 - t)\\;(t < 1)',
      cfTex: '1/\\sqrt{1 + t^2}',
      status: 'Pole at t = 1 (MGF = ∞ for t ≥ 1)',
      mgf: (t) => (t < 1 ? 1 / (1 - t) : Infinity),
      cfMod: (t) => 1 / Math.sqrt(1 + t * t),
      divRegion: [1.0, 2.5],
      poleX: 1.0,
    },
    lognormal: {
      label: 'Log-Normal',
      mgfTex: '+\\infty\\;(t > 0)',
      cfTex: '|\\mathbb{E}[e^{it e^Z}]|',
      status: 'All moments finite, yet MGF = ∞ for all t > 0!',
      mgf: (t) => (t > 0 ? Infinity : interpTable(lnMgfNegTable, t)),
      cfMod: (t) => interpTable(lnCfModTable, t),
      divRegion: [0.0, 2.5],
      poleX: 0.0,
    },
    cauchy: {
      label: 'Cauchy(0, 1)',
      mgfTex: '+\\infty\\;(t \\neq 0)',
      cfTex: 'e^{-|t|}',
      status: 'MGF exists ONLY at t = 0!',
      mgf: (t) => (Math.abs(t) < 1e-6 ? 1 : Infinity),
      cfMod: (t) => Math.exp(-Math.abs(t)),
      divRegion: 'everywhere_nonzero',
      poleX: 0.0,
    },
  };

  let s3Dist: Dist3 = 'exponential';
  let s3T = 0.7;

  function drawMgf() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const spec = DISTS_3[s3Dist];
    const tMin = -2.0;
    const tMax = 2.5;
    const mgfYMax = 8.0;

    const padL = 20;
    const padR = 16;
    const gap = stacked ? 40 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 232 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    for (const box of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.55);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Real-Axis MGF Mₓ(t) = E[eᵗˣ]', lBox.x, lBox.y - 10);
    ctx.fillText('Unit-Circle Magnitude |φₓ(t)| ≤ 1', rBox.x, rBox.y - 10);

    // Left panel: MGF with divergence wall
    const lpL = lBox.x + 34;
    const lpR = lBox.x + lBox.w - 14;
    const lpT = lBox.y + 18;
    const lpB = lBox.y + lBox.h - 26;
    const toLX = (t: number) => lpL + ((t - tMin) / (tMax - tMin)) * (lpR - lpL);
    const toLY = (v: number) => lpB - clamp(v / mgfYMax, 0, 1.0) * (lpB - lpT);

    const hlMgf = activeHl === 'mgf-real-exp';
    const hlDiv = activeHl === 'mgf-divergence';
    const hlCf = activeHl === 'unit-circle-leash';

    // Divergence shaded wall
    if (spec.divRegion === 'everywhere_nonzero') {
      ctx.fillStyle = rgba(T.crimson, hlDiv ? 0.28 : hlMgf || hlCf ? 0.06 : 0.14);
      ctx.fillRect(lpL, lpT, lpR - lpL, lpB - lpT);
      ctx.fillStyle = rgba(T.crimson, hlDiv ? 1.0 : hlMgf || hlCf ? 0.35 : 0.85);
      ctx.font = hlDiv ? '800 13px system-ui, -apple-system, sans-serif' : '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Mₓ(t) = +∞ for ALL t ≠ 0', (lpL + lpR) / 2, lpT + (lpB - lpT) * 0.46);
    } else if (spec.divRegion) {
      const x0 = toLX(spec.divRegion[0]);
      const x1 = toLX(spec.divRegion[1]);
      ctx.fillStyle = rgba(T.crimson, hlDiv ? 0.28 : hlMgf || hlCf ? 0.06 : 0.14);
      ctx.fillRect(x0, lpT, x1 - x0, lpB - lpT);
      if (hlDiv) {
        ctx.strokeStyle = rgba(T.crimson, 0.28);
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(x0, lpT);
        ctx.lineTo(x0, lpB);
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.crimson, hlDiv ? 1.0 : hlMgf || hlCf ? 0.32 : 0.85);
      ctx.lineWidth = hlDiv ? 2.8 : 1.8;
      ctx.beginPath();
      ctx.moveTo(x0, lpT);
      ctx.lineTo(x0, lpB);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(T.crimson, hlDiv ? 1.0 : hlMgf || hlCf ? 0.35 : 0.92);
      ctx.font = hlDiv ? '800 12px system-ui, -apple-system, sans-serif' : '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DIVERGES (+∞)', (x0 + x1) / 2, lpT + (lpB - lpT) * 0.46);
    } else if (hlDiv) {
      drawTextPill(
        ctx,
        [{ text: 'No divergence wall for Normal(0, 1)', color: rgba(T.crimson, 0.98) }],
        (lpL + lpR) / 2,
        lpT + 8,
        rgba(T.bg, 0.92),
        'center',
      );
    }

    // Zero axis
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lpL, lpB);
    ctx.lineTo(lpR, lpB);
    ctx.moveTo(toLX(0), lpT);
    ctx.lineTo(toLX(0), lpB);
    ctx.stroke();

    // MGF curve
    if (s3Dist === 'cauchy') {
      if (hlMgf) {
        ctx.fillStyle = rgba(T.amber, 0.28);
        ctx.beginPath();
        ctx.arc(toLX(0), toLY(1), 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.amber, hlDiv || hlCf ? 0.38 : 1);
      ctx.beginPath();
      ctx.arc(toLX(0), toLY(1), hlMgf ? 6.8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.amber, hlDiv || hlCf ? 0.4 : 1);
      ctx.fillText('Only t=0: M(0)=1', toLX(0), toLY(1) - 10);
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(lpL, lpT, lpR - lpL, lpB - lpT);
      ctx.clip();
      const traceMgf = () => {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i <= 320; i++) {
          const t = tMin + (i / 320) * (tMax - tMin);
          const mv = spec.mgf(t);
          if (!Number.isFinite(mv) || mv > mgfYMax + 0.5) {
            started = false;
            continue;
          }
          const px = toLX(t);
          const py = toLY(mv);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };
      if (hlMgf) {
        ctx.strokeStyle = rgba(T.amber, 0.28);
        ctx.lineWidth = 8.5;
        traceMgf();
      }
      ctx.strokeStyle = rgba(T.amber, hlDiv || hlCf ? 0.32 : hlMgf ? 1.0 : 0.98);
      ctx.lineWidth = hlMgf ? 4.0 : 2.6;
      traceMgf();
      ctx.restore();
    }

    // Active t probe on left panel
    const probeMgf = spec.mgf(s3T);
    ctx.strokeStyle = rgba(T.fg, 0.36);
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toLX(s3T), lpT);
    ctx.lineTo(toLX(s3T), lpB);
    ctx.stroke();
    ctx.setLineDash([]);
    if (Number.isFinite(probeMgf) && probeMgf <= mgfYMax) {
      if (hlMgf) {
        ctx.fillStyle = rgba(T.amber, 0.28);
        ctx.beginPath();
        ctx.arc(toLX(s3T), toLY(probeMgf), 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.amber, hlDiv || hlCf ? 0.38 : 1);
      ctx.beginPath();
      ctx.arc(toLX(s3T), toLY(probeMgf), hlMgf ? 6.2 : 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (!Number.isFinite(probeMgf)) {
      if (hlDiv) {
        ctx.fillStyle = rgba(T.crimson, 0.3);
        ctx.beginPath();
        ctx.arc(toLX(s3T), lpT + 6, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.crimson, hlMgf || hlCf ? 0.38 : 1);
      ctx.beginPath();
      ctx.arc(toLX(s3T), lpT + 6, hlDiv ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const t of [-2, -1, 0, 1, 2]) ctx.fillText(String(t), toLX(t), lpB + 16);
    ctx.textAlign = 'right';
    for (const yv of [0, 2, 4, 6, 8]) ctx.fillText(String(yv), lpL - 6, toLY(yv) + 4);

    // Right panel: bounded |phi_X(t)| <= 1
    const rpL = rBox.x + 34;
    const rpR = rBox.x + rBox.w - 14;
    const rpT = rBox.y + 18;
    const rpB = rBox.y + rBox.h - 26;
    const toRX = (t: number) => rpL + ((t - tMin) / (tMax - tMin)) * (rpR - rpL);
    const toRY = (v: number) => rpB - clamp(v / 1.15, 0, 1) * (rpB - rpT);

    // Ceiling line |phi| = 1
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.blue, hlCf ? 0.92 : hlMgf || hlDiv ? 0.25 : 0.55);
    ctx.lineWidth = hlCf ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(rpL, toRY(1));
    ctx.lineTo(rpR, toRY(1));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rpL, rpB);
    ctx.lineTo(rpR, rpB);
    ctx.moveTo(toRX(0), rpT);
    ctx.lineTo(toRX(0), rpB);
    ctx.stroke();

    // |phi(t)| filled curve
    ctx.beginPath();
    ctx.moveTo(toRX(tMin), rpB);
    for (let i = 0; i <= 240; i++) {
      const t = tMin + (i / 240) * (tMax - tMin);
      ctx.lineTo(toRX(t), toRY(spec.cfMod(t)));
    }
    ctx.lineTo(toRX(tMax), rpB);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlCf ? 0.34 : hlMgf || hlDiv ? 0.08 : 0.22);
    ctx.fill();

    const traceCf = () => {
      ctx.beginPath();
      for (let i = 0; i <= 240; i++) {
        const t = tMin + (i / 240) * (tMax - tMin);
        const px = toRX(t);
        const py = toRY(spec.cfMod(t));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlCf) {
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      traceCf();
    }
    ctx.strokeStyle = rgba(T.teal, hlMgf || hlDiv ? 0.38 : hlCf ? 1.0 : 0.98);
    ctx.lineWidth = hlCf ? 4.0 : 2.6;
    traceCf();

    // Probe dot on |phi(t)|
    const probeCf = spec.cfMod(s3T);
    ctx.strokeStyle = rgba(T.fg, 0.36);
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(toRX(s3T), rpT);
    ctx.lineTo(toRX(s3T), rpB);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hlCf) {
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(toRX(s3T), toRY(probeCf), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, hlMgf || hlDiv ? 0.42 : 1);
    ctx.beginPath();
    ctx.arc(toRX(s3T), toRY(probeCf), hlCf ? 6.2 : 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawTextPill(
      ctx,
      [{ text: 'Always ≤ 1 · Always Exists!', color: rgba(T.teal, 0.98) }],
      rpR - 4,
      rpT + 2,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const t of [-2, -1, 0, 1, 2]) ctx.fillText(String(t), toRX(t), rpB + 16);
    ctx.textAlign = 'right';
    for (const yv of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(yv.toFixed(2).replace(/\.00$/, ''), rpL - 6, toRY(yv) + 4);

    valS3T.textContent = s3T.toFixed(2);
    const mgfStr = Number.isFinite(probeMgf) ? probeMgf.toFixed(3) : '+∞ (DIVERGES)';
    s3Readout.textContent = `${spec.label} · t=${s3T.toFixed(2)} · M(t)=${mgfStr} · |φ(t)|=${probeCf.toFixed(3)} · ${spec.status}`;
    const mgfEqTex = Number.isFinite(probeMgf)
      ? `\\hl{mgf-real-exp}{amber}{M_X(t) = ${probeMgf.toFixed(3)}}`
      : `\\hl{mgf-real-exp}{amber}{M_X(t)} = \\hl{mgf-divergence}{crimson}{+\\infty}`;
    s3Eq.innerHTML = `<span>${renderTextWithMath(
      `${spec.label} at $t = ${s3T.toFixed(2)}$: $${mgfEqTex}$ vs. $\\hl{unit-circle-leash}{teal}{|\\varphi_X(t)| = ${probeCf.toFixed(3)} \\le 1}$`,
    )}</span>`;
  }

  s3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3Dist = (btn.dataset.dist as Dist3) ?? 'exponential';
      drawMgf();
    });
  });

  slS3T.addEventListener('input', () => {
    s3T = Number(slS3T.value);
    drawMgf();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-cf1-phi').style.background = rgba(T.crimson, 0.95);
    q('#sw-cf1-re').style.background = rgba(T.teal, 0.95);
    q('#sw-cf1-im').style.background = rgba(T.amber, 0.95);
    q('#sw-cf1-curv').style.borderColor = rgba(T.purple, 0.9);
    q('#sw-cf2-re').style.background = rgba(T.teal, 0.95);
    q('#sw-cf2-im').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-cf2-gauss').style.borderColor = rgba(T.crimson, 0.95);
    q('#sw-cf2-single').style.background = rgba(T.blue, 0.65);
    q('#sw-cf3-mgf').style.background = rgba(T.amber, 0.95);
    q('#sw-cf3-cf').style.background = rgba(T.teal, 0.95);
    q('#sw-cf3-div').style.background = rgba(T.crimson, 0.45);
  }

  function redrawAll() {
    syncSwatches();
    drawPhasor();
    drawConv();
    drawMgf();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawPhasor();
    drawConv();
    drawMgf();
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
    stopS1();
    stopS2();
    offMathHl();
    offTheme();
    offResize();
  };
}
