import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath, renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalCdf, normalPdf } from '../../../src/lib/math';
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

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  align: CanvasTextAlign = 'left',
  lineH = 15,
  borderColor?: string,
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
    ctx.lineWidth = 1.6;
    ctx.strokeRect(bx, y, boxW, boxH);
  }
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
  surface: RGB,
  border: RGB,
  muted: RGB,
): void {
  ctx.fillStyle = rgba(surface, 0.55);
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = rgba(border, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.fillStyle = rgba(muted, 1);
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, box.x, box.y - 9);
}

function niceStep(range: number, maxTicks = 5): number {
  const rough = Math.max(1e-6, range) / maxTicks;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow;
  if (frac <= 1.5) return 1 * pow;
  if (frac <= 3) return 2 * pow;
  if (frac <= 7) return 5 * pow;
  return 10 * pow;
}

function formatTick(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v) >= 10) return v.toFixed(0);
  if (Math.abs(v) >= 1) return Number.isInteger(Math.round(v * 100) / 100) ? v.toFixed(0) : v.toFixed(1);
  return v.toFixed(2).replace(/0$/, '');
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'jac-q1':
    'To keep probability area $f_Y(y)\\,|dy| = f_X(x)\\,|dx|$ conserved when a transformation stretches width by $|g\'(x_0)| = 4$, the density height must divide by 4: $f_Y(g(x_0)) = f_X(x_0)/4$.',
  'jac-q2':
    'In polar coordinates, the Jacobian gives area element $dA = r\\,dr\\,d\\theta$. Integrating around the full circle $\\theta \\in [0, 2\\pi)$ yields ring area $2\\pi r\\,dr$, so dividing by disk area $\\pi$ produces the linear radial density $f_R(r) = 2r$.',
  'jac-q3':
    'Method 2 (Random Radius) places uniform measure on $(r, \\theta)$ with $dr\\,d\\theta$, the unique measure invariant under translation, scaling, and rotation. Methods 1 ($1/3$) and 3 ($1/4$) both jump sharply away from their big-circle rates when restricted to a shifted, scaled inner circle.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'area-ink': {
    label: 'Conserved probability ink',
    color: 'amber',
    tip: 'Each ribbon carries identical probability mass $f_Y(y)\\,|dy| = f_X(x)\\,|dx|$; widening the horizontal base forces the vertical density height to drop proportionally.',
  },
  'inverse-pullback': {
    label: 'Inverse pullback coordinate',
    color: 'blue',
    tip: 'To score density at output $y$, pull back through $g^{-1}(y)$ to locate the unique input coordinate $x$ whose ink landed there.',
  },
  'local-stretch': {
    label: 'Local stretch factor',
    color: 'crimson',
    tip: 'The tangent slope measures local width stretching; dividing by $|g\'(x)|$ converts ink density to the new axis, spiking to $\\infty$ when $g\'(x) = 0$.',
  },
  'fold-jacobian': {
    label: 'Fold Jacobian spike',
    color: 'crimson',
    tip: 'Because $g\'(x) = 2\\sqrt{y}$ vanishes at zero, this factor diverges as $y \\to 0^+$ yet remains integrable, spiking density past $1$ while conserving area.',
  },
  'branch-sum': {
    label: 'Summed pre-image branches',
    color: 'purple',
    tip: 'Since $y = x^2$ is two-to-one, every positive output collects ink from both $+\\sqrt{y}$ and $-\\sqrt{y}$, stacking their Jacobian-scaled densities together.',
  },
  'polar-jacobian': {
    label: 'Polar area factor',
    color: 'teal',
    tip: 'Outer rings of equal width $dr$ have circumference $2\\pi r$, so uniform-area darts fill them linearly faster, producing $f_R(r) = 2r$ instead of flat $1$.',
  },
  'invariant-measure': {
    label: 'Shift-and-zoom invariant measure',
    color: 'purple',
    tip: 'Flat density in $(r, \\theta)$ is the unique law preserved by shifting, rotating, and zooming the circle, keeping $\\Delta \\approx 0$ across any inner test disk.',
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
  // Stage 01 — Elastic Sheet Warper: Y = g(X) & Area Conservation
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-jac-warp');
  const s1SrcBtns = qa<HTMLButtonElement>('.j1-src');
  const s1WarpBtns = qa<HTMLButtonElement>('.j1-warp');
  const slJ1X0 = q<HTMLInputElement>('#sl-j1-x0');
  const slJ1Param = q<HTMLInputElement>('#sl-j1-param');
  const valJ1X0 = q<HTMLElement>('#val-j1-x0');
  const lblJ1Param = q<HTMLElement>('#lbl-j1-param');
  const valJ1Param = q<HTMLElement>('#val-j1-param');
  const j1Readout = q<HTMLElement>('#j1-readout');
  const j1Eq = q<HTMLElement>('#j1-eq');

  type SrcKind = 'uniform' | 'normal' | 'beta';
  type WarpKind = 'pow' | 'exp' | 'sigmoid' | 'explog';

  interface WarpSpec {
    g: (x: number) => number;
    dg: (x: number) => number;
    inv: (y: number) => number;
    yMin: number;
    yMax: number;
    label: string;
    tex: string;
    note?: string;
  }

  interface ParamConfig {
    min: number;
    max: number;
    step: number;
    def: number;
    label: string;
    texName: string;
  }

  const s1State = {
    src: 'uniform' as SrcKind,
    warp: 'pow' as WarpKind,
    uProbe: 0.25, // normalized slider [0.06, 0.94]
    param: 2.0,
    dragging: false,
  };

  let s1InputBox = { x: 0, y: 0, w: 0, h: 0 };
  let s1CurveBox = { x: 0, y: 0, w: 0, h: 0 };

  function getParamConfig(src: SrcKind, warp: WarpKind): ParamConfig {
    if (warp === 'pow') {
      return { min: 0.4, max: 3.0, step: 0.05, def: 2.0, label: 'Exponent $p$', texName: 'p' };
    }
    if (warp === 'exp') {
      return { min: 0.4, max: 2.0, step: 0.05, def: 1.0, label: 'Scale $a$', texName: 'a' };
    }
    if (warp === 'sigmoid') {
      const def = src === 'normal' ? 1.0 : 4.0;
      return { min: 0.6, max: 6.0, step: 0.1, def, label: 'Steepness $s$', texName: 's' };
    }
    return { min: 0.5, max: 2.5, step: 0.05, def: 1.0, label: 'Rate $\\lambda$', texName: '\\lambda' };
  }

  function syncJ1ParamUi(resetToDefault: boolean): void {
    const cfg = getParamConfig(s1State.src, s1State.warp);
    slJ1Param.min = cfg.min.toString();
    slJ1Param.max = cfg.max.toString();
    slJ1Param.step = cfg.step.toString();
    if (resetToDefault) s1State.param = cfg.def;
    else s1State.param = clamp(s1State.param, cfg.min, cfg.max);
    slJ1Param.value = s1State.param.toFixed(2);
    lblJ1Param.innerHTML = renderTextWithMath(cfg.label);
    valJ1Param.textContent = s1State.param.toFixed(2);
  }

  function sourceDomain(src: SrcKind): [number, number] {
    return src === 'normal' ? [-2.6, 2.6] : [0, 1];
  }

  function sourcePdf(src: SrcKind, x: number): number {
    if (src === 'uniform') return x >= 0 && x <= 1 ? 1 : 0;
    if (src === 'beta') return x >= 0 && x <= 1 ? 6 * x * (1 - x) : 0;
    return normalPdf(x, 0, 1);
  }

  function sourceCdf(src: SrcKind, x: number): number {
    if (src === 'uniform') return clamp(x, 0, 1);
    if (src === 'beta') {
      const t = clamp(x, 0, 1);
      return t * t * (3 - 2 * t);
    }
    return normalCdf(x, 0, 1);
  }

  function invStandardNormal(p: number): number {
    // Bisection on normalCdf — exact to ~1e-8 and dependency-free
    let lo = -6;
    let hi = 6;
    const t = clamp(p, 1e-8, 1 - 1e-8);
    for (let i = 0; i < 42; i++) {
      const mid = 0.5 * (lo + hi);
      if (normalCdf(mid, 0, 1) < t) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  function buildWarp(src: SrcKind, warp: WarpKind, p: number): WarpSpec {
    const unit = src !== 'normal';
    if (warp === 'pow') {
      if (unit) {
        return {
          g: (x) => Math.pow(clamp(x, 0, 1), p),
          dg: (x) => p * Math.pow(Math.max(1e-5, clamp(x, 0, 1)), p - 1),
          inv: (y) => Math.pow(clamp(y, 0, 1), 1 / p),
          yMin: 0,
          yMax: 1,
          label: `g(x) = x^${p.toFixed(2)}`,
          tex: `g(x) = x^{${p.toFixed(2)}}`,
        };
      }
      const lim = Math.pow(2.6, p);
      return {
        g: (x) => Math.sign(x) * Math.pow(Math.abs(x), p),
        dg: (x) => p * Math.pow(Math.max(1e-4, Math.abs(x)), p - 1),
        inv: (y) => Math.sign(y) * Math.pow(Math.abs(y), 1 / p),
        yMin: -lim,
        yMax: lim,
        label: `g(x) = sgn(x)|x|^${p.toFixed(2)}`,
        tex: `g(x) = \\mathrm{sgn}(x)|x|^{${p.toFixed(2)}}`,
        note: 'Odd signed power (monotone)',
      };
    }
    if (warp === 'exp') {
      if (unit) {
        const yMax = Math.exp(p);
        return {
          g: (x) => Math.exp(p * x),
          dg: (x) => p * Math.exp(p * x),
          inv: (y) => Math.log(Math.max(1e-6, y)) / p,
          yMin: 1,
          yMax,
          label: `g(x) = exp(${p.toFixed(2)}x)`,
          tex: `g(x) = e^{${p.toFixed(2)}x}`,
        };
      }
      const yMax = Math.min(8.5, Math.exp(2.0 * p));
      return {
        g: (x) => Math.exp(p * x),
        dg: (x) => p * Math.exp(p * x),
        inv: (y) => Math.log(Math.max(1e-6, y)) / p,
        yMin: 0,
        yMax,
        label: `g(x) = exp(${p.toFixed(2)}x)`,
        tex: `g(x) = e^{${p.toFixed(2)}x}`,
        note: p === 1 ? 'Exact Log-Normal(0,1)' : `Log-Normal(0, ${p.toFixed(2)}²)`,
      };
    }
    if (warp === 'sigmoid') {
      const c = unit ? 0.5 : 0.0;
      const sig = (x: number) => 1 / (1 + Math.exp(-p * (x - c)));
      return {
        g: sig,
        dg: (x) => {
          const s = sig(x);
          return p * s * (1 - s);
        },
        inv: (y) => {
          const yc = clamp(y, 1e-6, 1 - 1e-6);
          return c + Math.log(yc / (1 - yc)) / p;
        },
        yMin: 0,
        yMax: 1,
        label: unit ? `g(x) = σ(${p.toFixed(1)}(x−0.5))` : `g(x) = σ(${p.toFixed(1)}x)`,
        tex: unit
          ? `g(x) = \\sigma(${p.toFixed(1)}(x - 0.5))`
          : `g(x) = \\sigma(${p.toFixed(1)}x)`,
        note: unit ? 'S-curve compresses tails' : 'Logistic-Normal',
      };
    }
    // explog: -log(1 - u) / lambda
    const yMax = 4.5 / p;
    if (unit) {
      return {
        g: (x) => -Math.log(Math.max(1e-6, 1 - clamp(x, 0, 1 - 1e-6))) / p,
        dg: (x) => 1 / (p * Math.max(1e-6, 1 - clamp(x, 0, 1 - 1e-6))),
        inv: (y) => 1 - Math.exp(-p * Math.max(0, y)),
        yMin: 0,
        yMax,
        label: `g(x) = −log(1−x)/${p.toFixed(2)}`,
        tex: `g(x) = -\\tfrac{1}{${p.toFixed(2)}}\\log(1 - x)`,
        note: src === 'uniform' ? `Exact Exp(${p.toFixed(2)})` : 'Inverse-CDF warp',
      };
    }
    return {
      g: (x) => -Math.log(Math.max(1e-7, 1 - normalCdf(x, 0, 1))) / p,
      dg: (x) => normalPdf(x, 0, 1) / (p * Math.max(1e-7, 1 - normalCdf(x, 0, 1))),
      inv: (y) => invStandardNormal(1 - Math.exp(-p * Math.max(0, y))),
      yMin: 0,
      yMax,
      label: `g(x) = −log(1−Φ(x))/${p.toFixed(2)}`,
      tex: `g(x) = -\\tfrac{1}{${p.toFixed(2)}}\\log(1 - \\Phi(x))`,
      note: `Φ → Exp(${p.toFixed(2)})`,
    };
  }

  function outputPdf(src: SrcKind, warp: WarpSpec, y: number): number {
    if (y <= warp.yMin + 1e-7 && warp.yMin === 0) {
      const x = warp.inv(y);
      const d = Math.abs(warp.dg(x));
      return d < 1e-5 ? 1e4 : sourcePdf(src, x) / d;
    }
    const x = warp.inv(y);
    const d = Math.abs(warp.dg(x));
    if (d < 1e-5) return 1e4;
    return sourcePdf(src, x) / d;
  }

  function drawWarp(): void {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 675 : 345;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { src, warp, uProbe, param } = s1State;
    const [xMin, xMax] = sourceDomain(src);
    const spec = buildWarp(src, warp, param);

    const x0 = xMin + uProbe * (xMax - xMin);
    const dxHalf = src === 'normal' ? 0.2 : 0.04;
    const xLo = clamp(x0 - dxHalf, xMin + 0.002, xMax - 0.004);
    const xHi = clamp(x0 + dxHalf, xMin + 0.004, xMax - 0.002);
    const y0 = spec.g(x0);
    const yLo = spec.g(xLo);
    const yHi = spec.g(xHi);
    const slope = Math.abs(spec.dg(x0));
    const fx0 = sourcePdf(src, x0);
    const fy0 = slope > 1e-5 ? fx0 / slope : Infinity;
    const stripArea = sourceCdf(src, xHi) - sourceCdf(src, xLo);

    const padL = 16;
    const padR = 16;
    let bIn: { x: number; y: number; w: number; h: number };
    let bMid: { x: number; y: number; w: number; h: number };
    let bOut: { x: number; y: number; w: number; h: number };

    if (stacked) {
      const pw = w - padL - padR;
      bIn = { x: padL, y: 26, w: pw, h: 192 };
      bMid = { x: padL, y: bIn.y + bIn.h + 36, w: pw, h: 192 };
      bOut = { x: padL, y: bMid.y + bMid.h + 36, w: pw, h: 192 };
    } else {
      const gap = 22;
      const avail = w - padL - padR - gap * 2;
      const wIn = Math.floor(avail * 0.31);
      const wMid = Math.floor(avail * 0.32);
      const wOut = avail - wIn - wMid;
      bIn = { x: padL, y: 32, w: wIn, h: h - 58 };
      bMid = { x: padL + wIn + gap, y: 32, w: wMid, h: h - 58 };
      bOut = { x: padL + wIn + gap + wMid + gap, y: 32, w: wOut, h: h - 58 };
    }
    s1InputBox = bIn;
    s1CurveBox = bMid;

    // Frame titles
    drawPanelFrame(ctx, bIn, 'Input Density fₓ(x)  (drag)', T.surface, T.border, T.muted);
    drawPanelFrame(ctx, bMid, `Warp: ${spec.label}`, T.surface, T.border, T.muted);
    drawPanelFrame(ctx, bOut, 'Output Density fᵧ(y)  (area = 1)', T.surface, T.border, T.muted);

    // Axis padding inside each box
    const inPad = { l: 30, r: 10, t: 16, b: 24 };
    const inBaseY = bIn.y + bIn.h - inPad.b;
    const inPlotW = bIn.w - inPad.l - inPad.r;
    const inPlotH = bIn.h - inPad.t - inPad.b;
    const fxCap = src === 'beta' ? 1.75 : src === 'uniform' ? 1.45 : 0.48;
    const toInX = (x: number) => bIn.x + inPad.l + ((x - xMin) / (xMax - xMin)) * inPlotW;
    const toInY = (f: number) => inBaseY - (clamp(f, 0, fxCap) / fxCap) * inPlotH;

    // Output scale — sample interior robustly to pick readable vertical cap
    let fyPeak = 0;
    for (let i = 3; i <= 97; i++) {
      const y = spec.yMin + (i / 100) * (spec.yMax - spec.yMin);
      const val = outputPdf(src, spec, y);
      if (Number.isFinite(val)) fyPeak = Math.max(fyPeak, val);
    }
    const baseCap = (1 / Math.max(0.1, spec.yMax - spec.yMin)) * 2.5;
    const fyCap = clamp(fyPeak * 1.18, 0.55, Math.max(2.6, Math.min(4.8, baseCap * 1.6)));

    const outPad = { l: 32, r: 10, t: 16, b: 24 };
    const outBaseY = bOut.y + bOut.h - outPad.b;
    const outPlotW = bOut.w - outPad.l - outPad.r;
    const outPlotH = bOut.h - outPad.t - outPad.b;
    const toOutX = (y: number) => bOut.x + outPad.l + ((y - spec.yMin) / (spec.yMax - spec.yMin)) * outPlotW;
    const toOutY = (f: number) => outBaseY - (clamp(f, 0, fyCap) / fyCap) * outPlotH;

    // Curve panel coords
    const cPad = { l: 30, r: 12, t: 16, b: 24 };
    const cBaseY = bMid.y + bMid.h - cPad.b;
    const cPlotW = bMid.w - cPad.l - cPad.r;
    const cPlotH = bMid.h - cPad.t - cPad.b;
    const toCX = (x: number) => bMid.x + cPad.l + ((x - xMin) / (xMax - xMin)) * cPlotW;
    const toCY = (y: number) => cBaseY - clamp((y - spec.yMin) / (spec.yMax - spec.yMin), 0, 1) * cPlotH;

    // --- LEFT PANEL: Input Density + Equal-Width Ribbons ---
    const hlArea = activeHl === 'area-ink';
    const hlPull = activeHl === 'inverse-pullback';
    const hlStretch = activeHl === 'local-stretch';
    const s1Active = hlArea || hlPull || hlStretch;

    const nRib = src === 'normal' ? 10 : 8;
    const ribDx = (xMax - xMin) / nRib;
    for (let i = 0; i < nRib; i++) {
      const a = xMin + i * ribDx;
      const b = a + ribDx;
      ctx.beginPath();
      ctx.moveTo(toInX(a), inBaseY);
      const steps = 12;
      for (let k = 0; k <= steps; k++) {
        const xx = a + (k / steps) * (b - a);
        ctx.lineTo(toInX(xx), toInY(sourcePdf(src, xx)));
      }
      ctx.lineTo(toInX(b), inBaseY);
      ctx.closePath();
      const fillBase = i % 2 === 0 ? 0.16 : 0.06;
      ctx.fillStyle = rgba(T.blue, hlPull ? fillBase * 1.45 : s1Active ? fillBase * 0.52 : fillBase);
      ctx.fill();
      ctx.strokeStyle = rgba(T.blue, hlPull ? 0.44 : s1Active ? 0.14 : 0.25);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Highlighted input probe ribbon
    ctx.beginPath();
    ctx.moveTo(toInX(xLo), inBaseY);
    for (let k = 0; k <= 16; k++) {
      const xx = xLo + (k / 16) * (xHi - xLo);
      ctx.lineTo(toInX(xx), toInY(sourcePdf(src, xx)));
    }
    ctx.lineTo(toInX(xHi), inBaseY);
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, hlArea ? 0.68 : s1Active ? 0.26 : 0.5);
    ctx.fill();
    if (hlArea) {
      ctx.strokeStyle = rgba(T.amber, 0.32);
      ctx.lineWidth = 6.0;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlArea ? 1.0 : s1Active ? 0.55 : 0.96);
    ctx.lineWidth = hlArea ? 2.6 : 1.8;
    ctx.stroke();

    // Input curve outline
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xx = xMin + (i / 140) * (xMax - xMin);
      const px = toInX(xx);
      const py = toInY(sourcePdf(src, xx));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlPull) {
      ctx.strokeStyle = rgba(T.blue, 0.3);
      ctx.lineWidth = 6.5;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, hlPull ? 1.0 : s1Active ? 0.55 : 0.98);
    ctx.lineWidth = hlPull ? 3.1 : 2.2;
    ctx.stroke();

    // Probe handle dot on x-axis
    if (hlArea || hlPull) {
      ctx.fillStyle = rgba(hlPull ? T.blue : T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(toInX(x0), inBaseY, 8.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(hlPull ? T.blue : T.amber, 1);
    ctx.beginPath();
    ctx.arc(toInX(x0), inBaseY, hlArea || hlPull ? 5.2 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Input axes & ticks
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bIn.x + inPad.l, inBaseY);
    ctx.lineTo(bIn.x + bIn.w - inPad.r, inBaseY);
    ctx.moveTo(bIn.x + inPad.l, bIn.y + inPad.t);
    ctx.lineTo(bIn.x + inPad.l, inBaseY);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const xTickStep = niceStep(xMax - xMin, 4);
    for (let t = Math.ceil(xMin / xTickStep) * xTickStep; t <= xMax + 1e-6; t += xTickStep) {
      ctx.fillText(formatTick(t), toInX(t), inBaseY + 14);
    }
    ctx.textAlign = 'right';
    const fInStep = niceStep(fxCap, 3);
    for (let t = 0; t <= fxCap + 1e-6; t += fInStep) {
      ctx.fillText(formatTick(t), bIn.x + inPad.l - 4, toInY(t) + 3.5);
    }
    drawTextPill(
      ctx,
      [{ text: `area = ${stripArea.toFixed(3)}`, color: rgba(T.amber, 1) }],
      bIn.x + bIn.w - 8,
      bIn.y + 7,
      rgba(T.bg, 0.88),
      'right',
      15,
      hlArea ? rgba(T.amber, 0.92) : undefined,
    );

    // --- CENTER PANEL: Transformation Curve y = g(x) ---
    ctx.save();
    ctx.beginPath();
    ctx.rect(bMid.x + cPad.l, bMid.y + cPad.t, cPlotW, cPlotH);
    ctx.clip();

    // Probe band projection (xLo..xHi -> yLo..yHi)
    ctx.fillStyle = rgba(T.amber, hlArea ? 0.36 : s1Active ? 0.1 : 0.22);
    ctx.fillRect(toCX(xLo), bMid.y + cPad.t, Math.max(1.5, toCX(xHi) - toCX(xLo)), cPlotH);
    const pyLo = toCY(yLo);
    const pyHi = toCY(yHi);
    ctx.fillRect(bMid.x + cPad.l, Math.min(pyLo, pyHi), cPlotW, Math.max(1.5, Math.abs(pyHi - pyLo)));

    // Dashed guide lines to (x0, y0)
    if (y0 >= spec.yMin && y0 <= spec.yMax) {
      ctx.beginPath();
      ctx.moveTo(toCX(x0), cBaseY);
      ctx.lineTo(toCX(x0), toCY(y0));
      ctx.lineTo(bMid.x + cPad.l, toCY(y0));
      if (hlPull) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 6.0;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(T.blue, 0.98);
        ctx.lineWidth = 2.2;
      } else {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.amber, hlArea ? 0.98 : s1Active ? 0.42 : 0.8);
        ctx.lineWidth = hlArea ? 1.8 : 1.2;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Transformation curve
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= 140; i++) {
      const xx = xMin + (i / 140) * (xMax - xMin);
      const yy = spec.g(xx);
      if (yy < spec.yMin - 0.1 || yy > spec.yMax + 0.1) {
        started = false;
        continue;
      }
      const px = toCX(xx);
      const py = toCY(yy);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = rgba(T.purple, hlStretch ? 1.0 : s1Active ? 0.56 : 0.96);
    ctx.lineWidth = hlStretch ? 2.8 : 2.4;
    ctx.stroke();

    // Tangent slope line at (x0, y0)
    if (y0 >= spec.yMin && y0 <= spec.yMax && Number.isFinite(slope)) {
      const dt = (xMax - xMin) * (hlStretch ? 0.19 : 0.14);
      const sx1 = x0 - dt;
      const sx2 = x0 + dt;
      const sy1 = y0 - slope * dt;
      const sy2 = y0 + slope * dt;
      ctx.beginPath();
      ctx.moveTo(toCX(sx1), toCY(sy1));
      ctx.lineTo(toCX(sx2), toCY(sy2));
      if (hlStretch) {
        ctx.strokeStyle = rgba(T.crimson, 0.3);
        ctx.lineWidth = 7.2;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.crimson, hlStretch ? 1.0 : s1Active ? 0.48 : 0.92);
      ctx.lineWidth = hlStretch ? 2.9 : 1.8;
      ctx.stroke();

      if (hlPull || hlStretch) {
        ctx.fillStyle = rgba(hlPull ? T.blue : T.crimson, 0.3);
        ctx.beginPath();
        ctx.arc(toCX(x0), toCY(y0), 9.0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(hlPull ? T.blue : T.amber, 1);
      ctx.beginPath();
      ctx.arc(toCX(x0), toCY(y0), hlPull || hlStretch ? 5.3 : 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();

    // Curve axes & ticks
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bMid.x + cPad.l, cBaseY);
    ctx.lineTo(bMid.x + bMid.w - cPad.r, cBaseY);
    ctx.moveTo(bMid.x + cPad.l, bMid.y + cPad.t);
    ctx.lineTo(bMid.x + cPad.l, cBaseY);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let t = Math.ceil(xMin / xTickStep) * xTickStep; t <= xMax + 1e-6; t += xTickStep) {
      ctx.fillText(formatTick(t), toCX(t), cBaseY + 14);
    }
    const yTickStep = niceStep(spec.yMax - spec.yMin, 4);
    ctx.textAlign = 'right';
    for (let t = Math.ceil(spec.yMin / yTickStep) * yTickStep; t <= spec.yMax + 1e-6; t += yTickStep) {
      ctx.fillText(formatTick(t), bMid.x + cPad.l - 4, toCY(t) + 3.5);
    }

    drawTextPill(
      ctx,
      [
        { text: `|g′(x₀)| = ${slope > 99 ? '>99' : slope.toFixed(2)}`, color: rgba(T.crimson, 0.96) },
        ...(spec.note ? [{ text: spec.note, color: rgba(T.muted, 1) }] : []),
      ],
      bMid.x + bMid.w - 8,
      bMid.y + 7,
      rgba(T.bg, 0.88),
      'right',
      15,
      hlStretch ? rgba(T.crimson, 0.95) : undefined,
    );

    // --- RIGHT PANEL: Output Density f_Y(y) + Mapped Ribbons ---
    ctx.save();
    ctx.beginPath();
    ctx.rect(bOut.x + outPad.l, bOut.y + outPad.t - 4, outPlotW, outPlotH + 6);
    ctx.clip();

    for (let i = 0; i < nRib; i++) {
      const a = spec.g(Math.max(xMin + 1e-4, xMin + i * ribDx));
      const b = spec.g(Math.min(xMax - 1e-4, xMin + (i + 1) * ribDx));
      const lo = Math.max(spec.yMin, Math.min(a, b));
      const hi = Math.min(spec.yMax, Math.max(a, b));
      if (hi <= lo) continue;
      ctx.beginPath();
      ctx.moveTo(toOutX(lo), outBaseY);
      const steps = 16;
      for (let k = 0; k <= steps; k++) {
        const yy = lo + (k / steps) * (hi - lo);
        ctx.lineTo(toOutX(yy), toOutY(outputPdf(src, spec, yy)));
      }
      ctx.lineTo(toOutX(hi), outBaseY);
      ctx.closePath();
      const fillOut = i % 2 === 0 ? 0.22 : 0.08;
      ctx.fillStyle = rgba(T.teal, s1Active ? fillOut * 0.48 : fillOut);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, s1Active ? 0.16 : 0.34);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Highlighted output probe ribbon
    const yStripLo = clamp(Math.min(yLo, yHi), spec.yMin, spec.yMax);
    const yStripHi = clamp(Math.max(yLo, yHi), spec.yMin, spec.yMax);
    if (yStripHi > yStripLo) {
      ctx.beginPath();
      ctx.moveTo(toOutX(yStripLo), outBaseY);
      for (let k = 0; k <= 20; k++) {
        const yy = yStripLo + (k / 20) * (yStripHi - yStripLo);
        ctx.lineTo(toOutX(yy), toOutY(outputPdf(src, spec, yy)));
      }
      ctx.lineTo(toOutX(yStripHi), outBaseY);
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, hlArea ? 0.7 : s1Active ? 0.26 : 0.52);
      ctx.fill();
      if (hlArea) {
        ctx.strokeStyle = rgba(T.amber, 0.32);
        ctx.lineWidth = 6.0;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.amber, hlArea ? 1.0 : s1Active ? 0.55 : 0.96);
      ctx.lineWidth = hlArea ? 2.6 : 1.8;
      ctx.stroke();
    }

    // Output PDF curve
    let clippedSpike = false;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const yy = spec.yMin + (i / 200) * (spec.yMax - spec.yMin);
      const val = outputPdf(src, spec, yy);
      if (val > fyCap) clippedSpike = true;
      const px = toOutX(yy);
      const py = toOutY(val);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, s1Active ? 0.55 : 0.98);
    ctx.lineWidth = 2.3;
    ctx.stroke();
    ctx.restore();

    // Output axes & ticks
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bOut.x + outPad.l, outBaseY);
    ctx.lineTo(bOut.x + bOut.w - outPad.r, outBaseY);
    ctx.moveTo(bOut.x + outPad.l, bOut.y + outPad.t);
    ctx.lineTo(bOut.x + outPad.l, outBaseY);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let t = Math.ceil(spec.yMin / yTickStep) * yTickStep; t <= spec.yMax + 1e-6; t += yTickStep) {
      ctx.fillText(formatTick(t), toOutX(t), outBaseY + 14);
    }
    ctx.textAlign = 'right';
    const fOutStep = niceStep(fyCap, 3);
    for (let t = 0; t <= fyCap + 1e-6; t += fOutStep) {
      ctx.fillText(formatTick(t), bOut.x + outPad.l - 4, toOutY(t) + 3.5);
    }

    drawTextPill(
      ctx,
      [
        { text: `area = ${stripArea.toFixed(3)}`, color: rgba(T.amber, 1) },
        ...(clippedSpike ? [{ text: '▲ spike > axis cap', color: rgba(T.crimson, 0.95) }] : []),
      ],
      bOut.x + bOut.w - 8,
      bOut.y + 7,
      rgba(T.bg, 0.88),
      'right',
      15,
      hlArea ? rgba(T.amber, 0.92) : undefined,
    );

    const dy = Math.abs(yHi - yLo);
    const dx = Math.abs(xHi - xLo);
    valJ1X0.textContent = x0.toFixed(2);
    valJ1Param.textContent = param.toFixed(2);
    const fyTxt = Number.isFinite(fy0) && fy0 < 100 ? fy0.toFixed(3) : '∞';
    j1Readout.textContent = `x₀=${x0.toFixed(2)} → y₀=${y0.toFixed(3)} · Δx=${dx.toFixed(3)} → Δy=${dy.toFixed(3)} · |g′|=${slope.toFixed(2)} · fₓ=${fx0.toFixed(3)} → fᵧ=${fyTxt} · area=${stripArea.toFixed(3)}`;
    j1Eq.innerHTML = renderInlineMath(
      `${spec.tex}, \\quad f_Y(${y0.toFixed(3)}) = \\frac{\\hl{inverse-pullback}{blue}{f_X(${x0.toFixed(2)})}}{\\hl{local-stretch}{crimson}{|g'(${x0.toFixed(2)})|}} = \\frac{${fx0.toFixed(3)}}{${slope.toFixed(2)}} = ${Number.isFinite(fy0) && fy0 < 100 ? fy0.toFixed(3) : '\\infty'}`,
    );
  }

  function updateProbeFromClientX(clientX: number, box: { x: number; y: number; w: number; h: number }): void {
    const rect = s1Canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const padL = 30;
    const padR = 10;
    const u = clamp((px - (box.x + padL)) / Math.max(10, box.w - padL - padR), 0.06, 0.94);
    s1State.uProbe = u;
    slJ1X0.value = u.toFixed(2);
    drawWarp();
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const inBox = (b: { x: number; y: number; w: number; h: number }) =>
      px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
    if (inBox(s1InputBox)) {
      s1State.dragging = true;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      updateProbeFromClientX(ev.clientX, s1InputBox);
    } else if (inBox(s1CurveBox)) {
      s1State.dragging = true;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      updateProbeFromClientX(ev.clientX, s1CurveBox);
    }
  };
  const onS1Move = (ev: PointerEvent) => {
    if (!s1State.dragging) return;
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const targetBox = px >= s1CurveBox.x ? s1CurveBox : s1InputBox;
    updateProbeFromClientX(ev.clientX, targetBox);
  };
  const onS1Up = () => {
    s1State.dragging = false;
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  window.addEventListener('pointerup', onS1Up);

  s1SrcBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1SrcBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.src = (btn.dataset.src as SrcKind) ?? 'uniform';
      syncJ1ParamUi(s1State.warp === 'sigmoid');
      drawWarp();
    });
  });
  s1WarpBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1WarpBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1State.warp = (btn.dataset.warp as WarpKind) ?? 'pow';
      syncJ1ParamUi(true);
      drawWarp();
    });
  });
  slJ1X0.addEventListener('input', () => {
    s1State.uProbe = Number(slJ1X0.value);
    drawWarp();
  });
  slJ1Param.addEventListener('input', () => {
    s1State.param = Number(slJ1Param.value);
    drawWarp();
  });
  syncJ1ParamUi(false);

  // =========================================================================
  // Stage 02 — Non-Monotonic Folding (Y = X^2) & 2D Polar Jacobian (r dr dθ)
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-jac-fold');
  const s2ModeBtns = qa<HTMLButtonElement>('.j2-mode');
  const btnJ2Reseed = q<HTMLButtonElement>('#btn-j2-reseed');
  const slJ2Probe = q<HTMLInputElement>('#sl-j2-probe');
  const slJ2Param = q<HTMLInputElement>('#sl-j2-param');
  const lblJ2Probe = q<HTMLElement>('#lbl-j2-probe');
  const valJ2Probe = q<HTMLElement>('#val-j2-probe');
  const lblJ2Param = q<HTMLElement>('#lbl-j2-param');
  const valJ2Param = q<HTMLElement>('#val-j2-param');
  const lblJ2Swa = q<HTMLElement>('#lbl-j2-swa');
  const lblJ2Swb = q<HTMLElement>('#lbl-j2-swb');
  const lblJ2Swsum = q<HTMLElement>('#lbl-j2-swsum');
  const j2Readout = q<HTMLElement>('#j2-readout');
  const j2Eq = q<HTMLElement>('#j2-eq');

  const s2State = {
    mode: 'fold' as 'fold' | 'polar',
    y0: 0.36,
    sigma: 1.0,
    r0: 0.72,
    dr: 0.1,
    seed: 20261,
    darts: [] as Array<{ x: number; y: number; r: number; th: number }>,
    dragging: false,
  };

  function generateDarts(seed: number, count = 1200): Array<{ x: number; y: number; r: number; th: number }> {
    const rng = createSeededRng(seed);
    const out: Array<{ x: number; y: number; r: number; th: number }> = [];
    while (out.length < count) {
      const x = rng() * 2 - 1;
      const y = rng() * 2 - 1;
      const r = Math.hypot(x, y);
      if (r <= 1) {
        out.push({ x, y, r, th: Math.atan2(y, x) });
      }
    }
    return out;
  }
  s2State.darts = generateDarts(s2State.seed);

  let s2Disk = { cx: 0, cy: 0, R: 1 };
  let s2OutBox = { x: 0, y: 0, w: 0, h: 0 };

  function syncJ2Ui(): void {
    if (s2State.mode === 'fold') {
      slJ2Probe.min = '0.02';
      slJ2Probe.max = '2.60';
      slJ2Probe.step = '0.02';
      slJ2Probe.value = s2State.y0.toFixed(2);
      lblJ2Probe.innerHTML = renderTextWithMath('Output probe $y_0$ (shrink toward 0!)');
      slJ2Param.min = '0.50';
      slJ2Param.max = '1.60';
      slJ2Param.step = '0.05';
      slJ2Param.value = s2State.sigma.toFixed(2);
      lblJ2Param.innerHTML = renderTextWithMath('Input spread $\\sigma$');
      lblJ2Swa.innerHTML = renderTextWithMath('$+x$ branch contribution');
      lblJ2Swb.innerHTML = renderTextWithMath('$-x$ branch contribution');
      lblJ2Swsum.innerHTML = renderTextWithMath('Total $f_Y(y)$ (spike at 0)');
      btnJ2Reseed.style.display = 'none';
    } else {
      slJ2Probe.min = '0.14';
      slJ2Probe.max = '0.92';
      slJ2Probe.step = '0.02';
      slJ2Probe.value = s2State.r0.toFixed(2);
      lblJ2Probe.innerHTML = renderTextWithMath('Probe ring radius $r_0$ (or drag disk)');
      slJ2Param.min = '0.05';
      slJ2Param.max = '0.16';
      slJ2Param.step = '0.01';
      slJ2Param.value = s2State.dr.toFixed(2);
      lblJ2Param.innerHTML = renderTextWithMath('Ring width $\\Delta r$');
      lblJ2Swa.innerHTML = renderTextWithMath('Probe ring ($r_0$)');
      lblJ2Swb.innerHTML = renderTextWithMath('Inner reference ring ($r = 0.22$)');
      lblJ2Swsum.innerHTML = renderTextWithMath('Exact Jacobian density $f_R(r) = 2r$');
      btnJ2Reseed.style.display = '';
    }
  }

  function drawFold(): void {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? (s2State.mode === 'fold' ? 660 : 560) : 345;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    if (s2State.mode === 'fold') {
      drawFoldMode(ctx, w, h, stacked);
    } else {
      drawPolarMode(ctx, w, h, stacked);
    }
  }

  function drawFoldMode(ctx: CanvasRenderingContext2D, w: number, h: number, stacked: boolean): void {
    const { y0, sigma } = s2State;
    const dyHalf = 0.08;
    const yLo = Math.max(0.002, y0 - dyHalf);
    const yHi = y0 + dyHalf;
    const xLo = Math.sqrt(yLo);
    const xHi = Math.sqrt(yHi);
    const x0 = Math.sqrt(y0);

    const padL = 16;
    const padR = 16;
    let bIn: { x: number; y: number; w: number; h: number };
    let bMid: { x: number; y: number; w: number; h: number };
    let bOut: { x: number; y: number; w: number; h: number };

    if (stacked) {
      const pw = w - padL - padR;
      bIn = { x: padL, y: 26, w: pw, h: 188 };
      bMid = { x: padL, y: bIn.y + bIn.h + 36, w: pw, h: 188 };
      bOut = { x: padL, y: bMid.y + bMid.h + 36, w: pw, h: 188 };
    } else {
      const gap = 22;
      const avail = w - padL - padR - gap * 2;
      const wIn = Math.floor(avail * 0.34);
      const wMid = Math.floor(avail * 0.28);
      const wOut = avail - wIn - wMid;
      bIn = { x: padL, y: 32, w: wIn, h: h - 58 };
      bMid = { x: padL + wIn + gap, y: 32, w: wMid, h: h - 58 };
      bOut = { x: padL + wIn + gap + wMid + gap, y: 32, w: wOut, h: h - 58 };
    }
    s2OutBox = bOut;

    drawPanelFrame(ctx, bIn, 'Input Bell fₓ(x) — Two Branches', T.surface, T.border, T.muted);
    drawPanelFrame(ctx, bMid, '2-to-1 Fold: y = x²', T.surface, T.border, T.muted);
    drawPanelFrame(ctx, bOut, 'Output fᵧ(y) = Stacked Branches (drag)', T.surface, T.border, T.muted);

    // Input bell
    const xSpan = 3.2;
    const inPad = { l: 28, r: 10, t: 18, b: 24 };
    const inBase = bIn.y + bIn.h - inPad.b;
    const inW = bIn.w - inPad.l - inPad.r;
    const inH = bIn.h - inPad.t - inPad.b;
    const fMax = Math.max(0.45, normalPdf(0, 0, sigma) * 1.15);
    const toIX = (x: number) => bIn.x + inPad.l + ((x + xSpan) / (2 * xSpan)) * inW;
    const toIY = (f: number) => inBase - (clamp(f, 0, fMax) / fMax) * inH;

    const hlFoldJac = activeHl === 'fold-jacobian';
    const hlBranch = activeHl === 'branch-sum';
    const s2FoldActive = hlFoldJac || hlBranch;

    // Fill negative side subtle amber, positive side subtle teal
    const fillHalf = (sign: 1 | -1, col: RGB, alpha: number) => {
      ctx.beginPath();
      ctx.moveTo(toIX(0), inBase);
      for (let i = 0; i <= 60; i++) {
        const xx = sign * (i / 60) * xSpan;
        ctx.lineTo(toIX(xx), toIY(normalPdf(xx, 0, sigma)));
      }
      ctx.lineTo(toIX(sign * xSpan), inBase);
      ctx.closePath();
      ctx.fillStyle = rgba(col, alpha);
      ctx.fill();
    };
    fillHalf(-1, T.amber, hlBranch ? 0.22 : s2FoldActive ? 0.09 : 0.16);
    fillHalf(1, T.teal, hlBranch ? 0.22 : s2FoldActive ? 0.09 : 0.16);

    // Highlight symmetric pre-image ribbons
    const drawPreRibbon = (lo: number, hi: number, col: RGB) => {
      ctx.beginPath();
      ctx.moveTo(toIX(lo), inBase);
      for (let k = 0; k <= 14; k++) {
        const xx = lo + (k / 14) * (hi - lo);
        ctx.lineTo(toIX(xx), toIY(normalPdf(xx, 0, sigma)));
      }
      ctx.lineTo(toIX(hi), inBase);
      ctx.closePath();
      ctx.fillStyle = rgba(col, hlBranch ? 0.72 : s2FoldActive ? 0.34 : 0.56);
      ctx.fill();
      if (hlBranch) {
        ctx.strokeStyle = rgba(col, 0.34);
        ctx.lineWidth = 5.5;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(col, hlBranch ? 1.0 : s2FoldActive ? 0.6 : 0.98);
      ctx.lineWidth = hlBranch ? 2.4 : 1.6;
      ctx.stroke();
    };
    drawPreRibbon(-xHi, -xLo, T.amber);
    drawPreRibbon(xLo, xHi, T.teal);

    // Bell outline
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const xx = -xSpan + (i / 120) * (2 * xSpan);
      if (i === 0) ctx.moveTo(toIX(xx), toIY(normalPdf(xx, 0, sigma)));
      else ctx.lineTo(toIX(xx), toIY(normalPdf(xx, 0, sigma)));
    }
    ctx.strokeStyle = rgba(T.fg, 0.85);
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(bIn.x + inPad.l, inBase);
    ctx.lineTo(bIn.x + bIn.w - inPad.r, inBase);
    ctx.stroke();
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const tx of [-2, -1, 0, 1, 2]) ctx.fillText(`${tx}`, toIX(tx), inBase + 14);

    // Center: folding parabola y = x^2
    const mPad = { l: 24, r: 10, t: 18, b: 24 };
    const mBase = bMid.y + bMid.h - mPad.b;
    const mW = bMid.w - mPad.l - mPad.r;
    const mH = bMid.h - mPad.t - mPad.b;
    const ySpan = 3.2;
    const xMSpan = Math.sqrt(ySpan) * 1.1;
    const toMX = (x: number) => bMid.x + mPad.l + ((x + xMSpan) / (2 * xMSpan)) * mW;
    const toMY = (y: number) => mBase - (clamp(y, 0, ySpan) / ySpan) * mH;

    // Horizontal probe band yLo..yHi
    ctx.fillStyle = rgba(T.purple, hlBranch ? 0.34 : s2FoldActive ? 0.12 : 0.18);
    ctx.fillRect(bMid.x + mPad.l, toMY(yHi), mW, Math.max(2, toMY(yLo) - toMY(yHi)));

    // Parabola left (-x amber) & right (+x teal)
    ctx.lineWidth = hlBranch ? 2.9 : 2.5;
    ctx.strokeStyle = rgba(T.amber, hlFoldJac ? 0.65 : 0.95);
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const xx = -xMSpan + (i / 60) * xMSpan;
      if (i === 0) ctx.moveTo(toMX(xx), toMY(xx * xx));
      else ctx.lineTo(toMX(xx), toMY(xx * xx));
    }
    ctx.stroke();

    ctx.strokeStyle = rgba(T.teal, hlFoldJac ? 0.65 : 0.95);
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const xx = (i / 60) * xMSpan;
      if (i === 0) ctx.moveTo(toMX(xx), toMY(xx * xx));
      else ctx.lineTo(toMX(xx), toMY(xx * xx));
    }
    ctx.stroke();

    // Tangent slopes at ±x0 spotlighting g'(x) = 2 sqrt(y)
    if (hlFoldJac) {
      const dt = 0.42;
      for (const sgn of [-1, 1] as const) {
        const cx0 = sgn * x0;
        const slope = 2 * cx0;
        ctx.beginPath();
        ctx.moveTo(toMX(cx0 - dt), toMY(y0 - slope * dt));
        ctx.lineTo(toMX(cx0 + dt), toMY(y0 + slope * dt));
        ctx.strokeStyle = rgba(T.crimson, 0.3);
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.strokeStyle = rgba(T.crimson, 0.98);
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    // Dashed drop lines at -x0 and +x0
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = hlBranch ? 1.8 : 1.2;
    ctx.strokeStyle = rgba(T.amber, hlBranch ? 1.0 : 0.85);
    ctx.beginPath();
    ctx.moveTo(toMX(-x0), mBase);
    ctx.lineTo(toMX(-x0), toMY(y0));
    ctx.lineTo(toMX(0), toMY(y0));
    ctx.stroke();

    ctx.strokeStyle = rgba(T.teal, hlBranch ? 1.0 : 0.85);
    ctx.beginPath();
    ctx.moveTo(toMX(x0), mBase);
    ctx.lineTo(toMX(x0), toMY(y0));
    ctx.lineTo(toMX(0), toMY(y0));
    ctx.stroke();
    ctx.setLineDash([]);

    for (const [xx, col] of [[-x0, T.amber], [x0, T.teal]] as const) {
      if (hlBranch || hlFoldJac) {
        ctx.fillStyle = rgba(hlFoldJac ? T.crimson : col, 0.3);
        ctx.beginPath();
        ctx.arc(toMX(xx), toMY(y0), 8.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(col, 1);
      ctx.beginPath();
      ctx.arc(toMX(xx), toMY(y0), hlBranch || hlFoldJac ? 5.1 : 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(bMid.x + mPad.l, mBase);
    ctx.lineTo(bMid.x + bMid.w - mPad.r, mBase);
    ctx.moveTo(toMX(0), bMid.y + mPad.t);
    ctx.lineTo(toMX(0), mBase);
    ctx.stroke();
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('−x₀', toMX(-x0), mBase + 14);
    ctx.fillText('+x₀', toMX(x0), mBase + 14);
    drawTextPill(
      ctx,
      [{ text: `|g′| = ${(2 * x0).toFixed(2)}`, color: rgba(T.crimson, 0.96) }],
      bMid.x + bMid.w - 8,
      bMid.y + 7,
      rgba(T.bg, 0.88),
      'right',
      15,
      hlFoldJac ? rgba(T.crimson, 0.95) : undefined,
    );

    // Right panel: Output stacked density f_Y(y)
    const oPad = { l: 30, r: 10, t: 18, b: 24 };
    const oBase = bOut.y + bOut.h - oPad.b;
    const oW = bOut.w - oPad.l - oPad.r;
    const oH = bOut.h - oPad.t - oPad.b;
    const fyCap = 2.6;
    const toOX = (y: number) => bOut.x + oPad.l + (y / ySpan) * oW;
    const toOY = (f: number) => oBase - (clamp(f, 0, fyCap) / fyCap) * oH;

    const branchPdf = (y: number) => (y <= 1e-4 ? 1e4 : normalPdf(Math.sqrt(y), 0, sigma) / (2 * Math.sqrt(y)));

    ctx.save();
    ctx.beginPath();
    ctx.rect(bOut.x + oPad.l, bOut.y + oPad.t - 4, oW, oH + 6);
    ctx.clip();

    // Spike halo zone near y = 0 when fold-jacobian is highlighted
    if (hlFoldJac) {
      ctx.fillStyle = rgba(T.crimson, 0.2);
      ctx.fillRect(toOX(0), bOut.y + oPad.t - 2, toOX(0.22) - toOX(0), oH + 2);
    }

    // Amber bottom half (-x branch)
    ctx.beginPath();
    ctx.moveTo(toOX(0.004), oBase);
    for (let i = 1; i <= 180; i++) {
      const yy = (i / 180) * ySpan;
      ctx.lineTo(toOX(yy), toOY(branchPdf(yy)));
    }
    ctx.lineTo(toOX(ySpan), oBase);
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, hlBranch ? 0.34 : s2FoldActive ? 0.12 : 0.24);
    ctx.fill();

    // Teal top half (+x branch stacked)
    ctx.beginPath();
    for (let i = 1; i <= 180; i++) {
      const yy = (i / 180) * ySpan;
      const b1 = branchPdf(yy);
      if (i === 1) ctx.moveTo(toOX(yy), toOY(b1));
      else ctx.lineTo(toOX(yy), toOY(b1));
    }
    for (let i = 180; i >= 1; i--) {
      const yy = (i / 180) * ySpan;
      ctx.lineTo(toOX(yy), toOY(2 * branchPdf(yy)));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlBranch ? 0.38 : s2FoldActive ? 0.14 : 0.28);
    ctx.fill();

    // Probe output strip stacked
    ctx.beginPath();
    ctx.moveTo(toOX(yLo), oBase);
    for (let k = 0; k <= 16; k++) {
      const yy = yLo + (k / 16) * (yHi - yLo);
      ctx.lineTo(toOX(yy), toOY(branchPdf(yy)));
    }
    ctx.lineTo(toOX(yHi), oBase);
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, hlBranch ? 0.8 : s2FoldActive ? 0.38 : 0.65);
    ctx.fill();

    ctx.beginPath();
    for (let k = 0; k <= 16; k++) {
      const yy = yLo + (k / 16) * (yHi - yLo);
      if (k === 0) ctx.moveTo(toOX(yy), toOY(branchPdf(yy)));
      else ctx.lineTo(toOX(yy), toOY(branchPdf(yy)));
    }
    for (let k = 16; k >= 0; k--) {
      const yy = yLo + (k / 16) * (yHi - yLo);
      ctx.lineTo(toOX(yy), toOY(2 * branchPdf(yy)));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlBranch ? 0.82 : s2FoldActive ? 0.4 : 0.68);
    ctx.fill();

    // Total outline
    ctx.beginPath();
    for (let i = 1; i <= 200; i++) {
      const yy = 0.004 + (i / 200) * (ySpan - 0.004);
      const px = toOX(yy);
      const py = toOY(2 * branchPdf(yy));
      if (i === 1) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlBranch || hlFoldJac) {
      ctx.strokeStyle = rgba(hlFoldJac ? T.crimson : T.purple, 0.3);
      ctx.lineWidth = 6.5;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(hlFoldJac ? T.crimson : T.purple, 0.98);
    ctx.lineWidth = hlBranch || hlFoldJac ? 3.1 : 2.4;
    ctx.stroke();
    ctx.restore();

    // Axes
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(bOut.x + oPad.l, oBase);
    ctx.lineTo(bOut.x + bOut.w - oPad.r, oBase);
    ctx.moveTo(bOut.x + oPad.l, bOut.y + oPad.t);
    ctx.lineTo(bOut.x + oPad.l, oBase);
    ctx.stroke();
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const ty of [0, 0.5, 1, 1.5, 2, 2.5, 3]) ctx.fillText(formatTick(ty), toOX(ty), oBase + 14);
    ctx.textAlign = 'right';
    for (const fv of [0, 1, 2]) ctx.fillText(`${fv}`, bOut.x + oPad.l - 4, toOY(fv) + 3.5);

    const bVal = branchPdf(y0);
    const totalVal = 2 * bVal;
    const areaBranch = normalCdf(xHi, 0, sigma) - normalCdf(xLo, 0, sigma);
    drawTextPill(
      ctx,
      [
        { text: `fᵧ(${y0.toFixed(2)}) = ${totalVal.toFixed(3)}`, color: rgba(T.purple, 1) },
        { text: `= ${bVal.toFixed(2)} + ${bVal.toFixed(2)}`, color: rgba(T.muted, 1) },
      ],
      bOut.x + bOut.w - 8,
      bOut.y + 7,
      rgba(T.bg, 0.88),
      'right',
      15,
      hlBranch ? rgba(T.purple, 0.95) : undefined,
    );

    valJ2Probe.textContent = y0.toFixed(2);
    valJ2Param.textContent = sigma.toFixed(2);
    j2Readout.textContent = `y₀=${y0.toFixed(2)} · ±x₀=±${x0.toFixed(2)} · |g′|=2√y₀=${(2 * x0).toFixed(2)} · fᵧ=${totalVal.toFixed(3)} (${bVal.toFixed(3)} from +x, ${bVal.toFixed(3)} from −x) · strip area=${(2 * areaBranch).toFixed(3)}`;
    j2Eq.innerHTML = renderInlineMath(
      `f_Y(${y0.toFixed(2)}) = \\hl{fold-jacobian}{crimson}{\\frac{1}{2\\sqrt{${y0.toFixed(2)}}}}\\!\\hl{branch-sum}{purple}{\\bigl[f_X(${x0.toFixed(2)}) + f_X(-${x0.toFixed(2)})\\bigr]} = ${bVal.toFixed(3)} + ${bVal.toFixed(3)} = ${totalVal.toFixed(3)}`,
    );
  }

  function drawPolarMode(ctx: CanvasRenderingContext2D, w: number, h: number, stacked: boolean): void {
    const { r0, dr, darts } = s2State;
    const rRef = 0.22;
    const rLo = clamp(r0 - dr / 2, 0, 1);
    const rHi = clamp(r0 + dr / 2, 0, 1);
    const refLo = clamp(rRef - dr / 2, 0, 1);
    const refHi = clamp(rRef + dr / 2, 0, 1);

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 28;
    const lBox = stacked
      ? { x: padL, y: 26, w: w - padL - padR, h: 256 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 224 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    drawPanelFrame(ctx, lBox, 'Unit Disk Dartboard (drag radius r₀)', T.surface, T.border, T.muted);
    drawPanelFrame(ctx, rBox, 'Radial Density Histogram vs. fᵣ(r) = 2r', T.surface, T.border, T.muted);

    // Disk geometry
    const R = Math.min(lBox.w * 0.42, lBox.h * 0.42);
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2 + 4;
    s2Disk = { cx, cy, R };

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.card, 0.92);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle concentric rings
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 0.8;
    for (let r = 0.2; r < 1; r += 0.2) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * R, 0, Math.PI * 2);
      ctx.stroke();
    }

    const hlPolar = activeHl === 'polar-jacobian';
    const hlSumPolar = activeHl === 'branch-sum';

    // Highlight inner reference ring (r = 0.22) in amber
    const drawAnnulus = (a: number, b: number, col: RGB, alpha: number) => {
      ctx.beginPath();
      ctx.arc(cx, cy, b * R, 0, Math.PI * 2);
      ctx.arc(cx, cy, a * R, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = rgba(col, alpha);
      ctx.fill();
    };
    drawAnnulus(refLo, refHi, T.amber, hlPolar ? 0.16 : 0.28);
    drawAnnulus(rLo, rHi, T.teal, hlPolar ? 0.44 : 0.28);
    if (hlPolar) {
      ctx.strokeStyle = rgba(T.teal, 0.34);
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rLo * R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, rHi * R, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Wedge patch comparison (Δθ = 0.65 rad)
    const dTh = 0.65;
    const th0 = -0.75;
    const drawWedge = (a: number, b: number, col: RGB, boost = false) => {
      ctx.beginPath();
      ctx.arc(cx, cy, b * R, th0, th0 + dTh);
      ctx.arc(cx, cy, a * R, th0 + dTh, th0, true);
      ctx.closePath();
      ctx.fillStyle = rgba(col, boost ? 0.72 : hlPolar ? 0.28 : 0.52);
      ctx.fill();
      if (boost) {
        ctx.strokeStyle = rgba(col, 0.34);
        ctx.lineWidth = 6.0;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(col, boost ? 1.0 : 0.98);
      ctx.lineWidth = boost ? 2.6 : 1.6;
      ctx.stroke();
    };
    drawWedge(refLo, refHi, T.amber, false);
    drawWedge(rLo, rHi, T.teal, hlPolar);

    // Plot darts
    let cntRef = 0;
    let cntProbe = 0;
    let cntInnerHalf = 0;
    let sumR = 0;
    for (const d of darts) {
      sumR += d.r;
      if (d.r <= 0.5) cntInnerHalf++;
      const inRef = d.r >= refLo && d.r <= refHi;
      const inProbe = d.r >= rLo && d.r <= rHi;
      if (inRef) cntRef++;
      if (inProbe) cntProbe++;
      ctx.fillStyle = inProbe
        ? rgba(T.teal, 0.95)
        : inRef
          ? rgba(T.amber, 0.95)
          : rgba(T.blue, 0.34);
      ctx.beginPath();
      ctx.arc(cx + d.x * R, cy - d.y * R, inProbe || inRef ? 2.2 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center & outer outline
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(T.fg, 0.6);
    ctx.lineWidth = 1.3;
    ctx.stroke();

    drawTextPill(
      ctx,
      [
        { text: `Probe r₀=${r0.toFixed(2)}: ${cntProbe} darts`, color: rgba(T.teal, 1) },
        { text: `Ref r=0.22: ${cntRef} darts`, color: rgba(T.amber, 1) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
    );

    // Right panel: Radial histogram + f_R(r) = 2r
    const rPad = { l: 30, r: 14, t: 18, b: 24 };
    const baseY = rBox.y + rBox.h - rPad.b;
    const plotW = rBox.w - rPad.l - rPad.r;
    const plotH = rBox.h - rPad.t - rPad.b;
    const fMax = 2.35;
    const toRX = (r: number) => rBox.x + rPad.l + r * plotW;
    const toRY = (f: number) => baseY - (clamp(f, 0, fMax) / fMax) * plotH;

    const bins = 10;
    const bw = 1 / bins;
    const counts = new Array(bins).fill(0);
    for (const d of darts) {
      const idx = Math.min(bins - 1, Math.floor(d.r / bw));
      counts[idx]++;
    }
    for (let i = 0; i < bins; i++) {
      const a = i * bw;
      const b = a + bw;
      const mid = 0.5 * (a + b);
      const dens = counts[i] / (darts.length * bw);
      const isProbe = mid >= rLo && mid <= rHi;
      const isRef = mid >= refLo && mid <= refHi;
      ctx.fillStyle = isProbe
        ? rgba(T.teal, hlPolar ? 0.78 : 0.58)
        : isRef
          ? rgba(T.amber, hlPolar ? 0.3 : 0.55)
          : rgba(T.blue, hlPolar ? 0.14 : 0.25);
      ctx.strokeStyle = isProbe
        ? rgba(T.teal, hlPolar ? 1.0 : 0.96)
        : isRef
          ? rgba(T.amber, hlPolar ? 0.58 : 0.96)
          : rgba(T.blue, hlPolar ? 0.32 : 0.5);
      ctx.lineWidth = isProbe && hlPolar ? 2.1 : 1.1;
      const px = toRX(a);
      const pw = toRX(b) - px - 1;
      const py = toRY(dens);
      ctx.fillRect(px, py, pw, baseY - py);
      ctx.strokeRect(px, py, pw, baseY - py);
    }

    // Naive uniform f(r) = 1 dashed line
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlPolar || hlSumPolar ? 0.38 : 0.78);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    ctx.lineTo(toRX(1), toRY(1));
    ctx.stroke();
    ctx.setLineDash([]);

    // Exact linear density f_R(r) = 2r
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(0));
    ctx.lineTo(toRX(1), toRY(2));
    if (hlPolar || hlSumPolar) {
      ctx.strokeStyle = rgba(hlPolar ? T.teal : T.purple, 0.32);
      ctx.lineWidth = 7.0;
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(hlPolar ? T.teal : T.purple, 0.98);
    ctx.lineWidth = hlPolar || hlSumPolar ? 3.4 : 2.6;
    ctx.stroke();

    // Probe point on 2r
    if (hlPolar || hlSumPolar) {
      ctx.fillStyle = rgba(hlPolar ? T.teal : T.purple, 0.3);
      ctx.beginPath();
      ctx.arc(toRX(r0), toRY(2 * r0), 9.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.beginPath();
    ctx.arc(toRX(r0), toRY(2 * r0), hlPolar || hlSumPolar ? 5.6 : 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Axes
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.beginPath();
    ctx.moveTo(rBox.x + rPad.l, baseY);
    ctx.lineTo(rBox.x + rBox.w - rPad.r, baseY);
    ctx.moveTo(rBox.x + rPad.l, rBox.y + rPad.t);
    ctx.lineTo(rBox.x + rPad.l, baseY);
    ctx.stroke();

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const rv of [0, 0.2, 0.4, 0.6, 0.8, 1]) ctx.fillText(rv === 0 || rv === 1 ? `${rv}` : rv.toFixed(1), toRX(rv), baseY + 14);
    ctx.textAlign = 'right';
    for (const fv of [0, 1, 2]) ctx.fillText(`${fv}`, rBox.x + rPad.l - 4, toRY(fv) + 3.5);

    const exactAreaRatio = r0 / rRef;
    drawTextPill(
      ctx,
      [
        { text: `fᵣ(${r0.toFixed(2)}) = ${(2 * r0).toFixed(2)}`, color: rgba(T.purple, 1) },
        { text: `Ring area = ${exactAreaRatio.toFixed(1)}× ref`, color: rgba(T.teal, 1) },
        { text: `dashed = naive uniform r`, color: rgba(T.crimson, 0.92) },
      ],
      rBox.x + 8,
      rBox.y + 8,
      rgba(T.bg, 0.9),
    );

    const empHalf = cntInnerHalf / darts.length;
    const meanR = sumR / darts.length;
    valJ2Probe.textContent = r0.toFixed(2);
    valJ2Param.textContent = dr.toFixed(2);
    j2Readout.textContent = `N=${darts.length} darts · P(R≤0.5)=${empHalf.toFixed(3)} (exact 0.250) · E[R]=${meanR.toFixed(3)} (exact 0.667) · ring r₀=${r0.toFixed(2)} holds ${cntProbe} darts (${exactAreaRatio.toFixed(1)}× ref)`;
    j2Eq.innerHTML = renderInlineMath(
      `dA = \\hl{polar-jacobian}{teal}{r\\,dr\\,d\\theta} \\implies f_R(r) = \\hl{polar-jacobian}{teal}{2r}, \\qquad f_R(${r0.toFixed(2)}) = ${(2 * r0).toFixed(2)}, \\qquad \\mathbb{P}(R \\le 0.5) = 0.250`,
    );
  }

  function updateS2FromPointer(ev: PointerEvent): void {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (s2State.mode === 'fold') {
      const u = clamp((px - (s2OutBox.x + 30)) / Math.max(10, s2OutBox.w - 40), 0, 1);
      s2State.y0 = clamp(u * 3.2, 0.02, 2.6);
      slJ2Probe.value = s2State.y0.toFixed(2);
    } else {
      const dist = Math.hypot(px - s2Disk.cx, py - s2Disk.cy) / Math.max(10, s2Disk.R);
      s2State.r0 = clamp(dist, 0.14, 0.92);
      slJ2Probe.value = s2State.r0.toFixed(2);
    }
    drawFold();
  }

  const onS2Down = (ev: PointerEvent) => {
    const rect = s2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (s2State.mode === 'fold') {
      if (px >= s2OutBox.x && px <= s2OutBox.x + s2OutBox.w && py >= s2OutBox.y && py <= s2OutBox.y + s2OutBox.h) {
        s2State.dragging = true;
        s2Canvas.setPointerCapture?.(ev.pointerId);
        updateS2FromPointer(ev);
      }
    } else if (Math.hypot(px - s2Disk.cx, py - s2Disk.cy) <= s2Disk.R + 12) {
      s2State.dragging = true;
      s2Canvas.setPointerCapture?.(ev.pointerId);
      updateS2FromPointer(ev);
    }
  };
  const onS2Move = (ev: PointerEvent) => {
    if (s2State.dragging) updateS2FromPointer(ev);
  };
  const onS2Up = () => {
    s2State.dragging = false;
  };
  s2Canvas.addEventListener('pointerdown', onS2Down);
  s2Canvas.addEventListener('pointermove', onS2Move);
  window.addEventListener('pointerup', onS2Up);

  s2ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.mode = (btn.dataset.mode as 'fold' | 'polar') ?? 'fold';
      syncJ2Ui();
      drawFold();
    });
  });
  btnJ2Reseed.addEventListener('click', () => {
    s2State.seed += 17;
    s2State.darts = generateDarts(s2State.seed);
    drawFold();
  });
  slJ2Probe.addEventListener('input', () => {
    if (s2State.mode === 'fold') s2State.y0 = Number(slJ2Probe.value);
    else s2State.r0 = Number(slJ2Probe.value);
    drawFold();
  });
  slJ2Param.addEventListener('input', () => {
    if (s2State.mode === 'fold') s2State.sigma = Number(slJ2Param.value);
    else s2State.dr = Number(slJ2Param.value);
    drawFold();
  });
  syncJ2Ui();

  // =========================================================================
  // Stage 03 — Jaynes' Bertrand Paradox & Shift-and-Zoom Invariance Test
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-jac-bertrand');
  const s3MethodBtns = qa<HTMLButtonElement>('.j3-method');
  const btnJ3Anim = q<HTMLButtonElement>('#btn-j3-anim');
  const btnJ3Reseed = q<HTMLButtonElement>('#btn-j3-reseed');
  const slJ3Shift = q<HTMLInputElement>('#sl-j3-shift');
  const slJ3Scale = q<HTMLInputElement>('#sl-j3-scale');
  const valJ3Shift = q<HTMLElement>('#val-j3-shift');
  const valJ3Scale = q<HTMLElement>('#val-j3-scale');
  const j3Readout = q<HTMLElement>('#j3-readout');
  const j3Eq = q<HTMLElement>('#j3-eq');

  type BertrandMethod = 'endpoints' | 'radius' | 'midpoint';
  interface ChordPool {
    nx: Float32Array;
    ny: Float32Array;
    p: Float32Array; // signed/unsigned distance from origin >= 0
    longBig: Uint8Array;
    count: number;
  }

  const METHOD_INFO: Record<BertrandMethod, { label: string; theory: number; tex: string }> = {
    endpoints: { label: 'Method 1: Endpoints', theory: 1 / 3, tex: '\\tfrac{1}{3}' },
    radius: { label: 'Method 2: Radius', theory: 1 / 2, tex: '\\tfrac{1}{2}' },
    midpoint: { label: 'Method 3: Midpoint Area', theory: 1 / 4, tex: '\\tfrac{1}{4}' },
  };

  const s3State = {
    method: 'endpoints' as BertrandMethod,
    offset: 0.38,
    scale: 0.45,
    angle: 0.405, // ~ (0.35, 0.15) at offset=0.38
    seed: 42,
    animId: null as number | null,
    lastTs: 0,
  };

  const POOL_N = 20000;
  let pools: Record<BertrandMethod, ChordPool>;

  function buildPools(seed: number): Record<BertrandMethod, ChordPool> {
    const rng = createSeededRng(seed);
    const alloc = (): ChordPool => ({
      nx: new Float32Array(POOL_N),
      ny: new Float32Array(POOL_N),
      p: new Float32Array(POOL_N),
      longBig: new Uint8Array(POOL_N),
      count: POOL_N,
    });
    const ep = alloc();
    const rd = alloc();
    const mp = alloc();
    for (let i = 0; i < POOL_N; i++) {
      // Method 1: Random Endpoints
      const a1 = rng() * Math.PI * 2;
      const a2 = rng() * Math.PI * 2;
      const mx = 0.5 * (Math.cos(a1) + Math.cos(a2));
      const my = 0.5 * (Math.sin(a1) + Math.sin(a2));
      const d1 = Math.hypot(mx, my);
      const ang1 = Math.atan2(my, mx);
      ep.nx[i] = Math.cos(ang1);
      ep.ny[i] = Math.sin(ang1);
      ep.p[i] = d1;
      ep.longBig[i] = d1 < 0.5 ? 1 : 0;

      // Method 2: Random Radius (invariant Haar measure dr dtheta)
      const th2 = rng() * Math.PI * 2;
      const d2 = rng();
      rd.nx[i] = Math.cos(th2);
      rd.ny[i] = Math.sin(th2);
      rd.p[i] = d2;
      rd.longBig[i] = d2 < 0.5 ? 1 : 0;

      // Method 3: Random Midpoint uniform by area (R = sqrt(U))
      const th3 = rng() * Math.PI * 2;
      const d3 = Math.sqrt(rng());
      mp.nx[i] = Math.cos(th3);
      mp.ny[i] = Math.sin(th3);
      mp.p[i] = d3;
      mp.longBig[i] = d3 < 0.5 ? 1 : 0;
    }
    return { endpoints: ep, radius: rd, midpoint: mp };
  }
  pools = buildPools(s3State.seed);

  function drawInscribedTriangle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    R: number,
    color: string,
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = -Math.PI / 2 + (k * Math.PI * 2) / 3;
      const vx = cx + Math.cos(a) * R;
      const vy = cy - Math.sin(a) * R;
      if (k === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.stroke();
  }

  function drawChordInDisk(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    R: number,
    nx: number,
    ny: number,
    pSigned: number,
    color: string,
    lineW: number,
  ): void {
    if (Math.abs(pSigned) >= 1) return;
    const h = Math.sqrt(Math.max(0, 1 - pSigned * pSigned));
    const tx = -ny;
    const ty = nx;
    const x1 = nx * pSigned - tx * h;
    const y1 = ny * pSigned - ty * h;
    const x2 = nx * pSigned + tx * h;
    const y2 = ny * pSigned + ty * h;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.moveTo(cx + x1 * R, cy - y1 * R);
    ctx.lineTo(cx + x2 * R, cy - y2 * R);
    ctx.stroke();
  }

  function drawBertrand(): void {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 585 : 350;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { method, offset, scale, angle } = s3State;
    const pool = pools[method];
    const info = METHOD_INFO[method];

    // Keep test circle safely inside unit disk
    const maxOff = Math.max(0, 0.96 - scale);
    const effOff = Math.min(offset, maxOff);
    const sx = effOff * Math.cos(angle);
    const sy = effOff * Math.sin(angle);
    const sr = scale;

    // Empirical invariance computation on full pool
    let bigLong = 0;
    let hitN = 0;
    let smLong = 0;
    for (let i = 0; i < pool.count; i++) {
      bigLong += pool.longBig[i];
      const signed = pool.nx[i] * sx + pool.ny[i] * sy - pool.p[i];
      const ad = Math.abs(signed);
      if (ad < sr) {
        hitN++;
        if (ad < 0.5 * sr) smLong++;
      }
    }
    const pBig = bigLong / pool.count;
    const pSm = hitN > 0 ? smLong / hitN : pBig;
    const drift = pSm - pBig;
    const invariant = Math.abs(drift) < 0.035;

    const padL = 16;
    const padR = 16;
    const gap = stacked ? 36 : 28;
    const lBox = stacked
      ? { x: padL, y: 26, w: w - padL - padR, h: 256 }
      : { x: padL, y: 32, w: Math.floor((w - padL - padR - gap) * 0.5), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 250 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    drawPanelFrame(ctx, lBox, `${info.label} — Unit Circle`, T.surface, T.border, T.muted);
    drawPanelFrame(ctx, rBox, `Shift & Zoom Test Circle (s = ${sr.toFixed(2)})`, T.surface, T.border, T.muted);

    // --- LEFT PANEL: Unit circle ---
    const lR = Math.min(lBox.w * 0.42, lBox.h * 0.42);
    const lCx = lBox.x + lBox.w / 2;
    const lCy = lBox.y + lBox.h / 2 + 4;

    ctx.beginPath();
    ctx.arc(lCx, lCy, lR, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.card, 0.94);
    ctx.fill();

    const hlInv = activeHl === 'invariant-measure';

    // Draw first 160 chords
    const visN = 160;
    for (let i = 0; i < visN; i++) {
      const col = pool.longBig[i]
        ? rgba(T.teal, hlInv ? 0.22 : 0.34)
        : rgba(T.crimson, hlInv ? 0.18 : 0.28);
      drawChordInDisk(ctx, lCx, lCy, lR, pool.nx[i], pool.ny[i], pool.p[i], col, 1.05);
    }

    // Midpoints of first 90 chords to show density distribution clearly
    for (let i = 0; i < 90; i++) {
      const mx = pool.nx[i] * pool.p[i];
      const my = pool.ny[i] * pool.p[i];
      ctx.fillStyle = pool.longBig[i] ? rgba(T.teal, 0.85) : rgba(T.crimson, 0.72);
      ctx.beginPath();
      ctx.arc(lCx + mx * lR, lCy - my * lR, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint inner r=1/2 threshold circle
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.muted, 0.65);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(lCx, lCy, lR * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inscribed equilateral triangle
    drawInscribedTriangle(ctx, lCx, lCy, lR, rgba(T.fg, 0.72));

    // Unit circle rim
    ctx.strokeStyle = rgba(T.fg, 0.72);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(lCx, lCy, lR, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed shifted test circle overlay inside the big circle
    if (hlInv) {
      ctx.strokeStyle = rgba(T.purple, 0.3);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(lCx + sx * lR, lCy - sy * lR, sr * lR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.purple, hlInv ? 1.0 : 0.96);
    ctx.lineWidth = hlInv ? 2.9 : 2.1;
    ctx.beginPath();
    ctx.arc(lCx + sx * lR, lCy - sy * lR, sr * lR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    drawTextPill(
      ctx,
      [{ text: `P(long) = ${pBig.toFixed(3)}`, color: rgba(T.teal, 1) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.9),
    );

    // --- RIGHT PANEL: Zoomed-in shifted circle + invariance bar ---
    const rR = Math.min(rBox.w * 0.38, rBox.h * 0.35);
    const rCx = rBox.x + rBox.w / 2;
    const rCy = rBox.y + rR + 24;

    ctx.beginPath();
    ctx.arc(rCx, rCy, rR, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.card, 0.94);
    ctx.fill();

    // Draw first 160 chords from big circle that intersect the shifted circle
    let drawnHit = 0;
    for (let i = 0; i < pool.count && drawnHit < 160; i++) {
      // Signed distance from small center (sx, sy) to chord line nx*x + ny*y = p
      const qSigned = (pool.p[i] - (pool.nx[i] * sx + pool.ny[i] * sy)) / sr;
      if (Math.abs(qSigned) < 1) {
        const isLongSm = Math.abs(qSigned) < 0.5;
        const col = isLongSm ? rgba(T.teal, 0.36) : rgba(T.crimson, 0.28);
        drawChordInDisk(ctx, rCx, rCy, rR, pool.nx[i], pool.ny[i], qSigned, col, 1.05);
        drawnHit++;
      }
    }

    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.muted, 0.65);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rCx, rCy, rR * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    drawInscribedTriangle(ctx, rCx, rCy, rR, rgba(T.fg, 0.72));
    if (hlInv) {
      ctx.strokeStyle = rgba(T.purple, 0.3);
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.arc(rCx, rCy, rR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.purple, hlInv ? 1.0 : 0.96);
    ctx.lineWidth = hlInv ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.arc(rCx, rCy, rR, 0, Math.PI * 2);
    ctx.stroke();

    // Invariance comparison bars at bottom of right panel
    const barAreaTop = rCy + rR + 18;
    const barX = rBox.x + 86;
    const barW = Math.max(80, rBox.w - 150);
    if (hlInv) {
      ctx.fillStyle = rgba(T.purple, 0.1);
      ctx.strokeStyle = rgba(T.purple, 0.65);
      ctx.lineWidth = 1.4;
      ctx.fillRect(rBox.x + 6, barAreaTop - 5, rBox.w - 12, 48);
      ctx.strokeRect(rBox.x + 6, barAreaTop - 5, rBox.w - 12, 48);
    }
    const rows = [
      { label: 'Big circle', val: pBig, col: T.blue },
      { label: 'Test circle', val: pSm, col: invariant ? T.teal : T.crimson },
    ];
    rows.forEach((row, idx) => {
      const by = barAreaTop + idx * 22;
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, rBox.x + 12, by + 11);
      ctx.fillStyle = rgba(T.border, 0.48);
      ctx.fillRect(barX, by + 2, barW, 11);
      ctx.fillStyle = rgba(row.col, 0.92);
      ctx.fillRect(barX, by + 2, clamp(row.val, 0, 1) * barW, 11);
      // Theory tick
      const tx = barX + info.theory * barW;
      ctx.strokeStyle = rgba(T.fg, 0.65);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tx, by);
      ctx.lineTo(tx, by + 15);
      ctx.stroke();
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.val.toFixed(3), rBox.x + rBox.w - 10, by + 11);
    });

    const driftSign = drift >= 0 ? '+' : '';
    drawTextPill(
      ctx,
      [
        {
          text: invariant
            ? `INVARIANT (drift ${driftSign}${drift.toFixed(3)})`
            : `DRIFT ${driftSign}${drift.toFixed(3)}`,
          color: invariant ? rgba(T.teal, 1) : rgba(T.crimson, 1),
        },
      ],
      rBox.x + rBox.w - 8,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      'right',
      15,
      hlInv ? rgba(T.purple, 0.95) : undefined,
    );

    valJ3Shift.textContent = effOff.toFixed(2);
    valJ3Scale.textContent = sr.toFixed(2);
    j3Readout.textContent = `${info.label} · exact=${info.theory.toFixed(3)} · big=${pBig.toFixed(3)} · small=${pSm.toFixed(3)} (n=${hitN}) · drift=${driftSign}${drift.toFixed(3)} · ${invariant ? 'survives shift & zoom' : 'breaks invariance'}`;
    j3Eq.innerHTML = renderInlineMath(
      `\\mathbb{P}_{\\text{big}}(\\ell > \\sqrt{3}) = ${pBig.toFixed(3)} \\;(${info.tex}), \\qquad \\mathbb{P}_{\\text{small}} = ${pSm.toFixed(3)}, \\qquad \\hl{invariant-measure}{purple}{\\Delta = ${driftSign}${drift.toFixed(3)}}`,
    );
  }

  function stopJ3Anim(): void {
    if (s3State.animId !== null) {
      cancelAnimationFrame(s3State.animId);
      s3State.animId = null;
    }
    btnJ3Anim.setAttribute('aria-pressed', 'false');
    btnJ3Anim.textContent = 'Animate Shift & Zoom';
  }

  function stepJ3Anim(ts: number): void {
    if (s3State.lastTs === 0) s3State.lastTs = ts;
    const dt = Math.min(0.05, (ts - s3State.lastTs) / 1000);
    s3State.lastTs = ts;
    s3State.angle = (s3State.angle + dt * 0.72) % (Math.PI * 2);
    s3State.scale = 0.42 + 0.14 * Math.sin(s3State.angle * 1.5);
    const maxOff = Math.max(0, 0.95 - s3State.scale);
    s3State.offset = Math.min(maxOff, 0.34 + 0.14 * Math.cos(s3State.angle));
    slJ3Scale.value = s3State.scale.toFixed(2);
    slJ3Shift.value = s3State.offset.toFixed(2);
    drawBertrand();
    s3State.animId = requestAnimationFrame(stepJ3Anim);
  }

  btnJ3Anim.addEventListener('click', () => {
    if (s3State.animId !== null) {
      stopJ3Anim();
      return;
    }
    if (prefersReducedMotion()) {
      s3State.angle = (s3State.angle + 1.2) % (Math.PI * 2);
      s3State.scale = 0.35;
      s3State.offset = 0.46;
      slJ3Scale.value = s3State.scale.toFixed(2);
      slJ3Shift.value = s3State.offset.toFixed(2);
      drawBertrand();
      return;
    }
    btnJ3Anim.setAttribute('aria-pressed', 'true');
    btnJ3Anim.textContent = 'Pause Shift & Zoom';
    s3State.lastTs = 0;
    s3State.animId = requestAnimationFrame(stepJ3Anim);
  });

  s3MethodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3MethodBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.method = (btn.dataset.method as BertrandMethod) ?? 'endpoints';
      drawBertrand();
    });
  });
  btnJ3Reseed.addEventListener('click', () => {
    s3State.seed += 31;
    pools = buildPools(s3State.seed);
    drawBertrand();
  });
  slJ3Shift.addEventListener('input', () => {
    stopJ3Anim();
    s3State.offset = Number(slJ3Shift.value);
    drawBertrand();
  });
  slJ3Scale.addEventListener('input', () => {
    stopJ3Anim();
    s3State.scale = Number(slJ3Scale.value);
    drawBertrand();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches(): void {
    q('#sw-j1-in').style.background = rgba(T.blue, 0.9);
    q('#sw-j1-out').style.background = rgba(T.teal, 0.9);
    q('#sw-j1-probe').style.background = rgba(T.amber, 0.92);
    q('#sw-j2-a').style.background = rgba(T.teal, 0.92);
    q('#sw-j2-b').style.background = rgba(T.amber, 0.92);
    q('#sw-j2-sum').style.background = rgba(T.purple, 0.92);
    q('#sw-j3-long').style.background = rgba(T.teal, 0.9);
    q('#sw-j3-short').style.background = rgba(T.crimson, 0.85);
    q('#sw-j3-sub').style.background = rgba(T.purple, 0.92);
  }

  function redrawAll(): void {
    syncSwatches();
    drawWarp();
    drawFold();
    drawBertrand();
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
    stopJ3Anim();
    offMathHl();
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s2Canvas.removeEventListener('pointerdown', onS2Down);
    s2Canvas.removeEventListener('pointermove', onS2Move);
    window.removeEventListener('pointerup', onS1Up);
    window.removeEventListener('pointerup', onS2Up);
    offTheme();
    offResize();
  };
}
