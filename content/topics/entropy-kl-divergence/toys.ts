import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createLogFactorialTable, createSeededRng } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import { type MathHighlightDef, wireCodeDrawers, wireMathHighlights, wireQuizCards } from '../../../src/components/VizStage';

const SYMBOLS = ['A', 'B', 'C', 'D'] as const;
const FACES = [1, 2, 3, 4, 5, 6] as const;
const TYP_MAX_N = 60;
const LOG_FACT_TYP = createLogFactorialTable(TYP_MAX_N);
const LOG2 = Math.LN2;
const LOG10 = Math.LN10;

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function log2(x: number): number {
  return Math.log(Math.max(x, 1e-15)) / LOG2;
}

function normalize(arr: number[]): number[] {
  const sum = arr.reduce((a, b) => a + b, 0);
  if (sum <= 0) return arr.map(() => 1 / arr.length);
  return arr.map((v) => v / sum);
}

function entropyBits(p: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 1e-15) s -= p[i] * log2(p[i]);
  }
  return s;
}

function entropyNats(p: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 1e-15) s -= p[i] * Math.log(p[i]);
  }
  return s;
}

function klBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] > 1e-15) s += p[i] * log2(p[i] / Math.max(q[i], 1e-12));
  }
  return Math.max(0, s);
}

function binomPmfLog(k: number, n: number, p: number): number {
  const tp = clamp(p, 1e-12, 1 - 1e-12);
  return LOG_FACT_TYP[n] - LOG_FACT_TYP[k] - LOG_FACT_TYP[n - k] + k * Math.log(tp) + (n - k) * Math.log(1 - tp);
}

function softmaxDie(a: number, b: number, muRef: number): number[] {
  const logits = FACES.map((k) => {
    const c = k - muRef;
    return a * c + b * c * c;
  });
  const m = Math.max(...logits);
  const w = logits.map((v) => Math.exp(v - m));
  return normalize(w);
}

function solveMaxEntMean(muTarget: number): { p: number[]; lam1: number } {
  const mu = clamp(muTarget, 1.05, 5.95);
  let lo = -18;
  let hi = 18;
  for (let it = 0; it < 60; it++) {
    const mid = 0.5 * (lo + hi);
    const p = softmaxDie(mid, 0, mu);
    const mean = FACES.reduce((acc, k, idx) => acc + k * p[idx], 0);
    if (mean < mu) lo = mid;
    else hi = mid;
  }
  const a = 0.5 * (lo + hi);
  return { p: softmaxDie(a, 0, mu), lam1: -a };
}

function feasibleVarBounds(mu: number): { lo: number; hi: number } {
  const fl = Math.floor(mu);
  const frac = mu - fl;
  const minVar = frac * (1 - frac);
  const maxVar = (mu - 1) * (6 - mu);
  return { lo: Math.max(0.08, minVar + 0.08), hi: Math.max(minVar + 0.16, maxVar - 0.12) };
}

function solveMaxEntMeanVar(muTarget: number, varTarget: number): { p: number[]; lam1: number; lam2: number } {
  const mu = clamp(muTarget, 1.2, 5.8);
  const { lo, hi } = feasibleVarBounds(mu);
  const v = clamp(varTarget, lo, hi);

  const dualVal = (a: number, b: number): number => {
    const logits = FACES.map((k) => {
      const c = k - mu;
      return a * c + b * c * c;
    });
    const m = Math.max(...logits);
    let sumExp = 0;
    for (let i = 0; i < logits.length; i++) sumExp += Math.exp(logits[i] - m);
    return m + Math.log(sumExp) - b * v;
  };

  let a = 0;
  let b = 0;
  for (let it = 0; it < 40; it++) {
    const p = softmaxDie(a, b, mu);
    let e1 = 0;
    let e2 = 0;
    let e3 = 0;
    let e4 = 0;
    for (let i = 0; i < FACES.length; i++) {
      const c = FACES[i] - mu;
      const c2 = c * c;
      e1 += p[i] * c;
      e2 += p[i] * c2;
      e3 += p[i] * c2 * c;
      e4 += p[i] * c2 * c2;
    }
    const g1 = e1;
    const g2 = e2 - v;
    if (Math.hypot(g1, g2) < 1e-9) break;

    const h11 = Math.max(e2 - e1 * e1, 1e-9);
    const h12 = e3 - e1 * e2;
    const h22 = Math.max(e4 - e2 * e2, 1e-9);
    const det = h11 * h22 - h12 * h12;
    let da = 0;
    let db = 0;
    if (det > 1e-14) {
      da = -(h22 * g1 - h12 * g2) / det;
      db = -(-h12 * g1 + h11 * g2) / det;
    } else {
      da = -g1 / h11;
      db = -g2 / h22;
    }
    const maxStep = 6;
    const stepNorm = Math.hypot(da, db);
    if (stepNorm > maxStep) {
      da = (da / stepNorm) * maxStep;
      db = (db / stepNorm) * maxStep;
    }

    const f0 = dualVal(a, b);
    const dirDeriv = g1 * da + g2 * db;
    let step = 1;
    while (step > 1e-4) {
      if (dualVal(a + step * da, b + step * db) <= f0 + 1e-4 * step * dirDeriv) break;
      step *= 0.5;
    }
    a += step * da;
    b += step * db;
  }
  const p = softmaxDie(a, b, mu);
  // Convert centered exponent a*(k-mu) + b*(k-mu)^2 -> -(lam1*k + lam2*k^2) + const
  const lam2 = -b;
  const lam1 = -a + 2 * b * mu;
  return { p, lam1, lam2 };
}

function buildRivalDie(mode: 'none' | 'mean' | 'meanvar', mu: number, targetVar: number): { p: number[]; label: string } {
  if (mode === 'none') {
    return { p: [0.42, 0.24, 0.14, 0.09, 0.06, 0.05], label: 'Biased guess' };
  }
  if (mode === 'mean') {
    // 2-point die on k1 = 1 (or 3) and k2 = 6 matching exact mean mu
    const k1 = mu > 3.5 ? Math.max(1, Math.min(4, Math.floor(mu) - 1)) : 1;
    const k2 = mu > 3.5 ? 6 : Math.min(6, Math.max(3, Math.ceil(mu) + 1));
    const w2 = clamp((mu - k1) / (k2 - k1), 0, 1);
    const p = [0, 0, 0, 0, 0, 0];
    p[k1 - 1] = 1 - w2;
    p[k2 - 1] = w2;
    return { p, label: `2-point (${k1} & ${k2})` };
  }
  // Mean+Var rival: perturb a symmetric spike + wings matching mu and targetVar
  // Solve linear blend: q = (1 - t) * p_me + t * p_alt? Simpler: 3-point discrete support {a, b, c} or mixture of extreme 2-point and middle
  const pEx = [0, 0, 0, 0, 0, 0];
  const w6 = clamp((mu - 1) / 5, 0, 1);
  pEx[0] = 1 - w6;
  pEx[5] = w6;
  const vEx = FACES.reduce((s, k, i) => s + pEx[i] * (k - mu) * (k - mu), 0);

  const fl = Math.floor(mu);
  const cl = Math.min(6, fl + 1);
  const pTight = [0, 0, 0, 0, 0, 0];
  if (cl === fl) {
    pTight[fl - 1] = 1;
  } else {
    const f = mu - fl;
    pTight[fl - 1] = 1 - f;
    pTight[cl - 1] = f;
  }
  const vTight = FACES.reduce((s, k, i) => s + pTight[i] * (k - mu) * (k - mu), 0);
  const t = vEx > vTight + 1e-6 ? clamp((targetVar - vTight) / (vEx - vTight), 0, 1) : 0.5;
  const p = FACES.map((_, i) => (1 - t) * pTight[i] + t * pEx[i]);
  return { p, label: 'Spiky 4-face rival' };
}

