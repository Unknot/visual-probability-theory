import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, normalCdf, normalPdf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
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
  const padX = 7;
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

function posMod(i: number, n: number): number {
  return ((i % n) + n) % n;
}

function arcsinePdf(u: number): number {
  const cu = clamp(u, 0.004, 0.996);
  return 1 / (Math.PI * Math.sqrt(cu * (1 - cu)));
}

function arcsineCdf(u: number): number {
  return (2 / Math.PI) * Math.asin(Math.sqrt(clamp(u, 0, 1)));
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'bm-q1':
    'Independent coin-flip steps add variance linearly: $4N$ steps have $4\\times$ the variance, so the standard deviation grows by $\\sqrt{4} = 2$. Dividing by $\\sqrt{N}$ (doubling the divisor when $N$ quadruples) keeps $\\mathrm{Var}(W_1) = 1$.',
  'bm-q2':
    'A typical Brownian increment scales as $|\\Delta W_i| \\sim N^{-1/2}$, so the polygonal length $\\sum |\\Delta W_i|$ grows like $\\sqrt{2N/\\pi} \\to \\infty$. Squaring cancels the square root: $\\mathbb{E}[(\\Delta W_i)^2] = \\Delta t$, locking $[W]_t^{(N)} \\to t$.',
  'bm-q3':
    'Lévy’s Arcsine density $f_L(u) = 1/(\\pi\\sqrt{u(1-u)})$ is strongly U-shaped, peaking at $0$ and $1$ and dipping lowest at $0.5$. Roughly $41.0\\%$ of paths spend less than $10\\%$ or more than $90\\%$ of the time above zero, versus just $12.8\\%$ near $50/50$.',
};

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'diffusive-scale': {
    label: 'Diffusive Scaling Factor',
    color: 'amber',
    tip: 'Independent flips add variance linearly, so dividing by $\\sqrt{N}$ keeps the $\\pm\\sqrt{t}$ funnel balanced; dividing by $N$ collapses paths to zero.',
  },
  'gaussian-increment': {
    label: 'Gaussian Step Increment',
    color: 'purple',
    tip: 'Finite step variance forces each window increment onto $\\mathcal{N}(0, \\Delta t)$, locking the $t = 1$ cross-section onto the standard normal curve.',
  },
  'total-variation': {
    label: 'Polygonal Path Length',
    color: 'amber',
    tip: 'Each increment has size $|\\Delta W_i| \\sim N^{-1/2}$, so summing $N$ lengths diverges like $\\sqrt{2N/\\pi} \\to \\infty$ and breaks classical differentiability.',
  },
  'quadratic-variation': {
    label: 'Quadratic Variation Sum',
    color: 'teal',
    tip: 'Squaring cancels the $\\sqrt{N}$ roughness because $\\mathbb{E}[(\\Delta W_i)^2] = \\Delta t$, locking this sum onto $t$ and powering Itô’s $(dW_t)^2 = dt$.',
  },
  'mirror-doubling': {
    label: 'Reflection Mirror Factor',
    color: 'amber',
    tip: 'Every path hitting $b$ and ending below has an equally likely mirror twin reflected across $y = b$, exactly doubling the tail probability.',
  },
  'barrier-zscore': {
    label: 'Scaled Barrier Distance',
    color: 'crimson',
    tip: 'Dividing barrier $b$ by the diffusive spread $\\sqrt{t}$ measures height in standard deviations; higher $b$ or shorter $t$ rapidly crushes hitting odds.',
  },
  'arcsine-density': {
    label: 'Arcsine U-Shaped Density',
    color: 'purple',
    tip: 'The singularities at $u = 0$ and $u = 1$ make 50/50 splits least likely, and this scale-invariant shape never changes with $t$.',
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
  // Stage 01 — Donsker Zoom-Out: Delta x = sqrt(Delta t)
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-bm-donsker');
  const bm1NBtns = qa<HTMLButtonElement>('.bm1-n');
  const bm1ScaleBtns = qa<HTMLButtonElement>('.bm1-scale');
  const btnBm1Play = q<HTMLButtonElement>('#btn-bm1-play');
  const btnBm1Reseed = q<HTMLButtonElement>('#btn-bm1-reseed');
  const slBm1N = q<HTMLInputElement>('#sl-bm1-n');
  const slBm1Paths = q<HTMLInputElement>('#sl-bm1-paths');
  const valBm1N = q<HTMLElement>('#val-bm1-n');
  const valBm1Paths = q<HTMLElement>('#val-bm1-paths');
  const bm1Readout = q<HTMLElement>('#bm1-readout');
  const bm1Eq = q<HTMLElement>('#bm1-eq');

  const N_LEVELS = [10, 40, 200, 1000] as const;
  const MAX_FINE = 1000;
  const ENSEMBLE_VIS = 60;
  const HIST_POOL = 400;

  const s1State = {
    nIdx: 0,
    alpha: 0.5,
    numPaths: 24,
    seed: 4201,
    playing: false,
  };

  let s1FineSums: Int16Array[] = [];
  let s1HistEndpoints: Float64Array = new Float64Array(HIST_POOL);
  let s1RafId: number | null = null;
  let s1PlayAcc = 0;
  let s1LastTick = 0;

  function generateS1Data() {
    const rng = createSeededRng(s1State.seed);
    s1FineSums = [];
    for (let p = 0; p < ENSEMBLE_VIS; p++) {
      const cum = new Int16Array(MAX_FINE + 1);
      let acc = 0;
      for (let k = 1; k <= MAX_FINE; k++) {
        acc += rng() < 0.5 ? -1 : 1;
        cum[k] = acc;
      }
      s1FineSums.push(cum);
    }
    // Larger pool for crisp marginal histogram at t=1 (for current N & alpha)
    regenerateS1Endpoints();
  }

  function regenerateS1Endpoints() {
    const N = N_LEVELS[s1State.nIdx];
    const alpha = s1State.alpha;
    const rng = createSeededRng(s1State.seed + 7717 + N * 3);
    const scale = Math.pow(N, -alpha);
    const out = new Float64Array(HIST_POOL);
    for (let m = 0; m < HIST_POOL; m++) {
      let s = 0;
      for (let k = 0; k < N; k++) s += rng() < 0.5 ? -1 : 1;
      out[m] = s * scale;
    }
    s1HistEndpoints = out;
  }

  function getPathPoints(cum: Int16Array, N: number, alpha: number): Array<[number, number]> {
    // Coarsen the same 1000-flip pollen path into N equal time blocks.
    // Multiply by N^(0.5 - alpha) * (1/sqrt(1000)) so endpoint variance is N^(1 - 2*alpha):
    //   alpha=0.5 -> Var=1 (exact invariant endpoint!), alpha=1.0 -> Var=1/N, alpha=0.3 -> Var=N^0.4
    const factor = Math.pow(N, 0.5 - alpha) / Math.sqrt(MAX_FINE);
    const pts: Array<[number, number]> = [[0, 0]];
    for (let j = 1; j <= N; j++) {
      const idx = Math.round((j * MAX_FINE) / N);
      pts.push([j / N, cum[idx] * factor]);
    }
    return pts;
  }

  function stopS1Play() {
    s1State.playing = false;
    if (s1RafId !== null) {
      window.cancelAnimationFrame(s1RafId);
      s1RafId = null;
    }
    btnBm1Play.setAttribute('aria-pressed', 'false');
    btnBm1Play.textContent = 'Play';
  }

  function tickS1(now: number) {
    if (!s1State.playing) return;
    const dt = Math.max(0, Math.min(0.1, (now - s1LastTick) / 1000));
    s1LastTick = now;
    s1PlayAcc += dt;
    if (s1PlayAcc >= 0.95) {
      s1PlayAcc = 0;
      s1State.nIdx = posMod(s1State.nIdx + 1, N_LEVELS.length);
      slBm1N.value = String(s1State.nIdx);
      syncS1Buttons();
      regenerateS1Endpoints();
      drawDonsker();
      if (s1State.nIdx === N_LEVELS.length - 1) {
        stopS1Play();
        return;
      }
    }
    s1RafId = window.requestAnimationFrame(tickS1);
  }

  function syncS1Buttons() {
    const N = N_LEVELS[s1State.nIdx];
    bm1NBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.n) === N ? 'true' : 'false'));
    bm1ScaleBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.alpha) - s1State.alpha) < 1e-4 ? 'true' : 'false'),
    );
  }

  function drawDonsker() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const N = N_LEVELS[s1State.nIdx];
    const alpha = s1State.alpha;
    const nPaths = s1State.numPaths;
    const theoSd = Math.pow(N, 0.5 - alpha);
    const ySpan = 3.15;

    const padL = 42;
    const padR = 16;
    const gap = stacked ? 42 : 24;
    const lBox = stacked
      ? { x: padL, y: 30, w: w - padL - padR, h: 262 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.69), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 206 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel frame
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const scaleTag = alpha === 0.5 ? 'Δx = √Δt' : alpha === 1.0 ? 'Δx = Δt (collapses)' : 'Δx = Δt⁰·³ (explodes)';
    ctx.fillText(`Pollen Trajectories (N = ${N}, ${scaleTag})`, lBox.x, lBox.y - 10);

    const toLX = (t: number) => lBox.x + t * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h / 2 - (y / ySpan) * (lBox.h * 0.46);

    // Subtle grid & zero line
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    for (const yv of [-2, -1, 1, 2]) {
      ctx.beginPath();
      ctx.moveTo(lBox.x, toLY(yv));
      ctx.lineTo(lBox.x + lBox.w, toLY(yv));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const hlEnv = activeHl === 'diffusive-scale';
    const hlGauss = activeHl === 'gaussian-increment';

    // Diffusive +/- sqrt(t) and +/- 2 sqrt(t) envelopes (reference Brownian funnel)
    const drawEnv = (mult: number, col: RGB, alphaEnv: number, spotlight = false) => {
      if (spotlight) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(col, 0.24);
        ctx.lineWidth = 7.5;
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          for (let k = 0; k <= 80; k++) {
            const t = k / 80;
            const px = toLX(t);
            const py = toLY(sgn * mult * Math.sqrt(t));
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = rgba(col, alphaEnv);
      ctx.lineWidth = spotlight ? 2.8 : mult === 1 ? 1.8 : 1.5;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        for (let k = 0; k <= 80; k++) {
          const t = k / 80;
          const px = toLX(t);
          const py = toLY(sgn * mult * Math.sqrt(t));
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    };
    drawEnv(2, T.crimson, hlEnv || hlGauss ? 0.36 : 0.72, false);
    drawEnv(1, T.amber, hlGauss ? 0.38 : hlEnv ? 1 : 0.9, hlEnv);

    // Background pollen ensemble
    const useStair = N <= 40;
    for (let p = 1; p < nPaths; p++) {
      const pts = getPathPoints(s1FineSums[p], N, alpha);
      ctx.strokeStyle = rgba(T.blue, hlEnv || hlGauss ? 0.13 : 0.25);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(toLX(pts[0][0]), toLY(pts[0][1]));
      for (let i = 1; i < pts.length; i++) {
        if (useStair) ctx.lineTo(toLX(pts[i][0]), toLY(pts[i - 1][1]));
        ctx.lineTo(toLX(pts[i][0]), toLY(pts[i][1]));
      }
      ctx.stroke();
    }

    // Hero pollen trajectory
    const heroPts = getPathPoints(s1FineSums[0], N, alpha);
    ctx.strokeStyle = rgba(T.teal, hlEnv || hlGauss ? 0.46 : 0.98);
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(toLX(heroPts[0][0]), toLY(heroPts[0][1]));
    for (let i = 1; i < heroPts.length; i++) {
      if (useStair) ctx.lineTo(toLX(heroPts[i][0]), toLY(heroPts[i - 1][1]));
      ctx.lineTo(toLX(heroPts[i][0]), toLY(heroPts[i][1]));
    }
    ctx.stroke();

    // Staircase step vertices for coarse N
    if (N <= 40) {
      ctx.fillStyle = rgba(T.teal, hlEnv || hlGauss ? 0.48 : 1);
      for (let i = 0; i < heroPts.length; i++) {
        ctx.beginPath();
        ctx.arc(toLX(heroPts[i][0]), toLY(heroPts[i][1]), N === 10 ? 3.2 : 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Endpoint dot at t=1
    const lastHero = heroPts[heroPts.length - 1];
    ctx.fillStyle = rgba(T.teal, hlEnv || hlGauss ? 0.52 : 1);
    ctx.beginPath();
    ctx.arc(toLX(1), toLY(lastHero[1]), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.bg, 1);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();

    // Envelope labels on left panel edge
    ctx.font = hlEnv ? '700 11px system-ui, -apple-system, sans-serif' : '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.amber, hlGauss ? 0.45 : hlEnv ? 1 : 0.98);
    ctx.fillText('+√t', lBox.x + lBox.w - 4, toLY(1) - 4);
    ctx.fillText('-√t', lBox.x + lBox.w - 4, toLY(-1) + 11);
    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.crimson, hlEnv || hlGauss ? 0.42 : 0.92);
    ctx.fillText('+2√t', lBox.x + lBox.w - 4, toLY(2) - 4);
    ctx.fillText('-2√t', lBox.x + lBox.w - 4, toLY(-2) + 11);

    // Axis ticks for left panel
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [-2, -1, 0, 1, 2]) ctx.fillText(`${yv}`, lBox.x - 6, toLY(yv) + 4);
    ctx.textAlign = 'center';
    for (const tv of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(tv === 0 ? '0' : tv.toFixed(tv === 1 ? 0 : 2), toLX(tv), lBox.y + lBox.h + 15);
    ctx.fillText('time t', lBox.x + lBox.w / 2, lBox.y + lBox.h + 27);

    // Right panel: marginal cross-section at t = 1
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = hlGauss ? rgba(T.purple, 0.9) : rgba(T.border, 0.9);
    ctx.lineWidth = hlGauss ? 1.8 : 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Marginal at t = 1 (${HIST_POOL} walks)`, rBox.x, rBox.y - 10);

    // Empirical stats from pool
    let mean = 0;
    let in1 = 0;
    for (let i = 0; i < HIST_POOL; i++) {
      mean += s1HistEndpoints[i];
      if (Math.abs(s1HistEndpoints[i]) <= 1) in1++;
    }
    mean /= HIST_POOL;
    let vSum = 0;
    for (let i = 0; i < HIST_POOL; i++) vSum += (s1HistEndpoints[i] - mean) ** 2;
    const empSd = Math.sqrt(vSum / (HIST_POOL - 1));
    const empIn1 = in1 / HIST_POOL;

    const nBins = 21;
    const binW = (2 * ySpan) / nBins;
    const bins = new Array(nBins).fill(0);
    for (let i = 0; i < HIST_POOL; i++) {
      const bi = Math.floor((s1HistEndpoints[i] + ySpan) / binW);
      if (bi >= 0 && bi < nBins) bins[bi]++;
    }
    const maxDens = Math.max(
      0.5,
      ...bins.map((c) => c / (HIST_POOL * binW)),
    );
    const scaleDens = Math.min(maxDens, 1.35);

    if (!stacked) {
      // Horizontal histogram aligned vertically with y-axis of left panel!
      const toRY = (y: number) => rBox.y + rBox.h / 2 - (y / ySpan) * (rBox.h * 0.46);
      const toDensX = (d: number) => rBox.x + clamp(d / scaleDens, 0, 1) * (rBox.w - 14);

      for (let i = 0; i < nBins; i++) {
        const yLo = -ySpan + i * binW;
        const yHi = yLo + binW;
        const d = bins[i] / (HIST_POOL * binW);
        const pyTop = toRY(yHi);
        const pyBot = toRY(yLo);
        ctx.fillStyle = rgba(T.teal, hlEnv ? 0.2 : hlGauss ? 0.24 : 0.36);
        ctx.fillRect(rBox.x + 1, pyTop + 0.5, Math.max(0, toDensX(d) - rBox.x - 1), Math.max(1, pyBot - pyTop - 1));
        ctx.strokeStyle = rgba(T.teal, hlEnv ? 0.36 : hlGauss ? 0.44 : 0.72);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(rBox.x + 1, pyTop + 0.5, Math.max(0, toDensX(d) - rBox.x - 1), Math.max(1, pyBot - pyTop - 1));
      }

      // Standard Normal N(0, 1) overlay
      if (hlGauss) {
        ctx.strokeStyle = rgba(T.purple, 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let k = 0; k <= 100; k++) {
          const y = -ySpan + (k / 100) * (2 * ySpan);
          const px = toDensX(normalPdf(y, 0, 1));
          const py = toRY(y);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.purple, hlEnv ? 0.45 : hlGauss ? 1 : 0.96);
      ctx.lineWidth = hlGauss ? 3.2 : 2.2;
      ctx.beginPath();
      for (let k = 0; k <= 100; k++) {
        const y = -ySpan + (k / 100) * (2 * ySpan);
        const px = toDensX(normalPdf(y, 0, 1));
        const py = toRY(y);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('density', rBox.x + rBox.w / 2, rBox.y + rBox.h + 15);
    } else {
      // Stacked mobile layout: classic upright histogram
      const toHX = (y: number) => rBox.x + ((y + ySpan) / (2 * ySpan)) * rBox.w;
      const baseH = rBox.y + rBox.h - 22;
      const plotH = rBox.h - 42;
      const toHY = (d: number) => baseH - clamp(d / scaleDens, 0, 1) * plotH;
      for (let i = 0; i < nBins; i++) {
        const xLo = -ySpan + i * binW;
        const xHi = xLo + binW;
        const d = bins[i] / (HIST_POOL * binW);
        ctx.fillStyle = rgba(T.teal, hlEnv ? 0.2 : hlGauss ? 0.24 : 0.36);
        ctx.fillRect(toHX(xLo) + 0.5, toHY(d), Math.max(1, toHX(xHi) - toHX(xLo) - 1), baseH - toHY(d));
      }
      if (hlGauss) {
        ctx.strokeStyle = rgba(T.purple, 0.26);
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        for (let k = 0; k <= 100; k++) {
          const y = -ySpan + (k / 100) * (2 * ySpan);
          const px = toHX(y);
          const py = toHY(normalPdf(y, 0, 1));
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.purple, hlEnv ? 0.45 : hlGauss ? 1 : 0.96);
      ctx.lineWidth = hlGauss ? 3.1 : 2.1;
      ctx.beginPath();
      for (let k = 0; k <= 100; k++) {
        const y = -ySpan + (k / 100) * (2 * ySpan);
        const px = toHX(y);
        const py = toHY(normalPdf(y, 0, 1));
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.font = '11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (const xv of [-2, 0, 2]) ctx.fillText(`${xv}`, toHX(xv), baseH + 14);
    }

    drawTextPill(
      ctx,
      [
        { text: `SD = ${empSd.toFixed(2)} (theo ${theoSd.toFixed(2)})`, color: rgba(T.fg, 0.95) },
        { text: `|W₁|≤1: ${(empIn1 * 100).toFixed(0)}% (N: 68%)`, color: rgba(T.purple, 0.95) },
      ],
      rBox.x + rBox.w - 6,
      rBox.y + 6,
      rgba(T.bg, 0.88),
      'right',
    );

    valBm1N.textContent = `N = ${N}`;
    valBm1Paths.textContent = `${nPaths} paths`;
    const dt = 1 / N;
    const dx = Math.pow(dt, alpha);
    bm1Readout.textContent = `N=${N} · Δt=${dt.toFixed(4)} · Δx=${dx.toFixed(3)} · emp SD(W₁)=${empSd.toFixed(3)} · theo SD=${theoSd.toFixed(3)} · P(|W₁|≤1)=${empIn1.toFixed(3)}`;
    bm1Eq.innerHTML = `<span>${
      alpha === 0.5
        ? `Donsker limit: ${renderInlineMath(`\\Delta t = 1/${N},\\; \\Delta x = \\hl{diffusive-scale}{amber}{1/\\sqrt{${N}}} = ${dx.toFixed(3)},\\; W_1 \\sim \\hl{gaussian-increment}{purple}{\\mathcal{N}(0, 1)}`)}`
        : alpha === 1.0
          ? `Collapsed scale: ${renderInlineMath(`\\Delta x = \\hl{diffusive-scale}{amber}{1/${N}} \\Rightarrow \\mathrm{SD}(W_1) = 1/\\sqrt{${N}} = ${theoSd.toFixed(3)} \\to 0`)}`
          : `Exploding scale: ${renderInlineMath(`\\Delta x = \\hl{diffusive-scale}{amber}{${N}^{-0.3}} \\Rightarrow \\mathrm{SD}(W_1) = ${N}^{0.2} = ${theoSd.toFixed(2)} \\to \\infty`)}`
    }</span>`;
  }

  bm1NBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Play();
      const targetN = Number(btn.dataset.n);
      const idx = N_LEVELS.indexOf(targetN as (typeof N_LEVELS)[number]);
      if (idx >= 0) {
        s1State.nIdx = idx;
        slBm1N.value = String(idx);
        syncS1Buttons();
        regenerateS1Endpoints();
        drawDonsker();
      }
    });
  });

  bm1ScaleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Play();
      s1State.alpha = Number(btn.dataset.alpha);
      syncS1Buttons();
      regenerateS1Endpoints();
      drawDonsker();
    });
  });

  slBm1N.addEventListener('input', () => {
    stopS1Play();
    s1State.nIdx = Number(slBm1N.value);
    syncS1Buttons();
    regenerateS1Endpoints();
    drawDonsker();
  });

  slBm1Paths.addEventListener('input', () => {
    s1State.numPaths = Number(slBm1Paths.value);
    drawDonsker();
  });

  btnBm1Play.addEventListener('click', () => {
    if (s1State.playing) {
      stopS1Play();
      return;
    }
    if (prefersReducedMotion()) {
      s1State.nIdx = N_LEVELS.length - 1;
      slBm1N.value = String(s1State.nIdx);
      syncS1Buttons();
      regenerateS1Endpoints();
      drawDonsker();
      return;
    }
    if (s1State.nIdx === N_LEVELS.length - 1) s1State.nIdx = 0;
    slBm1N.value = String(s1State.nIdx);
    syncS1Buttons();
    regenerateS1Endpoints();
    drawDonsker();
    s1State.playing = true;
    s1PlayAcc = 0;
    s1LastTick = performance.now();
    btnBm1Play.setAttribute('aria-pressed', 'true');
    btnBm1Play.textContent = 'Pause';
    s1RafId = window.requestAnimationFrame(tickS1);
  });

  btnBm1Reseed.addEventListener('click', () => {
    stopS1Play();
    s1State.seed += 137;
    generateS1Data();
    drawDonsker();
  });

  generateS1Data();

  // =========================================================================
  // Stage 02 — Quadratic Variation [W]_t = t & Nowhere-Differentiability
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-bm-qv');
  const bm2NBtns = qa<HTMLButtonElement>('.bm2-n');
  const bm2ZoomBtns = qa<HTMLButtonElement>('.bm2-zoom');
  const btnBm2Reseed = q<HTMLButtonElement>('#btn-bm2-reseed');
  const slBm2N = q<HTMLInputElement>('#sl-bm2-n');
  const slBm2Zoom = q<HTMLInputElement>('#sl-bm2-zoom');
  const valBm2N = q<HTMLElement>('#val-bm2-n');
  const valBm2Zoom = q<HTMLElement>('#val-bm2-zoom');
  const bm2Readout = q<HTMLElement>('#bm2-readout');
  const bm2Eq = q<HTMLElement>('#bm2-eq');

  const QV_N = [16, 64, 256, 1024, 4096] as const;
  const ZOOM_LEVELS = [1, 4, 16, 64] as const;
  const QV_FINE = 4096;

  const s2State = {
    nIdx: 2,
    zoomIdx: 0,
    seed: 9103,
  };

  let s2FinePath: Float64Array = new Float64Array(QV_FINE + 1);
  let s2TvArr: number[] = [];
  let s2QvArr: number[] = [];

  function generateS2Path() {
    const rng = createSeededRng(s2State.seed);
    const sd = 1 / Math.sqrt(QV_FINE);
    const path = new Float64Array(QV_FINE + 1);
    let acc = 0;
    for (let i = 1; i <= QV_FINE; i++) {
      acc += sd * standardNormalSample(rng);
      path[i] = acc;
    }
    s2FinePath = path;
    s2TvArr = [];
    s2QvArr = [];
    for (const N of QV_N) {
      const step = QV_FINE / N;
      let tv = 0;
      let qv = 0;
      for (let i = 0; i < N; i++) {
        const dw = path[(i + 1) * step] - path[i * step];
        tv += Math.abs(dw);
        qv += dw * dw;
      }
      s2TvArr.push(tv);
      s2QvArr.push(qv);
    }
  }

  function syncS2Buttons() {
    bm2NBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.idx) === s2State.nIdx ? 'true' : 'false'));
    bm2ZoomBtns.forEach((b) =>
      b.setAttribute('aria-pressed', Number(b.dataset.zoom) === ZOOM_LEVELS[s2State.zoomIdx] ? 'true' : 'false'),
    );
  }

  function drawQv() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 570 : 350;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const N = QV_N[s2State.nIdx];
    const zoom = ZOOM_LEVELS[s2State.zoomIdx];
    const step = QV_FINE / N;

    const padL = 42;
    const padR = 16;
    const gap = stacked ? 42 : 38;
    const lBox = stacked
      ? { x: padL, y: 30, w: w - padL - padR, h: 248 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.54), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: zoomable Brownian segment around t0 = 0.5
    const t0 = 0.5;
    const halfT = 0.5 / zoom;
    const tLo = t0 - halfT;
    const tHi = t0 + halfT;
    const iLo = Math.max(0, Math.floor(tLo * QV_FINE));
    const iHi = Math.min(QV_FINE, Math.ceil(tHi * QV_FINE));
    const yCenter = zoom === 1 ? 0 : s2FinePath[Math.round(t0 * QV_FINE)];
    // Diffusive vertical auto-scaling by sqrt(zoom) keeps fractal roughness visually constant!
    const yHalf = Math.max(0.05, 1.35 / Math.sqrt(zoom));

    // Check actual data inside window to avoid wild clipping
    let maxDev = yHalf * 0.65;
    for (let i = iLo; i <= iHi; i++) {
      maxDev = Math.max(maxDev, Math.abs(s2FinePath[i] - yCenter));
    }
    const ySpan = Math.max(yHalf, maxDev * 1.15);

    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Brownian Path (${zoom}× zoom at t₀ = 0.5)`, lBox.x, lBox.y - 10);

    const toLX = (t: number) => lBox.x + ((t - tLo) / (tHi - tLo)) * lBox.w;
    const toLY = (y: number) => lBox.y + lBox.h / 2 - ((y - yCenter) / ySpan) * (lBox.h * 0.45);

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    // Baseline through yCenter
    ctx.strokeStyle = rgba(T.border, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(yCenter));
    ctx.lineTo(lBox.x + lBox.w, toLY(yCenter));
    ctx.stroke();

    // Faint ultra-fine reference path
    ctx.strokeStyle = rgba(T.blue, 0.36);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    const drawStride = zoom === 1 ? 2 : 1;
    for (let i = iLo; i <= iHi; i += drawStride) {
      const px = toLX(i / QV_FINE);
      const py = toLY(s2FinePath[i]);
      if (i === iLo) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Bold polygonal partition secants at current N
    const hlTv = activeHl === 'total-variation';
    const hlQv = activeHl === 'quadratic-variation';
    const pStart = Math.max(0, Math.floor(iLo / step) * step);
    const pEnd = Math.min(QV_FINE, Math.ceil(iHi / step) * step);
    if (hlQv) {
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let i = pStart; i <= pEnd; i += step) {
        const px = toLX(i / QV_FINE);
        const py = toLY(s2FinePath[i]);
        if (i === pStart) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlTv ? 0.42 : hlQv ? 1 : 0.96);
    ctx.lineWidth = hlQv ? 2.6 : 2.0;
    ctx.beginPath();
    for (let i = pStart; i <= pEnd; i += step) {
      const px = toLX(i / QV_FINE);
      const py = toLY(s2FinePath[i]);
      if (i === pStart) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Partition dots when few enough to read cleanly
    const countDots = (pEnd - pStart) / step;
    if (countDots <= 68) {
      ctx.fillStyle = rgba(T.teal, 1);
      for (let i = pStart; i <= pEnd; i += step) {
        ctx.beginPath();
        ctx.arc(toLX(i / QV_FINE), toLY(s2FinePath[i]), 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Secant slope spotlight at t0 = 0.5
    const midIdx = Math.round(t0 * QV_FINE);
    const nextIdx = Math.min(QV_FINE, midIdx + step);
    const slope = (s2FinePath[nextIdx] - s2FinePath[midIdx]) / (step / QV_FINE);
    ctx.strokeStyle = rgba(T.crimson, 0.95);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(toLX(midIdx / QV_FINE), toLY(s2FinePath[midIdx]));
    ctx.lineTo(toLX(nextIdx / QV_FINE), toLY(s2FinePath[nextIdx]));
    ctx.stroke();
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.beginPath();
    ctx.arc(toLX(midIdx / QV_FINE), toLY(s2FinePath[midIdx]), 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: `|ΔW/Δt| = ${Math.abs(slope).toFixed(1)} (explodes!)`, color: rgba(T.crimson, 0.95) },
        { text: `window width = ${(tHi - tLo).toFixed(4)}`, color: rgba(T.muted, 1) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    // Axis ticks for left panel
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tLo.toFixed(zoom > 4 ? 3 : 2), lBox.x + 14, lBox.y + lBox.h + 15);
    ctx.fillText(t0.toFixed(2), lBox.x + lBox.w / 2, lBox.y + lBox.h + 15);
    ctx.fillText(tHi.toFixed(zoom > 4 ? 3 : 2), lBox.x + lBox.w - 14, lBox.y + lBox.h + 15);
    ctx.textAlign = 'right';
    ctx.fillText((yCenter + ySpan * 0.8).toFixed(2), lBox.x - 5, toLY(yCenter + ySpan * 0.8) + 4);
    ctx.fillText(yCenter.toFixed(2), lBox.x - 5, toLY(yCenter) + 4);
    ctx.fillText((yCenter - ySpan * 0.8).toFixed(2), lBox.x - 5, toLY(yCenter - ySpan * 0.8) + 4);

    // Right panel: Total Variation vs Quadratic Variation across N = 16..4096
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Total vs. Quadratic Variation (log scale)', rBox.x, rBox.y - 10);

    const plotPadL = 34;
    const plotPadR = 14;
    const plotPadT = 22;
    const plotPadB = 28;
    const pw = rBox.w - plotPadL - plotPadR;
    const ph = rBox.h - plotPadT - plotPadB;
    const toRX = (idx: number) => rBox.x + plotPadL + (idx / (QV_N.length - 1)) * pw;
    const yLogMin = Math.log10(0.4);
    const yLogMax = Math.log10(80);
    const toRY = (val: number) => {
      const lv = Math.log10(Math.max(0.4, val));
      return rBox.y + plotPadT + (1 - clamp((lv - yLogMin) / (yLogMax - yLogMin), 0, 1)) * ph;
    };

    // Grid lines
    ctx.strokeStyle = rgba(T.border, 0.65);
    ctx.lineWidth = 1;
    for (const gv of [0.5, 1, 2, 5, 10, 25, 50]) {
      const gy = toRY(gv);
      ctx.beginPath();
      ctx.moveTo(rBox.x + plotPadL, gy);
      ctx.lineTo(rBox.x + rBox.w - plotPadR, gy);
      ctx.stroke();
    }

    // Target t = 1 line
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = rgba(T.teal, hlTv ? 0.28 : hlQv ? 0.98 : 0.72);
    ctx.lineWidth = hlQv ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(rBox.x + plotPadL, toRY(1));
    ctx.lineTo(rBox.x + rBox.w - plotPadR, toRY(1));
    ctx.stroke();

    // Theoretical sqrt(2N/pi) curve
    ctx.strokeStyle = rgba(T.amber, hlQv ? 0.24 : hlTv ? 0.96 : 0.68);
    ctx.lineWidth = hlTv ? 2.1 : 1.4;
    ctx.beginPath();
    for (let i = 0; i < QV_N.length; i++) {
      const th = Math.sqrt((2 * QV_N[i]) / Math.PI);
      if (i === 0) ctx.moveTo(toRX(i), toRY(th));
      else ctx.lineTo(toRX(i), toRY(th));
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Active N vertical marker
    ctx.strokeStyle = rgba(T.fg, 0.25);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(toRX(s2State.nIdx), rBox.y + plotPadT);
    ctx.lineTo(toRX(s2State.nIdx), rBox.y + plotPadT + ph);
    ctx.stroke();

    // TV curve (amber)
    if (hlTv) {
      ctx.strokeStyle = rgba(T.amber, 0.24);
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      for (let i = 0; i < QV_N.length; i++) {
        if (i === 0) ctx.moveTo(toRX(i), toRY(s2TvArr[i]));
        else ctx.lineTo(toRX(i), toRY(s2TvArr[i]));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, hlQv ? 0.28 : hlTv ? 1 : 0.96);
    ctx.lineWidth = hlTv ? 3.4 : 2.4;
    ctx.beginPath();
    for (let i = 0; i < QV_N.length; i++) {
      if (i === 0) ctx.moveTo(toRX(i), toRY(s2TvArr[i]));
      else ctx.lineTo(toRX(i), toRY(s2TvArr[i]));
    }
    ctx.stroke();

    // QV curve (teal)
    if (hlQv) {
      ctx.strokeStyle = rgba(T.teal, 0.24);
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      for (let i = 0; i < QV_N.length; i++) {
        if (i === 0) ctx.moveTo(toRX(i), toRY(s2QvArr[i]));
        else ctx.lineTo(toRX(i), toRY(s2QvArr[i]));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.teal, hlTv ? 0.28 : hlQv ? 1 : 0.98);
    ctx.lineWidth = hlQv ? 3.4 : 2.4;
    ctx.beginPath();
    for (let i = 0; i < QV_N.length; i++) {
      if (i === 0) ctx.moveTo(toRX(i), toRY(s2QvArr[i]));
      else ctx.lineTo(toRX(i), toRY(s2QvArr[i]));
    }
    ctx.stroke();

    // Points
    for (let i = 0; i < QV_N.length; i++) {
      const active = i === s2State.nIdx;
      if (active && hlTv) {
        ctx.fillStyle = rgba(T.amber, 0.28);
        ctx.beginPath();
        ctx.arc(toRX(i), toRY(s2TvArr[i]), 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.amber, hlQv ? 0.3 : 1);
      ctx.beginPath();
      ctx.arc(toRX(i), toRY(s2TvArr[i]), active ? (hlTv ? 6.2 : 5.2) : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (active && hlQv) {
        ctx.fillStyle = rgba(T.teal, 0.28);
        ctx.beginPath();
        ctx.arc(toRX(i), toRY(s2QvArr[i]), 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.teal, hlTv ? 0.3 : 1);
      ctx.beginPath();
      ctx.arc(toRX(i), toRY(s2QvArr[i]), active ? (hlQv ? 6.2 : 5.2) : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const curTv = s2TvArr[s2State.nIdx];
    const curQv = s2QvArr[s2State.nIdx];
    const theoTv = Math.sqrt((2 * N) / Math.PI);

    drawTextPill(
      ctx,
      [
        { text: `TV = ${curTv.toFixed(2)} (≈ √(2N/π) = ${theoTv.toFixed(1)})`, color: rgba(T.amber, 0.98) },
        { text: `QV = ${curQv.toFixed(3)} → 1.000`, color: rgba(T.teal, 0.98) },
      ],
      rBox.x + plotPadL + 6,
      rBox.y + 8,
      rgba(T.bg, 0.88),
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < QV_N.length; i++) ctx.fillText(`${QV_N[i]}`, toRX(i), rBox.y + rBox.h - 10);
    ctx.textAlign = 'right';
    for (const gv of [1, 5, 10, 50]) ctx.fillText(`${gv}`, rBox.x + plotPadL - 5, toRY(gv) + 4);

    valBm2N.textContent = `N = ${N}`;
    valBm2Zoom.textContent = `${zoom}×`;
    bm2Readout.textContent = `N=${N} · zoom=${zoom}× · TV=${curTv.toFixed(2)} (theo ${theoTv.toFixed(2)}) · QV=${curQv.toFixed(3)} (target 1.000) · |slope at t₀|=${Math.abs(slope).toFixed(1)}`;
    bm2Eq.innerHTML = `<span>At ${renderInlineMath(`N = ${N}`)}: ${renderInlineMath(`\\hl{total-variation}{amber}{\\sum |\\Delta W_i|} = ${curTv.toFixed(2)},\\quad \\hl{quadratic-variation}{teal}{\\sum (\\Delta W_i)^2} = ${curQv.toFixed(3)} \\approx t = 1`)}</span>`;
  }

  bm2NBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s2State.nIdx = Number(btn.dataset.idx);
      slBm2N.value = String(s2State.nIdx);
      syncS2Buttons();
      drawQv();
    });
  });

  bm2ZoomBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const z = Number(btn.dataset.zoom);
      const idx = ZOOM_LEVELS.indexOf(z as (typeof ZOOM_LEVELS)[number]);
      if (idx >= 0) {
        s2State.zoomIdx = idx;
        slBm2Zoom.value = String(idx);
        syncS2Buttons();
        drawQv();
      }
    });
  });

  slBm2N.addEventListener('input', () => {
    s2State.nIdx = Number(slBm2N.value);
    syncS2Buttons();
    drawQv();
  });

  slBm2Zoom.addEventListener('input', () => {
    s2State.zoomIdx = Number(slBm2Zoom.value);
    syncS2Buttons();
    drawQv();
  });

  btnBm2Reseed.addEventListener('click', () => {
    s2State.seed += 79;
    generateS2Path();
    drawQv();
  });

  generateS2Path();

  // =========================================================================
  // Stage 03 — Reflection Principle, Hitting Times & Arcsine Law
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-bm-reflect');
  const bm3BBtns = qa<HTMLButtonElement>('.bm3-b');
  const btnBm3Mirror = q<HTMLButtonElement>('#btn-bm3-mirror');
  const btnBm3Reseed = q<HTMLButtonElement>('#btn-bm3-reseed');
  const slBm3B = q<HTMLInputElement>('#sl-bm3-b');
  const slBm3T = q<HTMLInputElement>('#sl-bm3-t');
  const valBm3B = q<HTMLElement>('#val-bm3-b');
  const valBm3T = q<HTMLElement>('#val-bm3-t');
  const bm3Readout = q<HTMLElement>('#bm3-readout');
  const bm3Eq = q<HTMLElement>('#bm3-eq');

  const R_STEPS = 500;
  const R_POOL = 1200;
  const R_VIS = 22;

  const s3State = {
    b: 0.8,
    tHorizon: 1.0,
    showMirror: true,
    seed: 31415,
  };

  let s3Paths: Float32Array[] = [];

  function generateS3Paths() {
    const rng = createSeededRng(s3State.seed);
    const sd = 1 / Math.sqrt(R_STEPS);
    s3Paths = [];
    for (let m = 0; m < R_POOL; m++) {
      const p = new Float32Array(R_STEPS + 1);
      let acc = 0;
      for (let k = 1; k <= R_STEPS; k++) {
        acc += sd * standardNormalSample(rng);
        p[k] = acc;
      }
      s3Paths.push(p);
    }
  }

  function findHeroPath(b: number, endIdx: number): { pathIdx: number; hitStep: number } {
    // Prefer a path that hits b cleanly in [0.18, 0.72] and finishes BELOW b so the mirror pops visually!
    for (let m = 0; m < Math.min(250, s3Paths.length); m++) {
      const p = s3Paths[m];
      let hit = -1;
      for (let k = 1; k <= endIdx; k++) {
        if (p[k] >= b) {
          hit = k;
          break;
        }
      }
      if (hit >= Math.round(endIdx * 0.16) && hit <= Math.round(endIdx * 0.72) && p[endIdx] < b - 0.15) {
        return { pathIdx: m, hitStep: hit };
      }
    }
    // Fallback: any path hitting b
    for (let m = 0; m < s3Paths.length; m++) {
      const p = s3Paths[m];
      for (let k = 1; k <= endIdx; k++) {
        if (p[k] >= b) return { pathIdx: m, hitStep: k };
      }
    }
    return { pathIdx: 0, hitStep: -1 };
  }

  function syncS3Buttons() {
    bm3BBtns.forEach((btn) =>
      btn.setAttribute('aria-pressed', Math.abs(Number(btn.dataset.b) - s3State.b) < 1e-4 ? 'true' : 'false'),
    );
    btnBm3Mirror.setAttribute('aria-pressed', s3State.showMirror ? 'true' : 'false');
    btnBm3Mirror.textContent = s3State.showMirror ? 'Show Mirror' : 'Mirror Hidden';
  }

  function drawReflect() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 580 : 360;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { b, tHorizon, showMirror } = s3State;
    const endIdx = Math.max(10, Math.round(tHorizon * R_STEPS));

    // Compute empirical hitting probability and Arcsine fraction L over all R_POOL paths
    let hits = 0;
    const bins = new Array(10).fill(0);
    let tailCount = 0;
    let midCount = 0;
    for (let m = 0; m < R_POOL; m++) {
      const p = s3Paths[m];
      let hit = false;
      let pos = 0;
      for (let k = 1; k <= endIdx; k++) {
        if (p[k] >= b) hit = true;
        if (p[k] > 0) pos++;
      }
      if (hit) hits++;
      const L = pos / endIdx;
      const bi = Math.min(9, Math.floor(L * 10));
      bins[bi]++;
      if (L < 0.1 || L > 0.9) tailCount++;
      if (L >= 0.4 && L <= 0.6) midCount++;
    }
    const empHit = hits / R_POOL;
    const exactTail = 2 * (1 - normalCdf(b / Math.sqrt(tHorizon)));
    const empTailFrac = tailCount / R_POOL;
    const empMidFrac = midCount / R_POOL;
    const exactArcTail = 2 * arcsineCdf(0.1);
    const exactArcMid = arcsineCdf(0.6) - arcsineCdf(0.4);

    const padL = 40;
    const padR = 16;
    const gap = stacked ? 42 : 36;
    const lBox = stacked
      ? { x: padL, y: 30, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 62 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 222 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 62 };

    // Left panel: Reflection Principle
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.strokeRect(lBox.x, lBox.y, lBox.w, lBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Reflection Principle (b = ${b.toFixed(1)}, t = ${tHorizon.toFixed(2)})`, lBox.x, lBox.y - 10);

    const yLo = -2.1;
    const yHi = Math.max(2.6, b * 2.0 + 0.4);
    const toLX = (t: number) => lBox.x + clamp(t, 0, 1) * lBox.w;
    const toLY = (y: number) => lBox.y + ((yHi - y) / (yHi - yLo)) * lBox.h;

    ctx.save();
    ctx.beginPath();
    ctx.rect(lBox.x, lBox.y, lBox.w, lBox.h);
    ctx.clip();

    const hlMirror = activeHl === 'mirror-doubling';
    const hlBarrier = activeHl === 'barrier-zscore';
    const hlArc = activeHl === 'arcsine-density';
    const dimLeftS3 = hlMirror || hlBarrier || hlArc;

    // Shade region y >= b (tail region for 2 * P(W_t >= b))
    ctx.fillStyle = rgba(T.crimson, hlBarrier ? 0.23 : hlMirror || hlArc ? 0.06 : 0.1);
    ctx.fillRect(lBox.x, lBox.y, toLX(tHorizon) - lBox.x, Math.max(0, toLY(b) - lBox.y));

    // Active horizon line
    ctx.strokeStyle = hlBarrier ? rgba(T.crimson, 0.78) : rgba(T.muted, 0.65);
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = hlBarrier ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(toLX(tHorizon), lBox.y);
    ctx.lineTo(toLX(tHorizon), lBox.y + lBox.h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Zero baseline
    ctx.strokeStyle = rgba(T.border, 0.9);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(0));
    ctx.lineTo(lBox.x + lBox.w, toLY(0));
    ctx.stroke();

    // Barrier line y = b
    if (hlBarrier) {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(lBox.x, toLY(b));
      ctx.lineTo(lBox.x + lBox.w, toLY(b));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, hlMirror || hlArc ? 0.45 : hlBarrier ? 1 : 0.9);
    ctx.lineWidth = hlBarrier ? 2.8 : 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(lBox.x, toLY(b));
    ctx.lineTo(lBox.x + lBox.w, toLY(b));
    ctx.stroke();
    ctx.setLineDash([]);

    // Faint ensemble paths
    const heroInfo = findHeroPath(b, endIdx);
    for (let m = 0; m < R_VIS; m++) {
      if (m === heroInfo.pathIdx) continue;
      const p = s3Paths[m];
      let hit = false;
      for (let k = 1; k <= endIdx; k++) {
        if (p[k] >= b) {
          hit = true;
          break;
        }
      }
      ctx.strokeStyle = hit
        ? rgba(T.crimson, dimLeftS3 ? 0.12 : 0.24)
        : rgba(T.blue, dimLeftS3 ? 0.08 : 0.16);
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      for (let k = 0; k <= endIdx; k += 2) {
        const px = toLX(k / R_STEPS);
        const py = toLY(p[k]);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Hero path & reflected twin
    const hero = s3Paths[heroInfo.pathIdx];
    ctx.strokeStyle = rgba(T.teal, hlMirror || hlBarrier ? 0.56 : hlArc ? 0.48 : 0.98);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let k = 0; k <= endIdx; k++) {
      const px = toLX(k / R_STEPS);
      const py = toLY(hero[k]);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    if (heroInfo.hitStep >= 0) {
      if (showMirror || hlMirror) {
        if (hlMirror) {
          ctx.strokeStyle = rgba(T.amber, 0.26);
          ctx.lineWidth = 9;
          ctx.beginPath();
          for (let k = heroInfo.hitStep; k <= endIdx; k++) {
            const refY = 2 * b - hero[k];
            const px = toLX(k / R_STEPS);
            const py = toLY(refY);
            if (k === heroInfo.hitStep) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.amber, hlBarrier || hlArc ? 0.36 : hlMirror ? (showMirror ? 1 : 0.72) : 0.95);
        ctx.lineWidth = hlMirror ? 3.2 : 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        for (let k = heroInfo.hitStep; k <= endIdx; k++) {
          const refY = 2 * b - hero[k];
          const px = toLX(k / R_STEPS);
          const py = toLY(refY);
          if (k === heroInfo.hitStep) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Reflected endpoint dot
        const refEndY = 2 * b - hero[endIdx];
        if (hlMirror) {
          ctx.fillStyle = rgba(T.amber, 0.28);
          ctx.beginPath();
          ctx.arc(toLX(tHorizon), toLY(refEndY), 9.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rgba(T.amber, hlBarrier || hlArc ? 0.45 : 1);
        ctx.beginPath();
        ctx.arc(toLX(tHorizon), toLY(refEndY), hlMirror ? 5.6 : 4.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // First hitting time dot τ_b
      const hx = toLX(heroInfo.hitStep / R_STEPS);
      const hy = toLY(b);
      if (hlBarrier) {
        ctx.fillStyle = rgba(T.crimson, 0.28);
        ctx.beginPath();
        ctx.arc(hx, hy, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.crimson, hlArc ? 0.48 : 1);
      ctx.beginPath();
      ctx.arc(hx, hy, hlBarrier ? 6.2 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      const tauLbl = 'τ_b';
      const tauW = ctx.measureText(tauLbl).width + 6;
      ctx.fillStyle = rgba(T.bg, 0.88);
      ctx.fillRect(hx - tauW / 2, hy - 20, tauW, 13);
      ctx.fillStyle = rgba(T.crimson, hlArc ? 0.48 : 0.98);
      ctx.textAlign = 'center';
      ctx.fillText(tauLbl, hx, hy - 10);
    }

    // Hero endpoint dot
    ctx.fillStyle = rgba(T.teal, hlMirror || hlBarrier || hlArc ? 0.56 : 1);
    ctx.beginPath();
    ctx.arc(toLX(tHorizon), toLY(hero[endIdx]), 4.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    drawTextPill(
      ctx,
      [
        { text: `Hit b (exact): ${(exactTail * 100).toFixed(1)}%`, color: rgba(T.crimson, 0.98) },
        { text: `Simulated (${R_POOL}): ${(empHit * 100).toFixed(1)}%`, color: rgba(T.teal, 0.98) },
      ],
      lBox.x + 8,
      lBox.y + 8,
      rgba(T.bg, 0.88),
    );

    const bLbl = `b = ${b.toFixed(1)}`;
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    const bLblW = ctx.measureText(bLbl).width + 8;
    const bLblX = lBox.x + lBox.w - bLblW - 4;
    const bLblY = Math.max(lBox.y + 4, toLY(b) - 17);
    ctx.fillStyle = rgba(T.bg, 0.88);
    ctx.fillRect(bLblX, bLblY, bLblW, 14);
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.textAlign = 'left';
    ctx.fillText(bLbl, bLblX + 4, bLblY + 10.5);

    // Axis ticks for left panel
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [-1, 0, 1, 2]) {
      if (yv >= yLo && yv <= yHi) ctx.fillText(`${yv}`, lBox.x - 6, toLY(yv) + 4);
    }
    ctx.textAlign = 'center';
    for (const tv of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(tv === 0 ? '0' : tv.toFixed(tv === 1 ? 0 : 2), toLX(tv), lBox.y + lBox.h + 15);
    ctx.fillText('time s', lBox.x + lBox.w / 2, lBox.y + lBox.h + 27);

    // Right panel: U-shaped Arcsine Law
    ctx.fillStyle = rgba(T.surface, 0.52);
    ctx.fillRect(rBox.x, rBox.y, rBox.w, rBox.h);
    ctx.strokeStyle = hlArc ? rgba(T.purple, 0.92) : rgba(T.border, 0.9);
    ctx.lineWidth = hlArc ? 1.8 : 1;
    ctx.strokeRect(rBox.x, rBox.y, rBox.w, rBox.h);

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Arcsine Law: Time Fraction L > 0', rBox.x, rBox.y - 10);

    const plotPadL = 28;
    const plotPadR = 12;
    const plotPadT = 22;
    const plotPadB = 28;
    const pw = rBox.w - plotPadL - plotPadR;
    const ph = rBox.h - plotPadT - plotPadB;
    const baseR = rBox.y + plotPadT + ph;
    const maxD = 2.65;
    const toRX = (u: number) => rBox.x + plotPadL + clamp(u, 0, 1) * pw;
    const toRY = (d: number) => baseR - clamp(d / maxD, 0, 1) * ph;

    // 10 histogram bins on [0, 1]
    for (let i = 0; i < 10; i++) {
      const dens = bins[i] / (R_POOL * 0.1);
      const isTail = i === 0 || i === 9;
      const isMid = i === 4 || i === 5;
      ctx.fillStyle = isTail
        ? rgba(T.amber, hlArc ? 0.28 : 0.48)
        : isMid
          ? rgba(T.blue, hlArc ? 0.2 : 0.34)
          : rgba(T.teal, hlArc ? 0.18 : 0.32);
      ctx.strokeStyle = isTail
        ? rgba(T.amber, hlArc ? 0.52 : 0.9)
        : rgba(T.teal, hlArc ? 0.4 : 0.72);
      ctx.lineWidth = 1;
      const x0 = toRX(i * 0.1);
      const bw = pw * 0.1;
      const py = toRY(dens);
      ctx.fillRect(x0 + 1, py, Math.max(1, bw - 2), baseR - py);
      ctx.strokeRect(x0 + 1, py, Math.max(1, bw - 2), baseR - py);
    }

    // Smooth Arcsine density overlay
    if (hlArc) {
      ctx.strokeStyle = rgba(T.purple, 0.26);
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      for (let k = 1; k < 160; k++) {
        const u = k / 160;
        const px = toRX(u);
        const py = toRY(arcsinePdf(u));
        if (k === 1) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.purple, hlMirror || hlBarrier ? 0.42 : hlArc ? 1 : 0.98);
    ctx.lineWidth = hlArc ? 3.4 : 2.4;
    ctx.beginPath();
    for (let k = 1; k < 160; k++) {
      const u = k / 160;
      const px = toRX(u);
      const py = toRY(arcsinePdf(u));
      if (k === 1) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 50/50 annotation line
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = hlArc ? rgba(T.purple, 0.78) : rgba(T.muted, 0.65);
    ctx.lineWidth = hlArc ? 1.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(toRX(0.5), rBox.y + plotPadT + 4);
    ctx.lineTo(toRX(0.5), baseR);
    ctx.stroke();
    ctx.setLineDash([]);

    drawTextPill(
      ctx,
      [
        { text: `Tails (<0.1 or >0.9): ${(empTailFrac * 100).toFixed(0)}% (ex ${(exactArcTail * 100).toFixed(0)}%)`, color: rgba(T.amber, 0.98) },
        { text: `Near 50/50 (0.4–0.6): ${(empMidFrac * 100).toFixed(0)}% (ex ${(exactArcMid * 100).toFixed(0)}%)`, color: rgba(T.blue, 0.95) },
      ],
      rBox.x + rBox.w / 2,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      'center',
    );

    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const u of [0, 0.25, 0.5, 0.75, 1]) ctx.fillText(u.toFixed(u === 0 || u === 1 ? 0 : 2), toRX(u), baseR + 15);
    ctx.textAlign = 'right';
    for (const dv of [0, 1, 2]) ctx.fillText(`${dv}`, rBox.x + plotPadL - 5, toRY(dv) + 4);

    valBm3B.textContent = `b = ${b.toFixed(1)}`;
    valBm3T.textContent = `t = ${tHorizon.toFixed(2)}`;
    bm3Readout.textContent = `b=${b.toFixed(1)}, t=${tHorizon.toFixed(2)} · exact P(max W≥b)=${exactTail.toFixed(3)} · sim=${empHit.toFixed(3)} · Arcsine tails=${empTailFrac.toFixed(3)} vs mid=${empMidFrac.toFixed(3)}`;
    bm3Eq.innerHTML = `<span>Exact: ${renderInlineMath(`\\mathbb{P}\\!\\left(\\max_{s \\le ${tHorizon.toFixed(2)}} W_s \\ge ${b.toFixed(1)}\\right) = \\hl{mirror-doubling}{amber}{2\\,\\mathbb{P}(W_{${tHorizon.toFixed(2)}} \\ge ${b.toFixed(1)})} = 2\\bigl(1 - \\Phi(\\hl{barrier-zscore}{crimson}{${(b / Math.sqrt(tHorizon)).toFixed(2)}})\\bigr) = ${exactTail.toFixed(3)}`)}</span>`;
  }

  bm3BBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      s3State.b = Number(btn.dataset.b);
      slBm3B.value = s3State.b.toFixed(1);
      syncS3Buttons();
      drawReflect();
    });
  });

  btnBm3Mirror.addEventListener('click', () => {
    s3State.showMirror = !s3State.showMirror;
    syncS3Buttons();
    drawReflect();
  });

  btnBm3Reseed.addEventListener('click', () => {
    s3State.seed += 59;
    generateS3Paths();
    drawReflect();
  });

  slBm3B.addEventListener('input', () => {
    s3State.b = Number(slBm3B.value);
    syncS3Buttons();
    drawReflect();
  });

  slBm3T.addEventListener('input', () => {
    s3State.tHorizon = Number(slBm3T.value);
    drawReflect();
  });

  generateS3Paths();

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-bm1-hero').style.background = rgba(T.teal, 0.96);
    q('#sw-bm1-paths').style.background = rgba(T.blue, 0.45);
    q('#sw-bm1-env1').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-bm1-env2').style.borderColor = rgba(T.crimson, 0.8);
    q('#sw-bm1-gauss').style.background = rgba(T.purple, 0.92);

    q('#sw-bm2-secant').style.background = rgba(T.teal, 0.96);
    q('#sw-bm2-fine').style.background = rgba(T.blue, 0.45);
    q('#sw-bm2-tv').style.background = rgba(T.amber, 0.96);
    q('#sw-bm2-qv').style.background = rgba(T.teal, 0.96);

    q('#sw-bm3-hero').style.background = rgba(T.teal, 0.96);
    q('#sw-bm3-mirror').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-bm3-hit').style.background = rgba(T.crimson, 0.5);
    q('#sw-bm3-arc').style.background = rgba(T.purple, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawDonsker();
    drawQv();
    drawReflect();
  }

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

  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
  });

  return () => {
    stopS1Play();
    offMathHl();
    offTheme();
    offResize();
  };
}
