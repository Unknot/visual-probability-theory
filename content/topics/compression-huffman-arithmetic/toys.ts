import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'huff-len': {
    label: 'Huffman Expected Length E[ℓ]',
    tip: 'Average integer bit depth $\\sum_i p_i \\ell_i$ of the optimal binary tree; always trapped inside $[H(p),\\, H(p)+1)$.',
    color: 'amber',
  },
  'arith-width': {
    label: 'Arithmetic Coding Bits',
    tip: 'Fractional ideal code length $-\\log_2 w_n = -\\sum_{t=1}^n \\log_2 p(x_t)$ from zooming into $[0,1]$ across the whole stream.',
    color: 'blue',
  },
  'shannon-floor': {
    label: 'Shannon Entropy Floor H(p)',
    tip: 'Universal lower limit $-\\sum_i p_i \\log_2 p_i$ bits/symbol; hit exactly only when every $p_i$ is a negative power of 2.',
    color: 'teal',
  },
  'dasher-slice': {
    label: 'Dasher Predictive Slice',
    tip: 'Vertical lane width equals $q(x_t \\mid x_{t-1})$: likely next letters open wide targets while surprises shrink to slivers.',
    color: 'blue',
  },
  'cross-ent-bits': {
    label: 'Cumulative Cross-Entropy Cost',
    tip: 'Total bits $-\\sum_t \\log_2 q(x_t \\mid x_{t-1})$ paid by the chosen model; grows by $D_{\\mathrm{KL}}(P \\parallel Q)$ per symbol under mismatch.',
    color: 'crimson',
  },
  'kraft-budget': {
    label: 'Kraft Address Budget Σ 2⁻ˡ',
    tip: 'Each codeword of length $\\ell_i$ claims fraction $2^{-\\ell_i}$ of the binary tree. Prefix-free codes exist iff the sum is $\\le 1$.',
    color: 'teal',
  },
  'redundancy-gap': {
    label: 'Integer-Rounding Redundancy',
    tip: 'Extra bits $\\ell_i - (-\\log_2 p_i)$ paid relative to ideal surprise; averages to $\\mathbb{E}[\\ell] - H(p) \\ge 0$.',
    color: 'crimson',
  },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'cha-q1':
    'Single-symbol prefix trees require integer lengths $\\ell_i \\ge 1$, so symbol <code>A</code> ($-\\log_2 0.88 = 0.184$ bits ideal) must burn 1 full bit&mdash;inflating average length from $0.705$ to $1.180$ bits/symbol.',
  'cha-q2':
    'Mismatched model $Q$ assigns tiny lane widths to letters that actually occur often, multiplying $-\\log_2 q$ upward by the KL compression tax $D_{\\mathrm{KL}}(P \\parallel Q)$.',
  'cha-q3':
    'Kraft&rsquo;s inequality requires $\\sum 2^{-\\ell_i} \\le 1$. Here $0.5 + 0.5 + 0.25 + 0.125 = 1.375 > 1$, so no prefix-free binary tree can fit those four lengths.',
};

const SYMS = ['A', 'B', 'C', 'D'] as const;
const PRESETS_HA: Record<string, number[]> = {
  skewed: [0.72, 0.16, 0.08, 0.04],
  extreme: [0.88, 0.06, 0.04, 0.02],
  dyadic: [0.5, 0.25, 0.125, 0.125],
  flat: [0.25, 0.25, 0.25, 0.25],
};

interface HuffNode {
  label?: string;
  symIdx?: number;
  prob: number;
  left?: HuffNode;
  right?: HuffNode;
}

function buildHuffman(probs: number[]): { root: HuffNode; codes: string[]; lens: number[] } {
  const nodes: HuffNode[] = probs.map((p, i) => ({ label: SYMS[i], symIdx: i, prob: p }));
  while (nodes.length > 1) {
    nodes.sort((a, b) => a.prob - b.prob || (a.symIdx ?? 99) - (b.symIdx ?? 99));
    const lo = nodes.shift()!;
    const hi = nodes.shift()!;
    nodes.push({ prob: lo.prob + hi.prob, left: hi, right: lo });
  }
  const codes = ['', '', '', ''];
  const lens = [0, 0, 0, 0];
  const walk = (node: HuffNode, path: string) => {
    if (node.symIdx !== undefined) {
      codes[node.symIdx] = path || '0';
      lens[node.symIdx] = (path || '0').length;
      return;
    }
    if (node.left) walk(node.left, path + '0');
    if (node.right) walk(node.right, path + '1');
  };
  walk(nodes[0], '');
  return { root: nodes[0], codes, lens };
}

