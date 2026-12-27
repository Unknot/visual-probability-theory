import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  type MathHighlightDef,
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
} from '../../../src/components/VizStage';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  a: 'On the steep wall, opposite-sign steps cancel out inside the momentum buffer; along the flat floor, consistent gradients accumulate speed. At $\\kappa = 16, \\eta = 0.09, \\mu = 0.65$, momentum reaches loss 0.00004 in 30 steps versus 0.020 for vanilla GD.',
  c: 'By the square-root law from sampling averages, quadrupling batch size $B$ cuts gradient standard error roughly in half ($\\mathrm{SE} \\propto 1/\\sqrt{B}$). Smaller noise shrinks the constant-$\\eta$ ball around the minimum, whereas moderate noise helps knock marbles off flat saddle ridges.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'momentum-term': {
    label: 'Momentum Velocity Carry-Over',
    color: 'teal',
    tip: 'Carries a fraction $\\mu$ of prior velocity forward so alternating wall bounces cancel out while consistent valley-floor slopes compound like a heavy marble.',
  },
  'stability-limit': {
    label: 'Curvature Stability Cliff',
    color: 'crimson',
    tip: 'Above $\\eta = 2/\\kappa$, each step leaps past the valley bottom onto a higher opposite wall, making vanilla GD explode exponentially instead of converging.',
  },
  'noise-cloud-se': {
    label: 'Gradient Noise Standard Error',
    color: 'teal',
    tip: 'Measures how wildly a mini-batch slope jitters around the true gradient; with constant $\\eta$, this jitter keeps iterates orbiting in a stationary noise cloud.',
  },
  'sqrt-batch-law': {
    label: 'Square-Root Batch Law',
    color: 'purple',
    tip: 'Combines $1/\\sqrt{B}$ sampling decay with finite-population correction: quadrupling $B$ halves slope noise, and hitting full batch $B = N$ collapses it to zero.',
  },
  'unbiased-gradient': {
    label: 'Unbiased Expected Gradient',
    color: 'blue',
    tip: 'Each random mini-batch misses the exact slope, yet $\\mathbb{E}[\\nabla \\hat{\\mathcal{L}}_{\\mathcal{B}}(\\theta)] = \\nabla \\mathcal{L}(\\theta)$ ensures average drift tracks the true full-batch descent path.',
  },
  'zero-gradient-trap': {
    label: 'Zero-Gradient Stationary Point',
    color: 'crimson',
    tip: 'Vanishing slope catches true minima and deceptive saddle ridges alike, because $\\nabla \\mathcal{L} = \\mathbf{0}$ alone cannot distinguish upward from downward curvature.',
  },
  'saddle-curvature': {
    label: 'Opposite-Sign Saddle Curvature',
    color: 'teal',
    tip: 'The minus sign creates a knife-edge: loss climbs steeply along $x$ while plunging downhill along $y$, so slight sideways noise breaks the stall.',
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
  // Stage 01 — Narrow Canyon: Overshoot Stability & Momentum Glide
  // =========================================================================
  const valCanvas = q<HTMLCanvasElement>('#canvas-valley');
  const valPresetBtns = qa<HTMLButtonElement>('.val-preset');
  const btnValStep = q<HTMLButtonElement>('#btn-val-step');
  const btnValPlay = q<HTMLButtonElement>('#btn-val-play');
  const btnValReset = q<HTMLButtonElement>('#btn-val-reset');
  const slValEta = q<HTMLInputElement>('#sl-val-eta');
  const slValMu = q<HTMLInputElement>('#sl-val-mu');
  const slValK = q<HTMLInputElement>('#sl-val-k');
  const valValEta = q<HTMLElement>('#val-val-eta');
  const valValMu = q<HTMLElement>('#val-val-mu');
  const valValK = q<HTMLElement>('#val-val-k');
  const valReadout = q<HTMLElement>('#val-readout');
  const valEq = q<HTMLElement>('#val-eq');

  const VAL_STEPS = 30;
  let valStart: [number, number] = [-3.4, 1.1];
  let valK = 16;
  let valEta = 0.09;
  let valMu = 0.65;
  let valStep = VAL_STEPS;
  let valPlaying = false;
  let valRaf = 0;
  let valLastTick = 0;
  let valEqKey = '';
  let valLeftRect = { x: 0, y: 0, w: 1, h: 1, xLo: -4.2, xHi: 4.2, yLo: -2.0, yHi: 2.0 };
  let valDragging = false;

  function stopValPlay() {
    valPlaying = false;
    if (valRaf) {
      cancelAnimationFrame(valRaf);
      valRaf = 0;
    }
    btnValPlay.setAttribute('aria-pressed', 'false');
    btnValPlay.textContent = 'Play';
  }

  function simValley() {
    const loss = (x: number, y: number) => 0.5 * (x * x + valK * y * y);
    const gdPath: Array<[number, number]> = [valStart];
    const gdLoss: number[] = [loss(valStart[0], valStart[1])];
    const momPath: Array<[number, number]> = [valStart];
    const momLoss: number[] = [loss(valStart[0], valStart[1])];

    let gx = valStart[0];
    let gy = valStart[1];
    let mx = valStart[0];
    let my = valStart[1];
    let vx = 0;
    let vy = 0;
    let gdBlow = false;
    let momBlow = false;

    for (let s = 0; s < VAL_STEPS; s++) {
      gx -= valEta * gx;
      gy -= valEta * valK * gy;
      const gl = loss(gx, gy);
      if (!Number.isFinite(gl) || gl > 1e8) gdBlow = true;
      gdPath.push([clamp(gx, -8, 8), clamp(gy, -4, 4)]);
      gdLoss.push(Math.min(gl, 1e8));

      vx = valMu * vx + mx;
      vy = valMu * vy + valK * my;
      mx -= valEta * vx;
      my -= valEta * vy;
      const ml = loss(mx, my);
      if (!Number.isFinite(ml) || ml > 1e8) momBlow = true;
      momPath.push([clamp(mx, -8, 8), clamp(my, -4, 4)]);
      momLoss.push(Math.min(ml, 1e8));
    }
    return { gdPath, gdLoss, momPath, momLoss, gdBlow, momBlow };
  }

  function tickValPlay(now: number) {
    if (!valPlaying) return;
    if (now - valLastTick >= 110) {
      valLastTick = now;
      if (valStep < VAL_STEPS) {
        valStep++;
        drawValley();
      } else {
        stopValPlay();
        return;
      }
    }
    valRaf = requestAnimationFrame(tickValPlay);
  }

  function drawValley() {
    const sim = simValley();
    const etaMax = 2 / valK;
    const unstable = valEta > etaMax + 1e-6;
    const hlMom = activeHl === 'momentum-term';
    const hlStab = activeHl === 'stability-limit';

    const rectW = Math.max(260, Math.floor(valCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 515 : 330;
    syncCanvasHeight(valCanvas, cssH);
    const { ctx, w, h } = fitCanvas(valCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 36;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.56, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL + 4, y: leftBox.y + leftBox.h + 52, w: w - padL - padR - 4, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    const xLo = -4.2;
    const xHi = 4.2;
    const yLo = -2.0;
    const yHi = 2.0;
    valLeftRect = { ...leftBox, xLo, xHi, yLo, yHi };
    const toLX = (xv: number) => leftBox.x + ((xv - xLo) / (xHi - xLo)) * leftBox.w;
    const toLY = (yv: number) => leftBox.y + leftBox.h - ((yv - yLo) / (yHi - yLo)) * leftBox.h;

    // --- Left panel: Elliptical contours ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Contours (κ=${valK}) — drag start marble`, leftBox.x, leftBox.y - 22);

    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.clip();

    // Draw ellipses 0.5*(x^2 + k*y^2) = c
    const levels = [0.25, 1.0, 2.5, 5.5, 10, 16, 25];
    levels.forEach((lv, idx) => {
      const rx = Math.sqrt(2 * lv);
      const ry = Math.sqrt((2 * lv) / valK);
      ctx.strokeStyle = hlStab
        ? rgba(T.crimson, Math.max(0.28, 0.72 - idx * 0.06))
        : rgba(T.border, (hlMom ? 0.62 : 0.9) - idx * 0.05);
      ctx.lineWidth = hlStab ? 1.65 : 1.1;
      ctx.beginPath();
      for (let a = 0; a <= 80; a++) {
        const ang = (a / 80) * Math.PI * 2;
        const px = toLX(rx * Math.cos(ang));
        const py = toLY(ry * Math.sin(ang));
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });

    // Global optimum crosshair
    ctx.strokeStyle = rgba(T.blue, hlMom || hlStab ? 0.5 : 0.8);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(toLX(0) - 6, toLY(0));
    ctx.lineTo(toLX(0) + 6, toLY(0));
    ctx.moveTo(toLX(0), toLY(0) - 6);
    ctx.lineTo(toLX(0), toLY(0) + 6);
    ctx.stroke();

    // Vanilla GD path (dashed amber)
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.amber, hlMom ? 0.34 : hlStab ? 0.58 : 0.94);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    for (let s = 0; s <= valStep; s++) {
      const px = toLX(sim.gdPath[s][0]);
      const py = toLY(sim.gdPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Momentum path (solid teal)
    if (hlMom) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= valStep; s++) {
        const px = toLX(sim.momPath[s][0]);
        const py = toLY(sim.momPath[s][1]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlStab ? 0.5 : 0.98);
    ctx.lineWidth = hlMom ? 3.2 : 2.4;
    ctx.beginPath();
    for (let s = 0; s <= valStep; s++) {
      const px = toLX(sim.momPath[s][0]);
      const py = toLY(sim.momPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Active endpoint marbles
    const gdEnd = sim.gdPath[valStep];
    const momEnd = sim.momPath[valStep];
    ctx.beginPath();
    ctx.arc(toLX(gdEnd[0]), toLY(gdEnd[1]), 4.4, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, hlMom ? 0.4 : hlStab ? 0.65 : 0.98);
    ctx.fill();

    if (hlMom) {
      ctx.beginPath();
      ctx.arc(toLX(momEnd[0]), toLY(momEnd[1]), 11, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 0.26);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(toLX(momEnd[0]), toLY(momEnd[1]), hlMom ? 6.2 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, hlStab ? 0.55 : 0.98);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Start marble ring
    ctx.beginPath();
    ctx.arc(toLX(valStart[0]), toLY(valStart[1]), 5.6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.card, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.fg, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xv) => {
      ctx.textAlign = 'center';
      ctx.fillText(String(xv), toLX(xv), leftBox.y + leftBox.h + 6);
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-1, 0, 1].forEach((yv) => ctx.fillText(String(yv), leftBox.x - 5, toLY(yv)));

    // --- Right panel: log10(Loss) convergence ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Log₁₀ loss vs. iteration t', rightBox.x, rightBox.y - 22);

    // Stability badge in top headroom
    const badgeH = 26;
    const badgeTxt = unstable ? `η=${valEta.toFixed(2)} > 2/κ=${etaMax.toFixed(3)} DIVERGES!` : `η=${valEta.toFixed(2)} ≤ 2/κ=${etaMax.toFixed(3)} stable ✓`;
    const badgeColor = hlStab ? T.crimson : unstable ? T.crimson : T.teal;
    if (hlStab) {
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.28);
      ctx.lineWidth = 6;
      ctx.strokeRect(rightBox.x - 1, rightBox.y - 1, rightBox.w + 2, badgeH + 2);
      ctx.restore();
    }
    ctx.fillStyle = hlStab ? rgba(T.crimson, T.dark ? 0.16 : 0.1) : rgba(T.surface, 0.94);
    ctx.strokeStyle = rgba(badgeColor, hlStab ? 1 : 0.85);
    ctx.lineWidth = hlStab ? 2.0 : 1.2;
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.strokeRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(badgeColor, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, rightBox.x + rightBox.w / 2, rightBox.y + badgeH / 2);

    const chartTop = rightBox.y + badgeH + 14;
    const chartH = rightBox.y + rightBox.h - chartTop;
    const logMin = -5;
    const logMax = unstable || sim.gdBlow || sim.momBlow ? 6 : 2;
    const toRX = (s: number) => rightBox.x + (s / VAL_STEPS) * rightBox.w;
    const toRY = (lv: number) => {
      const l10 = Math.log10(Math.max(lv, 1e-6));
      return chartTop + chartH - (clamp(l10, logMin, logMax) - logMin) / (logMax - logMin) * chartH;
    };

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let p = Math.ceil(logMin); p <= logMax; p += logMax > 3 ? 3 : 2) {
      const gy = chartTop + chartH - ((p - logMin) / (logMax - logMin)) * chartH;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, gy);
      ctx.lineTo(rightBox.x + rightBox.w, gy);
      ctx.stroke();
      ctx.fillText(`1e${p}`, rightBox.x - 4, gy);
    }

    // Vanilla GD log-loss
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.amber, hlMom ? 0.34 : hlStab ? 0.58 : 0.95);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let s = 0; s <= valStep; s++) {
      const px = toRX(s);
      const py = toRY(sim.gdLoss[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Momentum log-loss
    if (hlMom) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= valStep; s++) {
        const px = toRX(s);
        const py = toRY(sim.momLoss[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlStab ? 0.52 : 0.98);
    ctx.lineWidth = hlMom ? 3.2 : 2.4;
    ctx.beginPath();
    for (let s = 0; s <= valStep; s++) {
      const px = toRX(s);
      const py = toRY(sim.momLoss[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, chartTop + chartH);
    ctx.lineTo(rightBox.x + rightBox.w, chartTop + chartH);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, 15, 30].forEach((sv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`t=${sv}`, toRX(sv), chartTop + chartH + 6);
    });

    const fGd = sim.gdLoss[valStep];
    const fMom = sim.momLoss[valStep];
    const fmtL = (v: number) => (v > 9999 ? `${v.toExponential(1)}` : v < 0.001 ? v.toExponential(1) : v.toFixed(4));

    valValEta.textContent = `η = ${valEta.toFixed(2)}`;
    valValMu.textContent = `μ = ${valMu.toFixed(2)}`;
    valValK.textContent = `κ = ${valK}`;
    valReadout.textContent = `t=${valStep}/${VAL_STEPS} | L_GD=${fmtL(fGd)} | L_mom=${fmtL(fMom)}`;

    const eqKey = `${valK}|${valEta.toFixed(2)}|${valMu.toFixed(2)}|${valStep}|${valStart[0].toFixed(1)},${valStart[1].toFixed(1)}`;
    if (eqKey !== valEqKey) {
      valEqKey = eqKey;
      valEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Stability</span>${renderInlineMath(`\\eta_{\\max} = \\hl{stability-limit}{crimson}{\\frac{2}{\\kappa}} = \\frac{2}{${valK}} = \\mathbf{${etaMax.toFixed(3)}}`, false)} &nbsp;(${unstable ? 'overshoots wall!' : 'inside stable zone'})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Loss (t=${valStep})</span>${renderInlineMath(`\\mathcal{L}_{\\mathrm{GD}} = \\mathbf{${fmtL(fGd)}}`, false)} vs. ${renderInlineMath(`\\hl{momentum-term}{teal}{\\mathcal{L}_{\\mathrm{mom}}} = \\mathbf{${fmtL(fMom)}}`, false)}</div>`;
    }
  }

  function updateValStart(ev: PointerEvent) {
    const rect = valCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    const { x, y, w, h, xLo, xHi, yLo, yHi } = valLeftRect;
    valStart = [
      clamp(xLo + ((lx - x) / w) * (xHi - xLo), -3.8, 3.8),
      clamp(yLo + ((y + h - ly) / h) * (yHi - yLo), -1.7, 1.7),
    ];
    drawValley();
  }
  const onValDown = (ev: PointerEvent) => {
    const rect = valCanvas.getBoundingClientRect();
    const lx = ev.clientX - rect.left;
    const ly = ev.clientY - rect.top;
    if (lx < valLeftRect.x || lx > valLeftRect.x + valLeftRect.w || ly < valLeftRect.y || ly > valLeftRect.y + valLeftRect.h) return;
    stopValPlay();
    valDragging = true;
    valCanvas.setPointerCapture(ev.pointerId);
    updateValStart(ev);
  };
  const onValMove = (ev: PointerEvent) => {
    if (valDragging) updateValStart(ev);
  };
  const onValUp = () => {
    valDragging = false;
  };
  valCanvas.addEventListener('pointerdown', onValDown);
  valCanvas.addEventListener('pointermove', onValMove);
  valCanvas.addEventListener('pointerup', onValUp);
  valCanvas.addEventListener('pointercancel', onValUp);

  valPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopValPlay();
      const p = btn.dataset.preset;
      valStart = [-3.4, 1.1];
      if (p === 'canyon') {
        valK = 16;
        valEta = 0.09;
        valMu = 0.65;
      } else if (p === 'blowup') {
        valK = 16;
        valEta = 0.14;
        valMu = 0.00;
      } else if (p === 'round') {
        valK = 1;
        valEta = 0.36;
        valMu = 0.00;
      } else if (p === 'ring') {
        valK = 16;
        valEta = 0.08;
        valMu = 0.92;
      }
      slValK.value = String(valK);
      slValEta.value = valEta.toFixed(2);
      slValMu.value = valMu.toFixed(2);
      valStep = VAL_STEPS;
      drawValley();
    });
  });

  btnValStep.addEventListener('click', () => {
    stopValPlay();
    valStep = valStep >= VAL_STEPS ? 0 : valStep + 1;
    drawValley();
  });
  btnValReset.addEventListener('click', () => {
    stopValPlay();
    valStep = 0;
    drawValley();
  });
  btnValPlay.addEventListener('click', () => {
    if (valPlaying) {
      stopValPlay();
      return;
    }
    if (prefersReducedMotion()) {
      valStep = VAL_STEPS;
      drawValley();
      return;
    }
    if (valStep >= VAL_STEPS) valStep = 0;
    valPlaying = true;
    btnValPlay.setAttribute('aria-pressed', 'true');
    btnValPlay.textContent = 'Pause';
    valLastTick = performance.now();
    drawValley();
    valRaf = requestAnimationFrame(tickValPlay);
  });

  slValEta.addEventListener('input', () => {
    stopValPlay();
    valEta = Number(slValEta.value);
    drawValley();
  });
  slValMu.addEventListener('input', () => {
    stopValPlay();
    valMu = Number(slValMu.value);
    drawValley();
  });
  slValK.addEventListener('input', () => {
    stopValPlay();
    valK = Number(slValK.value);
    drawValley();
  });

  // =========================================================================
  // Stage 02 — Mini-Batch SGD & Exact 1/√B Noise Cloud
  // =========================================================================
  const sgdCanvas = q<HTMLCanvasElement>('#canvas-sgd');
  const sgdPresetBtns = qa<HTMLButtonElement>('.sgd-preset');
  const sgdSchedBtns = qa<HTMLButtonElement>('.sgd-sched');
  const btnSgdSeed = q<HTMLButtonElement>('#btn-sgd-seed');
  const slSgdB = q<HTMLInputElement>('#sl-sgd-b');
  const slSgdEta = q<HTMLInputElement>('#sl-sgd-eta');
  const valSgdB = q<HTMLElement>('#val-sgd-b');
  const valSgdEta = q<HTMLElement>('#val-sgd-eta');
  const sgdReadout = q<HTMLElement>('#sgd-readout');
  const sgdEq = q<HTMLElement>('#sgd-eq');

  const SGD_N = 64;
  const SGD_STEPS = 60;
  let sgdB = 4;
  let sgdEta = 0.14;
  let sgdSched: 'const' | 'decay' = 'const';
  let sgdSeed = 42;
  let sgdEqKey = '';

  const sgdPts: Array<[number, number]> = (() => {
    const rng = createSeededRng(42042);
    const raw = Array.from({ length: SGD_N }, () => [
      standardNormalSample(rng) * 1.6,
      standardNormalSample(rng) * 1.6,
    ] as [number, number]);
    const mx = raw.reduce((s, p) => s + p[0], 0) / SGD_N;
    const my = raw.reduce((s, p) => s + p[1], 0) / SGD_N;
    return raw.map(([x, y]) => [x - mx, y - my]);
  })();

  const sgdVarSum = (() => {
    const vx = sgdPts.reduce((s, p) => s + p[0] * p[0], 0) / (SGD_N - 1);
    const vy = sgdPts.reduce((s, p) => s + p[1] * p[1], 0) / (SGD_N - 1);
    return vx + vy;
  })();
  const sgdSigGrad = Math.sqrt(sgdVarSum);

  function gradSe(B: number): number {
    return sgdSigGrad * Math.sqrt((SGD_N - B) / ((SGD_N - 1) * B));
  }

  function drawSgd() {
    const rng = createSeededRng(sgdSeed + sgdB * 97);
    const fullPath: Array<[number, number]> = [[-3.0, 1.4]];
    const miniPath: Array<[number, number]> = [[-3.0, 1.4]];
    const fullDist: number[] = [Math.hypot(-3.0, 1.4)];
    const miniDist: number[] = [Math.hypot(-3.0, 1.4)];

    let fx = -3.0;
    let fy = 1.4;
    let mx = -3.0;
    let my = 1.4;

    for (let s = 1; s <= SGD_STEPS; s++) {
      const stepEta = sgdSched === 'decay' ? sgdEta / Math.sqrt(1 + 0.12 * s) : sgdEta;
      fx -= stepEta * fx;
      fy -= stepEta * 4 * fy;
      fullPath.push([fx, fy]);
      fullDist.push(Math.hypot(fx, fy));

      // Fisher-Yates partial sample of size sgdB without replacement
      const idxs = Array.from({ length: SGD_N }, (_, i) => i);
      let cbx = 0;
      let cby = 0;
      for (let j = 0; j < sgdB; j++) {
        const pick = j + Math.floor(rng() * (SGD_N - j));
        const tmp = idxs[j];
        idxs[j] = idxs[pick];
        idxs[pick] = tmp;
        cbx += sgdPts[idxs[j]][0];
        cby += sgdPts[idxs[j]][1];
      }
      cbx /= sgdB;
      cby /= sgdB;
      mx -= stepEta * (mx - cbx);
      my -= stepEta * (4 * my - cby);
      miniPath.push([clamp(mx, -4.5, 4.5), clamp(my, -2.5, 2.5)]);
      miniDist.push(Math.hypot(mx, my));
    }

    const lateRms = miniDist.slice(30).reduce((s, d) => s + d, 0) / (miniDist.length - 30);
    const seCur = gradSe(sgdB);
    const hlSe = activeHl === 'noise-cloud-se';
    const hlSqrt = activeHl === 'sqrt-batch-law';
    const hlUnb = activeHl === 'unbiased-gradient';
    const sgdDim = hlSe || hlSqrt || hlUnb;

    const rectW = Math.max(260, Math.floor(sgdCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 540 : 335;
    syncCanvasHeight(sgdCanvas, cssH);
    const { ctx, w, h } = fitCanvas(sgdCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 36;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.54, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL + 4, y: leftBox.y + leftBox.h + 52, w: w - padL - padR - 4, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    // --- Left panel: 2D Bowl + SGD Noise Cloud ---
    const xLo = -3.8;
    const xHi = 3.8;
    const yLo = -2.2;
    const yHi = 2.2;
    const toLX = (xv: number) => leftBox.x + ((xv - xLo) / (xHi - xLo)) * leftBox.w;
    const toLY = (yv: number) => leftBox.y + leftBox.h - ((yv - yLo) / (yHi - yLo)) * leftBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`2D bowl & noise cloud (B=${sgdB}, ${sgdSched === 'decay' ? 'decay' : 'const η'})`, leftBox.x, leftBox.y - 22);

    ctx.fillStyle = rgba(T.surface, 0.5);
    ctx.fillRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.clip();

    [0.3, 1.2, 3.0, 6.0, 10.0].forEach((lv) => {
      const rx = Math.sqrt(2 * lv);
      const ry = Math.sqrt((2 * lv) / 4);
      ctx.strokeStyle = rgba(T.border, 0.78);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let a = 0; a <= 72; a++) {
        const ang = (a / 72) * Math.PI * 2;
        const px = toLX(rx * Math.cos(ang));
        const py = toLY(ry * Math.sin(ang));
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });

    // Mini-batch path
    ctx.strokeStyle = rgba(T.amber, sgdDim ? 0.3 : 0.72);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let s = 0; s <= SGD_STEPS; s++) {
      const px = toLX(miniPath[s][0]);
      const py = toLY(miniPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Full-batch GD path
    if (hlUnb) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.25);
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= SGD_STEPS; s++) {
        const px = toLX(fullPath[s][0]);
        const py = toLY(fullPath[s][1]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.blue, hlSe || hlSqrt ? 0.35 : 0.96);
    ctx.lineWidth = hlUnb ? 3.0 : 2.0;
    ctx.beginPath();
    for (let s = 0; s <= SGD_STEPS; s++) {
      const px = toLX(fullPath[s][0]);
      const py = toLY(fullPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // RMS radius circle spotlight for late-step noise cloud
    if (hlSe && lateRms > 0.02) {
      const rxPx = (lateRms / (xHi - xLo)) * leftBox.w;
      const ryPx = (lateRms / (yHi - yLo)) * leftBox.h;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(toLX(0), toLY(0), rxPx, ryPx, 0, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 0.12);
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.9);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // Late-step noise cloud dots (steps 30–60)
    for (let s = 30; s <= SGD_STEPS; s++) {
      const px = toLX(miniPath[s][0]);
      const py = toLY(miniPath[s][1]);
      if (hlSe) {
        ctx.beginPath();
        ctx.arc(px, py, 7.2, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.teal, 0.22);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(px, py, hlSe ? 4.2 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, hlSe ? 0.94 : hlUnb || hlSqrt ? 0.26 : 0.65);
      ctx.fill();
    }

    // Optimum crosshair
    ctx.strokeStyle = rgba(T.fg, 0.65);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(toLX(0) - 6, toLY(0));
    ctx.lineTo(toLX(0) + 6, toLY(0));
    ctx.moveTo(toLX(0), toLY(0) - 6);
    ctx.lineTo(toLX(0), toLY(0) + 6);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [-3, 0, 3].forEach((xv) => {
      ctx.textAlign = 'center';
      ctx.fillText(String(xv), toLX(xv), leftBox.y + leftBox.h + 6);
    });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-1, 0, 1].forEach((yv) => ctx.fillText(String(yv), leftBox.x - 5, toLY(yv)));

    // --- Right panel: top = SE(B) curve, bottom = ||theta_t|| trace ---
    const subGap = 36;
    const topH = Math.floor((rightBox.h - subGap) * 0.48);
    const botY = rightBox.y + topH + subGap;
    const botH = rightBox.h - topH - subGap;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Gradient SE ∝ 1/√B', rightBox.x, rightBox.y - 22);

    const maxSe = Math.max(gradSe(1), 0.5) * 1.12;
    const toSeX = (b: number) => rightBox.x + ((b - 1) / (SGD_N - 1)) * rightBox.w;
    const toSeY = (v: number) => rightBox.y + topH - (v / maxSe) * topH;

    ctx.fillStyle = rgba(T.surface, 0.45);
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, topH);
    if (hlSqrt) {
      ctx.save();
      ctx.strokeStyle = rgba(T.purple, 0.26);
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let b = 1; b <= SGD_N; b++) {
        const px = toSeX(b);
        const py = toSeY(gradSe(b));
        if (b === 1) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.purple, 0.72);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(toSeX(sgdB), toSeY(seCur));
      ctx.lineTo(toSeX(sgdB), rightBox.y + topH);
      ctx.moveTo(rightBox.x, toSeY(seCur));
      ctx.lineTo(toSeX(sgdB), toSeY(seCur));
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.purple, hlSe || hlUnb ? 0.42 : 0.95);
    ctx.lineWidth = hlSqrt ? 3.1 : 2.0;
    ctx.beginPath();
    for (let b = 1; b <= SGD_N; b++) {
      const px = toSeX(b);
      const py = toSeY(gradSe(b));
      if (b === 1) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (hlSqrt) {
      ctx.beginPath();
      ctx.arc(toSeX(sgdB), toSeY(seCur), 9.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(toSeX(sgdB), toSeY(seCur), hlSqrt ? 5.8 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, hlSe || hlUnb ? 0.5 : 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.amber, 0.98);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`SE(${sgdB}) = ${seCur.toFixed(2)}`, rightBox.x + rightBox.w - 4, rightBox.y + 6);

    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.strokeRect(rightBox.x, rightBox.y, rightBox.w, topH);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [1, 16, 64].forEach((b, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`B=${b}`, toSeX(b), rightBox.y + topH + 4);
    });

    // Bottom sub-chart: distance to optimum ||theta_t||
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Distance ‖θₜ‖ to optimum', rightBox.x, botY - 4);

    const maxD = Math.max(3.4, ...miniDist) * 1.08;
    const toDX = (s: number) => rightBox.x + (s / SGD_STEPS) * rightBox.w;
    const toDY = (d: number) => botY + botH - (d / maxD) * botH;

    ctx.fillStyle = rgba(T.surface, 0.45);
    ctx.fillRect(rightBox.x, botY, rightBox.w, botH);
    if (hlUnb) {
      ctx.save();
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= SGD_STEPS; s++) {
        const px = toDX(s);
        const py = toDY(fullDist[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.blue, hlSe || hlSqrt ? 0.36 : 0.92);
    ctx.lineWidth = hlUnb ? 2.8 : 1.8;
    ctx.beginPath();
    for (let s = 0; s <= SGD_STEPS; s++) {
      const px = toDX(s);
      const py = toDY(fullDist[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = rgba(T.amber, hlUnb ? 0.3 : hlSqrt ? 0.48 : hlSe ? 0.65 : 0.96);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let s = 0; s <= SGD_STEPS; s++) {
      const px = toDX(s);
      const py = toDY(miniDist[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (hlSe) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(toDX(30), toDY(lateRms));
      ctx.lineTo(toDX(60), toDY(lateRms));
      ctx.stroke();
      ctx.setLineDash([5, 3]);
      ctx.strokeStyle = rgba(T.teal, 0.98);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(toDX(30), toDY(lateRms));
      ctx.lineTo(toDX(60), toDY(lateRms));
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = rgba(T.border, 0.85);
    ctx.lineWidth = 1;
    ctx.strokeRect(rightBox.x, botY, rightBox.w, botH);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, 30, 60].forEach((sv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`t=${sv}`, toDX(sv), botY + botH + 5);
    });

    valSgdB.textContent = `B = ${sgdB}`;
    valSgdEta.textContent = `η = ${sgdEta.toFixed(2)}`;
    sgdReadout.textContent = `SE(B=${sgdB}) = ${seCur.toFixed(2)} | late ‖θ‖ = ${lateRms.toFixed(2)} | full GD = ${fullDist[SGD_STEPS].toFixed(3)}`;

    const eqKey = `${sgdB}|${sgdEta.toFixed(2)}|${sgdSched}|${sgdSeed}`;
    if (eqKey !== sgdEqKey) {
      sgdEqKey = eqKey;
      sgdEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Gradient SE</span>${renderInlineMath(`\\mathrm{SE}(${sgdB}) = ${sgdSigGrad.toFixed(2)}\\,\\hl{sqrt-batch-law}{purple}{\\sqrt{\\frac{${SGD_N - sgdB}}{63 \\cdot ${sgdB}}}} = \\mathbf{${seCur.toFixed(2)}}`, false)} &nbsp;(${sgdSched === 'decay' ? 'cooling schedule' : 'constant step'})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Late Cloud</span>Mean distance ${renderInlineMath(`\\hl{noise-cloud-se}{teal}{\\|\\theta_t\\|} = \\mathbf{${lateRms.toFixed(2)}}`, false)} (steps 30&ndash;60) vs. ${renderInlineMath(`\\hl{unbiased-gradient}{blue}{\\mathrm{GD}} = ${fullDist[SGD_STEPS].toFixed(3)}`, false)}</div>`;
    }
  }

  sgdPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sgdB = Number(btn.dataset.b ?? 4);
      slSgdB.value = String(sgdB);
      drawSgd();
    });
  });
  sgdSchedBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sgdSched = btn.dataset.sched === 'decay' ? 'decay' : 'const';
      sgdSchedBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawSgd();
    });
  });
  btnSgdSeed.addEventListener('click', () => {
    sgdSeed = (sgdSeed + 137) % 99999;
    drawSgd();
  });
  slSgdB.addEventListener('input', () => {
    sgdB = Number(slSgdB.value);
    drawSgd();
  });
  slSgdEta.addEventListener('input', () => {
    sgdEta = Number(slSgdEta.value);
    drawSgd();
  });

  // =========================================================================
  // Stage 03 — Non-Convex Landscapes: Saddle Plateau & Sharp vs. Flat Basin
  // =========================================================================
  const ncCanvas = q<HTMLCanvasElement>('#canvas-nonconvex');
  const ncLandBtns = qa<HTMLButtonElement>('.nc-land');
  const ncPresetBtns = qa<HTMLButtonElement>('.nc-preset');
  const slNcSig = q<HTMLInputElement>('#sl-nc-sig');
  const slNcEta = q<HTMLInputElement>('#sl-nc-eta');
  const valNcSig = q<HTMLElement>('#val-nc-sig');
  const valNcEta = q<HTMLElement>('#val-nc-eta');
  const ncReadout = q<HTMLElement>('#nc-readout');
  const ncEq = q<HTMLElement>('#nc-eq');

  const NC_STEPS = 65;
  let ncLand: 'saddle' | 'well' = 'saddle';
  let ncSig = 0.18;
  let ncEta = 0.10;
  let ncEqKey = '';

  function ncLoss(x: number, y: number): number {
    if (ncLand === 'saddle') {
      return 0.45 * (x * x - y * y) + 0.06 * (x * x * x * x + y * y * y * y);
    }
    return (
      0.07 * Math.pow(x * x - 1.5, 2) -
      0.14 * x -
      0.55 * Math.exp(-Math.pow(x + 1.45, 2) / 0.11) -
      0.65 * Math.exp(-Math.pow(x - 1.40, 2) / 0.90) +
      0.35 * y * y
    );
  }

  function ncGrad(x: number, y: number): [number, number] {
    if (ncLand === 'saddle') {
      return [0.9 * x + 0.24 * x * x * x, -0.9 * y + 0.24 * y * y * y];
    }
    const gL = 0.55 * ((2 * (x + 1.45)) / 0.11) * Math.exp(-Math.pow(x + 1.45, 2) / 0.11);
    const gR = 0.65 * ((2 * (x - 1.40)) / 0.90) * Math.exp(-Math.pow(x - 1.40, 2) / 0.90);
    return [0.28 * x * (x * x - 1.5) - 0.14 + gL + gR, 0.7 * y];
  }

  function heatCol(uRaw: number): string {
    const u = clamp(uRaw, 0, 1);
    const lo = T.dark ? [22, 46, 58] : [206, 236, 228];
    const mid = T.surface;
    const hi = T.dark ? [96, 52, 44] : [244, 210, 196];
    if (u < 0.5) {
      const f = u / 0.5;
      return `rgb(${Math.round(lo[0] + (mid[0] - lo[0]) * f)},${Math.round(lo[1] + (mid[1] - lo[1]) * f)},${Math.round(lo[2] + (mid[2] - lo[2]) * f)})`;
    }
    const f = (u - 0.5) / 0.5;
    return `rgb(${Math.round(mid[0] + (hi[0] - mid[0]) * f)},${Math.round(mid[1] + (hi[1] - mid[1]) * f)},${Math.round(mid[2] + (hi[2] - mid[2]) * f)})`;
  }

  function drawNonConvex() {
    const hlTrap = activeHl === 'zero-gradient-trap';
    const hlCurv = activeHl === 'saddle-curvature';
    const start: [number, number] = ncLand === 'saddle' ? [-2.0, 0.0005] : [-1.42, 0.35];
    const rng = createSeededRng(ncLand === 'saddle' ? 4242 : 7711);

    const gdPath: Array<[number, number]> = [start];
    const sgdPath: Array<[number, number]> = [start];
    const gdL: number[] = [ncLoss(start[0], start[1])];
    const sgdL: number[] = [ncLoss(start[0], start[1])];

    let gx = start[0];
    let gy = start[1];
    let sx = start[0];
    let sy = start[1];

    for (let s = 1; s <= NC_STEPS; s++) {
      const [dgx, dgy] = ncGrad(gx, gy);
      gx = clamp(gx - ncEta * dgx, -2.5, 2.5);
      gy = clamp(gy - ncEta * dgy, -2.5, 2.5);
      gdPath.push([gx, gy]);
      gdL.push(ncLoss(gx, gy));

      const [dsx, dsy] = ncGrad(sx, sy);
      const nx = standardNormalSample(rng) * ncSig;
      const ny = standardNormalSample(rng) * ncSig;
      // Scale well noise moderately so barrier hopping matches sweet-spot slider cleanly
      const boost = ncLand === 'well' ? 2.6 : 1.0;
      sx = clamp(sx - ncEta * (dsx + nx * boost), -2.5, 2.5);
      sy = clamp(sy - ncEta * (dsy + ny * boost), -2.5, 2.5);
      sgdPath.push([sx, sy]);
      sgdL.push(ncLoss(sx, sy));
    }

    const rectW = Math.max(260, Math.floor(ncCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 525 : 335;
    syncCanvasHeight(ncCanvas, cssH);
    const { ctx, w, h } = fitCanvas(ncCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const padL = 36;
    const padR = 16;
    const padT = 30;
    const padB = 34;

    const leftBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 205 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.54, h: h - padT - padB };
    const rightBox = stacked
      ? { x: padL + 4, y: leftBox.y + leftBox.h + 52, w: w - padL - padR - 4, h: h - (leftBox.y + leftBox.h + 52) - 34 }
      : { x: leftBox.x + leftBox.w + 42, y: padT, w: w - (leftBox.x + leftBox.w + 42) - padR, h: h - padT - padB };

    const xLo = -2.4;
    const xHi = 2.4;
    const yLo = ncLand === 'saddle' ? -2.4 : -1.8;
    const yHi = ncLand === 'saddle' ? 2.4 : 1.8;
    const toLX = (xv: number) => leftBox.x + ((xv - xLo) / (xHi - xLo)) * leftBox.w;
    const toLY = (yv: number) => leftBox.y + leftBox.h - ((yv - yLo) / (yHi - yLo)) * leftBox.h;

    // --- Left panel: Heatmap of non-convex surface ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      ncLand === 'saddle' ? 'Saddle plateau (0, 0) & twin valleys' : 'Sharp left pit vs. flat right valley',
      leftBox.x,
      leftBox.y - 22,
    );

    const rows = 42;
    const cols = 48;
    const cw = leftBox.w / cols;
    const ch = leftBox.h / rows;
    const fMin = -0.9;
    const fMax = ncLand === 'saddle' ? 1.6 : 0.9;
    for (let r = 0; r < rows; r++) {
      const yv = yHi - ((r + 0.5) / rows) * (yHi - yLo);
      for (let c = 0; c < cols; c++) {
        const xv = xLo + ((c + 0.5) / cols) * (xHi - xLo);
        const fv = ncLoss(xv, yv);
        ctx.fillStyle = heatCol((fv - fMin) / (fMax - fMin));
        ctx.fillRect(leftBox.x + c * cw, leftBox.y + r * ch, Math.ceil(cw), Math.ceil(ch));
      }
    }
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(leftBox.x, leftBox.y, leftBox.w, leftBox.h);

    // Principal-curvature axis guide arrows for saddle-curvature spotlight
    if (hlCurv) {
      ctx.save();
      if (ncLand === 'saddle') {
        // Rising ridge (+x^2)
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.fg, 0.65);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(toLX(-1.85), toLY(0));
        ctx.lineTo(toLX(1.85), toLY(0));
        ctx.stroke();
        ctx.setLineDash([]);
        // Downhill escape chute (-y^2)
        const arrowDir = (targetY: number) => {
          const sx0 = toLX(0);
          const sy0 = toLY(targetY > 0 ? 0.16 : -0.16);
          const sy1 = toLY(targetY);
          const sgn = targetY > 0 ? -1 : 1;
          ctx.strokeStyle = rgba(T.teal, 0.32);
          ctx.lineWidth = 7.5;
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.lineTo(sx0, sy1);
          ctx.stroke();
          ctx.strokeStyle = rgba(T.teal, 0.98);
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.lineTo(sx0, sy1);
          ctx.moveTo(sx0 - 5, sy1 - sgn * 8);
          ctx.lineTo(sx0, sy1);
          ctx.lineTo(sx0 + 5, sy1 - sgn * 8);
          ctx.stroke();
        };
        arrowDir(1.7);
        arrowDir(-1.7);
      } else {
        // Barrier-hop guide arc from sharp pit toward flat right valley
        const x1 = toLX(-1.32);
        const y1 = toLY(0.35);
        const cx = toLX(0.0);
        const cy = toLY(1.25);
        const x2 = toLX(1.28);
        const y2 = toLY(0.32);
        ctx.strokeStyle = rgba(T.teal, 0.28);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();
        ctx.setLineDash([5, 3]);
        ctx.strokeStyle = rgba(T.teal, 0.96);
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Key stationary markers
    const marks: Array<{ x: number; y: number; lbl: string }> =
      ncLand === 'saddle'
        ? [
            { x: 0, y: 0, lbl: 'saddle' },
            { x: 0, y: 1.94, lbl: 'min' },
            { x: 0, y: -1.94, lbl: 'min' },
          ]
        : [
            { x: -1.42, y: 0, lbl: 'sharp' },
            { x: 1.39, y: 0, lbl: 'flat min' },
          ];
    marks.forEach((m) => {
      const mx = toLX(m.x);
      const my = toLY(m.y);
      if (hlTrap) {
        ctx.beginPath();
        ctx.arc(mx, my, 13.5, 0, Math.PI * 2);
        ctx.fillStyle = rgba(T.crimson, 0.22);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(mx, my, 8.8, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(T.crimson, 0.85);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(mx, my, hlTrap ? 5.6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.crimson, hlCurv ? 0.45 : hlTrap ? 1 : 0.9);
      ctx.fill();
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const labelY = m.y > 1.2 ? my + 8 : my - 8;
      if (hlTrap) {
        const tw = ctx.measureText(m.lbl).width;
        const ph = 16;
        const pyBox = m.y > 1.2 ? labelY - 1 : labelY - ph + 1;
        ctx.fillStyle = rgba(T.card, 0.92);
        ctx.strokeStyle = rgba(T.crimson, 0.8);
        ctx.lineWidth = 1.1;
        ctx.fillRect(mx - tw / 2 - 4, pyBox, tw + 8, ph);
        ctx.strokeRect(mx - tw / 2 - 4, pyBox, tw + 8, ph);
        ctx.fillStyle = rgba(T.fg, 1);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.lbl, mx, pyBox + ph / 2);
      } else {
        ctx.fillStyle = rgba(T.fg, hlCurv ? 0.58 : 0.92);
        ctx.textAlign = 'center';
        ctx.textBaseline = m.y > 1.2 ? 'top' : 'bottom';
        ctx.fillText(m.lbl, mx, m.y > 1.2 ? my + 6 : my - 6);
      }
    });

    // Noisy SGD trail (solid teal)
    if (hlCurv) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= NC_STEPS; s++) {
        const px = toLX(sgdPath[s][0]);
        const py = toLY(sgdPath[s][1]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlTrap ? 0.36 : 0.98);
    ctx.lineWidth = hlCurv ? 3.2 : 2.2;
    ctx.beginPath();
    for (let s = 0; s <= NC_STEPS; s++) {
      const px = toLX(sgdPath[s][0]);
      const py = toLY(sgdPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Deterministic GD trail (dashed blue)
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.blue, hlTrap || hlCurv ? 0.38 : 0.96);
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (let s = 0; s <= NC_STEPS; s++) {
      const px = toLX(gdPath[s][0]);
      const py = toLY(gdPath[s][1]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Final markers
    ctx.beginPath();
    ctx.arc(toLX(gdPath[NC_STEPS][0]), toLY(gdPath[NC_STEPS][1]), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.blue, hlTrap || hlCurv ? 0.45 : 1);
    ctx.fill();
    if (hlCurv) {
      ctx.beginPath();
      ctx.arc(toLX(sgdPath[NC_STEPS][0]), toLY(sgdPath[NC_STEPS][1]), 10.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.teal, 0.28);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(toLX(sgdPath[NC_STEPS][0]), toLY(sgdPath[NC_STEPS][1]), hlCurv ? 6 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.teal, hlTrap ? 0.42 : 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // --- Right panel: Loss vs step ---
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Loss L(θₜ) vs. step t', rightBox.x, rightBox.y - 22);

    const endGd = gdL[NC_STEPS];
    const endSgd = sgdL[NC_STEPS];
    const escaped = endSgd < endGd - 0.25;
    const badgeH = 26;
    const badgeTxt =
      ncSig >= 0.45
        ? 'Noise too loud — bouncing!'
        : escaped
          ? 'GD stuck | SGD escaped! ✓'
          : ncSig < 0.01
            ? 'Zero noise — both stuck'
            : 'Still exploring ridge';
    ctx.fillStyle = rgba(T.surface, 0.94);
    ctx.strokeStyle = rgba(ncSig >= 0.45 ? T.amber : escaped ? T.teal : T.blue, 0.85);
    ctx.lineWidth = 1.2;
    ctx.fillRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.strokeRect(rightBox.x, rightBox.y, rightBox.w, badgeH);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(ncSig >= 0.45 ? T.amber : escaped ? T.teal : T.blue, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, rightBox.x + rightBox.w / 2, rightBox.y + badgeH / 2);

    const chartTop = rightBox.y + badgeH + 14;
    const chartH = rightBox.y + rightBox.h - chartTop;
    const lLo = -1.0;
    const lHi = Math.max(0.8, ...gdL, ...sgdL) * 1.08;
    const toRX = (s: number) => rightBox.x + (s / NC_STEPS) * rightBox.w;
    const toRY = (v: number) => chartTop + chartH - ((clamp(v, lLo, lHi) - lLo) / (lHi - lLo)) * chartH;

    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-0.8, 0, 0.8].forEach((lv) => {
      if (lv > lHi) return;
      const gy = toRY(lv);
      ctx.beginPath();
      ctx.moveTo(rightBox.x, gy);
      ctx.lineTo(rightBox.x + rightBox.w, gy);
      ctx.stroke();
      ctx.fillText(lv.toFixed(1), rightBox.x - 4, gy);
    });

    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.blue, hlTrap || hlCurv ? 0.38 : 0.95);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let s = 0; s <= NC_STEPS; s++) {
      const px = toRX(s);
      const py = toRY(gdL[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    if (hlCurv) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.28);
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let s = 0; s <= NC_STEPS; s++) {
        const px = toRX(s);
        const py = toRY(sgdL[s]);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.teal, hlTrap ? 0.35 : 0.98);
    ctx.lineWidth = hlCurv ? 3.2 : 2.3;
    ctx.beginPath();
    for (let s = 0; s <= NC_STEPS; s++) {
      const px = toRX(s);
      const py = toRY(sgdL[s]);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (hlTrap) {
      const trapY = toRY(endGd);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.crimson, 0.88);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rightBox.x, trapY);
      ctx.lineTo(rightBox.x + rightBox.w, trapY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(toRX(NC_STEPS), trapY, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.crimson, 0.24);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(toRX(NC_STEPS), trapY, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.fill();
      ctx.restore();
    }

    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightBox.x, chartTop + chartH);
    ctx.lineTo(rightBox.x + rightBox.w, chartTop + chartH);
    ctx.stroke();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textBaseline = 'top';
    [0, 32, 65].forEach((sv, idx) => {
      ctx.textAlign = idx === 0 ? 'left' : idx === 2 ? 'right' : 'center';
      ctx.fillText(`t=${sv}`, toRX(sv), chartTop + chartH + 6);
    });

    valNcSig.textContent = `σ = ${ncSig.toFixed(2)}`;
    valNcEta.textContent = `η = ${ncEta.toFixed(2)}`;
    ncReadout.textContent = `GD final = ${endGd.toFixed(3)} | SGD final = ${endSgd.toFixed(3)} | target min ≈ ${ncLand === 'saddle' ? '-0.844' : '-0.831'}`;

    const eqKey = `${ncLand}|${ncSig.toFixed(2)}|${ncEta.toFixed(2)}`;
    if (eqKey !== ncEqKey) {
      ncEqKey = eqKey;
      ncEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Landscape</span>${ncLand === 'saddle' ? 'Saddle at ' + renderInlineMath('\\hl{zero-gradient-trap}{crimson}{(0, 0)}', false) + ' with twin minima at ' + renderInlineMath('\\hl{saddle-curvature}{teal}{(0, \\pm 1.94)}', false) : 'Sharp left pit ' + renderInlineMath('\\hl{zero-gradient-trap}{crimson}{(-1.42, 0)}', false) + ' vs. flat right valley ' + renderInlineMath('\\hl{zero-gradient-trap}{crimson}{(1.39, 0)}', false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Outcome</span>${renderInlineMath(`\\mathcal{L}_{\\mathrm{GD}} = \\mathbf{${endGd.toFixed(3)}}`, false)} vs. ${renderInlineMath(`\\mathcal{L}_{\\mathrm{SGD}} = \\mathbf{${endSgd.toFixed(3)}}`, false)} &nbsp;(noise ${renderInlineMath(`\\sigma = ${ncSig.toFixed(2)}`, false)})</div>`;
    }
  }

  ncLandBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ncLand = btn.dataset.land === 'well' ? 'well' : 'saddle';
      ncLandBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawNonConvex();
    });
  });
  ncPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ncSig = Number(btn.dataset.sig ?? 0.18);
      slNcSig.value = ncSig.toFixed(2);
      drawNonConvex();
    });
  });
  slNcSig.addEventListener('input', () => {
    ncSig = Number(slNcSig.value);
    drawNonConvex();
  });
  slNcEta.addEventListener('input', () => {
    ncEta = Number(slNcEta.value);
    drawNonConvex();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-val-gd').style.borderColor = rgba(T.amber, 0.94);
    q('#sw-val-mom').style.background = rgba(T.teal, 0.92);
    q('#sw-val-opt').style.background = rgba(T.blue, 0.9);
    q('#sw-sgd-full').style.borderColor = rgba(T.blue, 0.95);
    q('#sw-sgd-mini').style.background = rgba(T.amber, 0.9);
    q('#sw-sgd-cloud').style.background = rgba(T.teal, 0.85);
    q('#sw-nc-gd').style.borderColor = rgba(T.blue, 0.95);
    q('#sw-nc-sgd').style.background = rgba(T.teal, 0.92);
    q('#sw-nc-stat').style.background = rgba(T.crimson, 0.9);
  }

  function redrawAll() {
    syncSwatches();
    drawValley();
    drawSgd();
    drawNonConvex();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });
  let lastW = Math.max(260, Math.floor(valCanvas.getBoundingClientRect().width));

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([valCanvas, sgdCanvas, ncCanvas], () => {
    const nextW = Math.max(260, Math.floor(valCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    stopValPlay();
    valCanvas.removeEventListener('pointerdown', onValDown);
    valCanvas.removeEventListener('pointermove', onValMove);
    valCanvas.removeEventListener('pointerup', onValUp);
    valCanvas.removeEventListener('pointercancel', onValUp);
    offMathHl();
    offTheme();
    offResize();
  };
}
