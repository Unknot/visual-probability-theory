import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'route-ab': {
    label: 'Route A → B',
    tip: 'First adopt prior $\\mathbb{P}(A)$, then combine with the conditional $\\mathbb{P}(B \\mid A)$ via $C_\\gamma(x, y) = x\\,y^{1+\\gamma}$.',
    color: 'blue',
  },
  'route-ba': {
    label: 'Route B → A',
    tip: 'First adopt marginal $\\mathbb{P}(B)$, then combine with Bayes-flipped $\\mathbb{P}(A \\mid B)$ via the same distorted rule $C_\\gamma$.',
    color: 'amber',
  },
  'cox-gap': {
    label: 'Contradiction Gap Δ(γ)',
    tip: 'Disagreement created purely by reversing the order of the same two facts; consistency forces $\\Delta(\\gamma) = 0$, which holds at $\\gamma = 0$.',
    color: 'crimson',
  },
  'prior-i1': {
    label: 'Doctor 1 Prior (I₁)',
    tip: 'General screening base rate $\\mathbb{P}(D \\mid I_1)$ converted to log-odds; different background knowledge sets a lower starting rung.',
    color: 'blue',
  },
  'prior-i2': {
    label: 'Doctor 2 Prior (I₂)',
    tip: 'Symptomatic clinic base rate $\\mathbb{P}(D \\mid I_2)$; starts higher on the exact same thermometer yet receives identical test steps.',
    color: 'purple',
  },
  'llr-step': {
    label: 'Additive Test Step ΔE',
    tip: 'Fixed shift added to both doctors per test: $10\\log_{10}(\\mathrm{sens}/\\mathrm{fpr})$ for (+), or $10\\log_{10}((1-\\mathrm{sens})/(1-\\mathrm{fpr}))$ for (−).',
    color: 'teal',
  },
  'wald-gate': {
    label: 'Wald Decision Gates',
    tip: 'Sequential stopping boundaries at $\\pm 20\\text{ dB}$ ($100{:}1$ odds, ~99.0% vs. ~1.0%); stop testing once your evidence crosses a gate.',
    color: 'amber',
  },
  'marginal-exch': {
    label: 'Exchangeable Marginal',
    tip: 'Before peeking at Draw 1, averaging over both hidden possibilities returns the exact initial fraction $R/(R+B)$.',
    color: 'teal',
  },
  'peek-shift': {
    label: 'Peeked Conditional Shift',
    tip: 'Revealing Draw 1 updates your state of information $I$ immediately—no physical change happens inside the urn when you lift the cup.',
    color: 'amber',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'pel-q1':
    'When $\\gamma \\ne 0$, the combiner $x\\,y^{1+\\gamma}$ weights the second conditional fact differently from the first, so Route $A \\to B$ and Route $B \\to A$ split apart whenever $\\mathbb{P}(A) \\ne \\mathbb{P}(B)$. Only $\\gamma = 0$ keeps the reasoning self-consistent.',
  'pel-q2':
    'Each positive test adds the exact same $+12\\text{ dB}$ to both tracks: Doctor 1 climbs $-20 \\to -8 \\to +4\\text{ dB}$, Doctor 2 climbs $-5 \\to +7 \\to +19\\text{ dB}$, and $19 - 4 = 15\\text{ dB}$ is unchanged.',
  'pel-q3':
    'Before peeking, both Red and Blue possibilities remain open and average out to $\\frac{R}{R+B} = \\frac{4}{10} = 0.40$. Only conditioning on a revealed Draw 1 shifts Draw 2 to $3/9$ or $4/9$.',
};

const COX_PRESETS: Record<string, { pA: number; pBA: number; pBnA: number; g: number }> = {
  med: { pA: 0.1, pBA: 0.9, pBnA: 0.2, g: 0.35 },
  asym: { pA: 0.25, pBA: 0.85, pBnA: 0.45, g: -0.35 },
  indep: { pA: 0.2, pBA: 0.6, pBnA: 0.6, g: 0.35 },
};

const DB_PRESETS: Record<string, { p1: number; p2: number; sens: number; fpr: number; kPos: number; kNeg: number }> = {
  clinic: { p1: 1.0, p2: 25.0, sens: 95.0, fpr: 5.0, kPos: 1, kNeg: 0 },
  spam: { p1: 10.0, p2: 50.0, sens: 88.0, fpr: 4.0, kPos: 1, kNeg: 0 },
  weak: { p1: 2.0, p2: 30.0, sens: 70.0, fpr: 35.0, kPos: 2, kNeg: 0 },
};

type DbUnit = 'db' | 'bits' | 'odds';
type PeekState = 'covered' | 'red' | 'blue';

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

function logitDb(p: number): number {
  const c = clamp(p, 1e-4, 1 - 1e-4);
  return 10 * Math.log10(c / (1 - c));
}

function dbToProb(d: number): number {
  return 1 / (1 + Math.pow(10, -d / 10));
}