function probsFromPa(pa: number): number[] {
  const rem = Math.max(0.01, 1 - pa);
  return [pa, rem * (4 / 7), rem * (2 / 7), rem * (1 / 7)];
}

function entropyBits(probs: number[]): number {
  let h = 0;
  for (const p of probs) if (p > 1e-12) h -= p * Math.log2(p);
  return h;
}

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number) {
  canvas.style.height = `${cssH}px`;
}

// Dasher bigram model (5 symbols: e, t, a, o, _)
const DA_ALPH = ['e', 't', 'a', 'o', '_'] as const;
type DaChar = (typeof DA_ALPH)[number];
const DA_MATCH: Record<DaChar, number[]> = {
  e: [0.1, 0.15, 0.15, 0.1, 0.5],
  t: [0.4, 0.08, 0.22, 0.2, 0.1],
  a: [0.08, 0.32, 0.06, 0.04, 0.5],
  o: [0.1, 0.22, 0.08, 0.1, 0.5],
  _: [0.22, 0.34, 0.2, 0.14, 0.1],
};
const DA_UNIF = [0.2, 0.2, 0.2, 0.2, 0.2];
const DA_MISMATCH: Record<DaChar, number[]> = {
  e: [0.42, 0.08, 0.08, 0.34, 0.08],
  t: [0.06, 0.44, 0.06, 0.06, 0.38],
  a: [0.4, 0.06, 0.36, 0.1, 0.08],
  o: [0.42, 0.06, 0.36, 0.08, 0.08],
  _: [0.08, 0.06, 0.08, 0.38, 0.4],
};
type DaMode = 'matched' | 'uniform' | 'mismatch';

function daProbs(prev: DaChar, mode: DaMode): number[] {
  if (mode === 'uniform') return DA_UNIF;
  if (mode === 'mismatch') return DA_MISMATCH[prev];
  return DA_MATCH[prev];
}

