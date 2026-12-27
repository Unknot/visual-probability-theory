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

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'syndrome-vector': {
    label: 'Parity Syndrome Fingerprint',
    tip: 'Each bit flip lights up a unique pattern of odd circles, letting $\\mathbf{z} = H\\mathbf{r} \\bmod 2$ pinpoint the error without knowing the sent message.',
    color: 'crimson',
  },
  'min-distance': {
    label: 'Minimum Codeword Distance',
    tip: 'Valid codewords differ in at least 3 bits, guaranteeing unique single-flip repair—but 2 flips land closer to a decoy codeword and miscorrect.',
    color: 'gold',
  },
  'bsc-mutual-info': {
    label: 'Surviving Mutual Information',
    tip: 'Bits of $X$ that survive the noisy pipe on each use; biasing $p_1$ away from $0.5$ shrinks $H(Y)$ and pulls it below capacity.',
    color: 'teal',
  },
  'noise-entropy': {
    label: 'Binary Noise Entropy',
    tip: 'Uncertainty per bit injected by random flips regardless of input; even at $f = 0.10$, noise erases nearly half a bit every tick.',
    color: 'amber',
  },
  'bsc-capacity': {
    label: 'Shannon Channel Capacity',
    tip: 'Hard speed limit achieved at fair input $p_1 = 0.50$; no code with rate $R > C_{\\mathrm{BSC}}(f)$ can achieve vanishing error.',
    color: 'blue',
  },
  'kl-mutual-info': {
    label: 'KL Gap From Independence',
    tip: 'Bits of extra surprise from treating $P_{XY}$ as independent; equals zero if and only if $X \\perp\\!\\!\\!\\perp Y$, catching nonlinear links like XOR.',
    color: 'teal',
  },
  'pmi-surprise': {
    label: 'Pointwise Mutual Information',
    tip: 'Per-cell log-ratio $\\log_2[p(x,y)/(p(x)p(y))]$: negative cells ($p < p_x p_y$) repel, positive cells attract, yet their weighted average is always $\\ge 0$.',
    color: 'crimson',
  },
};

const S1_HL_KEYS = new Set(['syndrome-vector', 'min-distance']);
const S2_HL_KEYS = new Set(['bsc-mutual-info', 'noise-entropy', 'bsc-capacity']);
const S3_HL_KEYS = new Set(['kl-mutual-info', 'pmi-surprise']);

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function binaryEntropy(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  borderColor?: string,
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'nc-q1':
    'Hamming (7,4) has minimum distance $d_{\\min} = 3$, so it corrects at most 1 flip per block. Flipping both $s_1$ and $s_2$ yields syndrome $(1,0,1) \\oplus (1,1,0) = (0,1,1)$, which matches $s_4$; flipping $s_4$ turns 2 errors into 3 bit errors.',
  'nc-q2':
    'Channel capacity $C_{\\mathrm{BSC}}(f) = 1 - H_2(f) = 0.531$ bits/use is the maximum achieved at uniform input $p_1 = 0.50$. Biasing the source to $p_1 = 0.15$ keeps the noise penalty $H_2(0.10) = 0.469$ fixed while shrinking $H(Y)$ to $0.760$, dropping $I(X; Y)$ to $0.291$ bits/use.',
  'nc-q3':
    'Because mutual information is $D_{\\mathrm{KL}}(P_{XY} \\parallel P_X P_Y)$, it is always nonnegative and catches nonlinear structure completely invisible to Pearson $r$. In the diamond table ($|X| + |Y| = 1$), $H(X) = H(Y) = 1.500$ and $H(X, Y) = 2.000$, giving $I(X; Y) = 1.000$ full bit even though $r = 0.000$.',
};

// Hamming (7,4) parity-check matrix rows (A, B, C) over [s1, s2, s3, s4, t1, t2, t3]
const HAM_H: number[][] = [
  [1, 1, 1, 0, 1, 0, 0], // Circle A: s1 + s2 + s3 + t1
  [0, 1, 1, 1, 0, 1, 0], // Circle B: s2 + s3 + s4 + t2
  [1, 0, 1, 1, 0, 0, 1], // Circle C: s1 + s3 + s4 + t3
];
const BIT_NAMES = ['s1', 's2', 's3', 's4', 't1', 't2', 't3'];
const BIT_SUBS = ['s₁', 's₂', 's₃', 's₄', 't₁', 't₂', 't₃'];

function encodeHamming(data: number[]): number[] {
  const [s1, s2, s3, s4] = data;
  return [
    s1,
    s2,
    s3,
    s4,
    (s1 + s2 + s3) & 1,
    (s2 + s3 + s4) & 1,
    (s1 + s3 + s4) & 1,
  ];
}

function syndromeOf(word: number[]): [number, number, number] {
  const z: [number, number, number] = [0, 0, 0];
  for (let r = 0; r < 3; r++) {
    let s = 0;
    for (let c = 0; c < 7; c++) s += HAM_H[r][c] * word[c];
    z[r] = s & 1;
  }
  return z;
}

function findSyndromeIndex(z: [number, number, number]): number {
  if (z[0] === 0 && z[1] === 0 && z[2] === 0) return -1;
  for (let c = 0; c < 7; c++) {
    if (HAM_H[0][c] === z[0] && HAM_H[1][c] === z[1] && HAM_H[2][c] === z[2]) return c;
  }
  return -1;
}

function hammingBlockErr(f: number): number {
  return 1 - Math.pow(1 - f, 7) - 7 * f * Math.pow(1 - f, 6);
}

interface JointStats {
  px: number[];
  py: number[];
  hx: number;
  hy: number;
  hxy: number;
  hxGivenY: number;
  hyGivenX: number;
  mi: number;
  kl: number;
  r: number;
}

function computeJointStats(mat: number[][], vals: number[]): JointStats {
  const n = mat.length;
  let total = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) total += mat[i][j];
  const P = mat.map((row) => row.map((v) => (total > 0 ? v / total : 1 / (n * n))));
  const px = new Array(n).fill(0);
  const py = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      px[i] += P[i][j];
      py[j] += P[i][j];
    }
  }
  let hx = 0;
  let hy = 0;
  let hxy = 0;
  let kl = 0;
  for (let i = 0; i < n; i++) {
    if (px[i] > 1e-12) hx -= px[i] * Math.log2(px[i]);
    if (py[i] > 1e-12) hy -= py[i] * Math.log2(py[i]);
    for (let j = 0; j < n; j++) {
      const pij = P[i][j];
      if (pij > 1e-12) {
        hxy -= pij * Math.log2(pij);
        const qij = px[i] * py[j];
        if (qij > 1e-12) kl += pij * Math.log2(pij / qij);
      }
    }
  }
  const mi = Math.max(0, hx + hy - hxy);
  const hxGivenY = Math.max(0, hxy - hy);
  const hyGivenX = Math.max(0, hxy - hx);

  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += px[i] * vals[i];
    my += py[i] * vals[i];
  }
  let vx = 0;
  let vy = 0;
  let cov = 0;
  for (let i = 0; i < n; i++) {
    vx += px[i] * (vals[i] - mx) ** 2;
    vy += py[i] * (vals[i] - my) ** 2;
    for (let j = 0; j < n; j++) {
      cov += P[i][j] * (vals[i] - mx) * (vals[j] - my);
    }
  }
  const r = vx * vy > 1e-12 ? cov / Math.sqrt(vx * vy) : 0;
  return { px, py, hx, hy, hxy, hxGivenY, hyGivenX, mi, kl: Math.max(0, kl), r };
}

