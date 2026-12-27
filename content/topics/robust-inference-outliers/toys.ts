import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, normalPdf } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'gauss-drag': {
    label: 'Gaussian Pull (Unbounded)',
    tip: 'Quadratic penalty $(x_i - \\mu)^2/2$ pulls linearly without bound, letting one wild outlier drag $\\hat{\\mu}$ arbitrarily far.',
    color: 'amber',
  },
  't-redescend': {
    label: 'Student-t Redescending Pull',
    tip: 'Logarithmic tail penalty peaks and then drops back toward zero, ignoring distant glitches so the 7 clean points keep control.',
    color: 'teal',
  },
  'gauss-compromise': {
    label: 'Naive Gaussian Compromise',
    tip: 'Averages conflicting sensor groups into a confident peak at $0$—even when zero observations sit near $0$.',
    color: 'amber',
  },
  'mixture-split': {
    label: 'Mixture Posterior Split',
    tip: 'Models each reading as inlier or wide-variance glitch, preserving honest bimodal uncertainty when sensors disagree.',
    color: 'purple',
  },
  'ols-lever': {
    label: 'OLS Linear Influence',
    tip: 'Every residual pulls with strength $\\psi_{\\mathrm{OLS}}(r) = r$, turning a distant $x = 3.8$ outlier into a huge slope wrench.',
    color: 'amber',
  },
  'huber-cap': {
    label: 'Huber Capped Influence',
    tip: 'Smoothly caps pulling force at $\\pm\\delta$ once $|r| > \\delta$, keeping the fitted line locked onto the clean cluster.',
    color: 'teal',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'rob-q1':
    'Because the Student-$t$ influence curve redescends in the far tails, moving the outlier from $+4$ to $+14$ makes it look even more clearly like a glitch, pulling the posterior mean back toward $0$.',
  'rob-q2':
    'The mixture likelihood keeps both hypotheses alive—either the left pair or right pair is corrupted—producing two honest modes instead of collapsing into the empty gap at $0$.',
  'rob-q3':
    'Huber loss is linear outside $|r| > \\delta$, so its derivative $\\psi_{\\mathrm{Huber}}(r) = \\mathrm{clamp}(r, -\\delta, +\\delta)$ stays flat at $\\delta$ regardless of how huge the outlier residual becomes.',
};

const CLEAN_PTS = [-1.1, -0.6, -0.2, 0.0, 0.3, 0.7, 0.9];
const REG_XS = Array.from({ length: 12 }, (_, i) => -2.5 + (i / 11) * 4.7);
const REG_NOISE = [-0.2, 0.3, -0.1, 0.2, 0.0, -0.3, 0.1, 0.2, -0.2, 0.1, 0.0, -0.1];
const REG_YS_CLEAN = REG_XS.map((x, i) => 0.5 + 0.8 * x + REG_NOISE[i]);
const OUT_X = 3.8;

type ConflictMode = 'agree' | 'split' | 'three';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