function fmtSigned(v: number, digits = 1): string {
  return `${v >= 0 ? '+' : '\u2212'}${Math.abs(v).toFixed(digits)}`;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-cox-ab').style.background = rgba(T.blue, 0.95);
    q('#sw-cox-ba').style.background = rgba(T.amber, 0.95);
    q('#sw-cox-gap').style.background = rgba(T.crimson, 0.9);
    q('#sw-db-i1').style.background = rgba(T.blue, 0.95);
    q('#sw-db-i2').style.background = rgba(T.purple, 0.95);
    q('#sw-db-step').style.background = rgba(T.teal, 0.92);
    q('#sw-db-gate').style.background = rgba(T.amber, 0.55);
    q('#sw-urn-marg').style.background = rgba(T.teal, 0.92);
    q('#sw-urn-peek').style.background = rgba(T.amber, 0.92);
    q('#sw-urn-emp').style.background = rgba(T.blue, 0.85);
  }

  // =========================================================================
  // Stage 01 — Cox Consistency Switchboard
  // =========================================================================
  const coxCanvas = q<HTMLCanvasElement>('#canvas-cox');
  const coxPresetBtns = qa<HTMLButtonElement>('.cox-preset');
  const coxSnapBtn = q<HTMLButtonElement>('#cox-snap-btn');
  const slCoxG = q<HTMLInputElement>('#sl-cox-g');
  const slCoxPa = q<HTMLInputElement>('#sl-cox-pa');
  const slCoxPba = q<HTMLInputElement>('#sl-cox-pba');
  const slCoxPbna = q<HTMLInputElement>('#sl-cox-pbna');
  const valCoxG = q('#val-cox-g');
  const valCoxPa = q('#val-cox-pa');
  const valCoxPba = q('#val-cox-pba');
  const valCoxPbna = q('#val-cox-pbna');
  const coxReadout = q('#cox-readout');
  const coxEq = q('#cox-eq');

  let coxG = 0.35;
  let coxPa = 0.1;
  let coxPba = 0.9;
  let coxPbna = 0.2;

  const combine = (x: number, y: number, g: number) => x * Math.pow(y, 1 + g);

  function drawCox() {
    const rectW = Math.max(260, Math.floor(coxCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 315;
    syncCanvasHeight(coxCanvas, cssH);
    const { ctx, w, h } = fitCanvas(coxCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const pB = coxPa * coxPba + (1 - coxPa) * coxPbna;
    const pAB = (coxPa * coxPba) / pB;
    const rAB = combine(coxPa, coxPba, coxG);
    const rBA = combine(pB, pAB, coxG);
    const gap = Math.abs(rAB - rBA);
    const exactJoint = coxPa * coxPba;

    const hlAB = activeHl === 'route-ab';
    const hlBA = activeHl === 'route-ba';
    const hlGap = activeHl === 'cox-gap';

    const padL = 42;
    const padR = 18;
    const padT = 32;
    const padB = 38;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 46) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 56, w: w - padL - padR, h: h - (padT + 165 + 56) - padB }
      : { x: lBox.x + lBox.w + 46, y: padT, w: w - (lBox.x + lBox.w + 46) - padR, h: h - padT - padB };

    // Left: Two bars comparing Route A->B and Route B->A
    const yMax = Math.max(0.2, exactJoint * 1.6, rAB * 1.18, rBA * 1.18);
    const toLY = (v: number) => lBox.y + lBox.h - clamp(v / yMax, 0, 1.05) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Same Facts, Opposite Order', lBox.x, lBox.y - 22);

    // Axis
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y);
    ctx.lineTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    // Reference exact product-rule line
    const yEx = toLY(exactJoint);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.85);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(lBox.x, yEx);
    ctx.lineTo(lBox.x + lBox.w, yEx);
    ctx.stroke();
    ctx.restore();
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.teal, 0.98);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`exact = ${exactJoint.toFixed(3)}`, lBox.x + 6, yEx - 3);

    const barW = Math.min(72, lBox.w * 0.28);
    const cx1 = lBox.x + lBox.w * 0.30;
    const cx2 = lBox.x + lBox.w * 0.72;
    const y1 = toLY(rAB);
    const y2 = toLY(rBA);

    // Route A -> B bar
    if (hlAB) {
      ctx.fillStyle = rgba(T.blue, 0.25);
      ctx.fillRect(cx1 - barW / 2 - 4, y1 - 4, barW + 8, lBox.y + lBox.h - y1 + 4);
    }
    ctx.fillStyle = rgba(T.blue, hlBA ? 0.38 : 0.86);
    ctx.fillRect(cx1 - barW / 2, y1, barW, lBox.y + lBox.h - y1);

    // Route B -> A bar
    if (hlBA) {
      ctx.fillStyle = rgba(T.amber, 0.25);
      ctx.fillRect(cx2 - barW / 2 - 4, y2 - 4, barW + 8, lBox.y + lBox.h - y2 + 4);
    }
    ctx.fillStyle = rgba(T.amber, hlAB ? 0.38 : 0.86);
    ctx.fillRect(cx2 - barW / 2, y2, barW, lBox.y + lBox.h - y2);

    // Contradiction gap bracket between tops
    const midX = (cx1 + cx2) / 2;
    if (gap > 0.002) {
      ctx.save();
      ctx.fillStyle = rgba(T.crimson, hlGap ? 0.28 : 0.16);
      const topY = Math.min(y1, y2);
      const botY = Math.max(y1, y2);
      ctx.fillRect(cx1 + barW / 2 + 2, topY, Math.max(4, cx2 - cx1 - barW - 4), botY - topY);

      ctx.strokeStyle = rgba(T.crimson, hlGap ? 1 : 0.92);
      ctx.lineWidth = hlGap ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(midX, topY);
      ctx.lineTo(midX, botY);
      ctx.moveTo(midX - 5, topY);
      ctx.lineTo(midX + 5, topY);
      ctx.moveTo(midX - 5, botY);
      ctx.lineTo(midX + 5, botY);
      ctx.stroke();

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.crimson, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`Δ=${gap.toFixed(3)}`, midX, topY - 4);
      ctx.restore();
    }

    // Bar values & x labels
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText(rAB.toFixed(3), cx1, y1 - 4);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(rBA.toFixed(3), cx2, y2 - 4);

    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.fillText('A → B', cx1, lBox.y + lBox.h + 8);
    ctx.fillText('B → A', cx2, lBox.y + lBox.h + 8);

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, yMax / 2, yMax].forEach((yv) => ctx.fillText(yv.toFixed(2), lBox.x - 6, toLY(yv)));

    // Right: Contradiction curve Delta(gamma) over [-0.6, 0.6]
    const gMin = -0.6;
    const gMax = 0.6;
    const samples = 96;
    let maxGap = 0.04;
    const gArr: number[] = [];
    const dArr: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const g = gMin + (i / samples) * (gMax - gMin);
      const d = Math.abs(combine(coxPa, coxPba, g) - combine(pB, pAB, g));
      gArr.push(g);
      dArr.push(d);
      if (d > maxGap) maxGap = d;
    }
    const dMax = maxGap * 1.18;
    const toRX = (g: number) => rBox.x + ((g - gMin) / (gMax - gMin)) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - (d / dMax) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Contradiction Gap Δ(γ) vs. Distortion', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y);
    ctx.lineTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    // Vertical gamma=0 dashed guide
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toRX(0), rBox.y);
    ctx.lineTo(toRX(0), rBox.y + rBox.h);
    ctx.stroke();
    ctx.restore();

    // Area under curve
    ctx.beginPath();
    ctx.moveTo(toRX(gMin), rBox.y + rBox.h);
    for (let i = 0; i <= samples; i++) ctx.lineTo(toRX(gArr[i]), toRY(dArr[i]));
    ctx.lineTo(toRX(gMax), rBox.y + rBox.h);
    ctx.closePath();
    ctx.fillStyle = rgba(T.crimson, hlGap ? 0.24 : 0.13);
    ctx.fill();

    // Curve stroke
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      if (i === 0) ctx.moveTo(toRX(gArr[i]), toRY(dArr[i]));
      else ctx.lineTo(toRX(gArr[i]), toRY(dArr[i]));
    }
    ctx.strokeStyle = rgba(T.crimson, hlGap ? 1 : 0.92);
    ctx.lineWidth = hlGap ? 3.2 : 2.3;
    ctx.stroke();

    // Current gamma marker
    const mx = toRX(coxG);
    const my = toRY(gap);
    const zeroClose = Math.abs(coxG) < 0.005;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(zeroClose ? T.teal : T.crimson, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Marker label
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(zeroClose ? T.teal : T.crimson, 1);
    ctx.textAlign = coxG > 0.25 ? 'right' : coxG < -0.25 ? 'left' : 'center';
    ctx.textBaseline = 'bottom';
    const lx = coxG > 0.25 ? mx - 6 : coxG < -0.25 ? mx + 6 : mx;
    ctx.fillText(zeroClose ? 'CONSISTENT!' : `Δ = ${gap.toFixed(3)}`, lx, my - 9);

    // X ticks
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-0.6, -0.3, 0, 0.3, 0.6].forEach((gt) => ctx.fillText(gt === 0 ? '0' : gt.toFixed(1), toRX(gt), rBox.y + rBox.h + 8));

    // Y ticks
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', rBox.x - 6, toRY(0));
    ctx.fillText(dMax.toFixed(2), rBox.x - 6, toRY(dMax));

    // Readouts
    valCoxG.textContent = fmtSigned(coxG, 2);
    valCoxPa.textContent = coxPa.toFixed(2);
    valCoxPba.textContent = coxPba.toFixed(2);
    valCoxPbna.textContent = coxPbna.toFixed(2);
    coxReadout.textContent =
      gap < 1e-4
        ? 'Consistent: both orders agree!'
        : `Contradiction: |A→B − B→A| = ${gap.toFixed(4)}`;

    coxEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Order</span>` +
      renderInlineMath(
        `\\hl{route-ab}{blue}{${coxPa.toFixed(2)}\\cdot ${coxPba.toFixed(2)}^{${(1 + coxG).toFixed(2)}} = ${rAB.toFixed(4)}} \\;\\text{vs.}\\; \\hl{route-ba}{amber}{${pB.toFixed(2)}\\cdot ${pAB.toFixed(2)}^{${(1 + coxG).toFixed(2)}} = ${rBA.toFixed(4)}} \\;\\Longrightarrow\\; \\hl{cox-gap}{crimson}{\\Delta = ${gap.toFixed(4)}}`,
        false,
      ) +
      `</div>`;
  }

  coxPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = COX_PRESETS[btn.dataset.preset ?? 'med'];
      if (!p) return;
      coxPa = p.pA;
      coxPba = p.pBA;
      coxPbna = p.pBnA;
      coxG = p.g;
      slCoxPa.value = String(coxPa);
      slCoxPba.value = String(coxPba);
      slCoxPbna.value = String(coxPbna);
      slCoxG.value = String(coxG);
      coxPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawCox();
    });
  });

  coxSnapBtn.addEventListener('click', () => {
    coxG = 0;
    slCoxG.value = '0';
    drawCox();
  });

  [slCoxG, slCoxPa, slCoxPba, slCoxPbna].forEach((sl) => {
    sl.addEventListener('input', () => {
      coxG = Number(slCoxG.value);
      coxPa = Number(slCoxPa.value);
      coxPba = Number(slCoxPba.value);
      coxPbna = Number(slCoxPbna.value);
      drawCox();
    });
  });

  // =========================================================================
  // Stage 02 — Jaynes Decibel Evidence Thermometer & Two Doctors
  // =========================================================================
  const dbCanvas = q<HTMLCanvasElement>('#canvas-db');
  const dbUnitBtns = qa<HTMLButtonElement>('.db-unit');
  const dbPresetBtns = qa<HTMLButtonElement>('.db-preset');
  const dbAddPosBtn = q<HTMLButtonElement>('#db-add-pos');
  const dbAddNegBtn = q<HTMLButtonElement>('#db-add-neg');
  const dbResetBtn = q<HTMLButtonElement>('#db-reset');
  const slDbP1 = q<HTMLInputElement>('#sl-db-p1');
  const slDbP2 = q<HTMLInputElement>('#sl-db-p2');
  const slDbSens = q<HTMLInputElement>('#sl-db-sens');
  const slDbFpr = q<HTMLInputElement>('#sl-db-fpr');
  const valDbP1 = q('#val-db-p1');
  const valDbP2 = q('#val-db-p2');
  const valDbSens = q('#val-db-sens');
  const valDbFpr = q('#val-db-fpr');
  const dbReadout = q('#db-readout');
  const dbEq = q('#db-eq');

  let dbUnit: DbUnit = 'db';
  let dbP1 = 0.01;
  let dbP2 = 0.25;
  let dbSens = 0.95;
  let dbFpr = 0.05;
  let kPos = 1;
  let kNeg = 0;

  const DB_MIN = -30;
  const DB_MAX = 30;
  const dbToBits = (d: number) => d / (10 * Math.log10(2));
  const dbToLog10Odds = (d: number) => d / 10;

  function fmtVal(d: number): string {
    if (dbUnit === 'bits') return `${fmtSigned(dbToBits(d), 1)} bits`;
    if (dbUnit === 'odds') {
      const o = Math.pow(10, d / 10);
      if (o >= 100) return `${Math.round(o)}:1`;
      if (o >= 1) return `${o.toFixed(1)}:1`;
      return `1:${(1 / o).toFixed(o < 0.01 ? 0 : 1)}`;
    }
    return `${fmtSigned(d, 1)} dB`;
  }

  function drawDb() {
    const rectW = Math.max(260, Math.floor(dbCanvas.getBoundingClientRect().width));
    const cssH = rectW < 520 ? 315 : 295;
    syncCanvasHeight(dbCanvas, cssH);
    const { ctx, w, h } = fitCanvas(dbCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const prior1 = logitDb(dbP1);
    const prior2 = logitDb(dbP2);
    const stepPos = 10 * Math.log10(dbSens / dbFpr);
    const stepNeg = 10 * Math.log10((1 - dbSens) / (1 - dbFpr));
    const shift = kPos * stepPos + kNeg * stepNeg;
    const post1 = prior1 + shift;
    const post2 = prior2 + shift;

    const hlI1 = activeHl === 'prior-i1';
    const hlI2 = activeHl === 'prior-i2';
    const hlStep = activeHl === 'llr-step';
    const hlGate = activeHl === 'wald-gate';

    const padL = 22;
    const padR = 22;
    const trackW = w - padL - padR;
    const toX = (d: number) => padL + ((clamp(d, DB_MIN, DB_MAX) - DB_MIN) / (DB_MAX - DB_MIN)) * trackW;

    const zoneTop = 44;
    const zoneBot = h - 62;

    // Wald decision gate zones (<= -20 dB and >= +20 dB)
    ctx.fillStyle = rgba(T.amber, hlGate ? 0.28 : T.dark ? 0.14 : 0.12);
    ctx.fillRect(toX(-30), zoneTop, toX(-20) - toX(-30), zoneBot - zoneTop);
    ctx.fillRect(toX(20), zoneTop, toX(30) - toX(20), zoneBot - zoneTop);

    ctx.strokeStyle = rgba(T.amber, hlGate ? 0.95 : 0.55);
    ctx.lineWidth = hlGate ? 2.4 : 1.3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(-20), zoneTop);
    ctx.lineTo(toX(-20), zoneBot);
    ctx.moveTo(toX(20), zoneTop);
    ctx.lineTo(toX(20), zoneBot);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.amber, hlGate ? 1 : 0.92);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('Rule out', toX(-30) + 6, zoneTop + 6);
    ctx.textAlign = 'right';
    ctx.fillText('Confirm', toX(30) - 6, zoneTop + 6);

    // 0 dB (50/50) line
    ctx.strokeStyle = rgba(T.muted, 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toX(0), zoneTop - 4);
    ctx.lineTo(toX(0), zoneBot + 4);
    ctx.stroke();

    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      dbUnit === 'bits' ? '0 bits (50/50)' : dbUnit === 'odds' ? '1:1 (50/50)' : '0 dB (50/50)',
      toX(0),
      zoneTop - 8,
    );

    // Helper to draw a doctor track
    const drawTrack = (
      y: number,
      label: string,
      prior: number,
      post: number,
      col: [number, number, number],
      hlSelf: boolean,
      hlOther: boolean,
    ) => {
      const alpha = hlOther ? 0.35 : 1;
      // Rail
      ctx.strokeStyle = rgba(T.border, 0.95);
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + trackW, y);
      ctx.stroke();

      // Track label
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(col, alpha);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, padL + 2, y - 16);

      // Step connector arrow
      const x0 = toX(prior);
      const x1 = toX(post);
      if (Math.abs(x1 - x0) > 2) {
        if (hlStep) {
          ctx.strokeStyle = rgba(T.teal, 0.32);
          ctx.lineWidth = 11;
          ctx.beginPath();
          ctx.moveTo(x0, y);
          ctx.lineTo(x1, y);
          ctx.stroke();
        }
        ctx.strokeStyle = rgba(T.teal, hlSelf ? 0.65 : 0.96 * alpha);
        ctx.lineWidth = hlStep ? 4.5 : 3.2;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();

        // Arrowhead
        const dir = x1 > x0 ? 1 : -1;
        ctx.fillStyle = rgba(T.teal, 0.98 * alpha);
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x1 - dir * 8, y - 5);
        ctx.lineTo(x1 - dir * 8, y + 5);
        ctx.closePath();
        ctx.fill();
      }

      // Prior hollow dot
      if (hlSelf) {
        ctx.strokeStyle = rgba(col, 0.3);
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(x0, y, 6.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x0, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.card, 1);
      ctx.fill();
      ctx.strokeStyle = rgba(col, alpha);
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Posterior filled dot
      ctx.beginPath();
      ctx.arc(x1, y, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(col, alpha);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Readout pill
      const pPct = (dbToProb(post) * 100).toFixed(1);
      const pillTxt = `${fmtVal(post)} (${pPct}%)`;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = x1 > w - 135 ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgba(col, alpha);
      ctx.fillText(pillTxt, x1 > w - 135 ? x1 - 4 : x1 + 4, y + 12);

      // Prior tiny tag
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(T.muted, 0.92 * alpha);
      if (Math.abs(x0 - x1) > 48 || (kPos === 0 && kNeg === 0)) {
        ctx.fillText(`prior ${fmtVal(prior)}`, clamp(x0, padL + 44, w - padR - 44), y - 8);
      }
    };

    const yTrack1 = zoneTop + (zoneBot - zoneTop) * 0.34;
    const yTrack2 = zoneTop + (zoneBot - zoneTop) * 0.76;

    drawTrack(
      yTrack1,
      `Doctor 1 (I₁): ${(dbP1 * 100).toFixed(1)}% base rate`,
      prior1,
      post1,
      T.blue,
      hlI1,
      hlI2,
    );
    drawTrack(
      yTrack2,
      `Doctor 2 (I₂): ${(dbP2 * 100).toFixed(1)}% base rate`,
      prior2,
      post2,
      T.purple,
      hlI2,
      hlI1,
    );

    // Parallel-gap brace annotation at right bottom
    const gapDb = Math.abs(prior2 - prior1);
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.fg, 0.85);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const gapStr =
      dbUnit === 'bits'
        ? `${dbToBits(gapDb).toFixed(1)} bits`
        : dbUnit === 'odds'
          ? `${Math.pow(10, gapDb / 10).toFixed(1)}\u00d7`
          : `${gapDb.toFixed(1)} dB`;
    ctx.fillText(`Gap between doctors = ${gapStr} (unchanged by tests!)`, w / 2, h - 10);

    // Bottom axis ticks
    const tickY = zoneBot + 8;
    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, zoneBot);
    ctx.lineTo(padL + trackW, zoneBot);
    ctx.stroke();

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [-30, -20, -10, 0, 10, 20, 30].forEach((dt) => {
      const tx = toX(dt);
      const lbl =
        dbUnit === 'bits'
          ? fmtSigned(dbToBits(dt), 1)
          : dbUnit === 'odds'
            ? dt >= 0
              ? `10^${dbToLog10Odds(dt).toFixed(0)}:1`
              : `1:10^${Math.abs(dbToLog10Odds(dt)).toFixed(0)}`
            : dt === 0
              ? '0'
              : fmtSigned(dt, 0);
      ctx.fillText(lbl, tx, tickY);
    });

    // Update UI controls & equation bridge
    valDbP1.textContent = `${(dbP1 * 100).toFixed(1)}%`;
    valDbP2.textContent = `${(dbP2 * 100).toFixed(1)}%`;
    valDbSens.textContent = `${(dbSens * 100).toFixed(1)}%`;
    valDbFpr.textContent = `${(dbFpr * 100).toFixed(1)}%`;
    dbReadout.textContent = `Tests: ${kPos}+, ${kNeg}− | step(+) = ${fmtVal(stepPos)}`;

    const fmtDbTex = (v: number) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(1)}\\text{ dB}`;
    const fmtBitsTex = (v: number) => `${v >= 0 ? '+' : '-'}${Math.abs(dbToBits(v)).toFixed(2)}\\text{ bits}`;
    if (dbUnit === 'bits') {
      dbEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₁ (bits)</span>${renderInlineMath(`E_{\\mathrm{bits}} = \\hl{prior-i1}{blue}{${fmtBitsTex(prior1)}} + ${kPos}(\\hl{llr-step}{teal}{${fmtBitsTex(stepPos)}}) + ${kNeg}(\\hl{llr-step}{teal}{${fmtBitsTex(stepNeg)}}) = \\mathbf{${fmtBitsTex(post1)}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₂ (bits)</span>${renderInlineMath(`E_{\\mathrm{bits}} = \\hl{prior-i2}{purple}{${fmtBitsTex(prior2)}} + ${kPos}(\\hl{llr-step}{teal}{${fmtBitsTex(stepPos)}}) + ${kNeg}(\\hl{llr-step}{teal}{${fmtBitsTex(stepNeg)}}) = \\mathbf{${fmtBitsTex(post2)}}`, false)}</div>`;
    } else if (dbUnit === 'odds') {
      const lrPos = dbSens / dbFpr;
      const lrNeg = (1 - dbSens) / (1 - dbFpr);
      const o1 = Math.pow(10, prior1 / 10);
      const o2 = Math.pow(10, prior2 / 10);
      const op1 = Math.pow(10, post1 / 10);
      const op2 = Math.pow(10, post2 / 10);
      dbEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₁ (odds)</span>${renderInlineMath(`\\mathcal{O}_1 = \\hl{prior-i1}{blue}{${o1.toFixed(3)}} \\times \\hl{llr-step}{teal}{${lrPos.toFixed(1)}}^{${kPos}} \\times \\hl{llr-step}{teal}{${lrNeg.toFixed(2)}}^{${kNeg}} = \\mathbf{${op1.toFixed(2)}:1}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₂ (odds)</span>${renderInlineMath(`\\mathcal{O}_2 = \\hl{prior-i2}{purple}{${o2.toFixed(3)}} \\times \\hl{llr-step}{teal}{${lrPos.toFixed(1)}}^{${kPos}} \\times \\hl{llr-step}{teal}{${lrNeg.toFixed(2)}}^{${kNeg}} = \\mathbf{${op2.toFixed(2)}:1}`, false)}</div>`;
    } else {
      dbEq.innerHTML =
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₁ (dB)</span>${renderInlineMath(`E_{\\mathrm{dB}} = \\hl{prior-i1}{blue}{${fmtDbTex(prior1)}} + ${kPos}(\\hl{llr-step}{teal}{${fmtDbTex(stepPos)}}) + ${kNeg}(\\hl{llr-step}{teal}{${fmtDbTex(stepNeg)}}) = \\mathbf{${fmtDbTex(post1)}}`, false)}</div>` +
        `<div class="eq-bridge-row"><span class="eq-bridge-tag">I₂ (dB)</span>${renderInlineMath(`E_{\\mathrm{dB}} = \\hl{prior-i2}{purple}{${fmtDbTex(prior2)}} + ${kPos}(\\hl{llr-step}{teal}{${fmtDbTex(stepPos)}}) + ${kNeg}(\\hl{llr-step}{teal}{${fmtDbTex(stepNeg)}}) = \\mathbf{${fmtDbTex(post2)}}`, false)}</div>`;
    }
  }

  dbUnitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      dbUnit = (btn.dataset.unit as DbUnit) ?? 'db';
      dbUnitBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawDb();
    });
  });

  dbPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = DB_PRESETS[btn.dataset.preset ?? 'clinic'];
      if (!p) return;
      dbP1 = p.p1 / 100;
      dbP2 = p.p2 / 100;
      dbSens = p.sens / 100;
      dbFpr = p.fpr / 100;
      kPos = p.kPos;
      kNeg = p.kNeg;
      slDbP1.value = String(p.p1);
      slDbP2.value = String(p.p2);
      slDbSens.value = String(p.sens);
      slDbFpr.value = String(p.fpr);
      dbPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawDb();
    });
  });

  dbAddPosBtn.addEventListener('click', () => {
    kPos = Math.min(8, kPos + 1);
    drawDb();
  });
  dbAddNegBtn.addEventListener('click', () => {
    kNeg = Math.min(8, kNeg + 1);
    drawDb();
  });
  dbResetBtn.addEventListener('click', () => {
    kPos = 0;
    kNeg = 0;
    drawDb();
  });

  [slDbP1, slDbP2, slDbSens, slDbFpr].forEach((sl) => {
    sl.addEventListener('input', () => {
      dbP1 = Number(slDbP1.value) / 100;
      dbP2 = Number(slDbP2.value) / 100;
      dbSens = Number(slDbSens.value) / 100;
      dbFpr = Number(slDbFpr.value) / 100;
      drawDb();
    });
  });

  // =========================================================================
  // Stage 03 — Mind Projection Fallacy & Covered-Urn Exchangeability
  // =========================================================================
  const urnCanvas = q<HTMLCanvasElement>('#canvas-urn');
  const urnPeekBtn = q<HTMLButtonElement>('#urn-peek-btn');
  const urnSimBtn = q<HTMLButtonElement>('#urn-sim-btn');
  const urnPeekBadge = q('#urn-peek-badge');
  const slUrnR = q<HTMLInputElement>('#sl-urn-r');
  const slUrnB = q<HTMLInputElement>('#sl-urn-b');
  const valUrnR = q('#val-urn-r');
  const valUrnB = q('#val-urn-b');
  const urnReadout = q('#urn-readout');
  const urnEq = q('#urn-eq');

  let urnR = 4;
  let urnB = 6;
  let peek: PeekState = 'covered';
  let urnSeed = 404;
  let simStats = { n: 2000, r1: 0, r2: 0, r2GivenR1: 0, r2GivenB1: 0 };

  function runUrnSim() {
    const rng = createSeededRng(urnSeed);
    const total = urnR + urnB;
    let cR1 = 0;
    let cR2 = 0;
    let cR1R2 = 0;
    let cB1R2 = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
      const firstRed = rng() < urnR / total;
      const remRed = firstRed ? urnR - 1 : urnR;
      const secondRed = rng() < remRed / (total - 1);
      if (firstRed) {
        cR1++;
        if (secondRed) cR1R2++;
      } else if (secondRed) {
        cB1R2++;
      }
      if (secondRed) cR2++;
    }
    simStats = {
      n: N,
      r1: cR1 / N,
      r2: cR2 / N,
      r2GivenR1: cR1 > 0 ? cR1R2 / cR1 : 0,
      r2GivenB1: N - cR1 > 0 ? cB1R2 / (N - cR1) : 0,
    };
  }

  function drawUrn() {
    const rectW = Math.max(260, Math.floor(urnCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 310;
    syncCanvasHeight(urnCanvas, cssH);
    const { ctx, w, h } = fitCanvas(urnCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const total = urnR + urnB;
    const pMarg = urnR / total;
    const pGivenR = (urnR - 1) / (total - 1);
    const pGivenB = urnR / (total - 1);

    const hlMarg = activeHl === 'marginal-exch';
    const hlPeek = activeHl === 'peek-shift';

    const padL = 18;
    const padR = 18;
    const padT = 30;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 32) * 0.44), h: h - padT - 26 };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 48, w: w - padL - padR, h: h - (padT + 165 + 48) - 28 }
      : { x: lBox.x + lBox.w + 32, y: padT, w: w - (lBox.x + lBox.w + 32) - padR, h: h - padT - 28 };

    // Left: Urn + Drawn Ball Cup
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Urn (${urnR}R, ${urnB}B) — No Replacement`, lBox.x, lBox.y - 22);

    const urnW = Math.min(138, lBox.w * 0.56);
    const urnH = Math.min(136, lBox.h - 24);
    const urnX = lBox.x + 8;
    const urnY = lBox.y + 18;

    ctx.fillStyle = rgba(T.surface, 0.95);
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(urnX, urnY, urnW, urnH, [6, 6, 22, 22]);
    ctx.fill();
    ctx.stroke();

    // Draw remaining balls inside urn
    const showR = peek === 'red' ? urnR - 1 : urnR;
    const showB = peek === 'blue' ? urnB - 1 : urnB;
    const balls: boolean[] = [...Array(showR).fill(true), ...Array(showB).fill(false)];
    const cols = Math.min(5, Math.max(3, Math.ceil(Math.sqrt(balls.length * 1.1))));
    const rad = Math.min(10.5, (urnW - 22) / (cols * 2.45));
    const cellW = (urnW - 20) / cols;
    const rows = Math.ceil(balls.length / cols);
    const cellH = Math.min(rad * 2.35, (urnH - 22) / Math.max(1, rows));
    balls.forEach((isRed, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = urnX + 10 + col * cellW + cellW / 2;
      const by = urnY + urnH - 12 - row * cellH - rad * 0.6;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fillStyle = rgba(isRed ? T.crimson : T.blue, 0.9);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 0.75);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Draw 1 Cup to the right of urn
    const cupX = urnX + urnW + 18;
    const cupY = urnY + urnH * 0.42;
    const cupR = 23;
    const d1X = Math.min(lBox.x + lBox.w - cupR - 6, cupX + cupR);

    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Draw 1', d1X, cupY - cupR - 8);

    ctx.beginPath();
    ctx.arc(d1X, cupY, cupR, 0, Math.PI * 2);
    if (peek === 'covered') {
      ctx.fillStyle = rgba(T.muted, 0.25);
      ctx.fill();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = rgba(T.fg, 0.65);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.textBaseline = 'middle';
      ctx.fillText('?', d1X, cupY + 1);
    } else {
      ctx.fillStyle = rgba(peek === 'red' ? T.crimson : T.blue, 0.92);
      ctx.fill();
      ctx.strokeStyle = rgba(T.card, 1);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(peek === 'red' ? 'RED' : 'BLUE', d1X, cupY + 1);
    }

    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      peek === 'covered' ? `${total} balls (hidden)` : `${total - 1} left inside`,
      urnX + urnW / 2,
      urnY + urnH + 7,
    );

    // Right: Probability bars (Exact vs. 2,000 simulated pairs)
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Probability That Draw Is Red', rBox.x, rBox.y - 22);

    const bars = [
      { label: 'P(R₁ | I)  Draw 1', theo: pMarg, emp: simStats.r1, col: T.teal, active: hlMarg || !hlPeek, highlight: hlMarg },
      { label: 'P(R₂ | I)  Unpeeked', theo: pMarg, emp: simStats.r2, col: T.teal, active: hlMarg || !hlPeek, highlight: hlMarg },
      { label: 'P(R₂ | R₁, I)  Peek Red', theo: pGivenR, emp: simStats.r2GivenR1, col: T.amber, active: peek === 'red' || hlPeek, highlight: peek === 'red' || hlPeek },
      { label: 'P(R₂ | B₁, I)  Peek Blue', theo: pGivenB, emp: simStats.r2GivenB1, col: T.amber, active: peek === 'blue' || hlPeek, highlight: peek === 'blue' || hlPeek },
    ];

    const rowH = rBox.h / bars.length;
    const lblW = Math.min(148, rBox.w * 0.44);
    const barX = rBox.x + lblW;
    const barMaxW = rBox.w - lblW - 50;

    // Dashed vertical reference line at marginal R/(R+B)
    const refX = barX + pMarg * barMaxW;
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.teal, 0.72);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(refX, rBox.y + 4);
    ctx.lineTo(refX, rBox.y + rBox.h - 4);
    ctx.stroke();
    ctx.restore();

    bars.forEach((b, idx) => {
      const cy = rBox.y + idx * rowH + rowH / 2;
      const bh = Math.min(20, rowH * 0.46);
      const alpha = b.highlight ? 0.96 : b.active ? 0.72 : 0.25;

      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(b.highlight ? T.fg : T.muted, b.highlight ? 0.98 : 0.82);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, barX - 8, cy);

      // Track
      ctx.fillStyle = rgba(T.surface, 0.9);
      ctx.fillRect(barX, cy - bh / 2, barMaxW, bh);

      // Exact bar
      ctx.fillStyle = rgba(b.col, alpha);
      ctx.fillRect(barX, cy - bh / 2, b.theo * barMaxW, bh);

      // Simulated marker diamond/line
      const ex = barX + b.emp * barMaxW;
      ctx.fillStyle = rgba(T.blue, b.active ? 0.95 : 0.4);
      ctx.fillRect(ex - 2, cy - bh / 2 - 3, 4, bh + 6);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(b.col, alpha);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${(b.theo * 100).toFixed(1)}%`, barX + barMaxW + 6, cy);
    });

    // Update UI text & equation bridge
    valUrnR.textContent = `R = ${urnR}`;
    valUrnB.textContent = `B = ${urnB}`;
    urnPeekBadge.textContent =
      peek === 'covered'
        ? 'Draw 1: Covered (?)'
        : peek === 'red'
          ? 'Draw 1: Peeked RED'
          : 'Draw 1: Peeked BLUE';
    urnReadout.textContent = `sim P(R₁)=${(simStats.r1 * 100).toFixed(1)}% · sim P(R₂)=${(simStats.r2 * 100).toFixed(1)}%`;

    const peekTex =
      peek === 'red'
        ? `\\hl{peek-shift}{amber}{\\mathbb{P}(R_2 \\mid R_1, I) = \\frac{${urnR - 1}}{${total - 1}} = ${(pGivenR * 100).toFixed(1)}\\%}`
        : peek === 'blue'
          ? `\\hl{peek-shift}{amber}{\\mathbb{P}(R_2 \\mid B_1, I) = \\frac{${urnR}}{${total - 1}} = ${(pGivenB * 100).toFixed(1)}\\%}`
          : `\\hl{peek-shift}{amber}{\\mathbb{P}(R_2 \\mid R_1, I) = ${(pGivenR * 100).toFixed(1)}\\%,\\; \\mathbb{P}(R_2 \\mid B_1, I) = ${(pGivenB * 100).toFixed(1)}\\%}`;
    urnEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Unpeeked</span>` +
      renderInlineMath(
        `\\hl{marginal-exch}{teal}{\\mathbb{P}(R_2 \\mid I) = \\mathbb{P}(R_1 \\mid I) = \\frac{${urnR}}{${total}} = ${(pMarg * 100).toFixed(1)}\\%} \\qquad\\text{vs.}\\qquad ${peekTex}`,
        false,
      ) +
      `</div>`;
  }

  urnPeekBtn.addEventListener('click', () => {
    peek = peek === 'covered' ? 'red' : peek === 'red' ? 'blue' : 'covered';
    drawUrn();
  });

  urnSimBtn.addEventListener('click', () => {
    urnSeed += 37;
    runUrnSim();
    drawUrn();
  });

  [slUrnR, slUrnB].forEach((sl) => {
    sl.addEventListener('input', () => {
      urnR = Number(slUrnR.value);
      urnB = Number(slUrnB.value);
      runUrnSim();
      drawUrn();
    });
  });

  function drawAll() {
    drawCox();
    drawDb();
    drawUrn();
  }

  syncSwatches();
  runUrnSim();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([coxCanvas, dbCanvas, urnCanvas], drawAll);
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
