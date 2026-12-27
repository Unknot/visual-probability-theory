import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'plugin-slice': {
    label: 'Plug-In Conditional Slice',
    tip: 'Freezing the nuisance parameter at one guess $\\hat{\\nu}$ slices straight across the tilted ridge, shrinking SD by $\\sqrt{1-\\rho^2}$.',
    color: 'amber',
  },
  'marginal-proj': {
    label: 'True Marginal Projection',
    tip: 'Integrates out every plausible value of $\\nu$ so nuisance uncertainty stays honestly included in the width and center of $p(\\theta \\mid D)$.',
    color: 'teal',
  },
  'sigma-funnel': {
    label: 'Joint (μ, σ) Funnel',
    tip: 'At small $n$, large values of $\\sigma$ remain plausible, flaring the top of the joint posterior into wide horizontal Gaussian slices.',
    color: 'purple',
  },
  't-marginal': {
    label: 'Student-t Marginal',
    tip: 'Mixing those wide upper-funnel slices with narrow lower slices produces the exact heavy-tailed Student-$t_{n-1}$ distribution.',
    color: 'teal',
  },
  'mle-bias': {
    label: 'Biased Plug-In MLE',
    tip: 'Dividing by $Km$ instead of $K(m-1)$ ignores the $K$ estimated nuisance means, locking $\\hat{\\sigma}^2_{\\mathrm{MLE}}$ at $(m-1)/m$ of truth.',
    color: 'crimson',
  },
  'marg-unbiased': {
    label: 'Marginalized / REML Variance',
    tip: 'Integrating out each group mean $\\mu_k$ yields the exact divisor $K(m-1)$, centering the variance estimate cleanly on $\\sigma^2 = 1.00$.',
    color: 'teal',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'mn-q1':
    'In a bivariate Gaussian with correlation $\\rho = 0.80$, conditioning on a fixed $\\nu = \\hat{\\nu}$ shrinks the standard deviation of $\\theta$ to $\\sqrt{1 - 0.80^2} = 0.60$ of its true marginal width.',
  'mn-q2':
    'Summing vertically over the flaring $(\\mu, \\sigma)$ funnel blends narrow low-$\\sigma$ Gaussians with broad high-$\\sigma$ Gaussians, producing the heavier polynomial tails of Student-$t_{n-1}$.',
  'mn-q3':
    'Because every new pair adds a fresh nuisance mean $\\mu_k$, the within-pair sum of squares has expectation $\\frac{1}{2}\\sigma^2$ per observation; dividing by $2K$ instead of $K$ locks the MLE at $0.50\\sigma^2$ forever.',
};

const NUIS_PRESETS: Record<string, { rho: number; off: number }> = {
  uncorr: { rho: 0.0, off: 0.0 },
  ridge: { rho: 0.8, off: 0.0 },
  biased: { rho: 0.82, off: 1.15 },
};

const NS_PRESETS: Record<string, { m: number; k: number }> = {
  pairs: { m: 2, k: 50 },
  quads: { m: 4, k: 30 },
  dense: { m: 10, k: 20 },
};

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  let x = p[0];
  const zm = z - 1;
  for (let i = 1; i < g + 2; i++) x += p[i] / (zm + i);
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function studentTPdf(t: number, df: number): number {
  const logC = logGamma((df + 1) / 2) - logGamma(df / 2) - 0.5 * Math.log(df * Math.PI);
  return Math.exp(logC - ((df + 1) / 2) * Math.log(1 + (t * t) / df));
}

