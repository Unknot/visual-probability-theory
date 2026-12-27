import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, erf, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'false-alarm-gate': {
    label: 'Per-Test False-Alarm Gate',
    tip: 'Any pure-null $p$-value landing below $\\alpha$ fires a false alarm; repeating this narrow trap across $m$ tests quickly makes mirages the majority outcome.',
    color: 'crimson',
  },
  'all-null-survival': {
    label: 'All-Null Survival Probability',
    tip: 'Chance that all $m$ independent nulls dodge false alarms together; as $m$ grows, this product collapses exponentially and pushes $\\mathrm{FWER}(m)$ toward $1$.',
    color: 'amber',
  },
  'bh-ramp': {
    label: 'Adaptive BH Ramp',
    tip: 'Threshold climbs linearly with rank $k$; real signals clustering near zero lift the cutoff $k^*$ rightward, rescuing modest discoveries that miss Bonferroni.',
    color: 'blue',
  },
  'bh-ceiling': {
    label: 'Null-Weighted FDR Ceiling',
    tip: 'Tighter than $q$ because only the null fraction $\\pi_0$ can trigger false alarms; when signals vanish ($\\pi_0 = 1$), BH tightens back to $\\mathrm{FWER}$ control.',
    color: 'teal',
  },
  'by-harmonic': {
    label: 'Harmonic Correlation Penalty',
    tip: 'Dividing the BH slope by $H_m \\approx \\log m + 0.577$ protects $\\mathbb{E}[\\mathrm{FDP}] \\le q$ under arbitrary dependence, though it slashes power dramatically.',
    color: 'purple',
  },
  'false-alarm-slab': {
    label: 'Prior-Weighted False-Alarm Slab',
    tip: 'The large null pool $\\pi_0$ multiplied by peeking-inflated $\\alpha_{\\mathrm{eff}}$ feeds the crimson slab that swamps rare true signals inside Bayes scissors.',
    color: 'crimson',
  },
  'ville-ceiling': {
    label: 'Ville Anytime-Valid Ceiling',
    tip: 'Supermartingale bound keeping $\\mathbb{P}_{H_0}(\\mathrm{BF}_{10} \\ge B) \\le 1/B$ forever across arbitrary optional stopping, though prior odds still govern posterior false discoveries.',
    color: 'purple',
  },
};

const S1_HL_KEYS = new Set(['false-alarm-gate', 'all-null-survival']);
const S2_HL_KEYS = new Set(['bh-ramp', 'bh-ceiling', 'by-harmonic']);
const S3_HL_KEYS = new Set(['false-alarm-slab', 'ville-ceiling']);

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function twoSidedP(z: number): number {
  return clamp(1 - erf(Math.abs(z) / Math.SQRT2), 0, 1);
}

function harmonicNumber(m: number): number {
  let s = 0;
  for (let j = 1; j <= m; j++) s += 1 / j;
  return s;
}

function formatP(p: number): string {
  if (p < 0.0001) return '<0.0001';
  if (p < 0.01) return p.toFixed(4);
  if (p < 0.1) return p.toFixed(3);
  return p.toFixed(2);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawPanelFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  border: string,
): void {
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  borderColor: string,
  align: CanvasTextAlign = 'left',
  lineH = 15,
): void {
  ctx.font = '600 11px system-ui, -apple-system, sans-serif';
  let maxW = 0;
  for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width);
  const padX = 7;
  const padY = 5;
  const boxW = maxW + padX * 2;
  const boxH = lines.length * lineH + padY * 2 - 2;
  const bx = align === 'right' ? x - boxW : align === 'center' ? x - boxW / 2 : x;
  roundRect(ctx, bx, y, boxW, boxH, 5);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'mt-q1':
    'Every independent null test dodges a false alarm with probability $0.95$. The chance all 20 dodge simultaneously is $0.95^{20} = 0.3585$, so $\\mathrm{FWER}(20) = 1 - 0.95^{20} \\approx 64.2\\%$.',
  'mt-q2':
    'Because the BH ramp $p_{(k)} \\le (k/m)q$ rises with rank $k$, genuine signals clustering near zero pull the cutoff upward and rescue moderate true positives that miss the flat Bonferroni wall $q/m$. Under arbitrary correlation, divide the slope by the harmonic number $H_m = \\sum_{j=1}^m 1/j$ (Benjamini–Yekutieli).',
  'mt-q3':
    'By Bayes scissors, $\\mathrm{FDR}_{\\mathrm{Bayes}} = \\frac{0.90 \\times 0.05}{0.90 \\times 0.05 + 0.10 \\times 0.80} = \\frac{0.045}{0.125} = 0.360$ (36.0%). High power helps, yet cannot erase a heavily skeptical base rate on its own.',
};

interface StageBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutTwoPanels(w: number, pad = 12, gap = 14, sideH = 355, stackTopH = 290, stackBotH = 270): {
  stacked: boolean;
  totalH: number;
  left: StageBox;
  right: StageBox;
} {
  const stacked = w < 560;
  if (stacked) {
    const innerW = w - pad * 2;
    return {
      stacked: true,
      totalH: pad + stackTopH + gap + stackBotH + pad,
      left: { x: pad, y: pad, w: innerW, h: stackTopH },
      right: { x: pad, y: pad + stackTopH + gap, w: innerW, h: stackBotH },
    };
  }
  const innerW = w - pad * 2 - gap;
  const leftW = Math.round(innerW * 0.54);
  const rightW = innerW - leftW;
  const panelH = sideH - pad * 2;
  return {
    stacked: false,
    totalH: sideH,
    left: { x: pad, y: pad, w: leftW, h: panelH },
    right: { x: pad + leftW + gap, y: pad, w: rightW, h: panelH },
  };
}

