import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp } from '../../../src/lib/math';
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

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const u = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

function lum(c: RGB): number {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}

function fmtNum(v: number, digits = 2): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  return v.toFixed(digits).replace(/\.?0+$/, '');
}

function fmtFracKernel(v: number): string {
  if (Math.abs(v) < 1e-9) return '0';
  if (Math.abs(v - Math.round(v)) < 1e-6) return String(Math.round(v));
  if (Math.abs(v - 1 / 9) < 1e-4) return '1/9';
  if (Math.abs(v - 1 / 16) < 1e-4) return '1/16';
  if (Math.abs(v - 2 / 16) < 1e-4) return '2/16';
  if (Math.abs(v - 4 / 16) < 1e-4) return '4/16';
  return v.toFixed(2);
}

function cloneGrid(g: number[][]): number[][] {
  return g.map((row) => row.slice());
}

function flip180(K: number[][]): number[][] {
  const h = K.length;
  const w = K[0].length;
  return Array.from({ length: h }, (_, r) =>
    Array.from({ length: w }, (_, c) => K[h - 1 - r][w - 1 - c]),
  );
}

function convValid(I: number[][], K: number[][], stride = 1): number[][] {
  const H = I.length;
  const W = I[0].length;
  const kh = K.length;
  const kw = K[0].length;
  const oh = Math.floor((H - kh) / stride) + 1;
  const ow = Math.floor((W - kw) / stride) + 1;
  const out: number[][] = Array.from({ length: oh }, () => new Array(ow).fill(0));
  for (let i = 0; i < oh; i++) {
    for (let j = 0; j < ow; j++) {
      let s = 0;
      for (let u = 0; u < kh; u++) {
        for (let v = 0; v < kw; v++) {
          s += I[i * stride + u][j * stride + v] * K[u][v];
        }
      }
      out[i][j] = s;
    }
  }
  return out;
}

function padGrid(I: number[][], p: number): number[][] {
  if (p <= 0) return I;
  const H = I.length;
  const W = I[0].length;
  const out: number[][] = Array.from({ length: H + 2 * p }, () => new Array(W + 2 * p).fill(0));
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) out[r + p][c + p] = I[r][c];
  }
  return out;
}

function maxPool2x2(I: number[][]): { out: number[][]; winners: Array<Array<[number, number]>> } {
  const ph = Math.floor(I.length / 2);
  const pw = Math.floor(I[0].length / 2);
  const out: number[][] = Array.from({ length: ph }, () => new Array(pw).fill(0));
  const winners: Array<Array<[number, number]>> = Array.from({ length: ph }, () => []);
  for (let i = 0; i < ph; i++) {
    for (let j = 0; j < pw; j++) {
      let best = -Infinity;
      let br = i * 2;
      let bc = j * 2;
      for (let dr = 0; dr < 2; dr++) {
        for (let dc = 0; dc < 2; dc++) {
          const val = I[i * 2 + dr][j * 2 + dc];
          if (val > best) {
            best = val;
            br = i * 2 + dr;
            bc = j * 2 + dc;
          }
        }
      }
      out[i][j] = best;
      winners[i][j] = [br, bc];
    }
  }
  return { out, winners };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  bgColor: string,
  textColor: string,
  align: CanvasTextAlign = 'center',
  font = '600 11px system-ui, -apple-system, sans-serif',
): void {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const padX = 8;
  const h = 20;
  const w = tw + padX * 2;
  const bx = align === 'right' ? x - w : align === 'left' ? x : x - w / 2;
  drawRoundedRect(ctx, bx, y, w, h, 5);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.fillText(text, bx + w / 2, y + 14);
}

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'stencil-patch': {
    label: 'Weighted stencil dot product',
    tip: 'Each of the $9$ kernel weights multiplies its aligned pixel beneath the sliding $3\\times 3$ window, turning a local patch into one weighted comparison.',
    color: 'amber',
  },
  'activation-cell': {
    label: 'Signed feature activation',
    tip: 'Summing the $9$ products collapses one patch to a signed score; zero-sum kernels cancel flat regions to $0$ while flagging sharp edges strongly.',
    color: 'teal',
  },
  'unflipped-corr': {
    label: 'Unflipped cross-correlation',
    tip: 'PyTorch Conv2d skips the flip and multiplies $K[u,v]$ directly, so it acts as an upright template matcher when weights are learned.',
    color: 'teal',
  },
  'flipped-conv': {
    label: '180-degree flipped kernel',
    tip: 'Reversing both axes makes convolution commutative and prints an upright impulse response, matching Conv2d only when $K[-u,-v] = K[u,v]$.',
    color: 'blue',
  },
  'pad-margin': {
    label: 'Zero-padding border frame',
    tip: 'Adding $p$ zero pixels per edge adds $2p$ to width and height, letting boundary pixels enter stencil centers without shrinking for $k=3, s=1$.',
    color: 'amber',
  },
  'stacked-weights': {
    label: 'Stacked 3×3 parameter count',
    tip: 'Two consecutive $3\\times 3$ filters reach the same $5\\times 5$ span with $28\\%$ fewer weights while slipping an extra ReLU nonlinearity between layers.',
    color: 'teal',
  },
  'single-rf-5x5': {
    label: 'Single 5×5 receptive field',
    tip: 'A flat $5\\times 5$ filter spans the same $25$-cell input footprint in one pass, costing $25$ weights and losing the intermediate nonlinearity.',
    color: 'blue',
  },
};

function drawSpotlightRect(
  ctx: CanvasRenderingContext2D,
  T: ReturnType<typeof getThemeColors>,
  x: number,
  y: number,
  w: number,
  h: number,
  color: RGB,
  radius = 4,
): void {
  ctx.save();
  drawRoundedRect(ctx, x - 3, y - 3, w + 6, h + 6, radius + 2);
  ctx.strokeStyle = rgba(color, T.dark ? 0.36 : 0.25);
  ctx.lineWidth = 6.5;
  ctx.stroke();

  drawRoundedRect(ctx, x - 1, y - 1, w + 2, h + 2, radius);
  ctx.strokeStyle = rgba(color, 1);
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
}

function drawDimVeil(
  ctx: CanvasRenderingContext2D,
  T: ReturnType<typeof getThemeColors>,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha?: number,
): void {
  ctx.save();
  ctx.fillStyle = rgba(T.bg, alpha ?? (T.dark ? 0.42 : 0.38));
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'cnn-q1':
    'Unflipped cross-correlation $\\sum I[i+u,j+v]\\,K[u,v]$ agrees identically with $180^\\circ$-flipped mathematical convolution if and only if $K[-u,-v] = K[u,v]$. Symmetric blurs (Box Blur, Gaussian Blur) satisfy this; asymmetric filters (L-kernel, Sobel) rotate or negate their output.',
  'cnn-q2':
    'Using $H_{\\mathrm{out}} = \\lfloor (N + 2p - k)/s \\rfloor + 1$ with $N = 8, k = 3, p = 1, s = 2$: $\\lfloor (8 + 2 - 3)/2 \\rfloor + 1 = \\lfloor 7/2 \\rfloor + 1 = 4$, giving $4 \\times 4$. A $2 \\times 2$ max-pool (stride $2$) halves that to $\\lfloor 4/2 \\rfloor = 2$, i.e. $2 \\times 2$.',
  'cnn-q3':
    'Two stacked $3 \\times 3$ filters (stride $1$, single channel) cover a $5 \\times 5$ input receptive field using $9 + 9 = 18$ weights instead of $5 \\times 5 = 25$ (28% fewer parameters, lowering variance) and insert an extra nonlinearity such as ReLU between the two layers.',
};

