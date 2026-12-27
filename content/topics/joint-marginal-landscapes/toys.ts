import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, lerp, normalPdf } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const GRID_MIN = -3.6;
const GRID_MAX = 3.6;
const GRID_N = 181; // dx = 0.04 exactly, matching slider steps and R/Python twins
const GRID_DX = (GRID_MAX - GRID_MIN) / (GRID_N - 1);
const VIEW_MIN = -3.1;
const VIEW_MAX = 3.1;

type LandscapeKey = 'gaussian' | 'bimodal' | 'banana' | 'independent' | 'fork';

interface LandscapeField {
  key: LandscapeKey;
  label: string;
  rhoParam: number;
  z: Float64Array; // index: ix * GRID_N + iy
  zProd: Float64Array;
  zRes: Float64Array;
  fx: Float64Array;
  fy: Float64Array;
  cMean: Float64Array;
  cVar: Float64Array;
  maxZ: number;
  maxFx: number;
  maxFy: number;
  maxAbsRes: number;
  meanX: number;
  meanY: number;
  varX: number;
  varY: number;
  rho: number;
  tv: number;
  miNats: number;
  eVarCond: number;
  varEMean: number;
  maxCVar: number;
}

const GRID_COORDS = new Float64Array(GRID_N);
for (let i = 0; i < GRID_N; i++) {
  GRID_COORDS[i] = GRID_MIN + i * GRID_DX;
}

function bivNorm(x: number, y: number, mx: number, my: number, sx: number, sy: number, rho = 0): number {
  const zx = (x - mx) / sx;
  const zy = (y - my) / sy;
  const d = 1 - rho * rho;
  return Math.exp((-0.5 * (zx * zx - 2 * rho * zx * zy + zy * zy)) / d) / (2 * Math.PI * sx * sy * Math.sqrt(d));
}

function evalDensity(key: LandscapeKey, x: number, y: number, rhoParam: number): number {
  switch (key) {
    case 'gaussian':
      return bivNorm(x, y, 0, 0, 1, 1, rhoParam);
    case 'independent':
      return bivNorm(x, y, 0, 0, 1, 1, 0);
    case 'bimodal':
      return (
        0.5 * bivNorm(x, y, -1.15, -0.75, 0.58, 0.58, 0) +
        0.5 * bivNorm(x, y, 1.15, 0.75, 0.58, 0.58, 0)
      );
    case 'banana':
      return normalPdf(y, 0, 0.9) * normalPdf(x, 0.45 * (y * y - 0.81), 0.36);
    case 'fork':
      return (
        0.36 * bivNorm(x, y, 0, -1.05, 0.42, 0.56, 0) +
        0.32 * bivNorm(x, y, -1.35, 1.0, 0.38, 0.54, 0) +
        0.32 * bivNorm(x, y, 1.35, 1.0, 0.38, 0.54, 0)
      );
  }
}

function labelFor(key: LandscapeKey, rhoParam: number): string {
  switch (key) {
    case 'gaussian':
      return Math.abs(rhoParam) < 0.005
        ? 'Independent Gaussian (ρ = 0)'
        : `Correlated Gaussian (ρ = ${rhoParam.toFixed(2)})`;
    case 'independent':
      return 'Independent Product (ρ = 0)';
    case 'bimodal':
      return 'Twin-Peak Bimodal';
    case 'banana':
      return 'Banana Crescent';
    case 'fork':
      return 'Split Ridge (Y-Fork)';
  }
}

function buildField(key: LandscapeKey, rhoParam = 0.78): LandscapeField {
  const n = GRID_N;
  const dx = GRID_DX;
  const dx2 = dx * dx;
  const z = new Float64Array(n * n);
  let sum = 0;

  for (let ix = 0; ix < n; ix++) {
    const x = GRID_COORDS[ix];
    const rowOff = ix * n;
    for (let iy = 0; iy < n; iy++) {
      const y = GRID_COORDS[iy];
      const val = evalDensity(key, x, y, rhoParam);
      z[rowOff + iy] = val;
      sum += val;
    }
  }

  const norm = sum * dx2;
  let maxZ = 0;
  for (let k = 0; k < z.length; k++) {
    z[k] /= norm;
    if (z[k] > maxZ) maxZ = z[k];
  }

  const fx = new Float64Array(n);
  const fy = new Float64Array(n);
  for (let ix = 0; ix < n; ix++) {
    const rowOff = ix * n;
    let sx = 0;
    for (let iy = 0; iy < n; iy++) {
      const v = z[rowOff + iy];
      sx += v;
      fy[iy] += v;
    }
    fx[ix] = sx * dx;
  }
  let maxFx = 0;
  let maxFy = 0;
  for (let i = 0; i < n; i++) {
    fy[i] *= dx;
    if (fx[i] > maxFx) maxFx = fx[i];
    if (fy[i] > maxFy) maxFy = fy[i];
  }

  let meanX = 0;
  let meanY = 0;
  for (let i = 0; i < n; i++) {
    meanX += GRID_COORDS[i] * fx[i] * dx;
    meanY += GRID_COORDS[i] * fy[i] * dx;
  }
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    const dxm = GRID_COORDS[i] - meanX;
    const dym = GRID_COORDS[i] - meanY;
    varX += dxm * dxm * fx[i] * dx;
    varY += dym * dym * fy[i] * dx;
  }

  let cov = 0;
  let tv = 0;
  let mi = 0;
  let maxAbsRes = 0;
  const zProd = new Float64Array(n * n);
  const zRes = new Float64Array(n * n);
  for (let ix = 0; ix < n; ix++) {
    const dxm = GRID_COORDS[ix] - meanX;
    const fxi = fx[ix];
    const rowOff = ix * n;
    for (let iy = 0; iy < n; iy++) {
      const dym = GRID_COORDS[iy] - meanY;
      const zv = z[rowOff + iy];
      const pv = fxi * fy[iy];
      const rv = zv - pv;
      zProd[rowOff + iy] = pv;
      zRes[rowOff + iy] = rv;
      const arv = Math.abs(rv);
      if (arv > maxAbsRes) maxAbsRes = arv;
      cov += dxm * dym * zv * dx2;
      tv += arv * dx2;
      if (zv > 1e-12 && pv > 1e-12) {
        mi += zv * Math.log(zv / pv) * dx2;
      }
    }
  }

  const cMean = new Float64Array(n);
  const cVar = new Float64Array(n);
  let eVarCond = 0;
  let varEMean = 0;
  let maxCVar = varX;
  for (let iy = 0; iy < n; iy++) {
    const fyi = fy[iy];
    if (fyi > 1e-6) {
      let m = 0;
      for (let ix = 0; ix < n; ix++) {
        m += GRID_COORDS[ix] * (z[ix * n + iy] / fyi) * dx;
      }
      let vr = 0;
      for (let ix = 0; ix < n; ix++) {
        const d = GRID_COORDS[ix] - m;
        vr += d * d * (z[ix * n + iy] / fyi) * dx;
      }
      cMean[iy] = m;
      cVar[iy] = vr;
      eVarCond += fyi * vr * dx;
      varEMean += fyi * (m - meanX) * (m - meanX) * dx;
      if (fyi > 0.015 && vr > maxCVar) maxCVar = vr;
    } else {
      cMean[iy] = NaN;
      cVar[iy] = NaN;
    }
  }

  const rho = cov / Math.sqrt(Math.max(1e-12, varX * varY));
  return {
    key,
    label: labelFor(key, rhoParam),
    rhoParam,
    z,
    zProd,
    zRes,
    fx,
    fy,
    cMean,
    cVar,
    maxZ,
    maxFx,
    maxFy,
    maxAbsRes,
    meanX,
    meanY,
    varX,
    varY,
    rho,
    tv: 0.5 * tv,
    miNats: Math.max(0, mi),
    eVarCond,
    varEMean,
    maxCVar,
  };
}

function yToIdx(y: number): number {
  return clamp(Math.round((y - GRID_MIN) / GRID_DX), 0, GRID_N - 1);
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const u = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], u)),
    Math.round(lerp(a[1], b[1], u)),
    Math.round(lerp(a[2], b[2], u)),
  ];
}