export function mountToys(root: HTMLElement): () => void {
  let T = getThemeColors();
  let activeHl: string | null = null;
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  // =========================================================================
  // Stage 01 — The 20-Jellybean Pure-Null Experiment
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-mt-null');
  const mt1PresetBtns = qa<HTMLButtonElement>('.mt1-preset');
  const btnMt1New = q<HTMLButtonElement>('#btn-mt1-new');
  const btnMt1Batch = q<HTMLButtonElement>('#btn-mt1-batch');
  const btnMt1Reset = q<HTMLButtonElement>('#btn-mt1-reset');
  const slMt1M = q<HTMLInputElement>('#sl-mt1-m');
  const slMt1Alpha = q<HTMLInputElement>('#sl-mt1-alpha');
  const valMt1M = q<HTMLElement>('#val-mt1-m');
  const valMt1Alpha = q<HTMLElement>('#val-mt1-alpha');
  const mt1Readout = q<HTMLElement>('#mt1-readout');
  const mt1Eq = q<HTMLElement>('#mt1-eq');

  const s1 = {
    m: 20,
    alpha: 0.05,
    seed: 11,
    pvals: [] as number[],
    flashT: 0,
    batchRuns: 0,
    batchAnyHit: 0,
    batchTotalHits: 0,
    batchMaxHits: 0,
    batchHist: new Array(10).fill(0) as number[],
  };

  function generateS1Universe(): void {
    const rng = createSeededRng(s1.seed + s1.m * 131 + Math.round(s1.alpha * 1000) * 17);
    s1.pvals = new Array(s1.m);
    for (let i = 0; i < s1.m; i++) {
      s1.pvals[i] = clamp(rng(), 1e-6, 0.999999);
    }
  }

  function initDefaultS1(): void {
    // Seed 11 produces 2 crisp crimson false alarms on pure-null m=20 load
    s1.seed = 11;
    s1.batchRuns = 0;
    s1.batchAnyHit = 0;
    s1.batchTotalHits = 0;
    s1.batchMaxHits = 0;
    s1.batchHist = new Array(10).fill(0);
    generateS1Universe();
  }
  initDefaultS1();

  let s1RafId: number | null = null;
  let s1LastTick = 0;

  function triggerS1Flash(): void {
    if (prefersReducedMotion()) {
      s1.flashT = 0;
      drawNullStage();
      return;
    }
    s1.flashT = 1.0;
    s1LastTick = performance.now();
    if (s1RafId !== null) cancelAnimationFrame(s1RafId);
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - s1LastTick) / 1000));
      s1LastTick = now;
      s1.flashT = Math.max(0, s1.flashT - dt * 2.2);
      drawNullStage();
      if (s1.flashT > 0.005) {
        s1RafId = requestAnimationFrame(tick);
      } else {
        s1RafId = null;
      }
    };
    s1RafId = requestAnimationFrame(tick);
  }

  function runS1Batch1000(): void {
    const rng = createSeededRng(s1.seed + 7919 + s1.batchRuns * 37);
    const N = 1000;
    let lastP: number[] = [];
    for (let u = 0; u < N; u++) {
      let hits = 0;
      if (u === N - 1) lastP = new Array(s1.m);
      for (let i = 0; i < s1.m; i++) {
        const p = rng();
        if (u === N - 1) lastP[i] = p;
        if (p < s1.alpha) hits++;
      }
      s1.batchRuns++;
      if (hits > 0) s1.batchAnyHit++;
      s1.batchTotalHits += hits;
      if (hits > s1.batchMaxHits) s1.batchMaxHits = hits;
      const bin = Math.min(9, hits);
      s1.batchHist[bin]++;
    }
    if (lastP.length === s1.m) s1.pvals = lastP;
    s1.seed += 97;
    triggerS1Flash();
  }

  function resetS1BatchOnly(): void {
    s1.batchRuns = 0;
    s1.batchAnyHit = 0;
    s1.batchTotalHits = 0;
    s1.batchMaxHits = 0;
    s1.batchHist = new Array(10).fill(0);
  }

  // Distinct muted candy colors for jellybean capsules (non-alarm hues so crimson stands out sharply!)
  function jellyPalette(idx: number): RGB {
    const hues: RGB[] = [T.blue, T.teal, T.purple, T.gold, T.amber];
    return hues[((idx % hues.length) + hues.length) % hues.length];
  }

  function drawNullStage(): void {
    const approxW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const L = layoutTwoPanels(approxW, 12, 14, 355, 290, 275);
    syncCanvasHeight(s1Canvas, L.totalH);
    const { ctx, w, h } = fitCanvas(s1Canvas, L.totalH);
    ctx.clearRect(0, 0, w, h);

    const cardBg = rgba(T.card, 0.96);
    const borderCol = rgba(T.border, 0.95);
    drawPanelFrame(ctx, L.left.x, L.left.y, L.left.w, L.left.h, cardBg, borderCol);
    drawPanelFrame(ctx, L.right.x, L.right.y, L.right.w, L.right.h, cardBg, borderCol);

    const m = s1.m;
    const alpha = s1.alpha;
    let hits = 0;
    let minP = 1;
    for (let i = 0; i < m; i++) {
      if (s1.pvals[i] < alpha) hits++;
      if (s1.pvals[i] < minP) minP = s1.pvals[i];
    }

    // ---- LEFT PANEL: Simultaneous p-value dart throws ----
    const lBox = L.left;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Current Pure-Null Universe (m = ${m})`, lBox.x + 14, lBox.y + 22);
    ctx.fillStyle = hits > 0 ? rgba(T.crimson, 0.95) : rgba(T.teal, 0.95);
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(hits > 0 ? `${hits} FALSE ALARM${hits === 1 ? '' : 'S'}` : '0 false alarms', lBox.x + lBox.w - 14, lBox.y + 22);

    const pPadL = 42;
    const pPadR = 16;
    const pPadT = 40;
    const pPadB = 42;
    const px = lBox.x + pPadL;
    const py = lBox.y + pPadT;
    const pw = lBox.w - pPadL - pPadR;
    const ph = lBox.h - pPadT - pPadB;

    const toX = (p: number) => px + clamp(p, 0, 1) * pw;
    const s1Hl = activeHl && S1_HL_KEYS.has(activeHl) ? activeHl : null;
    // Danger zone shaded strip [0, alpha]
    const ax = toX(alpha);
    const zoneAlpha =
      s1Hl === 'false-alarm-gate' ? 0.24 + 0.1 * s1.flashT : s1Hl === 'all-null-survival' ? 0.06 : 0.12 + 0.12 * s1.flashT;
    ctx.fillStyle = rgba(T.crimson, zoneAlpha);
    ctx.fillRect(px, py, Math.max(2, ax - px), ph);
    if (s1Hl === 'false-alarm-gate') {
      ctx.strokeStyle = rgba(T.crimson, 0.55);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, Math.max(2, ax - px), ph);
    }

    // Light vertical grid
    ctx.strokeStyle = rgba(T.border, 0.5);
    ctx.lineWidth = 1;
    for (const tick of [0.25, 0.5, 0.75, 1.0]) {
      const tx = toX(tick);
      ctx.beginPath();
      ctx.moveTo(tx, py);
      ctx.lineTo(tx, py + ph);
      ctx.stroke();
    }

    // Alpha gate line
    if (s1Hl === 'false-alarm-gate') {
      ctx.strokeStyle = rgba(T.crimson, 0.26);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(ax, py);
      ctx.lineTo(ax, py + ph);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.crimson, s1Hl === 'all-null-survival' ? 0.45 : 0.95);
    ctx.lineWidth = s1Hl === 'false-alarm-gate' ? 3 : 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, py);
    ctx.lineTo(ax, py + ph);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = ax < px + 56 ? 'left' : 'center';
    ctx.fillText(`α=${alpha.toFixed(3)}`, ax < px + 56 ? px + 2 : ax, py - 5);

    // Jellybean rows: distribute m items smoothly vertically
    const rowStep = ph / Math.max(1, m);
    const beanR = clamp(rowStep * 0.36, 2.2, 6.2);
    for (let i = 0; i < m; i++) {
      const p = s1.pvals[i];
      const isHit = p < alpha;
      const cy = py + (i + 0.5) * rowStep;
      const cx = toX(p);

      // Subtle guide lane for smaller m
      if (m <= 30) {
        ctx.strokeStyle = rgba(T.border, 0.25);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(px + pw, cy);
        ctx.stroke();
      }

      if (isHit) {
        const hitBoost = s1Hl === 'false-alarm-gate';
        // Crimson glow ring
        ctx.fillStyle = rgba(T.crimson, hitBoost ? 0.38 : s1Hl === 'all-null-survival' ? 0.14 : 0.26 + 0.28 * s1.flashT);
        ctx.beginPath();
        ctx.arc(cx, cy, beanR + (hitBoost ? 7 : 4) + 3 * s1.flashT, 0, Math.PI * 2);
        ctx.fill();
        // Horizontal dart streak into alarm zone
        ctx.strokeStyle = rgba(T.crimson, hitBoost ? 0.92 : s1Hl === 'all-null-survival' ? 0.32 : 0.7);
        ctx.lineWidth = hitBoost ? 2.2 : m <= 40 ? 1.6 : 1.0;
        ctx.beginPath();
        ctx.moveTo(px, cy);
        ctx.lineTo(cx, cy);
        ctx.stroke();
      }

      const col = isHit ? T.crimson : jellyPalette(i);
      const bw = isHit ? beanR * 2.5 : beanR * 2.1;
      const bh = isHit ? beanR * 1.45 : beanR * 1.25;
      roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, bh / 2);
      const beanAlpha = isHit
        ? s1Hl === 'all-null-survival'
          ? 0.45
          : 0.98
        : s1Hl === 'false-alarm-gate'
          ? 0.38
          : s1Hl === 'all-null-survival'
            ? 0.9
            : 0.78;
      ctx.fillStyle = rgba(col, beanAlpha);
      ctx.fill();
      if (isHit || s1Hl === 'all-null-survival') {
        ctx.strokeStyle = rgba(isHit ? T.fg : T.amber, isHit ? (s1Hl === 'all-null-survival' ? 0.35 : 0.85) : 0.65);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // X-axis frame & ticks
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.lineTo(px + pw, py + ph);
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + ph);
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const tick of [0, 0.25, 0.5, 0.75, 1.0]) {
      ctx.fillText(tick.toFixed(tick === 0 || tick === 1 ? 0 : 2), toX(tick), py + ph + 16);
    }
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('Pure-null p-value  (Uniform[0, 1])', px + pw / 2, py + ph + 33);

    // Y-axis label
    ctx.save();
    ctx.translate(lBox.x + 16, py + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Test index (1 to ${m})`, 0, 0);
    ctx.restore();

    // ---- RIGHT PANEL: Exact FWER(m) Explosion Curve ----
    const rBox = L.right;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FWER Explosion: 1 − (1 − α)^m', rBox.x + 14, rBox.y + 22);

    const rpL = 46;
    const rpR = 16;
    const rpT = 40;
    const rpB = s1.batchRuns > 0 ? 84 : 42;
    const rx = rBox.x + rpL;
    const ry = rBox.y + rpT;
    const rw = rBox.w - rpL - rpR;
    const rh = rBox.h - rpT - rpB;

    const toRX = (mm: number) => rx + ((mm - 1) / 99) * rw;
    const toRY = (val: number) => ry + (1 - clamp(val, 0, 1)) * rh;

    // Horizontal gridlines
    ctx.strokeStyle = rgba(T.border, 0.45);
    ctx.lineWidth = 1;
    for (const yv of [0, 0.25, 0.5, 0.75, 1.0]) {
      const yy = toRY(yv);
      ctx.beginPath();
      ctx.moveTo(rx, yy);
      ctx.lineTo(rx + rw, yy);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(yv * 100)}%`, rx - 6, yy + 4);
    }

    // Fill under curve
    ctx.beginPath();
    ctx.moveTo(toRX(1), toRY(0));
    for (let mm = 1; mm <= 100; mm++) {
      ctx.lineTo(toRX(mm), toRY(1 - Math.pow(1 - alpha, mm)));
    }
    ctx.lineTo(toRX(100), toRY(0));
    ctx.closePath();
    ctx.fillStyle = rgba(T.amber, s1Hl === 'all-null-survival' ? 0.24 : s1Hl === 'false-alarm-gate' ? 0.07 : 0.14);
    ctx.fill();

    // Curve line
    if (s1Hl === 'all-null-survival') {
      ctx.strokeStyle = rgba(T.amber, 0.26);
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let mm = 1; mm <= 100; mm++) {
        const f = 1 - Math.pow(1 - alpha, mm);
        if (mm === 1) ctx.moveTo(toRX(mm), toRY(f));
        else ctx.lineTo(toRX(mm), toRY(f));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, s1Hl === 'false-alarm-gate' ? 0.45 : 0.95);
    ctx.lineWidth = s1Hl === 'all-null-survival' ? 3.4 : 2.4;
    ctx.beginPath();
    for (let mm = 1; mm <= 100; mm++) {
      const f = 1 - Math.pow(1 - alpha, mm);
      if (mm === 1) ctx.moveTo(toRX(mm), toRY(f));
      else ctx.lineTo(toRX(mm), toRY(f));
    }
    ctx.stroke();

    // Naive 1-test alpha reference line
    ctx.strokeStyle = rgba(T.subtle, 0.7);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(rx, toRY(alpha));
    ctx.lineTo(rx + rw, toRY(alpha));
    ctx.stroke();
    ctx.setLineDash([]);

    // Active m point
    const fwerNow = 1 - Math.pow(1 - alpha, m);
    const mx = toRX(m);
    const my = toRY(fwerNow);
    ctx.strokeStyle = rgba(T.crimson, 0.45);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(mx, ry + rh);
    ctx.lineTo(mx, my);
    ctx.lineTo(rx, my);
    ctx.stroke();
    ctx.setLineDash([]);

    // Survival gap bracket (1 - α)^m from FWER up to 100%
    if (s1Hl === 'all-null-survival') {
      const topY = toRY(1);
      const survPct = (1 - fwerNow) * 100;
      ctx.strokeStyle = rgba(T.amber, 0.95);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx, topY);
      ctx.moveTo(mx - 5, my);
      ctx.lineTo(mx + 5, my);
      ctx.moveTo(mx - 5, topY);
      ctx.lineTo(mx + 5, topY);
      ctx.stroke();

      const lblY = clamp((my + topY) / 2 + 4, topY + 12, my - 6);
      const rightSide = mx < rx + rw * 0.62;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.amber, 0.98);
      ctx.textAlign = rightSide ? 'left' : 'right';
      ctx.fillText(`survival (1−α)^m = ${survPct.toFixed(1)}%`, rightSide ? mx + 8 : mx - 8, lblY);
    }

    if (s1Hl === 'false-alarm-gate') {
      ctx.fillStyle = rgba(T.crimson, 0.28);
      ctx.beginPath();
      ctx.arc(mx, my, 10.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.beginPath();
    ctx.arc(mx, my, s1Hl === 'false-alarm-gate' ? 6.5 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Empirical batch diamond marker
    if (s1.batchRuns > 0) {
      const emp = s1.batchAnyHit / s1.batchRuns;
      const ey = toRY(emp);
      ctx.save();
      ctx.translate(mx, ey);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = rgba(T.teal, 0.95);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
    }

    // Callout pill in open bottom-right corner
    const pillLines = [
      { text: `m = ${m}  →  FWER = ${(fwerNow * 100).toFixed(1)}%`, color: rgba(T.crimson, 0.95) },
      { text: `E[false alarms] = ${(m * alpha).toFixed(2)}`, color: rgba(T.muted, 1) },
    ];
    if (s1.batchRuns > 0) {
      const emp = s1.batchAnyHit / s1.batchRuns;
      pillLines.push({
        text: `Sim (${s1.batchRuns}): ${(emp * 100).toFixed(1)}% hit`,
        color: rgba(T.teal, 0.95),
      });
    }
    const pillY = fwerNow < 0.45 ? ry + 8 : ry + rh - (pillLines.length * 15 + 14);
    drawTextPill(ctx, pillLines, rx + rw - 6, pillY, rgba(T.surface, 0.92), rgba(T.border, 0.9), 'right', 15);

    // X-axis ticks
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const mm of [1, 20, 40, 60, 80, 100]) {
      ctx.fillText(String(mm), toRX(mm), ry + rh + 15);
    }
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('Number of simultaneous tests m', rx + rw / 2, ry + rh + 30);

    // Optional mini histogram of hits across simulated universes
    if (s1.batchRuns > 0) {
      const hy = ry + rh + 42;
      const hh = 28;
      const bw = rw / 10;
      const maxC = Math.max(1, ...s1.batchHist);
      ctx.fillStyle = rgba(T.subtle, 0.95);
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('Hits:', rx - 6, hy + 18);
      for (let b = 0; b < 10; b++) {
        const barH = (s1.batchHist[b] / maxC) * (hh - 2);
        const bx = rx + b * bw + 2;
        ctx.fillStyle = b === 0 ? rgba(T.teal, 0.8) : rgba(T.crimson, 0.78);
        ctx.fillRect(bx, hy + hh - barH, Math.max(2, bw - 4), Math.max(1, barH));
        ctx.fillStyle = rgba(T.muted, 1);
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(b === 9 ? '9+' : String(b), bx + (bw - 4) / 2, hy + hh + 11);
      }
    }

    // DOM readouts
    valMt1M.textContent = String(m);
    valMt1Alpha.textContent = alpha.toFixed(3);
    const batchText =
      s1.batchRuns > 0
        ? ` · ${s1.batchRuns.toLocaleString()} universes: ${((s1.batchAnyHit / s1.batchRuns) * 100).toFixed(1)}% hit (avg ${(s1.batchTotalHits / s1.batchRuns).toFixed(2)}, max ${s1.batchMaxHits})`
        : '';
    mt1Readout.textContent = `Current throw: ${hits}/${m} false alarms (min p = ${formatP(minP)}) · Exact FWER = ${(fwerNow * 100).toFixed(1)}%${batchText}`;
    mt1Eq.innerHTML = renderInlineMath(
      `m = ${m},\\; \\hl{false-alarm-gate}{crimson}{\\alpha = ${alpha.toFixed(3)}} \\implies \\mathrm{FWER} = 1 - \\hl{all-null-survival}{amber}{(${(1 - alpha).toFixed(3)})^{${m}}} = \\mathbf{${(fwerNow * 100).toFixed(1)}\\%}, \\quad \\mathbb{E}[\\text{false alarms}] = ${(m * alpha).toFixed(2)}`,
    );
  }

  mt1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mt1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s1.m = Number(btn.dataset.m);
      slMt1M.value = String(s1.m);
      resetS1BatchOnly();
      generateS1Universe();
      triggerS1Flash();
    });
  });
  btnMt1New.addEventListener('click', () => {
    s1.seed += 31;
    generateS1Universe();
    triggerS1Flash();
  });
  btnMt1Batch.addEventListener('click', () => {
    runS1Batch1000();
  });
  btnMt1Reset.addEventListener('click', () => {
    s1.m = 20;
    s1.alpha = 0.05;
    slMt1M.value = '20';
    slMt1Alpha.value = '0.050';
    mt1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === '20' ? 'true' : 'false'));
    initDefaultS1();
    drawNullStage();
  });
  slMt1M.addEventListener('input', () => {
    s1.m = Number(slMt1M.value);
    mt1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.m) === s1.m ? 'true' : 'false'));
    resetS1BatchOnly();
    generateS1Universe();
    drawNullStage();
  });
  slMt1Alpha.addEventListener('input', () => {
    s1.alpha = Number(slMt1Alpha.value);
    resetS1BatchOnly();
    generateS1Universe();
    drawNullStage();
  });

  // =========================================================================
  // Stage 02 — Sorted p-Value Ramp: Bonferroni Wall vs. BH Slope
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-mt-bh');
  const mt2PresetBtns = qa<HTMLButtonElement>('.mt2-preset');
  const btnMt2Zoom = q<HTMLButtonElement>('#btn-mt2-zoom');
  const btnMt2Reseed = q<HTMLButtonElement>('#btn-mt2-reseed');
  const slMt2M = q<HTMLInputElement>('#sl-mt2-m');
  const slMt2Sig = q<HTMLInputElement>('#sl-mt2-sig');
  const slMt2Mu = q<HTMLInputElement>('#sl-mt2-mu');
  const slMt2Q = q<HTMLInputElement>('#sl-mt2-q');
  const valMt2M = q<HTMLElement>('#val-mt2-m');
  const valMt2Sig = q<HTMLElement>('#val-mt2-sig');
  const valMt2Mu = q<HTMLElement>('#val-mt2-mu');
  const valMt2Q = q<HTMLElement>('#val-mt2-q');
  const mt2Readout = q<HTMLElement>('#mt2-readout');
  const mt2Eq = q<HTMLElement>('#mt2-eq');

  const s2 = {
    m: 40,
    sigShare: 0.25,
    mu: 2.8,
    q: 0.1,
    zoom: true,
    seed: 31,
  };

  interface BhResult {
    sorted: Array<{ p: number; isSig: boolean }>;
    kSig: number;
    Hm: number;
    kRaw: number;
    kBh: number;
    kBy: number;
    kBon: number;
    drawStats: {
      raw: { tp: number; fp: number; fdp: number; pwr: number };
      bh: { tp: number; fp: number; fdp: number; pwr: number };
      by: { tp: number; fp: number; fdp: number; pwr: number };
      bon: { tp: number; fp: number; fdp: number; pwr: number };
    };
    mc: {
      rawFdr: number;
      rawPwr: number;
      bhFdr: number;
      bhPwr: number;
      byFdr: number;
      byPwr: number;
      bonFdr: number;
      bonPwr: number;
    };
  }

  function stepUpCount(sorted: Array<{ p: number; isSig: boolean }>, thrAt: (k: number) => number): number {
    let kStar = 0;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].p <= thrAt(i + 1)) kStar = i + 1;
    }
    return kStar;
  }

  function scoreCutoff(sorted: Array<{ p: number; isSig: boolean }>, kStar: number, kSig: number) {
    let tp = 0;
    let fp = 0;
    for (let i = 0; i < kStar; i++) {
      if (sorted[i].isSig) tp++;
      else fp++;
    }
    return {
      tp,
      fp,
      fdp: kStar > 0 ? fp / kStar : 0,
      pwr: kSig > 0 ? tp / kSig : 0,
    };
  }

  function simulateBh(): BhResult {
    const m = s2.m;
    const kSig = Math.round(m * s2.sigShare);
    const Hm = harmonicNumber(m);
    const q = s2.q;
    const rng = createSeededRng(s2.seed + m * 19 + kSig * 7);

    // Single visible universe
    const items: Array<{ p: number; isSig: boolean }> = [];
    for (let i = 0; i < m; i++) {
      const isSig = i < kSig;
      const z = standardNormalSample(rng) + (isSig ? s2.mu : 0);
      items.push({ p: twoSidedP(z), isSig });
    }
    items.sort((a, b) => a.p - b.p);

    const kRaw = stepUpCount(items, () => q);
    const kBh = stepUpCount(items, (k) => (k / m) * q);
    const kBy = stepUpCount(items, (k) => (k / (m * Hm)) * q);
    const kBon = stepUpCount(items, () => q / m);

    // Fast deterministic 200-trial MC average (always uses fixed seed base so slider comparisons stay smooth)
    const trials = 200;
    const mcRng = createSeededRng(2026);
    let rawFdr = 0;
    let rawPwr = 0;
    let bhFdr = 0;
    let bhPwr = 0;
    let byFdr = 0;
    let byPwr = 0;
    let bonFdr = 0;
    let bonPwr = 0;
    const tmp: Array<{ p: number; isSig: boolean }> = new Array(m);

    for (let t = 0; t < trials; t++) {
      for (let i = 0; i < m; i++) {
        const isSig = i < kSig;
        const z = standardNormalSample(mcRng) + (isSig ? s2.mu : 0);
        tmp[i] = { p: twoSidedP(z), isSig };
      }
      tmp.sort((a, b) => a.p - b.p);
      const r1 = scoreCutoff(tmp, stepUpCount(tmp, () => q), kSig);
      const r2 = scoreCutoff(tmp, stepUpCount(tmp, (k) => (k / m) * q), kSig);
      const r3 = scoreCutoff(tmp, stepUpCount(tmp, (k) => (k / (m * Hm)) * q), kSig);
      const r4 = scoreCutoff(tmp, stepUpCount(tmp, () => q / m), kSig);
      rawFdr += r1.fdp;
      rawPwr += r1.pwr;
      bhFdr += r2.fdp;
      bhPwr += r2.pwr;
      byFdr += r3.fdp;
      byPwr += r3.pwr;
      bonFdr += r4.fdp;
      bonPwr += r4.pwr;
    }

    return {
      sorted: items,
      kSig,
      Hm,
      kRaw,
      kBh,
      kBy,
      kBon,
      drawStats: {
        raw: scoreCutoff(items, kRaw, kSig),
        bh: scoreCutoff(items, kBh, kSig),
        by: scoreCutoff(items, kBy, kSig),
        bon: scoreCutoff(items, kBon, kSig),
      },
      mc: {
        rawFdr: rawFdr / trials,
        rawPwr: rawPwr / trials,
        bhFdr: bhFdr / trials,
        bhPwr: bhPwr / trials,
        byFdr: byFdr / trials,
        byPwr: byPwr / trials,
        bonFdr: bonFdr / trials,
        bonPwr: bonPwr / trials,
      },
    };
  }

  function drawBhStage(): void {
    const approxW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const L = layoutTwoPanels(approxW, 12, 14, 365, 300, 275);
    syncCanvasHeight(s2Canvas, L.totalH);
    const { ctx, w, h } = fitCanvas(s2Canvas, L.totalH);
    ctx.clearRect(0, 0, w, h);

    const res = simulateBh();
    const m = s2.m;
    const q = s2.q;
    const pi0 = 1 - res.kSig / m;

    const cardBg = rgba(T.card, 0.96);
    const borderCol = rgba(T.border, 0.95);
    drawPanelFrame(ctx, L.left.x, L.left.y, L.left.w, L.left.h, cardBg, borderCol);
    drawPanelFrame(ctx, L.right.x, L.right.y, L.right.w, L.right.h, cardBg, borderCol);

    // ---- LEFT PANEL: Sorted p-value ramp ----
    const lBox = L.left;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s2.zoom ? 'Sorted p-Value Ramp (Zoomed Action Zone)' : 'Sorted p-Value Ramp (Full [0, 1])',
      lBox.x + 14,
      lBox.y + 22,
    );

    const pL = 48;
    const pR = 16;
    const pT = 38;
    const pB = 42;
    const px = lBox.x + pL;
    const py = lBox.y + pT;
    const pw = lBox.w - pL - pR;
    const ph = lBox.h - pT - pB;

    const xMax = s2.zoom ? Math.min(m, Math.max(16, res.kBh + 10, res.kSig + 10, Math.round(m * 0.55))) : m;
    const yMax = s2.zoom ? clamp((xMax / m) * q * 1.38, 0.03, 0.35) : 1.0;

    const toX = (k: number) => px + (k / xMax) * pw;
    const toY = (p: number) => py + (1 - clamp(p / yMax, 0, 1)) * ph;
    const s2Hl = activeHl && S2_HL_KEYS.has(activeHl) ? activeHl : null;

    // Shaded discovery zone [0, kBh]
    if (res.kBh > 0) {
      const kEnd = toX(Math.min(res.kBh, xMax));
      ctx.fillStyle = rgba(T.teal, s2Hl === 'bh-ceiling' ? 0.22 : s2Hl ? 0.06 : 0.11);
      ctx.fillRect(px, py, Math.max(0, kEnd - px), ph);
    }

    // Horizontal grid
    ctx.strokeStyle = rgba(T.border, 0.45);
    ctx.lineWidth = 1;
    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const yv = (i / yTicks) * yMax;
      const yy = toY(yv);
      ctx.beginPath();
      ctx.moveTo(px, yy);
      ctx.lineTo(px + pw, yy);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(yMax < 0.12 ? yv.toFixed(3) : yv.toFixed(2), px - 6, yy + 4);
    }

    // Clip curves & dots strictly inside plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(px - 4, py - 4, pw + 8, ph + 8);
    ctx.clip();

    // BY conservative ramp (dotted)
    if (s2Hl === 'by-harmonic') {
      ctx.strokeStyle = rgba(T.purple, 0.26);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(0));
      ctx.lineTo(toX(xMax), toY((xMax / (m * res.Hm)) * q));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.purple, s2Hl === 'by-harmonic' ? 1.0 : s2Hl ? 0.28 : 0.85);
    ctx.lineWidth = s2Hl === 'by-harmonic' ? 3.2 : 1.6;
    ctx.setLineDash(s2Hl === 'by-harmonic' ? [3, 3] : [2, 3]);
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0));
    ctx.lineTo(toX(xMax), toY((xMax / (m * res.Hm)) * q));
    ctx.stroke();
    ctx.setLineDash([]);

    // Bonferroni flat wall (dashed)
    const bonY = toY(q / m);
    ctx.strokeStyle = rgba(T.amber, s2Hl ? 0.3 : 0.95);
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(px, bonY);
    ctx.lineTo(px + pw, bonY);
    ctx.stroke();
    ctx.setLineDash([]);

    // BH rising ramp (bold solid)
    if (s2Hl === 'bh-ramp') {
      ctx.strokeStyle = rgba(T.blue, 0.24);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(0));
      ctx.lineTo(toX(xMax), toY((xMax / m) * q));
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.blue, s2Hl === 'bh-ramp' ? 1.0 : s2Hl ? 0.32 : 0.95);
    ctx.lineWidth = s2Hl === 'bh-ramp' ? 3.6 : 2.4;
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(0));
    ctx.lineTo(toX(xMax), toY((xMax / m) * q));
    ctx.stroke();

    // Cutoff intersection marker on BH ramp
    if (s2Hl === 'bh-ramp' && res.kBh > 0 && res.kBh <= xMax) {
      const ix = toX(res.kBh);
      const iy = toY((res.kBh / m) * q);
      ctx.fillStyle = rgba(T.blue, 0.28);
      ctx.beginPath();
      ctx.arc(ix, iy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(T.blue, 1.0);
      ctx.beginPath();
      ctx.arc(ix, iy, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Step-up cutoff vertical line
    if (res.kBh > 0 && res.kBh <= xMax) {
      const cx = toX(res.kBh);
      if (s2Hl === 'bh-ceiling') {
        ctx.strokeStyle = rgba(T.teal, 0.24);
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx, py);
        ctx.lineTo(cx, py + ph);
        ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.teal, s2Hl === 'bh-ceiling' ? 1.0 : 0.8);
      ctx.lineWidth = s2Hl === 'bh-ceiling' ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, py);
      ctx.lineTo(cx, py + ph);
      ctx.stroke();
    }

    // Plot sorted p_(k) dots (color + shape differentiated!)
    const dotR = xMax > 70 ? 3.0 : xMax > 40 ? 3.8 : 4.5;
    for (let i = 0; i < Math.min(m, xMax); i++) {
      const item = res.sorted[i];
      const rank = i + 1;
      const kept = rank <= res.kBh;
      const clippedTop = item.p > yMax;
      const dx = toX(rank);
      const dy = clippedTop ? py + 3 : toY(item.p);

      if (kept && item.isSig) {
        // True Positive: filled teal circle
        ctx.fillStyle = rgba(T.teal, 0.95);
        ctx.beginPath();
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      } else if (kept && !item.isSig) {
        // False Discovery: crimson diamond
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = rgba(T.crimson, 0.95);
        ctx.fillRect(-dotR, -dotR, dotR * 2, dotR * 2);
        ctx.restore();
      } else if (!kept && item.isSig) {
        // Missed Signal: amber hollow circle
        ctx.strokeStyle = rgba(T.amber, 0.95);
        ctx.fillStyle = rgba(T.card, 0.95);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // True Null kept: muted dot
        ctx.fillStyle = rgba(T.subtle, clippedTop ? 0.35 : 0.65);
        ctx.beginPath();
        ctx.arc(dx, dy, dotR * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Line labels directly near curves (kept uncluttered)
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.blue, s2Hl && s2Hl !== 'bh-ramp' ? 0.35 : 0.95);
    ctx.textAlign = 'right';
    const bhLblY = clamp(toY((xMax / m) * q) - 7, py + 12, py + ph - 26);
    ctx.fillText('BH ramp', px + pw - 4, bhLblY);

    if (s2Hl === 'by-harmonic') {
      const byLblY = clamp(toY((xMax / (m * res.Hm)) * q) - 6, py + 14, py + ph - 10);
      ctx.fillStyle = rgba(T.purple, 1.0);
      ctx.textAlign = 'right';
      ctx.fillText(`BY = BH / H_${m} (÷${res.Hm.toFixed(2)})`, px + pw - 4, byLblY);
    }

    ctx.fillStyle = rgba(T.amber, s2Hl ? 0.35 : 0.95);
    ctx.textAlign = 'left';
    const bonLblY = clamp(bonY - 5, py + 12, py + ph - 6);
    ctx.fillText(`Bonf q/m=${(q / m).toFixed(4)}`, px + 4, bonLblY);

    if (res.kBh > 0 && res.kBh <= xMax) {
      ctx.fillStyle = rgba(T.teal, 0.95);
      ctx.textAlign = res.kBh > xMax * 0.75 ? 'right' : 'left';
      const offX = res.kBh > xMax * 0.75 ? -4 : 4;
      ctx.fillText(`k*=${res.kBh}`, toX(res.kBh) + offX, py + 13);
    }

    // Axes
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.lineTo(px + pw, py + ph);
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + ph);
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    const stepX = xMax <= 30 ? 5 : xMax <= 60 ? 10 : 20;
    for (let k = stepX; k <= xMax; k += stepX) {
      ctx.fillText(String(k), toX(k), py + ph + 15);
    }
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillText('Sorted rank k  (1 to m)', px + pw / 2, py + ph + 32);

    ctx.save();
    ctx.translate(lBox.x + 15, py + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Sorted p_(k)', 0, 0);
    ctx.restore();

    // ---- RIGHT PANEL: Method Comparison (200-trial avg FDR & Power) ----
    const rBox = L.right;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('200-Trial Avg: FDR vs. Power', rBox.x + 14, rBox.y + 22);

    const methods = [
      { label: 'Unadj', fdr: res.mc.rawFdr, pwr: res.mc.rawPwr, kNow: res.kRaw, tp: res.drawStats.raw.tp, fp: res.drawStats.raw.fp, col: T.crimson },
      { label: 'BH (FDR)', fdr: res.mc.bhFdr, pwr: res.mc.bhPwr, kNow: res.kBh, tp: res.drawStats.bh.tp, fp: res.drawStats.bh.fp, col: T.blue },
      { label: 'BY (corr)', fdr: res.mc.byFdr, pwr: res.mc.byPwr, kNow: res.kBy, tp: res.drawStats.by.tp, fp: res.drawStats.by.fp, col: T.purple },
      { label: 'Bonf', fdr: res.mc.bonFdr, pwr: res.mc.bonPwr, kNow: res.kBon, tp: res.drawStats.bon.tp, fp: res.drawStats.bon.fp, col: T.amber },
    ];

    const rpX = rBox.x + 68;
    const rpW = rBox.w - 84;
    const topSecY = rBox.y + 44;
    const barGap = 24;

    // Section A: Average FDR with target q vertical line
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`AVG FALSE DISCOVERY RATE  (target q = ${(q * 100).toFixed(0)}%)`, rBox.x + 14, topSecY - 6);

    const fdrScale = Math.max(0.35, q * 2.2, res.mc.rawFdr * 1.15);
    const qLineX = rpX + (q / fdrScale) * rpW;

    methods.forEach((mt, idx) => {
      const by = topSecY + idx * barGap + 4;
      const isFocus =
        (s2Hl === 'bh-ramp' && idx === 1) ||
        (s2Hl === 'bh-ceiling' && idx === 1) ||
        (s2Hl === 'by-harmonic' && idx === 2);
      const dim = s2Hl !== null && !isFocus;
      ctx.fillStyle = rgba(T.fg, dim ? 0.42 : 0.88);
      ctx.font = isFocus ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(mt.label, rpX - 8, by + 11);

      ctx.fillStyle = rgba(T.border, dim ? 0.25 : 0.4);
      ctx.fillRect(rpX, by, rpW, 13);
      const bw = clamp((mt.fdr / fdrScale) * rpW, 0, rpW);
      ctx.fillStyle = rgba(mt.fdr > q + 0.005 ? T.crimson : mt.col, dim ? 0.36 : 0.92);
      ctx.fillRect(rpX, by, bw, 13);
      if (isFocus) {
        ctx.strokeStyle = rgba(mt.col, 0.95);
        ctx.lineWidth = 2;
        ctx.strokeRect(rpX - 1, by - 1, Math.max(2, bw + 2), 15);
      }

      ctx.fillStyle = rgba(T.fg, dim ? 0.45 : 0.92);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = bw > rpW - 42 ? 'right' : 'left';
      const tx = bw > rpW - 42 ? rpX + bw - 4 : rpX + bw + 5;
      ctx.fillText(`${(mt.fdr * 100).toFixed(1)}%`, tx, by + 10);
    });

    // Target q dashed vertical guide
    if (s2Hl === 'bh-ceiling') {
      ctx.strokeStyle = rgba(T.teal, 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(qLineX, topSecY);
      ctx.lineTo(qLineX, topSecY + 4 * barGap - 6);
      ctx.stroke();

      // Exact π₀ q ceiling line
      const pi0qX = rpX + ((pi0 * q) / fdrScale) * rpW;
      ctx.strokeStyle = rgba(T.teal, 0.95);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pi0qX, topSecY);
      ctx.lineTo(pi0qX, topSecY + 4 * barGap - 6);
      ctx.stroke();

      ctx.fillStyle = rgba(T.teal, 0.98);
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`π₀q=${(pi0 * q * 100).toFixed(1)}%`, pi0qX - 3, topSecY + 4 * barGap + 4);
      ctx.textAlign = 'left';
      ctx.fillText(`q=${(q * 100).toFixed(0)}%`, qLineX + 3, topSecY + 4 * barGap + 4);
    }
    ctx.strokeStyle = rgba(T.teal, s2Hl === 'bh-ceiling' ? 1.0 : 0.95);
    ctx.lineWidth = s2Hl === 'bh-ceiling' ? 2.4 : 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(qLineX, topSecY);
    ctx.lineTo(qLineX, topSecY + 4 * barGap - 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Section B: Statistical Power
    const pwrSecY = topSecY + 4 * barGap + 24;
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(res.kSig > 0 ? 'AVG POWER (SHARE OF TRUE SIGNALS FOUND)' : 'POWER N/A (ALL NULLS — 0 SIGNALS)', rBox.x + 14, pwrSecY - 6);

    methods.forEach((mt, idx) => {
      const by = pwrSecY + idx * barGap + 4;
      const isFocus =
        (s2Hl === 'bh-ramp' && idx === 1) ||
        (s2Hl === 'by-harmonic' && idx === 2);
      const dim = (s2Hl === 'bh-ramp' || s2Hl === 'by-harmonic') && !isFocus;
      ctx.fillStyle = rgba(T.fg, dim ? 0.42 : 0.88);
      ctx.font = isFocus ? '700 10.5px system-ui, -apple-system, sans-serif' : '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(mt.label, rpX - 8, by + 11);

      ctx.fillStyle = rgba(T.border, dim ? 0.25 : 0.4);
      ctx.fillRect(rpX, by, rpW, 13);
      const bw = res.kSig > 0 ? clamp(mt.pwr * rpW, 0, rpW) : 0;
      ctx.fillStyle = rgba(mt.col, dim ? 0.36 : 0.92);
      ctx.fillRect(rpX, by, bw, 13);
      if (isFocus && res.kSig > 0) {
        ctx.strokeStyle = rgba(mt.col, 0.95);
        ctx.lineWidth = 2;
        ctx.strokeRect(rpX - 1, by - 1, Math.max(2, bw + 2), 15);
      }

      ctx.fillStyle = rgba(T.fg, dim ? 0.45 : 0.92);
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = bw > rpW - 42 ? 'right' : 'left';
      const tx = bw > rpW - 42 ? rpX + bw - 4 : rpX + bw + 5;
      ctx.fillText(res.kSig > 0 ? `${(mt.pwr * 100).toFixed(1)}%` : '—', tx, by + 10);
    });

    // Current single-draw footer summary
    const footY = rBox.y + rBox.h - 24;
    ctx.fillStyle = rgba(T.surface, 0.92);
    roundRect(ctx, rBox.x + 12, footY - 12, rBox.w - 24, 24, 5);
    ctx.fill();
    ctx.fillStyle = rgba(T.fg, 0.92);
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `This draw: BH ${res.drawStats.bh.tp}TP/${res.drawStats.bh.fp}FP · Bonf ${res.drawStats.bon.tp}TP/${res.drawStats.bon.fp}FP`,
      rBox.x + rBox.w / 2,
      footY + 3,
    );

    // DOM updates
    valMt2M.textContent = String(m);
    valMt2Sig.textContent = s2.sigShare.toFixed(2);
    valMt2Mu.textContent = s2.mu.toFixed(1);
    valMt2Q.textContent = q.toFixed(2);

    const pwrGain = (res.mc.bhPwr - res.mc.bonPwr) * 100;
    mt2Readout.textContent = `This draw: BH k*=${res.kBh} (${res.drawStats.bh.tp} TP, ${res.drawStats.bh.fp} FP, FDP=${(res.drawStats.bh.fdp * 100).toFixed(1)}%) vs Bonf k=${res.kBon} (${res.drawStats.bon.tp} TP, ${res.drawStats.bon.fp} FP) · Avg power gain: ${pwrGain >= 0 ? '+' : ''}${pwrGain.toFixed(1)} pp · H_${m}=${res.Hm.toFixed(2)}`;
    mt2Eq.innerHTML = renderInlineMath(
      `\\mathbb{E}[\\mathrm{FDP}_{\\mathrm{BH}}] \\le \\hl{bh-ceiling}{teal}{\\pi_0 q = ${(pi0 * q).toFixed(3)}} \\quad (\\text{sim: } ${res.mc.bhFdr.toFixed(3)}), \\qquad \\text{Bonf wall } \\frac{q}{m} = ${(q / m).toFixed(4)}, \\qquad \\hl{by-harmonic}{purple}{H_{${m}} = ${res.Hm.toFixed(2)}}`,
    );
  }

  const BH_PRESETS: Record<string, { m: number; sigShare: number; mu: number; q: number }> = {
    balanced: { m: 40, sigShare: 0.25, mu: 2.8, q: 0.1 },
    sparse: { m: 80, sigShare: 0.1, mu: 3.1, q: 0.1 },
    rich: { m: 40, sigShare: 0.5, mu: 2.4, q: 0.1 },
    null: { m: 40, sigShare: 0.0, mu: 2.8, q: 0.1 },
  };

  mt2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = BH_PRESETS[btn.dataset.preset ?? 'balanced'];
      if (!p) return;
      mt2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s2.m = p.m;
      s2.sigShare = p.sigShare;
      s2.mu = p.mu;
      s2.q = p.q;
      slMt2M.value = String(p.m);
      slMt2Sig.value = p.sigShare.toFixed(2);
      slMt2Mu.value = p.mu.toFixed(1);
      slMt2Q.value = p.q.toFixed(2);
      drawBhStage();
    });
  });
  btnMt2Zoom.addEventListener('click', () => {
    s2.zoom = !s2.zoom;
    btnMt2Zoom.setAttribute('aria-pressed', s2.zoom ? 'true' : 'false');
    btnMt2Zoom.textContent = s2.zoom ? 'Zoom Action' : 'Full [0, 1]';
    drawBhStage();
  });
  btnMt2Reseed.addEventListener('click', () => {
    s2.seed += 29;
    drawBhStage();
  });
  const syncBhPresetHighlight = () => {
    mt2PresetBtns.forEach((b) => {
      const p = BH_PRESETS[b.dataset.preset ?? ''];
      const match =
        p &&
        p.m === s2.m &&
        Math.abs(p.sigShare - s2.sigShare) < 1e-4 &&
        Math.abs(p.mu - s2.mu) < 1e-4 &&
        Math.abs(p.q - s2.q) < 1e-4;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  };
  slMt2M.addEventListener('input', () => {
    s2.m = Number(slMt2M.value);
    syncBhPresetHighlight();
    drawBhStage();
  });
  slMt2Sig.addEventListener('input', () => {
    s2.sigShare = Number(slMt2Sig.value);
    syncBhPresetHighlight();
    drawBhStage();
  });
  slMt2Mu.addEventListener('input', () => {
    s2.mu = Number(slMt2Mu.value);
    syncBhPresetHighlight();
    drawBhStage();
  });
  slMt2Q.addEventListener('input', () => {
    s2.q = Number(slMt2Q.value);
    syncBhPresetHighlight();
    drawBhStage();
  });

  // =========================================================================
  // Stage 03 — Base-Rate Bayes Scissors & Peeking vs. Invariant Bayes Factors
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-mt-bayes');
  const mt3PresetBtns = qa<HTMLButtonElement>('.mt3-preset');
  const mt3ModeBtns = qa<HTMLButtonElement>('.mt3-mode');
  const slMt3Pi0 = q<HTMLInputElement>('#sl-mt3-pi0');
  const slMt3Pwr = q<HTMLInputElement>('#sl-mt3-pwr');
  const slMt3K = q<HTMLInputElement>('#sl-mt3-k');
  const slMt3B = q<HTMLInputElement>('#sl-mt3-b');
  const valMt3Pi0 = q<HTMLElement>('#val-mt3-pi0');
  const valMt3Pwr = q<HTMLElement>('#val-mt3-pwr');
  const valMt3K = q<HTMLElement>('#val-mt3-k');
  const valMt3B = q<HTMLElement>('#val-mt3-b');
  const mt3Readout = q<HTMLElement>('#mt3-readout');
  const mt3Eq = q<HTMLElement>('#mt3-eq');

  // Precompute exact deterministic sequential-peeking curves (M = 1,200 null streams, N = 200 pairs, tau = 0.50)
  const S3_N = 200;
  const S3_M = 1000;
  const S3_TAU = 0.5;
  const S3_ZC = 1.959964;
  const S3_DM = new Array<Float32Array>(S3_M);
  const S3_S2 = new Float32Array(S3_N);
  const S3_SQRT_S2 = new Float32Array(S3_N);
  for (let i = 0; i < S3_N; i++) {
    S3_S2[i] = 2 / (i + 1);
    S3_SQRT_S2[i] = Math.sqrt(S3_S2[i]);
  }
  {
    const rng = createSeededRng(4242);
    const stepSd = Math.sqrt(2);
    for (let u = 0; u < S3_M; u++) {
      const arr = new Float32Array(S3_N);
      let sum = 0;
      for (let i = 0; i < S3_N; i++) {
        sum += standardNormalSample(rng) * stepSd;
        arr[i] = sum / (i + 1);
      }
      S3_DM[u] = arr;
    }
  }

  function lookIndices(K: number): number[] {
    if (K <= 1) return [S3_N - 1];
    const set = new Set<number>();
    for (let j = 0; j < K; j++) {
      const val = Math.round(S3_N / K + (j * (S3_N - S3_N / K)) / (K - 1));
      set.add(clamp(val - 1, 0, S3_N - 1));
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  function computePeekingCurve(B: number): { peekFp: number[]; forkFp: number[]; bfHit: number[] } {
    const peekFp: number[] = [];
    const forkFp: number[] = [];
    const bfHit: number[] = [];
    const logB = Math.log(B);
    const tau2 = S3_TAU * S3_TAU;

    for (let K = 1; K <= 20; K++) {
      const idx = lookIndices(K);
      let pk = 0;
      let bh = 0;
      for (let u = 0; u < S3_M; u++) {
        const dm = S3_DM[u];
        let hitP = false;
        let hitB = false;
        for (let j = 0; j < idx.length; j++) {
          const i = idx[j];
          const d = dm[i];
          const sig2 = S3_S2[i];
          if (!hitP && Math.abs(d) / S3_SQRT_S2[i] > S3_ZC) hitP = true;
          if (!hitB) {
            const lbf = 0.5 * Math.log(sig2 / (sig2 + tau2)) + ((d * d) / (2 * sig2)) * (tau2 / (sig2 + tau2));
            if (lbf >= logB) hitB = true;
          }
          if (hitP && hitB) break;
        }
        if (hitP) pk++;
        if (hitB) bh++;
      }
      peekFp.push(pk / S3_M);
      forkFp.push(1 - Math.pow(0.95, K));
      bfHit.push(bh / S3_M);
    }
    return { peekFp, forkFp, bfHit };
  }

  const s3 = {
    pi0: 0.9,
    pwr: 0.8,
    K: 1,
    B: 10,
    mode: 'peek' as 'peek' | 'fork',
    cachedB: -1,
    curve: null as { peekFp: number[]; forkFp: number[]; bfHit: number[] } | null,
  };

  function getCurve() {
    if (s3.cachedB !== s3.B || !s3.curve) {
      s3.cachedB = s3.B;
      s3.curve = computePeekingCurve(s3.B);
    }
    return s3.curve;
  }

  function drawBayesStage(): void {
    const approxW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const L = layoutTwoPanels(approxW, 12, 14, 365, 295, 275);
    syncCanvasHeight(s3Canvas, L.totalH);
    const { ctx, w, h } = fitCanvas(s3Canvas, L.totalH);
    ctx.clearRect(0, 0, w, h);

    const curve = getCurve();
    const alphaEff = s3.mode === 'peek' ? curve.peekFp[s3.K - 1] : curve.forkFp[s3.K - 1];
    const bfRateNow = curve.bfHit[s3.K - 1];
    const villeBound = 1 / s3.B;

    const tpMass = (1 - s3.pi0) * s3.pwr;
    const fpMass = s3.pi0 * alphaEff;
    const totalSig = tpMass + fpMass;
    const fdrBayes = totalSig > 0 ? fpMass / totalSig : 0;

    const cardBg = rgba(T.card, 0.96);
    const borderCol = rgba(T.border, 0.95);
    drawPanelFrame(ctx, L.left.x, L.left.y, L.left.w, L.left.h, cardBg, borderCol);
    drawPanelFrame(ctx, L.right.x, L.right.y, L.right.w, L.right.h, cardBg, borderCol);

    // ---- LEFT PANEL: Bayes-Scissors Unit Square & Sliced FDR Bar ----
    const s3Hl = activeHl && S3_HL_KEYS.has(activeHl) ? activeHl : null;
    const lBox = L.left;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Bayes Scissors: Who Is Inside "p < 0.05"?', lBox.x + 14, lBox.y + 22);

    const sqSize = Math.min(lBox.w - 48, lBox.h - 122, 195);
    const sqX = lBox.x + 22;
    const sqY = lBox.y + 44;

    const sigW = sqSize * (1 - s3.pi0);
    const nullW = sqSize - sigW;
    const tpH = sqSize * s3.pwr;
    const fpH = sqSize * alphaEff;

    // Background (non-significant / ignored outcomes)
    ctx.fillStyle = rgba(T.surface, 0.95);
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    // Missed true signals (bottom of signal column)
    ctx.fillStyle = rgba(T.teal, 0.14);
    ctx.fillRect(sqX, sqY, sigW, sqSize - tpH);

    // True positives (teal slab)
    ctx.fillStyle = rgba(T.teal, s3Hl === 'false-alarm-slab' ? 0.42 : 0.88);
    ctx.fillRect(sqX, sqY + sqSize - tpH, sigW, tpH);

    // True nulls kept (gray/subtle top of null column)
    ctx.fillStyle = rgba(T.border, 0.42);
    ctx.fillRect(sqX + sigW, sqY, nullW, sqSize - fpH);

    // False alarms (crimson slab)
    ctx.fillStyle = rgba(T.crimson, s3Hl === 'false-alarm-slab' ? 0.98 : 0.88);
    ctx.fillRect(sqX + sigW, sqY + sqSize - fpH, nullW, fpH);
    if (s3Hl === 'false-alarm-slab') {
      ctx.strokeStyle = rgba(T.crimson, 0.32);
      ctx.lineWidth = 7;
      ctx.strokeRect(sqX + sigW, sqY + sqSize - fpH, nullW, fpH);
      ctx.strokeStyle = rgba(T.crimson, 1.0);
      ctx.lineWidth = 2.4;
      ctx.strokeRect(sqX + sigW, sqY + sqSize - fpH, nullW, fpH);
    }

    // Divider & frame
    ctx.strokeStyle = rgba(T.fg, 0.72);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sqX, sqY, sqSize, sqSize);
    ctx.beginPath();
    ctx.moveTo(sqX + sigW, sqY);
    ctx.lineTo(sqX + sigW, sqY + sqSize);
    ctx.stroke();

    // Scissor cut label along bottom labels
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = rgba(T.teal, 0.95);
    ctx.textAlign = 'center';
    if (sigW >= 24) ctx.fillText(`1−π₀`, sqX + sigW / 2, sqY - 6);
    ctx.fillStyle = rgba(T.crimson, 0.95);
    ctx.fillText(`π₀ = ${(s3.pi0 * 100).toFixed(0)}%`, sqX + sigW + nullW / 2, sqY - 6);

    // Inside area tags when large enough
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    if (sigW >= 34 && tpH >= 20) {
      ctx.fillText(`TP`, sqX + sigW / 2, sqY + sqSize - tpH / 2 + 4);
    }
    if (nullW >= 36 && fpH >= 18) {
      ctx.fillText(`FP`, sqX + sigW + nullW / 2, sqY + sqSize - fpH / 2 + 4);
    }

    // Sliced bar RIGHT next to unit square (when room) or directly beneath
    const barX = sqX;
    const barY = sqY + sqSize + 24;
    const barW = lBox.w - 44;
    const barH = 26;

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('AFTER SLICING TO "SIGNIFICANT HITS":', barX, barY - 6);

    const fpBarW = barW * fdrBayes;
    const tpBarW = barW - fpBarW;
    ctx.fillStyle = rgba(T.teal, s3Hl === 'false-alarm-slab' ? 0.42 : 0.9);
    ctx.fillRect(barX, barY, tpBarW, barH);
    ctx.fillStyle = rgba(T.crimson, s3Hl === 'false-alarm-slab' ? 1.0 : 0.9);
    ctx.fillRect(barX + tpBarW, barY, fpBarW, barH);
    if (s3Hl === 'false-alarm-slab' && fpBarW > 1) {
      ctx.strokeStyle = rgba(T.crimson, 0.34);
      ctx.lineWidth = 6;
      ctx.strokeRect(barX + tpBarW, barY, fpBarW, barH);
    }
    ctx.strokeStyle = rgba(T.fg, 0.6);
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    if (tpBarW >= 62) {
      ctx.textAlign = 'center';
      ctx.fillText(`${((1 - fdrBayes) * 100).toFixed(1)}% real`, barX + tpBarW / 2, barY + 17);
    }
    if (fpBarW >= 62) {
      ctx.textAlign = 'center';
      ctx.fillText(`${(fdrBayes * 100).toFixed(1)}% false`, barX + tpBarW + fpBarW / 2, barY + 17);
    }

    // Bottom readout inside left panel
    ctx.fillStyle = fdrBayes >= 0.5 ? rgba(T.crimson, 0.95) : rgba(T.fg, 0.92);
    ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Posterior FDR = ${(fdrBayes * 100).toFixed(1)}%  (α_eff = ${(alphaEff * 100).toFixed(1)}%)`,
      barX,
      barY + barH + 18,
    );

    // Side callout to the right of the unit square when space permits
    const sideX = sqX + sqSize + 14;
    const sideAvail = lBox.x + lBox.w - 14 - sideX;
    if (sideAvail >= 82) {
      ctx.textAlign = 'left';
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.teal, 0.95);
      ctx.fillText(`TP slab:`, sideX, sqY + 26);
      ctx.fillText(`${(tpMass * 100).toFixed(2)}%`, sideX, sqY + 41);

      ctx.fillStyle = rgba(T.crimson, 0.95);
      ctx.fillText(`FP slab:`, sideX, sqY + 72);
      ctx.fillText(`${(fpMass * 100).toFixed(2)}%`, sideX, sqY + 87);

      ctx.fillStyle = rgba(T.muted, 1);
      ctx.fillText(`Prior odds:`, sideX, sqY + 118);
      ctx.fillText(`1 : ${(s3.pi0 / Math.max(0.001, 1 - s3.pi0)).toFixed(1)}`, sideX, sqY + 133);
    }

    // ---- RIGHT PANEL: Peeking / Forking-Paths Inflation vs. BF_10 Ville Bound ----
    const rBox = L.right;
    ctx.fillStyle = rgba(T.fg, 0.95);
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      s3.mode === 'peek' ? 'Sequential Peeks vs. BF₁₀ Ceiling' : 'Forking Paths vs. BF₁₀ Ceiling',
      rBox.x + 14,
      rBox.y + 22,
    );

    const rpL = 44;
    const rpR = 16;
    const rpT = 40;
    const rpB = 46;
    const rx = rBox.x + rpL;
    const ry = rBox.y + rpT;
    const rw = rBox.w - rpL - rpR;
    const rh = rBox.h - rpT - rpB;

    const yMaxR = s3.mode === 'peek' ? 0.4 : 0.75;
    const toRX = (kk: number) => rx + ((kk - 1) / 19) * rw;
    const toRY = (val: number) => ry + (1 - clamp(val / yMaxR, 0, 1)) * rh;

    // Horizontal grid
    ctx.strokeStyle = rgba(T.border, 0.45);
    ctx.lineWidth = 1;
    const gTicks = s3.mode === 'peek' ? [0, 0.1, 0.2, 0.3, 0.4] : [0, 0.2, 0.4, 0.6];
    for (const gv of gTicks) {
      const yy = toRY(gv);
      ctx.beginPath();
      ctx.moveTo(rx, yy);
      ctx.lineTo(rx + rw, yy);
      ctx.stroke();
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(gv * 100)}%`, rx - 6, yy + 4);
    }

    // Ville ceiling 1/B (dashed horizontal line)
    const vY = toRY(villeBound);
    if (s3Hl === 'ville-ceiling') {
      ctx.fillStyle = rgba(T.purple, 0.1);
      ctx.fillRect(rx, vY, rw, ry + rh - vY);
      ctx.strokeStyle = rgba(T.purple, 0.28);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(rx, vY);
      ctx.lineTo(rx + rw, vY);
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.purple, s3Hl === 'false-alarm-slab' ? 0.38 : 0.95);
    ctx.lineWidth = s3Hl === 'ville-ceiling' ? 2.8 : 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(rx, vY);
    ctx.lineTo(rx + rw, vY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active frequentist curve
    const freqArr = s3.mode === 'peek' ? curve.peekFp : curve.forkFp;
    if (s3Hl === 'false-alarm-slab') {
      ctx.strokeStyle = rgba(T.amber, 0.28);
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let k = 1; k <= 20; k++) {
        if (k === 1) ctx.moveTo(toRX(k), toRY(freqArr[k - 1]));
        else ctx.lineTo(toRX(k), toRY(freqArr[k - 1]));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = rgba(T.amber, s3Hl === 'ville-ceiling' ? 0.3 : 0.95);
    ctx.lineWidth = s3Hl === 'false-alarm-slab' ? 3.2 : 2.4;
    ctx.beginPath();
    for (let k = 1; k <= 20; k++) {
      if (k === 1) ctx.moveTo(toRX(k), toRY(freqArr[k - 1]));
      else ctx.lineTo(toRX(k), toRY(freqArr[k - 1]));
    }
    ctx.stroke();

    // Bayes factor hit rate curve
    ctx.strokeStyle = rgba(T.teal, s3Hl === 'false-alarm-slab' ? 0.32 : 0.95);
    ctx.lineWidth = s3Hl === 'ville-ceiling' ? 2.8 : 2.4;
    ctx.beginPath();
    for (let k = 1; k <= 20; k++) {
      if (k === 1) ctx.moveTo(toRX(k), toRY(curve.bfHit[k - 1]));
      else ctx.lineTo(toRX(k), toRY(curve.bfHit[k - 1]));
    }
    ctx.stroke();

    // Vertical marker at current K
    const kx = toRX(s3.K);
    ctx.strokeStyle = rgba(T.subtle, 0.65);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(kx, ry);
    ctx.lineTo(kx, ry + rh);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dots at K
    ctx.fillStyle = rgba(T.amber, 0.95);
    ctx.beginPath();
    ctx.arc(kx, toRY(alphaEff), 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = rgba(T.teal, 0.95);
    ctx.beginPath();
    ctx.arc(kx, toRY(bfRateNow), 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Inline Ville label
    ctx.fillStyle = rgba(T.purple, 0.95);
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Ville ≤ 1/${s3.B} (${(villeBound * 100).toFixed(1)}%)`, rx + rw - 4, clamp(vY - 5, ry + 11, ry + rh - 6));

    // Pill summarizing K
    drawTextPill(
      ctx,
      [
        { text: `K = ${s3.K} ${s3.mode === 'peek' ? 'looks' : 'specs'}`, color: rgba(T.fg, 0.95) },
        { text: `α_eff = ${(alphaEff * 100).toFixed(1)}%`, color: rgba(T.amber, 0.95) },
        { text: `BF≥${s3.B}: ${(bfRateNow * 100).toFixed(1)}%`, color: rgba(T.teal, 0.95) },
      ],
      rx + 6,
      ry + 6,
      rgba(T.surface, 0.92),
      rgba(T.border, 0.9),
      'left',
      14,
    );

    // Axes & ticks
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx, ry + rh);
    ctx.lineTo(rx + rw, ry + rh);
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, ry + rh);
    ctx.stroke();

    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (const kk of [1, 5, 10, 15, 20]) {
      ctx.fillText(String(kk), toRX(kk), ry + rh + 15);
    }
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      s3.mode === 'peek' ? 'Number of looks K (n = 1 to 200)' : 'Independent forking paths K',
      rx + rw / 2,
      ry + rh + 32,
    );

    // DOM updates
    valMt3Pi0.textContent = s3.pi0.toFixed(2);
    valMt3Pwr.textContent = s3.pwr.toFixed(2);
    valMt3K.textContent = String(s3.K);
    valMt3B.textContent = String(s3.B);

    mt3Readout.textContent = `Posterior FDR = ${(fdrBayes * 100).toFixed(1)}% · α_eff = ${(alphaEff * 100).toFixed(1)}% (K=${s3.K}) · BF₁₀ ≥ ${s3.B} false hit = ${(bfRateNow * 100).toFixed(1)}% (Ville ceiling ≤ ${(villeBound * 100).toFixed(1)}%)`;
    mt3Eq.innerHTML = renderInlineMath(
      `\\mathrm{FDR}_{\\mathrm{Bayes}} = \\frac{\\hl{false-alarm-slab}{crimson}{${s3.pi0.toFixed(2)} \\times ${alphaEff.toFixed(3)}}}{${s3.pi0.toFixed(2)} \\times ${alphaEff.toFixed(3)} + ${(1 - s3.pi0).toFixed(2)} \\times ${s3.pwr.toFixed(2)}} = \\mathbf{${(fdrBayes * 100).toFixed(1)}\\%}, \\quad \\hl{ville-ceiling}{purple}{1/B = ${(villeBound * 100).toFixed(1)}\\%}`,
    );
  }

  const B_PRESETS: Record<string, { pi0: number; pwr: number; K: number; mode?: 'peek' | 'fork' }> = {
    honest: { pi0: 0.5, pwr: 0.8, K: 1 },
    rare: { pi0: 0.9, pwr: 0.8, K: 1 },
    hacked: { pi0: 0.9, pwr: 0.8, K: 20, mode: 'peek' },
    longshot: { pi0: 0.95, pwr: 0.8, K: 1 },
  };

  mt3PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = B_PRESETS[btn.dataset.preset ?? 'rare'];
      if (!p) return;
      mt3PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3.pi0 = p.pi0;
      s3.pwr = p.pwr;
      s3.K = p.K;
      if (p.mode) {
        s3.mode = p.mode;
        mt3ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === s3.mode ? 'true' : 'false'));
      }
      slMt3Pi0.value = p.pi0.toFixed(2);
      slMt3Pwr.value = p.pwr.toFixed(2);
      slMt3K.value = String(p.K);
      drawBayesStage();
    });
  });

  mt3ModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mt3ModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3.mode = (btn.dataset.mode as 'peek' | 'fork') ?? 'peek';
      drawBayesStage();
    });
  });

  const syncBayesPresetHighlight = () => {
    mt3PresetBtns.forEach((b) => {
      const p = B_PRESETS[b.dataset.preset ?? ''];
      const match =
        p &&
        Math.abs(p.pi0 - s3.pi0) < 1e-4 &&
        Math.abs(p.pwr - s3.pwr) < 1e-4 &&
        p.K === s3.K;
      b.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  };
  slMt3Pi0.addEventListener('input', () => {
    s3.pi0 = Number(slMt3Pi0.value);
    syncBayesPresetHighlight();
    drawBayesStage();
  });
  slMt3Pwr.addEventListener('input', () => {
    s3.pwr = Number(slMt3Pwr.value);
    syncBayesPresetHighlight();
    drawBayesStage();
  });
  slMt3K.addEventListener('input', () => {
    s3.K = Number(slMt3K.value);
    syncBayesPresetHighlight();
    drawBayesStage();
  });
  slMt3B.addEventListener('input', () => {
    s3.B = Number(slMt3B.value);
    drawBayesStage();
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches(): void {
    q('#sw-mt1-null').style.background = rgba(T.blue, 0.8);
    q('#sw-mt1-fp').style.background = rgba(T.crimson, 0.95);
    q('#sw-mt1-fwer').style.background = rgba(T.amber, 0.95);
    q('#sw-mt1-emp').style.background = rgba(T.teal, 0.95);

    q('#sw-mt2-tp').style.background = rgba(T.teal, 0.95);
    q('#sw-mt2-fp').style.background = rgba(T.crimson, 0.95);
    q('#sw-mt2-fn').style.background = rgba(T.amber, 0.95);
    q('#sw-mt2-bh').style.background = rgba(T.blue, 0.95);
    q('#sw-mt2-bon').style.borderColor = rgba(T.amber, 0.95);
    q('#sw-mt2-by').style.borderColor = rgba(T.purple, 0.9);

    q('#sw-mt3-tp').style.background = rgba(T.teal, 0.92);
    q('#sw-mt3-fp').style.background = rgba(T.crimson, 0.92);
    q('#sw-mt3-freq').style.background = rgba(T.amber, 0.95);
    q('#sw-mt3-bf').style.background = rgba(T.teal, 0.95);
    q('#sw-mt3-ville').style.borderColor = rgba(T.purple, 0.9);
  }

  function redrawAll(): void {
    syncSwatches();
    drawNullStage();
    drawBhStage();
    drawBayesStage();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawNullStage();
    drawBhStage();
    drawBayesStage();
  });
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

  return () => {
    if (s1RafId !== null) {
      cancelAnimationFrame(s1RafId);
      s1RafId = null;
    }
    offMathHl();
    offTheme();
    offResize();
  };
}