function circleOverlapOffset(r1: number, r2: number, targetArea: number): number {
  const minA = 0;
  const maxA = Math.PI * Math.min(r1, r2) ** 2;
  const A = clamp(targetArea, minA, maxA);
  if (A <= 1e-3) return r1 + r2 + 10;
  if (A >= maxA - 1e-3) return Math.abs(r1 - r2);
  let lo = Math.abs(r1 - r2);
  let hi = r1 + r2;
  for (let iter = 0; iter < 32; iter++) {
    const d = 0.5 * (lo + hi);
    const a1 = clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1);
    const a2 = clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1);
    const part1 = r1 * r1 * Math.acos(a1);
    const part2 = r2 * r2 * Math.acos(a2);
    const part3 = 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)));
    const area = part1 + part2 - part3;
    if (area > A) lo = d;
    else hi = d;
  }
  return 0.5 * (lo + hi);
}

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  let activeHl: string | null = null;

  // =========================================================================
  // Stage 01 — MacKay's 3-Circle Hamming (7,4) Venn Parity-Check Machine
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-nc-hamming');
  const nc1ModeBtns = qa<HTMLButtonElement>('.nc1-mode');
  const nc1ActBtns = qa<HTMLButtonElement>('.nc1-act');
  const nc1Readout = q<HTMLElement>('#nc1-readout');
  const nc1Eq = q<HTMLElement>('#nc1-eq');

  const MESSAGES = [
    [1, 0, 1, 1],
    [0, 1, 0, 1],
    [1, 1, 0, 0],
    [0, 0, 1, 1],
    [1, 0, 0, 1],
  ];
  let msgIdx = 0;
  let dataBits = [...MESSAGES[0]];
  let flips = [1, 0, 0, 0, 0, 0, 0]; // start on classic s1 single-bit flip!
  let s1Mode: 'flip' | 'edit' = 'flip';
  let s1HitZones: Array<{ x: number; y: number; r: number; idx: number }> = [];
  let s1HoverIdx = -1;

  function drawHamming() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 595 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const tx = encodeHamming(dataBits);
    const rx = tx.map((b, i) => b ^ flips[i]);
    const z = syndromeOf(rx);
    const fixIdx = findSyndromeIndex(z);
    const repaired = [...rx];
    if (fixIdx >= 0) repaired[fixIdx] ^= 1;
    const flipCount = flips.reduce((a, b) => a + b, 0);
    const postErrs = repaired.reduce((acc, b, i) => acc + (b !== tx[i] ? 1 : 0), 0);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 34 : 28;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 278 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.51), h: h - 54 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 238 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 54 };

    // Panel frames
    for (const bx of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.52);
      ctx.fillRect(bx.x, bx.y, bx.w, bx.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx.x, bx.y, bx.w, bx.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const modePrompt = s1Mode === 'flip' ? 'Click any bit to flip across channel' : 'Click s₁–s₄ to edit source message';
    ctx.fillText(modePrompt, lBox.x, lBox.y - 10);
    ctx.fillText('Syndrome Ledger & Repair Pipeline', rBox.x, rBox.y - 10);

    // Venn geometry (3 overlapping circles A, B, C)
    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h * 0.50;
    const circR = clamp(Math.min(lBox.w, lBox.h) * 0.255, 56, 82);
    const sep = circR * 0.62;
    const circles: Array<{ name: string; x: number; y: number; baseCol: RGB; violated: boolean; lblX: number; lblY: number }> = [
      {
        name: 'A',
        x: cx - sep * 0.88,
        y: cy - sep * 0.52,
        baseCol: T.teal,
        violated: z[0] === 1,
        lblX: cx - sep * 0.88 - circR * 0.72,
        lblY: cy - sep * 0.52 - circR * 0.72,
      },
      {
        name: 'B',
        x: cx + sep * 0.88,
        y: cy - sep * 0.52,
        baseCol: T.blue,
        violated: z[1] === 1,
        lblX: cx + sep * 0.88 + circR * 0.72,
        lblY: cy - sep * 0.52 - circR * 0.72,
      },
      {
        name: 'C',
        x: cx,
        y: cy + sep * 0.86,
        baseCol: T.purple,
        violated: z[2] === 1,
        lblX: cx,
        lblY: cy + sep * 0.86 + circR + 13,
      },
    ];

    const s1HlActive = activeHl !== null && S1_HL_KEYS.has(activeHl);
    const hlSyndrome = activeHl === 'syndrome-vector';
    const hlMinDist = activeHl === 'min-distance';

    // Fill circles softly
    for (const c of circles) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, circR, 0, Math.PI * 2);
      if (hlSyndrome && c.violated) {
        ctx.fillStyle = rgba(T.crimson, T.dark ? 0.30 : 0.22);
      } else if (s1HlActive && !c.violated) {
        ctx.fillStyle = rgba(c.baseCol, T.dark ? 0.06 : 0.04);
      } else {
        ctx.fillStyle = c.violated ? rgba(T.crimson, T.dark ? 0.20 : 0.14) : rgba(c.baseCol, T.dark ? 0.10 : 0.08);
      }
      ctx.fill();
    }

    // Stroke circles cleanly (glow crimson if violated)
    for (const c of circles) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, circR, 0, Math.PI * 2);
      if (c.violated) {
        if (hlSyndrome) {
          ctx.strokeStyle = rgba(T.crimson, T.dark ? 0.38 : 0.28);
          ctx.lineWidth = 9.5;
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.crimson, hlMinDist ? 0.55 : 0.96);
        ctx.lineWidth = hlSyndrome ? 4.0 : 3.0;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = rgba(c.baseCol, s1HlActive ? 0.35 : 0.72);
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
      }
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = c.violated
        ? rgba(T.crimson, hlMinDist ? 0.58 : 0.98)
        : rgba(c.baseCol, s1HlActive ? 0.45 : 0.95);
      ctx.fillText(c.violated ? `${c.name} (ODD!)` : `${c.name} (even)`, c.lblX, c.lblY);
    }

    // Compute exact positions for all 7 Venn regions
    const pts: Array<{ x: number; y: number; isData: boolean }> = [
      // s1: A ∩ C \ B
      { x: cx - sep * 0.62, y: cy + sep * 0.28, isData: true },
      // s2: A ∩ B \ C
      { x: cx, y: cy - sep * 0.80, isData: true },
      // s3: A ∩ B ∩ C (center)
      { x: cx, y: cy - sep * 0.02, isData: true },
      // s4: B ∩ C \ A
      { x: cx + sep * 0.62, y: cy + sep * 0.28, isData: true },
      // t1: A only
      { x: cx - sep * 1.48, y: cy - sep * 0.72, isData: false },
      // t2: B only
      { x: cx + sep * 1.48, y: cy - sep * 0.72, isData: false },
      // t3: C only
      { x: cx, y: cy + sep * 1.44, isData: false },
    ];

    s1HitZones = [];
    const badgeR = clamp(circR * 0.22, 14.5, 19);
    for (let i = 0; i < 7; i++) {
      const p = pts[i];
      const isFlipped = flips[i] === 1;
      const isTarget = fixIdx === i;
      const isHovered = s1HoverIdx === i;
      s1HitZones.push({ x: p.x, y: p.y, r: badgeR + 6, idx: i });

      // Decoder target reticle
      if (isTarget) {
        ctx.save();
        if (hlMinDist) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, badgeR + 10, 0, Math.PI * 2);
          ctx.fillStyle = rgba(T.gold, T.dark ? 0.22 : 0.18);
          ctx.fill();
          ctx.strokeStyle = rgba(T.gold, T.dark ? 0.48 : 0.36);
          ctx.lineWidth = 8;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, badgeR + 7, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(T.gold, hlSyndrome ? 0.45 : 0.98);
        ctx.lineWidth = hlMinDist ? 3.4 : 2.4;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.restore();
      }

      if (hlSyndrome && isFlipped) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, badgeR + 8, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.crimson, T.dark ? 0.24 : 0.18);
        ctx.fill();
        ctx.restore();
      }

      // Badge fill & border
      const dimBadge = s1HlActive && !(hlSyndrome && isFlipped) && !(hlMinDist && isTarget);
      ctx.save();
      if (dimBadge) ctx.globalAlpha = 0.58;
      const fillCol = isFlipped
        ? rgba(T.crimson, T.dark ? 0.90 : 0.88)
        : p.isData
          ? rgba(T.teal, T.dark ? 0.28 : 0.18)
          : rgba(T.card, 0.96);
      const strokeCol = isFlipped
        ? rgba(T.crimson, 1)
        : isHovered
          ? rgba(T.fg, 0.95)
          : p.isData
            ? rgba(T.teal, 0.95)
            : rgba(T.muted, 0.8);

      if (p.isData) {
        drawRoundedRect(ctx, p.x - badgeR, p.y - badgeR, badgeR * 2, badgeR * 2, 7);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, badgeR - 1, 0, Math.PI * 2);
      }
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = isHovered || isFlipped ? 2.5 : 1.7;
      ctx.stroke();

      // Bit value & compact subscript label
      ctx.textAlign = 'center';
      ctx.fillStyle = isFlipped ? '#ffffff' : rgba(T.fg, 0.98);
      ctx.font = '700 13.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(String(rx[i]), p.x, p.y + 3);
      ctx.font = '600 9px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isFlipped ? 'rgba(255,255,255,0.92)' : rgba(T.muted, 1);
      ctx.fillText(BIT_SUBS[i], p.x, p.y + 13);
      ctx.restore();
    }

    // Small status pill inside top-left of Venn
    drawTextPill(
      ctx,
      [{ text: `Syndrome z = (${z.join(', ')})`, color: fixIdx >= 0 ? rgba(T.crimson, 0.98) : rgba(T.teal, 0.98) }],
      lBox.x + 8,
      lBox.y + 8,
      hlSyndrome ? rgba(T.crimson, T.dark ? 0.24 : 0.14) : rgba(T.bg, 0.88),
      hlSyndrome ? rgba(T.crimson, 0.98) : rgba(T.border, 0.8),
    );

    // Right panel: Status banner, 3 parity-check rows, 7-bit pipeline table
    const rx0 = rBox.x + 14;
    const rw0 = rBox.w - 28;
    const bannerColor = flipCount === 0 ? T.teal : flipCount === 1 ? T.gold : T.crimson;
    const bannerText =
      flipCount === 0
        ? 'CLEAN — 0 flips, all circles even'
        : flipCount === 1
          ? `REPAIRABLE — 1 flip pinpoints ${BIT_SUBS[fixIdx]}`
          : postErrs === 0
            ? 'CLEAN — even parity'
            : rw0 < 300
              ? `MISCORRECTED! ${flipCount} flips → ${BIT_SUBS[fixIdx]} (${postErrs} err)`
              : `MISCORRECTED! ${flipCount} flips → flip ${BIT_SUBS[fixIdx]} (${postErrs} errs)`;

    drawRoundedRect(ctx, rx0, rBox.y + 12, rw0, 30, 6);
    if (hlMinDist) {
      ctx.save();
      ctx.strokeStyle = rgba(T.gold, T.dark ? 0.45 : 0.35);
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = rgba(bannerColor, hlMinDist ? (T.dark ? 0.30 : 0.22) : (T.dark ? 0.22 : 0.14));
    ctx.fill();
    ctx.strokeStyle = hlMinDist ? rgba(T.gold, 0.98) : rgba(bannerColor, 0.88);
    ctx.lineWidth = hlMinDist ? 2.4 : 1.4;
    ctx.stroke();
    ctx.fillStyle = flipCount === 1 && !T.dark ? rgba([145, 96, 0], 1) : rgba(bannerColor, 1);
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(bannerText, rBox.x + rBox.w / 2, rBox.y + 31);

    // 3 parity-check rows
    const eqDefs = [
      { label: 'Circle A', idx: [0, 1, 2, 4], col: T.teal, val: z[0] },
      { label: 'Circle B', idx: [1, 2, 3, 5], col: T.blue, val: z[1] },
      { label: 'Circle C', idx: [0, 2, 3, 6], col: T.purple, val: z[2] },
    ];
    let curY = rBox.y + 56;
    for (const eq of eqDefs) {
      const expr = eq.idx.map((k) => `${BIT_SUBS[k]}(${rx[k]})`).join('⊕');
      const sum = eq.idx.reduce((a, k) => a + rx[k], 0);
      ctx.save();
      if (hlMinDist || (hlSyndrome && !eq.val)) ctx.globalAlpha = 0.48;
      ctx.fillStyle = eq.val
        ? rgba(T.crimson, hlSyndrome ? (T.dark ? 0.30 : 0.18) : (T.dark ? 0.18 : 0.10))
        : rgba(eq.col, T.dark ? 0.10 : 0.06);
      ctx.fillRect(rx0, curY, rw0, 24);
      ctx.strokeStyle = eq.val ? rgba(T.crimson, hlSyndrome ? 1 : 0.7) : rgba(T.border, 0.65);
      ctx.lineWidth = hlSyndrome && eq.val ? 2.2 : 1;
      ctx.strokeRect(rx0, curY, rw0, 24);

      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = eq.val ? rgba(T.crimson, 1) : rgba(eq.col, 1);
      ctx.fillText(eq.label, rx0 + 7, curY + 15.5);

      ctx.fillStyle = rgba(T.fg, 0.9);
      if (rw0 >= 255) {
        ctx.fillText(expr, rx0 + 66, curY + 15.5);
      } else {
        ctx.fillText(`sum=${sum}`, rx0 + 66, curY + 15.5);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = eq.val ? rgba(T.crimson, 1) : rgba(T.teal, 1);
      ctx.fillText(eq.val ? `z=${eq.val} ODD` : `z=${eq.val} ok`, rx0 + rw0 - 7, curY + 15.5);
      ctx.restore();
      curY += 29;
    }

    // 7-bit pipeline table: Sent / Flip / Recv / Fixed
    curY += 10;
    const labelW = 48;
    const cellW = Math.floor((rw0 - labelW) / 7);
    const gx0 = rx0 + labelW;

    ctx.font = '700 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i < 4 ? rgba(T.teal, 0.95) : rgba(T.muted, 0.95);
      ctx.fillText(BIT_SUBS[i], gx0 + i * cellW + cellW / 2, curY + 8);
    }
    curY += 14;

    const pipeRows: Array<{ label: string; arr: number[]; mode: 'tx' | 'flip' | 'rx' | 'fix' }> = [
      { label: 'Sent', arr: tx, mode: 'tx' },
      { label: 'Recv', arr: rx, mode: 'rx' },
      { label: 'Fixed', arr: repaired, mode: 'fix' },
    ];
    for (const row of pipeRows) {
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.fillText(row.label, rx0, curY + 14);
      for (let i = 0; i < 7; i++) {
        const cxCell = gx0 + i * cellW;
        const badRx = row.mode === 'rx' && rx[i] !== tx[i];
        const badFix = row.mode === 'fix' && repaired[i] !== tx[i];
        const targeted = row.mode === 'fix' && i === fixIdx;
        if (hlMinDist && targeted) {
          ctx.save();
          ctx.strokeStyle = rgba(T.gold, T.dark ? 0.48 : 0.36);
          ctx.lineWidth = 6;
          ctx.strokeRect(cxCell + 1.5, curY, cellW - 3, 20);
          ctx.restore();
        }
        ctx.fillStyle = badRx || badFix
          ? rgba(T.crimson, hlSyndrome && badRx ? (T.dark ? 0.48 : 0.32) : (T.dark ? 0.35 : 0.22))
          : targeted
            ? rgba(T.teal, hlMinDist ? (T.dark ? 0.40 : 0.28) : (T.dark ? 0.28 : 0.18))
            : rgba(T.card, 0.85);
        ctx.fillRect(cxCell + 1.5, curY, cellW - 3, 20);
        ctx.strokeStyle = targeted
          ? rgba(T.gold, 0.98)
          : badRx || badFix
            ? rgba(T.crimson, hlSyndrome && badRx ? 1 : 0.8)
            : rgba(T.border, 0.7);
        ctx.lineWidth = (hlMinDist && targeted) || (hlSyndrome && badRx) ? 2.4 : targeted ? 1.8 : 1;
        ctx.strokeRect(cxCell + 1.5, curY, cellW - 3, 20);

        ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = badRx || badFix ? rgba(T.crimson, 1) : rgba(T.fg, 0.95);
        ctx.fillText(String(row.arr[i]), cxCell + cellW / 2, curY + 14);
      }
      curY += 25;
    }

    // Mini block error note at bottom of right panel
    const fDemo = 0.05;
    const pUnc = 1 - Math.pow(1 - fDemo, 4);
    const pHam = hammingBlockErr(fDemo);
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText(
      rw0 < 300
        ? `f=0.05 block err: bare ${(pUnc * 100).toFixed(1)}% · Ham(7,4) ${(pHam * 100).toFixed(1)}%`
        : `At f = 0.05: bare 4-bit block err = ${(pUnc * 100).toFixed(1)}% · Hamming (7,4) = ${(pHam * 100).toFixed(1)}%`,
      rx0,
      rBox.y + rBox.h - 10,
    );

    const fixLabel = fixIdx >= 0 ? BIT_NAMES[fixIdx] : 'none';
    nc1Readout.textContent = `msg=${dataBits.join('')} · tx=${tx.join('')} · flips=${flipCount} · z=(${z.join(',')})→${fixLabel} · post-repair errors=${postErrs}`;
    const statusLatex =
      flipCount === 0
        ? '\\text{valid codeword}'
        : postErrs === 0
          ? `\\text{repair } ${BIT_NAMES[fixIdx]} \\Rightarrow 0 \\text{ errors}`
          : `\\text{miscorrected } ${BIT_NAMES[fixIdx]} \\Rightarrow ${postErrs} \\text{ errors!}`;
    nc1Eq.innerHTML = renderInlineMath(
      `\\hl{syndrome-vector}{crimson}{\\mathbf{z}} = H\\mathbf{r}\\bmod 2 = (${z.join(',\\,')}), \\qquad ${statusLatex}`,
    );
  }

  const getHammingHit = (ev: PointerEvent): number => {
    const rect = s1Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (const hz of s1HitZones) {
      if (Math.hypot(px - hz.x, py - hz.y) <= hz.r) return hz.idx;
    }
    return -1;
  };

  const onS1Down = (ev: PointerEvent) => {
    const idx = getHammingHit(ev);
    if (idx < 0) return;
    if (s1Mode === 'edit') {
      if (idx < 4) dataBits[idx] ^= 1;
      else flips[idx] ^= 1;
    } else {
      flips[idx] ^= 1;
    }
    drawHamming();
  };
  const onS1Move = (ev: PointerEvent) => {
    const idx = getHammingHit(ev);
    if (idx !== s1HoverIdx) {
      s1HoverIdx = idx;
      s1Canvas.style.cursor = idx >= 0 ? 'pointer' : 'default';
      drawHamming();
    }
  };
  const onS1Leave = () => {
    if (s1HoverIdx !== -1) {
      s1HoverIdx = -1;
      drawHamming();
    }
  };
  s1Canvas.addEventListener('pointerdown', onS1Down);
  s1Canvas.addEventListener('pointermove', onS1Move);
  s1Canvas.addEventListener('pointerleave', onS1Leave);

  nc1ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      nc1ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1Mode = (btn.dataset.mode as 'flip' | 'edit') ?? 'flip';
      drawHamming();
    });
  });
  nc1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'flip1') {
        flips = [1, 0, 0, 0, 0, 0, 0];
      } else if (act === 'flip2') {
        flips = [1, 1, 0, 0, 0, 0, 0];
      } else if (act === 'repair') {
        const rx = encodeHamming(dataBits).map((b, i) => b ^ flips[i]);
        const idx = findSyndromeIndex(syndromeOf(rx));
        if (idx >= 0) flips[idx] ^= 1;
      } else if (act === 'newmsg') {
        msgIdx = (msgIdx + 1) % MESSAGES.length;
        dataBits = [...MESSAGES[msgIdx]];
        flips = [0, 0, 0, 0, 0, 0, 0];
      } else if (act === 'reset') {
        flips = [0, 0, 0, 0, 0, 0, 0];
      }
      drawHamming();
    });
  });

  // =========================================================================
  // Stage 02 — Binary Symmetric Channel (BSC) Pipe & Shannon Capacity Curve
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-nc-bsc');
  const nc2PresetBtns = qa<HTMLButtonElement>('.nc2-preset');
  const slNc2F = q<HTMLInputElement>('#sl-nc2-f');
  const slNc2P1 = q<HTMLInputElement>('#sl-nc2-p1');
  const valNc2F = q<HTMLElement>('#val-nc2-f');
  const valNc2P1 = q<HTMLElement>('#val-nc2-p1');
  const nc2Readout = q<HTMLElement>('#nc2-readout');
  const nc2Eq = q<HTMLElement>('#nc2-eq');

  const s2State = { f: 0.10, p1: 0.50 };
  let animPhase = 0;
  let rafId: number | null = null;

  function drawBsc() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 575 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { f, p1 } = s2State;
    const p0 = 1 - p1;
    const q1 = p1 * (1 - f) + p0 * f;
    const q0 = 1 - q1;
    const hx = binaryEntropy(p1);
    const hy = binaryEntropy(q1);
    const hNoise = binaryEntropy(f);
    const mi = Math.max(0, hy - hNoise);
    const cap = 1 - hNoise;

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 34 : 28;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.45), h: h - 54 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 238 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 54 };

    for (const bx of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.52);
      ctx.fillRect(bx.x, bx.y, bx.w, bx.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx.x, bx.y, bx.w, bx.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`BSC Noisy Pipe (f = ${f.toFixed(2)})`, lBox.x, lBox.y - 10);
    ctx.fillText('Shannon Capacity vs. Code Rates', rBox.x, rBox.y - 10);

    // Left panel: Bipartite crossover pipe
    const xIn = lBox.x + lBox.w * 0.24;
    const xOut = lBox.x + lBox.w * 0.76;
    const y0 = lBox.y + 62;
    const y1 = lBox.y + 148;

    const wires: Array<{ sy: number; ey: number; prob: number; flow: number; flip: boolean }> = [
      { sy: y0, ey: y0, prob: 1 - f, flow: p0 * (1 - f), flip: false },
      { sy: y1, ey: y1, prob: 1 - f, flow: p1 * (1 - f), flip: false },
      { sy: y0, ey: y1, prob: f, flow: p0 * f, flip: true },
      { sy: y1, ey: y0, prob: f, flow: p1 * f, flip: true },
    ];

    const s2HlActive = activeHl !== null && S2_HL_KEYS.has(activeHl);
    const hlBscMi = activeHl === 'bsc-mutual-info';
    const hlNoise = activeHl === 'noise-entropy';
    const hlCap = activeHl === 'bsc-capacity';

    for (const wire of wires) {
      const col = wire.flip ? T.amber : T.teal;
      const isEmph = (hlNoise && wire.flip) || (hlBscMi && !wire.flip);
      const isDim = s2HlActive && !isEmph;
      const lw = clamp(1.2 + wire.flow * 14, 1.0, 9.0);
      if (isEmph && wire.prob > 0.005) {
        ctx.save();
        ctx.strokeStyle = rgba(col, T.dark ? 0.34 : 0.26);
        ctx.lineWidth = lw + 8;
        ctx.beginPath();
        ctx.moveTo(xIn + 20, wire.sy);
        ctx.lineTo(xOut - 20, wire.ey);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(
        col,
        wire.prob < 0.005
          ? 0.14
          : isDim
            ? 0.18
            : isEmph
              ? 0.98
              : clamp(0.28 + wire.prob * 0.65, 0.28, 0.92),
      );
      ctx.lineWidth = isEmph ? lw + 1.6 : lw;
      ctx.beginPath();
      ctx.moveTo(xIn + 20, wire.sy);
      ctx.lineTo(xOut - 20, wire.ey);
      ctx.stroke();

      // Animated pulse beads inside the pipe
      if (!prefersReducedMotion() && wire.prob > 0.01) {
        const count = wire.flow > 0.2 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const t = (animPhase + k * 0.5 + (wire.flip ? 0.25 : 0)) % 1;
          const bx = xIn + 20 + t * (xOut - xIn - 40);
          const by = wire.sy + t * (wire.ey - wire.sy);
          ctx.fillStyle = rgba(col, isDim ? 0.32 : 0.98);
          ctx.beginPath();
          ctx.arc(bx, by, clamp(2.6 + wire.flow * 4.5, 2.4, 5.2), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Wire labels
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const mx = (xIn + xOut) / 2;
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.fillText(`1−f = ${(1 - f).toFixed(2)}`, mx, y0 - 10);
    ctx.fillText(`1−f = ${(1 - f).toFixed(2)}`, mx, y1 + 19);
    ctx.fillStyle = rgba(T.amber, 0.98);
    const fLbl = `f=${f.toFixed(2)}`;
    const fw = ctx.measureText(fLbl).width + 8;
    ctx.fillStyle = rgba(T.bg, 0.9);
    ctx.fillRect(mx - fw / 2, (y0 + y1) / 2 - 8, fw, 16);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(fLbl, mx, (y0 + y1) / 2 + 3.5);

    // Input nodes (X=0, X=1) & Output nodes (Y=0, Y=1)
    const nodes = [
      { x: xIn, y: y0, lbl: 'X=0', p: p0, col: T.blue },
      { x: xIn, y: y1, lbl: 'X=1', p: p1, col: T.blue },
      { x: xOut, y: y0, lbl: 'Y=0', p: q0, col: T.purple },
      { x: xOut, y: y1, lbl: 'Y=1', p: q1, col: T.purple },
    ];
    for (const nd of nodes) {
      ctx.beginPath();
      ctx.arc(nd.x, nd.y, 19, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 0.98);
      ctx.fill();
      ctx.strokeStyle = rgba(nd.col, 0.92);
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(nd.lbl, nd.x, nd.y - 2);
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.fillText(nd.p.toFixed(2), nd.x, nd.y + 10);
    }

    // Bottom stacked entropy decomposition bar inside left panel
    const barX = lBox.x + 14;
    const barW = lBox.w - 28;
    const barY = lBox.y + lBox.h - 46;
    const barH = 18;
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText(`H(X) = ${hx.toFixed(3)} bits  =  I(X;Y) + H(X|Y)`, barX, barY - 6);

    ctx.fillStyle = rgba(T.border, 0.4);
    ctx.fillRect(barX, barY, barW, barH);
    const wMi = clamp(mi, 0, 1) * barW;
    const wNoise = clamp(Math.max(0, hx - mi), 0, 1 - clamp(mi, 0, 1)) * barW;
    ctx.fillStyle = rgba(T.teal, hlNoise || hlCap ? 0.34 : 0.92);
    ctx.fillRect(barX, barY, wMi, barH);
    ctx.fillStyle = rgba(T.amber, hlBscMi || hlCap ? 0.32 : 0.88);
    ctx.fillRect(barX + wMi, barY, wNoise, barH);
    if (hlBscMi && wMi > 1) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(barX, barY, wMi, barH);
      ctx.restore();
    } else if (hlNoise && wNoise > 1) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(barX + wMi, barY, wNoise, barH);
      ctx.restore();
    }

    // Unused headroom from biased input
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.textAlign = 'left';
    ctx.fillText(`signal I=${mi.toFixed(3)}`, barX, barY + barH + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.amber, 0.98);
    ctx.fillText(`lost=${(hx - mi).toFixed(3)}`, barX + barW, barY + barH + 14);

    // Right panel: Capacity curve C(f) = 1 - H2(f) vs I(X;Y) vs Code rates
    const padInL = 34;
    const padInR = 16;
    const padInT = 20;
    const padInB = 28;
    const pW = rBox.w - padInL - padInR;
    const pH = rBox.h - padInT - padInB;
    const toRX = (fv: number) => rBox.x + padInL + (fv / 0.5) * pW;
    const toRY = (bits: number) => rBox.y + padInT + (1 - clamp(bits, 0, 1)) * pH;

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const yv of [0, 0.25, 0.5, 0.75, 1.0]) {
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(yv));
      ctx.lineTo(toRX(0.5), toRY(yv));
      ctx.stroke();
    }

    // Horizontal code rate lines: Hamming (7,4) = 4/7, Repetition R3 = 1/3
    const rates = [
      { label: 'Hamming (7,4) 4/7', val: 4 / 7, cross: 0.0876 },
      { label: 'Repetition R₃ 1/3', val: 1 / 3, cross: 0.1740 },
    ];
    ctx.save();
    ctx.setLineDash([4, 4]);
    for (const rt of rates) {
      ctx.strokeStyle = rgba(T.purple, 0.82);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(rt.val));
      ctx.lineTo(toRX(0.5), toRY(rt.val));
      ctx.stroke();
      ctx.fillStyle = rgba(T.purple, 0.98);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(rt.label, toRX(0.5) - 2, toRY(rt.val) - 4);

      ctx.fillStyle = rgba(T.purple, 1);
      ctx.beginPath();
      ctx.arc(toRX(rt.cross), toRY(rt.val), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Shannon capacity curve C_BSC(f) = 1 - H2(f)
    if (hlCap) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, T.dark ? 0.42 : 0.28);
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const fv = (i / 100) * 0.5;
        const cv = 1 - binaryEntropy(fv);
        if (i === 0) ctx.moveTo(toRX(fv), toRY(cv));
        else ctx.lineTo(toRX(fv), toRY(cv));
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.blue, s2HlActive && !hlCap ? 0.35 : 0.98);
    ctx.lineWidth = hlCap ? 3.8 : 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const fv = (i / 100) * 0.5;
      const cv = 1 - binaryEntropy(fv);
      if (i === 0) ctx.moveTo(toRX(fv), toRY(cv));
      else ctx.lineTo(toRX(fv), toRY(cv));
    }
    ctx.stroke();

    // Current input bias I(X;Y) curve across f (also drawn as glow overlay when hlBscMi active at p1=0.5)
    if (Math.abs(p1 - 0.5) > 0.005 || hlBscMi) {
      if (hlBscMi) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, T.dark ? 0.42 : 0.28);
        ctx.lineWidth = 9.0;
        ctx.beginPath();
        for (let i = 0; i <= 100; i++) {
          const fv = (i / 100) * 0.5;
          const q1v = p1 * (1 - fv) + (1 - p1) * fv;
          const iv = Math.max(0, binaryEntropy(q1v) - binaryEntropy(fv));
          if (i === 0) ctx.moveTo(toRX(fv), toRY(iv));
          else ctx.lineTo(toRX(fv), toRY(iv));
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.teal, s2HlActive && !hlBscMi ? 0.35 : 0.95);
      ctx.lineWidth = hlBscMi ? 3.6 : 2.2;
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const fv = (i / 100) * 0.5;
        const q1v = p1 * (1 - fv) + (1 - p1) * fv;
        const iv = Math.max(0, binaryEntropy(q1v) - binaryEntropy(fv));
        if (i === 0) ctx.moveTo(toRX(fv), toRY(iv));
        else ctx.lineTo(toRX(fv), toRY(iv));
      }
      ctx.stroke();
    }

    // Active f vertical marker & dots
    const xCur = toRX(f);
    if (hlNoise) {
      ctx.save();
      ctx.strokeStyle = rgba(T.amber, T.dark ? 0.38 : 0.28);
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.moveTo(xCur, toRY(0));
      ctx.lineTo(xCur, toRY(1));
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.amber, s2HlActive && !hlNoise ? 0.32 : hlNoise ? 1 : 0.72);
    ctx.lineWidth = hlNoise ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(xCur, toRY(0));
    ctx.lineTo(xCur, toRY(1));
    ctx.stroke();

    // Waste gap highlight between C(f) and I(X;Y)
    if (cap - mi > 0.005) {
      ctx.strokeStyle = rgba(T.crimson, s2HlActive && !hlBscMi && !hlCap ? 0.32 : 0.9);
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(xCur, toRY(cap));
      ctx.lineTo(xCur, toRY(mi));
      ctx.stroke();
    }

    if (hlCap) {
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.34 : 0.26);
      ctx.beginPath();
      ctx.arc(xCur, toRY(cap), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.blue, s2HlActive && !hlCap ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(xCur, toRY(cap), hlCap ? 6.0 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    if (hlBscMi) {
      ctx.fillStyle = rgba(T.teal, T.dark ? 0.34 : 0.26);
      ctx.beginPath();
      ctx.arc(xCur, toRY(mi), 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.teal, s2HlActive && !hlBscMi ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(xCur, toRY(mi), hlBscMi ? 6.0 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Axes labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [0, 0.5, 1]) ctx.fillText(yv.toFixed(1), toRX(0) - 5, toRY(yv) + 3.5);
    ctx.textAlign = 'center';
    for (const fv of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) ctx.fillText(fv.toFixed(1), toRX(fv), toRY(0) + 15);
    ctx.fillText('flip rate f', (toRX(0) + toRX(0.5)) / 2, rBox.y + rBox.h - 4);

    drawTextPill(
      ctx,
      [
        { text: `C = ${cap.toFixed(3)} bits`, color: rgba(T.blue, 1) },
        { text: `I(X;Y) = ${mi.toFixed(3)} bits`, color: rgba(T.teal, 1) },
      ],
      rBox.x + rBox.w - 10,
      rBox.y + 8,
      rgba(T.bg, 0.9),
      rgba(T.border, 0.7),
      'right',
    );

    valNc2F.textContent = f.toFixed(2);
    valNc2P1.textContent = p1.toFixed(2);
    const gapCap = Math.max(0, cap - mi);
    nc2Readout.textContent = `f=${f.toFixed(2)} · p₁=${p1.toFixed(2)} · H₂(f)=${hNoise.toFixed(3)} · I(X;Y)=${mi.toFixed(3)} · C=${cap.toFixed(3)} bits · gap=${gapCap.toFixed(3)}`;
    nc2Eq.innerHTML = renderInlineMath(
      `\\hl{bsc-mutual-info}{teal}{I(X;Y)} = H(Y) - \\hl{noise-entropy}{amber}{H_2(${f.toFixed(2)})} = ${hy.toFixed(3)} - ${hNoise.toFixed(3)} = ${mi.toFixed(3)} \\;\\le\\; \\hl{bsc-capacity}{blue}{C_{\\mathrm{BSC}}} = ${cap.toFixed(3)}\\text{ bits}`,
    );
  }

  function startBscLoop() {
    if (prefersReducedMotion() || rafId !== null) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      animPhase = (animPhase + dt * 0.42) % 1;
      drawBsc();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  }

  nc2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      nc2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2State.f = Number(btn.dataset.f);
      s2State.p1 = Number(btn.dataset.p1);
      slNc2F.value = s2State.f.toFixed(2);
      slNc2P1.value = s2State.p1.toFixed(2);
      drawBsc();
    });
  });
  slNc2F.addEventListener('input', () => {
    s2State.f = Number(slNc2F.value);
    nc2PresetBtns.forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        Math.abs(Number(b.dataset.f) - s2State.f) < 1e-4 && Math.abs(Number(b.dataset.p1) - s2State.p1) < 1e-4
          ? 'true'
          : 'false',
      ),
    );
    drawBsc();
  });
  slNc2P1.addEventListener('input', () => {
    s2State.p1 = Number(slNc2P1.value);
    nc2PresetBtns.forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        Math.abs(Number(b.dataset.f) - s2State.f) < 1e-4 && Math.abs(Number(b.dataset.p1) - s2State.p1) < 1e-4
          ? 'true'
          : 'false',
      ),
    );
    drawBsc();
  });

  // =========================================================================
  // Stage 03 — Joint Matrix P_XY & Information Venn Explorer
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-nc-venn');
  const nc3PresetBtns = qa<HTMLButtonElement>('.nc3-preset');
  const btnNc3Reset = q<HTMLButtonElement>('#btn-nc3-reset');
  const slNc3Alpha = q<HTMLInputElement>('#sl-nc3-alpha');
  const valNc3Alpha = q<HTMLElement>('#val-nc3-alpha');
  const nc3Readout = q<HTMLElement>('#nc3-readout');
  const nc3Eq = q<HTMLElement>('#nc3-eq');

  interface JointPreset {
    label: string;
    vals: number[];
    labels: string[];
    mat: number[][];
  }
  const JOINT_PRESETS: Record<string, JointPreset> = {
    noisy: {
      label: 'Noisy Copy (2×2)',
      vals: [0, 1],
      labels: ['0', '1'],
      mat: [
        [0.45, 0.05],
        [0.05, 0.45],
      ],
    },
    indep: {
      label: 'Independent (2×2)',
      vals: [0, 1],
      labels: ['0', '1'],
      mat: [
        [0.25, 0.25],
        [0.25, 0.25],
      ],
    },
    perm: {
      label: 'Deterministic Perm. (3×3)',
      vals: [-1, 0, 1],
      labels: ['−1', '0', '+1'],
      mat: [
        [0, 1 / 3, 0],
        [0, 0, 1 / 3],
        [1 / 3, 0, 0],
      ],
    },
    xor: {
      label: 'Symmetric XOR (r=0)',
      vals: [-1, 0, 1],
      labels: ['−1', '0', '+1'],
      mat: [
        [0, 0.25, 0],
        [0.25, 0, 0.25],
        [0, 0.25, 0],
      ],
    },
  };

  let s3Preset = 'noisy';
  let s3BaseMat = JOINT_PRESETS.noisy.mat.map((r) => [...r]);
  let s3Alpha = 0.0;
  let s3CellHits: Array<{ x: number; y: number; w: number; h: number; i: number; j: number }> = [];

  function getActiveBlendedMatrix(): number[][] {
    const n = s3BaseMat.length;
    const base = computeJointStats(s3BaseMat, JOINT_PRESETS[s3Preset].vals);
    let total = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) total += s3BaseMat[i][j];
    const out: number[][] = [];
    for (let i = 0; i < n; i++) {
      const row: number[] = [];
      for (let j = 0; j < n; j++) {
        const pij = total > 0 ? s3BaseMat[i][j] / total : 1 / (n * n);
        const qij = base.px[i] * base.py[j];
        row.push((1 - s3Alpha) * pij + s3Alpha * qij);
      }
      out.push(row);
    }
    return out;
  }

  function drawVenn() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 585 : 355;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const preset = JOINT_PRESETS[s3Preset];
    const n = preset.vals.length;
    const P = getActiveBlendedMatrix();
    const st = computeJointStats(P, preset.vals);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 34 : 28;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.48), h: h - 54 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 248 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 54 };

    for (const bx of [lBox, rBox]) {
      ctx.fillStyle = rgba(T.surface, 0.52);
      ctx.fillRect(bx.x, bx.y, bx.w, bx.h);
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx.x, bx.y, bx.w, bx.h);
    }

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Joint Table p(x, y) — click any cell to boost', lBox.x, lBox.y - 10);
    ctx.fillText('Information Venn & Decomposition', rBox.x, rBox.y - 10);

    // Left panel: Clickable 2x2 or 3x3 joint probability matrix + marginals
    const margR = 46;
    const margB = 34;
    const topLbl = 28;
    const leftLbl = 32;
    const gridW = lBox.w - leftLbl - margR - 14;
    const gridH = lBox.h - topLbl - margB - 14;
    const cellW = Math.floor(gridW / n);
    const cellH = Math.floor(gridH / n);
    const gx0 = lBox.x + leftLbl + 6;
    const gy0 = lBox.y + topLbl + 4;

    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.amber, 0.98);
    for (let j = 0; j < n; j++) {
      ctx.fillText(`Y=${preset.labels[j]}`, gx0 + j * cellW + cellW / 2, gy0 - 8);
    }
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText('p(x)', gx0 + n * cellW + margR / 2, gy0 - 8);

    const s3HlActive = activeHl !== null && S3_HL_KEYS.has(activeHl);
    const hlKlMi = activeHl === 'kl-mutual-info';
    const hlPmi = activeHl === 'pmi-surprise';

    s3CellHits = [];
    for (let i = 0; i < n; i++) {
      ctx.font = hlPmi ? '800 10.5px system-ui, -apple-system, sans-serif' : '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(T.blue, hlKlMi ? 0.50 : 0.98);
      ctx.fillText(`X=${preset.labels[i]}`, gx0 - 6, gy0 + i * cellH + cellH / 2 + 4);

      for (let j = 0; j < n; j++) {
        const cx = gx0 + j * cellW;
        const cy = gy0 + i * cellH;
        const pij = P[i][j];
        const qij = st.px[i] * st.py[j];
        const pmi = pij > 1e-9 && qij > 1e-9 ? Math.log2(pij / qij) : pij < 1e-9 && qij > 1e-9 ? -2.0 : 0;

        s3CellHits.push({ x: cx, y: cy, w: cellW, h: cellH, i, j });

        // Color cell by association sign (teal = positive PMI, crimson = negative PMI)
        const strength = clamp(pij * (n === 2 ? 1.8 : 2.8), 0, 0.85);
        let fill = rgba(T.card, 0.92);
        if (Math.abs(pmi) < 0.04) fill = rgba(T.muted, clamp(0.06 + strength * 0.22, 0.06, 0.26));
        else if (pmi > 0) fill = rgba(T.teal, clamp(0.10 + strength * 0.72, 0.10, 0.76));
        else fill = rgba(T.crimson, clamp((hlPmi ? 0.18 : 0.08) + Math.min(1, Math.abs(pmi) * 0.35) * (hlPmi ? 0.34 : 0.26), 0.08, 0.44));

        ctx.fillStyle = fill;
        ctx.fillRect(cx + 2, cy + 2, cellW - 4, cellH - 4);
        if (hlPmi && Math.abs(pmi) > 0.04) {
          const edgeCol = pmi < -0.04 ? T.crimson : T.teal;
          ctx.strokeStyle = rgba(edgeCol, 0.98);
          ctx.lineWidth = pmi < -0.04 ? 2.8 : 2.1;
          ctx.strokeRect(cx + 2.5, cy + 2.5, cellW - 5, cellH - 5);
        } else {
          ctx.strokeStyle = rgba(T.border, 0.9);
          ctx.lineWidth = 1.2;
          ctx.strokeRect(cx + 2, cy + 2, cellW - 4, cellH - 4);
        }

        const brightText = pmi > 0.04 && strength > 0.45 && !T.dark;
        ctx.textAlign = 'center';
        ctx.fillStyle = brightText ? '#ffffff' : rgba(T.fg, 0.96);
        ctx.font = `700 ${n === 2 ? 14 : 12}px ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(pij.toFixed(2), cx + cellW / 2, cy + cellH / 2 + 1);

        ctx.font = `${hlPmi ? '700' : '600'} 9.5px ui-monospace, SFMono-Regular, monospace`;
        const subTxt =
          pij < 1e-4 && qij > 1e-4
            ? 'pmi−∞'
            : Math.abs(pmi) < 0.02
              ? 'pmi 0'
              : `pmi ${pmi > 0 ? '+' : ''}${pmi.toFixed(1)}`;
        ctx.fillStyle = brightText
          ? 'rgba(255,255,255,0.88)'
          : pmi > 0.04
            ? rgba(T.teal, 0.95)
            : pmi < -0.04
              ? rgba(T.crimson, hlPmi ? 1 : 0.92)
              : rgba(T.muted, 0.95);
        ctx.fillText(subTxt, cx + cellW / 2, cy + cellH / 2 + 15);
      }

      // Row marginal p(x)
      ctx.font = `${hlPmi ? '800' : '700'} 11px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.blue, hlKlMi ? 0.48 : 0.96);
      ctx.fillText(st.px[i].toFixed(2), gx0 + n * cellW + margR / 2, gy0 + i * cellH + cellH / 2 + 4);
    }

    // Column marginals p(y)
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText('p(y)', gx0 - 6, gy0 + n * cellH + 18);
    ctx.font = `${hlPmi ? '800' : '700'} 11px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.amber, hlKlMi ? 0.48 : 0.96);
    for (let j = 0; j < n; j++) {
      ctx.fillText(st.py[j].toFixed(2), gx0 + j * cellW + cellW / 2, gy0 + n * cellH + 18);
    }

    // Right panel: Dynamic Information Venn circles + stacked H(X,Y) bar
    const maxEnt = Math.max(1.0, st.hx, st.hy);
    const maxR = clamp(Math.min(rBox.w * 0.20, rBox.h * 0.19), 34, 56);
    const areaScale = (Math.PI * maxR * maxR) / maxEnt;
    const rX = Math.max(16, Math.sqrt((st.hx * areaScale) / Math.PI));
    const rY = Math.max(16, Math.sqrt((st.hy * areaScale) / Math.PI));
    const targetOverlap = st.mi * areaScale;
    let d = circleOverlapOffset(rX, rY, targetOverlap);
    const maxFitD = rBox.w - 34 - rX - rY;
    d = Math.min(d, Math.max(0, maxFitD));

    const vCx = rBox.x + rBox.w / 2;
    const vCy = rBox.y + rBox.h * 0.34;
    const cX = vCx - (d * rY) / Math.max(1, rX + rY);
    const cY = vCx + (d * rX) / Math.max(1, rX + rY);

    // Draw X circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cX, vCy, rX, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.blue, hlKlMi ? (T.dark ? 0.14 : 0.09) : (T.dark ? 0.30 : 0.20));
    ctx.fill();
    ctx.restore();

    // Draw Y circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cY, vCy, rY, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, hlKlMi ? (T.dark ? 0.14 : 0.09) : (T.dark ? 0.30 : 0.20));
    ctx.fill();
    ctx.restore();

    // Highlight intersection lens I(X;Y) in crisp teal
    if (st.mi > 0.004) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cX, vCy, rX, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(cY, vCy, rY, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, hlKlMi ? (T.dark ? 0.78 : 0.70) : (T.dark ? 0.56 : 0.48));
      ctx.fill();
      if (hlKlMi) {
        ctx.strokeStyle = rgba(T.teal, 1);
        ctx.lineWidth = 4.5;
        ctx.stroke();
      }
      ctx.restore();
      if (hlKlMi) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cY, vCy, rY, 0, Math.PI * 2);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(cX, vCy, rX, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(T.teal, 1);
        ctx.lineWidth = 4.5;
        ctx.stroke();
        ctx.restore();
      }
    } else if (hlKlMi) {
      // Zero mutual info: highlight the empty gap / tangent point between the circles
      const gapX = (cX + rX + (cY - rY)) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(gapX, vCy, 7, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, T.dark ? 0.32 : 0.24);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    // Circle strokes
    ctx.strokeStyle = rgba(T.blue, hlKlMi ? 0.36 : 0.95);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cX, vCy, rX, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(T.amber, hlKlMi ? 0.36 : 0.95);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cY, vCy, rY, 0, Math.PI * 2);
    ctx.stroke();

    // Venn region annotations
    ctx.textAlign = 'center';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText(`H(X) = ${st.hx.toFixed(2)}`, cX - rX * 0.25, vCy - rX - 9);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(`H(Y) = ${st.hy.toFixed(2)}`, cY + rY * 0.25, vCy - rY - 9);

    if (st.mi > 0.05) {
      const ix = (Math.max(cX - rX, cY - rY) + Math.min(cX + rX, cY + rY)) / 2;
      const iTxt = `I=${st.mi.toFixed(2)}`;
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(iTxt).width + 8;
      ctx.fillStyle = rgba(T.teal, 0.94);
      drawRoundedRect(ctx, ix - tw / 2, vCy - 8, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(iTxt, ix, vCy + 3.5);
    }

    // Pearson r vs I(X;Y) compact badge row between Venn circles and stacked bar
    const pearsonColor = Math.abs(st.r) < 0.04 && st.mi > 0.15 ? T.crimson : T.muted;
    drawTextPill(
      ctx,
      [
        {
          text: `r = ${st.r.toFixed(3)}   ·   I(X;Y) = D_KL = ${st.mi.toFixed(3)} bits`,
          color: rgba(pearsonColor === T.crimson ? T.crimson : T.teal, 1),
        },
      ],
      rBox.x + rBox.w / 2,
      rBox.y + rBox.h - 86,
      hlKlMi ? rgba(T.teal, T.dark ? 0.24 : 0.14) : rgba(T.bg, 0.90),
      hlKlMi ? rgba(T.teal, 0.98) : rgba(pearsonColor === T.crimson ? T.crimson : T.border, 0.8),
      'center',
    );

    // Stacked joint entropy bar H(X,Y) = H(X|Y) + I(X;Y) + H(Y|X)
    const barX = rBox.x + 14;
    const barW = rBox.w - 28;
    const barY = rBox.y + rBox.h - 46;
    const barH = 20;
    const denom = Math.max(0.01, st.hxy);
    const wX = (st.hxGivenY / denom) * barW;
    const wI = (st.mi / denom) * barW;
    const wY = Math.max(0, barW - wX - wI);

    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.fillText(`H(X, Y) = ${st.hxy.toFixed(3)} bits`, barX, barY - 6);

    ctx.fillStyle = rgba(T.blue, s3HlActive ? 0.34 : 0.88);
    ctx.fillRect(barX, barY, wX, barH);
    ctx.fillStyle = rgba(T.teal, hlPmi ? 0.38 : 0.94);
    ctx.fillRect(barX + wX, barY, wI, barH);
    ctx.fillStyle = rgba(T.amber, s3HlActive ? 0.34 : 0.88);
    ctx.fillRect(barX + wX + wI, barY, wY, barH);
    if (hlKlMi && wI > 1) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 1);
      ctx.lineWidth = 2.6;
      ctx.strokeRect(barX + wX, barY, wI, barH);
      ctx.restore();
    }

    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText(`H(X|Y)=${st.hxGivenY.toFixed(2)}`, barX, barY + barH + 14);
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText(`I=${st.mi.toFixed(2)}`, barX + barW / 2, barY + barH + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(`H(Y|X)=${st.hyGivenX.toFixed(2)}`, barX + barW, barY + barH + 14);

    valNc3Alpha.textContent = s3Alpha.toFixed(2);
    nc3Readout.textContent = `H(X)=${st.hx.toFixed(3)} · H(Y)=${st.hy.toFixed(3)} · H(X,Y)=${st.hxy.toFixed(3)} · I(X;Y)=${st.mi.toFixed(3)} bits · D_KL=${st.kl.toFixed(3)} · r=${st.r.toFixed(3)}`;
    nc3Eq.innerHTML = renderInlineMath(
      `I(X;Y) = \\hl{kl-mutual-info}{teal}{D_{\\mathrm{KL}}(P_{XY} \\parallel P_X P_Y)} = ${st.mi.toFixed(3)}\\text{ bits}, \\qquad H(X \\mid Y) = ${st.hxGivenY.toFixed(3)}, \\qquad r = ${st.r.toFixed(3)}`,
    );
  }

  const onS3Down = (ev: PointerEvent) => {
    const rect = s3Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    for (const c of s3CellHits) {
      if (px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) {
        s3BaseMat[c.i][c.j] += 0.12;
        s3Alpha = 0.0;
        slNc3Alpha.value = '0.00';
        drawVenn();
        break;
      }
    }
  };
  s3Canvas.addEventListener('pointerdown', onS3Down);
  s3Canvas.style.cursor = 'pointer';

  nc3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      nc3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3Preset = btn.dataset.preset ?? 'noisy';
      s3BaseMat = JOINT_PRESETS[s3Preset].mat.map((r) => [...r]);
      s3Alpha = 0.0;
      slNc3Alpha.value = '0.00';
      drawVenn();
    });
  });
  btnNc3Reset.addEventListener('click', () => {
    s3BaseMat = JOINT_PRESETS[s3Preset].mat.map((r) => [...r]);
    s3Alpha = 0.0;
    slNc3Alpha.value = '0.00';
    drawVenn();
  });
  slNc3Alpha.addEventListener('input', () => {
    s3Alpha = Number(slNc3Alpha.value);
    drawVenn();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-nc1-ok').style.background = rgba(T.teal, 0.72);
    q('#sw-nc1-err').style.background = rgba(T.crimson, 0.94);
    q('#sw-nc1-fix').style.background = rgba(T.gold, 0.95);
    q('#sw-nc1-data').style.background = rgba(T.teal, 0.35);

    q('#sw-nc2-cap').style.background = rgba(T.blue, 0.95);
    q('#sw-nc2-mi').style.background = rgba(T.teal, 0.92);
    q('#sw-nc2-noise').style.background = rgba(T.amber, 0.92);
    q('#sw-nc2-rate').style.background = rgba(T.purple, 0.88);

    q('#sw-nc3-hx').style.background = rgba(T.blue, 0.88);
    q('#sw-nc3-mi').style.background = rgba(T.teal, 0.92);
    q('#sw-nc3-hy').style.background = rgba(T.amber, 0.88);
    q('#sw-nc3-neg').style.background = rgba(T.crimson, 0.45);
  }

  function redrawAll() {
    syncSwatches();
    drawHamming();
    drawBsc();
    drawVenn();
  }

  redrawAll();
  startBscLoop();
  let lastW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawHamming();
    drawBsc();
    drawVenn();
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
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    s1Canvas.removeEventListener('pointerdown', onS1Down);
    s1Canvas.removeEventListener('pointermove', onS1Move);
    s1Canvas.removeEventListener('pointerleave', onS1Leave);
    s3Canvas.removeEventListener('pointerdown', onS3Down);
    offMathHl();
    offTheme();
    offResize();
  };
}