export function mountToys(root: HTMLElement): () => void {
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string) => Array.from(root.querySelectorAll<T>(sel));

  let T = getThemeColors();
  let activeHl: string | null = null;
  let rafDasher: number | null = null;

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  function syncSwatches() {
    q('#sw-ha-huff').style.background = rgba(T.amber, 0.92);
    q('#sw-ha-arith').style.background = rgba(T.blue, 0.92);
    q('#sw-ha-ent').style.background = rgba(T.teal, 0.92);
    q('#sw-da-slice').style.background = rgba(T.blue, 0.9);
    q('#sw-da-bits').style.background = rgba(T.crimson, 0.9);
    q('#sw-kr-sum').style.background = rgba(T.teal, 0.9);
    q('#sw-kr-red').style.background = rgba(T.crimson, 0.9);
  }

  // =========================================================================
  // Stage 01 — Huffman Tree vs. Arithmetic Coding
  // =========================================================================
  const haCanvas = q<HTMLCanvasElement>('#canvas-huff-arith');
  const haPresetBtns = qa<HTMLButtonElement>('.ha-preset');
  const btnHaBurst = q<HTMLButtonElement>('#btn-ha-burst');
  const btnHaDraw = q<HTMLButtonElement>('#btn-ha-draw');
  const slHaPa = q<HTMLInputElement>('#sl-ha-pa');
  const slHaN = q<HTMLInputElement>('#sl-ha-n');
  const valHaPa = q('#val-ha-pa');
  const valHaN = q('#val-ha-n');
  const haReadout = q('#ha-readout');
  const haEq = q('#ha-eq');

  let haProbs = [...PRESETS_HA.skewed];
  let haN = 10;
  let haSeed = 17;
  let haBurst = false;
  let haStream: number[] = [];

  function sampleHaStream() {
    if (haBurst) {
      haStream = Array.from({ length: haN }, () => 0);
      return;
    }
    const rng = createSeededRng(haSeed);
    const out: number[] = [];
    for (let i = 0; i < haN; i++) {
      const u = rng();
      let acc = 0;
      let pick = 3;
      for (let j = 0; j < 4; j++) {
        acc += haProbs[j];
        if (u <= acc) {
          pick = j;
          break;
        }
      }
      out.push(pick);
    }
    haStream = out;
  }
  sampleHaStream();

  function drawHa() {
    const rectW = Math.max(260, Math.floor(haCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 460 : 335;
    syncCanvasHeight(haCanvas, cssH);
    const { ctx, w, h } = fitCanvas(haCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlHuff = activeHl === 'huff-len';
    const hlArith = activeHl === 'arith-width';
    const hlEnt = activeHl === 'shannon-floor';

    const { root: treeRoot, codes, lens } = buildHuffman(haProbs);
    const H = entropyBits(haProbs);
    const eLen = haProbs.reduce((s, p, i) => s + p * lens[i], 0);
    const symColors: RGB[] = [T.blue, T.teal, T.amber, T.crimson];

    const padL = 22;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 185 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 36) * 0.48), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 185 + 54, w: w - padL - padR, h: h - (padT + 185 + 54) - padB }
      : { x: lBox.x + lBox.w + 36, y: padT, w: w - (lBox.x + lBox.w + 36) - padR, h: h - padT - padB };

    // Left panel: live Huffman binary tree
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Optimal Huffman Prefix Tree', lBox.x, lBox.y - 22);

    const maxDepth = Math.max(...lens);
    const leafPositions = new Map<number, number>();
    let leafCursor = 0;
    const assignX = (node: HuffNode): number => {
      if (node.symIdx !== undefined) {
        const px = lBox.x + 28 + (leafCursor / 3) * Math.max(80, lBox.w - 56);
        leafCursor++;
        leafPositions.set(node.symIdx, px);
        return px;
      }
      const lx = node.left ? assignX(node.left) : lBox.x + lBox.w / 2;
      const rx = node.right ? assignX(node.right) : lBox.x + lBox.w / 2;
      return (lx + rx) / 2;
    };
    assignX(treeRoot);

    const levelH = Math.min(54, (lBox.h - 46) / Math.max(1, maxDepth));
    const drawNode = (node: HuffNode, depth: number): { x: number; y: number } => {
      const y = lBox.y + 18 + depth * levelH;
      if (node.symIdx !== undefined) {
        const x = leafPositions.get(node.symIdx) ?? lBox.x + lBox.w / 2;
        const col = symColors[node.symIdx];
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fillStyle = rgba(col, hlHuff ? 0.98 : 0.2);
        ctx.fill();
        ctx.strokeStyle = rgba(col, 0.96);
        ctx.lineWidth = hlHuff ? 2.8 : 2;
        ctx.stroke();

        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = hlHuff ? rgba(T.card, 1) : rgba(T.fg, 0.96);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(SYMS[node.symIdx], x, y);

        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(col, 1);
        ctx.textBaseline = 'top';
        ctx.fillText(codes[node.symIdx], x, y + 18);
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(T.muted, 0.9);
        ctx.fillText(`${haProbs[node.symIdx].toFixed(2)}`, x, y + 32);
        return { x, y };
      }
      const lp = drawNode(node.left!, depth + 1);
      const rp = drawNode(node.right!, depth + 1);
      const x = (lp.x + rp.x) / 2;

      const drawEdge = (child: { x: number; y: number }, bit: string) => {
        ctx.beginPath();
        ctx.moveTo(x, y + 6);
        ctx.lineTo(child.x, child.y - 14);
        ctx.strokeStyle = rgba(T.muted, hlHuff ? 0.92 : 0.55);
        ctx.lineWidth = hlHuff ? 2.4 : 1.6;
        ctx.stroke();
        const mx = (x + child.x) / 2 + (bit === '0' ? -9 : 9);
        const my = (y + 6 + child.y - 14) / 2;
        ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(T.fg, 0.78);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bit, mx, my);
      };
      drawEdge(lp, '0');
      drawEdge(rp, '1');

      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = rgba(T.muted, 0.8);
      ctx.fill();
      return { x, y };
    };
    drawNode(treeRoot, 0);

    // Right panel: cumulative bit cost on active stream
    const huffCum: number[] = [0];
    const arithCum: number[] = [0];
    const entCum: number[] = [0];
    for (let i = 0; i < haStream.length; i++) {
      const s = haStream[i];
      huffCum.push(huffCum[i] + lens[s]);
      arithCum.push(arithCum[i] - Math.log2(Math.max(1e-6, haProbs[s])));
      entCum.push(entCum[i] + H);
    }
    const totalHuff = huffCum[haStream.length];
    const totalArith = arithCum[haStream.length];
    const totalEnt = entCum[haStream.length];
    const yMax = Math.max(totalHuff, totalArith, totalEnt, 4) * 1.16;

    const toRX = (i: number) => rBox.x + 28 + (i / Math.max(1, haStream.length)) * (rBox.w - 94);
    const toRY = (v: number) => rBox.y + rBox.h - 24 - clamp(v / yMax, 0, 1.02) * (rBox.h - 32);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `Stream Cost: ${haStream.map((s) => SYMS[s]).join('').slice(0, 16)}${haStream.length > 16 ? '…' : ''}`,
      rBox.x,
      rBox.y - 22,
    );

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x + 28, rBox.y + 8);
    ctx.lineTo(rBox.x + 28, rBox.y + rBox.h - 24);
    ctx.lineTo(rBox.x + rBox.w - 8, rBox.y + rBox.h - 24);
    ctx.stroke();

    const drawSeries = (arr: number[], col: RGB, lw: number, dashed: boolean, dim: boolean) => {
      ctx.save();
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const px = toRX(i);
        const py = toRY(arr[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(col, dim ? 0.32 : 0.96);
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.restore();
      const lx = toRX(arr.length - 1);
      const ly = toRY(arr[arr.length - 1]);
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(col, dim ? 0.35 : 1);
      ctx.fill();
    };

    drawSeries(entCum, T.teal, hlEnt ? 3.2 : 2.1, true, hlHuff || hlArith);
    drawSeries(arithCum, T.blue, hlArith ? 3.4 : 2.3, false, hlHuff || hlEnt);
    drawSeries(huffCum, T.amber, hlHuff ? 3.4 : 2.3, false, hlArith || hlEnt);

    // End labels placed to the right of terminal dots with collision separation
    const lblEntries = [
      { y: toRY(totalEnt), text: `nH ${totalEnt.toFixed(1)}b`, col: T.teal },
      { y: toRY(totalHuff), text: `Huff ${totalHuff.toFixed(0)}b`, col: T.amber },
      { y: toRY(totalArith), text: `Arith ${totalArith.toFixed(1)}b`, col: T.blue },
    ].sort((a, b) => a.y - b.y);
    const minGap = 13;
    for (let i = 1; i < lblEntries.length; i++) {
      if (lblEntries[i].y - lblEntries[i - 1].y < minGap) {
        lblEntries[i].y = lblEntries[i - 1].y + minGap;
      }
    }
    const maxLblY = rBox.y + rBox.h - 26;
    if (lblEntries[lblEntries.length - 1].y > maxLblY) {
      lblEntries[lblEntries.length - 1].y = maxLblY;
      for (let i = lblEntries.length - 2; i >= 0; i--) {
        if (lblEntries[i + 1].y - lblEntries[i].y < minGap) {
          lblEntries[i].y = lblEntries[i + 1].y - minGap;
        }
      }
    }
    const lblX = toRX(haStream.length) + 7;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const item of lblEntries) {
      ctx.fillStyle = rgba(item.col, 1);
      ctx.fillText(item.text, lblX, item.y);
    }

    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.muted, 0.92);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('0', rBox.x + 23, toRY(0));
    ctx.fillText(`${Math.round(yMax)}`, rBox.x + 23, toRY(yMax));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    [0, Math.round(haStream.length / 2), haStream.length].forEach((idx) =>
      ctx.fillText(String(idx), toRX(idx), rBox.y + rBox.h - 19),
    );

    // Bottom tiny interval ribbon showing final arithmetic width
    const widthVal = Math.pow(2, -totalArith);
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(T.subtle, 0.95);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      `[0,1] sub-interval width w = ${widthVal >= 0.001 ? widthVal.toFixed(4) : widthVal.toExponential(2)}`,
      rBox.x + 28,
      rBox.y + rBox.h + 18,
    );

    valHaPa.textContent = haProbs[0].toFixed(2);
    valHaN.textContent = `n = ${haN}`;
    haReadout.textContent = `E[ℓ_Huff] = ${eLen.toFixed(3)} b/sym | H(p) = ${H.toFixed(3)} b/sym | overhead = +${(eLen - H).toFixed(3)} b`;
    haEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Stream</span>` +
      renderInlineMath(
        `\\hl{shannon-floor}{teal}{nH=${totalEnt.toFixed(1)}} \\;\\; \\hl{arith-width}{blue}{L_{\\mathrm{a}}=${totalArith.toFixed(2)}} \\;\\; \\hl{huff-len}{amber}{L_{\\mathrm{H}}=${totalHuff}\\text{ b}}`,
        false,
      ) +
      `</div>`;
  }

  haPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = PRESETS_HA[btn.dataset.preset ?? 'skewed'];
      if (!p) return;
      haProbs = [...p];
      haBurst = false;
      slHaPa.value = String(haProbs[0]);
      haPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      sampleHaStream();
      drawHa();
    });
  });

  btnHaBurst.addEventListener('click', () => {
    haBurst = true;
    sampleHaStream();
    drawHa();
  });

  btnHaDraw.addEventListener('click', () => {
    haBurst = false;
    haSeed += 13;
    sampleHaStream();
    drawHa();
  });

  slHaPa.addEventListener('input', () => {
    haProbs = probsFromPa(Number(slHaPa.value));
    haPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    sampleHaStream();
    drawHa();
  });

  slHaN.addEventListener('input', () => {
    haN = Number(slHaN.value);
    sampleHaStream();
    drawHa();
  });

  // =========================================================================
  // Stage 02 — MacKay's Dasher Zooming Alphabet
  // =========================================================================
  const daCanvas = q<HTMLCanvasElement>('#canvas-dasher');
  const daModeBtns = qa<HTMLButtonElement>('.da-mode');
  const daKeys = qa<HTMLButtonElement>('.da-key');
  const btnDaDemo = q<HTMLButtonElement>('#btn-da-demo');
  const btnDaUndo = q<HTMLButtonElement>('#btn-da-undo');
  const btnDaReset = q<HTMLButtonElement>('#btn-da-reset');
  const valDaStr = q('#val-da-str');
  const daReadout = q('#da-readout');
  const daEq = q('#da-eq');

  let daMode: DaMode = 'matched';
  let daSeq: DaChar[] = ['t', 'e'];
  let daZoomAnim = 1.0;
  let lastClickRegions: Array<{ ch: DaChar; y0: number; y1: number; x0: number; x1: number }> = [];

  function daColor(ch: DaChar): RGB {
    const map: Record<DaChar, RGB> = {
      e: T.blue,
      t: T.teal,
      a: T.amber,
      o: T.purple,
      _: T.crimson,
    };
    return map[ch];
  }

  function animateDasherZoom() {
    if (prefersReducedMotion()) {
      daZoomAnim = 1.0;
      drawDa();
      return;
    }
    if (rafDasher !== null) cancelAnimationFrame(rafDasher);
    const start = performance.now();
    daZoomAnim = 0.0;
    const step = (now: number) => {
      const t = clamp((now - start) / 280, 0, 1);
      daZoomAnim = 1 - Math.pow(1 - t, 3);
      drawDa();
      if (t < 1) rafDasher = requestAnimationFrame(step);
      else rafDasher = null;
    };
    rafDasher = requestAnimationFrame(step);
  }

  function drawDa() {
    const rectW = Math.max(260, Math.floor(daCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 390 : 335;
    syncCanvasHeight(daCanvas, cssH);
    const { ctx, w, h } = fitCanvas(daCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlSlice = activeHl === 'dasher-slice';
    const hlBits = activeHl === 'cross-ent-bits';

    const padL = 22;
    const padR = 18;
    const padT = 34;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 195 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 32) * 0.66), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 195 + 48, w: w - padL - padR, h: h - (padT + 195 + 48) - padB }
      : { x: lBox.x + lBox.w + 32, y: padT, w: w - (lBox.x + lBox.w + 32) - padR, h: h - padT - padB };

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      stacked ? 'Click a lane in the right column →' : 'Click any colored lane in the right column to zoom →',
      lBox.x,
      lBox.y - 22,
    );

    // Build displayed column history (up to last 4 steps + active next-symbol column)
    const maxCols = 5;
    const activeHistory: Array<{ prev: DaChar; picked: DaChar | null }> = [];
    const startIdx = Math.max(0, daSeq.length - (maxCols - 1));
    for (let i = startIdx; i < daSeq.length; i++) {
      activeHistory.push({ prev: i === 0 ? '_' : daSeq[i - 1], picked: daSeq[i] });
    }
    const lastPrev: DaChar = daSeq.length > 0 ? daSeq[daSeq.length - 1] : '_';
    activeHistory.push({ prev: lastPrev, picked: null });

    const colGap = 14;
    const colW = (lBox.w - colGap * (activeHistory.length - 1)) / activeHistory.length;
    lastClickRegions = [];

    // Compute exact cumulative bits & matched true bits
    let totalBits = 0;
    let matchedBits = 0;
    let prevTracker: DaChar = '_';
    for (const ch of daSeq) {
      const idx = DA_ALPH.indexOf(ch);
      totalBits -= Math.log2(daProbs(prevTracker, daMode)[idx]);
      matchedBits -= Math.log2(daProbs(prevTracker, 'matched')[idx]);
      prevTracker = ch;
    }

    activeHistory.forEach((step, ci) => {
      const x0 = lBox.x + ci * (colW + colGap);
      const ps = daProbs(step.prev, daMode);
      const isLast = ci === activeHistory.length - 1;
      const slide = isLast ? (1 - daZoomAnim) * 14 : 0;
      let yCur = lBox.y;

      ps.forEach((pv, si) => {
        const ch = DA_ALPH[si];
        const segH = pv * lBox.h;
        const isPicked = step.picked === ch;
        const col = daColor(ch);

        ctx.fillStyle = rgba(
          col,
          isLast
            ? hlSlice
              ? 0.42
              : 0.25
            : isPicked
              ? 0.56
              : 0.10,
        );
        ctx.fillRect(x0 + slide, yCur, colW, Math.max(1, segH - 1));
        ctx.strokeStyle = rgba(col, isPicked || isLast ? 0.95 : 0.35);
        ctx.lineWidth = isPicked ? 2.2 : 1;
        ctx.strokeRect(x0 + slide, yCur, colW, Math.max(1, segH - 1));

        if (segH >= 15) {
          ctx.font = `${isPicked || isLast ? '700' : '600'} 11px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.fillStyle = rgba(T.fg, isPicked || isLast ? 0.96 : 0.65);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const lbl = segH >= 32 ? `${ch} ${(pv * 100).toFixed(0)}%` : ch;
          ctx.fillText(lbl, x0 + slide + colW / 2, yCur + segH / 2);
        }

        if (isPicked && ci < activeHistory.length - 1) {
          // Draw zoom connector trapezoid to the next column
          const nx0 = lBox.x + (ci + 1) * (colW + colGap);
          ctx.beginPath();
          ctx.moveTo(x0 + colW, yCur);
          ctx.lineTo(nx0, lBox.y);
          ctx.lineTo(nx0, lBox.y + lBox.h);
          ctx.lineTo(x0 + colW, yCur + segH);
          ctx.closePath();
          ctx.fillStyle = rgba(col, hlSlice ? 0.18 : 0.08);
          ctx.fill();
        }

        if (isLast) {
          lastClickRegions.push({ ch, x0: x0 + slide, x1: x0 + slide + colW, y0: yCur, y1: yCur + segH });
        }

        yCur += segH;
      });

      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(isLast ? `after "${step.prev}"` : step.picked ?? '', x0 + colW / 2, lBox.y + lBox.h + 7);
    });

    // Right panel: cumulative bits spent vs. matched reference
    const maxB = Math.max(totalBits, matchedBits, daSeq.length * Math.log2(5), 4) * 1.18;
    const toRY = (v: number) => rBox.y + rBox.h - 20 - clamp(v / maxB, 0, 1.02) * (rBox.h - 28);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Cumulative Bits Spent', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h - 20);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h - 20);
    ctx.stroke();

    const bw = Math.min(48, rBox.w * 0.34);
    const x1 = rBox.x + rBox.w * 0.30;
    const x2 = rBox.x + rBox.w * 0.72;
    ctx.fillStyle = rgba(T.blue, hlBits ? 0.4 : 0.85);
    ctx.fillRect(x1 - bw / 2, toRY(matchedBits), bw, rBox.y + rBox.h - 20 - toRY(matchedBits));
    ctx.fillStyle = rgba(T.crimson, hlSlice ? 0.4 : 0.88);
    ctx.fillRect(x2 - bw / 2, toRY(totalBits), bw, rBox.y + rBox.h - 20 - toRY(totalBits));

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = rgba(T.blue, 1);
    ctx.fillText(`${matchedBits.toFixed(2)}`, x1, toRY(matchedBits) - 4);
    ctx.fillStyle = rgba(T.crimson, 1);
    ctx.fillText(`${totalBits.toFixed(2)}`, x2, toRY(totalBits) - 4);

    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.textBaseline = 'top';
    ctx.fillText('Matched', x1, rBox.y + rBox.h - 15);
    ctx.fillText('Active Q', x2, rBox.y + rBox.h - 15);

    const bpc = daSeq.length > 0 ? totalBits / daSeq.length : 0;
    const word = daSeq.join('');
    valDaStr.textContent = word ? `"${word}"` : '(empty)';
    daReadout.textContent = `${daSeq.length} ch | ${totalBits.toFixed(2)} bits (${bpc.toFixed(2)} b/ch) | width = 2^(−${totalBits.toFixed(2)})`;
    daEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Dasher</span>` +
      renderInlineMath(
        `\\hl{cross-ent-bits}{crimson}{L=${totalBits.toFixed(2)}\\text{ b}} \\; (${bpc.toFixed(2)}/\\text{ch}) \\; \\hl{dasher-slice}{blue}{\\text{KL}=${Math.max(0, totalBits - matchedBits).toFixed(2)}\\text{ b}}`,
        false,
      ) +
      `</div>`;
  }

  function appendDa(ch: DaChar) {
    if (daSeq.length >= 12) daSeq = daSeq.slice(1);
    daSeq.push(ch);
    animateDasherZoom();
  }

  daCanvas.addEventListener('click', (ev) => {
    const rect = daCanvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    for (const reg of lastClickRegions) {
      if (x >= reg.x0 && x <= reg.x1 && y >= reg.y0 && y <= reg.y1) {
        appendDa(reg.ch);
        break;
      }
    }
  });
  daCanvas.style.cursor = 'pointer';

  daModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      daMode = (btn.dataset.mode as DaMode) ?? 'matched';
      daModeBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawDa();
    });
  });
  daKeys.forEach((btn) => {
    btn.addEventListener('click', () => {
      const ch = btn.dataset.ch as DaChar;
      if (ch) appendDa(ch);
    });
  });
  btnDaDemo.addEventListener('click', () => {
    daSeq = ['t', 'e', 'a', '_'];
    animateDasherZoom();
  });
  btnDaUndo.addEventListener('click', () => {
    if (daSeq.length > 0) daSeq.pop();
    drawDa();
  });
  btnDaReset.addEventListener('click', () => {
    daSeq = [];
    drawDa();
  });

  // =========================================================================
  // Stage 03 — Kraft Inequality Budget & Redundancy Bars
  // =========================================================================
  const krCanvas = q<HTMLCanvasElement>('#canvas-kraft');
  const krPresetBtns = qa<HTMLButtonElement>('.kr-preset');
  const slKr = [
    q<HTMLInputElement>('#sl-kr-l1'),
    q<HTMLInputElement>('#sl-kr-l2'),
    q<HTMLInputElement>('#sl-kr-l3'),
    q<HTMLInputElement>('#sl-kr-l4'),
  ];
  const valKr = [q('#val-kr-l1'), q('#val-kr-l2'), q('#val-kr-l3'), q('#val-kr-l4')];
  const krReadout = q('#kr-readout');
  const krEq = q('#kr-eq');

  const KR_PROBS = [0.72, 0.16, 0.08, 0.04];
  const KR_PRESETS: Record<string, number[]> = {
    opt: [1, 2, 3, 3],
    bal: [2, 2, 2, 2],
    slack: [1, 3, 3, 4],
    over: [1, 1, 2, 3],
  };
  let krLens = [1, 2, 3, 3];

  function drawKr() {
    const rectW = Math.max(260, Math.floor(krCanvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 430 : 325;
    syncCanvasHeight(krCanvas, cssH);
    const { ctx, w, h } = fitCanvas(krCanvas, cssH);
    ctx.clearRect(0, 0, w, h);

    const hlKraft = activeHl === 'kraft-budget';
    const hlRed = activeHl === 'redundancy-gap';

    const symColors: RGB[] = [T.blue, T.teal, T.amber, T.purple];
    const kraftSum = krLens.reduce((s, l) => s + Math.pow(2, -l), 0);
    const valid = kraftSum <= 1.0 + 1e-9;
    const H = entropyBits(KR_PROBS);
    const eLen = KR_PROBS.reduce((s, p, i) => s + p * krLens[i], 0);
    const red = eLen - H;

    const padL = 26;
    const padR = 20;
    const padT = 36;
    const padB = 34;
    const lBox = stacked
      ? { x: padL, y: padT, w: w - padL - padR, h: 150 }
      : { x: padL, y: padT, w: Math.round((w - padL - padR - 42) * 0.50), h: h - padT - padB };
    const rBox = stacked
      ? { x: padL, y: padT + 150 + 54, w: w - padL - padR, h: h - (padT + 150 + 54) - padB }
      : { x: lBox.x + lBox.w + 42, y: padT, w: w - (lBox.x + lBox.w + 42) - padR, h: h - padT - padB };

    // Left panel: Kraft shelf [0, 1] with overflow zone up to max(1.25, kraftSum * 1.08)
    const shelfMax = Math.max(1.25, kraftSum * 1.08);
    const toLX = (v: number) => lBox.x + (v / shelfMax) * lBox.w;
    const barY = lBox.y + lBox.h * 0.30;
    const barH = Math.min(62, lBox.h * 0.34);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Unit Prefix-Free Shelf [0, 1]', lBox.x, lBox.y - 22);

    ctx.fillStyle = rgba(T.surface, 1);
    ctx.fillRect(lBox.x, barY, toLX(1) - lBox.x, barH);
    ctx.strokeStyle = rgba(T.border, 1);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(lBox.x, barY, toLX(1) - lBox.x, barH);

    // Overflow danger tint
    ctx.fillStyle = rgba(T.crimson, 0.08);
    ctx.fillRect(toLX(1), barY, lBox.x + lBox.w - toLX(1), barH);

    let acc = 0;
    krLens.forEach((l, i) => {
      const wd = Math.pow(2, -l);
      const bx0 = toLX(acc);
      const bw = Math.max(2, toLX(acc + wd) - bx0);
      const spills = acc + wd > 1.0 + 1e-9;
      ctx.fillStyle = rgba(spills ? T.crimson : symColors[i], hlKraft ? 0.92 : 0.72);
      ctx.fillRect(bx0, barY + 2, Math.max(1, bw - 1), barH - 4);
      if (bw >= 24) {
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(T.card, 1);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(SYMS[i], bx0 + bw / 2, barY + barH / 2 - 6);
        ctx.font = '9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`1/${1 << l}`, bx0 + bw / 2, barY + barH / 2 + 8);
      }
      acc += wd;
    });

    // Limit wall at 1.0
    const wallX = toLX(1.0);
    ctx.save();
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = rgba(valid ? T.teal : T.crimson, 0.96);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(wallX, barY - 12);
    ctx.lineTo(wallX, barY + barH + 14);
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(valid ? T.teal : T.crimson, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Limit = 1.0', wallX, barY - 15);

    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(valid ? T.teal : T.crimson, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      valid
        ? `K = ${kraftSum.toFixed(4)} <= 1.0 (Prefix-Free OK!)`
        : `K = ${kraftSum.toFixed(4)} > 1.0 (COLLISION!)`,
      lBox.x,
      barY + barH + 22,
    );

    // Right panel: assigned integer l_i vs ideal -log2 p_i
    const maxL = Math.max(5, ...krLens);
    const toRY = (v: number) => rBox.y + rBox.h - 20 - (v / maxL) * (rBox.h - 32);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.94);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Assigned ℓᵢ vs. Ideal −log₂ pᵢ', rBox.x, rBox.y - 22);

    ctx.strokeStyle = rgba(T.muted, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rBox.x, rBox.y + rBox.h - 20);
    ctx.lineTo(rBox.x + rBox.w, rBox.y + rBox.h - 20);
    ctx.stroke();

    const slotW = rBox.w / 4;
    const bw = Math.min(26, slotW * 0.32);
    krLens.forEach((l, i) => {
      const ideal = -Math.log2(KR_PROBS[i]);
      const cx = rBox.x + (i + 0.5) * slotW;
      // Ideal bar
      ctx.fillStyle = rgba(T.teal, hlRed ? 0.35 : 0.78);
      ctx.fillRect(cx - bw - 1, toRY(ideal), bw, rBox.y + rBox.h - 20 - toRY(ideal));
      // Assigned bar
      ctx.fillStyle = rgba(l > ideal ? T.crimson : T.blue, hlKraft ? 0.4 : 0.88);
      ctx.fillRect(cx + 1, toRY(l), bw, rBox.y + rBox.h - 20 - toRY(l));

      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = rgba(T.teal, 1);
      ctx.fillText(ideal.toFixed(1), cx - bw / 2 - 1, toRY(ideal) - 3);
      ctx.fillStyle = rgba(l > ideal ? T.crimson : T.blue, 1);
      ctx.fillText(String(l), cx + bw / 2 + 1, toRY(l) - 3);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.textBaseline = 'top';
      ctx.fillText(SYMS[i], cx, rBox.y + rBox.h - 15);
    });

    krLens.forEach((l, i) => {
      valKr[i].textContent = `${l} ${l === 1 ? 'bit' : 'bits'}`;
    });
    krReadout.textContent = `Kraft = ${kraftSum.toFixed(4)} (${valid ? 'Valid' : 'Overbudget'}) | E[ℓ] = ${eLen.toFixed(3)} b | R = ${red >= 0 ? '+' : ''}${red.toFixed(3)} b`;
    krEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Budget</span>` +
      renderInlineMath(
        `\\hl{kraft-budget}{teal}{K=${kraftSum.toFixed(3)}}${valid ? '\\le 1' : '>1'} \\; \\mathbb{E}[\\ell]=${eLen.toFixed(2)} \\; \\hl{redundancy-gap}{crimson}{R=${red >= 0 ? '+' : ''}${red.toFixed(2)}\\text{ b}}`,
        false,
      ) +
      `</div>`;
  }

  krPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = KR_PRESETS[btn.dataset.preset ?? 'opt'];
      if (!p) return;
      krLens = [...p];
      krLens.forEach((l, i) => (slKr[i].value = String(l)));
      krPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawKr();
    });
  });

  slKr.forEach((sl, idx) => {
    sl.addEventListener('input', () => {
      krLens[idx] = Number(sl.value);
      krPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      drawKr();
    });
  });

  function drawAll() {
    drawHa();
    drawDa();
    drawKr();
  }

  syncSwatches();
  drawAll();

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([haCanvas, daCanvas, krCanvas], drawAll);
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    drawAll();
  });

  return () => {
    if (rafDasher !== null) cancelAnimationFrame(rafDasher);
    offMathHl();
    offTheme();
    offResize();
  };
}