function formatPower10(log10Val: number): string {
  if (log10Val < 3.5) {
    const val = Math.pow(10, log10Val);
    return val < 10 ? `${val.toFixed(1)}×` : `${Math.round(val).toLocaleString()}×`;
  }
  const exp = Math.floor(log10Val);
  const mant = Math.pow(10, log10Val - exp);
  return `${mant.toFixed(1)} × 10^${exp}`;
}

function formatPower10Tex(log10Val: number): string {
  if (log10Val < 3.5) {
    const val = Math.pow(10, log10Val);
    return val < 10 ? `${val.toFixed(1)}\\times` : `${Math.round(val).toLocaleString()}\\times`;
  }
  const exp = Math.floor(log10Val);
  const mant = Math.pow(10, log10Val - exp);
  return `${mant.toFixed(1)} \\times 10^{${exp}}`;
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'In $D_{\\mathrm{KL}}(P \\parallel Q) = \\sum p(x) \\log_2(p(x)/q(x))$, rare event $D$ contributes $0.10 \\log_2(10) \\approx 0.332$ extra bits because true mass $p_D = 0.10$ multiplies the huge mismatch. In $D_{\\mathrm{KL}}(Q \\parallel P)$, the flipped term is weighted by tiny $q_D = 0.01$ and stays much smaller.',
  a: 'Every distribution matching $\\mathbb{E}[X] = 4.5$ obeys the constraint, but the Boltzmann ramp $p^*(k) \\propto e^{-\\lambda k}$ maximizes entropy (2.33 bits vs. 1.00 bit for a 50/50 split on 3 and 6). Across $N = 100$ rolls, it realizes about $10^{40}$ times more sequences without smuggling in extra assumptions.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'shannon-entropy': {
    label: 'Shannon Entropy Floor',
    tip: 'The irreducible average bit cost per symbol of the true source; no codebook compresses below it, and typical sequences concentrate right around it.',
    color: 'blue',
  },
  'kl-tax': {
    label: 'KL Compression Tax',
    tip: 'Extra bits wasted per symbol by coding truth $P$ with belief $Q$; weighting by $p(x)$ punishes missing mass ruthlessly and makes forward $D_{\\mathrm{KL}}$ asymmetric.',
    color: 'crimson',
  },
  'sample-surprise': {
    label: 'Per-Flip Surprise',
    tip: 'Average information cost per flip for sequence $\\mathbf{x}$; extreme strings like all-1s drop far below $H(p)$ while rare 0-heavy tails spike high above it.',
    color: 'crimson',
  },
  'typical-set-size': {
    label: 'Typical Set Size',
    tip: 'Almost all probability mass lives inside these $\\approx 2^{n H(p)}$ sequences, an exponentially tiny subset of all $2^n$ strings whenever $p \\neq 0.5$.',
    color: 'teal',
  },
  'maxent-kernel': {
    label: 'Boltzmann-Gaussian Kernel',
    tip: 'The linear term $-\\lambda_1 k$ tilts the mean into an exponential ramp, while $-\\lambda_2 k^2$ bends spread into a bell or a U-shape when $\\lambda_2 < 0$.',
    color: 'blue',
  },
  'multiplicity-ratio': {
    label: 'Multiplicity Ratio',
    tip: 'Counts how many more length-$N$ roll sequences realize MaxEnt $p^*$ than rival $q$; by $N = 100$, even modest entropy edges dominate overwhelmingly.',
    color: 'teal',
  },
  'entropy-gap': {
    label: 'Entropy Gap (Nats)',
    tip: 'Natural-log entropy lost by any rival $q$ meeting the same constraints; multiplying by $N$ rolls converts that gap into an exponential multiplicity advantage.',
    color: 'amber',
  },
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — Entropy, Cross-Entropy & KL Divergence (Wrong Codebook Tax)
  // =========================================================================
  const cbCanvas = q<HTMLCanvasElement>('#canvas-codebook');
  const cbDirBtns = qa<HTMLButtonElement>('.cb-dir');
  const cbPresetBtns = qa<HTMLButtonElement>('.cb-preset');
  const slCbSkew = q<HTMLInputElement>('#sl-cb-skew');
  const slCbShift = q<HTMLInputElement>('#sl-cb-shift');
  const slCbTail = q<HTMLInputElement>('#sl-cb-tail');
  const valCbSkew = q<HTMLElement>('#val-cb-skew');
  const valCbShift = q<HTMLElement>('#val-cb-shift');
  const valCbTail = q<HTMLElement>('#val-cb-tail');
  const cbReadout = q<HTMLElement>('#cb-readout');
  const cbEq = q<HTMLElement>('#cb-eq');

  let cbDir: 'pq' | 'qp' = 'pq';
  let cbSkew = 1.4;
  let cbShift = 0.0;
  let pVec: number[] = [0.60, 0.20, 0.12, 0.08];
  let qVec: number[] = [0.25, 0.25, 0.25, 0.25];
  let cbEqKey = '';
  let cbBarRect = { x: 0, y: 0, w: 1, h: 1, slotW: 1 };
  let draggingQIdx = -1;

  function computePFromSkew(skew: number): number[] {
    return normalize([0, 1, 2, 3].map((i) => Math.exp(-skew * i * 0.55)));
  }

  function computeQFromTilt(tilt: number, tailD: number): number[] {
    const rest = normalize([0, 1, 2].map((i) => Math.exp(-tilt * i * 0.7)));
    const qD = clamp(tailD, 0.01, 0.65);
    return [rest[0] * (1 - qD), rest[1] * (1 - qD), rest[2] * (1 - qD), qD];
  }

  function drawCodebook() {
    const rectW = Math.max(260, Math.floor(cbCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 500 : 325;
    syncCanvasHeight(cbCanvas, cssH);
    const { ctx, w, h } = fitCanvas(cbCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 38;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 185 }
      : { x: padL, y: padT, w: (w - padL - padR - 36) * 0.48, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 62, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 62) - 28 }
      : { x: leftBox.x + leftBox.w + 36, y: padT, w: w - (leftBox.x + leftBox.w + 36) - padR, h: h - padT - padB };

    cbBarRect = { ...leftBox, slotW: leftBox.w / 4 };

    // --- Left panel: P vs Q bars (draggable Q) ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Symbol probabilities — drag amber Q bars', leftBox.x, leftBox.y - 22);

    const maxProb = Math.max(0.68, ...pVec, ...qVec) * 1.12;
    const toY = (v: number) => leftBox.y + leftBox.h - (v / maxProb) * leftBox.h;

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const gv of [0, 0.2, 0.4, 0.6]) {
      if (gv > maxProb) continue;
      const gy = toY(gv);
      ctx.beginPath();
      ctx.moveTo(leftBox.x, gy);
      ctx.lineTo(leftBox.x + leftBox.w, gy);
      ctx.stroke();
      ctx.fillText(gv.toFixed(1), leftBox.x - 6, gy);
    }

    const slotW = leftBox.w / 4;
    const bw = Math.min(26, slotW * 0.32);
    const hlCbH = activeHl === 'shannon-entropy';
    const hlCbKl = activeHl === 'kl-tax';
    for (let i = 0; i < 4; i++) {
      const cx = leftBox.x + (i + 0.5) * slotW;
      const px = cx - bw - 3;
      const qx = cx + 3;
      const py = toY(pVec[i]);
      const qy = toY(qVec[i]);

      // P bar
      if (hlCbH) {
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fillRect(px - 3, py - 3, bw + 6, leftBox.y + leftBox.h - py + 3);
      }
      ctx.fillStyle = rgba(T.blue, hlCbH ? 0.98 : hlCbKl ? 0.42 : 0.85);
      ctx.fillRect(px, py, bw, leftBox.y + leftBox.h - py);
      if (hlCbH) {
        ctx.strokeStyle = rgba(T.blue, 1);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(px, py, bw, leftBox.y + leftBox.h - py);
      }
      // Q bar
      ctx.fillStyle = rgba(T.amber, hlCbH || hlCbKl ? 0.48 : 0.82);
      ctx.fillRect(qx, qy, bw, leftBox.y + leftBox.h - qy);
      ctx.strokeStyle = rgba(T.fg, draggingQIdx === i ? 0.95 : hlCbH || hlCbKl ? 0.16 : 0.25);
      ctx.lineWidth = draggingQIdx === i ? 2 : 1;
      ctx.strokeRect(qx, qy, bw, leftBox.y + leftBox.h - qy);

      // Drag handle dot on top of Q bar
      ctx.beginPath();
      ctx.arc(qx + bw / 2, qy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 1);
      ctx.fill();
      ctx.strokeStyle = rgba(T.amber, hlCbH || hlCbKl ? 0.55 : 1);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Numeric labels above bars
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(T.blue, hlCbKl ? 0.5 : 0.98);
      ctx.fillText(pVec[i].toFixed(2), px + bw / 2, py - 3);
      ctx.fillStyle = rgba(T.amber, hlCbH || hlCbKl ? 0.52 : 0.98);
      ctx.fillText(qVec[i].toFixed(2), qx + bw / 2, qy - 5);

      // Symbol + per-symbol bit length underneath
      ctx.textBaseline = 'top';
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.fillText(SYMBOLS[i], cx, leftBox.y + leftBox.h + 6);
      const lenDiff = -log2(qVec[i]) - -log2(pVec[i]);
      ctx.font = hlCbKl && Math.abs(lenDiff) > 0.3 ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace' : '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle =
        Math.abs(lenDiff) > 1.2 || (hlCbKl && Math.abs(lenDiff) > 0.3)
          ? rgba(T.crimson, 0.98)
          : rgba(T.muted, 0.9);
      ctx.fillText(`${(-log2(qVec[i])).toFixed(1)}b`, cx, leftBox.y + leftBox.h + 21);
    }

    // --- Right panel: Stacked code-length comparison ---
    const hP = entropyBits(pVec);
    const hQ = entropyBits(qVec);
    const klPQ = klBits(pVec, qVec);
    const klQP = klBits(qVec, pVec);
    const hPQ = hP + klPQ;
    const hQP = hQ + klQP;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      cbDir === 'pq' ? 'Avg bits per symbol — truth P coded with Q' : 'Avg bits per symbol — swapped Q coded with P',
      rightBox.x,
      rightBox.y - 22,
    );

    const maxBits = Math.max(2.8, hPQ, hQP) * 1.42;
    const barW = (val: number) => (val / maxBits) * (rightBox.w - 4);
    const rowH = stacked ? 26 : 32;
    const activeBase = cbDir === 'pq' ? hP : hQ;
    const activeKL = cbDir === 'pq' ? klPQ : klQP;
    const activeCross = activeBase + activeKL;
    const ghostBase = cbDir === 'pq' ? hQ : hP;
    const ghostKL = cbDir === 'pq' ? klQP : klPQ;

    const y0 = rightBox.y + 20;
    const drawHBar = (
      y: number,
      label: string,
      seg1: number,
      seg2: number,
      c1: [number, number, number],
      c2: [number, number, number],
      dimmed = false,
      role: 'opt' | 'cross' | 'ghost' = 'opt',
    ) => {
      const w1 = barW(seg1);
      const w2 = barW(seg2);
      const isPBase = (role !== 'ghost' && cbDir === 'pq') || (role === 'ghost' && cbDir === 'qp');
      const spotBase = hlCbH && isPBase;
      const spotTax = hlCbKl && seg2 > 1e-4 && role === 'cross';
      const baseAlpha = spotBase ? 0.98 : hlCbKl ? 0.32 : hlCbH ? 0.28 : dimmed ? 0.34 : 0.88;
      const taxAlpha = spotTax ? 1.0 : hlCbH ? 0.24 : hlCbKl ? 0.42 : dimmed ? 0.32 : 0.92;

      ctx.font = dimmed && !spotBase ? '11px system-ui, -apple-system, sans-serif' : '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, spotBase || spotTax ? 1 : dimmed ? 0.55 : 0.92);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, rightBox.x, y - 4);

      if (spotBase) {
        ctx.fillStyle = rgba(T.blue, 0.22);
        ctx.fillRect(rightBox.x - 3, y - 3, w1 + 6, rowH + 6);
      }
      ctx.fillStyle = rgba(c1, baseAlpha);
      ctx.fillRect(rightBox.x, y, w1, rowH);
      if (seg2 > 1e-4) {
        if (spotTax) {
          ctx.fillStyle = rgba(T.crimson, 0.24);
          ctx.fillRect(rightBox.x + w1 - 2, y - 4, w2 + 6, rowH + 8);
        }
        ctx.fillStyle = rgba(c2, taxAlpha);
        ctx.fillRect(rightBox.x + w1, y, w2, rowH);
        // Subtle hatch inside tax bar for colorblind clarity
        ctx.save();
        ctx.beginPath();
        ctx.rect(rightBox.x + w1, y, w2, rowH);
        ctx.clip();
        ctx.strokeStyle = rgba(T.card, spotTax ? 0.48 : dimmed ? 0.2 : 0.35);
        ctx.lineWidth = spotTax ? 2 : 1.5;
        for (let hx = rightBox.x + w1 - rowH; hx < rightBox.x + w1 + w2 + rowH; hx += 8) {
          ctx.beginPath();
          ctx.moveTo(hx, y + rowH);
          ctx.lineTo(hx + rowH, y);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.strokeStyle = rgba(T.border, 0.85);
      ctx.lineWidth = 1;
      ctx.strokeRect(rightBox.x, y, w1 + w2, rowH);
      if (spotBase) {
        ctx.strokeStyle = rgba(T.blue, 1);
        ctx.lineWidth = 2.4;
        ctx.strokeRect(rightBox.x, y, w1, rowH);
      }
      if (spotTax) {
        ctx.strokeStyle = rgba(T.crimson, 1);
        ctx.lineWidth = 2.6;
        ctx.strokeRect(rightBox.x + w1, y, w2, rowH);
      }

      // Value readout right next to bar
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, dimmed ? 0.65 : 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const total = seg1 + seg2;
      const lbl = seg2 > 0.01 ? `${total.toFixed(2)}b (+${seg2.toFixed(2)})` : `${total.toFixed(2)}b`;
      const tx = rightBox.x + w1 + w2 + 6;
      if (tx + 82 < rightBox.x + rightBox.w + 8) {
        ctx.fillText(lbl, tx, y + rowH / 2);
      } else {
        const tw = ctx.measureText(lbl).width + 8;
        ctx.fillStyle = rgba(T.card, 0.88);
        ctx.fillRect(rightBox.x + w1 + w2 - tw - 2, y + 4, tw, rowH - 8);
        ctx.textAlign = 'right';
        ctx.fillStyle = rgba(T.fg, 0.96);
        ctx.fillText(lbl, rightBox.x + w1 + w2 - 6, y + rowH / 2);
      }
    };

    drawHBar(
      y0,
      cbDir === 'pq' ? `Optimal codebook H(P) = ${hP.toFixed(2)} bits` : `Optimal codebook H(Q) = ${hQ.toFixed(2)} bits`,
      activeBase,
      0,
      cbDir === 'pq' ? T.blue : T.amber,
      T.crimson,
      false,
      'opt',
    );
    drawHBar(
      y0 + rowH + 28,
      cbDir === 'pq'
        ? `Wrong codebook H(P, Q) = H(P) + D_KL(P || Q)`
        : `Swapped codebook H(Q, P) = H(Q) + D_KL(Q || P)`,
      activeBase,
      activeKL,
      cbDir === 'pq' ? T.blue : T.amber,
      T.crimson,
      false,
      'cross',
    );
    drawHBar(
      y0 + 2 * (rowH + 28) + 4,
      cbDir === 'pq'
        ? `Compare reverse: H(Q, P) = ${hQP.toFixed(2)}b  [KL(Q||P)=${klQP.toFixed(2)}b]`
        : `Compare forward: H(P, Q) = ${hPQ.toFixed(2)}b  [KL(P||Q)=${klPQ.toFixed(2)}b]`,
      ghostBase,
      ghostKL,
      cbDir === 'pq' ? T.amber : T.blue,
      T.crimson,
      true,
      'ghost',
    );

    // Axis ticks at bottom of rightBox
    const axY = y0 + 3 * rowH + 62;
    if (axY < rightBox.y + rightBox.h + 14) {
      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.beginPath();
      ctx.moveTo(rightBox.x, axY);
      ctx.lineTo(rightBox.x + rightBox.w, axY);
      ctx.stroke();
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textBaseline = 'top';
      for (let b = 0; b <= Math.floor(maxBits); b += 1) {
        const bx = rightBox.x + barW(b);
        ctx.textAlign = b === 0 ? 'left' : 'center';
        ctx.fillText(`${b}b`, bx, axY + 4);
      }
    }

    // Per-symbol tax mini-strip below bars on desktop (only if space fits)
    if (!stacked && rightBox.y + rightBox.h - (axY + 26) >= 48) {
      const sy = axY + 28;
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.muted, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Per-symbol contribution to D_KL (bits):', rightBox.x, sy);
      const src = cbDir === 'pq' ? pVec : qVec;
      const dst = cbDir === 'pq' ? qVec : pVec;
      const colW = rightBox.w / 4;
      for (let i = 0; i < 4; i++) {
        const term = src[i] * log2(src[i] / Math.max(dst[i], 1e-12));
        if (hlCbKl && term > 0.05) {
          ctx.fillStyle = rgba(T.crimson, 0.14);
          ctx.fillRect(rightBox.x + i * colW - 3, sy + 14, colW - 2, 18);
        }
        ctx.font = hlCbKl && term > 0.05 ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace' : '11px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = term > 0.18 ? rgba(T.crimson, 0.98) : term < -0.05 ? rgba(T.teal, 0.95) : rgba(T.fg, hlCbKl ? 0.92 : 0.85);
        ctx.fillText(`${SYMBOLS[i]}: ${term >= 0 ? '+' : ''}${term.toFixed(2)}`, rightBox.x + i * colW, sy + 17);
      }
    }

    // Update UI readouts
    valCbSkew.textContent = cbSkew.toFixed(2);
    valCbShift.textContent = cbShift.toFixed(2);
    valCbTail.textContent = qVec[3].toFixed(2);
    cbReadout.textContent = `KL(P||Q) = ${klPQ.toFixed(3)}b | KL(Q||P) = ${klQP.toFixed(3)}b | H(P) = ${hP.toFixed(3)}b`;

    const eqKey = `${cbDir}|${pVec.map((x) => x.toFixed(3)).join(',')}|${qVec.map((x) => x.toFixed(3)).join(',')}`;
    if (eqKey !== cbEqKey) {
      cbEqKey = eqKey;
      cbEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Decomposition</span>${renderInlineMath(`H(P,Q) = \\hl{shannon-entropy}{blue}{H(P)} + \\hl{kl-tax}{crimson}{D_{\\mathrm{KL}}(P \\parallel Q)} = \\hl{shannon-entropy}{blue}{${hP.toFixed(2)}} + \\hl{kl-tax}{crimson}{${klPQ.toFixed(2)}} = \\mathbf{${hPQ.toFixed(2)}\\text{ bits}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Asymmetry</span>${renderInlineMath(`\\hl{kl-tax}{crimson}{D_{\\mathrm{KL}}(P \\parallel Q)} = \\hl{kl-tax}{crimson}{\\mathbf{${klPQ.toFixed(3)}}} \\;\\text{ vs. }\\; D_{\\mathrm{KL}}(Q \\parallel P) = \\mathbf{${klQP.toFixed(3)}}`, false)} &nbsp;(active: ${renderInlineMath(`${activeCross.toFixed(2)}\\text{ bits}`, false)})</div>`;
    }
  }

  function updateQFromPointer(ev: PointerEvent) {
    const rect = cbCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    if (draggingQIdx < 0) {
      const idx = Math.floor((lx - cbBarRect.x) / cbBarRect.slotW);
      if (idx < 0 || idx > 3 || ly < cbBarRect.y - 12 || ly > cbBarRect.y + cbBarRect.h + 12) return;
      draggingQIdx = idx;
    }
    const maxProb = Math.max(0.68, ...pVec, ...qVec) * 1.12;
    const rawVal = ((cbBarRect.y + cbBarRect.h - ly) / cbBarRect.h) * maxProb;
    const target = clamp(rawVal, 0.01, 0.91);
    const others = [0, 1, 2, 3].filter((j) => j !== draggingQIdx);
    const otherSum = others.reduce((s, j) => s + qVec[j], 0);
    const rem = 1 - target;
    const next = [...qVec];
    next[draggingQIdx] = target;
    for (const j of others) {
      next[j] = otherSum > 1e-9 ? (qVec[j] / otherSum) * rem : rem / 3;
    }
    qVec = next;
    slCbTail.value = qVec[3].toFixed(2);
    drawCodebook();
  }

  const onCbDown = (ev: PointerEvent) => {
    const rect = cbCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    if (lx < cbBarRect.x || lx > cbBarRect.x + cbBarRect.w || ly < cbBarRect.y - 12 || ly > cbBarRect.y + cbBarRect.h + 12) return;
    cbCanvas.setPointerCapture(ev.pointerId);
    updateQFromPointer(ev);
  };
  const onCbMove = (ev: PointerEvent) => {
    if (draggingQIdx >= 0) updateQFromPointer(ev);
  };
  const onCbUp = () => {
    draggingQIdx = -1;
    drawCodebook();
  };
  cbCanvas.addEventListener('pointerdown', onCbDown);
  cbCanvas.addEventListener('pointermove', onCbMove);
  cbCanvas.addEventListener('pointerup', onCbUp);
  cbCanvas.addEventListener('pointercancel', onCbUp);

  cbDirBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      cbDir = btn.dataset.dir === 'qp' ? 'qp' : 'pq';
      cbDirBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawCodebook();
    });
  });

  cbPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'uniform') {
        cbSkew = 1.4;
        cbShift = 0.0;
        pVec = [0.60, 0.20, 0.12, 0.08];
        qVec = [0.25, 0.25, 0.25, 0.25];
      } else if (p === 'matched') {
        cbSkew = 1.25;
        cbShift = 1.0;
        pVec = [0.50, 0.25, 0.125, 0.125];
        qVec = [0.50, 0.25, 0.125, 0.125];
      } else if (p === 'reversed') {
        cbSkew = 1.2;
        cbShift = -2.0;
        pVec = [0.50, 0.30, 0.15, 0.05];
        qVec = [0.10, 0.15, 0.25, 0.50];
      } else if (p === 'trap') {
        cbSkew = 0.9;
        cbShift = 0.6;
        pVec = [0.40, 0.30, 0.20, 0.10];
        qVec = [0.49, 0.30, 0.20, 0.01];
      }
      slCbSkew.value = cbSkew.toFixed(2);
      slCbShift.value = cbShift.toFixed(2);
      slCbTail.value = qVec[3].toFixed(2);
      drawCodebook();
    });
  });

  slCbSkew.addEventListener('input', () => {
    cbSkew = Number(slCbSkew.value);
    pVec = computePFromSkew(cbSkew);
    drawCodebook();
  });
  slCbShift.addEventListener('input', () => {
    cbShift = Number(slCbShift.value);
    qVec = computeQFromTilt(cbShift, Number(slCbTail.value));
    drawCodebook();
  });
  slCbTail.addEventListener('input', () => {
    const tail = Number(slCbTail.value);
    qVec = computeQFromTilt(cbShift, tail);
    drawCodebook();
  });

  // =========================================================================
  // Stage 02 — Typical Sets & Arithmetic Coding (MacKay's [0, 1] Zoom)
  // =========================================================================
  const typCanvas = q<HTMLCanvasElement>('#canvas-typical');
  const typPresetBtns = qa<HTMLButtonElement>('.typ-preset');
  const typActBtns = qa<HTMLButtonElement>('.typ-act');
  const slTypP = q<HTMLInputElement>('#sl-typ-p');
  const slTypN = q<HTMLInputElement>('#sl-typ-n');
  const valTypP = q<HTMLElement>('#val-typ-p');
  const valTypN = q<HTMLElement>('#val-typ-n');
  const typReadout = q<HTMLElement>('#typ-readout');
  const typEq = q<HTMLElement>('#typ-eq');

  let typP = 0.80;
  let typN = 24;
  let typSeq: number[] = [1, 1, 0, 1, 1];
  let typRng = createSeededRng(202607);
  let typEqKey = '';

  function drawTypical() {
    const rectW = Math.max(260, Math.floor(typCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 510 : 335;
    syncCanvasHeight(typCanvas, cssH);
    const { ctx, w, h } = fitCanvas(typCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: 18, y: padT, w: w - 36, h: 195 }
      : { x: 18, y: padT, w: (w - 36 - 46) * 0.46, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 52, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 46, y: padT, w: w - (leftBox.x + leftBox.w + 46) - padR, h: h - padT - padB };

    // --- Left panel: 5-level Dasher / arithmetic-coding [0, 1] zoom ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Arithmetic zoom: "${typSeq.join('')}"`, leftBox.x, leftBox.y - 22);

    const depth = typSeq.length;
    const stripH = Math.min(26, (leftBox.h - 28) / (depth + 1) - 10);
    const gapY = depth > 0 ? (leftBox.h - 18 - (depth + 1) * stripH) / depth : 10;

    let lo = 0;
    let hi = 1;
    let prevX1 = leftBox.x;
    let prevX2 = leftBox.x + leftBox.w;
    let prevBotY = leftBox.y;

    for (let d = 0; d <= depth; d++) {
      const y = leftBox.y + d * (stripH + gapY);
      const splitX = leftBox.x + typP * leftBox.w;

      // Connector trapezoid zooming from previous active slice to full width
      if (d > 0) {
        ctx.fillStyle = rgba(typSeq[d - 1] === 1 ? T.teal : T.amber, 0.14);
        ctx.beginPath();
        ctx.moveTo(prevX1, prevBotY);
        ctx.lineTo(prevX2, prevBotY);
        ctx.lineTo(leftBox.x + leftBox.w, y);
        ctx.lineTo(leftBox.x, y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(typSeq[d - 1] === 1 ? T.teal : T.amber, 0.48);
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Current strip partitioned into [1: p] and [0: 1-p]
      const nextBit = d < depth ? typSeq[d] : -1;
      ctx.fillStyle = rgba(T.teal, nextBit === 1 ? 0.65 : 0.25);
      ctx.fillRect(leftBox.x, y, splitX - leftBox.x, stripH);
      ctx.fillStyle = rgba(T.amber, nextBit === 0 ? 0.65 : 0.25);
      ctx.fillRect(splitX, y, leftBox.x + leftBox.w - splitX, stripH);

      ctx.strokeStyle = rgba(T.border, 0.9);
      ctx.lineWidth = 1;
      ctx.strokeRect(leftBox.x, y, leftBox.w, stripH);
      ctx.strokeStyle = rgba(T.fg, 0.45);
      ctx.beginPath();
      ctx.moveTo(splitX, y);
      ctx.lineTo(splitX, y + stripH);
      ctx.stroke();

      // Label inside strip
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      if (splitX - leftBox.x > 26) {
        ctx.fillStyle = nextBit === 1 ? rgba(T.card, 0.98) : rgba(T.fg, 0.85);
        ctx.fillText('1', (leftBox.x + splitX) / 2, y + stripH / 2);
      }
      if (leftBox.x + leftBox.w - splitX > 26) {
        ctx.fillStyle = nextBit === 0 ? rgba(T.card, 0.98) : rgba(T.fg, 0.85);
        ctx.fillText('0', (splitX + leftBox.x + leftBox.w) / 2, y + stripH / 2);
      }

      if (d < depth) {
        const bit = typSeq[d];
        const span = hi - lo;
        if (bit === 1) {
          hi = lo + span * typP;
          prevX1 = leftBox.x;
          prevX2 = splitX;
        } else {
          lo = lo + span * typP;
          prevX1 = splitX;
          prevX2 = leftBox.x + leftBox.w;
        }
        prevBotY = y + stripH;
      }
    }

    const seqWidth = hi - lo;
    const seqBits = -log2(seqWidth);
    const hBin = entropyBits([typP, 1 - typP]);
    const expBits = depth * hBin;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const footY = leftBox.y + depth * (stripH + gapY) + stripH + 6;
    ctx.fillText(`width = ${seqWidth.toFixed(4)} (${seqBits.toFixed(2)}b vs d·H = ${expBits.toFixed(2)}b)`, leftBox.x, footY);

    // --- Right panel: Typical set of n flips ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Typical set (n = ${typN}) — mass vs. surprise/flip`, rightBox.x, rightBox.y - 22);

    const eps = 0.12;
    const probs: number[] = [];
    const surps: number[] = [];
    const isTyp: boolean[] = [];
    let typMass = 0;
    let logTypCount = -Infinity;
    for (let k = 0; k <= typN; k++) {
      const lp = binomPmfLog(k, typN, typP);
      const pr = Math.exp(lp);
      const sp = -(k * log2(typP) + (typN - k) * log2(1 - typP)) / typN;
      const flag = Math.abs(sp - hBin) <= eps;
      probs.push(pr);
      surps.push(sp);
      isTyp.push(flag);
      if (flag) {
        typMass += pr;
        const lc = LOG_FACT_TYP[typN] - LOG_FACT_TYP[k] - LOG_FACT_TYP[typN - k];
        if (logTypCount === -Infinity) logTypCount = lc;
        else {
          const m = Math.max(logTypCount, lc);
          logTypCount = m + Math.log(Math.exp(logTypCount - m) + Math.exp(lc - m));
        }
      }
    }

    const maxMass = Math.max(0.12, ...probs) * 1.18;
    const maxSurp = Math.max(1.2, hBin * 1.5, ...surps.filter((v) => Number.isFinite(v))) * 1.06;
    const toRX = (k: number) => rightBox.x + ((k + 0.5) / (typN + 1)) * rightBox.w;
    const toRY = (m: number) => rightBox.y + rightBox.h - (m / maxMass) * rightBox.h;
    const toSY = (s: number) => rightBox.y + rightBox.h - (clamp(s, 0, maxSurp) / maxSurp) * rightBox.h;

    // Horizontal grid + left y-axis label
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= 2; g++) {
      const val = (maxMass * g) / 2.3;
      const gy = toRY(val);
      ctx.beginPath();
      ctx.moveTo(rightBox.x, gy);
      ctx.lineTo(rightBox.x + rightBox.w, gy);
      ctx.stroke();
      ctx.fillText(val.toFixed(2), rightBox.x - 5, gy);
    }

    // Bars for P(K = k)
    const hlTypH = activeHl === 'shannon-entropy';
    const hlTypSet = activeHl === 'typical-set-size';
    const hlTypSurp = activeHl === 'sample-surprise';
    const typDim = hlTypH || hlTypSet || hlTypSurp;
    const barW = Math.max(2, (rightBox.w / (typN + 1)) * 0.78);
    let typKMin = typN + 1;
    let typKMax = -1;
    for (let k = 0; k <= typN; k++) {
      if (isTyp[k]) {
        if (k < typKMin) typKMin = k;
        if (k > typKMax) typKMax = k;
      }
    }
    if (hlTypSet && typKMax >= typKMin) {
      const bx1 = toRX(typKMin) - barW / 2 - 2;
      const bx2 = toRX(typKMax) + barW / 2 + 2;
      ctx.fillStyle = rgba(T.teal, 0.13);
      ctx.fillRect(bx1, rightBox.y, bx2 - bx1, rightBox.h);
      ctx.strokeStyle = rgba(T.teal, 0.9);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx1, rightBox.y + 8);
      ctx.lineTo(bx1, rightBox.y + 2);
      ctx.lineTo(bx2, rightBox.y + 2);
      ctx.lineTo(bx2, rightBox.y + 8);
      ctx.stroke();
    }
    for (let k = 0; k <= typN; k++) {
      const bx = toRX(k) - barW / 2;
      const by = toRY(probs[k]);
      const barAlpha = isTyp[k]
        ? hlTypSet
          ? 0.95
          : typDim
            ? 0.34
            : 0.78
        : hlTypSet
          ? 0.2
          : typDim
            ? 0.24
            : 0.52;
      ctx.fillStyle = isTyp[k] ? rgba(T.teal, barAlpha) : rgba(T.amber, barAlpha);
      ctx.fillRect(bx, by, barW, rightBox.y + rightBox.h - by);
      if (hlTypSet && isTyp[k]) {
        ctx.strokeStyle = rgba(T.teal, 1);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, barW, rightBox.y + rightBox.h - by);
      }
    }

    // Horizontal dashed H(p) line
    const hy = toSY(hBin);
    if (hlTypH) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.25);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, hy);
      ctx.lineTo(rightBox.x + rightBox.w, hy);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.blue, hlTypH ? 1 : typDim ? 0.36 : 0.85);
    ctx.lineWidth = hlTypH ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, hy);
    ctx.lineTo(rightBox.x + rightBox.w, hy);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.blue, hlTypH ? 1 : typDim ? 0.48 : 0.98);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`H(p)=${hBin.toFixed(2)}b`, rightBox.x + 4, Math.max(rightBox.y + 12, hy - 3));

    // Surprise per flip dashed curve
    if (hlTypSurp) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.22);
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = 0; k <= typN; k++) {
        const sx = toRX(k);
        const sy = toSY(surps[k]);
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([6, 3]);
    ctx.strokeStyle = rgba(T.crimson, hlTypSurp ? 1 : typDim ? 0.3 : 0.94);
    ctx.lineWidth = hlTypSurp ? 3.0 : 1.9;
    ctx.beginPath();
    for (let k = 0; k <= typN; k++) {
      const sx = toRX(k);
      const sy = toSY(surps[k]);
      if (k === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.restore();

    // Mark single most likely string (k = n if p >= 0.5 else 0)
    const mlk = typP >= 0.5 ? typN : 0;
    const mx = toRX(mlk);
    const my = toRY(probs[mlk]);
    if (hlTypSurp) {
      ctx.beginPath();
      ctx.arc(mx, my, 9, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.crimson, 0.26);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(mx, my, hlTypSurp ? 5.2 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, typDim && !hlTypSurp ? 0.42 : 1);
    ctx.fill();
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.crimson, typDim && !hlTypSurp ? 0.45 : 0.98);
    ctx.textAlign = typP >= 0.5 ? 'right' : 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(typP >= 0.5 ? 'all-1s' : 'all-0s', typP >= 0.5 ? mx - 4 : mx + 4, Math.min(rightBox.y + rightBox.h - 14, my - 5));

    // X-axis ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, Math.round(typN / 2), typN].forEach((kv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`k=${kv}`, toRX(kv), rightBox.y + rightBox.h + 6);
    });

    const allOnesProb = Math.pow(Math.max(typP, 1 - typP), typN);
    const log2TypCount = logTypCount > -Infinity ? logTypCount / LOG2 : 0;
    const nH = typN * hBin;

    valTypP.textContent = `p = ${typP.toFixed(2)}`;
    valTypN.textContent = `n = ${typN}`;
    typReadout.textContent = `H(p) = ${hBin.toFixed(3)}b | typical mass = ${(typMass * 100).toFixed(1)}% | peak 1-str = ${(allOnesProb * 100).toFixed(2)}%`;

    const eqKey = `${typP.toFixed(2)}|${typN}|${typSeq.join('')}`;
    if (eqKey !== typEqKey) {
      typEqKey = eqKey;
      typEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Dasher Zoom</span>${renderInlineMath(`\\text{width}(\\texttt{${typSeq.join('')}}) = ${seqWidth.toFixed(4)} \\implies \\hl{sample-surprise}{crimson}{-\\tfrac{1}{${depth}}\\log_2 w = ${(seqBits / Math.max(1, depth)).toFixed(2)}\\text{ b/flip}}`, false)} &nbsp;(avg ${renderInlineMath(`${depth} \\hl{shannon-entropy}{blue}{H(p)} = ${expBits.toFixed(2)}\\text{b}`, false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Typical Set</span>${renderInlineMath(`\\hl{typical-set-size}{teal}{|T_{0.12}^{(${typN})}| \\approx 2^{${log2TypCount.toFixed(1)}}}`, false)} vs. ${renderInlineMath(`\\hl{typical-set-size}{teal}{2^{n H(p)} = 2^{${nH.toFixed(1)}}}`, false)} &nbsp;(mass ${renderInlineMath(`${(typMass * 100).toFixed(1)}\\%`, false)})</div>`;
    }
  }

  typPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      typP = Number(btn.dataset.p ?? 0.8);
      slTypP.value = typP.toFixed(2);
      drawTypical();
    });
  });

  typActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'one') {
        typSeq = [...typSeq.slice(-4), 1];
      } else if (act === 'zero') {
        typSeq = [...typSeq.slice(-4), 0];
      } else if (act === 'all1') {
        typSeq = [1, 1, 1, 1, 1];
      } else if (act === 'draw') {
        typSeq = [0, 1, 2, 3, 4].map(() => (typRng() < typP ? 1 : 0));
      }
      drawTypical();
    });
  });

  slTypP.addEventListener('input', () => {
    typP = Number(slTypP.value);
    drawTypical();
  });
  slTypN.addEventListener('input', () => {
    typN = Number(slTypN.value);
    drawTypical();
  });

  // =========================================================================
  // Stage 03 — Jaynes' Maximum Entropy Loaded Die & Multiplicity
  // =========================================================================
  const meCanvas = q<HTMLCanvasElement>('#canvas-maxent');
  const meModeBtns = qa<HTMLButtonElement>('.me-mode');
  const mePresetBtns = qa<HTMLButtonElement>('.me-preset');
  const slMeMu = q<HTMLInputElement>('#sl-me-mu');
  const slMeVar = q<HTMLInputElement>('#sl-me-var');
  const slMeN = q<HTMLInputElement>('#sl-me-n');
  const ctrlMeVar = q<HTMLElement>('#ctrl-me-var');
  const valMeMu = q<HTMLElement>('#val-me-mu');
  const valMeVar = q<HTMLElement>('#val-me-var');
  const valMeN = q<HTMLElement>('#val-me-n');
  const meReadout = q<HTMLElement>('#me-readout');
  const meEq = q<HTMLElement>('#me-eq');

  let meMode: 'none' | 'mean' | 'meanvar' = 'mean';
  let meMu = 4.5;
  let meVar = 1.2;
  let meN = 100;
  let meEqKey = '';

  function syncMeControlState() {
    slMeMu.disabled = meMode === 'none';
    const showVar = meMode === 'meanvar';
    slMeVar.disabled = !showVar;
    ctrlMeVar.style.opacity = showVar ? '1' : '0.45';
    meModeBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === meMode ? 'true' : 'false'));
  }

  function drawMaxEnt() {
    syncMeControlState();
    const rectW = Math.max(260, Math.floor(meCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 500 : 325;
    syncCanvasHeight(meCanvas, cssH);
    const { ctx, w, h } = fitCanvas(meCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 190 }
      : { x: padL, y: padT, w: (w - padL - padR - 40) * 0.56, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL, y: leftBox.y + leftBox.h + 52, w: w - padL - padR, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 40, y: padT, w: w - (leftBox.x + leftBox.w + 40) - padR, h: h - padT - padB };

    let pMe: number[] = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];
    let lam1 = 0;
    let lam2 = 0;
    const bounds = feasibleVarBounds(meMu);
    const clampedVar = clamp(meVar, bounds.lo, bounds.hi);

    if (meMode === 'mean') {
      const sol = solveMaxEntMean(meMu);
      pMe = sol.p;
      lam1 = sol.lam1;
    } else if (meMode === 'meanvar') {
      const sol = solveMaxEntMeanVar(meMu, clampedVar);
      pMe = sol.p;
      lam1 = sol.lam1;
      lam2 = sol.lam2;
    }

    const rival = buildRivalDie(meMode, meMu, clampedVar);
    const hMaxCeil = Math.log(6);
    const hMeNat = entropyNats(pMe);
    const hRvNat = entropyNats(rival.p);
    const hMeBits = hMeNat / LOG2;
    const hRvBits = hRvNat / LOG2;
    const dHNat = Math.max(0, hMeNat - hRvNat);
    const log10Ratio = (meN * dHNat) / LOG10;

    // --- Left panel: 6-sided die distribution ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleLeft =
      meMode === 'none'
        ? 'No constraints -> Uniform die'
        : meMode === 'mean'
          ? `Pinned mean μ = ${meMu.toFixed(2)} -> Boltzmann ramp`
          : `Pinned μ=${meMu.toFixed(2)}, σ²=${clampedVar.toFixed(2)} -> Gaussian`;
    ctx.fillText(titleLeft, leftBox.x, leftBox.y - 22);

    const maxP = Math.max(0.45, ...pMe, ...rival.p) * 1.15;
    const toLY = (v: number) => leftBox.y + leftBox.h - (v / maxP) * leftBox.h;
    const slotW = leftBox.w / 6;

    // Grid
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const gv of [0, 0.2, 0.4, 0.6]) {
      if (gv > maxP) continue;
      const gy = toLY(gv);
      ctx.beginPath();
      ctx.moveTo(leftBox.x, gy);
      ctx.lineTo(leftBox.x + leftBox.w, gy);
      ctx.stroke();
      ctx.fillText(gv.toFixed(1), leftBox.x - 5, gy);
    }

    // Bars (MaxEnt filled + rival outline)
    const hlMeKernel = activeHl === 'maxent-kernel';
    const hlMeMult = activeHl === 'multiplicity-ratio';
    const hlMeGap = activeHl === 'entropy-gap';
    const meDim = hlMeKernel || hlMeMult || hlMeGap;
    const bw = slotW * 0.62;
    for (let i = 0; i < 6; i++) {
      const cx = leftBox.x + (i + 0.5) * slotW;
      const bx = cx - bw / 2;
      const by = toLY(pMe[i]);
      if (hlMeMult) {
        ctx.fillStyle = rgba(T.teal, 0.2);
        ctx.fillRect(bx - 3, by - 3, bw + 6, leftBox.y + leftBox.h - by + 3);
      }
      ctx.fillStyle = rgba(T.teal, hlMeMult ? 0.92 : hlMeGap ? 0.5 : hlMeKernel ? 0.34 : 0.72);
      ctx.fillRect(bx, by, bw, leftBox.y + leftBox.h - by);
      ctx.strokeStyle = rgba(T.teal, hlMeMult ? 1 : hlMeKernel ? 0.42 : 0.98);
      ctx.lineWidth = hlMeMult ? 2.2 : 1;
      ctx.strokeRect(bx, by, bw, leftBox.y + leftBox.h - by);

      // Rival dashed/amber marker bar
      if (rival.p[i] > 1e-4) {
        const ry = toLY(rival.p[i]);
        if (hlMeGap) {
          ctx.strokeStyle = rgba(T.amber, 0.32);
          ctx.lineWidth = 6.5;
          ctx.strokeRect(bx + 3, ry, bw - 6, Math.max(2, leftBox.y + leftBox.h - ry));
        }
        ctx.strokeStyle = rgba(T.amber, hlMeGap ? 1 : meDim ? 0.3 : 0.98);
        ctx.lineWidth = hlMeGap ? 3.0 : 2.4;
        ctx.strokeRect(bx + 3, ry, bw - 6, Math.max(2, leftBox.y + leftBox.h - ry));
      }

      // Face number
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(String(FACES[i]), cx, leftBox.y + leftBox.h + 6);
    }

    // Smooth continuous envelope curve
    const zGrid: number[] = [];
    for (let s = 0; s <= 100; s++) {
      const x = 0.65 + (s / 100) * 5.7;
      zGrid.push(-(lam1 * x + lam2 * x * x));
    }
    const maxG = Math.max(...zGrid);
    const exps = zGrid.map((v) => Math.exp(v - maxG));
    // Match normalization over discrete integer sum
    let discSum = 0;
    for (let k = 1; k <= 6; k++) discSum += Math.exp(-(lam1 * k + lam2 * k * k) - maxG);
    const traceEnv = () => {
      ctx.beginPath();
      for (let s = 0; s <= 100; s++) {
        const x = 0.65 + (s / 100) * 5.7;
        const val = exps[s] / discSum;
        const px = leftBox.x + ((x - 0.5) / 6) * leftBox.w;
        const py = toLY(clamp(val, 0, maxP * 1.05));
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    };
    if (hlMeKernel) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.26);
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      traceEnv();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.blue, hlMeKernel ? 1 : meDim ? 0.34 : 0.95);
    ctx.lineWidth = hlMeKernel ? 3.0 : 2.0;
    traceEnv();
    ctx.restore();

    // Mean pin marker triangle on x-axis
    const muTarget = meMode === 'none' ? 3.5 : meMu;
    const muX = leftBox.x + ((muTarget - 0.5) / 6) * leftBox.w;
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.beginPath();
    ctx.moveTo(muX, leftBox.y + leftBox.h + 1);
    ctx.lineTo(muX - 5, leftBox.y + leftBox.h + 8);
    ctx.lineTo(muX + 5, leftBox.y + leftBox.h + 8);
    ctx.closePath();
    ctx.fill();

    // --- Right panel: Entropy / Log-multiplicity comparison ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Entropy H(p) & multiplicity ratio', rightBox.x, rightBox.y - 22);

    const maxH = hMaxCeil * 1.62;
    const toRY = (hVal: number) => rightBox.y + rightBox.h - (hVal / maxH) * rightBox.h;
    const cols = [
      { label: 'MaxEnt', val: hMeNat, col: T.teal },
      { label: 'Rival', val: hRvNat, col: T.amber },
    ];
    const rSlot = rightBox.w / 2;
    const rbw = Math.min(54, rSlot * 0.56);

    // Ceiling line log(6)
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.muted, 0.85);
    ctx.lineWidth = 1.4;
    const ceilY = toRY(hMaxCeil);
    ctx.beginPath();
    ctx.moveTo(rightBox.x, ceilY);
    ctx.lineTo(rightBox.x + rightBox.w, ceilY);
    ctx.stroke();
    ctx.restore();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('log(6)=1.79 nats (2.58b)', rightBox.x + rightBox.w, ceilY - 4);

    cols.forEach((c, idx) => {
      const cx = rightBox.x + (idx + 0.5) * rSlot;
      const by = toRY(c.val);
      const isMaxCol = idx === 0;
      const spotCol = (hlMeMult && isMaxCol) || (hlMeGap && !isMaxCol);
      const colAlpha = spotCol ? 0.98 : hlMeGap && isMaxCol ? 0.55 : meDim ? 0.34 : 0.82;
      if (spotCol) {
        ctx.fillStyle = rgba(c.col, 0.2);
        ctx.fillRect(cx - rbw / 2 - 4, by - 4, rbw + 8, rightBox.y + rightBox.h - by + 4);
      }
      ctx.fillStyle = rgba(c.col, colAlpha);
      ctx.fillRect(cx - rbw / 2, by, rbw, rightBox.y + rightBox.h - by);
      if (spotCol) {
        ctx.strokeStyle = rgba(c.col, 1);
        ctx.lineWidth = 2.4;
        ctx.strokeRect(cx - rbw / 2, by, rbw, rightBox.y + rightBox.h - by);
      }
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, meDim && !spotCol ? 0.55 : 0.95);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${(c.val / LOG2).toFixed(2)}b`, cx, Math.min(rightBox.y + rightBox.h - 16, by + 6));
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.textBaseline = 'top';
      ctx.fillText(c.label, cx, rightBox.y + rightBox.h + 6);
    });

    // Vertical gap bracket showing H_nat(p*) - H_nat(q) when entropy-gap is highlighted
    if (hlMeGap && dHNat > 0.01) {
      const yTop = toRY(hMeNat);
      const yBot = toRY(hRvNat);
      const gx = rightBox.x + rSlot;
      const x1 = rightBox.x + 0.5 * rSlot + rbw / 2 + 2;
      const x2 = rightBox.x + 1.5 * rSlot - rbw / 2 - 2;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(T.amber, 0.78);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x1, yTop);
      ctx.lineTo(gx + 10, yTop);
      ctx.moveTo(gx - 10, yBot);
      ctx.lineTo(x2, yBot);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = rgba(T.amber, 1);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gx, yTop + 1);
      ctx.lineTo(gx, yBot - 1);
      ctx.moveTo(gx - 4, yTop + 5);
      ctx.lineTo(gx, yTop + 1);
      ctx.lineTo(gx + 4, yTop + 5);
      ctx.moveTo(gx - 4, yBot - 5);
      ctx.lineTo(gx, yBot - 1);
      ctx.lineTo(gx + 4, yBot - 5);
      ctx.stroke();

      const gapLbl = `ΔH=${dHNat.toFixed(2)}`;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      const tw = ctx.measureText(gapLbl).width + 8;
      const gy = (yTop + yBot) / 2;
      ctx.fillStyle = rgba(T.card, 0.94);
      ctx.strokeStyle = rgba(T.amber, 0.95);
      ctx.lineWidth = 1.2;
      ctx.fillRect(gx - tw / 2, gy - 9, tw, 18);
      ctx.strokeRect(gx - tw / 2, gy - 9, tw, 18);
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gapLbl, gx, gy);
    }

    // Ratio pill badge neatly in the headroom above log(6)
    const badgeY = rightBox.y + 6;
    const bwBadge = Math.min(rightBox.w - 4, 210);
    const bxBadge = rightBox.x + (rightBox.w - bwBadge) / 2;
    if (hlMeMult) {
      ctx.fillStyle = rgba(T.teal, 0.22);
      ctx.fillRect(bxBadge - 4, badgeY - 4, bwBadge + 8, 40);
    }
    ctx.fillStyle = rgba(T.surface, hlMeMult ? 0.98 : 0.92);
    ctx.strokeStyle = rgba(T.teal, hlMeMult ? 1 : meDim ? 0.45 : 0.72);
    ctx.lineWidth = hlMeMult ? 2.4 : 1.2;
    ctx.fillRect(bxBadge, badgeY, bwBadge, 32);
    ctx.strokeRect(bxBadge, badgeY, bwBadge, 32);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.teal, meDim && !hlMeMult ? 0.52 : 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`W*/W ≈ ${formatPower10(log10Ratio)} (N=${meN})`, bxBadge + bwBadge / 2, badgeY + 16);

    // Update UI controls & readouts
    valMeMu.textContent = meMode === 'none' ? 'free (3.50)' : `μ = ${meMu.toFixed(2)}`;
    valMeVar.textContent = meMode === 'meanvar' ? `σ² = ${clampedVar.toFixed(2)}` : 'free';
    valMeN.textContent = `N = ${meN}`;
    const uShape = meMode === 'meanvar' && lam2 < -1e-3 ? ' | U-shaped (σ² > Uniform!)' : '';
    meReadout.textContent = `H* = ${hMeBits.toFixed(3)}b vs ${rival.label}: ${hRvBits.toFixed(3)}b | W*/W ≈ ${formatPower10(log10Ratio)}${uShape}`;

    const eqKey = `${meMode}|${meMu.toFixed(2)}|${clampedVar.toFixed(2)}|${meN}`;
    if (eqKey !== meEqKey) {
      meEqKey = eqKey;
      const distLaw =
        meMode === 'none'
          ? 'p^*(k) = \\hl{maxent-kernel}{blue}{1/6}'
          : meMode === 'mean'
            ? `p^*(k) \\propto \\hl{maxent-kernel}{blue}{\\exp(${(-lam1).toFixed(3)}\\,k)}`
            : `p^*(k) \\propto \\hl{maxent-kernel}{blue}{\\exp(${(-lam1).toFixed(2)}\\,k ${-lam2 >= 0 ? '+' : ''}${(-lam2).toFixed(2)}\\,k^2)}`;
      meEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">MaxEnt Law</span>${renderInlineMath(distLaw, false)} &nbsp;(entropy ${renderInlineMath(`${hMeBits.toFixed(3)}\\text{ bits}`, false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Multiplicity</span>${renderInlineMath(`\\hl{multiplicity-ratio}{teal}{\\frac{W(p^*)}{W(q)}} \\approx e^{${meN}\\cdot \\hl{entropy-gap}{amber}{${dHNat.toFixed(3)}}} \\approx \\hl{multiplicity-ratio}{teal}{${formatPower10Tex(log10Ratio)}}`, false)}</div>`;
    }
  }

  meModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      meMode = m === 'none' || m === 'meanvar' ? m : 'mean';
      drawMaxEnt();
    });
  });

  mePresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.preset;
      if (p === 'jaynes45') {
        meMode = 'mean';
        meMu = 4.5;
      } else if (p === 'decay') {
        meMode = 'mean';
        meMu = 2.2;
      } else if (p === 'bell') {
        meMode = 'meanvar';
        meMu = 3.5;
        meVar = 1.2;
      }
      slMeMu.value = meMu.toFixed(2);
      slMeVar.value = meVar.toFixed(2);
      drawMaxEnt();
    });
  });

  slMeMu.addEventListener('input', () => {
    meMu = Number(slMeMu.value);
    const bounds = feasibleVarBounds(meMu);
    if (meVar < bounds.lo || meVar > bounds.hi) {
      meVar = clamp(meVar, bounds.lo, bounds.hi);
      slMeVar.value = meVar.toFixed(2);
    }
    drawMaxEnt();
  });
  slMeVar.addEventListener('input', () => {
    meVar = Number(slMeVar.value);
    drawMaxEnt();
  });
  slMeN.addEventListener('input', () => {
    meN = Number(slMeN.value);
    drawMaxEnt();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-cb-p').style.background = rgba(T.blue, 0.85);
    q('#sw-cb-q').style.background = rgba(T.amber, 0.85);
    q('#sw-cb-kl').style.background = rgba(T.crimson, 0.92);
    q('#sw-typ-band').style.background = rgba(T.teal, 0.78);
    q('#sw-typ-bar').style.background = rgba(T.amber, 0.65);
    q('#sw-typ-surp').style.borderColor = rgba(T.crimson, 0.95);
    q('#sw-me-max').style.background = rgba(T.teal, 0.78);
    q('#sw-me-env').style.borderColor = rgba(T.blue, 0.95);
    q('#sw-me-rival').style.background = rgba(T.amber, 0.95);
  }

  function redrawAll() {
    syncSwatches();
    drawCodebook();
    drawTypical();
    drawMaxEnt();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(cbCanvas.getBoundingClientRect().width));

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawCodebook();
    drawTypical();
    drawMaxEnt();
  });

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([cbCanvas, typCanvas, meCanvas], () => {
    const nextW = Math.max(260, Math.floor(cbCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    cbCanvas.removeEventListener('pointerdown', onCbDown);
    cbCanvas.removeEventListener('pointermove', onCbMove);
    cbCanvas.removeEventListener('pointerup', onCbUp);
    cbCanvas.removeEventListener('pointercancel', onCbUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
