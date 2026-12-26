import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, normalCdf, normalPdf } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import { wireCodeDrawers, wireQuizCards } from '../../../src/components/VizStage';

function sigmoid(z: number): number {
  if (z >= 0) {
    const e = Math.exp(-Math.min(40, z));
    return 1 / (1 + e);
  }
  const e = Math.exp(Math.max(-40, z));
  return e / (1 + e);
}

function logisticPdf(z: number): number {
  const s = sigmoid(z);
  return s * (1 - s);
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) {
    canvas.style.height = target;
  }
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'The slope of the logistic S-curve is $\\beta_1 p(1 - p)$, which hits its maximum at $p = 0.5$ where $p(1 - p) = 1/4$. So $\\beta_1 = 0.8$ lifts probability by at most $0.8 / 4 = 0.20$ (+20 percentage points).',
  c: 'ROC plots $\\mathrm{TPR}$ vs. $\\mathrm{FPR}$, both conditioned on true class—so it ignores base rate $\\pi$. Precision ($\\mathrm{PPV}$) depends directly on $\\pi$ via Bayes rule, so moving to a 1% clinic lets false alarms from the 99% healthy majority overwhelm true positives.',
};

// Fixed synthetic rug points illustrating binary 0/1 outcomes along x
const RUG_POS = [0.3, 0.7, 1.0, 1.3, 1.6, 1.9, 2.3, 2.8, 3.2, -0.2];
const RUG_NEG = [-3.1, -2.5, -2.0, -1.5, -1.1, -0.7, -0.3, 0.1, 0.5];

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 9.1 — Latent Logistic Stress Bell -> S-Curve & Divide-by-4 Rule
  // =========================================================================
  const latCanvas = q<HTMLCanvasElement>('#canvas-latent');
  const latPresetBtns = qa<HTMLButtonElement>('.lat-preset');
  const slLatX = q<HTMLInputElement>('#sl-lat-x');
  const slLatB1 = q<HTMLInputElement>('#sl-lat-b1');
  const slLatB0 = q<HTMLInputElement>('#sl-lat-b0');
  const valLatX = q<HTMLElement>('#val-lat-x');
  const valLatB1 = q<HTMLElement>('#val-lat-b1');
  const valLatB0 = q<HTMLElement>('#val-lat-b0');
  const latReadout = q<HTMLElement>('#lat-readout');
  const latEq = q<HTMLElement>('#lat-eq');

  let latX = 0.6;
  let latB1 = 1.2;
  let latB0 = 0.0;
  let latEqKey = '';

  function drawLatent() {
    const rectW = Math.max(260, Math.floor(latCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 325;
    syncCanvasHeight(latCanvas, cssH);
    const { ctx, w, h } = fitCanvas(latCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const eta = latB0 + latB1 * latX;
    const pCur = sigmoid(eta);
    const slopeCur = latB1 * pCur * (1 - pCur);
    const slopeMax = latB1 / 4;
    const isSep = latB1 >= 6.0;

    const padL = 36;
    const padR = 16;
    const padT = 28;
    const padB = 32;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 162 }
      : { x: padL, y: padT, w: (w - padL - padR - 42) * 0.47, h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 162 + 46, w: w - padL - padR, h: h - (padT + 162 + 46) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - padR - (lBox.x + lBox.w + 42), h: h - padT - padB };

    // --- Left/Top: Sliding Logistic(0,1) bell centered at eta ---
    const zSpan = 6.5;
    const yStarLo = -zSpan;
    const yStarHi = zSpan;
    const toLX = (y: number) => lBox.x + ((y - yStarLo) / (yStarHi - yStarLo)) * lBox.w;
    const toLY = (d: number) => lBox.y + lBox.h - (d / 0.30) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Latent Y* centered at η = ${eta.toFixed(2)}`, lBox.x, lBox.y - 21);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // Shaded area Y* > 0 -> P(Y = 1 | x)
    ctx.beginPath();
    ctx.moveTo(toLX(0), lBox.y + lBox.h);
    for (let i = 0; i <= 140; i++) {
      const yv = (i / 140) * yStarHi;
      ctx.lineTo(toLX(yv), toLY(logisticPdf(yv - eta)));
    }
    ctx.lineTo(toLX(yStarHi), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, T.dark ? 0.32 : 0.24);
    ctx.fill();

    // Full bell curve
    ctx.strokeStyle = rgba(T.blue, 0.96);
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const yv = yStarLo + (i / 160) * (yStarHi - yStarLo);
      const px = toLX(yv);
      const py = toLY(logisticPdf(yv - eta));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Cliff wall at Y* = 0
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, 0.96);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(toLX(0), lBox.y);
    ctx.lineTo(toLX(0), lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.amber, 0.98);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('cliff 0', toLX(0), lBox.y + 4);

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`p = ${(pCur * 100).toFixed(1)}%`, lBox.x + lBox.w - 2, lBox.y + 4);

    ctx.strokeStyle = rgba(T.muted, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-6, -3, 0, 3, 6].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 6));

    // --- Right/Bottom: Logistic S-Curve + Divide-by-4 Tangent ---
    const xLo = -4;
    const xHi = 4;
    const toRX = (xv: number) => rBox.x + ((xv - xLo) / (xHi - xLo)) * rBox.w;
    const toRY = (pv: number) => rBox.y + rBox.h - pv * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isSep ? rgba(T.crimson, 0.96) : rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      isSep ? 'Complete Separation: β₁ → ∞ cliff!' : 'Logistic S-Curve σ(β₀ + β₁x)',
      rBox.x,
      rBox.y - 21,
    );

    // Grid lines
    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.52);
    ctx.lineWidth = 1;
    [0, 0.5, 1].forEach((yv) => {
      const py = toRY(yv);
      ctx.beginPath();
      ctx.moveTo(rBox.x, py);
      ctx.lineTo(rBox.x + rBox.w, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(yv.toFixed(1), rBox.x - 6, py);
    });

    // Subtle 0/1 rug dots
    ctx.fillStyle = rgba(T.teal, 0.55);
    RUG_POS.forEach((rx) => {
      ctx.beginPath();
      ctx.arc(toRX(rx), toRY(1) + 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = rgba(T.muted, 0.55);
    RUG_NEG.forEach((rx) => {
      ctx.beginPath();
      ctx.arc(toRX(rx), toRY(0) - 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Midpoint Divide-by-4 tangent
    const xMid = -latB0 / latB1;
    if (xMid >= xLo - 1 && xMid <= xHi + 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rBox.x, rBox.y, rBox.w, rBox.h);
      ctx.clip();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(T.amber, 0.92);
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(toRX(xMid - 0.5 / slopeMax), toRY(0));
      ctx.lineTo(toRX(xMid + 0.5 / slopeMax), toRY(1));
      ctx.stroke();
      ctx.restore();
    }

    // S-curve
    ctx.strokeStyle = rgba(isSep ? T.crimson : T.blue, 0.98);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const xv = xLo + (i / 160) * (xHi - xLo);
      const px = toRX(xv);
      const py = toRY(sigmoid(latB0 + latB1 * xv));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Active point (latX, pCur)
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(toRX(latX), toRY(pCur), 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-4, -2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toRX(xt), rBox.y + rBox.h + 6));

    valLatX.textContent = `x = ${latX.toFixed(1)}`;
    valLatB1.textContent = `β₁ = ${latB1.toFixed(1)}`;
    valLatB0.textContent = `β₀ = ${latB0.toFixed(1)}`;
    latReadout.textContent = `p = ${pCur.toFixed(3)} | slope = ${slopeCur.toFixed(2)} (max β₁/4 = ${slopeMax.toFixed(2)})`;

    const eqKey = `${latX.toFixed(1)}|${latB1.toFixed(1)}|${latB0.toFixed(1)}`;
    if (eqKey !== latEqKey) {
      latEqKey = eqKey;
      latEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Sigmoid</span>${renderInlineMath(`\\eta = ${latB0.toFixed(1)} + ${latB1.toFixed(1)}(${latX.toFixed(1)}) = ${eta.toFixed(2)} \\implies p = \\mathbf{${pCur.toFixed(3)}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Divide-by-4</span>${renderInlineMath(`\\left.\\frac{dp}{dx}\\right|_{x=${latX.toFixed(1)}} = ${slopeCur.toFixed(2)} \\le \\frac{\\beta_1}{4} = \\mathbf{${slopeMax.toFixed(2)}}`, false)}${isSep ? ' &nbsp;(needs regularization to stop $\\beta_1 \\to \\infty$!)'.replace('$\\beta_1 \\to \\infty$', renderInlineMath('\\beta_1 \\to \\infty', false)) : ''}</div>`;
    }
  }

  latPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      latB1 = Number(btn.dataset.b1 ?? 1.2);
      latB0 = Number(btn.dataset.b0 ?? 0);
      latX = Number(btn.dataset.x ?? 0.6);
      slLatB1.value = latB1.toFixed(1);
      slLatB0.value = latB0.toFixed(1);
      slLatX.value = latX.toFixed(1);
      drawLatent();
    });
  });
  slLatX.addEventListener('input', () => {
    latX = Number(slLatX.value);
    drawLatent();
  });
  slLatB1.addEventListener('input', () => {
    latB1 = Number(slLatB1.value);
    drawLatent();
  });
  slLatB0.addEventListener('input', () => {
    latB0 = Number(slLatB0.value);
    drawLatent();
  });

  // =========================================================================
  // Stage 9.2 — Log-Odds Ledger (Log-Odds -> Odds -> Probability)
  // =========================================================================
  const ledCanvas = q<HTMLCanvasElement>('#canvas-ledger');
  const ledPresetBtns = qa<HTMLButtonElement>('.led-preset');
  const slLedB0 = q<HTMLInputElement>('#sl-led-b0');
  const slLedD1 = q<HTMLInputElement>('#sl-led-d1');
  const slLedD2 = q<HTMLInputElement>('#sl-led-d2');
  const valLedB0 = q<HTMLElement>('#val-led-b0');
  const valLedD1 = q<HTMLElement>('#val-led-d1');
  const valLedD2 = q<HTMLElement>('#val-led-d2');
  const ledReadout = q<HTMLElement>('#led-readout');
  const ledEq = q<HTMLElement>('#led-eq');

  let ledB0 = -2.2;
  let ledD1 = 1.6;
  let ledD2 = 1.2;
  let ledEqKey = '';

  function fmtSigned(v: number): string {
    return `${v >= 0 ? '+' : ''}${v.toFixed(1)}`;
  }

  function drawLedger() {
    const cssH = 295;
    const { ctx, w, h } = fitCanvas(ledCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const eta0 = ledB0;
    const eta1 = ledB0 + ledD1;
    const eta2 = eta1 + ledD2;
    const p0 = sigmoid(eta0);
    const p1 = sigmoid(eta1);
    const p2 = sigmoid(eta2);
    const odds0 = Math.exp(eta0);
    const odds2 = Math.exp(eta2);
    const db = (10 * eta2) / Math.LN10;

    const padL = 22;
    const padR = 22;
    const pw = w - padL - padR;

    // Band 1: Additive Log-Odds Waterfall
    const b1Y = 44;
    const b1H = 82;
    const lo = -5.5;
    const hi = 5.5;
    const toWX = (v: number) => padL + ((clamp(v, lo, hi) - lo) / (hi - lo)) * pw;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('1. Additive Log-Odds Waterfall (η = β₀ + Δ₁ + Δ₂)', padL, 12);

    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(toWX(0), b1Y - 6);
    ctx.lineTo(toWX(0), b1Y + b1H + 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawBrick = (rowIdx: number, start: number, end: number, col: [number, number, number], label: string) => {
      const x1 = toWX(start);
      const x2 = toWX(end);
      const ry = b1Y + rowIdx * 26;
      ctx.fillStyle = rgba(col, T.dark ? 0.8 : 0.72);
      ctx.fillRect(Math.min(x1, x2), ry, Math.max(3, Math.abs(x2 - x1)), 19);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      const rightEdge = Math.max(x1, x2);
      const leftEdge = Math.min(x1, x2);
      if (rightEdge < padL + pw - 92) {
        ctx.fillStyle = rgba(T.fg, 0.92);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, rightEdge + 6, ry + 9.5);
      } else {
        ctx.fillStyle = rgba(T.fg, 0.92);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, leftEdge - 6, ry + 9.5);
      }
    };

    drawBrick(0, 0, eta0, T.blue, `β₀ ${fmtSigned(ledB0)}`);
    drawBrick(1, eta0, eta1, ledD1 >= 0 ? T.teal : T.crimson, `Δ₁ ${fmtSigned(ledD1)}`);
    drawBrick(2, eta1, eta2, ledD2 >= 0 ? T.teal : T.crimson, `Δ₂ ${fmtSigned(ledD2)}`);

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-5, -2.5, 0, 2.5, 5].forEach((xt) => ctx.fillText(String(xt), toWX(xt), b1Y + b1H + 4));

    // Band 2: Multiplicative Odds strip
    const b2Y = 156;
    ctx.fillStyle = rgba(T.surface, 0.9);
    ctx.strokeStyle = rgba(T.border, 0.95);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(padL, b2Y, pw, 42, 7);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('2. Odds =', padL + 12, b2Y + 21);

    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.fg, 0.96);
    const oddsLine = `${odds0.toFixed(2)}  ×  ${Math.exp(ledD1).toFixed(2)}  ×  ${Math.exp(ledD2).toFixed(2)}  =  ${odds2 >= 100 ? odds2.toFixed(0) : odds2.toFixed(2)} : 1   (${db >= 0 ? '+' : ''}${db.toFixed(1)} dB)`;
    ctx.fillText(oddsLine, padL + 78, b2Y + 21);

    // Band 3: Nonlinear Probability Bar [0, 1]
    const b3Y = 228;
    const barH = 26;
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('3. Nonlinear Probability Bar (diminishing returns near 0 & 1)', padL, b3Y - 21);

    const toPX = (pv: number) => padL + pv * pw;
    ctx.fillStyle = rgba(T.border, 0.45);
    ctx.beginPath();
    ctx.roundRect(padL, b3Y, pw, barH, 6);
    ctx.fill();

    ctx.fillStyle = rgba(T.amber, T.dark ? 0.78 : 0.72);
    ctx.beginPath();
    ctx.roundRect(padL, b3Y, Math.max(4, p2 * pw), barH, 6);
    ctx.fill();

    // Markers for p0, p1, p2
    const markers = [
      { p: p0, label: `p₀ ${(p0 * 100).toFixed(0)}%`, col: T.blue },
      { p: p1, label: `p₁ ${(p1 * 100).toFixed(0)}%`, col: T.teal },
      { p: p2, label: `final ${(p2 * 100).toFixed(1)}%`, col: T.amber },
    ];
    markers.forEach((m, idx) => {
      const mx = toPX(m.p);
      ctx.strokeStyle = rgba(T.card, 0.98);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(mx, b3Y);
      ctx.lineTo(mx, b3Y + barH);
      ctx.stroke();
      ctx.font = idx === 2 ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace' : '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(idx === 2 ? T.amber : m.col, 0.98);
      ctx.textAlign = mx > padL + pw - 60 ? 'right' : mx < padL + 50 ? 'left' : 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(m.label, mx, b3Y + barH + 5);
    });

    valLedB0.textContent = `β₀ = ${ledB0.toFixed(1)}`;
    valLedD1.textContent = `Δ₁ = ${fmtSigned(ledD1)}`;
    valLedD2.textContent = `Δ₂ = ${fmtSigned(ledD2)}`;
    ledReadout.textContent = `η = ${fmtSigned(eta2)} | odds = ${odds2 >= 100 ? odds2.toFixed(0) : odds2.toFixed(2)} | p = ${(p2 * 100).toFixed(1)}%`;

    const eqKey = `${ledB0.toFixed(1)}|${ledD1.toFixed(1)}|${ledD2.toFixed(1)}`;
    if (eqKey !== ledEqKey) {
      ledEqKey = eqKey;
      ledEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Log-odds</span>${renderInlineMath(`\\eta = ${ledB0.toFixed(1)} ${ledD1 >= 0 ? '+' : '-'} ${Math.abs(ledD1).toFixed(1)} ${ledD2 >= 0 ? '+' : '-'} ${Math.abs(ledD2).toFixed(1)} = \\mathbf{${eta2.toFixed(2)}}`, false)} &nbsp;(${renderInlineMath(`${db.toFixed(1)}\\,\\mathrm{dB}`, false)})</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Probability</span>${renderInlineMath(`p_0 = ${p0.toFixed(3)} \\to p_1 = ${p1.toFixed(3)} \\to p_{\\mathrm{final}} = \\mathbf{${p2.toFixed(3)}}`, false)}</div>`;
    }
  }

  ledPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      ledB0 = Number(btn.dataset.b0 ?? -2.2);
      ledD1 = Number(btn.dataset.d1 ?? 1.6);
      ledD2 = Number(btn.dataset.d2 ?? 1.2);
      slLedB0.value = ledB0.toFixed(1);
      slLedD1.value = ledD1.toFixed(1);
      slLedD2.value = ledD2.toFixed(1);
      drawLedger();
    });
  });
  slLedB0.addEventListener('input', () => {
    ledB0 = Number(slLedB0.value);
    drawLedger();
  });
  slLedD1.addEventListener('input', () => {
    ledD1 = Number(slLedD1.value);
    drawLedger();
  });
  slLedD2.addEventListener('input', () => {
    ledD2 = Number(slLedD2.value);
    drawLedger();
  });

  // =========================================================================
  // Stage 9.3 — Sweeping Gate, ROC/AUC & Precision-Recall Base-Rate Trap
  // =========================================================================
  const rocCanvas = q<HTMLCanvasElement>('#canvas-roc');
  const rocViewBtns = qa<HTMLButtonElement>('.roc-view');
  const rocPresetBtns = qa<HTMLButtonElement>('.roc-preset');
  const slRocTau = q<HTMLInputElement>('#sl-roc-tau');
  const slRocD = q<HTMLInputElement>('#sl-roc-d');
  const slRocPi = q<HTMLInputElement>('#sl-roc-pi');
  const valRocTau = q<HTMLElement>('#val-roc-tau');
  const valRocD = q<HTMLElement>('#val-roc-d');
  const valRocPi = q<HTMLElement>('#val-roc-pi');
  const rocReadout = q<HTMLElement>('#roc-readout');
  const rocEq = q<HTMLElement>('#roc-eq');

  let rocView: 'roc' | 'pr' = 'roc';
  let rocTau = 1.2;
  let rocD = 2.2;
  let rocPi = 0.5;
  let rocEqKey = '';
  let lastBellBox = { x: 0, y: 0, w: 1, h: 1, xLo: -3.2, xHi: 6.2 };
  let isDraggingGate = false;

  function drawRoc() {
    const rectW = Math.max(260, Math.floor(rocCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 470 : 335;
    syncCanvasHeight(rocCanvas, cssH);
    const { ctx, w, h } = fitCanvas(rocCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const tpr = 1 - normalCdf(rocTau - rocD);
    const fpr = 1 - normalCdf(rocTau);
    const ppv = (rocPi * tpr) / Math.max(1e-12, rocPi * tpr + (1 - rocPi) * fpr);
    const auc = normalCdf(rocD / Math.SQRT2);

    const nPos = Math.round(1000 * rocPi);
    const nNeg = 1000 - nPos;
    const tp = Math.round(nPos * tpr);
    const fn = nPos - tp;
    const fp = Math.round(nNeg * fpr);
    const tn = nNeg - fp;

    const padL = 34;
    const padR = 16;
    const padT = 28;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 162 }
      : { x: padL, y: padT, w: (w - padL - padR - 44) * 0.52, h: h - padT - padB - 46 };
    const rBox = stacked
      ? { x: padL, y: padT + 162 + 86, w: w - padL - padR, h: h - (padT + 162 + 86) - padB }
      : { x: lBox.x + lBox.w + 44, y: padT, w: w - padR - (lBox.x + lBox.w + 44), h: h - padT - padB };

    // --- Left/Top: Overlapping score bells + draggable gate ---
    const xLo = -3.2;
    const xHi = Math.max(5.8, rocD + 3.2);
    lastBellBox = { ...lBox, xLo, xHi };
    const toLX = (s: number) => lBox.x + ((s - xLo) / (xHi - xLo)) * lBox.w;
    const toLY = (d: number) => lBox.y + lBox.h - (d / 0.45) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Score Bells — drag gate τ', lBox.x, lBox.y - 21);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // TP shading under Positive bell right of tau
    ctx.beginPath();
    ctx.moveTo(toLX(rocTau), lBox.y + lBox.h);
    for (let i = 0; i <= 80; i++) {
      const sv = rocTau + (i / 80) * (xHi - rocTau);
      ctx.lineTo(toLX(sv), toLY(normalPdf(sv, rocD, 1)));
    }
    ctx.lineTo(toLX(xHi), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, T.dark ? 0.28 : 0.2);
    ctx.fill();

    // FP shading under Negative bell right of tau
    ctx.beginPath();
    ctx.moveTo(toLX(rocTau), lBox.y + lBox.h);
    for (let i = 0; i <= 80; i++) {
      const sv = rocTau + (i / 80) * (xHi - rocTau);
      ctx.lineTo(toLX(sv), toLY(normalPdf(sv, 0, 1)));
    }
    ctx.lineTo(toLX(xHi), lBox.y + lBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.crimson, T.dark ? 0.34 : 0.24);
    ctx.fill();

    // Negative bell
    ctx.strokeStyle = rgba(T.blue, 0.96);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const sv = xLo + (i / 140) * (xHi - xLo);
      const px = toLX(sv);
      const py = toLY(normalPdf(sv, 0, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Positive bell
    ctx.strokeStyle = rgba(T.amber, 0.98);
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const sv = xLo + (i / 140) * (xHi - xLo);
      const px = toLX(sv);
      const py = toLY(normalPdf(sv, rocD, 1));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Draggable threshold gate tau
    const gx = toLX(rocTau);
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.purple, 0.98);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(gx, lBox.y);
    ctx.lineTo(gx, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.purple, 1);
    ctx.beginPath();
    ctx.arc(gx, lBox.y + 16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = rgba(T.muted, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-2, 0, 2, 4].forEach((xt) => ctx.fillText(String(xt), toLX(xt), lBox.y + lBox.h + 5));

    // Compact 2x2 confusion strip per 1,000 cases under bells
    const cy = lBox.y + lBox.h + 24;
    const cellW = lBox.w / 4;
    const conf = [
      { k: 'TP', v: tp, col: T.teal },
      { k: 'FP', v: fp, col: T.crimson },
      { k: 'FN', v: fn, col: T.amber },
      { k: 'TN', v: tn, col: T.blue },
    ];
    conf.forEach((c, idx) => {
      const bx = lBox.x + idx * cellW + (idx === 0 ? 0 : 2);
      const bw = cellW - 2;
      ctx.fillStyle = rgba(c.col, T.dark ? 0.2 : 0.12);
      ctx.strokeStyle = rgba(c.col, 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, cy, bw, 34, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(c.col, 0.98);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(c.k, bx + bw / 2, cy + 4);
      ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.95);
      ctx.fillText(String(c.v), bx + bw / 2, cy + 17);
    });

    // --- Right/Bottom: ROC Curve or Precision-Recall Curve ---
    const toRX = (x: number) => rBox.x + x * rBox.w;
    const toRY = (y: number) => rBox.y + rBox.h - y * rBox.h;

    ctx.strokeStyle = rgba(T.border, 0.6);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    if (rocView === 'roc') {
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.94);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`ROC Curve (AUC = ${auc.toFixed(3)}) — ignores π!`, rBox.x, rBox.y - 21);

      // Chance diagonal
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.muted, 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(0));
      ctx.lineTo(toRX(1), toRY(1));
      ctx.stroke();
      ctx.restore();

      // Filled AUC region + curve
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(0));
      for (let i = 0; i <= 100; i++) {
        const tVal = 6 - (i / 100) * 10;
        ctx.lineTo(toRX(1 - normalCdf(tVal)), toRY(1 - normalCdf(tVal - rocD)));
      }
      ctx.lineTo(toRX(1), toRY(1));
      ctx.lineTo(toRX(1), toRY(0));
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, T.dark ? 0.2 : 0.14);
      ctx.fill();

      ctx.strokeStyle = rgba(T.blue, 0.98);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const tVal = 6 - (i / 100) * 10;
        const px = toRX(1 - normalCdf(tVal));
        const py = toRY(1 - normalCdf(tVal - rocD));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Operating point
      ctx.fillStyle = rgba(T.purple, 1);
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toRX(fpr), toRY(tpr), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('FPR (False Alarm Rate)', rBox.x + rBox.w / 2, rBox.y + rBox.h + 19);
      [0, 0.5, 1].forEach((t) => ctx.fillText(t.toFixed(1), toRX(t), rBox.y + rBox.h + 4));
    } else {
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(rocPi <= 0.05 ? T.crimson : T.fg, 0.95);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Precision–Recall (π = ${(rocPi * 100).toFixed(0)}%)`, rBox.x, rBox.y - 21);

      // Baseline prevalence line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.muted, 0.65);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(toRX(0), toRY(rocPi));
      ctx.lineTo(toRX(1), toRY(rocPi));
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = rgba(T.crimson, 0.98);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 110; i++) {
        const tVal = 5.6 - (i / 110) * 9.6;
        const r = 1 - normalCdf(tVal - rocD);
        const f = 1 - normalCdf(tVal);
        const denom = rocPi * r + (1 - rocPi) * f;
        if (denom < 1e-6) continue;
        const p = (rocPi * r) / denom;
        const px = toRX(r);
        const py = toRY(p);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();

      ctx.fillStyle = rgba(T.purple, 1);
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toRX(tpr), toRY(ppv), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('Recall (TPR)', rBox.x + rBox.w / 2, rBox.y + rBox.h + 19);
      [0, 0.5, 1].forEach((t) => ctx.fillText(t.toFixed(1), toRX(t), rBox.y + rBox.h + 4));
    }

    valRocTau.textContent = `τ = ${rocTau.toFixed(1)}`;
    valRocD.textContent = `d′ = ${rocD.toFixed(1)}`;
    valRocPi.textContent = `π = ${(rocPi * 100).toFixed(0)}%`;
    rocReadout.textContent = `TPR ${(tpr * 100).toFixed(1)}% | FPR ${(fpr * 100).toFixed(1)}% | PPV ${(ppv * 100).toFixed(1)}% | AUC ${auc.toFixed(3)}`;

    const eqKey = `${rocView}|${rocTau.toFixed(1)}|${rocD.toFixed(1)}|${rocPi.toFixed(2)}`;
    if (eqKey !== rocEqKey) {
      rocEqKey = eqKey;
      rocEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Rates</span>${renderInlineMath(`\\mathrm{TPR} = ${(tpr * 100).toFixed(1)}\\%`, false)}, &nbsp;${renderInlineMath(`\\mathrm{FPR} = ${(fpr * 100).toFixed(1)}\\%`, false)}, &nbsp;${renderInlineMath(`\\mathrm{AUC} = \\Phi(${rocD.toFixed(1)}/\\sqrt{2}) = \\mathbf{${auc.toFixed(3)}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Precision</span>${renderInlineMath(`\\mathrm{PPV} = \\frac{${tp}}{${tp} + ${fp}} = \\mathbf{${(ppv * 100).toFixed(1)}\\%}`, false)} &nbsp;(out of 1,000 cases with ${renderInlineMath(`\\pi = ${(rocPi * 100).toFixed(0)}\\%`, false)})</div>`;
    }
  }

  function updateGateFromPointer(ev: PointerEvent) {
    const rect = rocCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const { x: bx, w: bw, xLo, xHi } = lastBellBox;
    const raw = xLo + ((x - bx) / bw) * (xHi - xLo);
    rocTau = clamp(Math.round(raw * 10) / 10, -2.5, 5.0);
    slRocTau.value = rocTau.toFixed(1);
    drawRoc();
  }

  const onRocDown = (ev: PointerEvent) => {
    const rect = rocCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const b = lastBellBox;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      isDraggingGate = true;
      rocCanvas.setPointerCapture?.(ev.pointerId);
      updateGateFromPointer(ev);
    }
  };
  const onRocMove = (ev: PointerEvent) => {
    if (isDraggingGate) updateGateFromPointer(ev);
  };
  const onRocUp = () => {
    isDraggingGate = false;
  };
  rocCanvas.addEventListener('pointerdown', onRocDown);
  rocCanvas.addEventListener('pointermove', onRocMove);
  rocCanvas.addEventListener('pointerup', onRocUp);
  rocCanvas.addEventListener('pointercancel', onRocUp);

  rocViewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rocView = btn.dataset.view === 'pr' ? 'pr' : 'roc';
      rocViewBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawRoc();
    });
  });
  rocPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rocPi = Number(btn.dataset.pi ?? 0.5);
      rocD = Number(btn.dataset.d ?? 2.2);
      rocTau = Number(btn.dataset.tau ?? 1.2);
      slRocPi.value = rocPi.toFixed(2);
      slRocD.value = rocD.toFixed(1);
      slRocTau.value = rocTau.toFixed(1);
      drawRoc();
    });
  });
  slRocTau.addEventListener('input', () => {
    rocTau = Number(slRocTau.value);
    drawRoc();
  });
  slRocD.addEventListener('input', () => {
    rocD = Number(slRocD.value);
    drawRoc();
  });
  slRocPi.addEventListener('input', () => {
    rocPi = Number(slRocPi.value);
    drawRoc();
  });

  // =========================================================================
  // Shared Theme, Swatches & Resize
  // =========================================================================
  function syncSwatches() {
    q('#sw-lat-area').style.background = rgba(T.teal, 0.36);
    q('#sw-lat-curve').style.background = rgba(T.blue, 0.95);
    q('#sw-lat-tan').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-led-base').style.background = rgba(T.blue, 0.85);
    q('#sw-led-pos').style.background = rgba(T.teal, 0.85);
    q('#sw-led-neg').style.background = rgba(T.crimson, 0.85);
    q('#sw-roc-neg').style.background = rgba(T.blue, 0.9);
    q('#sw-roc-pos').style.background = rgba(T.amber, 0.9);
    q('#sw-roc-fp').style.background = rgba(T.crimson, 0.5);
    q('#sw-roc-gate').style.borderColor = rgba(T.purple, 0.95);
  }

  function redrawAll() {
    syncSwatches();
    drawLatent();
    drawLedger();
    drawRoc();
  }

  redrawAll();
  let lastW = Math.max(260, Math.floor(latCanvas.getBoundingClientRect().width));
  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    redrawAll();
  });
  const offResize = observeResize([latCanvas, ledCanvas, rocCanvas], () => {
    const nextW = Math.max(260, Math.floor(latCanvas.getBoundingClientRect().width));
    if (nextW !== lastW) {
      lastW = nextW;
      redrawAll();
    }
  });

  return () => {
    rocCanvas.removeEventListener('pointerdown', onRocDown);
    rocCanvas.removeEventListener('pointermove', onRocMove);
    rocCanvas.removeEventListener('pointerup', onRocUp);
    rocCanvas.removeEventListener('pointercancel', onRocUp);
    offTheme();
    offResize();
  };
}
