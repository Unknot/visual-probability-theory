import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createLogFactorialTable, createSeededRng, normalCdf, normalPdf } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const LOG_FACT = createLogFactorialTable(260);
const LOG_SCALE_MATCH = Math.sqrt(3) / Math.PI;

function binomPmf(n: number, p: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(
    LOG_FACT[n] - LOG_FACT[k] - LOG_FACT[n - k] + k * Math.log(p) + (n - k) * Math.log(1 - p),
  );
}

function poisPmf(lam: number, k: number): number {
  if (k < 0) return 0;
  if (lam <= 0) return k === 0 ? 1 : 0;
  return Math.exp(k * Math.log(lam) - lam - LOG_FACT[k]);
}

function gammaPdf(t: number, k: number, rate: number): number {
  if (t < 0) return 0;
  if (t === 0) return k === 1 ? rate : 0;
  return Math.exp(k * Math.log(rate) + (k - 1) * Math.log(t) - rate * t - LOG_FACT[k - 1]);
}

function logisticPdf(z: number, s: number): number {
  const az = Math.abs(z) / s;
  const e = Math.exp(-az);
  return e / (s * (1 + e) * (1 + e));
}

function logisticLogPdf(z: number, s: number): number {
  const az = Math.abs(z) / s;
  return -Math.log(s) - az - 2 * Math.log1p(Math.exp(-az));
}

function logisticCdf(z: number, s: number): number {
  const u = z / s;
  if (u >= 0) {
    const e = Math.exp(-u);
    return 1 / (1 + e);
  }
  const e = Math.exp(u);
  return e / (1 + e);
}

function logisticSurv(z: number, s: number): number {
  const u = z / s;
  if (u >= 0) {
    const e = Math.exp(-u);
    return e / (1 + e);
  }
  const e = Math.exp(u);
  return 1 / (1 + e);
}

const BP_PRESETS: Record<string, { lam: number; n: number }> = {
  rare: { lam: 3.0, n: 12 },
  limit: { lam: 3.0, n: 200 },
  busy: { lam: 9.0, n: 150 },
  crowded: { lam: 8.0, n: 10 },
};

