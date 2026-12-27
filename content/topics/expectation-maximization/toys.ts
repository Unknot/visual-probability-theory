import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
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

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function mixRgb(weights: number[], colors: RGB[], alpha = 1): string {
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < weights.length; i++) {
    r += weights[i] * colors[i][0];
    g += weights[i] * colors[i][1];
    b += weights[i] * colors[i][2];
  }
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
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

function mvn2Pdf(x: number, y: number, mx: number, my: number, sxx: number, sxy: number, syy: number): number {
  const det = Math.max(1e-9, sxx * syy - sxy * sxy);
  const dx = x - mx;
  const dy = y - my;
  const quad = (syy * dx * dx - 2 * sxy * dx * dy + sxx * dy * dy) / det;
  return Math.exp(-0.5 * quad) / (2 * Math.PI * Math.sqrt(det));
}

function traceEllipse2(
  ctx: CanvasRenderingContext2D,
  mx: number,
  my: number,
  sxx: number,
  sxy: number,
  syy: number,
  c: number,
  toX: (x: number) => number,
  toY: (y: number) => number,
): void {
  const l11 = Math.sqrt(Math.max(1e-9, sxx));
  const l21 = sxy / l11;
  const l22 = Math.sqrt(Math.max(1e-9, syy - l21 * l21));
  ctx.beginPath();
  for (let k = 0; k <= 72; k++) {
    const th = (k / 72) * Math.PI * 2;
    const u = Math.cos(th) * c;
    const v = Math.sin(th) * c;
    const px = toX(mx + l11 * u);
    const py = toY(my + l21 * u + l22 * v);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'em-q1':
    'In $\\ell(\\theta) = \\mathcal{L}(q, \\theta) + D_{\\mathrm{KL}}(q \\parallel p)$, Gibbs&rsquo; inequality ensures $D_{\\mathrm{KL}} \\ge 0$ everywhere. Setting $q(Z) = p(Z \\mid \\mathbf{x}, \\theta^{(t)})$ zeroes the KL gap so the ELBO touches $\\ell(\\theta^{(t)})$, and maximizing $\\mathcal{L}(q, \\theta)$ forces $\\ell(\\theta^{(t+1)}) \\ge \\mathcal{L}(q, \\theta^{(t+1)}) \\ge \\ell(\\theta^{(t)})$.',
  'em-q2':
    'A Gaussian mixture log-likelihood is non-convex, so poor initializations can trap EM on a strictly lower local plateau where two clusters merge while another splits. In addition, without a covariance floor $\\epsilon I_2$ or prior, collapsing one Gaussian onto a single point sends $\\det\\Sigma_k \\to 0$ and $\\ell \\to +\\infty$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'responsibility-weight': {
    label: 'Posterior Responsibility',
    tip: 'Measures how much bell $k$ explains dot $x_i$ relative to competing bells; keeping $r_{ik} \\in (0,1)$ fractional prevents hard cuts from chopping off overlapping tails.',
    color: 'teal',
  },
  'weighted-fulcrum': {
    label: 'Weighted Center of Mass',
    tip: 'Each dot pulls bell $k$ in proportion to its responsibility $r_{ik}$, so the new center $\\mu_k^{\\mathrm{new}}$ balances the weighted cloud like a seesaw fulcrum.',
    color: 'amber',
  },
  'covariance-ellipse': {
    label: 'Weighted Covariance Matrix',
    tip: "Reshapes cluster $k$'s ellipse by averaging outer products around $\\boldsymbol{\\mu}_k^{\\mathrm{new}}$ weighted by $r_{ik}$, capturing both spread and tilt of overlapping diagonal clouds.",
    color: 'blue',
  },
  'covariance-floor': {
    label: 'Covariance Regularizer',
    tip: 'Adds a tiny isotropic floor $+\\epsilon I_2$ so no Gaussian can collapse onto a single dot, preventing $\\det\\Sigma_k \\to 0$ from spiking likelihood to $+\\infty$.',
    color: 'crimson',
  },
  'log-evidence': {
    label: 'Marginal Log-Evidence',
    tip: 'Evaluates the true mixture log-likelihood $\\ell(\\theta) = \\log p(\\mathbf{x} \\mid \\theta)$ after summing out hidden labels $Z$; non-convex ridges create local traps that EM cannot leap over.',
    color: 'blue',
  },
  'elbo-bound': {
    label: 'ELBO Lower Bound',
    tip: 'Forms a tractable concave scaffold $\\mathcal{L}(q, \\theta) = -\\mathcal{F}(q, \\theta)$ sitting safely below $\\ell(\\theta)$; the M-step leaps to its peak knowing $\\ell$ can only rise.',
    color: 'teal',
  },
  'kl-gap': {
    label: 'KL Divergence Gap',
    tip: 'Measures how badly guessed labels $q(Z)$ mismatch the true posterior $p(Z \\mid \\mathbf{x}, \\theta)$; always $\\ge 0$, it collapses to zero on every exact E-step.',
    color: 'crimson',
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
  // Stage 01 — 1D Soft-Label Seesaw (Responsibilities & Fulcrums)
  // =========================================================================
  const em1Canvas = q<HTMLCanvasElement>('#canvas-em-1d');
  const em1ModeBtns = qa<HTMLButtonElement>('.em1-mode');
  const em1PresetBtns = qa<HTMLButtonElement>('.em1-preset');
  const em1ActBtns = qa<HTMLButtonElement>('.em1-act');
  const em1Readout = q<HTMLElement>('#em1-readout');
  const em1Eq = q<HTMLElement>('#em1-eq');

  const EM1_DATASETS: Record<string, { x: number[]; mu0: [number, number]; sd0: [number, number]; pi0: [number, number] }> = {
    overlap: {
      x: [-2.35, -1.92, -1.65, -1.40, -1.12, -0.85, -0.45, -0.10, 0.25, 0.60, 0.95, 1.25, 1.55, 1.88, 2.15, 2.55],
      mu0: [-0.4, 0.4],
      sd0: [1.0, 1.0],
      pi0: [0.5, 0.5],
    },
    sep: {
      x: [-2.6, -2.3, -2.05, -1.8, -1.55, -1.35, -1.1, -0.9, 1.0, 1.25, 1.45, 1.7, 1.9, 2.15, 2.4, 2.7],
      mu0: [-0.3, 0.6],
      sd0: [1.1, 1.1],
      pi0: [0.5, 0.5],
    },
    unequal: {
      x: [-2.2, -1.85, -1.6, -1.4, -1.25, -1.05, -0.9, -0.7, -0.5, -0.35, -0.15, 0.05, 1.25, 1.55, 1.85, 2.25],
      mu0: [-0.2, 0.5],
      sd0: [1.0, 1.0],
      pi0: [0.5, 0.5],
    },
  };

  let em1State = {
    preset: 'overlap',
    mode: 'soft' as 'soft' | 'hard',
    mu: [-0.4, 0.4] as [number, number],
    sd: [1.0, 1.0] as [number, number],
    pi: [0.5, 0.5] as [number, number],
    r1: [] as number[],
    lls: [] as number[],
    step: 0,
  };

  function em1LogLik(): number {
    const xs = EM1_DATASETS[em1State.preset].x;
    let s = 0;
    for (let i = 0; i < xs.length; i++) {
      const p =
        em1State.pi[0] * normalPdf(xs[i], em1State.mu[0], em1State.sd[0]) +
        em1State.pi[1] * normalPdf(xs[i], em1State.mu[1], em1State.sd[1]);
      s += Math.log(Math.max(p, 1e-15));
    }
    return s;
  }

  function em1EStep() {
    const xs = EM1_DATASETS[em1State.preset].x;
    em1State.r1 = xs.map((xv) => {
      if (em1State.mode === 'hard') {
        const d1 = Math.abs(xv - em1State.mu[0]);
        const d2 = Math.abs(xv - em1State.mu[1]);
        return d1 <= d2 ? 1 : 0;
      }
      const w1 = em1State.pi[0] * normalPdf(xv, em1State.mu[0], em1State.sd[0]);
      const w2 = em1State.pi[1] * normalPdf(xv, em1State.mu[1], em1State.sd[1]);
      return w1 / Math.max(w1 + w2, 1e-15);
    });
  }

  function em1MStep() {
    const xs = EM1_DATASETS[em1State.preset].x;
    let n1 = 0;
    let n2 = 0;
    let sx1 = 0;
    let sx2 = 0;
    for (let i = 0; i < xs.length; i++) {
      const r1 = em1State.r1[i];
      const r2 = 1 - r1;
      n1 += r1;
      n2 += r2;
      sx1 += r1 * xs[i];
      sx2 += r2 * xs[i];
    }
    n1 = Math.max(n1, 1e-4);
    n2 = Math.max(n2, 1e-4);
    const m1 = sx1 / n1;
    const m2 = sx2 / n2;
    let v1 = 0;
    let v2 = 0;
    for (let i = 0; i < xs.length; i++) {
      const r1 = em1State.r1[i];
      const r2 = 1 - r1;
      v1 += r1 * (xs[i] - m1) ** 2;
      v2 += r2 * (xs[i] - m2) ** 2;
    }
    em1State.mu = [m1, m2];
    em1State.sd = [Math.max(0.18, Math.sqrt(v1 / n1)), Math.max(0.18, Math.sqrt(v2 / n2))];
    em1State.pi = [n1 / xs.length, n2 / xs.length];
    em1State.step += 1;
    em1State.lls.push(em1LogLik());
  }

  function resetEm1(preset: string, warmSteps = 0) {
    const ds = EM1_DATASETS[preset];
    em1State.preset = preset;
    em1State.mu = [...ds.mu0] as [number, number];
    em1State.sd = [...ds.sd0] as [number, number];
    em1State.pi = [...ds.pi0] as [number, number];
    em1State.step = 0;
    em1State.lls = [em1LogLik()];
    em1EStep();
    for (let s = 0; s < warmSteps; s++) {
      em1MStep();
      em1EStep();
    }
  }
  resetEm1('overlap', 2);

  function drawEm1() {
    const rectW = Math.max(260, Math.floor(em1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 565 : 345;
    syncCanvasHeight(em1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(em1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const xs = EM1_DATASETS[em1State.preset].x;
    const padL = 24;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 242 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 230 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    // Left panel: mixture density + colored dots + balance fulcrums
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`1D Mixture & Fulcrums (step ${em1State.step})`, lBox.x, lBox.y - 10);

    const xMin = -3.2;
    const xMax = 3.2;
    const baseY = lBox.y + lBox.h - 38;
    const plotH = lBox.h - 58;
    const peak = Math.max(
      0.42,
      em1State.pi[0] * normalPdf(em1State.mu[0], em1State.mu[0], em1State.sd[0]),
      em1State.pi[1] * normalPdf(em1State.mu[1], em1State.mu[1], em1State.sd[1]),
    ) * 1.35;
    const toLX = (xv: number) => lBox.x + ((xv - xMin) / (xMax - xMin)) * lBox.w;
    const toLY = (dv: number) => baseY - (dv / peak) * plotH;

    // Soft overlap zone (0.15 < r < 0.85) in Soft EM vs crisp hard cut line in Hard K-Means
    if (em1State.mode === 'soft') {
      let xLo = Infinity;
      let xHi = -Infinity;
      for (let i = 0; i <= 120; i++) {
        const xv = xMin + (i / 120) * (xMax - xMin);
        const w1 = em1State.pi[0] * normalPdf(xv, em1State.mu[0], em1State.sd[0]);
        const w2 = em1State.pi[1] * normalPdf(xv, em1State.mu[1], em1State.sd[1]);
        const r1 = w1 / Math.max(w1 + w2, 1e-15);
        if (r1 > 0.15 && r1 < 0.85) {
          if (xv < xLo) xLo = xv;
          if (xv > xHi) xHi = xv;
        }
      }
      if (xLo < xHi) {
        ctx.fillStyle = rgba(T.muted, 0.12);
        ctx.fillRect(toLX(xLo), lBox.y + 4, toLX(xHi) - toLX(xLo), baseY - (lBox.y + 4));
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = rgba(T.muted, 0.9);
        ctx.textAlign = 'center';
        ctx.fillText('soft overlap', toLX(0.5 * (xLo + xHi)), lBox.y + 18);
      }
    } else {
      const cutX = 0.5 * (em1State.mu[0] + em1State.mu[1]);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.crimson, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(toLX(cutX), lBox.y + 18);
      ctx.lineTo(toLX(cutX), baseY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.textAlign = 'center';
      ctx.fillText('hard cut', toLX(cutX), lBox.y + 14);
    }

    const hlResp = activeHl === 'responsibility-weight';
    const hlFulc = activeHl === 'weighted-fulcrum';
    const hlEv = activeHl === 'log-evidence';
    const bellDim = hlResp || hlFulc || hlEv ? 0.52 : 1;

    // Component 1 curve
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), baseY);
    for (let i = 0; i <= 120; i++) {
      const xv = xMin + (i / 120) * (xMax - xMin);
      ctx.lineTo(toLX(xv), toLY(em1State.pi[0] * normalPdf(xv, em1State.mu[0], em1State.sd[0])));
    }
    ctx.lineTo(toLX(xMax), baseY);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, 0.2 * bellDim);
    ctx.fill();
    ctx.strokeStyle = rgba(T.teal, 0.95 * bellDim);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Component 2 curve
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), baseY);
    for (let i = 0; i <= 120; i++) {
      const xv = xMin + (i / 120) * (xMax - xMin);
      ctx.lineTo(toLX(xv), toLY(em1State.pi[1] * normalPdf(xv, em1State.mu[1], em1State.sd[1])));
    }
    ctx.lineTo(toLX(xMax), baseY);
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, 0.2 * bellDim);
    ctx.fill();
    ctx.strokeStyle = rgba(T.amber, 0.95 * bellDim);
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Dashed mixture sum
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const xv = xMin + (i / 120) * (xMax - xMin);
      const pv =
        em1State.pi[0] * normalPdf(xv, em1State.mu[0], em1State.sd[0]) +
        em1State.pi[1] * normalPdf(xv, em1State.mu[1], em1State.sd[1]);
      const px = toLX(xv);
      const py = toLY(pv);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlEv) {
      ctx.save();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(T.blue, 0.34);
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = hlEv ? rgba(T.blue, 1) : rgba(T.fg, hlResp || hlFulc ? 0.35 : 0.72);
    ctx.lineWidth = hlEv ? 2.6 : 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    // Baseline beam
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lBox.x + 8, baseY);
    ctx.lineTo(lBox.x + lBox.w - 8, baseY);
    ctx.stroke();

    // Triangular balance fulcrums under mu_1, mu_2
    const drawFulcrum = (mu: number, colorRgb: RGB, sd: number, pi: number, label: string) => {
      const fx = toLX(mu);
      if (hlFulc) {
        const pyPeak = toLY(pi * normalPdf(mu, mu, sd));
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(colorRgb, 0.72);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx, baseY);
        ctx.lineTo(fx, pyPeak);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(colorRgb, 0.25);
        ctx.beginPath();
        ctx.arc(fx, baseY + 9, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = rgba(colorRgb, hlResp ? 0.45 : 1);
      const sz = hlFulc ? 9.2 : 7;
      const dh = hlFulc ? 16 : 13;
      ctx.beginPath();
      ctx.moveTo(fx, baseY + 1);
      ctx.lineTo(fx - sz, baseY + dh);
      ctx.lineTo(fx + sz, baseY + dh);
      ctx.closePath();
      ctx.fill();
      if (hlFulc) {
        ctx.strokeStyle = rgba(T.bg, 0.95);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.font = hlFulc ? '800 11.5px system-ui, -apple-system, sans-serif' : '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, fx, baseY + (hlFulc ? 29 : 26));
    };
    drawFulcrum(em1State.mu[0], T.teal, em1State.sd[0], em1State.pi[0], `μ₁`);
    drawFulcrum(em1State.mu[1], T.amber, em1State.sd[1], em1State.pi[1], `μ₂`);

    // Subtle ghost target arrows showing where fulcrums will slide on next M-step
    const nextN1 = em1State.r1.reduce((a, b) => a + b, 0);
    const nextN2 = xs.length - nextN1;
    const nextMu1 = nextN1 > 1e-4 ? em1State.r1.reduce((s, r, i) => s + r * xs[i], 0) / nextN1 : em1State.mu[0];
    const nextMu2 = nextN2 > 1e-4 ? em1State.r1.reduce((s, r, i) => s + (1 - r) * xs[i], 0) / nextN2 : em1State.mu[1];
    const drawGhostSlide = (fromMu: number, toMu: number, colorRgb: RGB) => {
      if (Math.abs(toMu - fromMu) < 0.06) return;
      const fx = toLX(fromMu);
      const tx = toLX(toMu);
      const gy = baseY + 12;
      ctx.setLineDash(hlFulc ? [4, 2] : [2, 2]);
      ctx.strokeStyle = rgba(colorRgb, hlFulc ? 1 : hlResp ? 0.3 : 0.8);
      ctx.lineWidth = hlFulc ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.moveTo(fx, gy);
      ctx.lineTo(tx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      const dir = tx > fx ? 1 : -1;
      const ah = hlFulc ? 6.5 : 5;
      ctx.fillStyle = rgba(colorRgb, hlFulc ? 1 : hlResp ? 0.3 : 0.8);
      ctx.beginPath();
      ctx.moveTo(tx, gy);
      ctx.lineTo(tx - dir * ah, gy - (hlFulc ? 4 : 3));
      ctx.lineTo(tx - dir * ah, gy + (hlFulc ? 4 : 3));
      ctx.closePath();
      ctx.fill();
    };
    drawGhostSlide(em1State.mu[0], nextMu1, T.teal);
    drawGhostSlide(em1State.mu[1], nextMu2, T.amber);

    // 16 color-blended dots along the baseline
    for (let i = 0; i < xs.length; i++) {
      const r1 = em1State.r1[i];
      const px = toLX(xs[i]);
      if (hlResp) {
        ctx.beginPath();
        ctx.arc(px, baseY, 9.2, 0, Math.PI * 2);
        ctx.fillStyle = mixRgb([r1, 1 - r1], [T.teal, T.amber], 0.28);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, baseY, hlResp ? 6.2 : 5.2, 0, Math.PI * 2);
      ctx.fillStyle = mixRgb([r1, 1 - r1], [T.teal, T.amber], hlEv ? 0.52 : 0.96);
      ctx.fill();
      ctx.strokeStyle = hlResp ? rgba(T.fg, 0.72) : rgba(T.bg, 1);
      ctx.lineWidth = hlResp ? 1.6 : 1.4;
      ctx.stroke();
    }

    drawTextPill(
      ctx,
      [{ text: em1State.mode === 'soft' ? 'Soft responsibilities' : 'Hard 0/1 K-Means', color: rgba(T.fg, 0.9) }],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.86),
    );

    // Right panel: top stacked responsibilities + bottom log-likelihood climb
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Responsibility Bars & Log-Likelihood', rBox.x, rBox.y - 10);

    // Top sub-chart: stacked bars for 16 dots
    const barTop = rBox.y + 20;
    const barH = Math.floor(rBox.h * 0.36);
    const barSlot = (rBox.w - 24) / xs.length;
    if (hlResp) {
      ctx.fillStyle = rgba(T.teal, 0.1);
      ctx.fillRect(rBox.x + 8, barTop - 4, rBox.w - 16, barH + 8);
      ctx.strokeStyle = rgba(T.teal, 0.72);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rBox.x + 8, barTop - 4, rBox.w - 16, barH + 8);
    }
    const barDim = hlFulc || hlEv ? 0.38 : 1;
    for (let i = 0; i < xs.length; i++) {
      const r1 = em1State.r1[i];
      const bx = rBox.x + 12 + i * barSlot + 1;
      const bw = Math.max(4, barSlot - 2);
      const h1 = r1 * barH;
      ctx.fillStyle = rgba(T.teal, (hlResp ? 0.98 : 0.88) * barDim);
      ctx.fillRect(bx, barTop + barH - h1, bw, h1);
      ctx.fillStyle = rgba(T.amber, (hlResp ? 0.95 : 0.85) * barDim);
      ctx.fillRect(bx, barTop, bw, barH - h1);
      if (hlResp) {
        ctx.strokeStyle = rgba(T.bg, 0.72);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(bx, barTop, bw, barH);
      }
    }
    ctx.fillStyle = hlResp ? rgba(T.teal, 1) : rgba(T.subtle, 1);
    ctx.font = hlResp ? '700 10.5px system-ui, -apple-system, sans-serif' : '10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('rᵢ₁ (teal) / rᵢ₂ (amber) across 16 sorted dots', rBox.x + 12, rBox.y + 14);

    // Bottom sub-chart: log-likelihood curve
    const llTop = barTop + barH + 28;
    const llH = rBox.y + rBox.h - llTop - 20;
    const llMin = Math.min(...em1State.lls) - 0.6;
    const llMax = Math.max(...em1State.lls) + 0.6;
    const maxStep = Math.max(5, em1State.lls.length - 1);
    const toSX = (s: number) => rBox.x + 14 + (s / maxStep) * (rBox.w - 28);
    const toSY = (v: number) => llTop + llH - ((v - llMin) / Math.max(0.5, llMax - llMin)) * llH;

    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x + 12, llTop + llH);
    ctx.lineTo(rBox.x + rBox.w - 12, llTop + llH);
    ctx.stroke();

    ctx.beginPath();
    for (let s = 0; s < em1State.lls.length; s++) {
      const px = toSX(s);
      const py = toSY(em1State.lls[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlEv) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.28);
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.blue, hlResp || hlFulc ? 0.35 : 0.98);
    ctx.lineWidth = hlEv ? 3.0 : 2.2;
    ctx.stroke();

    for (let s = 0; s < em1State.lls.length; s++) {
      const isLast = s === em1State.lls.length - 1;
      ctx.fillStyle = isLast
        ? rgba(T.crimson, hlResp || hlFulc ? 0.45 : 1)
        : rgba(T.blue, hlResp || hlFulc ? 0.4 : 1);
      ctx.beginPath();
      ctx.arc(toSX(s), toSY(em1State.lls[s]), isLast ? (hlEv ? 5.4 : 4.2) : hlEv ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    const llNow = em1State.lls[em1State.lls.length - 1];
    ctx.fillStyle = hlEv ? rgba(T.blue, 1) : rgba(T.subtle, 1);
    ctx.font = hlEv ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Log-likelihood climb  ℓ = ${llNow.toFixed(3)}`, rBox.x + 12, llTop - 6);

    em1Readout.textContent = `step=${em1State.step} · μ=(${em1State.mu[0].toFixed(3)}, ${em1State.mu[1].toFixed(3)}) · σ=(${em1State.sd[0].toFixed(3)}, ${em1State.sd[1].toFixed(3)}) · π=(${em1State.pi[0].toFixed(2)}, ${em1State.pi[1].toFixed(2)}) · ℓ=${llNow.toFixed(3)}`;
    em1Eq.innerHTML = renderInlineMath(
      `\\hl{log-evidence}{blue}{\\ell(\\theta^{(${em1State.step})}) = ${llNow.toFixed(3)}}, \\qquad \\hl{weighted-fulcrum}{amber}{\\mu = (${em1State.mu[0].toFixed(2)},\\, ${em1State.mu[1].toFixed(2)})}, \\qquad \\pi = (${em1State.pi[0].toFixed(2)},\\, ${em1State.pi[1].toFixed(2)})`,
    );
  }

  em1ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      em1ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      em1State.mode = (btn.dataset.mode as 'soft' | 'hard') ?? 'soft';
      resetEm1(em1State.preset, 2);
      drawEm1();
    });
  });
  em1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      em1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      resetEm1(btn.dataset.preset ?? 'overlap', 2);
      drawEm1();
    });
  });
  em1ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'e') em1EStep();
      else if (act === 'm') em1MStep();
      else if (act === 'full') {
        em1EStep();
        em1MStep();
        em1EStep();
      } else if (act === 'run15') {
        for (let i = 0; i < 15; i++) {
          em1EStep();
          em1MStep();
        }
        em1EStep();
      } else if (act === 'reset') {
        resetEm1(em1State.preset, 0);
      }
      drawEm1();
    });
  });

  // =========================================================================
  // Stage 02 — 2D Gaussian Mixture Model: Ellipses, Trails & Local Traps
  // =========================================================================
  const em2Canvas = q<HTMLCanvasElement>('#canvas-em-2d');
  const em2PresetBtns = qa<HTMLButtonElement>('.em2-preset');
  const em2ActBtns = qa<HTMLButtonElement>('.em2-act');
  const btnEm2Play = q<HTMLButtonElement>('#btn-em2-play');
  const em2Readout = q<HTMLElement>('#em2-readout');
  const em2Eq = q<HTMLElement>('#em2-eq');

  interface Cluster2D {
    mx: number;
    my: number;
    sxx: number;
    sxy: number;
    syy: number;
    pi: number;
    trail: Array<[number, number]>;
  }

  function make2DPoints(elong: boolean): Array<[number, number]> {
    const rng = createSeededRng(elong ? 7071 : 31415);
    const pts: Array<[number, number]> = [];
    const specs = elong
      ? [
          { mx: -1.4, my: 0.9, l11: 1.05, l21: 0.65, l22: 0.28, n: 30 },
          { mx: 1.2, my: 0.7, l11: 0.95, l21: -0.62, l22: 0.28, n: 30 },
          { mx: 0.0, my: -1.25, l11: 1.15, l21: 0.22, l22: 0.30, n: 30 },
        ]
      : [
          { mx: -1.55, my: 0.95, l11: 0.72, l21: 0.34, l22: 0.42, n: 30 },
          { mx: 1.50, my: 0.85, l11: 0.70, l21: -0.35, l22: 0.44, n: 30 },
          { mx: 0.0, my: -1.25, l11: 0.88, l21: 0.14, l22: 0.42, n: 30 },
        ];
    for (const sp of specs) {
      for (let i = 0; i < sp.n; i++) {
        const z1 = standardNormalSample(rng);
        const z2 = standardNormalSample(rng);
        pts.push([sp.mx + sp.l11 * z1, sp.my + sp.l21 * z1 + sp.l22 * z2]);
      }
    }
    return pts;
  }

  let em2Pts = make2DPoints(false);
  let em2Preset = 'good';
  let em2Clusters: Cluster2D[] = [];
  let em2Resp: number[][] = [];
  let em2Lls: number[] = [];
  let em2Step = 0;
  let em2RefPlateau = -255;
  let em2Timer: number | null = null;
  let dragCluster = -1;
  let em2LeftBox = { x: 0, y: 0, w: 1, h: 1, cx: 0, cy: 0, scale: 1 };

  function em2LogLik(): number {
    let total = 0;
    for (let i = 0; i < em2Pts.length; i++) {
      let s = 0;
      for (let k = 0; k < 3; k++) {
        const c = em2Clusters[k];
        s += c.pi * mvn2Pdf(em2Pts[i][0], em2Pts[i][1], c.mx, c.my, c.sxx, c.sxy, c.syy);
      }
      total += Math.log(Math.max(s, 1e-18));
    }
    return total;
  }

  function em2EStep() {
    em2Resp = em2Pts.map(([px, py]) => {
      const ws = em2Clusters.map((c) => c.pi * mvn2Pdf(px, py, c.mx, c.my, c.sxx, c.sxy, c.syy));
      const sum = Math.max(ws[0] + ws[1] + ws[2], 1e-18);
      return [ws[0] / sum, ws[1] / sum, ws[2] / sum];
    });
  }

  function em2MStep() {
    const n = em2Pts.length;
    const floor = 0.025;
    for (let k = 0; k < 3; k++) {
      let nk = 0;
      let sx = 0;
      let sy = 0;
      for (let i = 0; i < n; i++) {
        const r = em2Resp[i][k];
        nk += r;
        sx += r * em2Pts[i][0];
        sy += r * em2Pts[i][1];
      }
      nk = Math.max(nk, 1e-3);
      const mx = sx / nk;
      const my = sy / nk;
      let sxx = 0;
      let sxy = 0;
      let syy = 0;
      for (let i = 0; i < n; i++) {
        const r = em2Resp[i][k];
        const dx = em2Pts[i][0] - mx;
        const dy = em2Pts[i][1] - my;
        sxx += r * dx * dx;
        sxy += r * dx * dy;
        syy += r * dy * dy;
      }
      const c = em2Clusters[k];
      c.mx = mx;
      c.my = my;
      c.sxx = sxx / nk + floor;
      c.sxy = sxy / nk;
      c.syy = syy / nk + floor;
      c.pi = nk / n;
      c.trail.push([mx, my]);
    }
    em2Step += 1;
    em2Lls.push(em2LogLik());
  }

  function initEm2(preset: string, warmSteps = 4) {
    stopEm2Play();
    em2Preset = preset;
    em2Pts = make2DPoints(preset === 'elong');
    const inits: Array<[number, number]> =
      preset === 'bad'
        ? [[-1.95, 1.2], [-1.1, 0.7], [0.75, -0.2]]
        : preset === 'elong'
          ? [[-0.9, 0.6], [0.9, 0.6], [0.0, -0.8]]
          : [[-0.9, 0.3], [0.9, 0.3], [0.0, -0.5]];
    em2Clusters = inits.map(([mx, my]) => ({
      mx,
      my,
      sxx: 0.75,
      sxy: 0,
      syy: 0.75,
      pi: 1 / 3,
      trail: [[mx, my]],
    }));
    em2Step = 0;
    em2Lls = [em2LogLik()];
    em2EStep();
    for (let s = 0; s < warmSteps; s++) {
      em2MStep();
      em2EStep();
    }
    if (preset === 'good') {
      // Save plateau after 16 steps for reference when inspecting Bad Init
      const saved = em2Clusters.map((c) => ({ ...c, trail: [...c.trail] }));
      const savedLls = [...em2Lls];
      const savedStep = em2Step;
      const savedResp = em2Resp.map((r) => [...r]);
      for (let i = 0; i < 12; i++) {
        em2MStep();
        em2EStep();
      }
      em2RefPlateau = em2Lls[em2Lls.length - 1];
      em2Clusters = saved;
      em2Lls = savedLls;
      em2Step = savedStep;
      em2Resp = savedResp;
    }
  }
  initEm2('good', 4);

  function stopEm2Play() {
    if (em2Timer !== null) {
      window.clearInterval(em2Timer);
      em2Timer = null;
    }
    btnEm2Play.setAttribute('aria-pressed', 'false');
    btnEm2Play.textContent = 'Play';
  }

  function drawEm2() {
    const rectW = Math.max(260, Math.floor(em2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(em2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(em2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 34;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 58 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 58 };

    const cx = lBox.x + lBox.w / 2;
    const cy = lBox.y + lBox.h / 2;
    const span = 3.2;
    const scale = (Math.min(lBox.w, lBox.h) * 0.47) / span;
    const toLX = (vx: number) => cx + vx * scale;
    const toLY = (vy: number) => cy - vy * scale;
    em2LeftBox = { ...lBox, cx, cy, scale };

    // Left panel
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`2D Mixture Ellipses (iter ${em2Step})`, lBox.x, lBox.y - 10);

    const cols: RGB[] = [T.teal, T.amber, T.blue];

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const hlCov = activeHl === 'covariance-ellipse';
    const hlFloor = activeHl === 'covariance-floor';
    const hlEv2 = activeHl === 'log-evidence';
    const em2OtherDim = hlCov || hlFloor || hlEv2 ? 0.42 : 1;

    // Covariance ellipses (68% contour: c = 1.515)
    for (let k = 0; k < 3; k++) {
      const c = em2Clusters[k];
      traceEllipse2(ctx, c.mx, c.my, c.sxx, c.sxy, c.syy, 1.515, toLX, toLY);
      if (hlCov) {
        ctx.save();
        ctx.strokeStyle = rgba(cols[k], 0.28);
        ctx.lineWidth = 8.5;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = rgba(cols[k], hlCov ? 0.22 : 0.14 * em2OtherDim);
      ctx.fill();
      ctx.strokeStyle = rgba(cols[k], hlCov ? 1 : 0.92 * em2OtherDim);
      ctx.lineWidth = hlCov ? 2.8 : 2.0;
      ctx.stroke();

      // Principal axes inside each ellipse when spotlighting covariance matrix
      if (hlCov) {
        const tr = c.sxx + c.syy;
        const det = Math.max(0, c.sxx * c.syy - c.sxy * c.sxy);
        const disc = Math.sqrt(Math.max(0, 0.25 * tr * tr - det));
        const l1 = Math.max(1e-6, 0.5 * tr + disc);
        const l2 = Math.max(1e-6, 0.5 * tr - disc);
        const ang = 0.5 * Math.atan2(2 * c.sxy, c.sxx - c.syy);
        const r1 = 1.515 * Math.sqrt(l1);
        const r2 = 1.515 * Math.sqrt(l2);
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        ctx.save();
        ctx.strokeStyle = rgba(cols[k], 0.85);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(toLX(c.mx - ux * r1), toLY(c.my - uy * r1));
        ctx.lineTo(toLX(c.mx + ux * r1), toLY(c.my + uy * r1));
        ctx.moveTo(toLX(c.mx + uy * r2), toLY(c.my - ux * r2));
        ctx.lineTo(toLX(c.mx - uy * r2), toLY(c.my + ux * r2));
        ctx.stroke();
        ctx.restore();
      }

      // Minimum isotropic variance floor ring (eps = 0.025) when spotlighting covariance-floor
      if (hlFloor) {
        const rFloor = 1.515 * Math.sqrt(0.025) * scale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(toLX(c.mx), toLY(c.my), rFloor, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.crimson, 0.22);
        ctx.fill();
        ctx.strokeStyle = rgba(T.crimson, 0.32);
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.crimson, 0.98);
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Migration trail
      if (c.trail.length > 1) {
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(cols[k], 0.65 * em2OtherDim);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        c.trail.forEach(([tx, ty], idx) => {
          if (idx === 0) ctx.moveTo(toLX(tx), toLY(ty));
          else ctx.lineTo(toLX(tx), toLY(ty));
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (hlFloor) {
      const c0 = em2Clusters[0];
      const fx = toLX(c0.mx);
      const fy = toLY(c0.my);
      const rFloor = 1.515 * Math.sqrt(0.025) * scale;
      const lbl = 'floor εI₂ (√ε ≈ 0.16)';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      const lw = ctx.measureText(lbl).width + 8;
      const lx = clamp(fx - lw / 2, lBox.x + 6, lBox.x + lBox.w - lw - 6);
      const ly = fy + rFloor + 6;
      ctx.fillStyle = rgba(T.bg, 0.9);
      ctx.fillRect(lx, ly, lw, 16);
      ctx.strokeStyle = rgba(T.crimson, 0.8);
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, lw, 16);
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.textAlign = 'left';
      ctx.fillText(lbl, lx + 4, ly + 11.5);
    }

    // 90 soft-colored points
    for (let i = 0; i < em2Pts.length; i++) {
      const [px, py] = em2Pts[i];
      ctx.beginPath();
      ctx.arc(toLX(px), toLY(py), 3.4, 0, Math.PI * 2);
      ctx.fillStyle = mixRgb(em2Resp[i], cols, 0.92 * (hlCov || hlFloor || hlEv2 ? 0.48 : 1));
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 0.72);
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Draggable centers with digits 1, 2, 3
    for (let k = 0; k < 3; k++) {
      const c = em2Clusters[k];
      const cxk = toLX(c.mx);
      const cyk = toLY(c.my);
      ctx.beginPath();
      ctx.arc(cxk, cyk, 7.8, 0, Math.PI * 2);
      ctx.fillStyle = rgba(cols[k], 1);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${k + 1}`, cxk, cyk + 3.5);
    }

    ctx.restore();

    if (em2Preset === 'bad') {
      drawTextPill(
        ctx,
        [{ text: 'Local trap: 2 clusters merged!', color: rgba(T.crimson, 0.96) }],
        lBox.x + 8,
        lBox.y + 8,
        rgba(T.bg, 0.88),
      );
    } else {
      drawTextPill(
        ctx,
        [{ text: 'drag centers 1–3', color: rgba(T.muted, 0.95) }],
        lBox.x + 8,
        lBox.y + 8,
        rgba(T.bg, 0.84),
      );
    }

    // Right panel: log-likelihood curve + N_k weights
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Log-Likelihood & Cluster Mass Nₖ', rBox.x, rBox.y - 10);

    const llTop = rBox.y + 20;
    const llH = Math.floor(rBox.h * 0.48);
    const llVals = em2Preset === 'bad' ? [...em2Lls, em2RefPlateau] : em2Lls;
    const llMin = Math.min(...llVals) - 4;
    const llMax = Math.max(...llVals) + 4;
    const maxS = Math.max(8, em2Lls.length - 1);
    const toRX = (s: number) => rBox.x + 14 + (s / maxS) * (rBox.w - 28);
    const toRY = (v: number) => llTop + llH - ((v - llMin) / Math.max(1, llMax - llMin)) * llH;

    if (em2Preset === 'bad') {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.teal, hlEv2 ? 1 : 0.8);
      ctx.lineWidth = hlEv2 ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(rBox.x + 12, toRY(em2RefPlateau));
      ctx.lineTo(rBox.x + rBox.w - 12, toRY(em2RefPlateau));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(T.teal, 0.95);
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Good Init plateau ${em2RefPlateau.toFixed(1)}`, rBox.x + rBox.w - 12, toRY(em2RefPlateau) - 5);
    }

    ctx.beginPath();
    for (let s = 0; s < em2Lls.length; s++) {
      const px = toRX(s);
      const py = toRY(em2Lls[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlEv2) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.3);
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.blue, hlCov || hlFloor ? 0.42 : 0.98);
    ctx.lineWidth = hlEv2 ? 3.2 : 2.3;
    ctx.stroke();

    const llNow = em2Lls[em2Lls.length - 1];
    ctx.fillStyle = hlEv2 ? rgba(T.blue, 1) : rgba(T.subtle, 1);
    ctx.font = hlEv2 ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`ℓ = ${llNow.toFixed(1)}`, rBox.x + 12, rBox.y + 14);

    // Effective weights N_k horizontal bars
    const bTop = llTop + llH + 22;
    for (let k = 0; k < 3; k++) {
      const nk = em2Clusters[k].pi * em2Pts.length;
      const by = bTop + k * 21;
      const maxBw = rBox.w - 86;
      ctx.fillStyle = rgba(T.subtle, hlEv2 ? 0.55 : 1);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`N${k + 1}`, rBox.x + 12, by + 11);
      ctx.fillStyle = rgba(T.border, 0.45);
      ctx.fillRect(rBox.x + 34, by + 2, maxBw, 11);
      ctx.fillStyle = rgba(cols[k], hlEv2 ? 0.45 : 0.9);
      ctx.fillRect(rBox.x + 34, by + 2, clamp((nk / 60) * maxBw, 1, maxBw), 11);
      ctx.fillStyle = rgba(T.fg, hlEv2 ? 0.55 : 0.9);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(nk.toFixed(1), rBox.x + rBox.w - 10, by + 11);
    }

    em2Readout.textContent = `iter=${em2Step} · ℓ=${llNow.toFixed(2)} · N=(${em2Clusters.map((c) => (c.pi * 90).toFixed(1)).join(', ')})`;
    em2Eq.innerHTML = renderInlineMath(
      `\\hl{log-evidence}{blue}{\\ell(\\theta^{(${em2Step})}) = ${llNow.toFixed(2)}}, \\qquad \\pi = (${em2Clusters.map((c) => c.pi.toFixed(2)).join(',\\, ')}), \\qquad \\hl{covariance-floor}{crimson}{\\epsilon = 0.025}`,
    );
  }

  const onEm2Down = (ev: PointerEvent) => {
    const rect = em2Canvas.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    let best = -1;
    let bestD = 20;
    for (let k = 0; k < 3; k++) {
      const cx = em2LeftBox.cx + em2Clusters[k].mx * em2LeftBox.scale;
      const cy = em2LeftBox.cy - em2Clusters[k].my * em2LeftBox.scale;
      const d = Math.hypot(px - cx, py - cy);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (best >= 0) {
      stopEm2Play();
      dragCluster = best;
      em2Canvas.setPointerCapture(ev.pointerId);
    }
  };
  const onEm2Move = (ev: PointerEvent) => {
    if (dragCluster < 0) return;
    const rect = em2Canvas.getBoundingClientRect();
    const vx = clamp((ev.clientX - rect.left - em2LeftBox.cx) / em2LeftBox.scale, -2.8, 2.8);
    const vy = clamp(-(ev.clientY - rect.top - em2LeftBox.cy) / em2LeftBox.scale, -2.8, 2.8);
    em2Clusters[dragCluster].mx = vx;
    em2Clusters[dragCluster].my = vy;
    em2Clusters[dragCluster].trail.push([vx, vy]);
    em2EStep();
    em2Lls[em2Lls.length - 1] = em2LogLik();
    drawEm2();
  };
  const onEm2Up = () => {
    dragCluster = -1;
  };
  em2Canvas.addEventListener('pointerdown', onEm2Down);
  em2Canvas.addEventListener('pointermove', onEm2Move);
  em2Canvas.addEventListener('pointerup', onEm2Up);
  em2Canvas.addEventListener('pointercancel', onEm2Up);

  em2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      em2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      initEm2(btn.dataset.preset ?? 'good', 4);
      drawEm2();
    });
  });
  em2ActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopEm2Play();
      const act = btn.dataset.act;
      if (act === 'e') em2EStep();
      else if (act === 'm') {
        em2MStep();
        em2EStep();
      } else if (act === 'reset') {
        initEm2(em2Preset, 0);
      }
      drawEm2();
    });
  });
  btnEm2Play.addEventListener('click', () => {
    if (em2Timer !== null) {
      stopEm2Play();
      return;
    }
    if (prefersReducedMotion()) {
      for (let i = 0; i < 6; i++) {
        em2MStep();
        em2EStep();
      }
      drawEm2();
      return;
    }
    btnEm2Play.setAttribute('aria-pressed', 'true');
    btnEm2Play.textContent = 'Pause';
    em2Timer = window.setInterval(() => {
      em2MStep();
      em2EStep();
      drawEm2();
      if (em2Step >= 24) stopEm2Play();
    }, 450);
  });

  // =========================================================================
  // Stage 03 — MacKay's Variational Free Energy / ELBO Lens
  // =========================================================================
  const elbCanvas = q<HTMLCanvasElement>('#canvas-em-elbo');
  const elbActBtns = qa<HTMLButtonElement>('.elb-act');
  const slElbTh = q<HTMLInputElement>('#sl-elb-th');
  const valElbTh = q<HTMLElement>('#val-elb-th');
  const elbReadout = q<HTMLElement>('#elb-readout');
  const elbEq = q<HTMLElement>('#elb-eq');

  const ELB_X = [-2.2, -1.8, -1.5, -1.2, -0.9, 1.0, 1.4, 1.7, 2.0, 2.4];
  const ELB_MU1 = -1.6;
  const ELB_SIG = 0.85;

  function elbLogLik(th: number): number {
    let s = 0;
    for (let i = 0; i < ELB_X.length; i++) {
      const p = 0.5 * normalPdf(ELB_X[i], ELB_MU1, ELB_SIG) + 0.5 * normalPdf(ELB_X[i], th, ELB_SIG);
      s += Math.log(Math.max(p, 1e-18));
    }
    return s;
  }

  function elbPostQ2(th: number): number[] {
    return ELB_X.map((xi) => {
      const w1 = 0.5 * normalPdf(xi, ELB_MU1, ELB_SIG);
      const w2 = 0.5 * normalPdf(xi, th, ELB_SIG);
      return w2 / Math.max(w1 + w2, 1e-18);
    });
  }

  function elbVal(q2: number[], th: number): number {
    let s = 0;
    for (let i = 0; i < ELB_X.length; i++) {
      const qi2 = q2[i];
      const qi1 = 1 - qi2;
      const lp1 = Math.log(0.5) + Math.log(Math.max(normalPdf(ELB_X[i], ELB_MU1, ELB_SIG), 1e-18));
      const lp2 = Math.log(0.5) + Math.log(Math.max(normalPdf(ELB_X[i], th, ELB_SIG), 1e-18));
      const ent =
        -(qi1 > 1e-15 ? qi1 * Math.log(qi1) : 0) -
        (qi2 > 1e-15 ? qi2 * Math.log(qi2) : 0);
      s += qi1 * lp1 + qi2 * lp2 + ent;
    }
    return s;
  }

  let elbState = {
    th: -0.3,
    q2: elbPostQ2(-0.3),
    kissTh: -0.3 as number | null,
    hist: [] as Array<{ label: string; ll: number; elbo: number }>,
  };

  function resetElb() {
    elbState.th = -0.3;
    elbState.q2 = ELB_X.map(() => 0.5);
    elbState.kissTh = null;
    elbState.hist = [{ label: 'init', ll: elbLogLik(-0.3), elbo: elbVal(elbState.q2, -0.3) }];
    // Perform E#1 -> M#1 so the KL gap & tangent parabola are immediately vivid
    elbState.q2 = elbPostQ2(-0.3);
    elbState.kissTh = -0.3;
    elbState.hist.push({ label: 'E1', ll: elbLogLik(-0.3), elbo: elbVal(elbState.q2, -0.3) });
    const qSum = elbState.q2.reduce((a, b) => a + b, 0);
    const thNew = elbState.q2.reduce((s, qv, i) => s + qv * ELB_X[i], 0) / Math.max(qSum, 1e-6);
    elbState.th = thNew;
    elbState.hist.push({ label: 'M1', ll: elbLogLik(thNew), elbo: elbVal(elbState.q2, thNew) });
    slElbTh.value = thNew.toFixed(2);
  }
  resetElb();

  function drawElbo() {
    const rectW = Math.max(260, Math.floor(elbCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(elbCanvas, cssH);
    const { ctx, w, h } = fitCanvas(elbCanvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const padL = 34;
    const padR = 16;
    const gap = stacked ? 42 : 40;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 242 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: true log-evidence vs ELBO parabola
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Log-Evidence ℓ(θ) & ELBO Scaffold', lBox.x, lBox.y - 10);

    const thMin = -2.1;
    const thMax = 3.5;
    const yMin = -42;
    const yMax = -13;
    const toLX = (tv: number) => lBox.x + ((tv - thMin) / (thMax - thMin)) * lBox.w;
    const toLY = (yv: number) => lBox.y + lBox.h - 24 - ((clamp(yv, yMin, yMax) - yMin) / (yMax - yMin)) * (lBox.h - 40);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const hlLl = activeHl === 'log-evidence';
    const hlElbo = activeHl === 'elbo-bound';
    const hlKl = activeHl === 'kl-gap';

    // True log-likelihood curve
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const tv = thMin + (i / 120) * (thMax - thMin);
      const px = toLX(tv);
      const py = toLY(elbLogLik(tv));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlLl) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.34);
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = hlLl ? rgba(T.blue, 1) : rgba(T.fg, hlElbo || hlKl ? 0.38 : 0.92);
    ctx.lineWidth = hlLl ? 3.2 : 2.4;
    ctx.stroke();

    // Current ELBO parabola
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const tv = thMin + (i / 120) * (thMax - thMin);
      const px = toLX(tv);
      const py = toLY(elbVal(elbState.q2, tv));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (hlElbo) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.32);
      ctx.lineWidth = 8.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlLl || hlKl ? 0.36 : 0.98);
    ctx.lineWidth = hlElbo ? 3.2 : 2.3;
    ctx.stroke();

    // Crimson vertical KL gap at active theta
    const llNow = elbLogLik(elbState.th);
    const elNow = elbVal(elbState.q2, elbState.th);
    const klNow = Math.max(0, llNow - elNow);
    const tx = toLX(elbState.th);
    if (hlKl) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.3);
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(tx, toLY(elNow));
      ctx.lineTo(tx, toLY(llNow));
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.crimson, hlLl || hlElbo ? 0.35 : hlKl ? 1 : 0.92);
    ctx.lineWidth = hlKl ? 4.4 : 3.2;
    ctx.beginPath();
    ctx.moveTo(tx, toLY(elNow));
    ctx.lineTo(tx, toLY(llNow));
    ctx.stroke();
    if (hlKl && klNow > 0.08) {
      ctx.strokeStyle = rgba(T.crimson, 1);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tx - 7, toLY(elNow));
      ctx.lineTo(tx + 7, toLY(elNow));
      ctx.moveTo(tx - 7, toLY(llNow));
      ctx.lineTo(tx + 7, toLY(llNow));
      ctx.stroke();
    }

    // Tangent kiss marker with label
    if (elbState.kissTh !== null) {
      const kx = toLX(elbState.kissTh);
      const ky = toLY(elbLogLik(elbState.kissTh));
      if (hlElbo) {
        ctx.fillStyle = rgba(T.teal, 0.28);
        ctx.beginPath();
        ctx.arc(kx, ky, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.teal, hlLl || hlKl ? 0.4 : 1);
      ctx.beginPath();
      ctx.arc(kx, ky, hlElbo ? 6 : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      const kLbl = 'E-step kiss (KL=0)';
      const kRight = kx < lBox.x + lBox.w * 0.55;
      const kW = ctx.measureText(kLbl).width + 8;
      const klx = kRight ? kx + 7 : kx - kW - 7;
      ctx.fillStyle = rgba(T.bg, 0.84);
      ctx.fillRect(klx, ky + 6, kW, 15);
      ctx.fillStyle = rgba(T.teal, hlLl || hlKl ? 0.45 : 1);
      ctx.textAlign = 'left';
      ctx.fillText(kLbl, klx + 4, ky + 17);
    }

    // M-step peak label along current ELBO curve
    const qSumPeak = elbState.q2.reduce((a, b) => a + b, 0);
    if (qSumPeak > 1e-4) {
      const thPeak = elbState.q2.reduce((s, qv, i) => s + qv * ELB_X[i], 0) / qSumPeak;
      const pkX = toLX(thPeak);
      const pkY = toLY(elbVal(elbState.q2, thPeak));
      if (pkX > lBox.x + 10 && pkX < lBox.x + lBox.w - 10) {
        if (hlElbo) {
          ctx.fillStyle = rgba(T.amber, 0.3);
          ctx.beginPath();
          ctx.arc(pkX, pkY, 8.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.font = hlElbo ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = rgba(T.amber, hlLl || hlKl ? 0.45 : 1);
        ctx.textAlign = thPeak > 2.2 ? 'right' : 'center';
        ctx.fillText('M-step peak', pkX, pkY + 15);
      }
    }

    // Direct KL gap label beside crimson vertical bar
    if (klNow > 0.3) {
      const gMidY = 0.5 * (toLY(elNow) + toLY(llNow));
      ctx.font = hlKl ? '700 11px system-ui, -apple-system, sans-serif' : '600 10px system-ui, -apple-system, sans-serif';
      const gRight = tx < lBox.x + lBox.w - 60;
      ctx.textAlign = gRight ? 'left' : 'right';
      ctx.fillStyle = rgba(T.crimson, hlLl || hlElbo ? 0.38 : 0.98);
      ctx.fillText('KL gap', tx + (gRight ? 9 : -9), gMidY + 3.5);
    }

    // Active theta points
    if (hlLl) {
      ctx.fillStyle = rgba(T.blue, 0.28);
      ctx.beginPath();
      ctx.arc(tx, toLY(llNow), 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = hlLl ? rgba(T.blue, 1) : rgba(T.fg, hlElbo || hlKl ? 0.42 : 0.95);
    ctx.beginPath();
    ctx.arc(tx, toLY(llNow), hlLl ? 6 : 4.8, 0, Math.PI * 2);
    ctx.fill();
    if (hlElbo) {
      ctx.fillStyle = rgba(T.teal, 0.3);
      ctx.beginPath();
      ctx.arc(tx, toLY(elNow), 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlLl || hlKl ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(tx, toLY(elNow), hlElbo ? 5.8 : 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: `ℓ = ${llNow.toFixed(2)}  |  ELBO = ${elNow.toFixed(2)}`, color: rgba(T.fg, 0.92) },
        { text: `KL gap = ${klNow.toFixed(3)} nats`, color: rgba(T.crimson, 0.96) },
      ],
      lBox.x + lBox.w - 8,
      lBox.y + lBox.h - 56,
      rgba(T.bg, 0.88),
      'right',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const tv of [-2, -1, 0, 1, 2, 3]) ctx.fillText(`${tv}`, toLX(tv), lBox.y + lBox.h - 8);
    ctx.textAlign = 'right';
    for (const yv of [-40, -30, -20]) ctx.fillText(`${yv}`, lBox.x - 5, toLY(yv) + 4);

    // Right panel: staircase of ll vs ELBO across E/M history
    ctx.fillStyle = rgba(T.surface, 0.55);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('E/M History (KL Closes & Reopens)', rBox.x, rBox.y - 10);

    const hist = elbState.hist;
    const hMax = Math.max(4, hist.length - 1);
    const hvMin = Math.min(-38, ...hist.map((e) => e.elbo)) - 1.5;
    const hvMax = -14.5;
    const toRX = (idx: number) => rBox.x + 14 + (idx / hMax) * (rBox.w - 28);
    const toRY = (v: number) => rBox.y + rBox.h - 24 - ((clamp(v, hvMin, hvMax) - hvMin) / (hvMax - hvMin)) * (rBox.h - 42);

    // Shaded crimson KL gap polygon
    if (hist.length > 1) {
      ctx.beginPath();
      hist.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toRX(idx), toRY(pt.ll));
        else ctx.lineTo(toRX(idx), toRY(pt.ll));
      });
      for (let idx = hist.length - 1; idx >= 0; idx--) {
        ctx.lineTo(toRX(idx), toRY(hist[idx].elbo));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.crimson, hlKl ? 0.38 : hlLl || hlElbo ? 0.08 : 0.16);
      ctx.fill();
      if (hlKl) {
        ctx.strokeStyle = rgba(T.crimson, 0.78);
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // ll curve
    ctx.beginPath();
    hist.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(toRX(idx), toRY(pt.ll));
      else ctx.lineTo(toRX(idx), toRY(pt.ll));
    });
    if (hlLl) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.3);
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = hlLl ? rgba(T.blue, 1) : rgba(T.fg, hlElbo || hlKl ? 0.38 : 0.9);
    ctx.lineWidth = hlLl ? 3.0 : 2.2;
    ctx.stroke();

    // ELBO curve
    ctx.beginPath();
    hist.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(toRX(idx), toRY(pt.elbo));
      else ctx.lineTo(toRX(idx), toRY(pt.elbo));
    });
    if (hlElbo) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.32);
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlLl || hlKl ? 0.36 : 0.98);
    ctx.lineWidth = hlElbo ? 3.0 : 2.2;
    ctx.stroke();

    hist.forEach((pt, idx) => {
      ctx.fillStyle = rgba(T.teal, hlLl || hlKl ? 0.36 : 1);
      ctx.beginPath();
      ctx.arc(toRX(idx), toRY(pt.elbo), hlElbo ? 4.4 : 3.3, 0, Math.PI * 2);
      ctx.fill();
      if (hlLl) {
        ctx.fillStyle = rgba(T.blue, 1);
        ctx.beginPath();
        ctx.arc(toRX(idx), toRY(pt.ll), 4.0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (hist.length <= 10 || idx % 2 === 0 || idx === hist.length - 1) {
        ctx.fillStyle = rgba(T.subtle, 1);
        ctx.font = '10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pt.label, toRX(idx), rBox.y + rBox.h - 8);
      }
    });

    valElbTh.textContent = elbState.th.toFixed(2);
    elbReadout.textContent = `θ=${elbState.th.toFixed(3)} · ℓ(θ)=${llNow.toFixed(3)} · ELBO=${elNow.toFixed(3)} · KL=${klNow.toFixed(4)} nats`;
    elbEq.innerHTML = renderInlineMath(
      `\\hl{log-evidence}{blue}{\\ell(${elbState.th.toFixed(2)}) = ${llNow.toFixed(3)}} = \\hl{elbo-bound}{teal}{\\underbrace{${elNow.toFixed(3)}}_{\\mathrm{ELBO}}} + \\hl{kl-gap}{crimson}{\\underbrace{${klNow.toFixed(3)}}_{D_{\\mathrm{KL}}(q \\parallel p)}}`,
    );
  }

  elbActBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.act;
      if (act === 'e') {
        elbState.q2 = elbPostQ2(elbState.th);
        elbState.kissTh = elbState.th;
        const stepNum = Math.floor(elbState.hist.length / 2);
        elbState.hist.push({ label: `E${stepNum}`, ll: elbLogLik(elbState.th), elbo: elbVal(elbState.q2, elbState.th) });
      } else if (act === 'm') {
        const qSum = elbState.q2.reduce((a, b) => a + b, 0);
        const thNew = elbState.q2.reduce((s, qv, i) => s + qv * ELB_X[i], 0) / Math.max(qSum, 1e-6);
        elbState.th = clamp(thNew, -2.0, 3.4);
        slElbTh.value = elbState.th.toFixed(2);
        const stepNum = Math.floor(elbState.hist.length / 2);
        elbState.hist.push({ label: `M${stepNum}`, ll: elbLogLik(elbState.th), elbo: elbVal(elbState.q2, elbState.th) });
      } else if (act === 'perturb') {
        elbState.q2 = ELB_X.map(() => 0.5);
        elbState.kissTh = null;
        elbState.hist.push({ label: 'q~', ll: elbLogLik(elbState.th), elbo: elbVal(elbState.q2, elbState.th) });
      } else if (act === 'reset') {
        resetElb();
      }
      if (elbState.hist.length > 12) elbState.hist = elbState.hist.slice(elbState.hist.length - 12);
      drawElbo();
    });
  });
  slElbTh.addEventListener('input', () => {
    elbState.th = Number(slElbTh.value);
    drawElbo();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-em1-c1').style.background = rgba(T.teal, 0.9);
    q('#sw-em1-c2').style.background = rgba(T.amber, 0.9);
    q('#sw-em1-mix').style.borderColor = rgba(T.fg, 0.72);
    q('#sw-em2-c1').style.background = rgba(T.teal, 0.92);
    q('#sw-em2-c2').style.background = rgba(T.amber, 0.92);
    q('#sw-em2-c3').style.background = rgba(T.blue, 0.92);
    q('#sw-elb-ll').style.background = rgba(T.fg, 0.9);
    q('#sw-elb-l').style.background = rgba(T.teal, 0.95);
    q('#sw-elb-kl').style.background = rgba(T.crimson, 0.78);
  }

  function redrawAll() {
    syncSwatches();
    drawEm1();
    drawEm2();
    drawElbo();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(em1Canvas.getBoundingClientRect().width));

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawEm1();
    drawEm2();
    drawElbo();
  });

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([em1Canvas, em2Canvas, elbCanvas], () => {
    const nextW = Math.max(260, Math.floor(em1Canvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    stopEm2Play();
    em2Canvas.removeEventListener('pointerdown', onEm2Down);
    em2Canvas.removeEventListener('pointermove', onEm2Move);
    em2Canvas.removeEventListener('pointerup', onEm2Up);
    em2Canvas.removeEventListener('pointercancel', onEm2Up);
    offMathHl();
    offTheme();
    offResize();
  };
}