function fitWls(xs: number[], ys: number[], ws: number[]): { a: number; b: number } {
  let sw = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < xs.length; i++) {
    sw += ws[i];
    sx += ws[i] * xs[i];
    sy += ws[i] * ys[i];
  }
  const mx = sx / sw;
  const my = sy / sw;
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - mx;
    num += ws[i] * dx * (ys[i] - my);
    den += ws[i] * dx * dx;
  }
  const b = den > 1e-12 ? num / den : 0;
  return { a: my - b * mx, b };
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-r1-g').style.background = rgba(T.amber, 0.92);
    q('#sw-r1-t').style.background = rgba(T.teal, 0.92);
    q('#sw-r2-g').style.background = rgba(T.amber, 0.92);
    q('#sw-r2-m').style.background = rgba(T.purple, 0.92);
    q('#sw-r3-ols').style.background = rgba(T.amber, 0.92);
    q('#sw-r3-hub').style.background = rgba(T.teal, 0.92);
  }

  // =========================================================================
  // Stage 01 — Gaussian vs. Student-t Outlier Robustness
  // =========================================================================
  const r1Canvas = q<HTMLCanvasElement>('#canvas-rob1');
  const r1PresetBtns = qa<HTMLButtonElement>('.r1-preset');
  const slR1Out = q<HTMLInputElement>('#sl-r1-out');
  const slR1Nu = q<HTMLInputElement>('#sl-r1-nu');
  const valR1Out = q('#val-r1-out');
  const valR1Nu = q('#val-r1-nu');
  const r1Readout = q('#r1-readout');
  const r1Eq = q('#r1-eq');

  let r1Out = 10.0;
  let r1Nu = 2;

  function computeR1PostMean(xOut: number, nu: number): { gMean: number; tMean: number; mu: number[]; pg: number[]; pt: number[] } {
    const pts = [...CLEAN_PTS, xOut];
    const N = 220;
    const muMin = -2.0;
    const muMax = 3.2;
    const dmu = (muMax - muMin) / (N - 1);
    const mu: number[] = [];
    const lg: number[] = [];
    const lt: number[] = [];
    for (let i = 0; i < N; i++) {
      const m = muMin + i * dmu;
      mu.push(m);
      let sg = 0;
      let st = 0;
      for (const x of pts) {
        const d = x - m;
        sg += -0.5 * d * d;
        st += -((nu + 1) / 2) * Math.log(1 + (d * d) / nu);
      }
      lg.push(sg);
      lt.push(st);
    }
    const mg = Math.max(...lg);
    const mt = Math.max(...lt);
    const rawG = lg.map((v) => Math.exp(v - mg));
    const rawT = lt.map((v) => Math.exp(v - mt));
    const sumG = rawG.reduce((a, b) => a + b, 0) * dmu;
    const sumT = rawT.reduce((a, b) => a + b, 0) * dmu;
    const pg = rawG.map((v) => v / sumG);
    const pt = rawT.map((v) => v / sumT);
    const gMean = mu.reduce((s, m, i) => s + m * pg[i] * dmu, 0);
    const tMean = mu.reduce((s, m, i) => s + m * pt[i] * dmu, 0);
    return { gMean, tMean, mu, pg, pt };
  }

  function drawR1() {
    const rectW = Math.max(260, Math.floor(r1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(r1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(r1Canvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlG = activeHl === 'gauss-drag';
    const hlT = activeHl === 't-redescend';

    const cur = computeR1PostMean(r1Out, r1Nu);

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.54), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left: Posterior densities
    const yPeak = Math.max(...cur.pg, ...cur.pt) * 1.16;
    const toLX = (m: number) => lBox.x + ((m - -2.0) / 5.2) * lBox.w;
    const toLY = (d: number) => lBox.y + lBox.h - clamp(d / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Posterior p(μ | D)  (ν = ${r1Nu})`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Student-t fill & stroke
    ctx.beginPath();
    ctx.moveTo(toLX(cur.mu[0]), lBox.y + lBox.h);
    cur.mu.forEach((m, i) => ctx.lineTo(toLX(m), toLY(cur.pt[i])));
    ctx.lineTo(toLX(cur.mu[cur.mu.length - 1]), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlT ? 0.34 : 0.16);
    ctx.fill();

    ctx.beginPath();
    cur.mu.forEach((m, i) => (i === 0 ? ctx.moveTo(toLX(m), toLY(cur.pt[i])) : ctx.lineTo(toLX(m), toLY(cur.pt[i]))));
    ctx.strokeStyle = rgba(T.teal, hlG ? 0.42 : 0.98);
    ctx.lineWidth = hlT ? 3.2 : 2.4;
    ctx.stroke();

    // Gaussian dashed
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    cur.mu.forEach((m, i) => (i === 0 ? ctx.moveTo(toLX(m), toLY(cur.pg[i])) : ctx.lineTo(toLX(m), toLY(cur.pg[i]))));
    ctx.strokeStyle = rgba(T.amber, hlT ? 0.42 : 0.98);
    ctx.lineWidth = hlG ? 3.2 : 2.3;
    ctx.stroke();
    ctx.restore();

    // Draw clean dots along baseline
    CLEAN_PTS.forEach((x) => {
      ctx.beginPath();
      ctx.arc(toLX(x), lBox.y + lBox.h - 4, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, 0.9);
      ctx.fill();
    });

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-1, 0, 1, 2, 3].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));

    // Right: Influence curve (posterior mean shift vs x_out in [0, 14])
    const oxMax = 14;
    const gInf: number[] = [];
    const tInf: number[] = [];
    for (let ox = 0; ox <= oxMax; ox += 0.5) {
      const res = computeR1PostMean(ox, r1Nu);
      gInf.push(res.gMean);
      tInf.push(res.tMean);
    }
    const yMax = Math.max(1.85, gInf[gInf.length - 1] * 1.1);
    const toRX = (ox: number) => rBox.x + (ox / oxMax) * rBox.w;
    const toRY = (m: number) => rBox.y + rBox.h - clamp(m / yMax, 0, 1.02) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Posterior Mean Shift vs. Outlier x_out', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y);
    ctx.lineTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Gaussian linear influence
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    gInf.forEach((v, idx) => (idx === 0 ? ctx.moveTo(toRX(idx * 0.5), toRY(v)) : ctx.lineTo(toRX(idx * 0.5), toRY(v))));
    ctx.strokeStyle = rgba(T.amber, hlT ? 0.4 : 0.95);
    ctx.lineWidth = hlG ? 3.2 : 2.1;
    ctx.stroke();
    ctx.restore();

    // Student-t redescending curve
    ctx.beginPath();
    tInf.forEach((v, idx) => (idx === 0 ? ctx.moveTo(toRX(idx * 0.5), toRY(v)) : ctx.lineTo(toRX(idx * 0.5), toRY(v))));
    ctx.strokeStyle = rgba(T.teal, hlG ? 0.4 : 0.98);
    ctx.lineWidth = hlT ? 3.2 : 2.4;
    ctx.stroke();

    if (r1Out >= 0) {
      ctx.beginPath();
      ctx.arc(toRX(r1Out), toRY(cur.gMean), 5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(toRX(r1Out), toRY(cur.tMean), 5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fill();
    }

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 4, 8, 12].forEach((xt) => ctx.fillText(String(xt), toRX(xt), rBox.y + rBox.h + 7));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', rBox.x - 6, toRY(0));
    ctx.fillText('1.0', rBox.x - 6, toRY(1.0));

    valR1Out.textContent = `${r1Out >= 0 ? '+' : ''}${r1Out.toFixed(1)}`;
    valR1Nu.textContent = `\u03bd = ${r1Nu}`;
    r1Readout.textContent = `Gauss = ${cur.gMean.toFixed(2)} | Student-t = ${cur.tMean.toFixed(2)}`;
    r1Eq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Estimate</span>` +
      renderInlineMath(
        `\\hl{gauss-drag}{amber}{\\hat{\\mu}_{\\mathrm{Gauss}} = ${cur.gMean.toFixed(2)}} \\qquad\\text{vs.}\\qquad \\hl{t-redescend}{teal}{\\hat{\\mu}_{t_${r1Nu}} = ${cur.tMean.toFixed(2)}}`,
        false,
      ) +
      `</div>`;
  }

  r1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      r1Out = Number(btn.dataset.out ?? '10.0');
      slR1Out.value = String(r1Out);
      r1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawR1();
    });
  });

  [slR1Out, slR1Nu].forEach((sl) => {
    sl.addEventListener('input', () => {
      r1Out = Number(slR1Out.value);
      r1Nu = Number(slR1Nu.value);
      drawR1();
    });
  });

  // =========================================================================
  // Stage 02 — Bimodal Conflict Mixture Likelihood
  // =========================================================================
  const r2Canvas = q<HTMLCanvasElement>('#canvas-rob2');
  const r2PresetBtns = qa<HTMLButtonElement>('.r2-preset');
  const slR2Sep = q<HTMLInputElement>('#sl-r2-sep');
  const slR2Eps = q<HTMLInputElement>('#sl-r2-eps');
  const valR2Sep = q('#val-r2-sep');
  const valR2Eps = q('#val-r2-eps');
  const r2Readout = q('#r2-readout');
  const r2Eq = q('#r2-eq');

  let r2Mode: ConflictMode = 'split';
  let r2Sep = 6.0;
  let r2Eps = 0.15;

  function drawR2() {
    const rectW = Math.max(260, Math.floor(r2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(r2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(r2Canvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlG = activeHl === 'gauss-compromise';
    const hlM = activeHl === 'mixture-split';

    const half = r2Sep / 2;
    const pts =
      r2Mode === 'agree'
        ? [-0.4, -0.1, 0.2, 0.4]
        : r2Mode === 'split'
          ? [-half - 0.2, -half + 0.2, half - 0.2, half + 0.2]
          : [-half - 0.3, -half, -half + 0.3, half];

    const N = 260;
    const muMin = -6.0;
    const muMax = 6.0;
    const dmu = (muMax - muMin) / (N - 1);
    const mu: number[] = [];
    const lg: number[] = [];
    const lm: number[] = [];
    for (let i = 0; i < N; i++) {
      const m = muMin + i * dmu;
      mu.push(m);
      let sg = 0;
      let sm = 0;
      for (const x of pts) {
        sg += Math.log(Math.max(1e-30, normalPdf(x, m, 1)));
        const mix = (1 - r2Eps) * normalPdf(x, m, 1) + r2Eps * normalPdf(x, m, 6);
        sm += Math.log(Math.max(1e-30, mix));
      }
      lg.push(sg);
      lm.push(sm);
    }
    const mg = Math.max(...lg);
    const mm = Math.max(...lm);
    const rawG = lg.map((v) => Math.exp(v - mg));
    const rawM = lm.map((v) => Math.exp(v - mm));
    const pg = rawG.map((v) => v / (rawG.reduce((a, b) => a + b, 0) * dmu));
    const pm = rawM.map((v) => v / (rawM.reduce((a, b) => a + b, 0) * dmu));
    let bestI = 0;
    pm.forEach((v, i) => {
      if (v > pm[bestI]) bestI = i;
    });
    const muMap = mu[bestI];
    const inlierW = pts.map((x) => {
      const pIn = (1 - r2Eps) * normalPdf(x, muMap, 1);
      const pOut = r2Eps * normalPdf(x, muMap, 6);
      return pIn / Math.max(1e-30, pIn + pOut);
    });

    const padL = 38;
    const padR = 16;
    const padT = 32;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.60), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    const yPeak = Math.max(...pg, ...pm) * 1.16;
    const toLX = (m: number) => lBox.x + ((m - muMin) / (muMax - muMin)) * lBox.w;
    const toLY = (d: number) => lBox.y + lBox.h - clamp(d / yPeak, 0, 1.02) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Posterior: Naive Gaussian vs. Mixture', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Mixture fill & stroke
    ctx.beginPath();
    ctx.moveTo(toLX(muMin), lBox.y + lBox.h);
    mu.forEach((m, i) => ctx.lineTo(toLX(m), toLY(pm[i])));
    ctx.lineTo(toLX(muMax), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.purple, hlM ? 0.34 : 0.18);
    ctx.fill();

    ctx.beginPath();
    mu.forEach((m, i) => (i === 0 ? ctx.moveTo(toLX(m), toLY(pm[i])) : ctx.lineTo(toLX(m), toLY(pm[i]))));
    ctx.strokeStyle = rgba(T.purple, hlG ? 0.42 : 0.98);
    ctx.lineWidth = hlM ? 3.2 : 2.4;
    ctx.stroke();

    // Gaussian dashed
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    mu.forEach((m, i) => (i === 0 ? ctx.moveTo(toLX(m), toLY(pg[i])) : ctx.lineTo(toLX(m), toLY(pg[i]))));
    ctx.strokeStyle = rgba(T.amber, hlM ? 0.42 : 0.98);
    ctx.lineWidth = hlG ? 3.2 : 2.2;
    ctx.stroke();
    ctx.restore();

    // Sensor dots
    pts.forEach((x) => {
      ctx.beginPath();
      ctx.arc(toLX(x), lBox.y + lBox.h - 4, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, 0.95);
      ctx.fill();
    });

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));

    // Right: per-sensor inlier probability at MAP
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Inlier P at μ_MAP=${muMap.toFixed(1)}`, rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    const bw = Math.min(38, rBox.w / 6);
    inlierW.forEach((iw, idx) => {
      const cx = rBox.x + ((idx + 0.5) / inlierW.length) * rBox.w;
      const bh = iw * (rBox.h * 0.88);
      ctx.fillStyle = rgba(iw < 0.5 ? T.crimson : T.teal, 0.86);
      ctx.fillRect(cx - bw / 2, rBox.y + rBox.h - bh, bw, bh);

      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(iw < 0.5 ? T.crimson : T.teal, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${Math.round(iw * 100)}%`, cx, rBox.y + rBox.h - bh - 4);

      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textBaseline = 'top';
      ctx.fillText(`s${idx + 1}`, cx, rBox.y + rBox.h + 7);
    });

    valR2Sep.textContent = r2Sep.toFixed(1);
    valR2Eps.textContent = r2Eps.toFixed(2);
    const pAt0 = pm[Math.round(N / 2)];
    r2Readout.textContent = `MAP = ${muMap.toFixed(2)} | p_mix(0) = ${pAt0.toFixed(3)}`;
    r2Eq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Midpoint</span>` +
      renderInlineMath(
        `\\hl{gauss-compromise}{amber}{p_{\\mathrm{Gauss}}(0) = ${pg[Math.round(N / 2)].toFixed(3)}} \\qquad\\text{vs.}\\qquad \\hl{mixture-split}{purple}{p_{\\mathrm{mix}}(0) = ${pAt0.toFixed(3)}}`,
        false,
      ) +
      `</div>`;
  }

  r2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      r2Mode = (btn.dataset.preset as ConflictMode) ?? 'split';
      r2Sep = r2Mode === 'agree' ? 0.0 : r2Mode === 'split' ? 6.0 : 6.0;
      slR2Sep.value = String(r2Sep);
      r2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawR2();
    });
  });

  [slR2Sep, slR2Eps].forEach((sl) => {
    sl.addEventListener('input', () => {
      r2Sep = Number(slR2Sep.value);
      r2Eps = Number(slR2Eps.value);
      drawR2();
    });
  });

  // =========================================================================
  // Stage 03 — OLS vs. Huber IRLS Regression
  // =========================================================================
  const r3Canvas = q<HTMLCanvasElement>('#canvas-rob3');
  const r3PresetBtns = qa<HTMLButtonElement>('.r3-preset');
  const slR3Yout = q<HTMLInputElement>('#sl-r3-yout');
  const slR3Delta = q<HTMLInputElement>('#sl-r3-delta');
  const valR3Yout = q('#val-r3-yout');
  const valR3Delta = q('#val-r3-delta');
  const r3Readout = q('#r3-readout');
  const r3Eq = q('#r3-eq');

  let r3Yout = -5.5;
  let r3Delta = 1.0;

  function drawR3() {
    const rectW = Math.max(260, Math.floor(r3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(r3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(r3Canvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlOls = activeHl === 'ols-lever';
    const hlHub = activeHl === 'huber-cap';

    const xs = [...REG_XS, OUT_X];
    const ys = [...REG_YS_CLEAN, r3Yout];
    const ols = fitWls(xs, ys, xs.map(() => 1));
    let hub = { ...ols };
    for (let it = 0; it < 25; it++) {
      const ws = xs.map((x, i) => {
        const r = Math.abs(ys[i] - (hub.a + hub.b * x));
        return r <= r3Delta ? 1.0 : r3Delta / Math.max(r, 1e-12);
      });
      hub = fitWls(xs, ys, ws);
    }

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

    // Left: Scatter + OLS & Huber lines
    const xMin = -3.0;
    const xMax = 4.3;
    const yMin = -6.5;
    const yMax = 10.5;
    const toLX = (x: number) => lBox.x + ((x - xMin) / (xMax - xMin)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h - ((clamp(y, yMin, yMax) - yMin) / (yMax - yMin)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('True Slope = +0.80 (+1 Lever Outlier)', lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.border, 0.8);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    // OLS line (dashed amber)
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlHub ? 0.42 : 0.98);
    ctx.lineWidth = hlOls ? 3.4 : 2.3;
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), toLY(ols.a + ols.b * xMin));
    ctx.lineTo(toLX(xMax), toLY(ols.a + ols.b * xMax));
    ctx.stroke();
    ctx.restore();

    // Huber line (solid teal)
    ctx.strokeStyle = rgba(T.teal, hlOls ? 0.42 : 0.98);
    ctx.lineWidth = hlHub ? 3.4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(toLX(xMin), toLY(hub.a + hub.b * xMin));
    ctx.lineTo(toLX(xMax), toLY(hub.a + hub.b * xMax));
    ctx.stroke();

    // Clean dots
    REG_XS.forEach((x, i) => {
      ctx.beginPath();
      ctx.arc(toLX(x), toLY(REG_YS_CLEAN[i]), 3.8, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, 0.9);
      ctx.fill();
    });

    // Outlier dot
    ctx.beginPath();
    ctx.arc(toLX(OUT_X), toLY(r3Yout), 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 7));

    // Right: psi(r) influence function over [-5, 5]
    const rLim = 5.0;
    const toRX = (r: number) => rBox.x + ((r + rLim) / (2 * rLim)) * rBox.w;
    const toRY = (p: number) => rBox.y + rBox.h / 2 - (p / rLim) * (rBox.h * 0.46);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Pull Function ψ(r) vs. Residual r', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, toRY(0));
    ctx.lineTo(rBox.x + rBox.w, toRY(0));
    ctx.moveTo(toRX(0), rBox.y);
    ctx.lineTo(toRX(0), rBox.y + rBox.h);
    ctx.stroke();

    // OLS linear pull
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlHub ? 0.42 : 0.96);
    ctx.lineWidth = hlOls ? 3.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(toRX(-rLim), toRY(-rLim));
    ctx.lineTo(toRX(rLim), toRY(rLim));
    ctx.stroke();
    ctx.restore();

    // Huber clamped pull
    ctx.strokeStyle = rgba(T.teal, hlOls ? 0.42 : 0.98);
    ctx.lineWidth = hlHub ? 3.2 : 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const r = -rLim + (i / 100) * (2 * rLim);
      const pr = clamp(r, -r3Delta, r3Delta);
      if (i === 0) ctx.moveTo(toRX(r), toRY(pr));
      else ctx.lineTo(toRX(r), toRY(pr));
    }
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((rt) => ctx.fillText(String(rt), toRX(rt), rBox.y + rBox.h + 7));

    valR3Yout.textContent = r3Yout.toFixed(1);
    valR3Delta.textContent = r3Delta.toFixed(1);
    r3Readout.textContent = `OLS slope = ${ols.b.toFixed(2)} | Huber = ${hub.b.toFixed(2)} (true 0.80)`;
    r3Eq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Slope</span>` +
      renderInlineMath(
        `\\hl{ols-lever}{amber}{\\hat{\\beta}_{\\mathrm{OLS}} = ${ols.b.toFixed(2)}} \\qquad\\text{vs.}\\qquad \\hl{huber-cap}{teal}{\\hat{\\beta}_{\\mathrm{Huber}} = ${hub.b.toFixed(2)}} \\qquad(\\text{true } 0.80)`,
        false,
      ) +
      `</div>`;
  }

  r3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      r3Yout = Number(btn.dataset.yout ?? '-5.5');
      slR3Yout.value = String(r3Yout);
      r3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawR3();
    });
  });

  [slR3Yout, slR3Delta].forEach((sl) => {
    sl.addEventListener('input', () => {
      r3Yout = Number(slR3Yout.value);
      r3Delta = Number(slR3Delta.value);
      drawR3();
    });
  });

  function drawAll() {
    drawR1();
    drawR2();
    drawR3();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([r1Canvas, r2Canvas, r3Canvas], drawAll);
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