const CLK_PRESETS: Record<string, { k: number; rate: number }> = {
  first: { k: 1, rate: 2.0 },
  third: { k: 3, rate: 2.0 },
  eighth: { k: 8, rate: 2.0 },
  fast: { k: 2, rate: 5.0 },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'Exponential waiting times are memoryless: $\\mathbb{P}(T_1 > s + t \\mid T_1 > s) = \\mathbb{P}(T_1 > t)$. After 15 silent minutes, the clock resets to the same expected $1/\\lambda = 15$ minutes!',
  c: 'Matching $\\mathrm{SD} = 1$ sets $s = \\sqrt{3}/\\pi \\approx 0.551$. Because Logistic log-density drops linearly ($-|z|/s$) instead of quadratically ($-\\tfrac{1}{2}z^2$), its tail at $z = 4$ is more than $22\\times$ heavier than $\\mathcal{N}(0, 1)$!',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'per-slot-prob': {
    label: 'Per-Slot Hit Chance',
    tip: 'Shrinking $p = \\lambda/n$ as $n$ grows keeps $\\mathbb{E}[X] = np = \\lambda$ pinned; if $p$ stays large, slots crowd and the Poisson approximation fails.',
    color: 'teal',
  },
  'silent-slots': {
    label: 'Silent-Slot Factor',
    tip: 'Weights the $n - k$ empty slots; it approaches $e^{-\\lambda}$ as $n \\to \\infty$, while finite $(1 - p)$ shrinks $\\mathrm{Var}(X)$ below $\\lambda$.',
    color: 'blue',
  },
  'poisson-limit': {
    label: 'Poisson Limit Mass',
    tip: 'Limiting count probability after slicing time infinitely fine; its balance point and spread lock together at $\\mathrm{Var}(X) = \\mathbb{E}[X] = \\lambda$.',
    color: 'amber',
  },
  'count-wait-duality': {
    label: 'Count-Wait Duality',
    tip: 'Waiting past $t$ for click $k$ is identical to seeing fewer than $k$ arrivals before $t$, linking continuous clocks to $\\mathrm{Pois}(\\lambda t)$.',
    color: 'teal',
  },
  'memoryless-reset': {
    label: 'Memoryless Reset',
    tip: 'Only $k = 1$ stays memoryless, leaving remaining wait $\\mathrm{Exp}(\\lambda)$ unchanged after silent time; for $k \\ge 2$, partial clicks build a bell.',
    color: 'amber',
  },
  'normal-quad-tail': {
    label: 'Quadratic Tail Decay',
    tip: 'Squaring $z$ bends $\\log p_{\\mathcal{N}}(z)$ into a downward parabola, crushing extreme outliers far faster than any linear log-tail.',
    color: 'blue',
  },
  'logistic-lin-tail': {
    label: 'Linear Log-Tail Decay',
    tip: 'Dropping linearly as $-|z|/s$ keeps rare outliers heavier than Normal—at $z = 4$ with matched $\\mathrm{SD} = 1$, tails run over $22\\times$ thicker.',
    color: 'amber',
  },
};

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // ---------------------------------------------------------------------------
  // Stage 1: Binomial(n, λ/n) → Poisson(λ) Timeline
  // ---------------------------------------------------------------------------
  const bpCanvas = q<HTMLCanvasElement>('#canvas-bin-pois');
  const slLam = q<HTMLInputElement>('#sl-lam');
  const valLam = q<HTMLElement>('#val-lam');
  const slN = q<HTMLInputElement>('#sl-n');
  const valN = q<HTMLElement>('#val-n');
  const bpReadout = q<HTMLElement>('#bp-readout');
  const bpEq = q<HTMLElement>('#bp-eq');
  const bpRerollBtn = q<HTMLButtonElement>('#bp-reroll-btn');
  const bpPresetBtns = qa<HTMLButtonElement>('.bp-preset');

  let bpLam = 3.0;
  let bpN = 12;
  let bpSeed = 42;

  function syncBpSwatches() {
    q('#sw-bp-bin').style.background = rgba(T.blue, 0.72);
    q('#sw-bp-pois').style.background = rgba(T.amber, 0.95);
    q('#sw-bp-pulse').style.background = rgba(T.teal, 0.95);
  }

  function syncBpPresetBtns() {
    bpPresetBtns.forEach((b) => {
      const p = b.dataset.bp ? BP_PRESETS[b.dataset.bp] : undefined;
      const match = p && Math.abs(p.lam - bpLam) < 0.01 && p.n === bpN;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function drawBinPois() {
    const cssH = 315;
    const { ctx, w, h } = fitCanvas(bpCanvas, cssH);
    const p = clamp(bpLam / bpN, 0, 1);
    const padL = w < 420 ? 34 : 44;
    const padR = w < 420 ? 18 : 26;
    const plotW = w - padL - padR;

    // Simulate one random minute of n slots
    const rng = createSeededRng(bpSeed);
    const hits: number[] = [];
    for (let i = 0; i < bpN; i++) {
      if (rng() < p) hits.push(i);
    }

    // Determine k display range so Poisson tail past n stays visible in "Crowded Slots"
    const kMax = Math.min(28, Math.max(10, Math.ceil(bpLam + 3.6 * Math.sqrt(bpLam)), bpN <= 16 ? bpN + 4 : 0));
    let maxProb = 0.05;
    let tvSum = 0;
    const binVals: number[] = [];
    const poisVals: number[] = [];
    for (let k = 0; k <= kMax; k++) {
      const bp = binomPmf(bpN, p, k);
      const pp = poisPmf(bpLam, k);
      binVals.push(bp);
      poisVals.push(pp);
      tvSum += Math.abs(bp - pp);
      if (bp > maxProb) maxProb = bp;
      if (pp > maxProb) maxProb = pp;
    }
    const tv = 0.5 * tvSum;
    maxProb *= 1.18;

    ctx.clearRect(0, 0, w, h);

    const s1Hl =
      activeHl === 'per-slot-prob' ||
      activeHl === 'silent-slots' ||
      activeHl === 'poisson-limit';
    const hlProb = activeHl === 'per-slot-prob';
    const hlSilent = activeHl === 'silent-slots';
    const hlPois = activeHl === 'poisson-limit';

    // Top timeline strip
    const stripY = 44;
    const stripH = 26;
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.fillText(`One simulated minute: ${bpN} slots, K = ${hits.length} arrival${hits.length === 1 ? '' : 's'}`, padL, 26);

    ctx.textAlign = 'right';
    ctx.fillStyle = tv < 0.03 ? rgba(T.teal, 1) : tv < 0.12 ? rgba(T.amber, 1) : rgba(T.crimson, 1);
    ctx.fillText(`TV gap = ${(tv * 100).toFixed(1)}%`, w - padR, 26);

    if (hlProb) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.roundRect(padL, stripY, plotW, stripH, 5);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = hlSilent ? rgba(T.blue, T.dark ? 0.18 : 0.11) : rgba(T.surface, 1);
    ctx.strokeStyle = hlProb
      ? rgba(T.teal, 0.96)
      : hlSilent
        ? rgba(T.blue, 0.8)
        : rgba(T.border, 1);
    ctx.lineWidth = hlProb || hlSilent ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.roundRect(padL, stripY, plotW, stripH, 5);
    ctx.fill();
    ctx.stroke();

    // Slot dividers when n <= 60
    if (bpN <= 60) {
      ctx.strokeStyle = hlSilent ? rgba(T.blue, 0.35) : rgba(T.border, 0.75);
      ctx.lineWidth = 1;
      for (let i = 1; i < bpN; i++) {
        const sx = padL + (i / bpN) * plotW;
        ctx.beginPath();
        ctx.moveTo(sx, stripY + 1);
        ctx.lineTo(sx, stripY + stripH - 1);
        ctx.stroke();
      }
    }

    // Highlight arrival slots
    const slotW = plotW / bpN;
    ctx.save();
    if (s1Hl && !hlProb) ctx.globalAlpha = 0.48;
    for (const i of hits) {
      const sx = padL + i * slotW;
      const drawW = Math.max(2.5, slotW - (bpN <= 60 ? 1.5 : 0));
      const drawX = sx + (bpN <= 60 ? 0.75 : 0);
      if (hlProb) {
        ctx.fillStyle = rgba(T.teal, 0.32);
        ctx.fillRect(drawX - 1.5, stripY, drawW + 3, stripH);
      }
      ctx.fillStyle = rgba(T.teal, hlProb ? 1 : 0.9);
      ctx.fillRect(drawX, stripY + 2, drawW, stripH - 4);
    }
    ctx.restore();

    // Bottom PMF chart
    const chartTop = 104;
    const chartBot = h - 38;
    const chartH = chartBot - chartTop;
    const numK = kMax + 1;
    const stepX = plotW / numK;
    const barW = Math.max(5, stepX * 0.66);

    const kToX = (k: number) => padL + (k + 0.5) * stepX;
    const pToY = (prob: number) => chartBot - (prob / maxProb) * chartH;

    // Horizontal gridlines
    ctx.strokeStyle = rgba(T.border, 0.6);
    ctx.lineWidth = 1;
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.subtle, 0.9);
    const yTicks = 3;
    for (let i = 0; i <= yTicks; i++) {
      const val = (i / yTicks) * maxProb;
      const y = pToY(val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(val.toFixed(2), padL - 6, y + 4);
    }

    // Binomial bars (blue)
    ctx.save();
    if (s1Hl && !hlSilent) ctx.globalAlpha = hlProb ? 0.45 : 0.32;
    for (let k = 0; k <= kMax; k++) {
      if (k > bpN) continue;
      const x = kToX(k) - barW / 2;
      const y = pToY(binVals[k]);
      const bh = chartBot - y;
      if (hlSilent && bh > 0.5) {
        ctx.strokeStyle = rgba(T.blue, 0.24);
        ctx.lineWidth = 5;
        ctx.strokeRect(x, y, barW, bh);
      }
      ctx.fillStyle = rgba(T.blue, hlSilent ? 0.7 : 0.55);
      ctx.strokeStyle = rgba(T.blue, hlSilent ? 1 : 0.92);
      ctx.lineWidth = hlSilent ? 1.85 : 1.1;
      ctx.fillRect(x, y, barW, bh);
      ctx.strokeRect(x, y, barW, bh);
    }
    ctx.restore();

    // Poisson lollipops (amber)
    ctx.save();
    if (s1Hl && !hlPois) ctx.globalAlpha = hlProb ? 0.45 : 0.34;
    const headR = (stepX < 18 ? 3 : 4) + (hlPois ? 1.2 : 0);
    for (let k = 0; k <= kMax; k++) {
      const cx = kToX(k);
      const y = pToY(poisVals[k]);
      if (hlPois) {
        ctx.strokeStyle = rgba(T.amber, 0.22);
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(cx, chartBot);
        ctx.lineTo(cx, y);
        ctx.stroke();
        ctx.fillStyle = rgba(T.amber, 0.25);
        ctx.beginPath();
        ctx.arc(cx, y, headR + 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = rgba(T.amber, hlPois ? 1 : 0.95);
      ctx.fillStyle = rgba(T.amber, 1);
      ctx.lineWidth = hlPois ? 2.8 : 2;
      ctx.beginPath();
      ctx.moveTo(cx, chartBot);
      ctx.lineTo(cx, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, y, headR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Highlight ceiling x = n when n < kMax (Crowded Slots!)
    if (bpN < kMax) {
      const wallX = padL + (bpN + 1) * stepX;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.crimson, 0.85);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wallX, chartTop);
      ctx.lineTo(wallX, chartBot);
      ctx.stroke();
      ctx.restore();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.fillText(`Bin max = ${bpN}`, wallX + 5, chartTop + 14);
    }

    // X axis labels
    const labelEvery = w < 420 ? (numK > 16 ? 4 : 2) : numK > 20 ? 3 : numK > 13 ? 2 : 1;
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.subtle, 0.95);
    for (let k = 0; k <= kMax; k++) {
      if (k % labelEvery === 0 || k === kMax) {
        ctx.fillText(String(k), kToX(k), chartBot + 17);
      }
    }
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.fillText('Arrival count k', padL + plotW / 2, h - 6);

    // Axis line
    ctx.strokeStyle = rgba(T.fg, 0.45);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padL, chartBot);
    ctx.lineTo(w - padR, chartBot);
    ctx.stroke();

    valLam.textContent = bpLam.toFixed(1);
    valN.textContent = String(bpN);
    bpReadout.textContent = `p = λ/n = ${p.toFixed(3)} | TV = ${(tv * 100).toFixed(1)}%`;

    const binVar = bpLam * (1 - p);
    bpEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Binomial</span>${renderInlineMath(`\\mathbb{E}[X] = ${bpLam.toFixed(1)}, \\quad \\mathrm{Var}(X) = np\\hl{silent-slots}{blue}{(1 - p)} = \\mathbf{${binVar.toFixed(2)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Poisson</span>${renderInlineMath(`\\hl{poisson-limit}{amber}{\\mathbb{E}[X] = \\mathrm{Var}(X) = \\mathbf{${bpLam.toFixed(1)}}}, \\quad \\hl{per-slot-prob}{teal}{p = \\lambda/n = \\mathbf{${p.toFixed(3)}}}`, false)}</div>`;
  }

  bpPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      const preset = btn.dataset.bp ? BP_PRESETS[btn.dataset.bp] : undefined;
      if (!preset) return;
      bpLam = preset.lam;
      bpN = preset.n;
      slLam.value = String(bpLam);
      slN.value = String(bpN);
      syncBpPresetBtns();
      drawBinPois();
    }),
  );
  bpRerollBtn.addEventListener('click', () => {
    bpSeed += 13;
    drawBinPois();
  });
  slLam.addEventListener('input', () => {
    bpLam = parseFloat(slLam.value);
    syncBpPresetBtns();
    drawBinPois();
  });
  slN.addEventListener('input', () => {
    bpN = parseInt(slN.value, 10);
    syncBpPresetBtns();
    drawBinPois();
  });

  // ---------------------------------------------------------------------------
  // Stage 2: Waiting Clocks — Exponential (k = 1) & Gamma (k ≥ 2)
  // ---------------------------------------------------------------------------
  const clkCanvas = q<HTMLCanvasElement>('#canvas-clock');
  const slK = q<HTMLInputElement>('#sl-k');
  const valK = q<HTMLElement>('#val-k');
  const slRate = q<HTMLInputElement>('#sl-rate');
  const valRate = q<HTMLElement>('#val-rate');
  const clkReadout = q<HTMLElement>('#clk-readout');
  const clkEq = q<HTMLElement>('#clk-eq');
  const clkRerollBtn = q<HTMLButtonElement>('#clk-reroll-btn');
  const clkPresetBtns = qa<HTMLButtonElement>('.clk-preset');

  let clkK = 1;
  let clkRate = 2.0;
  let clkSeed = 77;

  function syncClkSwatches() {
    q('#sw-clk-hist').style.background = rgba(T.blue, 0.45);
    q('#sw-clk-pdf').style.background = rgba(T.amber, 0.95);
    q('#sw-clk-mu').style.borderColor = rgba(T.teal, 0.95);
  }

  function syncClkPresetBtns() {
    clkPresetBtns.forEach((b) => {
      const p = b.dataset.clk ? CLK_PRESETS[b.dataset.clk] : undefined;
      const match = p && p.k === clkK && Math.abs(p.rate - clkRate) < 0.01;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function drawClock() {
    const hostW = Math.max(260, Math.floor(clkCanvas.getBoundingClientRect().width));
    const stacked = hostW < 560;
    const cssH = stacked ? 440 : 315;
    clkCanvas.style.height = `${cssH}px`;
    const { ctx, w, h } = fitCanvas(clkCanvas, cssH);

    const mu = clkK / clkRate;
    const sd = Math.sqrt(clkK) / clkRate;
    const tMax = Math.max(1.5, mu + 3.6 * sd);

    // Deterministic simulated waiting times
    const rng = createSeededRng(clkSeed);
    const numSamples = 2000;
    const waits = new Float64Array(numSamples);
    const previewStreams: Array<{ arrivals: number[]; tk: number }> = [];

    for (let i = 0; i < numSamples; i++) {
      let t = 0;
      const arrivals: number[] = [];
      for (let j = 1; j <= clkK + 4; j++) {
        t += -Math.log(Math.max(1e-12, rng())) / clkRate;
        if (i < 6 && t <= tMax * 1.05) arrivals.push(t);
        if (j === clkK) waits[i] = t;
      }
      if (i < 6) previewStreams.push({ arrivals, tk: waits[i] });
    }

    const s2Hl = activeHl === 'count-wait-duality' || activeHl === 'memoryless-reset';
    const hlDuality = activeHl === 'count-wait-duality';
    const hlMem = activeHl === 'memoryless-reset';

    ctx.clearRect(0, 0, w, h);

    const leftBox = stacked
      ? { x: 18, y: 12, w: w - 36, h: 192 }
      : { x: 18, y: 12, w: w * 0.46 - 20, h: h - 24 };
    const rightBox = stacked
      ? { x: 18, y: 222, w: w - 36, h: 202 }
      : { x: w * 0.50, y: 12, w: w * 0.48 - 14, h: h - 24 };

    // --- Left Panel: 6 Simulated Arrival Timelines ---
    {
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText(`6 Streams — Wait for Arrival #${clkK}`, leftBox.x + 2, leftBox.y + 15);

      const lx = leftBox.x + 12;
      const lw = leftBox.w - 22;
      const topY = leftBox.y + 42;
      const rowGap = (leftBox.h - 70) / 5;
      const toX = (t: number) => lx + (clamp(t, 0, tMax) / tMax) * lw;

      previewStreams.forEach((st, idx) => {
        const y = topY + idx * rowGap;
        // Track baseline
        ctx.strokeStyle = rgba(T.border, 0.95);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(lx + lw, y);
        ctx.stroke();

        // Wait highlight bar from 0 to T_k
        ctx.save();
        if (s2Hl && !hlDuality) ctx.globalAlpha = 0.42;
        if (hlDuality) {
          ctx.strokeStyle = rgba(T.teal, 0.24);
          ctx.lineWidth = 9.5;
          ctx.beginPath();
          ctx.moveTo(lx, y);
          ctx.lineTo(toX(st.tk), y);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.teal, hlDuality ? 1 : 0.85);
        ctx.lineWidth = hlDuality ? 5.2 : 4.5;
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(toX(st.tk), y);
        ctx.stroke();
        ctx.restore();

        // Arrival dots
        st.arrivals.forEach((at, aIdx) => {
          if (at > tMax) return;
          const isTarget = aIdx + 1 === clkK;
          const dx = toX(at);
          ctx.save();
          if (isTarget && hlMem) {
            ctx.fillStyle = rgba(T.amber, 0.26);
            ctx.beginPath();
            ctx.arc(dx, y, 9.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (s2Hl && !isTarget) {
            ctx.globalAlpha = 0.4;
          }
          ctx.fillStyle = isTarget ? rgba(T.amber, 1) : rgba(T.blue, 0.72);
          ctx.beginPath();
          ctx.arc(dx, y, isTarget ? (hlMem ? 5.8 : 5) : 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      });

      // X axis ticks
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.subtle, 0.9);
      for (let i = 0; i <= 4; i++) {
        const tv = (i / 4) * tMax;
        ctx.fillText(tv.toFixed(1), toX(tv), leftBox.y + leftBox.h - 10);
      }
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'right';
      ctx.fillText('time (min)', lx + lw, leftBox.y + leftBox.h - 24);
    }

    // --- Right Panel: Histogram + Exact Gamma PDF ---
    {
      const rx = rightBox.x + 12;
      const rw = rightBox.w - 22;
      const ry = rightBox.y + 32;
      const rh = rightBox.h - 62;
      const bins = 30;
      const binW = tMax / bins;
      const counts = new Float64Array(bins);
      for (let i = 0; i < numSamples; i++) {
        const idx = Math.floor(waits[i] / binW);
        if (idx >= 0 && idx < bins) counts[idx]++;
      }

      let maxDens = 0.05;
      for (let i = 0; i < bins; i++) {
        const d = counts[i] / (numSamples * binW);
        if (d > maxDens) maxDens = d;
      }
      for (let i = 0; i <= 100; i++) {
        const t = (i / 100) * tMax;
        const d = gammaPdf(t, clkK, clkRate);
        if (Number.isFinite(d) && d > maxDens) maxDens = d;
      }
      maxDens *= 1.15;

      const toX = (t: number) => rx + (t / tMax) * rw;
      const toY = (d: number) => ry + rh - (d / maxDens) * rh;

      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fillText(
        clkK === 1 ? 'Memoryless Exp(λ) Density' : `Gamma(${clkK}, λ) = Sum of ${clkK} Exp Clocks`,
        rightBox.x + 2,
        rightBox.y + 15,
      );

      // Histogram bars
      const barPx = rw / bins;
      ctx.save();
      if (s2Hl) ctx.globalAlpha = 0.42;
      ctx.fillStyle = rgba(T.blue, 0.36);
      ctx.strokeStyle = rgba(T.blue, 0.6);
      ctx.lineWidth = 0.8;
      for (let i = 0; i < bins; i++) {
        const d = counts[i] / (numSamples * binW);
        const y = toY(d);
        ctx.fillRect(rx + i * barPx, y, barPx - 0.5, ry + rh - y);
      }
      ctx.restore();

      // Duality tail shading beyond mean wait μ
      if (hlDuality) {
        ctx.fillStyle = rgba(T.teal, 0.22);
        ctx.beginPath();
        ctx.moveTo(toX(mu), ry + rh);
        for (let i = 0; i <= 70; i++) {
          const t = mu + (i / 70) * (tMax - mu);
          ctx.lineTo(toX(t), toY(gammaPdf(t, clkK, clkRate)));
        }
        ctx.lineTo(toX(tMax), ry + rh);
        ctx.closePath();
        ctx.fill();
      }

      // Exact Gamma PDF curve
      ctx.save();
      if (s2Hl && !hlMem) ctx.globalAlpha = 0.55;
      if (hlMem) {
        ctx.strokeStyle = rgba(T.amber, 0.24);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const t = (i / 140) * tMax;
          const px = toX(t);
          const py = toY(gammaPdf(t, clkK, clkRate));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.amber, hlMem ? 1 : 0.98);
      ctx.lineWidth = hlMem ? 3.3 : 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const t = (i / 140) * tMax;
        const px = toX(t);
        const py = toY(gammaPdf(t, clkK, clkRate));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      if (hlMem && clkK === 1) {
        const y0 = toY(gammaPdf(0, clkK, clkRate));
        ctx.fillStyle = rgba(T.amber, 0.26);
        ctx.beginPath();
        ctx.arc(rx, y0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba(T.amber, 1);
        ctx.beginPath();
        ctx.arc(rx, y0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Mean dashed marker
      const muX = toX(mu);
      ctx.save();
      if (hlDuality) {
        ctx.strokeStyle = rgba(T.teal, 0.2);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(muX, ry + 6);
        ctx.lineTo(muX, ry + rh);
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.teal, hlDuality ? 1 : 0.95);
      ctx.lineWidth = hlDuality ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.moveTo(muX, ry + 6);
      ctx.lineTo(muX, ry + rh);
      ctx.stroke();
      ctx.restore();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = mu > tMax * 0.72 ? 'right' : 'left';
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText(`μ = ${mu.toFixed(2)}`, muX + (mu > tMax * 0.72 ? -5 : 5), ry + 14);

      // X axis
      ctx.strokeStyle = rgba(T.border, 1);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry + rh);
      ctx.lineTo(rx + rw, ry + rh);
      ctx.stroke();
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(T.subtle, 0.9);
      for (let i = 0; i <= 4; i++) {
        const tv = (i / 4) * tMax;
        ctx.fillText(tv.toFixed(1), toX(tv), ry + rh + 17);
      }
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText('wait time t (min)', rx + rw / 2, rightBox.y + rightBox.h - 2);
    }

    valK.textContent = `k = ${clkK}`;
    valRate.textContent = `${clkRate.toFixed(2)} / min`;
    clkReadout.textContent = `E[T] = ${mu.toFixed(2)}m | SD = ${sd.toFixed(2)}m`;

    const distTex = clkK === 1 ? `\\mathrm{Exp}(${clkRate.toFixed(2)})` : `\\mathrm{Gamma}(${clkK},\\,${clkRate.toFixed(2)})`;
    clkEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Distribution</span>${renderInlineMath(`T_{${clkK}} \\sim \\hl{memoryless-reset}{amber}{${distTex}}, \\quad \\mathbb{E}[T_{${clkK}}] = \\mathbf{${mu.toFixed(2)}}, \\quad \\mathrm{SD}(T_{${clkK}}) = \\mathbf{${sd.toFixed(2)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Duality</span>${renderInlineMath(`\\mathbb{P}(T_{${clkK}} > t) = \\hl{count-wait-duality}{teal}{\\mathbb{P}\\!\\left(\\mathrm{Pois}(${clkRate.toFixed(2)}\\,t) < ${clkK}\\right)}`, false)}</div>`;
  }

  clkPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      const p = btn.dataset.clk ? CLK_PRESETS[btn.dataset.clk] : undefined;
      if (!p) return;
      clkK = p.k;
      clkRate = p.rate;
      slK.value = String(clkK);
      slRate.value = String(clkRate);
      syncClkPresetBtns();
      drawClock();
    }),
  );
  clkRerollBtn.addEventListener('click', () => {
    clkSeed += 23;
    drawClock();
  });
  slK.addEventListener('input', () => {
    clkK = parseInt(slK.value, 10);
    syncClkPresetBtns();
    drawClock();
  });
  slRate.addEventListener('input', () => {
    clkRate = parseFloat(slRate.value);
    syncClkPresetBtns();
    drawClock();
  });

  // ---------------------------------------------------------------------------
  // Stage 3: Normal vs. Logistic Twin Bells
  // ---------------------------------------------------------------------------
  const bellCanvas = q<HTMLCanvasElement>('#canvas-bells');
  const slZ = q<HTMLInputElement>('#sl-z');
  const valZ = q<HTMLElement>('#val-z');
  const bellMatchBtn = q<HTMLButtonElement>('#bell-match-btn');
  const bellReadout = q<HTMLElement>('#bell-readout');
  const bellEq = q<HTMLElement>('#bell-eq');
  const bellModeBtns = qa<HTMLButtonElement>('.bell-mode');

  let bellMode: 'pdf' | 'logpdf' | 'cdf' = 'pdf';
  let matchSd = true;
  let probeZ = 2.0;

  function syncBellSwatches() {
    q('#sw-bell-norm').style.background = rgba(T.blue, 0.95);
    q('#sw-bell-log').style.background = rgba(T.amber, 0.95);
    q('#sw-bell-probe').style.borderColor = rgba(T.purple, 0.95);
  }

  function drawBells() {
    const cssH = 310;
    const { ctx, w, h } = fitCanvas(bellCanvas, cssH);
    const s = matchSd ? LOG_SCALE_MATCH : 1.0;
    const zMin = -4.6;
    const zMax = 4.6;
    const padL = 46;
    const padR = 22;
    const padT = 34;
    const padB = 38;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const yMin = bellMode === 'logpdf' ? -12 : 0;
    const yMax = bellMode === 'pdf' ? 0.50 : bellMode === 'logpdf' ? 0 : 1.04;

    const toX = (z: number) => padL + ((z - zMin) / (zMax - zMin)) * plotW;
    const toY = (v: number) => padT + plotH - ((clamp(v, yMin, yMax) - yMin) / (yMax - yMin)) * plotH;

    const evalNorm = (z: number) =>
      bellMode === 'pdf'
        ? normalPdf(z, 0, 1)
        : bellMode === 'logpdf'
          ? Math.log(Math.max(1e-12, normalPdf(z, 0, 1)))
          : normalCdf(z, 0, 1);

    const evalLog = (z: number) =>
      bellMode === 'pdf'
        ? logisticPdf(z, s)
        : bellMode === 'logpdf'
          ? logisticLogPdf(z, s)
          : logisticCdf(z, s);

    ctx.clearRect(0, 0, w, h);

    // Header label
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.fg, 0.9);
    const modeLabel =
      bellMode === 'pdf'
        ? 'Density Comparison p(z)'
        : bellMode === 'logpdf'
          ? 'Log-Density log p(z) — Quadratic vs. Linear Tails'
          : 'Cumulative Distribution F(z) — Sigmoid Twin';
    ctx.fillText(modeLabel, padL, 20);

    // Gridlines & Y labels
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.subtle, 0.9);
    const ySteps = bellMode === 'logpdf' ? 4 : 4;
    for (let i = 0; i <= ySteps; i++) {
      const val = yMin + (i / ySteps) * (yMax - yMin);
      const y = toY(val);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillText(bellMode === 'logpdf' ? val.toFixed(0) : val.toFixed(2), padL - 7, y + 4);
    }

    const s3Hl = activeHl === 'normal-quad-tail' || activeHl === 'logistic-lin-tail';
    const hlNorm = activeHl === 'normal-quad-tail';
    const hlLog = activeHl === 'logistic-lin-tail';

    // Shade right tail Z > probeZ in PDF mode
    if (bellMode === 'pdf') {
      ctx.fillStyle = rgba(T.amber, hlLog ? 0.36 : hlNorm ? 0.1 : 0.22);
      ctx.beginPath();
      ctx.moveTo(toX(probeZ), toY(0));
      for (let i = 0; i <= 60; i++) {
        const z = probeZ + (i / 60) * (zMax - probeZ);
        ctx.lineTo(toX(z), toY(logisticPdf(z, s)));
      }
      ctx.lineTo(toX(zMax), toY(0));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgba(T.blue, hlNorm ? 0.36 : hlLog ? 0.1 : 0.22);
      ctx.beginPath();
      ctx.moveTo(toX(probeZ), toY(0));
      for (let i = 0; i <= 60; i++) {
        const z = probeZ + (i / 60) * (zMax - probeZ);
        ctx.lineTo(toX(z), toY(normalPdf(z, 0, 1)));
      }
      ctx.lineTo(toX(zMax), toY(0));
      ctx.closePath();
      ctx.fill();
    }

    // Plot Normal curve (blue)
    ctx.save();
    if (s3Hl && !hlNorm) ctx.globalAlpha = 0.34;
    if (hlNorm) {
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const z = zMin + (i / 200) * (zMax - zMin);
        const px = toX(z);
        const py = toY(evalNorm(z));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, hlNorm ? 1 : 0.96);
    ctx.lineWidth = hlNorm ? 3.4 : 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const z = zMin + (i / 200) * (zMax - zMin);
      const px = toX(z);
      const py = toY(evalNorm(z));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Plot Logistic curve (amber)
    ctx.save();
    if (s3Hl && !hlLog) ctx.globalAlpha = 0.34;
    if (hlLog) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const z = zMin + (i / 200) * (zMax - zMin);
        const px = toX(z);
        const py = toY(evalLog(z));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlLog ? 1 : 0.96);
    ctx.lineWidth = hlLog ? 3.4 : 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const z = zMin + (i / 200) * (zMax - zMin);
      const px = toX(z);
      const py = toY(evalLog(z));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Tail probe line at +z
    const pzX = toX(probeZ);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = rgba(T.purple, 0.92);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(pzX, padT);
    ctx.lineTo(pzX, padT + plotH);
    ctx.stroke();
    ctx.restore();

    // Marker dots at probeZ
    const nVal = evalNorm(probeZ);
    const lVal = evalLog(probeZ);
    ctx.save();
    if (s3Hl && !hlNorm) ctx.globalAlpha = 0.35;
    if (hlNorm) {
      ctx.fillStyle = rgba(T.blue, 0.28);
      ctx.beginPath();
      ctx.arc(pzX, toY(nVal), 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.beginPath();
    ctx.arc(pzX, toY(nVal), hlNorm ? 5.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (s3Hl && !hlLog) ctx.globalAlpha = 0.35;
    if (hlLog) {
      ctx.fillStyle = rgba(T.amber, 0.28);
      ctx.beginPath();
      ctx.arc(pzX, toY(lVal), 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.beginPath();
    ctx.arc(pzX, toY(lVal), hlLog ? 5.5 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Axes & X labels
    ctx.strokeStyle = rgba(T.fg, 0.45);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    ctx.lineTo(w - padR, padT + plotH);
    ctx.stroke();

    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.subtle, 0.92);
    for (let z = -4; z <= 4; z++) {
      ctx.fillText(String(z), toX(z), padT + plotH + 17);
    }
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.fillText('standardized value z', padL + plotW / 2, h - 6);

    // Survival tail probabilities
    const normTail = Math.max(1e-12, 1 - normalCdf(probeZ, 0, 1));
    const logTail = logisticSurv(probeZ, s);
    const ratio = logTail / normTail;

    valZ.textContent = probeZ.toFixed(1);
    bellReadout.textContent = `Log / Norm tail = ${ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(2)}×`;

    const fmtTail = (v: number) => (v < 0.001 ? `${(v * 100).toFixed(4)}\\%` : `${(v * 100).toFixed(2)}\\%`);
    const scaleTex = matchSd ? '\\sqrt{3}/\\pi' : '1';
    const formulaTex =
      bellMode === 'logpdf'
        ? `\\log p_{\\mathcal{N}}(z) = \\hl{normal-quad-tail}{blue}{-\\tfrac{1}{2}z^2} + C \\quad\\text{vs.}\\quad \\log p_{\\mathrm{Log}}(z) \\sim \\hl{logistic-lin-tail}{amber}{-\\frac{|z|}{${scaleTex}}}`
        : bellMode === 'cdf'
          ? `F_{\\mathrm{Log}}(z) = \\frac{1}{1 + e^{-z/(${scaleTex})}}`
          : `\\text{Logistic scale } s = ${scaleTex} \\approx ${s.toFixed(3)} \\quad (${matchSd ? '\\mathrm{SD} = 1' : '\\mathrm{SD} \\approx 1.81'})`;

    bellEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Tail &gt; ${probeZ.toFixed(1)}</span>${renderInlineMath(`\\hl{normal-quad-tail}{blue}{\\mathbb{P}_{\\mathcal{N}}(Z > ${probeZ.toFixed(1)}) = \\mathbf{${fmtTail(normTail)}}} \\quad\\text{vs.}\\quad \\hl{logistic-lin-tail}{amber}{\\mathbb{P}_{\\mathrm{Log}}(Z > ${probeZ.toFixed(1)}) = \\mathbf{${fmtTail(logTail)}}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Shape</span>${renderInlineMath(formulaTex, false)}</div>`;
  }

  bellModeBtns.forEach((btn) =>
    btn.addEventListener('click', () => {
      const mode = btn.dataset.bellMode as 'pdf' | 'logpdf' | 'cdf' | undefined;
      if (!mode) return;
      bellMode = mode;
      bellModeBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.bellMode === mode ? 'true' : 'false'));
      drawBells();
    }),
  );

  bellMatchBtn.addEventListener('click', () => {
    matchSd = !matchSd;
    bellMatchBtn.setAttribute('aria-pressed', matchSd ? 'true' : 'false');
    bellMatchBtn.textContent = matchSd ? 'Match SD = 1' : 'Raw s = 1 (SD = 1.81)';
    drawBells();
  });

  slZ.addEventListener('input', () => {
    probeZ = parseFloat(slZ.value);
    drawBells();
  });

  function renderAll() {
    T = getThemeColors();
    syncBpSwatches();
    syncClkSwatches();
    syncBellSwatches();
    drawBinPois();
    drawClock();
    drawBells();
  }

  renderAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawBinPois();
    drawClock();
    drawBells();
  });
  const stopTheme = onThemeChange(() => renderAll());
  const stopResize = observeResize([bpCanvas, clkCanvas, bellCanvas], () => {
    drawBinPois();
    drawClock();
    drawBells();
  });

  return () => {
    offMathHl();
    stopTheme();
    stopResize();
  };
}