function densityColor(t: number, dark: boolean): RGB {
  // Perceptually ordered, colorblind-friendly terrain ramp tuned per theme
  const u = clamp(t, 0, 1);
  if (!dark) {
    // Warm paper -> soft sage-teal -> deep cerulean -> royal indigo
    const stops: Array<[number, RGB]> = [
      [0.0, [247, 245, 238]],
      [0.18, [212, 235, 229]],
      [0.42, [118, 191, 181]],
      [0.68, [44, 132, 166]],
      [0.88, [34, 78, 138]],
      [1.0, [24, 42, 94]],
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      if (u <= stops[i + 1][0]) {
        return mixRgb(stops[i][1], stops[i + 1][1], (u - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
      }
    }
    return stops[stops.length - 1][1];
  } else {
    // Deep slate -> cool teal -> turquoise -> luminous amber-gold peak
    const stops: Array<[number, RGB]> = [
      [0.0, [21, 26, 36]],
      [0.2, [25, 58, 76]],
      [0.45, [34, 118, 128]],
      [0.7, [58, 178, 160]],
      [0.88, [188, 206, 112]],
      [1.0, [246, 204, 108]],
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      if (u <= stops[i + 1][0]) {
        return mixRgb(stops[i][1], stops[i + 1][1], (u - stops[i][0]) / (stops[i + 1][0] - stops[i][0]));
      }
    }
    return stops[stops.length - 1][1];
  }
}

function residualColor(val: number, maxAbs: number, dark: boolean): RGB {
  const s = maxAbs > 1e-6 ? clamp(val / maxAbs, -1, 1) : 0;
  // Mild gamma boost so subtle dependence ridges remain unmistakable
  const mag = Math.pow(Math.abs(s), 0.72);
  const neutral: RGB = dark ? [29, 34, 45] : [245, 243, 236];
  const pos: RGB = dark ? [238, 106, 82] : [192, 57, 43];
  const neg: RGB = dark ? [72, 162, 224] : [26, 110, 172];
  return s >= 0 ? mixRgb(neutral, pos, mag) : mixRgb(neutral, neg, mag);
}

/** Draw a cropped view [VIEW_MIN, VIEW_MAX]^2 of a grid field using an offscreen ImageData buffer. */
function renderFieldImage(
  ctx: CanvasRenderingContext2D,
  offCanvas: HTMLCanvasElement,
  data: Float64Array,
  maxVal: number,
  x: number,
  y: number,
  w: number,
  h: number,
  mode: 'density' | 'residual',
  dark: boolean,
): void {
  const res = 112;
  if (offCanvas.width !== res || offCanvas.height !== res) {
    offCanvas.width = res;
    offCanvas.height = res;
  }
  const octx = offCanvas.getContext('2d')!;
  const img = octx.createImageData(res, res);
  const px = img.data;
  const denom = Math.max(1e-9, maxVal);

  for (let py = 0; py < res; py++) {
    // top row corresponds to VIEW_MAX
    const wy = lerp(VIEW_MAX, VIEW_MIN, (py + 0.5) / res);
    const fy = (wy - GRID_MIN) / GRID_DX;
    const iy0 = clamp(Math.floor(fy), 0, GRID_N - 2);
    const ty = clamp(fy - iy0, 0, 1);

    for (let pxIdx = 0; pxIdx < res; pxIdx++) {
      const wx = lerp(VIEW_MIN, VIEW_MAX, (pxIdx + 0.5) / res);
      const fx = (wx - GRID_MIN) / GRID_DX;
      const ix0 = clamp(Math.floor(fx), 0, GRID_N - 2);
      const tx = clamp(fx - ix0, 0, 1);

      const v00 = data[ix0 * GRID_N + iy0];
      const v10 = data[(ix0 + 1) * GRID_N + iy0];
      const v01 = data[ix0 * GRID_N + iy0 + 1];
      const v11 = data[(ix0 + 1) * GRID_N + iy0 + 1];
      const v = (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;

      const rgb =
        mode === 'density'
          ? densityColor(Math.pow(v / denom, 0.85), dark)
          : residualColor(v, denom, dark);

      const idx = (py * res + pxIdx) * 4;
      px[idx] = rgb[0];
      px[idx + 1] = rgb[1];
      px[idx + 2] = rgb[2];
      px[idx + 3] = 255;
    }
  }

  octx.putImageData(img, 0, 0);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(offCanvas, x, y, w, h);
  ctx.imageSmoothingEnabled = prevSmooth;
}

/** Crisp marching-squares iso-contours over [VIEW_MIN, VIEW_MAX]^2. */
function drawContours(
  ctx: CanvasRenderingContext2D,
  data: Float64Array,
  levels: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  lineWidth = 1.0,
): void {
  const step = 3; // sample every 3rd grid node (~0.12) for fast smooth contours
  const iStart = Math.max(0, Math.floor((VIEW_MIN - GRID_MIN) / GRID_DX));
  const iEnd = Math.min(GRID_N - 1, Math.ceil((VIEW_MAX - GRID_MIN) / GRID_DX));
  const span = VIEW_MAX - VIEW_MIN;
  const toX = (wx: number) => x + ((wx - VIEW_MIN) / span) * w;
  const toY = (wy: number) => y + ((VIEW_MAX - wy) / span) * h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;

  for (const lvl of levels) {
    ctx.beginPath();
    for (let ix = iStart; ix < iEnd; ix += step) {
      const ix1 = Math.min(iEnd, ix + step);
      const wx0 = GRID_COORDS[ix];
      const wx1 = GRID_COORDS[ix1];
      for (let iy = iStart; iy < iEnd; iy += step) {
        const iy1 = Math.min(iEnd, iy + step);
        const wy0 = GRID_COORDS[iy];
        const wy1 = GRID_COORDS[iy1];

        const a = data[ix * GRID_N + iy]; // BL
        const b = data[ix1 * GRID_N + iy]; // BR
        const c = data[ix1 * GRID_N + iy1]; // TR
        const d = data[ix * GRID_N + iy1]; // TL

        const pts: Array<[number, number]> = [];
        const interp = (v1: number, v2: number) => {
          const dv = v2 - v1;
          return Math.abs(dv) < 1e-12 ? 0.5 : (lvl - v1) / dv;
        };
        if ((a < lvl) !== (b < lvl)) pts.push([lerp(wx0, wx1, interp(a, b)), wy0]);
        if ((b < lvl) !== (c < lvl)) pts.push([wx1, lerp(wy0, wy1, interp(b, c))]);
        if ((c < lvl) !== (d < lvl)) pts.push([lerp(wx1, wx0, interp(c, d)), wy1]);
        if ((d < lvl) !== (a < lvl)) pts.push([wx0, lerp(wy1, wy0, interp(d, a))]);

        if (pts.length === 2) {
          ctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
          ctx.lineTo(toX(pts[1][0]), toY(pts[1][1]));
        } else if (pts.length === 4) {
          ctx.moveTo(toX(pts[0][0]), toY(pts[0][1]));
          ctx.lineTo(toX(pts[1][0]), toY(pts[1][1]));
          ctx.moveTo(toX(pts[2][0]), toY(pts[2][1]));
          ctx.lineTo(toX(pts[3][0]), toY(pts[3][1]));
        }
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawAxisTicks(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  fg: string,
  muted: string,
  border: string,
  showY = true,
  showX = true,
): void {
  const ticks = [-2, 0, 2];
  const span = VIEW_MAX - VIEW_MIN;
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;

  // Faint zero crosshairs inside plot
  ctx.save();
  ctx.setLineDash([3, 3]);
  const zx = bx + ((0 - VIEW_MIN) / span) * bw;
  const zy = by + ((VIEW_MAX - 0) / span) * bh;
  ctx.beginPath();
  ctx.moveTo(zx, by);
  ctx.lineTo(zx, by + bh);
  ctx.moveTo(bx, zy);
  ctx.lineTo(bx + bw, zy);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = muted;
  if (showX) {
    ctx.textAlign = 'center';
    for (const t of ticks) {
      const px = bx + ((t - VIEW_MIN) / span) * bw;
      ctx.beginPath();
      ctx.moveTo(px, by + bh);
      ctx.lineTo(px, by + bh + 4);
      ctx.strokeStyle = fg;
      ctx.stroke();
      ctx.fillText(String(t), px, by + bh + 15);
    }
  }
  if (showY) {
    ctx.textAlign = 'right';
    for (const t of ticks) {
      const py = by + ((VIEW_MAX - t) / span) * bh;
      ctx.beginPath();
      ctx.moveTo(bx - 4, py);
      ctx.lineTo(bx, py);
      ctx.strokeStyle = fg;
      ctx.stroke();
      ctx.fillText(String(t), bx - 7, py + 4);
    }
  }
}

function drawPillLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bgColor: string,
  fgColor: string,
  align: CanvasTextAlign = 'left',
): void {
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  const tw = ctx.measureText(text).width;
  const padX = 6;
  const boxW = tw + padX * 2;
  const boxH = 18;
  const bx = align === 'right' ? x - boxW : align === 'center' ? x - boxW / 2 : x;
  ctx.fillStyle = bgColor;
  ctx.fillRect(bx, y, boxW, boxH);
  ctx.fillStyle = fgColor;
  ctx.textAlign = align;
  ctx.fillText(text, align === 'right' ? x - padX : align === 'center' ? x : bx + padX, y + 12.5);
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'jm-q1':
    'The raw cross-section $f_{X,Y}(x, y_0)$ integrates to the marginal shadow height $f_Y(y_0) = 0.194$. Dividing by $f_Y(1.20) = 0.194$ rescales it by $5.15\\times$ into the unit-area conditional density $f_{X\\mid Y}(x \\mid 1.20) = \\mathcal{N}(0.936, 0.626^2)$.',
  'jm-q2':
    'Pearson $\\rho = 0.000$ only detects straight-line tilt. Because the Banana Crescent arms cancel symmetrically, the signed residual $f_{X,Y} - f_X f_Y$ blazes crimson along the U-ridge and blue in the hollow above it, yielding $I(X; Y) = 0.428\\text{ nats}$ and $\\mathrm{TV} = 0.306$.',
  'jm-q3':
    'The Law of Total Variance states $\\mathrm{Var}(X) = \\mathbb{E}[\\mathrm{Var}(X \\mid Y)] + \\mathrm{Var}(\\mathbb{E}[X \\mid Y])$, so conditioning reduces variance *on average*. Individual slices can still exceed $\\mathrm{Var}(X)$: on Split Ridge, the twin-peaked fork at $y_0 = 1.00$ hits $1.966$ while the narrow stem at $y_0 = -1.04$ drops to $0.179$, averaging to $1.322$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'marginal-shadow': {
    label: 'Marginal shadow integral',
    color: 'blue',
    tip: 'Integrating out $y$ collapses every depth slice into the top shadow $f_X(x)$, keeping only the overall $x$-profile while erasing how $X$ and $Y$ couple.',
  },
  'cond-slice': {
    label: 'Normalized conditional slice',
    color: 'amber',
    tip: 'Rescaling the raw knife cut $f_{X,Y}(x, y_0)$ by $1/f_Y(y_0)$ restores unit area, yielding the exact distribution of $X$ once $Y = y_0$ is observed.',
  },
  'slice-normalizer': {
    label: 'Marginal slice normalizer',
    color: 'teal',
    tip: 'The shadow height $f_Y(y_0)$ equals the raw cross-section area; dividing by it inflates the slice to area $1$, though tiny tail values amplify noise.',
  },
  'tv-residual': {
    label: 'Independence residual mass',
    color: 'crimson',
    tip: 'The signed residual $f_{X,Y} - f_X f_Y$ vanishes everywhere under independence; half its absolute integral gives total variation distance, catching curved ridges missed by $\\rho$.',
  },
  'mutual-info': {
    label: 'Mutual information divergence',
    color: 'teal',
    tip: 'The $D_{\\mathrm{KL}}$ divergence averages log-density lift across the hill in nats, strictly hitting zero if and only if $f_{X,Y} = f_X f_Y$ everywhere.',
  },
  'within-slice-var': {
    label: 'Average within-slice variance',
    color: 'teal',
    tip: 'Averaging $\\mathrm{Var}(X \\mid Y = y)$ over $f_Y(y)$ never exceeds $\\mathrm{Var}(X)$, even when individual wide slices spike above it like the Split-Ridge fork.',
  },
  'between-slice-var': {
    label: 'Between-slice mean drift',
    color: 'gold',
    tip: 'This measures how far the gold curve $\\mathbb{E}[X \\mid Y = y]$ swings horizontally across $y$; steeper, winding regressions explain a larger share of $\\mathrm{Var}(X)$.',
  },
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  const off1 = document.createElement('canvas');
  const off2a = document.createElement('canvas');
  const off2b = document.createElement('canvas');
  const off2c = document.createElement('canvas');
  const off3 = document.createElement('canvas');

  // Cache static landscapes so preset switches & slice drags are instantaneous
  const fieldCache = new Map<string, LandscapeField>();
  function getField(key: LandscapeKey, rho = 0.78): LandscapeField {
    const cacheKey = key === 'gaussian' ? `gaussian:${rho.toFixed(2)}` : key;
    const hit = fieldCache.get(cacheKey);
    if (hit) return hit;
    const built = buildField(key, rho);
    if (fieldCache.size > 40) fieldCache.clear();
    fieldCache.set(cacheKey, built);
    return built;
  }

  // =========================================================================
  // Stage 01 — Joint Hill, Marginal Shadows & Live Knife Slice
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-jm-landscape');
  const s1PresetBtns = qa<HTMLButtonElement>('.jm1-preset');
  const slJm1Y0 = q<HTMLInputElement>('#sl-jm1-y0');
  const valJm1Y0 = q<HTMLElement>('#val-jm1-y0');
  const jm1Readout = q<HTMLElement>('#jm1-readout');
  const jm1Eq = q<HTMLElement>('#jm1-eq');

  let s1Key: LandscapeKey = 'gaussian';
  let s1Y0 = 1.2;
  let s1HeatRect = { x: 0, y: 0, w: 1, h: 1 };
  let s1Dragging = false;

  function drawStage1(): void {
    const containerW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = containerW < 580;
    const cssH = stacked ? 545 : 385;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const field = getField(s1Key, 0.78);
    const j0 = yToIdx(s1Y0);
    const ySnap = GRID_COORDS[j0];
    const fy0 = Math.max(1e-6, field.fy[j0]);
    const cMu = Number.isFinite(field.cMean[j0]) ? field.cMean[j0] : 0;
    const cVar = Number.isFinite(field.cVar[j0]) ? field.cVar[j0] : 0;
    const cSd = Math.sqrt(Math.max(0, cVar));
    const span = VIEW_MAX - VIEW_MIN;

    // Layout: heatmap + top marginal + right marginal, paired with conditional panel
    const padL = stacked ? 34 : 38;
    const padR = 16;
    const topMargH = stacked ? 54 : 62;
    const rightMargW = stacked ? 58 : 66;
    const gapMarg = 8;

    let hmW: number;
    let hmH: number;
    let hmX: number;
    let hmY: number;
    let cBox: { x: number; y: number; w: number; h: number };

    if (stacked) {
      hmW = Math.min(w - padL - padR - rightMargW - gapMarg, 260);
      hmH = hmW;
      hmX = padL;
      hmY = 30 + topMargH + gapMarg;
      const condTop = hmY + hmH + 46;
      cBox = { x: padL, y: condTop, w: w - padL - padR, h: h - condTop - 28 };
    } else {
      const leftZoneW = Math.floor(w * 0.56);
      const maxHm = Math.min(leftZoneW - padL - rightMargW - gapMarg - 12, h - 34 - topMargH - gapMarg - 28);
      hmW = Math.max(160, maxHm);
      hmH = hmW;
      hmX = padL;
      hmY = 32 + topMargH + gapMarg;
      const cX = hmX + hmW + gapMarg + rightMargW + 24;
      cBox = { x: cX, y: hmY, w: Math.max(140, w - cX - padR), h: hmH };
    }

    s1HeatRect = { x: hmX, y: hmY, w: hmW, h: hmH };
    const toHX = (wx: number) => hmX + ((wx - VIEW_MIN) / span) * hmW;
    const toHY = (wy: number) => hmY + ((VIEW_MAX - wy) / span) * hmH;

    // Titles
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Joint Hill f(x, y) & Flashlight Shadows`, hmX, 18);

    // Top marginal shadow f_X(x)
    const hlMarginal = activeHl === 'marginal-shadow';
    const hlCond = activeHl === 'cond-slice';
    const hlNorm = activeHl === 'slice-normalizer';
    const tmY = hmY - gapMarg - topMargH;
    ctx.fillStyle = rgba(T.surface, hlMarginal ? 0.92 : 0.7);
    ctx.fillRect(hmX, tmY, hmW, topMargH);
    ctx.beginPath();
    ctx.moveTo(hmX, tmY + topMargH);
    for (let ix = 0; ix < GRID_N; ix++) {
      const wx = GRID_COORDS[ix];
      if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
      const py = tmY + topMargH - (field.fx[ix] / (field.maxFx * 1.15)) * (topMargH - 6);
      ctx.lineTo(toHX(wx), py);
    }
    ctx.lineTo(hmX + hmW, tmY + topMargH);
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, hlMarginal ? 0.44 : hlCond || hlNorm ? 0.16 : 0.25);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    let started = false;
    for (let ix = 0; ix < GRID_N; ix++) {
      const wx = GRID_COORDS[ix];
      if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
      const py = tmY + topMargH - (field.fx[ix] / (field.maxFx * 1.15)) * (topMargH - 6);
      if (!started) {
        ctx.moveTo(toHX(wx), py);
        started = true;
      } else {
        ctx.lineTo(toHX(wx), py);
      }
    }
    if (hlMarginal) {
      ctx.shadowColor = rgba(T.blue, T.dark ? 0.85 : 0.55);
      ctx.shadowBlur = 10;
    }
    ctx.strokeStyle = rgba(T.blue, hlMarginal ? 1 : hlCond || hlNorm ? 0.55 : 0.95);
    ctx.lineWidth = hlMarginal ? 3.2 : 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    if (hlMarginal) {
      ctx.shadowColor = rgba(T.blue, T.dark ? 0.65 : 0.42);
      ctx.shadowBlur = 9;
    }
    ctx.strokeStyle = hlMarginal ? rgba(T.blue, 0.98) : rgba(T.border, 0.9);
    ctx.lineWidth = hlMarginal ? 2.2 : 1;
    ctx.strokeRect(hmX, tmY, hmW, topMargH);
    ctx.restore();
    drawPillLabel(ctx, 'f_X(x)', hmX + 4, tmY + 4, rgba(T.bg, 0.86), rgba(T.blue, 1));

    // Right marginal shadow f_Y(y)
    const rmX = hmX + hmW + gapMarg;
    ctx.fillStyle = rgba(T.surface, hlNorm ? 0.92 : 0.7);
    ctx.fillRect(rmX, hmY, rightMargW, hmH);
    ctx.beginPath();
    ctx.moveTo(rmX, hmY);
    for (let iy = GRID_N - 1; iy >= 0; iy--) {
      const wy = GRID_COORDS[iy];
      if (wy < VIEW_MIN || wy > VIEW_MAX) continue;
      const px = rmX + (field.fy[iy] / (field.maxFy * 1.15)) * (rightMargW - 6);
      ctx.lineTo(px, toHY(wy));
    }
    ctx.lineTo(rmX, hmY + hmH);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlNorm ? 0.44 : hlMarginal || hlCond ? 0.16 : 0.25);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    started = false;
    for (let iy = GRID_N - 1; iy >= 0; iy--) {
      const wy = GRID_COORDS[iy];
      if (wy < VIEW_MIN || wy > VIEW_MAX) continue;
      const px = rmX + (field.fy[iy] / (field.maxFy * 1.15)) * (rightMargW - 6);
      if (!started) {
        ctx.moveTo(px, toHY(wy));
        started = true;
      } else {
        ctx.lineTo(px, toHY(wy));
      }
    }
    if (hlNorm) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.85 : 0.55);
      ctx.shadowBlur = 10;
    }
    ctx.strokeStyle = rgba(T.teal, hlNorm ? 1 : hlMarginal || hlCond ? 0.55 : 0.95);
    ctx.lineWidth = hlNorm ? 3.2 : 2;
    ctx.stroke();
    ctx.restore();

    // Marker on right marginal showing f_Y(y_0)
    const sy0 = toHY(ySnap);
    const fyx0 = rmX + (field.fy[j0] / (field.maxFy * 1.15)) * (rightMargW - 6);
    ctx.save();
    if (hlNorm) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.85 : 0.55);
      ctx.shadowBlur = 9;
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2.8;
    } else {
      ctx.strokeStyle = rgba(T.amber, 0.95);
      ctx.lineWidth = 2;
    }
    ctx.beginPath();
    ctx.moveTo(rmX, sy0);
    ctx.lineTo(fyx0, sy0);
    ctx.stroke();
    if (hlNorm) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.beginPath();
      ctx.arc(fyx0, sy0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.beginPath();
      ctx.arc(fyx0, sy0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.beginPath();
      ctx.arc(fyx0, sy0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    if (hlNorm) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.65 : 0.42);
      ctx.shadowBlur = 9;
    }
    ctx.strokeStyle = hlNorm ? rgba(T.teal, 0.98) : rgba(T.border, 0.9);
    ctx.lineWidth = hlNorm ? 2.2 : 1;
    ctx.strokeRect(rmX, hmY, rightMargW, hmH);
    ctx.restore();
    drawPillLabel(ctx, 'f_Y(y)', rmX + rightMargW - 4, hmY + 4, rgba(T.bg, 0.86), rgba(T.teal, 1), 'right');
    if (hlNorm) {
      drawPillLabel(
        ctx,
        `f_Y=${field.fy[j0].toFixed(3)}`,
        rmX + rightMargW - 4,
        sy0 > hmY + hmH - 28 ? sy0 - 24 : sy0 + 8,
        rgba(T.bg, 0.92),
        rgba(T.teal, 1),
        'right',
      );
    }

    // Heatmap & contours
    renderFieldImage(ctx, off1, field.z, field.maxZ, hmX, hmY, hmW, hmH, 'density', T.dark);
    const levels = [0.12, 0.28, 0.46, 0.66, 0.84].map((f) => f * field.maxZ);
    drawContours(
      ctx,
      field.z,
      levels,
      hmX,
      hmY,
      hmW,
      hmH,
      T.dark ? 'rgba(255,255,255,0.28)' : 'rgba(20,30,45,0.24)',
      1.0,
    );
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(hmX, hmY, hmW, hmH);
    drawAxisTicks(
      ctx,
      hmX,
      hmY,
      hmW,
      hmH,
      rgba(T.fg, 0.6),
      rgba(T.muted, 0.95),
      T.dark ? 'rgba(255,255,255,0.16)' : 'rgba(20,30,45,0.16)',
    );

    // Axis labels
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('x', hmX + hmW / 2, hmY + hmH + 26);
    ctx.textAlign = 'left';
    ctx.fillText('y', hmX - 24, hmY + hmH / 2 + 4);

    // Draggable horizontal knife slice y = y_0
    ctx.save();
    if (hlCond) {
      ctx.shadowColor = rgba(T.amber, T.dark ? 0.85 : 0.6);
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = rgba(T.amber, hlMarginal ? 0.52 : 0.98);
    ctx.lineWidth = hlCond ? 3.8 : 2.4;
    ctx.beginPath();
    ctx.moveTo(hmX, sy0);
    ctx.lineTo(hmX + hmW, sy0);
    ctx.stroke();

    // Drag handle pill on left edge of slice line
    ctx.fillStyle = rgba(T.amber, hlMarginal ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(hmX + 8, sy0, hlCond ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    drawPillLabel(
      ctx,
      `y₀ = ${ySnap.toFixed(2)}`,
      hmX + hmW - 4,
      sy0 > hmY + 24 ? sy0 - 22 : sy0 + 5,
      rgba(T.bg, 0.88),
      rgba(T.amber, 1),
      'right',
    );

    // Right / bottom panel: Conditional cross-section f_{X|Y}(x | y_0) vs raw slice
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Knife Slice at y₀ = ${ySnap.toFixed(2)} (Normalized to Area 1)`, cBox.x, cBox.y - 10);

    ctx.fillStyle = rgba(T.surface, 0.65);
    ctx.fillRect(cBox.x, cBox.y, cBox.w, cBox.h);
    ctx.strokeStyle = rgba(T.border, 0.95);
    ctx.lineWidth = 1;
    ctx.strokeRect(cBox.x, cBox.y, cBox.w, cBox.h);

    const lowDensity = field.fy[j0] < 0.008;
    let maxCond = 0.7;
    let maxRaw = 0;
    for (let ix = 0; ix < GRID_N; ix++) {
      const rv = field.z[ix * GRID_N + j0];
      if (rv > maxRaw) maxRaw = rv;
      const cv = rv / fy0;
      if (cv > maxCond) maxCond = cv;
    }
    const yScaleMax = clamp(maxCond * 1.18, 0.65, 2.2);
    const toCX = (wx: number) => cBox.x + ((wx - VIEW_MIN) / span) * cBox.w;
    const toCY = (val: number) => cBox.y + cBox.h - (clamp(val, 0, yScaleMax) / yScaleMax) * (cBox.h - 22);

    // Subtle baseline & ticks
    drawAxisTicks(
      ctx,
      cBox.x,
      cBox.y,
      cBox.w,
      cBox.h,
      rgba(T.fg, 0.55),
      rgba(T.muted, 0.95),
      rgba(T.border, 0.7),
      false,
      true,
    );
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('x', cBox.x + cBox.w / 2, cBox.y + cBox.h + 26);

    // Optional reference: marginal f_X(x) faintly
    ctx.save();
    if (hlMarginal) {
      ctx.shadowColor = rgba(T.blue, T.dark ? 0.85 : 0.52);
      ctx.shadowBlur = 9;
    }
    ctx.strokeStyle = rgba(T.blue, hlMarginal ? 0.95 : hlCond ? 0.2 : 0.38);
    ctx.lineWidth = hlMarginal ? 2.8 : 1.4;
    ctx.beginPath();
    let st = false;
    for (let ix = 0; ix < GRID_N; ix++) {
      const wx = GRID_COORDS[ix];
      if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
      if (!st) {
        ctx.moveTo(toCX(wx), toCY(field.fx[ix]));
        st = true;
      } else {
        ctx.lineTo(toCX(wx), toCY(field.fx[ix]));
      }
    }
    ctx.stroke();
    ctx.restore();

    // Normalized conditional curve f_{X|Y}(x | y_0)
    if (!lowDensity) {
      ctx.beginPath();
      ctx.moveTo(toCX(VIEW_MIN), cBox.y + cBox.h);
      for (let ix = 0; ix < GRID_N; ix++) {
        const wx = GRID_COORDS[ix];
        if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
        ctx.lineTo(toCX(wx), toCY(field.z[ix * GRID_N + j0] / fy0));
      }
      ctx.lineTo(toCX(VIEW_MAX), cBox.y + cBox.h);
      ctx.closePath();
      ctx.fillStyle = rgba(T.amber, hlCond ? 0.38 : hlMarginal ? 0.1 : 0.24);
      ctx.fill();

      ctx.save();
      if (hlCond) {
        ctx.shadowColor = rgba(T.amber, T.dark ? 0.85 : 0.55);
        ctx.shadowBlur = 11;
      }
      ctx.beginPath();
      st = false;
      for (let ix = 0; ix < GRID_N; ix++) {
        const wx = GRID_COORDS[ix];
        if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
        const py = toCY(field.z[ix * GRID_N + j0] / fy0);
        if (!st) {
          ctx.moveTo(toCX(wx), py);
          st = true;
        } else {
          ctx.lineTo(toCX(wx), py);
        }
      }
      ctx.strokeStyle = rgba(T.amber, hlMarginal ? 0.42 : 1);
      ctx.lineWidth = hlCond ? 3.8 : 2.5;
      ctx.stroke();
      ctx.restore();

      // Mean marker
      if (cMu >= VIEW_MIN && cMu <= VIEW_MAX) {
        const mx = toCX(cMu);
        ctx.save();
        ctx.strokeStyle = rgba(T.fg, hlMarginal ? 0.25 : 0.55);
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mx, cBox.y + 20);
        ctx.lineTo(mx, cBox.y + cBox.h);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Raw unnormalized slice f_{X,Y}(x, y_0)
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.crimson, hlMarginal || hlCond ? 0.35 : 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    st = false;
    for (let ix = 0; ix < GRID_N; ix++) {
      const wx = GRID_COORDS[ix];
      if (wx < VIEW_MIN || wx > VIEW_MAX) continue;
      const py = toCY(field.z[ix * GRID_N + j0]);
      if (!st) {
        ctx.moveTo(toCX(wx), py);
        st = true;
      } else {
        ctx.lineTo(toCX(wx), py);
      }
    }
    ctx.stroke();
    ctx.restore();

    const scaleFactor = 1 / fy0;
    if (lowDensity) {
      drawPillLabel(
        ctx,
        'Tail slice: f_Y(y₀) ≈ 0 (unstable!)',
        cBox.x + cBox.w / 2,
        cBox.y + cBox.h / 2 - 9,
        rgba(T.bg, 0.92),
        rgba(T.crimson, 1),
        'center',
      );
    } else {
      const rescaleText = `Rescale ×${scaleFactor.toFixed(2)}  (area: ${field.fy[j0].toFixed(3)} → 1.000)`;
      drawPillLabel(
        ctx,
        rescaleText,
        cBox.x + 8,
        cBox.y + 8,
        rgba(T.bg, 0.9),
        hlNorm ? rgba(T.teal, 1) : rgba(T.fg, 0.92),
      );
      if (hlNorm) {
        ctx.save();
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(rescaleText).width + 12;
        ctx.strokeStyle = rgba(T.teal, 0.95);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(cBox.x + 8, cBox.y + 8, tw, 18);
        ctx.restore();
      }
      drawPillLabel(
        ctx,
        `μ=${cMu.toFixed(2)}  SD=${cSd.toFixed(2)}`,
        cBox.x + cBox.w - 8,
        cBox.y + 8,
        rgba(T.bg, 0.88),
        rgba(T.amber, 1),
        'right',
      );
    }

    // Subtle marginal reference tag at bottom-left of conditional panel
    ctx.fillStyle = rgba(T.blue, hlMarginal ? 1 : 0.78);
    ctx.font = hlMarginal
      ? '700 11px system-ui, -apple-system, sans-serif'
      : '500 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('faint blue: marginal f_X(x)', cBox.x + 8, cBox.y + cBox.h - 7);

    valJm1Y0.textContent = `y₀ = ${ySnap.toFixed(2)}`;
    jm1Readout.textContent =
      `${field.label} · raw area f_Y(${ySnap.toFixed(2)}) = ${field.fy[j0].toFixed(3)} · ` +
      `inflate ×${scaleFactor.toFixed(2)} · E[X|Y=y₀] = ${cMu.toFixed(3)} · SD = ${cSd.toFixed(3)} · ` +
      `peak raw density = ${maxRaw.toFixed(3)}`;
    jm1Eq.innerHTML = renderInlineMath(
      `\\hl{cond-slice}{amber}{f_{X\\mid Y}(x \\mid ${ySnap.toFixed(2)})} = \\frac{f_{X,Y}(x, ${ySnap.toFixed(2)})}{\\hl{slice-normalizer}{teal}{${field.fy[j0].toFixed(3)}}}, \\qquad ` +
        `\\mathbb{E}[X \\mid Y = ${ySnap.toFixed(2)}] = ${cMu.toFixed(3)}, \\qquad ` +
        `\\mathrm{SD}(X \\mid Y = ${ySnap.toFixed(2)}) = ${cSd.toFixed(3)}`,
    );
  }

  function updateS1FromPointer(ev: PointerEvent): void {
    const rect = s1Canvas.getBoundingClientRect();
    const py = ev.clientY - rect.top;
    const t = clamp((py - s1HeatRect.y) / Math.max(1, s1HeatRect.h), 0, 1);
    const wy = lerp(VIEW_MAX, VIEW_MIN, t);
    s1Y0 = clamp(Math.round(wy / 0.04) * 0.04, -2.6, 2.6);
    slJm1Y0.value = s1Y0.toFixed(2);
    drawStage1();
  }

  const onS1Down = (ev: PointerEvent) => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    if (
      px >= s1HeatRect.x - 10 &&
      px <= s1HeatRect.x + s1HeatRect.w + 10 &&
      py >= s1HeatRect.y - 10 &&
      py <= s1HeatRect.y + s1HeatRect.h + 10
    ) {
      s1Dragging = true;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      updateS1FromPointer(ev);
    }
  };
  const onS1Move = (ev: PointerEvent) => {
    if (s1Dragging) updateS1FromPointer(ev);
  };
  const onS1Up = () => {
    s1Dragging = false;
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerup', onS1Up);
  s1Canvas.addEventListener('pointercancel', onS1Up);
  s1Canvas.style.cursor = 'ns-resize';

  s1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Key = (btn.dataset.preset as LandscapeKey) ?? 'gaussian';
      if (s1Key === 'bimodal') s1Y0 = 0.0;
      else if (s1Key === 'banana') s1Y0 = 1.2;
      else if (s1Key === 'gaussian') s1Y0 = 1.2;
      else s1Y0 = 0.0;
      slJm1Y0.value = s1Y0.toFixed(2);
      drawStage1();
    });
  });

  slJm1Y0.addEventListener('input', () => {
    s1Y0 = Number(slJm1Y0.value);
    drawStage1();
  });

  // =========================================================================
  // Stage 02 — Independence Test: Joint vs. Rank-1 Marginal Product & Residual
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-jm-indep');
  const s2PresetBtns = qa<HTMLButtonElement>('.jm2-preset');
  const slJm2Rho = q<HTMLInputElement>('#sl-jm2-rho');
  const valJm2Rho = q<HTMLElement>('#val-jm2-rho');
  const jm2Readout = q<HTMLElement>('#jm2-readout');
  const jm2Eq = q<HTMLElement>('#jm2-eq');

  let s2Key: LandscapeKey = 'gaussian';
  let s2Rho = 0.75;

  function drawStage2(): void {
    const containerW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = containerW < 620;
    const cssH = stacked ? 750 : 285;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const field = getField(s2Key, s2Rho);
    const sharedMax = Math.max(field.maxZ, 0.01);
    // Keep residual color scale informative without blowing up numerical noise near zero
    const resScale = Math.max(0.06, field.maxAbsRes);

    const panels: Array<{ x: number; y: number; size: number }> = [];
    if (stacked) {
      const size = Math.min(w - 58, 186);
      const px = Math.floor((w - size) / 2) + 8;
      panels.push({ x: px, y: 28, size });
      panels.push({ x: px, y: 28 + size + 44, size });
      panels.push({ x: px, y: 28 + (size + 44) * 2, size });
    } else {
      const gap = 28;
      const sidePad = 24;
      const avail = Math.floor((w - sidePad * 2 - gap * 2 - 22) / 3);
      const size = Math.min(avail, h - 72);
      const totalW = size * 3 + gap * 2;
      const startX = Math.floor((w - totalW) / 2) + 6;
      const py = 32;
      panels.push({ x: startX, y: py, size });
      panels.push({ x: startX + size + gap, y: py, size });
      panels.push({ x: startX + (size + gap) * 2, y: py, size });
    }

    const titles = [
      '1. True Joint  f(x, y)',
      '2. Marginal Product  f_X(x)·f_Y(y)',
      '3. Residual  f(x, y) − f_X·f_Y',
    ];
    const contourLevels = [0.15, 0.35, 0.58, 0.8].map((f) => f * sharedMax);

    // Panel 1: Joint
    renderFieldImage(ctx, off2a, field.z, sharedMax, panels[0].x, panels[0].y, panels[0].size, panels[0].size, 'density', T.dark);
    drawContours(
      ctx,
      field.z,
      contourLevels,
      panels[0].x,
      panels[0].y,
      panels[0].size,
      panels[0].size,
      T.dark ? 'rgba(255,255,255,0.28)' : 'rgba(20,30,45,0.24)',
      0.95,
    );

    // Panel 2: Rank-1 Product
    renderFieldImage(ctx, off2b, field.zProd, sharedMax, panels[1].x, panels[1].y, panels[1].size, panels[1].size, 'density', T.dark);
    drawContours(
      ctx,
      field.zProd,
      contourLevels,
      panels[1].x,
      panels[1].y,
      panels[1].size,
      panels[1].size,
      T.dark ? 'rgba(255,255,255,0.28)' : 'rgba(20,30,45,0.24)',
      0.95,
    );

    // Panel 3: Signed Residual
    const hlTv = activeHl === 'tv-residual';
    const hlMi = activeHl === 'mutual-info';
    renderFieldImage(ctx, off2c, field.zRes, resScale, panels[2].x, panels[2].y, panels[2].size, panels[2].size, 'residual', T.dark);
    if (field.maxAbsRes > 0.005) {
      drawContours(
        ctx,
        field.zRes,
        [-0.5 * resScale, -0.22 * resScale, 0.22 * resScale, 0.5 * resScale],
        panels[2].x,
        panels[2].y,
        panels[2].size,
        panels[2].size,
        hlTv
          ? T.dark
            ? 'rgba(255,255,255,0.52)'
            : 'rgba(20,30,45,0.44)'
          : T.dark
            ? 'rgba(255,255,255,0.24)'
            : 'rgba(20,30,45,0.22)',
        hlTv ? 1.5 : 0.9,
      );
    }

    // Soft veil over sibling panels when residual mass is spotlighted
    if (hlTv) {
      ctx.fillStyle = rgba(T.bg, T.dark ? 0.42 : 0.46);
      ctx.fillRect(panels[0].x, panels[0].y, panels[0].size, panels[0].size);
      ctx.fillRect(panels[1].x, panels[1].y, panels[1].size, panels[1].size);
    }

    // Borders, operators, labels, ticks
    panels.forEach((p, idx) => {
      const spotCrimson = hlTv && idx === 2;
      const spotTeal = hlMi && (idx === 0 || idx === 1);
      ctx.save();
      if (spotCrimson) {
        ctx.shadowColor = rgba(T.crimson, T.dark ? 0.85 : 0.55);
        ctx.shadowBlur = 14;
        ctx.strokeStyle = rgba(T.crimson, 1);
        ctx.lineWidth = 3;
      } else if (spotTeal) {
        ctx.shadowColor = rgba(T.teal, T.dark ? 0.8 : 0.5);
        ctx.shadowBlur = 12;
        ctx.strokeStyle = rgba(T.teal, 1);
        ctx.lineWidth = 2.6;
      } else if (hlMi && idx === 2) {
        ctx.strokeStyle = rgba(T.teal, 0.72);
        ctx.lineWidth = 1.8;
      } else {
        ctx.strokeStyle = rgba(T.border, 1);
        ctx.lineWidth = 1;
      }
      ctx.strokeRect(p.x, p.y, p.size, p.size);
      ctx.restore();

      ctx.fillStyle = spotCrimson
        ? rgba(T.crimson, 1)
        : spotTeal
          ? rgba(T.teal, 1)
          : rgba(T.fg, hlTv ? 0.48 : 0.92);
      ctx.font =
        spotCrimson || spotTeal
          ? '700 11.5px system-ui, -apple-system, sans-serif'
          : '600 11.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(titles[idx], p.x + p.size / 2, p.y - 10);
      drawAxisTicks(
        ctx,
        p.x,
        p.y,
        p.size,
        p.size,
        rgba(T.fg, 0.5),
        rgba(T.muted, 0.9),
        T.dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,30,45,0.14)',
        idx === 0 || stacked,
        true,
      );
    });

    if (!stacked) {
      ctx.fillStyle = rgba(T.fg, 0.85);
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('−', (panels[0].x + panels[0].size + panels[1].x) / 2, panels[0].y + panels[0].size / 2 + 6);
      ctx.fillText('=', (panels[1].x + panels[1].size + panels[2].x) / 2, panels[1].y + panels[1].size / 2 + 6);
    }

    // Residual badge
    if (field.maxAbsRes < 0.002) {
      drawPillLabel(
        ctx,
        'Flat zero — Independent!',
        panels[2].x + panels[2].size / 2,
        panels[2].y + panels[2].size / 2 - 9,
        rgba(T.bg, 0.92),
        rgba(T.teal, 1),
        'center',
      );
    } else {
      drawPillLabel(
        ctx,
        `max |Δ| = ${field.maxAbsRes.toFixed(3)}`,
        panels[2].x + panels[2].size - 5,
        panels[2].y + 5,
        rgba(T.bg, 0.86),
        rgba(T.fg, 0.92),
        'right',
      );
    }

    // Tiny diverging colorbar footer
    const barW = Math.min(240, w - 60);
    const barX = Math.floor((w - barW) / 2);
    const barY = h - 18;
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, `rgb(${residualColor(-resScale, resScale, T.dark).join(',')})`);
    grad.addColorStop(0.5, `rgb(${residualColor(0, resScale, T.dark).join(',')})`);
    grad.addColorStop(1, `rgb(${residualColor(resScale, resScale, T.dark).join(',')})`);
    ctx.fillStyle = grad;
    ctx.fillRect(barX, barY, barW, 8);
    ctx.save();
    if (hlTv) {
      ctx.shadowColor = rgba(T.crimson, T.dark ? 0.75 : 0.45);
      ctx.shadowBlur = 8;
      ctx.strokeStyle = rgba(T.crimson, 0.95);
      ctx.lineWidth = 1.6;
    } else if (hlMi) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.75 : 0.45);
      ctx.shadowBlur = 8;
      ctx.strokeStyle = rgba(T.teal, 0.95);
      ctx.lineWidth = 1.6;
    } else {
      ctx.strokeStyle = rgba(T.border, 0.9);
    }
    ctx.strokeRect(barX, barY, barW, 8);
    ctx.restore();
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.font = '500 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`−${resScale.toFixed(2)}`, barX - 6, barY + 8);
    ctx.textAlign = 'left';
    ctx.fillText(`+${resScale.toFixed(2)}`, barX + barW + 6, barY + 8);

    const miBits = field.miNats / Math.LN2;
    valJm2Rho.textContent = s2Key === 'gaussian' ? s2Rho.toFixed(2) : `n/a (ρ=${field.rho.toFixed(2)})`;
    jm2Readout.textContent =
      `${field.label} · Pearson ρ = ${field.rho.toFixed(3)} · TV = ${field.tv.toFixed(3)} · ` +
      `MI = ${field.miNats.toFixed(3)} nats (${miBits.toFixed(3)} bits)`;
    jm2Eq.innerHTML = renderInlineMath(
      `\\rho = ${field.rho.toFixed(3)}, \\qquad \\hl{tv-residual}{crimson}{\\mathrm{TV}(f_{X,Y},\\,f_X f_Y) = ${field.tv.toFixed(3)}}, \\qquad ` +
        `\\hl{mutual-info}{teal}{I(X;Y) = D_{\\mathrm{KL}}(f_{X,Y} \\parallel f_X f_Y) = ${field.miNats.toFixed(3)}\\text{ nats}}`,
    );
  }

  s2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2Key = (btn.dataset.preset as LandscapeKey) ?? 'gaussian';
      if (btn.dataset.rho !== undefined) {
        s2Rho = Number(btn.dataset.rho);
        slJm2Rho.value = s2Rho.toFixed(2);
      }
      drawStage2();
    });
  });

  slJm2Rho.addEventListener('input', () => {
    s2Key = 'gaussian';
    s2Rho = Number(slJm2Rho.value);
    s2PresetBtns.forEach((b) => {
      const match =
        b.dataset.preset === 'gaussian' &&
        b.dataset.rho !== undefined &&
        Math.abs(Number(b.dataset.rho) - s2Rho) < 0.005;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
    drawStage2();
  });

  // =========================================================================
  // Stage 03 — Conditional Mean Curve & Conditional Variance Profile
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-jm-moments');
  const s3PresetBtns = qa<HTMLButtonElement>('.jm3-preset');
  const slJm3Y0 = q<HTMLInputElement>('#sl-jm3-y0');
  const valJm3Y0 = q<HTMLElement>('#val-jm3-y0');
  const jm3Readout = q<HTMLElement>('#jm3-readout');
  const jm3Eq = q<HTMLElement>('#jm3-eq');

  let s3Key: LandscapeKey = 'fork';
  let s3Y0 = 1.0;
  let s3DragRects: Array<{ x: number; y: number; w: number; h: number }> = [];
  let s3Dragging = false;

  function drawStage3(): void {
    const containerW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = containerW < 580;
    const cssH = stacked ? 570 : 370;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const field = getField(s3Key, 0.78);
    const j0 = yToIdx(s3Y0);
    const ySnap = GRID_COORDS[j0];
    const cMu0 = Number.isFinite(field.cMean[j0]) ? field.cMean[j0] : 0;
    const cVar0 = Number.isFinite(field.cVar[j0]) ? field.cVar[j0] : 0;
    const cSd0 = Math.sqrt(Math.max(0, cVar0));
    const span = VIEW_MAX - VIEW_MIN;
    const exceeds = cVar0 > field.varX + 1e-4;

    let lBox: { x: number; y: number; w: number; h: number };
    let rBox: { x: number; y: number; w: number; h: number };
    let barY: number;
    let barW: number;
    let barX: number;

    if (stacked) {
      const hm = Math.min(w - 56, 250);
      lBox = { x: 34, y: 28, w: hm, h: hm };
      const rTop = lBox.y + lBox.h + 48;
      rBox = { x: 34, y: rTop, w: w - 52, h: Math.max(150, h - rTop - 74) };
      barX = 34;
      barW = w - 52;
      barY = rBox.y + rBox.h + 36;
    } else {
      const hm = Math.min(Math.floor(w * 0.44), h - 68);
      lBox = { x: 38, y: 30, w: hm, h: hm };
      const rx = lBox.x + lBox.w + 34;
      rBox = { x: rx, y: 30, w: Math.max(160, w - rx - 20), h: hm - 58 };
      barX = rx;
      barW = rBox.w;
      barY = rBox.y + rBox.h + 38;
    }
    s3DragRects = [lBox, rBox];

    const toLX = (wx: number) => lBox.x + ((wx - VIEW_MIN) / span) * lBox.w;
    const toLY = (wy: number) => lBox.y + ((VIEW_MAX - wy) / span) * lBox.h;

    // Left panel: landscape + conditional mean curve + ±1 SD ribbon
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('E[X | Y = y] & ±1 SD Ribbon', lBox.x, lBox.y - 10);

    renderFieldImage(ctx, off3, field.z, field.maxZ, lBox.x, lBox.y, lBox.w, lBox.h, 'density', T.dark);
    drawContours(
      ctx,
      field.z,
      [0.14, 0.34, 0.56, 0.8].map((f) => f * field.maxZ),
      lBox.x,
      lBox.y,
      lBox.w,
      lBox.h,
      T.dark ? 'rgba(255,255,255,0.24)' : 'rgba(20,30,45,0.2)',
      0.9,
    );

    // Clip ribbon and curve to heatmap box
    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // ±1 SD ribbon over reliable support f_Y(y) > 0.015
    const ribbonLeft: Array<[number, number]> = [];
    const ribbonRight: Array<[number, number]> = [];
    const meanPts: Array<[number, number]> = [];
    for (let iy = 0; iy < GRID_N; iy++) {
      const wy = GRID_COORDS[iy];
      if (wy < VIEW_MIN || wy > VIEW_MAX) continue;
      if (field.fy[iy] < 0.015 || !Number.isFinite(field.cMean[iy])) continue;
      const m = field.cMean[iy];
      const sd = Math.sqrt(Math.max(0, field.cVar[iy]));
      ribbonLeft.push([toLX(m - sd), toLY(wy)]);
      ribbonRight.push([toLX(m + sd), toLY(wy)]);
      meanPts.push([toLX(m), toLY(wy)]);
    }

    const hlWithin = activeHl === 'within-slice-var';
    const hlBetween = activeHl === 'between-slice-var';

    if (ribbonLeft.length > 2) {
      ctx.beginPath();
      ctx.moveTo(ribbonLeft[0][0], ribbonLeft[0][1]);
      for (let i = 1; i < ribbonLeft.length; i++) ctx.lineTo(ribbonLeft[i][0], ribbonLeft[i][1]);
      for (let i = ribbonRight.length - 1; i >= 0; i--) ctx.lineTo(ribbonRight[i][0], ribbonRight[i][1]);
      ctx.closePath();
      ctx.fillStyle = rgba(T.gold, hlBetween ? 0.36 : hlWithin ? 0.1 : T.dark ? 0.22 : 0.26);
      ctx.fill();

      ctx.strokeStyle = rgba(T.gold, hlBetween ? 0.95 : hlWithin ? 0.32 : 0.72);
      ctx.lineWidth = hlBetween ? 1.9 : 1.2;
      ctx.beginPath();
      ctx.moveTo(ribbonLeft[0][0], ribbonLeft[0][1]);
      for (let i = 1; i < ribbonLeft.length; i++) ctx.lineTo(ribbonLeft[i][0], ribbonLeft[i][1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ribbonRight[0][0], ribbonRight[0][1]);
      for (let i = 1; i < ribbonRight.length; i++) ctx.lineTo(ribbonRight[i][0], ribbonRight[i][1]);
      ctx.stroke();

      // Conditional mean curve
      ctx.save();
      if (hlBetween) {
        ctx.shadowColor = rgba(T.gold, T.dark ? 0.9 : 0.6);
        ctx.shadowBlur = 12;
      }
      ctx.strokeStyle = rgba(T.gold, hlWithin ? 0.42 : 1);
      ctx.lineWidth = hlBetween ? 4.0 : 2.6;
      ctx.beginPath();
      ctx.moveTo(meanPts[0][0], meanPts[0][1]);
      for (let i = 1; i < meanPts.length; i++) ctx.lineTo(meanPts[i][0], meanPts[i][1]);
      ctx.stroke();
      ctx.restore();
    }

    // Active slice line on heatmap
    const ly0 = toLY(ySnap);
    const sliceCol = exceeds ? T.crimson : T.teal;
    ctx.strokeStyle = rgba(sliceCol, hlBetween ? 0.55 : 0.96);
    ctx.lineWidth = hlWithin ? 3.2 : 2.3;
    ctx.beginPath();
    ctx.moveTo(lBox.x, ly0);
    ctx.lineTo(lBox.x + lBox.w, ly0);
    ctx.stroke();

    // Mean dot + ±1 SD bar on active slice
    if (hlBetween) {
      ctx.fillStyle = rgba(T.gold, 0.3);
      ctx.beginPath();
      ctx.arc(toLX(cMu0), ly0, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.gold, hlWithin ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(toLX(cMu0), ly0, hlBetween ? 6.4 : 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);
    drawAxisTicks(
      ctx,
      lBox.x,
      lBox.y,
      lBox.w,
      lBox.h,
      rgba(T.fg, 0.55),
      rgba(T.muted, 0.95),
      T.dark ? 'rgba(255,255,255,0.14)' : 'rgba(20,30,45,0.14)',
    );
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('x', lBox.x + lBox.w / 2, lBox.y + lBox.h + 26);

    // Right panel: Var(X | Y = y) vs unconditional Var(X)
    const vMax = Math.max(field.varX * 1.35, field.maxCVar * 1.15, 1.2);
    const toRV = (val: number) => rBox.x + (clamp(val, 0, vMax) / vMax) * (rBox.w - 14);
    const toRY = (wy: number) => rBox.y + ((VIEW_MAX - wy) / span) * rBox.h;

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Slice Variance Var(X | Y = y) vs. Var(X)', rBox.x, rBox.y - 10);

    ctx.fillStyle = rgba(T.surface, 0.65);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);

    const vxLine = toRV(field.varX);
    // Shade regions where Var(X | Y = y) > Var(X) in crimson
    ctx.save();
    ctx.beginPath();
    ctx.rect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.clip();

    // Base fill under Var(X | Y = y)
    ctx.beginPath();
    let anyPt = false;
    let firstY = 0;
    let lastY = 0;
    for (let iy = 0; iy < GRID_N; iy++) {
      const wy = GRID_COORDS[iy];
      if (wy < VIEW_MIN || wy > VIEW_MAX || field.fy[iy] < 0.015) continue;
      const px = toRV(field.cVar[iy]);
      const py = toRY(wy);
      if (!anyPt) {
        ctx.moveTo(rBox.x, py);
        ctx.lineTo(px, py);
        firstY = py;
        anyPt = true;
      } else {
        ctx.lineTo(px, py);
      }
      lastY = py;
    }
    if (anyPt) {
      ctx.lineTo(rBox.x, lastY);
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlWithin ? 0.36 : hlBetween ? 0.1 : 0.22);
      ctx.fill();
    }

    // Crimson highlight where Var(X|Y=y) > Var(X)
    ctx.fillStyle = rgba(T.crimson, hlBetween ? 0.16 : 0.34);
    for (let iy = 0; iy < GRID_N - 1; iy++) {
      const wy = GRID_COORDS[iy];
      const wy2 = GRID_COORDS[iy + 1];
      if (wy < VIEW_MIN || wy2 > VIEW_MAX || field.fy[iy] < 0.015 || field.fy[iy + 1] < 0.015) continue;
      if (field.cVar[iy] > field.varX || field.cVar[iy + 1] > field.varX) {
        const px1 = toRV(Math.max(field.varX, field.cVar[iy]));
        const px2 = toRV(Math.max(field.varX, field.cVar[iy + 1]));
        const py1 = toRY(wy);
        const py2 = toRY(wy2);
        ctx.beginPath();
        ctx.moveTo(vxLine, py1);
        ctx.lineTo(px1, py1);
        ctx.lineTo(px2, py2);
        ctx.lineTo(vxLine, py2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Stroke Var(X | Y = y) curve
    ctx.save();
    if (hlWithin) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.9 : 0.55);
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    anyPt = false;
    for (let iy = 0; iy < GRID_N; iy++) {
      const wy = GRID_COORDS[iy];
      if (wy < VIEW_MIN || wy > VIEW_MAX || field.fy[iy] < 0.015) continue;
      const px = toRV(field.cVar[iy]);
      const py = toRY(wy);
      if (!anyPt) {
        ctx.moveTo(px, py);
        anyPt = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = rgba(T.teal, hlBetween ? 0.4 : 0.98);
    ctx.lineWidth = hlWithin ? 3.8 : 2.4;
    ctx.stroke();
    ctx.restore();

    // Unconditional Var(X) vertical dashed line
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.fg, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(vxLine, rBox.y);
    ctx.lineTo(vxLine, rBox.y + rBox.h);
    ctx.stroke();
    ctx.restore();

    // Active slice horizontal line & dot
    const ry0 = toRY(ySnap);
    const rvx0 = toRV(cVar0);
    ctx.strokeStyle = rgba(sliceCol, 0.92);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rBox.x, ry0);
    ctx.lineTo(rvx0, ry0);
    ctx.stroke();
    ctx.fillStyle = rgba(sliceCol, 1);
    ctx.beginPath();
    ctx.arc(rvx0, ry0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
    ctx.save();
    if (hlWithin) {
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.65 : 0.4);
      ctx.shadowBlur = 10;
      ctx.strokeStyle = rgba(T.teal, 0.95);
      ctx.lineWidth = 2.2;
    } else {
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1;
    }
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.restore();

    // Axis ticks for variance panel
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.font = '500 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const vStep = vMax > 2.2 ? 1.0 : 0.5;
    for (let v = 0; v <= vMax - 0.05; v += vStep) {
      const px = toRV(v);
      ctx.fillText(v.toFixed(1), px, rBox.y + rBox.h + 13);
    }
    if (!stacked) {
      ctx.textAlign = 'right';
      for (const t of [-2, 0, 2]) {
        ctx.fillText(String(t), rBox.x - 6, toRY(t) + 4);
      }
    }

    drawPillLabel(
      ctx,
      `Var(X) = ${field.varX.toFixed(2)}`,
      clamp(vxLine, rBox.x + 48, rBox.x + rBox.w - 48),
      rBox.y + 6,
      rgba(T.bg, 0.88),
      rgba(T.fg, 0.9),
      'center',
    );
    drawPillLabel(
      ctx,
      exceeds
        ? `Var(X|Y=${ySnap.toFixed(2)}) = ${cVar0.toFixed(2)} ↑ (+${(((cVar0 / field.varX) - 1) * 100).toFixed(0)}%)`
        : `Var(X|Y=${ySnap.toFixed(2)}) = ${cVar0.toFixed(2)} ↓`,
      rBox.x + rBox.w - 6,
      rBox.y + rBox.h - 24,
      rgba(T.bg, 0.9),
      rgba(exceeds ? T.crimson : T.teal, 1),
      'right',
    );

    // Law of Total Variance stacked bar below right panel
    const fracWithin = field.varX > 1e-6 ? clamp(field.eVarCond / field.varX, 0, 1) : 1;
    const withinW = Math.round(fracWithin * barW);
    const barH = 16;

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Law of Total Variance:', barX, barY - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.fg, 0.88);
    ctx.font = '500 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `E[Var]=${field.eVarCond.toFixed(3)} + Var(E)=${field.varEMean.toFixed(3)} = ${field.varX.toFixed(3)}`,
      barX + barW,
      barY - 6,
    );

    ctx.fillStyle = rgba(T.teal, hlBetween ? 0.34 : hlWithin ? 1 : 0.85);
    ctx.fillRect(barX, barY, withinW, barH);
    ctx.fillStyle = rgba(T.gold, hlWithin ? 0.34 : hlBetween ? 1 : 0.9);
    ctx.fillRect(barX + withinW, barY, barW - withinW, barH);
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    if (hlWithin && withinW > 0) {
      ctx.save();
      ctx.shadowColor = rgba(T.teal, T.dark ? 0.85 : 0.55);
      ctx.shadowBlur = 10;
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(barX, barY, withinW, barH);
      ctx.restore();
    } else if (hlBetween && barW - withinW > 0) {
      ctx.save();
      ctx.shadowColor = rgba(T.gold, T.dark ? 0.85 : 0.55);
      ctx.shadowBlur = 10;
      ctx.strokeStyle = rgba(T.gold, 1);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(barX + withinW, barY, barW - withinW, barH);
      ctx.restore();
    }

    // Suppress unused warning for firstY
    void firstY;

    valJm3Y0.textContent = `y₀ = ${ySnap.toFixed(2)}`;
    const pctDelta = ((cVar0 / Math.max(1e-6, field.varX)) - 1) * 100;
    const dirWord = pctDelta >= 0 ? `+${pctDelta.toFixed(0)}% WIDER` : `${pctDelta.toFixed(0)}% narrower`;
    jm3Readout.textContent =
      `${field.label} · E[X|Y=${ySnap.toFixed(2)}] = ${cMu0.toFixed(3)} · ` +
      `Var(X|Y=${ySnap.toFixed(2)}) = ${cVar0.toFixed(3)} (SD=${cSd0.toFixed(3)}, ${dirWord} than Var(X)=${field.varX.toFixed(3)})`;
    jm3Eq.innerHTML = renderInlineMath(
      `\\mathrm{Var}(X) = ${field.varX.toFixed(3)} = \\underbrace{\\hl{within-slice-var}{teal}{${field.eVarCond.toFixed(3)}}}_{\\mathbb{E}[\\mathrm{Var}(X\\mid Y)]} + ` +
        `\\underbrace{\\hl{between-slice-var}{gold}{${field.varEMean.toFixed(3)}}}_{\\mathrm{Var}(\\mathbb{E}[X\\mid Y])}, \\qquad ` +
        `\\mathrm{Var}(X \\mid Y = ${ySnap.toFixed(2)}) = ${cVar0.toFixed(3)}`,
    );
  }

  function updateS3FromPointer(ev: PointerEvent, box: { x: number; y: number; w: number; h: number }): void {
    const rect = s3Canvas.getBoundingClientRect();
    const py = ev.clientY - rect.top;
    const t = clamp((py - box.y) / Math.max(1, box.h), 0, 1);
    const wy = lerp(VIEW_MAX, VIEW_MIN, t);
    s3Y0 = clamp(Math.round(wy / 0.04) * 0.04, -2.4, 2.4);
    slJm3Y0.value = s3Y0.toFixed(2);
    drawStage3();
  }

  let s3ActiveBox: { x: number; y: number; w: number; h: number } | null = null;
  const onS3Down = (ev: PointerEvent) => {
    const rect = s3Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (const box of s3DragRects) {
      if (px >= box.x - 8 && px <= box.x + box.w + 8 && py >= box.y - 8 && py <= box.y + box.h + 8) {
        s3Dragging = true;
        s3ActiveBox = box;
        s3Canvas.setPointerCapture?.(ev.pointerId);
        updateS3FromPointer(ev, box);
        break;
      }
    }
  };
  const onS3Move = (ev: PointerEvent) => {
    if (s3Dragging && s3ActiveBox) updateS3FromPointer(ev, s3ActiveBox);
  };
  const onS3Up = () => {
    s3Dragging = false;
    s3ActiveBox = null;
  };
  s3Canvas.addEventListener('pointerdown', onS3Down);
  s3Canvas.addEventListener('pointermove', onS3Move);
  s3Canvas.addEventListener('pointerup', onS3Up);
  s3Canvas.addEventListener('pointercancel', onS3Up);
  s3Canvas.style.cursor = 'ns-resize';

  s3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3Key = (btn.dataset.preset as LandscapeKey) ?? 'fork';
      if (s3Key === 'fork') s3Y0 = 1.0;
      else if (s3Key === 'bimodal') s3Y0 = 0.0;
      else if (s3Key === 'banana') s3Y0 = 1.2;
      else s3Y0 = 1.2;
      slJm3Y0.value = s3Y0.toFixed(2);
      drawStage3();
    });
  });

  slJm3Y0.addEventListener('input', () => {
    s3Y0 = Number(slJm3Y0.value);
    drawStage3();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches(): void {
    q('#sw-jm1-mx').style.background = rgba(T.blue, 0.92);
    q('#sw-jm1-my').style.background = rgba(T.teal, 0.92);
    q('#sw-jm1-cond').style.background = rgba(T.amber, 0.95);
    q('#sw-jm1-raw').style.borderColor = rgba(T.crimson, 0.92);

    q('#sw-jm2-pos').style.background = `rgb(${residualColor(1, 1, T.dark).join(',')})`;
    q('#sw-jm2-zero').style.background = `rgb(${residualColor(0, 1, T.dark).join(',')})`;
    q('#sw-jm2-neg').style.background = `rgb(${residualColor(-1, 1, T.dark).join(',')})`;

    q('#sw-jm3-mean').style.background = rgba(T.gold, 0.96);
    q('#sw-jm3-sd').style.background = rgba(T.teal, 0.9);
    q('#sw-jm3-over').style.background = rgba(T.crimson, 0.85);
    q('#sw-jm3-uncond').style.borderColor = rgba(T.fg, 0.72);
  }

  // Optional gentle initial slide? Skip continuous animation to keep controls calm and respect motion prefs.
  void prefersReducedMotion;

  function redrawAll(): void {
    syncSwatches();
    drawStage1();
    drawStage2();
    drawStage3();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawStage1();
    drawStage2();
    drawStage3();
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
    s3Canvas.removeEventListener('pointerdown', onS3Down);
    s3Canvas.removeEventListener('pointermove', onS3Move);
    s3Canvas.removeEventListener('pointerup', onS3Up);
    s3Canvas.removeEventListener('pointercancel', onS3Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
