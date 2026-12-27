import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp } from '../../../src/lib/math';
import { onThemeChange } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'noise-sphere': {
    label: 'Hamming Noise Sphere Volume',
    tip: 'Flipping roughly $Nf$ bits pushes each codeword into a ball containing $\\approx 2^{N H_2(f)}$ likely received strings.',
    color: 'teal',
  },
  'ambient-space': {
    label: 'Ambient Binary Box 2ᴺ',
    tip: 'Total number of $N$-bit strings available to house all non-overlapping codeword noise balls.',
    color: 'blue',
  },
  'rate-gap': {
    label: 'Message Rate R vs. Capacity C',
    tip: 'Whenever $R > C = 1 - H_2(f)$, total sphere volume exceeds $2^N$ and collisions become mathematically unavoidable.',
    color: 'crimson',
  },
  'maxent-ceiling': {
    label: 'MaxEnt Ceiling H_max',
    tip: 'Maximum possible Shannon entropy consistent with the die&rsquo;s mean constraint; no empirical histogram can exceed it.',
    color: 'amber',
  },
  'conc-spike': {
    label: 'Concentration Spike',
    tip: 'As $N$ grows, allowed sequences crowd into a band of width $\\propto 1/N$ right against $H_{\\max}$ obeying $\\chi^2_{m-k-1}$.',
    color: 'teal',
  },
  'typical-fan': {
    label: 'Typical-Set Ball / Fan',
    tip: 'Each compressed codeword represents $\\approx 2^{N H_2(D)}$ nearby binary strings; optimal codes cover all of $2^N$ with $2^{N R(D)}$ balls.',
    color: 'teal',
  },
  'rd-frontier': {
    label: 'Rate–Distortion Limit R(D)',
    tip: 'Lowest achievable compression rate $1 - H_2(D)$ bits/symbol for a fair coin allowing bit-error rate $D$.',
    color: 'blue',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'csp-q1':
    'Combined exponent is $64(0.62 + 0.469) = 69.7$ bits inside a $64$-bit box, overflowing by $2^{5.7} \\approx 52\\times$ and guaranteeing sphere collisions.',
  'csp-q2':
    'Jaynes&rsquo; Concentration Theorem gives $2N(H_{\\mathrm{nat,max}} - H_{\\mathrm{nat}}(\\hat{\\mathbf{p}})) \\sim \\chi^2_2$, squeezing $99.6\\%$ of valid sequences within $0.05$ bits of $H_{\\max}$ at $N = 160$.',
  'csp-q3':
    'At $D = 0.25$, $H_2(0.25) = 0.8113$, so $R(0.25) = 0.1887$ bits/symbol&mdash;far below naive 3-bit majority&rsquo;s $1/3 = 0.3333$.',
};

function h2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
}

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

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

