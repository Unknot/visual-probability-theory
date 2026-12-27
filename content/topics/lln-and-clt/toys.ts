import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { createLogFactorialTable, normalPdf } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  type MathHighlightDef,
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
} from '../../../src/components/VizStage';

const LLN_N = 600;
const LLN_PATHS = 12;
const MIC_MAX_N = 80;

const LLN_CFG: Record<
  string,
  { name: string; mu: number; sd: number; yMin: number; yMax: number; hasMean: boolean; sample: () => number }
> = {
  coin: {
    name: 'Fair Coin',
    mu: 0.5,
    sd: 0.5,
    yMin: 0.0,
    yMax: 1.0,
    hasMean: true,
    sample: () => (Math.random() < 0.5 ? 1 : 0),
  },
  die: {
    name: 'Fair Die',
    mu: 3.5,
    sd: Math.sqrt(35 / 12),
    yMin: 1.0,
    yMax: 6.0,
    hasMean: true,
    sample: () => 1 + Math.floor(Math.random() * 6),
  },
  exp: {
    name: 'Exponential',
    mu: 1.0,
    sd: 1.0,
    yMin: 0.0,
    yMax: 2.8,
    hasMean: true,
    sample: () => -Math.log(Math.max(1e-12, Math.random())),
  },
  cauchy: {
    name: 'Cauchy',
    mu: 0.0,
    sd: Infinity,
    yMin: -12,
    yMax: 12,
    hasMean: false,
    sample: () => Math.tan(Math.PI * (Math.random() - 0.5)),
  },
};

const MIC_CFG: Record<string, { mu: number; sd: number; xMin: number; xMax: number; name: string }> = {
  coin: { mu: 0.5, sd: 0.5, xMin: 0.0, xMax: 1.0, name: 'Fair Coin (Bernoulli)' },
  die: { mu: 3.5, sd: Math.sqrt(35 / 12), xMin: 1.0, xMax: 6.0, name: 'Fair Die (Uniform 1–6)' },
  exp: { mu: 1.0, sd: 1.0, xMin: 0.0, xMax: 3.2, name: 'Exponential (Skewed)' },
};

const LOG_FACT = createLogFactorialTable(MIC_MAX_N);
const dieSumsCache: Float64Array[] = new Array(MIC_MAX_N + 1);
dieSumsCache[1] = Float64Array.from([1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6]);
for (let n = 2; n <= MIC_MAX_N; n++) {
  const prev = dieSumsCache[n - 1];
  const next = new Float64Array(prev.length + 5);
  for (let i = 0; i < prev.length; i++) {
    const v = prev[i] / 6;
    for (let f = 0; f < 6; f++) next[i + f] += v;
  }
  dieSumsCache[n] = next;
}

function exactBinomPmf(n: number, k: number): number {
  return Math.exp(LOG_FACT[n] - LOG_FACT[k] - LOG_FACT[n - k] - n * Math.LN2);
}

function exactExpMeanPdf(n: number, x: number): number {
  if (x <= 0) return 0;
  return Math.exp(n * Math.log(n) + (n - 1) * Math.log(x) - n * x - LOG_FACT[n - 1]);
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'A fair coin has no memory—the next 100 flips still average around 50/50, which dilutes the early streak from 1.00 down to about $\\frac{58}{108} \\approx 0.537$.',
  c: 'Because margin of error shrinks like $1/\\sqrt{n}$, cutting it in half requires $\\sqrt{n}$ to double—which means quadrupling $n$ from 100 to 400!',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'running-mean': {
    label: 'Running Sample Average',
    color: 'blue',
    tip: 'Dividing the cumulative sum by $n$ dilutes early streaks instead of canceling them; without a finite $\\mathbb{E}[|X|]$, single Cauchy jumps hijack it.',
  },
  'true-mean': {
    label: 'True Population Mean',
    color: 'amber',
    tip: 'The theoretical balance point $\\mu = \\mathbb{E}[X]$ that finite-mean averages approach as $n$ grows; Cauchy has no finite expectation, so paths never anchor.',
  },
  'se-funnel': {
    label: 'Standard Error Funnel',
    color: 'teal',
    tip: 'Typical averages stay inside $\\mu \\pm 2\\sigma/\\sqrt{n}$ about 95% of the time; infinite variance destroys this shrinking envelope completely.',
  },
  'zoom-window': {
    label: 'Microscope Zoom Scale',
    color: 'purple',
    tip: 'Dividing by the shrinking spread $\\sigma/\\sqrt{n}$ magnifies the narrow purple slice around $\\mu$ into a fixed frame so distribution shape stays visible.',
  },
  'normal-limit': {
    label: 'Standard Normal Limit',
    color: 'amber',
    tip: 'As $n$ grows, the standardized mean locks onto $\\mathcal{N}(0,1)$ regardless of whether the underlying draws began binary, uniform, or sharply skewed.',
  },
  'margin-error': {
    label: 'Margin of Error Curve',
    color: 'blue',
    tip: 'Because independent noise scales as $\\mathrm{SD}(\\sum X_i) = \\sigma\\sqrt{n}$, dividing by $n$ leaves error shrinking slowly like $1/\\sqrt{n}$.',
  },
  'four-x-cost': {
    label: 'Four-Times Sample Tax',
    color: 'teal',
    tip: 'The square root means cutting your error bar in half requires quadrupling independent observations; correlated samples shrink effective $n$ even further.',
  },
};