function studentTQuantile975(df: number): number {
  // Simple numerical inversion on [0, 15] via Simpson/trapezoid CDF table
  const maxX = Math.max(8, Math.min(20, df <= 2 ? 18 : 10));
  const N = 600;
  const dx = maxX / N;
  let cum = 0.5;
  for (let i = 0; i < N; i++) {
    const x0 = i * dx;
    const x1 = x0 + dx;
    const seg = 0.5 * (studentTPdf(x0, df) + studentTPdf(x1, df)) * dx;
    if (cum + seg >= 0.975) {
      return x0 + ((0.975 - cum) / Math.max(seg, 1e-12)) * dx;
    }
    cum += seg;
  }
  return maxX;
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-nuis-plug').style.background = rgba(T.amber, 0.92);
    q('#sw-nuis-marg').style.background = rgba(T.teal, 0.92);
    q('#sw-tb-funnel').style.background = rgba(T.purple, 0.88);
    q('#sw-tb-t').style.background = rgba(T.teal, 0.92);
    q('#sw-tb-g').style.background = rgba(T.amber, 0.9);
    q('#sw-ns-mle').style.background = rgba(T.crimson, 0.9);
    q('#sw-ns-marg').style.background = rgba(T.teal, 0.9);
  }

  // =========================================================================
  // Stage 01 — Coupled 2D Ridge: Plug-In Slice vs. Marginal Projection
  // =========================================================================
  const nuisCanvas = q<HTMLCanvasElement>('#canvas-nuis');
  const nuisPresetBtns = qa<HTMLButtonElement>('.nuis-preset');
  const slNuisRho = q<HTMLInputElement>('#sl-nuis-rho');
  const slNuisOff = q<HTMLInputElement>('#sl-nuis-off');
  const valNuisRho = q('#val-nuis-rho');
  const valNuisOff = q('#val-nuis-off');
  const nuisReadout = q('#nuis-readout');
  const nuisEq = q('#nuis-eq');

  let nuisRho = 0.8;
  let nuisOff = 0.0;

  function drawNuis() {
    const rectW = Math.max(260, Math.floor(nuisCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(nuisCanvas, cssH);
    const { ctx, w, h } = fitCanvas(nuisCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlPlug = activeHl === 'plugin-slice';
    const hlMarg = activeHl === 'marginal-proj';

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left: 2D Gaussian contour ellipses over (theta, nu) in [-3, 3]^2
    const lim = 3.0;
    const toLX = (th: number) => lBox.x + ((th + lim) / (2 * lim)) * lBox.w;
    const toLY = (nu: number) => lBox.y + lBox.h - ((nu + lim) / (2 * lim)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('2D Posterior Ridge p(θ, ν | D)', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.border, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    // Draw principal-axis ellipses for r = 0.8, 1.5, 2.2
    const angle = nuisRho >= 0 ? Math.PI / 4 : -Math.PI / 4;
    const sMajor = Math.sqrt(1 + Math.abs(nuisRho));
    const sMinor = Math.sqrt(1 - Math.abs(nuisRho));
    [2.2, 1.5, 0.85].forEach((r, idx) => {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const phi = (i / 80) * Math.PI * 2;
        const u = r * sMajor * Math.cos(phi);
        const v = r * sMinor * Math.sin(phi);
        const th = u * Math.cos(angle) - v * Math.sin(angle);
        const nu = u * Math.sin(angle) + v * Math.cos(angle);
        const px = toLX(th);
        const py = toLY(nu);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlPlug ? 0.05 : 0.08 + idx * 0.07);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, hlPlug ? 0.45 : 0.72 + idx * 0.1);
      ctx.lineWidth = hlMarg ? 2.4 : 1.5;
      ctx.stroke();
    });

    // Plug-in horizontal knife slice at nu = nuisOff
    const sy = toLY(nuisOff);
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlMarg ? 0.45 : 0.98);
    ctx.lineWidth = hlPlug ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(lBox.x, sy);
    ctx.lineTo(lBox.x + lBox.w, sy);
    ctx.stroke();
    ctx.restore();

    const condMean = nuisRho * nuisOff;
    const condSd = Math.sqrt(Math.max(0.01, 1 - nuisRho * nuisRho));
    // Highlighted ±1 SD chord on slice
    ctx.strokeStyle = rgba(T.amber, 1);
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(toLX(condMean - condSd), sy);
    ctx.lineTo(toLX(condMean + condSd), sy);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(toLX(condMean), sy, 5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-2, 0, 2].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-2, 0, 2].forEach((yt) => ctx.fillText(String(yt), lBox.x - 6, toLY(yt)));

    // Right: 1D comparison of marginal vs plug-in slice
    const xMin = -3.4;
    const xMax = 3.4;
    const yPeak = Math.max(normalPdf(0, 0, 1), normalPdf(0, 0, condSd)) * 1.15;
    const toRX = (x: number) => rBox.x + ((x - xMin) / (xMax - xMin)) * rBox.w;
    const toRY = (y: number) => rBox.y + rBox.h - clamp(y / yPeak, 0, 1.02) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('1D Signal θ: Slice vs. Marginal', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Marginal N(0, 1) filled teal
    ctx.beginPath();
    ctx.moveTo(toRX(xMin), rBox.y + rBox.h);
    for (let i = 0; i <= 140; i++) {
      const x = xMin + (i / 140) * (xMax - xMin);
      ctx.lineTo(toRX(x), toRY(normalPdf(x, 0, 1)));
    }
    ctx.lineTo(toRX(xMax), rBox.y + rBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlMarg ? 0.32 : 0.16);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const x = xMin + (i / 140) * (xMax - xMin);
      const px = toRX(x);
      const py = toRY(normalPdf(x, 0, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, hlPlug ? 0.45 : 0.98);
    ctx.lineWidth = hlMarg ? 3.4 : 2.3;
    ctx.stroke();

    // Plug-in slice N(condMean, condSd) dashed amber
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const x = xMin + (i / 140) * (xMax - xMin);
      const px = toRX(x);
      const py = toRY(normalPdf(x, condMean, condSd));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.amber, hlMarg ? 0.45 : 0.98);
    ctx.lineWidth = hlPlug ? 3.4 : 2.3;
    ctx.stroke();
    ctx.restore();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-3, -1.5, 0, 1.5, 3].forEach((xt) => ctx.fillText(String(xt), toRX(xt), rBox.y + rBox.h + 7));

    valNuisRho.textContent = nuisRho.toFixed(2);
    valNuisOff.textContent = nuisOff.toFixed(2);
    nuisReadout.textContent = `slice SD = ${condSd.toFixed(2)}× marginal | bias = ${condMean >= 0 ? '+' : ''}${condMean.toFixed(2)}`;
    nuisEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Comparison</span>` +
      renderInlineMath(
        `\\hl{plugin-slice}{amber}{\\theta \\mid \\hat{\\nu} \\sim \\mathcal{N}(${condMean.toFixed(2)},\\, ${condSd.toFixed(2)}^2)} \\qquad\\text{vs.}\\qquad \\hl{marginal-proj}{teal}{\\theta \\mid D \\sim \\mathcal{N}(0.00,\\, 1.00^2)}`,
        false,
      ) +
      `</div>`;
  }

  nuisPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = NUIS_PRESETS[btn.dataset.preset ?? 'ridge'];
      if (!p) return;
      nuisRho = p.rho;
      nuisOff = p.off;
      slNuisRho.value = String(nuisRho);
      slNuisOff.value = String(nuisOff);
      nuisPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawNuis();
    });
  });

  [slNuisRho, slNuisOff].forEach((sl) => {
    sl.addEventListener('input', () => {
      nuisRho = Number(slNuisRho.value);
      nuisOff = Number(slNuisOff.value);
      drawNuis();
    });
  });

  // =========================================================================
  // Stage 02 — Joint (mu, sigma) Funnel -> Student-t
  // =========================================================================
  const tbCanvas = q<HTMLCanvasElement>('#canvas-tbirth');
  const tbPresetBtns = qa<HTMLButtonElement>('.tb-preset');
  const slTbN = q<HTMLInputElement>('#sl-tb-n');
  const valTbN = q('#val-tb-n');
  const tbReadout = q('#tb-readout');
  const tbEq = q('#tb-eq');

  let tbN = 6;

  function drawTb() {
    const rectW = Math.max(260, Math.floor(tbCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(tbCanvas, cssH);
    const { ctx, w, h } = fitCanvas(tbCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const df = tbN - 1;
    const hlFun = activeHl === 'sigma-funnel';
    const hlT = activeHl === 't-marginal';

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left: Joint (z = sqrt(n)*mu/s, sigma/s) funnel heatmap/contours
    const zLim = 4.6;
    const sMin = 0.25;
    const sMax = df <= 2 ? 3.8 : df <= 6 ? 2.6 : 1.75;
    const toLX = (z: number) => lBox.x + ((z + zLim) / (2 * zLim)) * lBox.w;
    const toLY = (s: number) => lBox.y + lBox.h - ((s - sMin) / (sMax - sMin)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Joint (μ, σ) Funnel (n = ${tbN})`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.border, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    // Peak of log p(z, s) = -(tbN+1)*log(s) - (df + z^2)/(2*s^2) at z=0, s_mode = sqrt(df/(tbN+1))
    const sMode = Math.sqrt(df / (tbN + 1));
    const maxLog = -(tbN + 1) * Math.log(sMode) - df / (2 * sMode * sMode);

    // Draw coarse smooth contour cells
    const cols = 38;
    const rows = 26;
    const cw = lBox.w / cols;
    const ch = lBox.h / rows;
    for (let r = 0; r < rows; r++) {
      const s = sMin + ((rows - 1 - r + 0.5) / rows) * (sMax - sMin);
      for (let c = 0; c < cols; c++) {
        const z = -zLim + ((c + 0.5) / cols) * (2 * zLim);
        const lp = -(tbN + 1) * Math.log(s) - (df + z * z) / (2 * s * s);
        const rel = Math.exp(lp - maxLog);
        if (rel < 0.04) continue;
        ctx.fillStyle = rgba(T.purple, clamp(rel, 0, 1) * (hlFun ? 0.72 : 0.48));
        ctx.fillRect(lBox.x + c * cw, lBox.y + r * ch, cw + 0.6, ch + 0.6);
      }
    }

    // 4 horizontal sigma slice chords showing widening widths
    [0.75, 1.0, 1.35, 1.8].forEach((sv) => {
      if (sv <= sMin || sv >= sMax) return;
      const py = toLY(sv);
      ctx.strokeStyle = rgba(T.amber, hlFun ? 0.9 : 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(toLX(-1.5 * sv), py);
      ctx.lineTo(toLX(1.5 * sv), py);
      ctx.stroke();
    });

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((zt) => ctx.fillText(String(zt), toLX(zt), lBox.y + lBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('s', lBox.x - 6, toLY(Math.min(1.0, sMax)));
    ctx.fillText(sMax.toFixed(1), lBox.x - 6, lBox.y + 8);

    // Right: Marginal Student-t_{df} vs. plug-in N(0, 1)
    const tCrit = studentTQuantile975(df);
    const yPeak = normalPdf(0, 0, 1) * 1.15;
    const toRX = (z: number) => rBox.x + ((z + zLim) / (2 * zLim)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - clamp(d / yPeak, 0, 1.02) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Marginal Student-t (df=${df}) vs. Normal`, rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Student-t fill & stroke
    ctx.beginPath();
    ctx.moveTo(toRX(-zLim), rBox.y + rBox.h);
    for (let i = 0; i <= 140; i++) {
      const z = -zLim + (i / 140) * (2 * zLim);
      ctx.lineTo(toRX(z), toRY(studentTPdf(z, df)));
    }
    ctx.lineTo(toRX(zLim), rBox.y + rBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlT ? 0.32 : 0.16);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const z = -zLim + (i / 140) * (2 * zLim);
      const px = toRX(z);
      const py = toRY(studentTPdf(z, df));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.teal, hlFun ? 0.45 : 0.98);
    ctx.lineWidth = hlT ? 3.4 : 2.4;
    ctx.stroke();

    // Normal dashed stroke
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const z = -zLim + (i / 140) * (2 * zLim);
      const px = toRX(z);
      const py = toRY(normalPdf(z, 0, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.amber, 0.95);
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.restore();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((zt) => ctx.fillText(String(zt), toRX(zt), rBox.y + rBox.h + 7));

    valTbN.textContent = `n = ${tbN} (df = ${df})`;
    tbReadout.textContent = `95% CI: t* = ±${tCrit.toFixed(2)} vs. z* = ±1.96`;
    tbEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">95% Half-Width</span>` +
      renderInlineMath(
        `\\hl{t-marginal}{teal}{t_{${df},\\,0.975}^* = ${tCrit.toFixed(2)}} \\;(${(tCrit / 1.96).toFixed(2)}\\times \\text{Normal}) \\qquad\\text{vs.}\\qquad z_{0.975}^* = 1.96`,
        false,
      ) +
      `</div>`;
  }

  tbPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tbN = Number(btn.dataset.n ?? '6');
      slTbN.value = String(tbN);
      tbPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawTb();
    });
  });

  slTbN.addEventListener('input', () => {
    tbN = Number(slTbN.value);
    drawTb();
  });

  // =========================================================================
  // Stage 03 — Neyman-Scott Paradox
  // =========================================================================
  const nsCanvas = q<HTMLCanvasElement>('#canvas-ns');
  const nsPresetBtns = qa<HTMLButtonElement>('.ns-preset');
  const nsRerollBtn = q<HTMLButtonElement>('#ns-reroll-btn');
  const slNsM = q<HTMLInputElement>('#sl-ns-m');
  const slNsK = q<HTMLInputElement>('#sl-ns-k');
  const valNsM = q('#val-ns-m');
  const valNsK = q('#val-ns-k');
  const nsReadout = q('#ns-readout');
  const nsEq = q('#ns-eq');

  let nsM = 2;
  let nsK = 50;
  let nsSeed = 505;
  let mleVals: number[] = [];
  let remlVals: number[] = [];

  function runNsSim() {
    const rng = createSeededRng(nsSeed);
    const trials = 400;
    mleVals = [];
    remlVals = [];
    for (let t = 0; t < trials; t++) {
      let ssw = 0;
      for (let g = 0; g < nsK; g++) {
        const xs: number[] = [];
        let sum = 0;
        for (let j = 0; j < nsM; j++) {
          const v = standardNormalSample(rng);
          xs.push(v);
          sum += v;
        }
        const mean = sum / nsM;
        for (let j = 0; j < nsM; j++) {
          const d = xs[j] - mean;
          ssw += d * d;
        }
      }
      mleVals.push(ssw / (nsK * nsM));
      remlVals.push(ssw / (nsK * (nsM - 1)));
    }
  }

  function drawNs() {
    const rectW = Math.max(260, Math.floor(nsCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(nsCanvas, cssH);
    const { ctx, w, h } = fitCanvas(nsCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlMle = activeHl === 'mle-bias';
    const hlReml = activeHl === 'marg-unbiased';

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.56), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left: overlaid histograms of MLE vs REML over [0, 2.0]
    const xMin = 0.0;
    const xMax = 1.9;
    const nBins = 28;
    const bw = (xMax - xMin) / nBins;
    const cMle = new Float64Array(nBins);
    const cReml = new Float64Array(nBins);
    let maxC = 1;
    mleVals.forEach((v) => {
      const b = Math.floor((v - xMin) / bw);
      if (b >= 0 && b < nBins) {
        cMle[b]++;
        if (cMle[b] > maxC) maxC = cMle[b];
      }
    });
    remlVals.forEach((v) => {
      const b = Math.floor((v - xMin) / bw);
      if (b >= 0 && b < nBins) {
        cReml[b]++;
        if (cReml[b] > maxC) maxC = cReml[b];
      }
    });

    const toLX = (v: number) => lBox.x + ((v - xMin) / (xMax - xMin)) * lBox.w;
    const pxBw = lBox.w / nBins;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`400 Worlds (m=${nsM}, K=${nsK}) — True σ² = 1.0`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // True sigma^2 = 1 line
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.fg, 0.65);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toLX(1.0), lBox.y);
    ctx.lineTo(toLX(1.0), lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    for (let b = 0; b < nBins; b++) {
      const hm = (cMle[b] / maxC) * (lBox.h * 0.9);
      const hr = (cReml[b] / maxC) * (lBox.h * 0.9);
      ctx.fillStyle = rgba(T.crimson, hlReml ? 0.22 : hlMle ? 0.78 : 0.56);
      ctx.fillRect(lBox.x + b * pxBw + 0.5, lBox.y + lBox.h - hm, Math.max(1, pxBw - 1), hm);
      ctx.fillStyle = rgba(T.teal, hlMle ? 0.22 : hlReml ? 0.78 : 0.52);
      ctx.fillRect(lBox.x + b * pxBw + 0.5, lBox.y + lBox.h - hr, Math.max(1, pxBw - 1), hr);
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0.0, 0.5, 1.0, 1.5].forEach((xt) => ctx.fillText(xt.toFixed(1), toLX(xt), lBox.y + lBox.h + 7));

    // Right: Asymptotic limit (m-1)/m vs true 1.0 over m=2..12
    const toRX = (m: number) => rBox.x + ((m - 2) / 10) * rBox.w;
    const toRY = (v: number) => rBox.y + rBox.h - clamp(v / 1.15, 0, 1) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Limit as K → ∞: (m−1)/m', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y);
    ctx.lineTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // True line at 1.0
    ctx.strokeStyle = rgba(T.teal, hlMle ? 0.45 : 0.95);
    ctx.lineWidth = hlReml ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(toRX(2), toRY(1.0));
    ctx.lineTo(toRX(12), toRY(1.0));
    ctx.stroke();

    // MLE limit curve
    ctx.strokeStyle = rgba(T.crimson, hlReml ? 0.45 : 0.95);
    ctx.lineWidth = hlMle ? 3.2 : 2.3;
    ctx.beginPath();
    for (let m = 2; m <= 12; m++) {
      const px = toRX(m);
      const py = toRY((m - 1) / m);
      if (m === 2) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const limM = (nsM - 1) / nsM;
    ctx.beginPath();
    ctx.arc(toRX(nsM), toRY(limM), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.textAlign = nsM > 8 ? 'right' : 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`MLE→${limM.toFixed(2)}`, nsM > 8 ? toRX(nsM) - 7 : toRX(nsM) + 7, toRY(limM) + 6);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [2, 4, 6, 8, 10, 12].forEach((mt) => ctx.fillText(String(mt), toRX(mt), rBox.y + rBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0.5', rBox.x - 6, toRY(0.5));
    ctx.fillText('1.0', rBox.x - 6, toRY(1.0));

    const meanMle = mleVals.reduce((a, b) => a + b, 0) / mleVals.length;
    const meanReml = remlVals.reduce((a, b) => a + b, 0) / remlVals.length;
    valNsM.textContent = `m = ${nsM}`;
    valNsK.textContent = `K = ${nsK}`;
    nsReadout.textContent = `avg MLE = ${meanMle.toFixed(3)} | avg REML = ${meanReml.toFixed(3)}`;
    nsEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Expectation</span>` +
      renderInlineMath(
        `\\hl{mle-bias}{crimson}{\\mathbb{E}[\\hat{\\sigma}^2_{\\mathrm{MLE}}] = \\frac{${nsM - 1}}{${nsM}} = ${limM.toFixed(3)}} \\qquad\\text{vs.}\\qquad \\hl{marg-unbiased}{teal}{\\mathbb{E}[\\hat{\\sigma}^2_{\\mathrm{marg}}] = 1.000}`,
        false,
      ) +
      `</div>`;
  }

  nsPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = NS_PRESETS[btn.dataset.preset ?? 'pairs'];
      if (!p) return;
      nsM = p.m;
      nsK = p.k;
      slNsM.value = String(nsM);
      slNsK.value = String(nsK);
      nsPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      runNsSim();
      drawNs();
    });
  });

  nsRerollBtn.addEventListener('click', () => {
    nsSeed += 31;
    runNsSim();
    drawNs();
  });

  [slNsM, slNsK].forEach((sl) => {
    sl.addEventListener('input', () => {
      nsM = Number(slNsM.value);
      nsK = Number(slNsK.value);
      runNsSim();
      drawNs();
    });
  });

  function drawAll() {
    drawNuis();
    drawTb();
    drawNs();
  }

  syncSwatches();
  runNsSim();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([nuisCanvas, tbCanvas, nsCanvas], drawAll);
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawAll();
  });

  return () => {
    offMathHl();
    offTheme();
    offResize();
  };
}