// Well-spaced deterministic circle centers in [0, 1]^2 (golden-angle spiral)
function makeCenters(count: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count) * 0.42;
    const th = i * golden;
    pts.push([0.5 + r * Math.cos(th), 0.5 + r * Math.sin(th)]);
  }
  return pts;
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-sp-ok').style.background = rgba(T.teal, 0.9);
    q('#sw-sp-col').style.background = rgba(T.crimson, 0.9);
    q('#sw-sp-amb').style.background = rgba(T.blue, 0.9);
    q('#sw-jc-mass').style.background = rgba(T.teal, 0.9);
    q('#sw-jc-max').style.background = rgba(T.amber, 0.9);
    q('#sw-rd-fan').style.background = rgba(T.teal, 0.9);
    q('#sw-rd-cur').style.background = rgba(T.blue, 0.9);
  }

  // =========================================================================
  // Stage 01 — Hamming Sphere Packing
  // =========================================================================
  const spCanvas = q<HTMLCanvasElement>('#canvas-spheres');
  const spPresetBtns = qa<HTMLButtonElement>('.sp-preset');
  const slSpR = q<HTMLInputElement>('#sl-sp-r');
  const slSpF = q<HTMLInputElement>('#sl-sp-f');
  const slSpN = q<HTMLInputElement>('#sl-sp-n');
  const valSpR = q('#val-sp-r');
  const valSpF = q('#val-sp-f');
  const valSpN = q('#val-sp-n');
  const spReadout = q('#sp-readout');
  const spEq = q('#sp-eq');

  let spR = 0.38;
  let spF = 0.1;
  let spN = 64;

  const SP_PRESETS: Record<string, { r: number; f: number; n: number }> = {
    clean: { r: 0.38, f: 0.1, n: 64 },
    edge: { r: 0.53, f: 0.1, n: 64 },
    crash: { r: 0.62, f: 0.1, n: 64 },
  };

  function drawSpheres() {
    const rectW = Math.max(260, Math.floor(spCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 335;
    syncCanvasHeight(spCanvas, cssH);
    const { ctx, w, h } = fitCanvas(spCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlSph = activeHl === 'noise-sphere';
    const hlAmb = activeHl === 'ambient-space';
    const hlGap = activeHl === 'rate-gap';

    const hf = h2(spF);
    const cap = 1 - hf;
    const expSum = spR + hf;
    const gapBits = spN * (expSum - 1);
    const colliding = expSum > 1.0 + 1e-6;

    const padL = 22;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 185 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 36) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 185 + 52, w: w - padL - padR, h: h - (padT + 185 + 52) - padB }
      : { x: lBox.x + lBox.w + 36, y: padT, w: w - (lBox.x + lBox.w + 36) - padR, h: h - padT - padB };

    // Left panel: ambient box with scaled noise spheres
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Hamming Space Analogy (Schematic)', lBox.x, lBox.y - 22);

    const sqSize = Math.min(lBox.w, lBox.h);
    const sqX = lBox.x + (lBox.w - sqSize) / 2;
    const sqY = lBox.y + (lBox.h - sqSize) / 2;

    ctx.fillStyle = rgba(T.surface, 1);
    ctx.fillRect(sqX, sqY, sqSize, sqSize);
    ctx.strokeStyle = rgba(T.blue, hlAmb ? 0.98 : 0.7);
    ctx.lineWidth = hlAmb ? 3.0 : 1.6;
    ctx.strokeRect(sqX, sqY, sqSize, sqSize);

    // Draw 6 to 28 representative spheres guaranteed disjoint when R <= C, overlapping when R > C
    const nDiscs = clamp(Math.round(8 + spR * 24), 8, 28);
    const centers = makeCenters(nDiscs);
    let minPair = Infinity;
    let minEdge = Infinity;
    for (let i = 0; i < nDiscs; i++) {
      minEdge = Math.min(minEdge, centers[i][0], 1 - centers[i][0], centers[i][1], 1 - centers[i][1]);
      for (let j = i + 1; j < nDiscs; j++) {
        const dist = Math.hypot(centers[i][0] - centers[j][0], centers[i][1] - centers[j][1]);
        if (dist < minPair) minPair = dist;
      }
    }
    const rTouch = sqSize * Math.min(minPair * 0.48, minEdge * 0.94);
    const rad = colliding
      ? rTouch * clamp(1.06 + (expSum - 1) * 2.8, 1.06, 1.85)
      : rTouch * clamp(0.45 + 0.52 * (expSum / Math.max(0.05, 1.0)), 0.42, 0.96);

    const hitSet = new Set<number>();
    if (colliding) {
      for (let i = 0; i < nDiscs; i++) {
        for (let j = i + 1; j < nDiscs; j++) {
          const dx = (centers[i][0] - centers[j][0]) * sqSize;
          const dy = (centers[i][1] - centers[j][1]) * sqSize;
          if (Math.hypot(dx, dy) < 1.99 * rad) {
            hitSet.add(i);
            hitSet.add(j);
          }
        }
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(sqX, sqY, sqSize, sqSize);
    ctx.clip();
    centers.forEach(([cxN, cyN], i) => {
      const cx = sqX + cxN * sqSize;
      const cy = sqY + cyN * sqSize;
      const isCol = colliding || hitSet.has(i);
      const col = isCol ? T.crimson : T.teal;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = rgba(col, hlSph || (hlGap && isCol) ? 0.34 : 0.18);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.92);
      ctx.lineWidth = hlSph ? 2.2 : 1.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.fill();
    });
    ctx.restore();

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(colliding ? T.crimson : T.teal, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(
      colliding ? `OVERFLOW: 2^(${gapBits.toFixed(1)})× overpacked` : `DISJOINT: 2^(${Math.abs(gapBits).toFixed(1)})× headroom`,
      sqX + sqSize / 2,
      sqY + sqSize + 7,
    );

    // Right panel: capacity curve C(f) = 1 - H2(f) + active (f, R) point
    const rPadL = 34;
    const toRX = (f: number) => rBox.x + rPadL + (f / 0.3) * (rBox.w - rPadL - 10);
    const toRY = (r: number) => rBox.y + rBox.h - 24 - r * (rBox.h - 32);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Achievable Region R ≤ 1 − H₂(f)', rBox.x, rBox.y - 22);

    // Fill achievable region
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(0));
    for (let i = 0; i <= 60; i++) {
      const ff = (i / 60) * 0.3;
      ctx.lineTo(toRX(ff), toRY(1 - h2(ff)));
    }
    ctx.lineTo(toRX(0.3), toRY(0));
    ctx.closePath();
    ctx.fillStyle = rgba(T.teal, hlAmb ? 0.24 : 0.14);
    ctx.fill();

    // Axes
    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    ctx.lineTo(toRX(0), toRY(0));
    ctx.lineTo(toRX(0.3), toRY(0));
    ctx.stroke();

    // Capacity curve
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const ff = (i / 60) * 0.3;
      const px = toRX(ff);
      const py = toRY(1 - h2(ff));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, hlAmb ? 0.98 : 0.9);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Vertical headroom / overflow segment at active f
    const pxF = toRX(spF);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(colliding ? T.crimson : T.teal, 0.92);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pxF, toRY(cap));
    ctx.lineTo(pxF, toRY(spR));
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(pxF, toRY(spR), 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(colliding ? T.crimson : T.teal, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 0.1, 0.2, 0.3].forEach((ft) => ctx.fillText(ft.toFixed(1), toRX(ft), toRY(0) + 6));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.5, 1.0].forEach((rt) => ctx.fillText(rt.toFixed(1), toRX(0) - 6, toRY(rt)));

    valSpR.textContent = `R = ${spR.toFixed(2)}`;
    valSpF.textContent = `f = ${spF.toFixed(2)}`;
    valSpN.textContent = `N = ${spN}`;
    spReadout.textContent = `C = ${cap.toFixed(4)} | R + H₂(f) = ${expSum.toFixed(4)} | ${colliding ? 'COLLISION' : 'CLEAN'} (2^${gapBits >= 0 ? '+' : ''}${gapBits.toFixed(1)}×)`;
    spEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Packing</span>` +
      renderInlineMath(
        `N(\\hl{rate-gap}{crimson}{R} + \\hl{noise-sphere}{teal}{H_2(f)}) = ${(spN * expSum).toFixed(1)}\\text{ b} \\quad\\text{vs.}\\quad \\hl{ambient-space}{blue}{N = ${spN}\\text{ b}}`,
        false,
      ) +
      `</div>`;
  }

  spPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = SP_PRESETS[btn.dataset.preset ?? 'clean'];
      if (!p) return;
      spR = p.r;
      spF = p.f;
      spN = p.n;
      slSpR.value = String(spR);
      slSpF.value = String(spF);
      slSpN.value = String(spN);
      spPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawSpheres();
    });
  });
  [slSpR, slSpF, slSpN].forEach((sl) => {
    sl.addEventListener('input', () => {
      spR = Number(slSpR.value);
      spF = Number(slSpF.value);
      spN = Number(slSpN.value);
      spPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      drawSpheres();
    });
  });

  // =========================================================================
  // Stage 02 — Jaynes' Entropy Concentration Theorem (Exact 4-sided Die)
  // =========================================================================
  const jcCanvas = q<HTMLCanvasElement>('#canvas-jaynes-conc');
  const jcPresetBtns = qa<HTMLButtonElement>('.jc-preset');
  const slJcN = q<HTMLInputElement>('#sl-jc-n');
  const slJcMu = q<HTMLInputElement>('#sl-jc-mu');
  const valJcN = q('#val-jc-n');
  const valJcMu = q('#val-jc-mu');
  const jcReadout = q('#jc-readout');
  const jcEq = q('#jc-eq');

  let jcN = 48;
  let jcMu = 3.0;

  function computeDieConcentration(N: number, mu: number) {
    const S = Math.round(mu * N);
    // MaxEnt for 4 faces {1,2,3,4} with mean mu via bisection
    let lo = -6;
    let hi = 6;
    for (let it = 0; it < 60; it++) {
      const mid = 0.5 * (lo + hi);
      let sw = 0;
      let sm = 0;
      for (let k = 1; k <= 4; k++) {
        const w = Math.exp(-mid * k);
        sw += w;
        sm += k * w;
      }
      if (sm / sw > mu) lo = mid;
      else hi = mid;
    }
    const lam = 0.5 * (lo + hi);
    const ws = [1, 2, 3, 4].map((k) => Math.exp(-lam * k));
    const wsum = ws.reduce((a, b) => a + b, 0);
    const hMaxBits = -ws.reduce((acc, w) => {
      const p = w / wsum;
      return acc + p * Math.log2(p);
    }, 0);

    const hs: number[] = [];
    const lws: number[] = [];
    let maxLw = -Infinity;
    const lgN = logGamma(N + 1);
    for (let n1 = 0; n1 <= N; n1++) {
      for (let n2 = 0; n2 <= N - n1; n2++) {
        const n4 = S - 3 * N + 2 * n1 + n2;
        const n3 = N - n1 - n2 - n4;
        if (n3 < 0 || n4 < 0) continue;
        let h = 0;
        const cs = [n1, n2, n3, n4];
        for (const c of cs) {
          if (c > 0) {
            const p = c / N;
            h -= p * Math.log2(p);
          }
        }
        const lw = lgN - (logGamma(n1 + 1) + logGamma(n2 + 1) + logGamma(n3 + 1) + logGamma(n4 + 1));
        hs.push(h);
        lws.push(lw);
        if (lw > maxLw) maxLw = lw;
      }
    }
    const probs: number[] = [];
    let pSum = 0;
    for (const lw of lws) {
      const p = Math.exp(lw - maxLw);
      probs.push(p);
      pSum += p;
    }
    for (let i = 0; i < probs.length; i++) probs[i] /= pSum;
    let within05 = 0;
    for (let i = 0; i < hs.length; i++) {
      if (hMaxBits - hs[i] <= 0.05) within05 += probs[i];
    }
    const chi2_05 = 1 - Math.exp(-N * Math.LN2 * 0.05);
    return { hMaxBits, hs, probs, within05, chi2_05, count: hs.length };
  }

  function drawJc() {
    const rectW = Math.max(260, Math.floor(jcCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 450 : 335;
    syncCanvasHeight(jcCanvas, cssH);
    const { ctx, w, h } = fitCanvas(jcCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlSpike = activeHl === 'conc-spike';
    const hlMax = activeHl === 'maxent-ceiling';

    const { hMaxBits, hs, probs, within05, chi2_05, count } = computeDieConcentration(jcN, jcMu);

    const padL = 32;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 175 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 40) * 0.52), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 175 + 54, w: w - padL - padR, h: h - (padT + 175 + 54) - padB }
      : { x: lBox.x + lBox.w + 40, y: padT, w: w - (lBox.x + lBox.w + 40) - padR, h: h - padT - padB };

    // Left: histogram of exact multiplicity over H in [1.0, 2.0] bits
    const hMin = Math.max(0.4, hMaxBits - 0.85);
    const hMaxAxis = Math.min(2.02, hMaxBits + 0.08);
    const nBins = 26;
    const bins = new Float64Array(nBins);
    for (let i = 0; i < hs.length; i++) {
      const idx = Math.floor(((hs[i] - hMin) / (hMaxAxis - hMin)) * nBins);
      if (idx >= 0 && idx < nBins) bins[idx] += probs[i];
    }
    const maxBin = Math.max(0.05, ...Array.from(bins));
    const toLX = (hv: number) => lBox.x + ((hv - hMin) / (hMaxAxis - hMin)) * lBox.w;
    const toLY = (pv: number) => lBox.y + lBox.h - (pv / (maxBin * 1.12)) * lBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`Multiplicity Mass (${count} exact states)`, lBox.x, lBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lBox.x, lBox.y + lBox.h);
    ctx.lineTo(lBox.x + lBox.w, lBox.y + lBox.h);
    ctx.stroke();

    const bw = lBox.w / nBins;
    for (let b = 0; b < nBins; b++) {
      const val = bins[b];
      if (val <= 0) continue;
      const bx = lBox.x + b * bw;
      const by = toLY(val);
      ctx.fillStyle = rgba(T.teal, hlMax ? 0.4 : hlSpike ? 0.96 : 0.78);
      ctx.fillRect(bx + 1, by, Math.max(1, bw - 2), lBox.y + lBox.h - by);
    }

    // MaxEnt ceiling line
    const mx = toLX(hMaxBits);
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(T.amber, 0.98);
    ctx.lineWidth = hlMax ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(mx, lBox.y);
    ctx.lineTo(mx, lBox.y + lBox.h);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(`H_max=${hMaxBits.toFixed(3)}`, Math.min(mx - 4, lBox.x + lBox.w), lBox.y + 4);

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [hMin, (hMin + hMaxBits) / 2, hMaxBits].forEach((ht) =>
      ctx.fillText(ht.toFixed(2), toLX(ht), lBox.y + lBox.h + 7),
    );

    // Right: rescaled chi2_2 = 0.5 * exp(-u/2) vs exact binned 2N(Hmax - H) nats
    const uMax = 10;
    const uBins = 16;
    const uW = uMax / uBins;
    const uMass = new Float64Array(uBins);
    for (let i = 0; i < hs.length; i++) {
      const u = Math.max(0, 2 * jcN * Math.LN2 * (hMaxBits - hs[i]));
      const idx = Math.floor(u / uW);
      if (idx >= 0 && idx < uBins) uMass[idx] += probs[i] / uW;
    }
    const maxDens = Math.max(0.55, ...Array.from(uMass)) * 1.1;
    const toRX = (u: number) => rBox.x + (u / uMax) * rBox.w;
    const toRY = (d: number) => rBox.y + rBox.h - (d / maxDens) * rBox.h;

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Rescaled 2N·ΔH vs. χ²₂ Limit', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h);
    ctx.stroke();

    for (let b = 0; b < uBins; b++) {
      const dens = uMass[b];
      if (dens <= 0) continue;
      ctx.fillStyle = rgba(T.teal, hlSpike ? 0.85 : 0.45);
      ctx.fillRect(toRX(b * uW) + 1, toRY(dens), Math.max(1, (rBox.w / uBins) - 2), rBox.y + rBox.h - toRY(dens));
    }

    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const u = (i / 80) * uMax;
      const d = 0.5 * Math.exp(-0.5 * u);
      if (i === 0) ctx.moveTo(toRX(u), toRY(d));
      else ctx.lineTo(toRX(u), toRY(d));
    }
    ctx.strokeStyle = rgba(T.amber, 0.96);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 2, 4, 6, 8, 10].forEach((ut) => ctx.fillText(String(ut), toRX(ut), rBox.y + rBox.h + 7));

    valJcN.textContent = `N = ${jcN}`;
    valJcMu.textContent = `μ = ${jcMu.toFixed(2)}`;
    jcReadout.textContent = `Exact P(H_max − H ≤ 0.05b) = ${(within05 * 100).toFixed(1)}% | χ²₂ limit = ${(chi2_05 * 100).toFixed(1)}%`;
    jcEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Concentration</span>` +
      renderInlineMath(
        `\\hl{maxent-ceiling}{amber}{H_{\\max}=${hMaxBits.toFixed(3)}} \\; \\hl{conc-spike}{teal}{\\mathbb{P}(\\Delta H\\le 0.05)=${(within05 * 100).toFixed(1)}\\%}`,
        false,
      ) +
      `</div>`;
  }

  jcPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      jcN = Number(btn.dataset.n ?? '48');
      slJcN.value = String(jcN);
      jcPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawJc();
    });
  });
  slJcN.addEventListener('input', () => {
    jcN = Number(slJcN.value);
    jcPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawJc();
  });
  slJcMu.addEventListener('input', () => {
    jcMu = Number(slJcMu.value);
    drawJc();
  });

  // =========================================================================
  // Stage 03 — Typical-Set Overlap & Binary Rate-Distortion Curve
  // =========================================================================
  const rdCanvas = q<HTMLCanvasElement>('#canvas-rd-overlap');
  const rdPresetBtns = qa<HTMLButtonElement>('.rd-preset');
  const slRdD = q<HTMLInputElement>('#sl-rd-d');
  const slRdR = q<HTMLInputElement>('#sl-rd-r');
  const valRdD = q('#val-rd-d');
  const valRdR = q('#val-rd-r');
  const rdReadout = q('#rd-readout');
  const rdEq = q('#rd-eq');

  let rdD = 0.11;
  let rdR = 0.5;

  function drawRd() {
    const rectW = Math.max(260, Math.floor(rdCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 440 : 325;
    syncCanvasHeight(rdCanvas, cssH);
    const { ctx, w, h } = fitCanvas(rdCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlFan = activeHl === 'typical-fan';
    const hlCur = activeHl === 'rd-frontier';

    const rMin = 1 - h2(rdD);
    const achievable = rdR >= rMin - 1e-4;

    const padL = 24;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 165 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 40) * 0.44), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 165 + 54, w: w - padL - padR, h: h - (padT + 165 + 54) - padB }
      : { x: lBox.x + lBox.w + 40, y: padT, w: w - (lBox.x + lBox.w + 40) - padR, h: h - padT - padB };

    // Left panel: bipartite codeword -> output covering fan diagram
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Covering 2ᴺ Strings by 2ᴺᴿ Fans', lBox.x, lBox.y - 22);

    const xIn = lBox.x + 22;
    const xOut = lBox.x + lBox.w - 22;
    const nCW = clamp(Math.round(2 + rdR * 7), 2, 9);
    const spanOut = lBox.h - 24;
    const fanHalf = (h2(rdD) * spanOut) * 0.48;

    // Draw output universe spine
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xOut, lBox.y + 10);
    ctx.lineTo(xOut, lBox.y + lBox.h - 10);
    ctx.stroke();

    for (let i = 0; i < nCW; i++) {
      const cy = lBox.y + 18 + (nCW === 1 ? spanOut / 2 : (i / (nCW - 1)) * (spanOut - 16));
      const yTop = clamp(cy - fanHalf, lBox.y + 8, lBox.y + lBox.h - 8);
      const yBot = clamp(cy + fanHalf, lBox.y + 8, lBox.y + lBox.h - 8);
      const col = achievable ? T.teal : T.crimson;

      ctx.beginPath();
      ctx.moveTo(xIn, cy);
      ctx.lineTo(xOut, yTop);
      ctx.lineTo(xOut, yBot);
      ctx.closePath();
      ctx.fillStyle = rgba(col, hlFan ? 0.28 : 0.14);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.72);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(xIn, cy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.blue, 0.95);
      ctx.fill();
    }

    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.9);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('2ᴺᴿ codes', xIn, lBox.y + lBox.h + 7);
    ctx.fillText('2ᴺ outputs', xOut, lBox.y + lBox.h + 7);

    // Right panel: R(D) = 1 - H2(D) curve
    const pL = 34;
    const toRX = (d: number) => rBox.x + pL + (d / 0.5) * (rBox.w - pL - 10);
    const toRY = (r: number) => rBox.y + rBox.h - 22 - r * (rBox.h - 30);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Binary Rate–Distortion R(D) = 1 − H₂(D)', rBox.x, rBox.y - 22);

    // Fill achievable region ABOVE R(D)
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    ctx.lineTo(toRX(0.5), toRY(1));
    for (let i = 50; i >= 0; i--) {
      const dd = (i / 50) * 0.5;
      ctx.lineTo(toRX(dd), toRY(1 - h2(dd)));
    }
    ctx.closePath();
    ctx.fillStyle = rgba(T.blue, 0.12);
    ctx.fill();

    ctx.strokeStyle = rgba(T.muted, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toRX(0), toRY(1));
    ctx.lineTo(toRX(0), toRY(0));
    ctx.lineTo(toRX(0.5), toRY(0));
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const dd = (i / 80) * 0.5;
      const px = toRX(dd);
      const py = toRY(1 - h2(dd));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(T.blue, 0.96);
    ctx.lineWidth = hlCur ? 3.4 : 2.5;
    ctx.stroke();

    // Plot naive 3-bit majority benchmark (D=0.25, R=1/3)
    ctx.beginPath();
    ctx.arc(toRX(0.25), toRY(1 / 3), 4.5, 0, Math.PI * 2);
    ctx.fillStyle = rgba(T.amber, 0.95);
    ctx.fill();
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Maj(3) 1/3', toRX(0.25) + 6, toRY(1 / 3) - 2);

    // Active (D, R) dot
    ctx.beginPath();
    ctx.arc(toRX(rdD), toRY(rdR), 6, 0, Math.PI * 2);
    ctx.fillStyle = rgba(achievable ? T.teal : T.crimson, 1);
    ctx.fill();
    ctx.strokeStyle = rgba(T.card, 1);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, 0.1, 0.25, 0.5].forEach((dt) => ctx.fillText(dt.toFixed(2), toRX(dt), toRY(0) + 6));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, 0.5, 1.0].forEach((rt) => ctx.fillText(rt.toFixed(1), toRX(0) - 6, toRY(rt)));

    valRdD.textContent = `D = ${rdD.toFixed(2)}`;
    valRdR.textContent = `R = ${rdR.toFixed(2)}`;
    rdReadout.textContent = `R(D) = ${rMin.toFixed(4)} b/sym | Active R = ${rdR.toFixed(2)} (${achievable ? 'Achievable' : 'Impossible!'})`;
    rdEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Frontier</span>` +
      renderInlineMath(
        `\\hl{rd-frontier}{blue}{R(${rdD.toFixed(2)})=${rMin.toFixed(3)}} \\; \\text{vs.} \\; R=${rdR.toFixed(2)} \\; (\\hl{typical-fan}{teal}{H_2=${h2(rdD).toFixed(3)}})`,
        false,
      ) +
      `</div>`;
  }

  rdPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      rdD = Number(btn.dataset.d ?? '0.11');
      rdR = Math.max(0.05, Math.round((1 - h2(rdD)) * 20) / 20);
      if (rdD === 0.5) rdR = 0.05;
      slRdD.value = String(rdD);
      slRdR.value = String(rdR);
      rdPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawRd();
    });
  });
  [slRdD, slRdR].forEach((sl) => {
    sl.addEventListener('input', () => {
      rdD = Number(slRdD.value);
      rdR = Number(slRdR.value);
      rdPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      drawRd();
    });
  });

  function drawAll() {
    drawSpheres();
    drawJc();
    drawRd();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([spCanvas, jcCanvas, rdCanvas], drawAll);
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