const LLN_HL_KEYS = new Set(['running-mean', 'true-mean', 'se-funnel']);
const MIC_HL_KEYS = new Set(['zoom-window', 'normal-limit']);
const TAX_HL_KEYS = new Set(['margin-error', 'four-x-cost']);

export function mountToys(root: HTMLElement): () => void {
  const reducedMotion = prefersReducedMotion();
  let T = getThemeColors();
  let activeHl: string | null = null;

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  let llnDist = 'coin';
  let llnPaths: Float64Array[] = [];
  let llnLimit = LLN_N;
  let llnLog = false;
  let llnAnim = false;

  const llnCanvas = q<HTMLCanvasElement>('#canvas-lln-paths');
  const llnReadout = q<HTMLElement>('#lln-readout');
  const llnAnimBtn = q<HTMLButtonElement>('#lln-anim-btn');
  const llnScaleBtn = q<HTMLButtonElement>('#lln-scale-btn');
  const llnPresetBtns = qa<HTMLButtonElement>('.lln-preset');

  let micDist = 'coin';
  let micN = 1;
  let micEqKey = '';
  let micPlaying = !reducedMotion;
  let micAccum = 0;
  let micHold = 0;

  const micCanvas = q<HTMLCanvasElement>('#canvas-microscope');
  const slMicN = q<HTMLInputElement>('#sl-mic-n');
  const valMicN = q<HTMLElement>('#val-mic-n');
  const micReadout = q<HTMLElement>('#mic-readout');
  const micEq = q<HTMLElement>('#mic-eq');
  const micPlayBtn = q<HTMLButtonElement>('#mic-play-btn');
  const micPresetBtns = qa<HTMLButtonElement>('.mic-preset');

  const taxCanvas = q<HTMLCanvasElement>('#canvas-sqrt-tax');
  const slTaxN = q<HTMLInputElement>('#sl-tax-n');
  const valTaxN = q<HTMLElement>('#val-tax-n');
  const taxReadout = q<HTMLElement>('#tax-readout');
  let taxN = 100;

  function syncSwatches() {
    const llnCol = llnDist === 'cauchy' ? T.crimson : T.blue;
    q('#sw-lln-hi').style.background = rgba(llnCol, 1);
    q('#sw-lln-bg').style.background = rgba(llnCol, 0.25);
    q('#sw-lln-band').style.background = rgba(T.teal, 0.26);
    q('#sw-lln-mu').style.borderColor = rgba(T.amber, 1);
    q('#sw-mic-dist').style.background = rgba(T.blue, 0.85);
    const swWin = q('#sw-mic-win');
    swWin.style.background = rgba(T.purple, 0.28);
    swWin.style.border = `1px solid ${rgba(T.purple, 0.85)}`;
    q('#sw-mic-norm').style.borderColor = rgba(T.amber, 1);
  }

  function genLLNPaths() {
    const cfg = LLN_CFG[llnDist];
    llnPaths = [];
    for (let p = 0; p < LLN_PATHS; p++) {
      const arr = new Float64Array(LLN_N);
      let sum = 0;
      for (let i = 0; i < LLN_N; i++) {
        sum += cfg.sample();
        arr[i] = sum / (i + 1);
      }
      llnPaths.push(arr);
    }
    syncSwatches();
  }

  function drawLLN() {
    const { ctx, w, h } = fitCanvas(llnCanvas, 295);
    const cfg = LLN_CFG[llnDist];
    const col = llnDist === 'cauchy' ? T.crimson : T.blue;
    const nShow = Math.max(1, Math.min(LLN_N, Math.floor(llnLimit)));
    const llnDim = activeHl !== null && LLN_HL_KEYS.has(activeHl);
    const hlMean = activeHl === 'running-mean';
    const hlMu = activeHl === 'true-mean';
    const hlFunnel = activeHl === 'se-funnel';

    const padL = 46;
    const padR = 16;
    const padT = 26;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const toX = (n: number) =>
      llnLog
        ? padL + (Math.log(n) / Math.log(LLN_N)) * plotW
        : padL + ((n - 1) / (LLN_N - 1)) * plotW;
    const toY = (y: number) => padT + plotH - ((y - cfg.yMin) / (cfg.yMax - cfg.yMin)) * plotH;

    ctx.clearRect(0, 0, w, h);

    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const val = cfg.yMin + (i / 4) * (cfg.yMax - cfg.yMin);
      const py = toY(val);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(llnDist === 'cauchy' ? val.toFixed(0) : val.toFixed(1), padL - 7, py);
    }

    const xTicks = llnLog ? [1, 3, 10, 30, 100, 300, 600] : [1, 100, 200, 300, 400, 500, 600];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const xt of xTicks) {
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(String(xt), toX(xt), padT + plotH + 7);
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    if (cfg.hasMean) {
      ctx.beginPath();
      for (let i = 1; i <= LLN_N; i += 2) {
        const se = cfg.sd / Math.sqrt(i);
        const x = toX(i);
        const y = toY(cfg.mu + 2 * se);
        if (i === 1) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = LLN_N; i >= 1; i -= 2) {
        ctx.lineTo(toX(i), toY(cfg.mu - 2 * (cfg.sd / Math.sqrt(i))));
      }
      ctx.closePath();
      ctx.fillStyle = rgba(T.teal, hlFunnel ? 0.28 : llnDim ? 0.06 : 0.14);
      ctx.fill();

      if (hlFunnel) {
        ctx.save();
        ctx.strokeStyle = rgba(T.teal, 0.26);
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        for (let i = 1; i <= LLN_N; i += 2) {
          const x = toX(i);
          const y = toY(cfg.mu + 2 * (cfg.sd / Math.sqrt(i)));
          if (i === 1) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.beginPath();
        for (let i = 1; i <= LLN_N; i += 2) {
          const x = toX(i);
          const y = toY(cfg.mu - 2 * (cfg.sd / Math.sqrt(i)));
          if (i === 1) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = rgba(T.teal, 0.96);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        for (let i = 1; i <= LLN_N; i += 2) {
          const x = toX(i);
          const y = toY(cfg.mu + 2 * (cfg.sd / Math.sqrt(i)));
          if (i === 1) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.beginPath();
        for (let i = 1; i <= LLN_N; i += 2) {
          const x = toX(i);
          const y = toY(cfg.mu - 2 * (cfg.sd / Math.sqrt(i)));
          if (i === 1) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.save();
    if (hlMu) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(padL, toY(cfg.mu));
      ctx.lineTo(padL + plotW, toY(cfg.mu));
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlMu ? 1 : llnDim ? 0.36 : 0.95);
    ctx.lineWidth = hlMu ? 2.8 : 1.9;
    ctx.beginPath();
    ctx.moveTo(padL, toY(cfg.mu));
    ctx.lineTo(padL + plotW, toY(cfg.mu));
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = 1.1;
    for (let p = 1; p < LLN_PATHS; p++) {
      const path = llnPaths[p];
      ctx.strokeStyle = rgba(col, llnDim ? (T.dark ? 0.1 : 0.08) : T.dark ? 0.28 : 0.24);
      ctx.beginPath();
      for (let i = 0; i < nShow; i++) {
        const px = toX(i + 1);
        const py = toY(path[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    const mainP = llnPaths[0];
    if (hlMean) {
      ctx.save();
      ctx.strokeStyle = rgba(col, T.dark ? 0.3 : 0.24);
      ctx.lineWidth = 7.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < nShow; i++) {
        const px = toX(i + 1);
        const py = toY(mainP[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(col, hlMean ? 1 : llnDim ? 0.35 : 0.98);
    ctx.lineWidth = hlMean ? 3.1 : 2.3;
    ctx.beginPath();
    for (let i = 0; i < nShow; i++) {
      const px = toX(i + 1);
      const py = toY(mainP[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const endX = toX(nShow);
    const endY = mainP[nShow - 1];
    const endPy = toY(endY);
    if (hlMean) {
      ctx.fillStyle = rgba(col, 0.26);
      ctx.beginPath();
      ctx.arc(endX, endPy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(col, hlMean ? 1 : llnDim ? 0.45 : 1);
    ctx.beginPath();
    ctx.arc(endX, endPy, hlMean ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = cfg.hasMean ? rgba(T.fg, 0.9) : rgba(T.crimson, 0.95);
    ctx.fillText(
      cfg.hasMean
        ? `${cfg.name}  (true μ = ${cfg.mu.toFixed(2)})`
        : 'Cauchy — No finite mean (LLN breaks!)',
      padL + 4,
      6,
    );

    if (cfg.hasMean) {
      const band = 2 * (cfg.sd / Math.sqrt(nShow));
      const inside = llnPaths.filter((p) => Math.abs(p[nShow - 1] - cfg.mu) <= band).length;
      llnReadout.textContent = `n=${nShow} | X̄=${endY.toFixed(3)} | ${inside}/12 in ±2SE`;
    } else {
      llnReadout.textContent = `n=${nShow} | X̄=${endY.toFixed(2)} (wild jumps!)`;
    }
  }

  llnPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      llnDist = btn.dataset.dist ?? 'coin';
      llnPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      genLLNPaths();
      llnLimit = LLN_N;
      llnAnim = false;
      llnAnimBtn.setAttribute('aria-pressed', 'false');
      llnAnimBtn.textContent = 'Replay';
      drawLLN();
    });
  });

  q('#lln-new-btn').addEventListener('click', () => {
    genLLNPaths();
    llnLimit = reducedMotion ? LLN_N : 2;
    llnAnim = !reducedMotion;
    llnAnimBtn.setAttribute('aria-pressed', llnAnim ? 'true' : 'false');
    llnAnimBtn.textContent = llnAnim ? 'Stop' : 'Replay';
    drawLLN();
  });

  llnAnimBtn.addEventListener('click', () => {
    if (llnAnim) {
      llnAnim = false;
      llnAnimBtn.setAttribute('aria-pressed', 'false');
      llnAnimBtn.textContent = 'Replay';
    } else {
      llnLimit = 2;
      llnAnim = true;
      llnAnimBtn.setAttribute('aria-pressed', 'true');
      llnAnimBtn.textContent = 'Stop';
    }
  });

  llnScaleBtn.addEventListener('click', () => {
    llnLog = !llnLog;
    llnScaleBtn.setAttribute('aria-pressed', llnLog ? 'true' : 'false');
    drawLLN();
  });

  function getMicCurve(dist: string, n: number) {
    const cfg = MIC_CFG[dist];
    const se = cfg.sd / Math.sqrt(n);
    if (dist === 'coin') {
      const pts: Array<{ x: number; z: number; yRaw: number; yZ: number }> = [];
      let maxP = 0;
      for (let k = 0; k <= n; k++) {
        const x = k / n;
        const p = exactBinomPmf(n, k);
        if (p > maxP) maxP = p;
        pts.push({ x, z: (x - cfg.mu) / se, yRaw: p, yZ: p * (cfg.sd * Math.sqrt(n)) });
      }
      return { discrete: true as const, pts, zPts: [] as Array<{ z: number; yZ: number }>, maxRaw: maxP, se };
    }
    if (dist === 'die') {
      const arr = dieSumsCache[n];
      const pts: Array<{ x: number; z: number; yRaw: number; yZ: number }> = [];
      let maxP = 0;
      for (let i = 0; i < arr.length; i++) {
        const x = (n + i) / n;
        const p = arr[i];
        if (p > maxP) maxP = p;
        pts.push({ x, z: (x - cfg.mu) / se, yRaw: p, yZ: p * (cfg.sd * Math.sqrt(n)) });
      }
      return { discrete: true as const, pts, zPts: [] as Array<{ z: number; yZ: number }>, maxRaw: maxP, se };
    }
    const pts: Array<{ x: number; z: number; yRaw: number; yZ: number }> = [];
    for (let i = 0; i <= 220; i++) {
      const x = (i / 220) * cfg.xMax;
      pts.push({ x, z: (x - cfg.mu) / se, yRaw: exactExpMeanPdf(n, x), yZ: 0 });
    }
    const zPts: Array<{ z: number; yZ: number }> = [];
    for (let i = 0; i <= 180; i++) {
      const z = -4 + (i / 180) * 8;
      const x = cfg.mu + z * se;
      zPts.push({ z, yZ: x > 0 ? exactExpMeanPdf(n, x) * se : 0 });
    }
    const maxRaw = Math.max(exactExpMeanPdf(n, Math.max(0.02, (n - 1) / n)), 1.0);
    return { discrete: false as const, pts, zPts, maxRaw, se };
  }

  function drawMicroscope() {
    const { ctx, w, h } = fitCanvas(micCanvas, 305);
    const cfg = MIC_CFG[micDist];
    const data = getMicCurve(micDist, micN);
    const se = data.se;
    const micDim = activeHl !== null && MIC_HL_KEYS.has(activeHl);
    const hlZoom = activeHl === 'zoom-window';
    const hlNorm = activeHl === 'normal-limit';
    const hlDistEcho = activeHl === 'running-mean';
    const hlMuEcho = activeHl === 'true-mean';

    ctx.clearRect(0, 0, w, h);

    const gap = 36;
    const padL = 16;
    const padR = 16;
    const padT = 36;
    const padB = 34;
    const panelW = (w - padL - padR - gap) / 2;
    const panelH = h - padT - padB;
    const lx0 = padL;
    const rx0 = padL + panelW + gap;
    const yBase = padT + panelH;

    const toLX = (x: number) => lx0 + ((x - cfg.xMin) / (cfg.xMax - cfg.xMin)) * panelW;
    const toRX = (z: number) => rx0 + ((z + 4) / 8) * panelW;
    const toRY = (y: number) => yBase - (y / 0.56) * panelH;

    ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Wide-Angle (LLN): Raw Mean X̄ₙ', lx0, 8);
    ctx.fillText(`√${micN}× Microscope (CLT): Zoomed Zₙ`, rx0, 8);

    const winL = Math.max(cfg.xMin, cfg.mu - 3 * se);
    const winR = Math.min(cfg.xMax, cfg.mu + 3 * se);
    const wx = toLX(winL);
    const ww = Math.max(3, toLX(winR) - toLX(winL));
    ctx.fillStyle = rgba(T.purple, hlZoom ? 0.27 : micDim ? 0.06 : 0.14);
    ctx.fillRect(wx, padT, ww, panelH);
    if (hlZoom) {
      ctx.save();
      ctx.strokeStyle = rgba(T.purple, 0.2);
      ctx.lineWidth = 6;
      ctx.strokeRect(wx, padT, ww, panelH);
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.purple, 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(wx + ww, padT);
      ctx.lineTo(rx0, padT);
      ctx.moveTo(wx + ww, yBase);
      ctx.lineTo(rx0, yBase);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = rgba(T.purple, hlZoom ? 1 : micDim ? 0.28 : 0.72);
    ctx.lineWidth = hlZoom ? 2.2 : 1.2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(wx, padT, ww, panelH);
    ctx.setLineDash([]);

    const distAlphaScale = micDim ? 0.42 : 1;
    if (data.discrete) {
      const bw = Math.max(1.5, Math.min(18, (panelW / (micDist === 'coin' ? micN + 1 : 5 * micN + 1)) * 0.8));
      if (hlDistEcho) {
        ctx.fillStyle = rgba(T.blue, 0.22);
        data.pts.forEach((pt) => {
          const barH = (pt.yRaw / data.maxRaw) * (panelH * 0.88);
          ctx.fillRect(toLX(pt.x) - bw / 2 - 2, yBase - barH - 2, bw + 4, barH + 2);
        });
      }
      ctx.fillStyle = rgba(T.blue, (hlDistEcho ? 0.96 : 0.86) * distAlphaScale);
      data.pts.forEach((pt) => {
        const barH = (pt.yRaw / data.maxRaw) * (panelH * 0.88);
        ctx.fillRect(toLX(pt.x) - bw / 2, yBase - barH, bw, barH);
      });
    } else {
      const cap = Math.max(3.6, data.maxRaw * 1.08);
      ctx.beginPath();
      ctx.moveTo(toLX(cfg.xMin), yBase);
      data.pts.forEach((pt) => {
        ctx.lineTo(toLX(pt.x), yBase - Math.min(panelH, (pt.yRaw / cap) * panelH * 0.92));
      });
      ctx.lineTo(toLX(cfg.xMax), yBase);
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, (hlDistEcho ? 0.34 : 0.22) * distAlphaScale);
      ctx.fill();
      if (hlDistEcho) {
        ctx.strokeStyle = rgba(T.blue, 0.28);
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.blue, (hlDistEcho ? 1 : 0.95) * distAlphaScale);
      ctx.lineWidth = hlDistEcho ? 3 : 2.1;
      ctx.stroke();
    }

    ctx.save();
    if (hlNorm || hlMuEcho) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(toLX(cfg.mu), padT);
      ctx.lineTo(toLX(cfg.mu), yBase);
      ctx.stroke();
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.amber, hlNorm || hlMuEcho ? 1 : micDim ? 0.38 : 0.95);
    ctx.lineWidth = hlNorm || hlMuEcho ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(toLX(cfg.mu), padT);
    ctx.lineTo(toLX(cfg.mu), yBase);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = rgba(T.purple, hlZoom ? 1 : micDim ? 0.35 : 0.88);
    ctx.font = hlZoom
      ? '700 15px system-ui, -apple-system, sans-serif'
      : '700 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔍→', lx0 + panelW + gap / 2, padT + panelH / 2);

    if (data.discrete) {
      const dz = 1 / (cfg.sd * Math.sqrt(micN));
      const bw = Math.max(2, Math.min(24, (dz / 8) * panelW * 0.84));
      ctx.fillStyle = rgba(T.blue, (hlDistEcho ? 0.88 : 0.72) * distAlphaScale);
      data.pts.forEach((pt) => {
        if (pt.z < -4.2 || pt.z > 4.2) return;
        const topY = Math.max(padT, toRY(pt.yZ));
        ctx.fillRect(toRX(pt.z) - bw / 2, topY, bw, yBase - topY);
      });
    } else {
      ctx.beginPath();
      ctx.moveTo(toRX(-4), yBase);
      data.zPts.forEach((pt) => ctx.lineTo(toRX(pt.z), Math.max(padT, toRY(pt.yZ))));
      ctx.lineTo(toRX(4), yBase);
      ctx.closePath();
      ctx.fillStyle = rgba(T.blue, (hlDistEcho ? 0.3 : 0.22) * distAlphaScale);
      ctx.fill();
      ctx.beginPath();
      data.zPts.forEach((pt, idx) => {
        const px = toRX(pt.z);
        const py = Math.max(padT, toRY(pt.yZ));
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = rgba(T.blue, (hlDistEcho ? 1 : 0.95) * distAlphaScale);
      ctx.lineWidth = hlDistEcho ? 2.8 : 2.2;
      ctx.stroke();
    }

    ctx.save();
    if (hlNorm) {
      ctx.strokeStyle = rgba(T.amber, 0.25);
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const z = -4 + (i / 160) * 8;
        const px = toRX(z);
        const py = toRY(normalPdf(z));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = rgba(T.amber, hlNorm ? 1 : micDim ? 0.38 : 0.96);
    ctx.lineWidth = hlNorm ? 3 : 2.1;
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const z = -4 + (i / 160) * 8;
      const px = toRX(z);
      const py = toRY(normalPdf(z));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = rgba(T.muted, 0.65);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(lx0, yBase);
    ctx.lineTo(lx0 + panelW, yBase);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx0, yBase);
    ctx.lineTo(rx0 + panelW, yBase);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [cfg.xMin, cfg.mu, cfg.xMax].forEach((xt) => {
      ctx.fillText(xt.toFixed(1), toLX(xt), yBase + 6);
    });
    [-4, -2, 0, 2, 4].forEach((zt) => {
      ctx.fillText(zt > 0 ? `+${zt}` : String(zt), toRX(zt), yBase + 6);
    });

    slMicN.value = String(micN);
    valMicN.textContent = `n = ${micN}`;
    micReadout.textContent = `SE = σ/√n = ${se.toFixed(3)}`;
    const nextEqKey = `${micDist}|${micN}`;
    if (nextEqKey !== micEqKey) {
      micEqKey = nextEqKey;
      const muStr = cfg.mu.toFixed(2);
      const seStr = se.toFixed(3);
      micEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Wide-Angle</span>${renderInlineMath(`\\hl{running-mean}{blue}{\\bar{X}_{${micN}}}`, false)} centered at ${renderInlineMath(`\\hl{true-mean}{amber}{\\mu = ${muStr}}`, false)}, spread ${renderInlineMath(`\\hl{se-funnel}{teal}{\\mathrm{SE} = \\sigma/\\sqrt{n} = \\mathbf{${seStr}}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">Microscope</span>${renderInlineMath(`\\displaystyle Z_{${micN}} = \\frac{\\bar{X}_{${micN}} - ${muStr}}{\\hl{zoom-window}{purple}{${seStr}}} \\longrightarrow \\hl{normal-limit}{amber}{\\mathcal{N}(0, 1)}`, false)}</div>`;
    }
  }

  micPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      micDist = btn.dataset.dist ?? 'coin';
      micPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawMicroscope();
    });
  });

  micPlayBtn.addEventListener('click', () => {
    micPlaying = !micPlaying;
    micPlayBtn.textContent = micPlaying ? 'Pause' : 'Play';
    micPlayBtn.setAttribute('aria-pressed', micPlaying ? 'true' : 'false');
  });

  slMicN.addEventListener('input', () => {
    micPlaying = false;
    micPlayBtn.textContent = 'Play';
    micPlayBtn.setAttribute('aria-pressed', 'false');
    micN = Number(slMicN.value);
    drawMicroscope();
  });

  function drawSqrtTax() {
    const { ctx, w, h } = fitCanvas(taxCanvas, 255);
    const padL = 50;
    const padR = 20;
    const padT = 24;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const nMin = 16;
    const nMax = 2000;
    const yMax = 0.55;
    const taxDim = activeHl !== null && TAX_HL_KEYS.has(activeHl);
    const hlMe = activeHl === 'margin-error';
    const hlFourX = activeHl === 'four-x-cost';

    const toX = (n: number) => padL + ((n - nMin) / (nMax - nMin)) * plotW;
    const toY = (y: number) => padT + plotH - (y / yMax) * plotH;

    ctx.clearRect(0, 0, w, h);

    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const yt of [0.1, 0.2, 0.3, 0.4, 0.5]) {
      const py = toY(yt);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + plotW, py);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(`±${yt.toFixed(1)}`, padL - 7, py);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const xt of [16, 400, 800, 1200, 1600, 2000]) {
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(String(xt), toX(xt), padT + plotH + 7);
    }

    ctx.beginPath();
    ctx.moveTo(toX(nMin), toY(0));
    for (let i = 0; i <= 260; i++) {
      const n = nMin + (i / 260) * (nMax - nMin);
      ctx.lineTo(toX(n), toY(2 / Math.sqrt(n)));
    }
    ctx.lineTo(toX(nMax), toY(0));
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, hlMe ? 0.23 : taxDim ? 0.06 : 0.12);
    ctx.fill();

    if (hlMe) {
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 260; i++) {
        const n = nMin + (i / 260) * (nMax - nMin);
        const px = toX(n);
        const py = toY(2 / Math.sqrt(n));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    for (let i = 0; i <= 260; i++) {
      const n = nMin + (i / 260) * (nMax - nMin);
      const px = toX(n);
      const py = toY(2 / Math.sqrt(n));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, hlMe ? 1 : taxDim ? 0.42 : 0.95);
    ctx.lineWidth = hlMe ? 3.2 : 2.4;
    ctx.stroke();

    const err1 = 2 / Math.sqrt(taxN);
    const n4 = taxN * 4;
    if (hlMe) {
      ctx.fillStyle = rgba(T.amber, 0.26);
      ctx.beginPath();
      ctx.arc(toX(taxN), toY(err1), 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlFourX ? 0.55 : 1);
    ctx.beginPath();
    ctx.arc(toX(taxN), toY(err1), hlMe ? 6.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `n=${taxN}: ±${err1.toFixed(3)}`,
      Math.min(padL + plotW - 130, toX(taxN) + 8),
      Math.max(padT + 14, toY(err1) - 16),
    );

    if (n4 <= nMax) {
      const err4 = 2 / Math.sqrt(n4);
      ctx.save();
      if (hlFourX) {
        ctx.strokeStyle = rgba(T.teal, 0.24);
        ctx.lineWidth = 7.5;
        ctx.beginPath();
        ctx.moveTo(toX(taxN), toY(err1));
        ctx.lineTo(toX(n4), toY(err1));
        ctx.lineTo(toX(n4), toY(err4));
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.teal, hlFourX ? 1 : taxDim ? 0.35 : 0.9);
      ctx.lineWidth = hlFourX ? 2.5 : 1.6;
      ctx.beginPath();
      ctx.moveTo(toX(taxN), toY(err1));
      ctx.lineTo(toX(n4), toY(err1));
      ctx.lineTo(toX(n4), toY(err4));
      ctx.stroke();
      ctx.restore();

      if (hlFourX) {
        ctx.fillStyle = rgba(T.teal, 0.26);
        ctx.beginPath();
        ctx.arc(toX(n4), toY(err4), 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.teal, hlFourX ? 1 : taxDim ? 0.38 : 1);
      ctx.beginPath();
      ctx.arc(toX(n4), toY(err4), hlFourX ? 6.8 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `4n=${n4}: ±${err4.toFixed(3)} (half!)`,
        Math.min(padL + plotW - 76, toX(n4)),
        Math.max(padT + 30, toY(err4) - 8),
      );
    } else if (hlFourX) {
      ctx.save();
      ctx.strokeStyle = rgba(T.teal, 0.26);
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(toX(taxN), toY(err1));
      ctx.lineTo(padL + plotW, toY(err1));
      ctx.stroke();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = rgba(T.teal, 0.96);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(toX(taxN), toY(err1));
      ctx.lineTo(padL + plotW, toY(err1));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`→ 4n = ${n4.toLocaleString()} (half!)`, padL + plotW - 4, toY(err1) - 6);
      ctx.restore();
    }

    valTaxN.textContent = `n = ${taxN}`;
    taxReadout.textContent =
      n4 <= nMax
        ? `±${err1.toFixed(3)}  →  4× data (n=${n4}): ±${(err1 / 2).toFixed(3)}`
        : `±${err1.toFixed(3)}  (4× data needs n=${n4.toLocaleString()})`;
  }

  slTaxN.addEventListener('input', () => {
    taxN = Number(slTaxN.value);
    drawSqrtTax();
  });
  qa<HTMLButtonElement>('.sq-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      taxN = Number(btn.dataset.n);
      slTaxN.value = String(taxN);
      drawSqrtTax();
    });
  });

  let lastTs: number | null = null;
  let rafId = 0;
  let disposed = false;

  function frame(ts: number) {
    if (disposed) return;
    if (lastTs === null) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (llnAnim) {
      llnLimit += 190 * dt;
      if (llnLimit >= LLN_N) {
        llnLimit = LLN_N;
        llnAnim = false;
        llnAnimBtn.setAttribute('aria-pressed', 'false');
        llnAnimBtn.textContent = 'Replay';
      }
      drawLLN();
    }

    if (micPlaying) {
      if (micHold > 0) {
        micHold -= dt;
        if (micHold <= 0 && micN >= MIC_MAX_N) {
          micN = 1;
        }
      } else {
        const rate = micN < 6 ? 2.2 : micN < 20 ? 6.5 : 16;
        micAccum += rate * dt;
        if (micAccum >= 1) {
          const step = Math.floor(micAccum);
          micAccum -= step;
          micN = Math.min(MIC_MAX_N, micN + step);
          if (micN >= MIC_MAX_N) micHold = 1.8;
          drawMicroscope();
        }
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  syncSwatches();
  genLLNPaths();
  drawLLN();
  drawMicroscope();
  drawSqrtTax();
  micPlayBtn.textContent = micPlaying ? 'Pause' : 'Play';
  micPlayBtn.setAttribute('aria-pressed', micPlaying ? 'true' : 'false');

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawLLN();
    drawMicroscope();
    drawSqrtTax();
  });
  const offResize = observeResize([llnCanvas, micCanvas, taxCanvas], () => {
    drawLLN();
    drawMicroscope();
    drawSqrtTax();
  });

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawLLN();
    drawMicroscope();
    drawSqrtTax();
  });

  rafId = requestAnimationFrame(frame);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    offMathHl();
    offTheme();
    offResize();
  };
}