// =============================================================================
// Preset 10x10 pixel mosaics & 3x3 kernels
// =============================================================================
function makeImagePresets(): Record<string, { label: string; grid: number[][]; defPos: [number, number] }> {
  const house = [
    [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
    [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
    [0, 0, 1, 1, 1, 1, 1, 1, 0, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    [0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
    [0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
    [0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
    [0, 1, 1, 1, 1, 1, 1, 1, 1, 0],
  ];

  const diag = Array.from({ length: 10 }, (_, r) =>
    Array.from({ length: 10 }, (_, c) => (r + c <= 8 ? 1 : 0)),
  );

  const checker = Array.from({ length: 10 }, (_, r) =>
    Array.from({ length: 10 }, (_, c) => ((r + c) % 2 === 0 ? 1 : 0)),
  );

  const circle = Array.from({ length: 10 }, (_, r) =>
    Array.from({ length: 10 }, (_, c) => {
      const d = Math.hypot(r - 4.5, c - 4.5);
      return Number(clamp((3.9 - d) / 1.1, 0, 1).toFixed(2));
    }),
  );

  return {
    house: { label: 'Plus/House', grid: house, defPos: [3, 2] },
    diag: { label: 'Diagonal Edge', grid: diag, defPos: [3, 3] },
    checker: { label: 'Checkerboard', grid: checker, defPos: [3, 3] },
    circle: { label: 'Circle', grid: circle, defPos: [3, 1] },
  };
}

interface KernelSpec {
  label: string;
  weights: number[][];
  sumText: string;
  role: string;
}

const KERNELS: Record<string, KernelSpec> = {
  box: {
    label: 'Box Blur',
    weights: [
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
      [1 / 9, 1 / 9, 1 / 9],
    ],
    sumText: '1',
    role: 'Local average',
  },
  gauss: {
    label: 'Gaussian Blur',
    weights: [
      [1 / 16, 2 / 16, 1 / 16],
      [2 / 16, 4 / 16, 2 / 16],
      [1 / 16, 2 / 16, 1 / 16],
    ],
    sumText: '1',
    role: 'Weighted smooth',
  },
  sobelH: {
    label: 'Horizontal Sobel',
    weights: [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1],
    ],
    sumText: '0',
    role: 'Top→bottom edge',
  },
  sobelV: {
    label: 'Vertical Sobel',
    weights: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    sumText: '0',
    role: 'Left→right edge',
  },
  sharpen: {
    label: 'Sharpen',
    weights: [
      [0, -1, 0],
      [-1, 5, -1],
      [0, -1, 0],
    ],
    sumText: '1',
    role: 'Boosts center',
  },
  laplacian: {
    label: 'Laplacian',
    weights: [
      [0, 1, 0],
      [1, -4, 1],
      [0, 1, 0],
    ],
    sumText: '0',
    role: '2nd derivative',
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
  // Stage 01 — 10x10 Pixel Mosaic & 3x3 Stencil Scanner
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-cnn-stencil');
  const s1ImgBtns = qa<HTMLButtonElement>('.cnn1-img');
  const s1KerBtns = qa<HTMLButtonElement>('.cnn1-ker');
  const s1ActBtns = qa<HTMLButtonElement>('.cnn1-act');
  const btnCnn1Play = q<HTMLButtonElement>('#btn-cnn1-play');
  const cnn1Readout = q<HTMLElement>('#cnn1-readout');
  const cnn1Eq = q<HTMLElement>('#cnn1-eq');

  const IMG_PRESETS = makeImagePresets();
  let s1ImgKey = 'house';
  let s1KerKey = 'sobelV';
  let s1Grid = cloneGrid(IMG_PRESETS.house.grid);
  let s1Pos: [number, number] = [...IMG_PRESETS.house.defPos];
  let s1Timer: number | null = null;

  // Hitboxes cached per draw for pointer interactions
  let s1InBox = { x: 0, y: 0, cell: 20 };
  let s1OutBox = { x: 0, y: 0, cell: 20 };
  let s1PaintActive = false;
  let s1PaintVal = 1;

  function stopS1Play() {
    if (s1Timer !== null) {
      window.clearInterval(s1Timer);
      s1Timer = null;
    }
    btnCnn1Play.setAttribute('aria-pressed', 'false');
    btnCnn1Play.textContent = 'Play';
  }

  function signedColor(val: number, maxAbs: number): RGB {
    const base = T.card;
    if (maxAbs < 1e-6 || Math.abs(val) < 1e-6) return base;
    const t = clamp(Math.abs(val) / maxAbs, 0, 1);
    const target = val >= 0 ? T.teal : T.crimson;
    return mixRgb(base, target, 0.14 + 0.78 * t);
  }

  function drawStage1() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 620;
    const cssH = stacked ? 700 : 365;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const kSpec = KERNELS[s1KerKey];
    const K = kSpec.weights;
    const out = convValid(s1Grid, K, 1);
    let maxAbs = 0;
    let minO = Infinity;
    let maxO = -Infinity;
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const v = out[i][j];
        if (Math.abs(v) > maxAbs) maxAbs = Math.abs(v);
        if (v < minO) minO = v;
        if (v > maxO) maxO = v;
      }
    }
    let kMax = 0;
    for (let u = 0; u < 3; u++) {
      for (let v = 0; v < 3; v++) kMax = Math.max(kMax, Math.abs(K[u][v]));
    }

    const [si, sj] = s1Pos;

    // Layout geometry
    let inX = 0;
    let inY = 0;
    let inCell = 22;
    let kerX = 0;
    let kerY = 0;
    let kerCell = 36;
    let outX = 0;
    let outY = 0;
    let outCell = 24;

    if (stacked) {
      inCell = Math.floor(Math.min((w - 48) / 10, 24));
      const inW = inCell * 10;
      inX = Math.floor((w - inW) / 2);
      inY = 34;

      kerCell = Math.floor(Math.min((w - 110) / 3, 40));
      const kW = kerCell * 3;
      kerX = Math.floor((w - kW) / 2);
      kerY = inY + inW + 42;

      outCell = Math.floor(Math.min((w - 48) / 8, 26));
      const oW = outCell * 8;
      outX = Math.floor((w - oW) / 2);
      outY = kerY + kW + 76;
    } else {
      const padX = 18;
      const gap = 22;
      const avail = w - padX * 2 - gap * 2;
      const inWTarget = Math.min(avail * 0.40, 260);
      inCell = Math.floor(inWTarget / 10);
      const inW = inCell * 10;

      const outWTarget = Math.min(avail * 0.36, 224);
      outCell = Math.floor(outWTarget / 8);
      const outW = outCell * 8;

      const midW = avail - inW - outW;
      kerCell = Math.floor(Math.min((midW - 12) / 3, 44));
      const kW = kerCell * 3;

      const totalW = inW + gap + kW + gap + outW;
      inX = Math.floor((w - totalW) / 2);
      kerX = inX + inW + gap;
      outX = kerX + kW + gap;

      inY = Math.floor((h - inW) / 2) + 8;
      outY = Math.floor((h - outW) / 2) + 8;
      kerY = Math.floor(inY + (inW - kW) / 2) - 24;
    }

    s1InBox = { x: inX, y: inY, cell: inCell };
    s1OutBox = { x: outX, y: outY, cell: outCell };

    // Panel titles
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Input 10×10 (drag to paint)', inX + inCell * 5, inY - 11);
    ctx.fillText(`${kSpec.label} (Σ=${kSpec.sumText})`, kerX + kerCell * 1.5, kerY - 11);
    ctx.fillText('Activation Map 8×8 (click/hover)', outX + outCell * 4, outY - 11);

    // 1. Input 10x10 mosaic
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const val = s1Grid[r][c];
        const shade = T.dark
          ? mixRgb([22, 27, 36], [236, 240, 245], val)
          : mixRgb([28, 32, 38], [250, 248, 242], val);
        const cx = inX + c * inCell;
        const cy = inY + r * inCell;
        ctx.fillStyle = rgba(shade, 1);
        ctx.fillRect(cx, cy, inCell, inCell);
        ctx.strokeStyle = rgba(T.border, 0.45);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(cx, cy, inCell, inCell);

        // Inside active 3x3 stencil, show crisp pixel value
        if (r >= si && r < si + 3 && c >= sj && c < sj + 3 && inCell >= 19) {
          ctx.fillStyle = lum(shade) > 135 ? '#181a1f' : '#f4f6fa';
          ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(fmtNum(val, 1), cx + inCell / 2, cy + inCell / 2 + 3.2);
        }
      }
    }

    // Active 3x3 stencil frame on Input
    const stX = inX + sj * inCell;
    const stY = inY + si * inCell;
    ctx.strokeStyle = rgba(T.amber, 1);
    ctx.lineWidth = 3;
    ctx.strokeRect(stX + 1, stY + 1, inCell * 3 - 2, inCell * 3 - 2);

    // Connecting subtle rays from stencil/kernel (desktop only)
    const hlStencil = activeHl === 'stencil-patch';
    const hlOut = activeHl === 'activation-cell';
    if (!stacked) {
      ctx.strokeStyle = rgba(T.amber, hlStencil ? 0.95 : 0.42);
      ctx.lineWidth = hlStencil ? 2.4 : 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(stX + inCell * 3, stY);
      ctx.lineTo(kerX, kerY);
      ctx.moveTo(stX + inCell * 3, stY + inCell * 3);
      ctx.lineTo(kerX, kerY + kerCell * 3);
      ctx.stroke();

      ctx.strokeStyle = rgba(T.teal, hlOut ? 0.95 : 0.45);
      ctx.lineWidth = hlOut ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(kerX + kerCell * 3, kerY + kerCell * 1.5);
      ctx.lineTo(outX + sj * outCell, outY + (si + 0.5) * outCell);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Kernel 3x3 grid + live elementwise product breakdown
    const products: number[] = [];
    for (let u = 0; u < 3; u++) {
      for (let v = 0; v < 3; v++) {
        const kv = K[u][v];
        const iv = s1Grid[si + u][sj + v];
        products.push(iv * kv);
        const col = signedColor(kv, kMax);
        const cx = kerX + v * kerCell;
        const cy = kerY + u * kerCell;
        ctx.fillStyle = rgba(col, 1);
        ctx.fillRect(cx, cy, kerCell, kerCell);
        ctx.strokeStyle = rgba(T.fg, 0.28);
        ctx.lineWidth = 1;
        ctx.strokeRect(cx, cy, kerCell, kerCell);

        ctx.fillStyle = lum(col) > 135 ? '#181a1f' : '#f4f6fa';
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(fmtFracKernel(kv), cx + kerCell / 2, cy + kerCell / 2 + 3.5);
      }
    }
    ctx.strokeStyle = rgba(T.amber, 0.9);
    ctx.lineWidth = 2;
    ctx.strokeRect(kerX, kerY, kerCell * 3, kerCell * 3);

    // Dot-product live breakdown pill below kernel
    const sumVal = out[si][sj];
    const dpY = kerY + kerCell * 3 + 12;
    const dpCx = kerX + kerCell * 1.5;
    const dpW = Math.max(kerCell * 3 + 12, 134);
    drawRoundedRect(ctx, dpCx - dpW / 2, dpY, dpW, 44, 6);
    ctx.fillStyle = rgba(T.surface, 0.92);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`O[${si}, ${sj}] = Σ I·K (${kSpec.role})`, dpCx, dpY + 14);
    const sumColor = Math.abs(sumVal) < 1e-6 ? T.fg : sumVal > 0 ? T.teal : T.crimson;
    ctx.fillStyle = rgba(sumColor, 1);
    ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`${sumVal > 1e-6 ? '+' : ''}${fmtNum(sumVal, 3)}`, dpCx, dpY + 34);

    // 3. Output 8x8 signed activation map
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const val = out[i][j];
        const col = signedColor(val, maxAbs);
        const cx = outX + j * outCell;
        const cy = outY + i * outCell;
        ctx.fillStyle = rgba(col, 1);
        ctx.fillRect(cx, cy, outCell, outCell);
        ctx.strokeStyle = rgba(T.border, 0.42);
        ctx.lineWidth = 0.7;
        ctx.strokeRect(cx, cy, outCell, outCell);

        if (outCell >= 21) {
          const isZero = Math.abs(val) < 1e-6;
          ctx.fillStyle = lum(col) > 135 ? (isZero ? '#6e737f' : '#181a1f') : (isZero ? '#98a2b3' : '#f7f9fc');
          ctx.font = i === si && j === sj ? '700 10px ui-monospace, SFMono-Regular, monospace' : '500 9px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          const lbl = kSpec.sumText === '1' && maxAbs <= 1.2 ? val.toFixed(1) : fmtNum(val, 1);
          ctx.fillText(lbl, cx + outCell / 2, cy + outCell / 2 + 3.2);
        }
      }
    }

    // Active output cell highlight
    ctx.strokeStyle = rgba(T.amber, 1);
    ctx.lineWidth = 2.8;
    ctx.strokeRect(outX + sj * outCell + 1, outY + si * outCell + 1, outCell - 2, outCell - 2);

    // Color scale footer under output
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`min ${fmtNum(minO, 3)}  ·  0  ·  max ${fmtNum(maxO, 3)}`, outX + outCell * 4, outY + outCell * 8 + 18);

    // KaTeX hover-highlight spotlight for Stage 01
    if (hlStencil) {
      drawDimVeil(ctx, T, outX - 2, outY - 2, outCell * 8 + 4, outCell * 8 + 4);
      drawSpotlightRect(ctx, T, stX, stY, inCell * 3, inCell * 3, T.amber, 2);
      drawSpotlightRect(ctx, T, kerX, kerY, kerCell * 3, kerCell * 3, T.amber, 2);
    } else if (hlOut) {
      drawDimVeil(ctx, T, inX - 2, inY - 2, inCell * 10 + 4, inCell * 10 + 4);
      drawSpotlightRect(ctx, T, outX, outY, outCell * 8, outCell * 8, T.teal, 3);
      drawSpotlightRect(
        ctx,
        T,
        outX + sj * outCell,
        outY + si * outCell,
        outCell,
        outCell,
        sumVal < -1e-6 ? T.crimson : T.teal,
        2,
      );
      drawSpotlightRect(ctx, T, dpCx - dpW / 2, dpY, dpW, 44, sumVal < -1e-6 ? T.crimson : T.teal, 6);
    }

    // Live readout & KaTeX dot-product bridge
    const termParts = products
      .map((_p, idx) => {
        const u = Math.floor(idx / 3);
        const v = idx % 3;
        const iv = s1Grid[si + u][sj + v];
        const kv = K[u][v];
        if (Math.abs(iv * kv) < 1e-6) return null;
        return `(${fmtNum(iv, 2)}\\cdot ${fmtFracKernel(kv)})`;
      })
      .filter(Boolean) as string[];
    const exprBody = termParts.length > 0 ? termParts.slice(0, 6).join(' + ') + (termParts.length > 6 ? ' + \\cdots' : '') : '0';

    cnn1Readout.textContent = `Image: ${IMG_PRESETS[s1ImgKey].label} · Kernel: ${kSpec.label} (sum=${kSpec.sumText}) · Cell (${si},${sj}) = ${fmtNum(sumVal, 3)} · Range [${fmtNum(minO, 3)}, ${fmtNum(maxO, 3)}]`;
    cnn1Eq.innerHTML = renderInlineMath(
      `\\hl{activation-cell}{teal}{O[${si},${sj}]} = \\hl{stencil-patch}{amber}{${exprBody}} = \\mathbf{${fmtNum(sumVal, 3)}}`,
    );
  }

  function hitCell(
    ev: PointerEvent,
    box: { x: number; y: number; cell: number },
    n: number,
  ): [number, number] | null {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const c = Math.floor((px - box.x) / box.cell);
    const r = Math.floor((py - box.y) / box.cell);
    if (r >= 0 && r < n && c >= 0 && c < n) return [r, c];
    return null;
  }

  const onS1Down = (ev: PointerEvent) => {
    const inHit = hitCell(ev, s1InBox, 10);
    if (inHit) {
      stopS1Play();
      const [r, c] = inHit;
      s1PaintActive = true;
      s1PaintVal = s1Grid[r][c] > 0.5 ? 0 : 1;
      s1Grid[r][c] = s1PaintVal;
      s1Canvas.setPointerCapture?.(ev.pointerId);
      drawStage1();
      return;
    }
    const outHit = hitCell(ev, s1OutBox, 8);
    if (outHit) {
      stopS1Play();
      s1Pos = outHit;
      drawStage1();
    }
  };
  const onS1Move = (ev: PointerEvent) => {
    if (s1PaintActive) {
      const inHit = hitCell(ev, s1InBox, 10);
      if (inHit && s1Grid[inHit[0]][inHit[1]] !== s1PaintVal) {
        s1Grid[inHit[0]][inHit[1]] = s1PaintVal;
        drawStage1();
      }
      return;
    }
    if (s1Timer === null) {
      const outHit = hitCell(ev, s1OutBox, 8);
      if (outHit && (outHit[0] !== s1Pos[0] || outHit[1] !== s1Pos[1])) {
        s1Pos = outHit;
        drawStage1();
      }
    }
  };
  const onS1Up = () => {
    s1PaintActive = false;
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  window.addEventListener('pointerup', onS1Up);

  s1ImgBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Play();
      s1ImgBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1ImgKey = btn.dataset.img ?? 'house';
      s1Grid = cloneGrid(IMG_PRESETS[s1ImgKey].grid);
      s1Pos = [...IMG_PRESETS[s1ImgKey].defPos];
      drawStage1();
    });
  });
  s1KerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s1KerBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1KerKey = btn.dataset.ker ?? 'sobelV';
      drawStage1();
    });
  });
  s1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Play();
      const act = btn.dataset.act;
      if (act === 'step') {
        const idx = (s1Pos[0] * 8 + s1Pos[1] + 1) % 64;
        s1Pos = [Math.floor(idx / 8), idx % 8];
      } else if (act === 'reset') {
        s1Grid = cloneGrid(IMG_PRESETS[s1ImgKey].grid);
        s1Pos = [...IMG_PRESETS[s1ImgKey].defPos];
      }
      drawStage1();
    });
  });
  btnCnn1Play.addEventListener('click', () => {
    if (s1Timer !== null) {
      stopS1Play();
      return;
    }
    if (prefersReducedMotion()) {
      const idx = (s1Pos[0] * 8 + s1Pos[1] + 1) % 64;
      s1Pos = [Math.floor(idx / 8), idx % 8];
      drawStage1();
      return;
    }
    btnCnn1Play.setAttribute('aria-pressed', 'true');
    btnCnn1Play.textContent = 'Pause';
    s1Timer = window.setInterval(() => {
      const idx = (s1Pos[0] * 8 + s1Pos[1] + 1) % 64;
      s1Pos = [Math.floor(idx / 8), idx % 8];
      drawStage1();
    }, 260);
  });

  // =========================================================================
  // Stage 02 — Zero Lies: Cross-Correlation (Conv2d) vs. 180° Flipped Conv
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-cnn-flip');
  const s2KerBtns = qa<HTMLButtonElement>('.cnn2-ker');
  const s2InpBtns = qa<HTMLButtonElement>('.cnn2-inp');
  const cnn2Readout = q<HTMLElement>('#cnn2-readout');
  const cnn2Eq = q<HTMLElement>('#cnn2-eq');

  const S2_KERNELS: Record<string, { label: string; K: number[][] }> = {
    asymL: {
      label: 'Asymmetric L-Kernel',
      K: [
        [3, 0, 0],
        [2, 0, 0],
        [1, 1, 1],
      ],
    },
    gauss: {
      label: 'Symmetric Gaussian Blur',
      K: [
        [1 / 16, 2 / 16, 1 / 16],
        [2 / 16, 4 / 16, 2 / 16],
        [1 / 16, 2 / 16, 1 / 16],
      ],
    },
  };

  function makeS2Input(kind: string): number[][] {
    const g = Array.from({ length: 7 }, () => new Array(7).fill(0));
    if (kind === 'impulse') {
      g[3][3] = 1;
    } else {
      // Upright L patch matching K_L at center (3, 3)
      g[2][2] = 1;
      g[3][2] = 1;
      g[4][2] = 1;
      g[4][3] = 1;
      g[4][4] = 1;
    }
    return g;
  }

  let s2KerKey = 'asymL';
  let s2InpKey = 'impulse';

  function drawMiniGrid(
    ctx: CanvasRenderingContext2D,
    grid: number[][],
    x: number,
    y: number,
    cell: number,
    tint: RGB,
    maxVal: number,
    title: string,
    showNums = true,
    highlightCenter = false,
    accentBorder?: RGB,
  ) {
    const H = grid.length;
    const W = grid[0].length;
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + (W * cell) / 2, y - 9);

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const val = grid[r][c];
        const t = maxVal > 1e-6 ? clamp(Math.abs(val) / maxVal, 0, 1) : 0;
        const fill = t > 1e-4 ? mixRgb(T.card, tint, 0.16 + 0.8 * t) : T.card;
        const cx = x + c * cell;
        const cy = y + r * cell;
        ctx.fillStyle = rgba(fill, 1);
        ctx.fillRect(cx, cy, cell, cell);
        ctx.strokeStyle = rgba(T.border, 0.55);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(cx, cy, cell, cell);

        if (showNums && Math.abs(val) > 1e-5 && cell >= 18) {
          ctx.fillStyle = lum(fill) > 135 ? '#181a1f' : '#f7f9fc';
          ctx.font = cell >= 26 ? '700 10.5px ui-monospace, SFMono-Regular, monospace' : '600 9px ui-monospace, SFMono-Regular, monospace';
          ctx.textAlign = 'center';
          const txt = maxVal < 1 ? val.toFixed(2).replace(/^0/, '') : fmtNum(val, 2);
          ctx.fillText(txt, cx + cell / 2, cy + cell / 2 + 3.2);
        }
      }
    }

    if (highlightCenter) {
      const cr = Math.floor(H / 2);
      const cc = Math.floor(W / 2);
      ctx.strokeStyle = rgba(T.amber, 0.95);
      ctx.lineWidth = 2.2;
      ctx.strokeRect(x + cc * cell + 1, y + cr * cell + 1, cell - 2, cell - 2);
    }
    if (accentBorder) {
      ctx.strokeStyle = rgba(accentBorder, 0.88);
      ctx.lineWidth = 1.8;
      ctx.strokeRect(x, y, W * cell, H * cell);
    }
  }

  function drawStage2() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 600;
    const cssH = stacked ? 745 : 378;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const kSpec = S2_KERNELS[s2KerKey];
    const K = kSpec.K;
    const Kf = flip180(K);
    const inp = makeS2Input(s2InpKey);
    const padInp = padGrid(inp, 1);
    const oCorr = convValid(padInp, K, 1);
    const oConv = convValid(padInp, Kf, 1);
    const diff = oCorr.map((row, i) => row.map((v, j) => Math.abs(v - oConv[i][j])));

    let maxO = 0;
    let maxD = 0;
    let l1 = 0;
    for (let i = 0; i < 7; i++) {
      for (let j = 0; j < 7; j++) {
        maxO = Math.max(maxO, Math.abs(oCorr[i][j]), Math.abs(oConv[i][j]));
        maxD = Math.max(maxD, diff[i][j]);
        l1 += diff[i][j];
      }
    }
    let kMax = 0;
    for (let u = 0; u < 3; u++) {
      for (let v = 0; v < 3; v++) kMax = Math.max(kMax, Math.abs(K[u][v]));
    }
    const identical = maxD < 1e-6;

    // Top summary row: Input 7x7 + K 3x3 + flip arrow + K_flip 3x3 + badge
    const hlCorr = activeHl === 'unflipped-corr';
    const hlConv = activeHl === 'flipped-conv';
    const topY = 30;
    if (stacked) {
      const iCell = 12;
      const kCell = 24;
      const totalTop = iCell * 7 + 20 + kCell * 3 + 38 + kCell * 3;
      const sx = Math.max(12, Math.floor((w - totalTop) / 2));
      drawMiniGrid(ctx, inp, sx, topY + 6, iCell, T.fg, 1, 'Input 7×7', false);
      const kx = sx + iCell * 7 + 20;
      const kfx = kx + kCell * 3 + 38;
      drawMiniGrid(ctx, K, kx, topY + 12, kCell, T.teal, kMax, 'K (unflipped)', true);
      ctx.fillStyle = rgba(hlConv ? T.blue : T.muted, 1);
      ctx.font = hlConv ? '800 13.5px system-ui, -apple-system, sans-serif' : '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('180°', kx + kCell * 3 + 19, topY + 42);
      ctx.fillText('→', kx + kCell * 3 + 19, topY + 58);
      drawMiniGrid(ctx, Kf, kfx, topY + 12, kCell, T.blue, kMax, 'K flipped', true);

      drawTextPill(
        ctx,
        identical ? 'IDENTICAL · max |O★ − O*| = 0.000' : `DIFFERS · max Δ = ${fmtNum(maxD, 2)} · L1 = ${fmtNum(l1, 2)}`,
        w / 2,
        topY + 98,
        rgba(identical ? T.teal : T.crimson, 0.16),
        rgba(identical ? T.teal : T.crimson, 1),
      );

      const mCell = Math.floor(Math.min((w - 84) / 7, 24));
      const mW = mCell * 7;
      const mx = Math.floor((w - mW) / 2);
      const y1 = 176;
      drawMiniGrid(ctx, oCorr, mx, y1, mCell, T.teal, maxO, 'O★ Cross-Correlation (Conv2d)', true, true, T.teal);
      const y2 = y1 + mW + 34;
      drawMiniGrid(ctx, oConv, mx, y2, mCell, T.blue, maxO, 'O* True Convolution (180° flip)', true, true, T.blue);
      const y3 = y2 + mW + 34;
      drawMiniGrid(ctx, diff, mx, y3, mCell, T.crimson, Math.max(maxD, 1e-6), '|O★ − O*| Difference Map', !identical, false, identical ? T.teal : T.crimson);

      if (hlCorr) {
        drawDimVeil(ctx, T, kfx - 2, topY + 10, kCell * 3 + 4, kCell * 3 + 4);
        drawDimVeil(ctx, T, mx - 2, y2 - 2, mW + 4, mW + 4);
        drawDimVeil(ctx, T, mx - 2, y3 - 2, mW + 4, mW + 4);
        drawSpotlightRect(ctx, T, kx, topY + 12, kCell * 3, kCell * 3, T.teal, 2);
        drawSpotlightRect(ctx, T, mx, y1, mW, mW, T.teal, 3);
      } else if (hlConv) {
        drawDimVeil(ctx, T, kx - 2, topY + 10, kCell * 3 + 4, kCell * 3 + 4);
        drawDimVeil(ctx, T, mx - 2, y1 - 2, mW + 4, mW + 4);
        drawDimVeil(ctx, T, mx - 2, y3 - 2, mW + 4, mW + 4);
        drawSpotlightRect(ctx, T, kfx, topY + 12, kCell * 3, kCell * 3, T.blue, 2);
        drawSpotlightRect(ctx, T, mx, y2, mW, mW, T.blue, 3);
      }
    } else {
      const iCell = 12;
      const kCell = 27;
      const topGap = 28;
      const topTotal = iCell * 7 + topGap + kCell * 3 + 56 + kCell * 3 + 22 + 165;
      const sx = Math.max(16, Math.floor((w - topTotal) / 2));

      drawMiniGrid(ctx, inp, sx, topY, iCell, T.fg, 1, s2InpKey === 'impulse' ? 'Input: Impulse' : 'Input: L-Patch', false);
      const kx = sx + iCell * 7 + topGap;
      drawMiniGrid(ctx, K, kx, topY + 2, kCell, T.teal, kMax, 'Kernel K (unflipped)', true);

      // 180 deg arrow
      const ax = kx + kCell * 3 + 28;
      ctx.fillStyle = rgba(hlConv ? T.blue : identical ? T.teal : T.crimson, 1);
      ctx.font = hlConv ? '800 12.5px system-ui, -apple-system, sans-serif' : '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('↻ 180°', ax, topY + 38);
      ctx.font = hlConv ? '700 16px system-ui, -apple-system, sans-serif' : '14px system-ui, -apple-system, sans-serif';
      ctx.fillText('→', ax, topY + 55);

      const kfx = kx + kCell * 3 + 56;
      drawMiniGrid(ctx, Kf, kfx, topY + 2, kCell, T.blue, kMax, 'K flipped (180°)', true);

      // Agreement badge
      const bx = kfx + kCell * 3 + 22;
      drawRoundedRect(ctx, bx, topY + 14, 165, 58, 8);
      ctx.fillStyle = rgba(identical ? T.teal : T.crimson, 0.14);
      ctx.fill();
      ctx.strokeStyle = rgba(identical ? T.teal : T.crimson, 0.6);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = rgba(identical ? T.teal : T.crimson, 1);
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(identical ? 'EXACT AGREEMENT' : '180° MISMATCH!', bx + 82.5, topY + 36);
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(
        identical ? 'max Δ = 0.000' : `max Δ = ${fmtNum(maxD, 2)} · L1 = ${fmtNum(l1, 2)}`,
        bx + 82.5,
        topY + 56,
      );

      // Bottom row: 3 side-by-side 7x7 heatmaps
      const gap = 22;
      const mCell = Math.floor(Math.min((w - 40 - gap * 2) / 21, 28));
      const mW = mCell * 7;
      const startX = Math.floor((w - (mW * 3 + gap * 2)) / 2);
      const my = 152;
      const xConv = startX + mW + gap;
      const xDiff = startX + (mW + gap) * 2;

      drawMiniGrid(ctx, oCorr, startX, my, mCell, T.teal, maxO, 'O★ Cross-Correlation (Conv2d)', true, true, T.teal);
      drawMiniGrid(ctx, oConv, xConv, my, mCell, T.blue, maxO, 'O* True Convolution (180° flip)', true, true, T.blue);
      drawMiniGrid(
        ctx,
        diff,
        xDiff,
        my,
        mCell,
        T.crimson,
        Math.max(maxD, 1e-6),
        '|O★ − O*| Difference Map',
        !identical,
        false,
        identical ? T.teal : T.crimson,
      );

      if (identical) {
        drawTextPill(
          ctx,
          'All 49 cells = 0',
          xDiff + mW / 2,
          my + mW / 2 - 10,
          rgba(T.teal, 0.2),
          rgba(T.teal, 1),
        );
      }

      if (hlCorr) {
        drawDimVeil(ctx, T, kfx - 2, topY, kCell * 3 + 4, kCell * 3 + 4);
        drawDimVeil(ctx, T, xConv - 2, my - 2, mW + 4, mW + 4);
        drawDimVeil(ctx, T, xDiff - 2, my - 2, mW + 4, mW + 4);
        drawSpotlightRect(ctx, T, kx, topY + 2, kCell * 3, kCell * 3, T.teal, 2);
        drawSpotlightRect(ctx, T, startX, my, mW, mW, T.teal, 3);
      } else if (hlConv) {
        drawDimVeil(ctx, T, kx - 2, topY, kCell * 3 + 4, kCell * 3 + 4);
        drawDimVeil(ctx, T, startX - 2, my - 2, mW + 4, mW + 4);
        drawDimVeil(ctx, T, xDiff - 2, my - 2, mW + 4, mW + 4);
        drawSpotlightRect(ctx, T, kfx, topY + 2, kCell * 3, kCell * 3, T.blue, 2);
        drawSpotlightRect(ctx, T, xConv, my, mW, mW, T.blue, 3);
      }

      // Caption note at bottom
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const note = identical
        ? 'K is 180°-symmetric — Conv2d and true convolution match at all 49 cells.'
        : s2InpKey === 'impulse'
          ? 'Center (3,3) outlined · Conv2d stamps rotated L; true conv stamps upright L.'
          : 'Center (3,3) outlined · Conv2d matches upright L directly (score 8 vs. 4).';
      ctx.fillText(note, w / 2, my + mW + 20);
    }

    cnn2Readout.textContent = `${kSpec.label} on ${s2InpKey === 'impulse' ? 'Single Impulse' : 'Upright L-Patch'} · Center (3,3): O★=${fmtNum(oCorr[3][3], 3)}, O*=${fmtNum(oConv[3][3], 3)} · max|O★−O*|=${fmtNum(maxD, 3)} · L1=${fmtNum(l1, 3)}`;
    cnn2Eq.innerHTML = renderInlineMath(
      identical
        ? `\\hl{flipped-conv}{blue}{K[-u,-v]} = \\hl{unflipped-corr}{teal}{K[u,v]} \\implies \\max_{i,j} |O_{\\star}[i,j] - O_*[i,j]| = 0.000`
        : `\\hl{unflipped-corr}{teal}{O_{\\star}[3,3]} = ${fmtNum(oCorr[3][3], 2)} \\;\\neq\\; \\hl{flipped-conv}{blue}{O_*[3,3]} = ${fmtNum(oConv[3][3], 2)}, \\qquad \\max|O_{\\star} - O_*| = ${fmtNum(maxD, 2)}`,
    );
  }

  s2KerBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2KerBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2KerKey = btn.dataset.ker ?? 'asymL';
      drawStage2();
    });
  });
  s2InpBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2InpBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2InpKey = btn.dataset.inp ?? 'impulse';
      drawStage2();
    });
  });

  // =========================================================================
  // Stage 03 — Stride, Padding, ReLU, Max-Pool & 2x(3x3) Receptive Field
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-cnn-stack');
  const s3StrideBtns = qa<HTMLButtonElement>('.cnn3-stride');
  const s3PadBtns = qa<HTMLButtonElement>('.cnn3-pad');
  const btnCnn3Relu = q<HTMLButtonElement>('#btn-cnn3-relu');
  const btnCnn3Pool = q<HTMLButtonElement>('#btn-cnn3-pool');
  const s3RfBtns = qa<HTMLButtonElement>('.cnn3-rf');
  const slCnn3N = q<HTMLInputElement>('#sl-cnn3-n');
  const valCnn3N = q<HTMLElement>('#val-cnn3-n');
  const cnn3Readout = q<HTMLElement>('#cnn3-readout');
  const cnn3Eq = q<HTMLElement>('#cnn3-eq');

  const s3State = {
    N: 8,
    stride: 1,
    pad: 1,
    relu: true,
    pool: true,
    rfFocus: 'all' as 'all' | 'l1' | 'l2',
  };

  function makePipelineInput(n: number): number[][] {
    const g = Array.from({ length: n }, () => new Array(n).fill(0));
    const mid = Math.floor(n / 2);
    for (let r = 1; r < n - 1; r++) {
      for (let c = 1; c < mid; c++) g[r][c] = 1;
      // Horizontal bright bar across right half
      if (r === mid || r === mid - 1) {
        for (let c = mid; c < n - 1; c++) g[r][c] = 1;
      }
    }
    return g;
  }

  function drawHeatmapBlock(
    ctx: CanvasRenderingContext2D,
    grid: number[][],
    cx: number,
    cy: number,
    maxPx: number,
    mode: 'gray' | 'signed' | 'relu',
    maxAbs: number,
    title: string,
    sub: string,
    padRing = 0,
    poolWinners?: Array<Array<[number, number]>>,
  ): { x: number; y: number; w: number; h: number } {
    const H = grid.length;
    const W = grid[0].length;
    const cell = Math.max(6, Math.floor(maxPx / Math.max(H, W)));
    const gw = W * cell;
    const gh = H * cell;
    const x0 = cx - gw / 2;
    const y0 = cy - gh / 2;

    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const val = grid[r][c];
        const isPad = padRing > 0 && (r < padRing || r >= H - padRing || c < padRing || c >= W - padRing);
        let fill: RGB;
        if (isPad) {
          fill = T.surface;
        } else if (mode === 'gray') {
          fill = T.dark
            ? mixRgb([24, 30, 40], [234, 239, 246], val)
            : mixRgb([36, 40, 48], [248, 246, 239], val);
        } else {
          const t = maxAbs > 1e-6 ? clamp(Math.abs(val) / maxAbs, 0, 1) : 0;
          fill = Math.abs(val) < 1e-6
            ? T.card
            : mixRgb(T.card, val > 0 ? T.teal : T.crimson, 0.16 + 0.8 * t);
        }
        ctx.fillStyle = rgba(fill, 1);
        ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);
        ctx.strokeStyle = isPad ? rgba(T.amber, 0.5) : rgba(T.border, 0.45);
        ctx.lineWidth = 0.6;
        ctx.strokeRect(x0 + c * cell, y0 + r * cell, cell, cell);
      }
    }

    if (padRing > 0) {
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = rgba(T.amber, 0.9);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0, y0, gw, gh);
      ctx.restore();
    }

    // Highlight max-pool winning cells
    if (poolWinners) {
      ctx.strokeStyle = rgba(T.amber, 0.92);
      ctx.lineWidth = 1.4;
      for (const row of poolWinners) {
        for (const [wr, wc] of row) {
          ctx.strokeRect(x0 + wc * cell + 0.8, y0 + wr * cell + 0.8, cell - 1.6, cell - 1.6);
        }
      }
    }

    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, y0 - 7);
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(sub, cx, y0 + gh + 14);
    return { x: x0, y: y0, w: gw, h: gh };
  }

  // Exact 2x(3x3) impulse path counts (outer product of [1,2,3,2,1])
  const RF_WEIGHTS = [
    [1, 2, 3, 2, 1],
    [2, 4, 6, 4, 2],
    [3, 6, 9, 6, 3],
    [2, 4, 6, 4, 2],
    [1, 2, 3, 2, 1],
  ];

  function drawStage3() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 600;
    const cssH = stacked ? 635 : 365;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { N, stride, pad, relu, pool, rfFocus } = s3State;
    const rawIn = makePipelineInput(N);
    const padded = padGrid(rawIn, pad);
    const sobelV = KERNELS.sobelV.weights;
    const convOut = convValid(padded, sobelV, stride);
    const actOut = relu ? convOut.map((row) => row.map((v) => Math.max(0, v))) : convOut;
    const Hout = actOut.length;
    const poolRes = pool ? maxPool2x2(actOut) : null;
    const Hpool = poolRes ? poolRes.out.length : Hout;

    let maxAbs = 0;
    for (const row of convOut) for (const v of row) maxAbs = Math.max(maxAbs, Math.abs(v));

    const padX = 16;
    const gap = stacked ? 26 : 20;
    const lBox = stacked
      ? { x: padX, y: 26, w: w - padX * 2, h: 256 }
      : { x: padX, y: 32, w: Math.floor((w - padX * 2 - gap) * 0.56), h: h - 50 };
    const rBox = stacked
      ? { x: padX, y: lBox.y + lBox.h + 32, w: w - padX * 2, h: 290 }
      : { x: lBox.x + lBox.w + gap, y: 32, w: w - (lBox.x + lBox.w + gap) - padX, h: h - 50 };

    // Panel frames
    for (const bx of [lBox, rBox]) {
      drawRoundedRect(ctx, bx.x, bx.y, bx.w, bx.h, 8);
      ctx.fillStyle = rgba(T.surface, 0.52);
      ctx.fill();
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Live Pipeline (k=3, s=${stride}, p=${pad})`, lBox.x, lBox.y - 10);
    ctx.fillText('Why Stack Two 3×3 Layers?', rBox.x, rBox.y - 10);

    // -----------------------------------------------------------------
    // LEFT PANEL: Live Spatial Pipeline
    // -----------------------------------------------------------------
    const stages = pool ? 3 : 2;
    const stepW = lBox.w / stages;
    const maxMapPx = Math.min(stepW * 0.78, lBox.h * 0.48, 122);
    const midY = lBox.y + lBox.h * 0.42;

    const hlPad = activeHl === 'pad-margin';
    const hlStack = activeHl === 'stacked-weights';
    const hlRf5 = activeHl === 'single-rf-5x5';

    const inRect = drawHeatmapBlock(
      ctx,
      padded,
      lBox.x + stepW * 0.5,
      midY,
      maxMapPx,
      'gray',
      1,
      pad ? 'Padded Input' : 'Input',
      pad ? `${N}×${N} (+p=${pad} → ${N + 2 * pad}²)` : `${N}×${N}`,
      pad,
    );

    // Arrow 1
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('→', lBox.x + stepW, midY + 5);

    drawHeatmapBlock(
      ctx,
      actOut,
      lBox.x + stepW * 1.5,
      midY,
      maxMapPx,
      relu ? 'relu' : 'signed',
      maxAbs,
      relu ? 'Conv + ReLU' : 'Conv (signed)',
      `${Hout}×${Hout}`,
      0,
      poolRes ? poolRes.winners : undefined,
    );

    if (poolRes) {
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.font = '700 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('→', lBox.x + stepW * 2, midY + 5);

      drawHeatmapBlock(
        ctx,
        poolRes.out,
        lBox.x + stepW * 2.5,
        midY,
        Math.max(48, maxMapPx * 0.76),
        relu ? 'relu' : 'signed',
        maxAbs,
        '2×2 Max-Pool',
        `${Hpool}×${Hpool}${Hout % 2 === 1 ? ' (edge drop)' : ''}`,
      );
    }

    // Weight-sharing comparison strip at bottom of Left Panel
    const denseParams = N * N * Hout * Hout;
    const stripY = lBox.y + lBox.h - 62;
    drawRoundedRect(ctx, lBox.x + 12, stripY, lBox.w - 24, 48, 6);
    ctx.fillStyle = rgba(T.card, 0.92);
    ctx.fill();
    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = rgba(T.teal, 1);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const cmpText = lBox.w < 360
      ? `3×3 shared: 9 wts  vs.  Dense: ${denseParams.toLocaleString()}`
      : `Shared 3×3: 9 wts  vs.  Dense (${N}²→${Hout}²): ${denseParams.toLocaleString()} wts`;
    ctx.fillText(cmpText, lBox.x + lBox.w / 2, stripY + 20);
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    const note = relu
      ? 'ReLU zeroes negatives; amber marks max-pool winners.'
      : 'Signed edges (teal +, crimson −). Toggle ReLU to clamp.';
    ctx.fillText(note, lBox.x + lBox.w / 2, stripY + 38);

    // -----------------------------------------------------------------
    // RIGHT PANEL: Two Stacked 3x3 Layers = 5x5 Receptive Field Pyramid
    // -----------------------------------------------------------------
    const rCx = rBox.x + rBox.w / 2;
    const l2Size = 24;
    const l2Y = rBox.y + 18;
    const l1Cell = 18;
    const l1W = l1Cell * 3;
    const l1Y = l2Y + 46;
    const inCell = 20;
    const inW = inCell * 5;
    const inY = l1Y + l1W + 24;

    // Connecting cone rays: Input(5x5) -> Layer 1(3x3) -> Layer 2(1x1)
    ctx.save();
    ctx.fillStyle = rgba(T.blue, rfFocus === 'l2' ? 0.05 : 0.14);
    ctx.beginPath();
    ctx.moveTo(rCx - inW / 2, inY);
    ctx.lineTo(rCx - l1W / 2, l1Y + l1W);
    ctx.lineTo(rCx + l1W / 2, l1Y + l1W);
    ctx.lineTo(rCx + inW / 2, inY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(T.blue, hlRf5 ? 0.98 : rfFocus === 'l2' ? 0.28 : 0.65);
    ctx.lineWidth = hlRf5 ? 2.4 : 1.3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(rCx - inW / 2, inY);
    ctx.lineTo(rCx - l1W / 2, l1Y + l1W);
    ctx.moveTo(rCx + inW / 2, inY);
    ctx.lineTo(rCx + l1W / 2, l1Y + l1W);
    ctx.stroke();

    ctx.fillStyle = rgba(T.amber, hlStack ? 0.3 : rfFocus === 'l1' ? 0.06 : 0.18);
    ctx.beginPath();
    ctx.moveTo(rCx - l1W / 2, l1Y);
    ctx.lineTo(rCx - l2Size / 2, l2Y + l2Size);
    ctx.lineTo(rCx + l2Size / 2, l2Y + l2Size);
    ctx.lineTo(rCx + l1W / 2, l1Y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = rgba(T.amber, hlStack ? 1 : rfFocus === 'l1' ? 0.3 : 0.72);
    ctx.lineWidth = hlStack ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(rCx - l1W / 2, l1Y);
    ctx.lineTo(rCx - l2Size / 2, l2Y + l2Size);
    ctx.moveTo(rCx + l1W / 2, l1Y);
    ctx.lineTo(rCx + l2Size / 2, l2Y + l2Size);
    ctx.stroke();
    ctx.restore();

    // Tier 1: Layer 2 output (1x1)
    ctx.fillStyle = rgba(T.teal, rfFocus === 'l1' ? 0.35 : 0.92);
    ctx.fillRect(rCx - l2Size / 2, l2Y, l2Size, l2Size);
    ctx.strokeStyle = rgba(T.fg, 0.7);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(rCx - l2Size / 2, l2Y, l2Size, l2Size);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('1×1', rCx, l2Y + 16.5);

    ctx.fillStyle = rgba(T.teal, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Layer 2 (+9 wts)', rCx + l2Size / 2 + 10, l2Y + 16);

    // Tier 2: Layer 1 (3x3)
    const l1X0 = rCx - l1W / 2;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = rgba(T.amber, rfFocus === 'l2' ? 0.25 : 0.72);
        ctx.fillRect(l1X0 + c * l1Cell, l1Y + r * l1Cell, l1Cell, l1Cell);
        ctx.strokeStyle = rgba(T.bg, 0.85);
        ctx.lineWidth = 1;
        ctx.strokeRect(l1X0 + c * l1Cell, l1Y + r * l1Cell, l1Cell, l1Cell);
      }
    }
    ctx.strokeStyle = rgba(T.amber, 1);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(l1X0, l1Y, l1W, l1W);

    ctx.fillStyle = rgba(T.amber, 1);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Layer 1 (3×3)', l1X0 + l1W + 8, l1Y + l1W * 0.44);
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.fillText('9 wts + ReLU', l1X0 + l1W + 8, l1Y + l1W * 0.44 + 14);

    // Tier 3: Input 5x5 footprint with path-count pyramid [1..9]
    const inX0 = rCx - inW / 2;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const wt = RF_WEIGHTS[r][c];
        const t = wt / 9;
        const fill = mixRgb(T.card, T.blue, rfFocus === 'all' ? 0.16 + 0.72 * t : 0.1 + 0.25 * t);
        ctx.fillStyle = rgba(fill, 1);
        ctx.fillRect(inX0 + c * inCell, inY + r * inCell, inCell, inCell);
        ctx.strokeStyle = rgba(T.border, 0.75);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(inX0 + c * inCell, inY + r * inCell, inCell, inCell);

        ctx.fillStyle = lum(fill) > 135 ? '#181a1f' : '#f7f9fc';
        ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(wt), inX0 + c * inCell + inCell / 2, inY + r * inCell + inCell / 2 + 3.2);
      }
    }
    ctx.strokeStyle = rgba(T.blue, 0.95);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(inX0, inY, inW, inW);

    // 18 vs 25 comparison pill at bottom of Right Panel
    const badgeY = rBox.y + rBox.h - 32;
    const badgeText = '18 wts (2×3²) vs. 25 (5²)  −28%';
    const badgeFont = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.font = badgeFont;
    const badgeW = ctx.measureText(badgeText).width + 16;
    drawTextPill(
      ctx,
      badgeText,
      rCx,
      badgeY,
      rgba(T.teal, 0.16),
      rgba(T.teal, 1),
      'center',
      badgeFont,
    );

    // KaTeX hover-highlight spotlight for Stage 03
    if (hlPad) {
      drawDimVeil(ctx, T, rBox.x + 1, rBox.y + 1, rBox.w - 2, rBox.h - 2);
      drawSpotlightRect(ctx, T, inRect.x, inRect.y, inRect.w, inRect.h, T.amber, 2);
      if (pad === 0) {
        drawTextPill(
          ctx,
          'p = 0 (no border frame)',
          inRect.x + inRect.w / 2,
          inRect.y + inRect.h + 20,
          rgba(T.amber, 0.2),
          rgba(T.amber, 1),
          'center',
          '700 10px ui-monospace, SFMono-Regular, monospace',
        );
      }
    } else if (hlStack) {
      drawDimVeil(ctx, T, lBox.x + 1, lBox.y + 1, lBox.w - 2, lBox.h - 2);
      drawSpotlightRect(ctx, T, rCx - l2Size / 2, l2Y, l2Size, l2Size, T.teal, 2);
      drawSpotlightRect(ctx, T, l1X0, l1Y, l1W, l1W, T.amber, 2);
      drawSpotlightRect(ctx, T, rCx - badgeW / 2, badgeY - 1, badgeW, 22, T.teal, 6);
    } else if (hlRf5) {
      drawDimVeil(ctx, T, lBox.x + 1, lBox.y + 1, lBox.w - 2, lBox.h - 2);
      drawSpotlightRect(ctx, T, inX0, inY, inW, inW, T.blue, 2);
    }

    valCnn3N.textContent = `${N} × ${N}`;
    cnn3Readout.textContent = `Input ${N}×${N} (p=${pad}, s=${stride}) → Conv ${Hout}×${Hout}${relu ? ' → ReLU' : ''}${pool ? ` → Pool ${Hpool}×${Hpool}` : ''} · 2×(3×3)=18 wts vs. 1×(5×5)=25 wts (−28%)`;
    cnn3Eq.innerHTML = renderInlineMath(
      `H_{\\mathrm{out}} = \\left\\lfloor \\frac{${N} + \\hl{pad-margin}{amber}{2(${pad})} - 3}{${stride}} \\right\\rfloor + 1 = ${Hout}` +
        (pool ? `, \\qquad H_{\\mathrm{pool}} = \\left\\lfloor \\frac{${Hout}}{2} \\right\\rfloor = ${Hpool}` : '') +
        `, \\qquad \\hl{stacked-weights}{teal}{9 + 9 = 18} < \\hl{single-rf-5x5}{blue}{25}`,
    );
  }

  s3StrideBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3StrideBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.stride = Number(btn.dataset.stride);
      drawStage3();
    });
  });
  s3PadBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3PadBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.pad = Number(btn.dataset.pad);
      drawStage3();
    });
  });
  btnCnn3Relu.addEventListener('click', () => {
    s3State.relu = !s3State.relu;
    btnCnn3Relu.setAttribute('aria-pressed', s3State.relu ? 'true' : 'false');
    btnCnn3Relu.textContent = s3State.relu ? 'ReLU: On' : 'ReLU: Off';
    drawStage3();
  });
  btnCnn3Pool.addEventListener('click', () => {
    s3State.pool = !s3State.pool;
    btnCnn3Pool.setAttribute('aria-pressed', s3State.pool ? 'true' : 'false');
    btnCnn3Pool.textContent = s3State.pool ? '2×2 Max-Pool: On' : '2×2 Max-Pool: Off';
    drawStage3();
  });
  s3RfBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3RfBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.rfFocus = (btn.dataset.rf as 'all' | 'l1' | 'l2') ?? 'all';
      drawStage3();
    });
  });
  slCnn3N.addEventListener('input', () => {
    s3State.N = Number(slCnn3N.value);
    drawStage3();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-cnn1-pos').style.background = rgba(T.teal, 0.9);
    q('#sw-cnn1-neg').style.background = rgba(T.crimson, 0.9);
    q('#sw-cnn1-box').style.background = rgba(T.amber, 0.95);
    q('#sw-cnn2-corr').style.background = rgba(T.teal, 0.92);
    q('#sw-cnn2-conv').style.background = rgba(T.blue, 0.92);
    q('#sw-cnn2-diff').style.background = rgba(T.crimson, 0.92);
    q('#sw-cnn3-in').style.background = rgba(T.blue, 0.85);
    q('#sw-cnn3-l1').style.background = rgba(T.amber, 0.9);
    q('#sw-cnn3-l2').style.background = rgba(T.teal, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawStage1();
    drawStage2();
    drawStage3();
  }

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });

  redrawAll();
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
    stopS1Play();
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    window.removeEventListener('pointerup', onS1Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
