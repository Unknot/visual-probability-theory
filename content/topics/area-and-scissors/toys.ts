import { fitCanvas, getThemeColors, observeResize, rgba } from '../../../src/lib/canvas';
import { renderInlineMath } from '../../../src/lib/markdown';
import { easeInOutCubic, lerp } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import { wireCodeDrawers, wireQuizCards } from '../../../src/components/VizStage';

const SQ_PRESETS: Record<string, { pA: number; pBA: number; pBnA: number; desc: string }> = {
  rain_umbrella: {
    pA: 0.3,
    pBA: 0.85,
    pBnA: 0.1,
    desc: '<strong>Rain &amp; Umbrella (Dependent):</strong> A = It rains today (30%), B = Person carries an umbrella (85% when raining vs 10% when dry).',
  },
  coin_die: {
    pA: 0.5,
    pBA: 0.33,
    pBnA: 0.33,
    desc: '<strong>Coin &amp; Die (Independent):</strong> A = Coin lands Heads (50%), B = Die rolls 5 or 6 (33% regardless of the coin).',
  },
  hearts_face: {
    pA: 0.25,
    pBA: 0.23,
    pBnA: 0.23,
    desc: '<strong>Hearts &amp; Face Card (Independent):</strong> A = Heart (13/52 = 25%), B = J, Q, or K (3/13 ≈ 23% inside Hearts, 9/39 ≈ 23% outside).',
  },
  student_bal: {
    pA: 0.29,
    pBA: 0.49,
    pBnA: 0.28,
    desc: '<strong>Student &amp; High Balance (Dependent &mdash; Credit data):</strong> A = Student (29%), B = Balance &gt; $1,000 (49% vs 28% for non-students).',
  },
  disjoint: {
    pA: 0.33,
    pBA: 0.0,
    pBnA: 0.5,
    desc: '<strong>Disjoint Events (Maximally Dependent!):</strong> A = Roll 1 or 2 (33%), B = Roll 5 or 6 (0% inside A vs 50% outside A). Zero overlap means a dramatic cliff!',
  },
  urn_no_replace: {
    pA: 0.4,
    pBA: 0.33,
    pBnA: 0.44,
    desc: '<strong>Urn Without Replacement (Dependent, Yet Symmetric):</strong> 4 Red, 6 Blue. Knowing Draw 1 was Red drops Draw 2 from 44% (4/9) to 33% (3/9), yet total P(Draw 2 Red) stays ~40% (4/10) by symmetry (<em>exchangeability</em>).',
  },
};

const BAYES_PRESETS: Record<string, { pd: number; sens: number; fpr: number }> = {
  med: { pd: 1.0, sens: 95.0, fpr: 5.0 },
  default: { pd: 3.3, sens: 80.0, fpr: 8.0 },
  fraud: { pd: 0.5, sens: 90.0, fpr: 2.0 },
};

const QUIZ_EXPLANATIONS: Record<string, string> = {
  b: 'Independence means crossing the wall of $A$ does not change the conditional height of $B$: $\\mathbb{P}(B \\mid A) = \\mathbb{P}(B \\mid \\text{not } A)$. Disjoint events (zero overlap) are actually maximally dependent—if $A$ happens, $B$ becomes impossible!',
  c: 'On a 1% rare disease, doubling the false-alarm rate from 5% to 10% nearly doubles the huge False Positive pool ($4.95\\% \\to 9.90\\%$) while True Positives stay at $0.95\\%$. That drops $\\mathbb{P}(D \\mid +)$ from $16.1\\%$ down to $8.8\\%$—even though sensitivity never budged!',
};

interface Dart {
  x: number;
  y: number;
  type: 'tp' | 'fp' | 'neg';
}

export function mountToys(root: HTMLElement): () => void {
  const reducedMotion = prefersReducedMotion();
  let T = getThemeColors();

  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  const qa = <E extends HTMLElement>(sel: string) => Array.from(root.querySelectorAll<E>(sel));

  wireCodeDrawers(root);
  wireQuizCards(root, QUIZ_EXPLANATIONS);

  const sqCanvas = q<HTMLCanvasElement>('#canvas-square');
  const bayesCanvas = q<HTMLCanvasElement>('#canvas-bayes');
  const mcCanvas = q<HTMLCanvasElement>('#canvas-mc');

  const slPA = q<HTMLInputElement>('#sl-pa');
  const slPBA = q<HTMLInputElement>('#sl-pba');
  const slPBnA = q<HTMLInputElement>('#sl-pbna');
  const valPA = q<HTMLElement>('#val-pa');
  const valPBA = q<HTMLElement>('#val-pba');
  const valPBnA = q<HTMLElement>('#val-pbna');
  const sqEq = q<HTMLElement>('#sq-eq');
  const sqScenarioEl = q<HTMLElement>('#sq-scenario');
  const sqPresetBtns = qa<HTMLButtonElement>('.sq-preset');
  const sqTraceBtn = q<HTMLButtonElement>('#sq-trace-btn');
  const sqFlipBtn = q<HTMLButtonElement>('#sq-flip-btn');

  const slPD = q<HTMLInputElement>('#sl-pd');
  const slSens = q<HTMLInputElement>('#sl-sens');
  const slFPR = q<HTMLInputElement>('#sl-fpr');
  const valPD = q<HTMLElement>('#val-pd');
  const valSens = q<HTMLElement>('#val-sens');
  const valFPR = q<HTMLElement>('#val-fpr');
  const scissorsBtn = q<HTMLButtonElement>('#scissors-btn');
  const bayesAddTestBtn = q<HTMLButtonElement>('#bayes-add-test');
  const bayesResetTestsBtn = q<HTMLButtonElement>('#bayes-reset-tests');
  const bayesReadout = q<HTMLElement>('#bayes-readout');
  const bayesEq = q<HTMLElement>('#bayes-eq');
  const presetBtns = qa<HTMLButtonElement>('.preset-btn');

  const mcReadout = q<HTMLElement>('#mc-readout');
  const mcEstimate = q<HTMLElement>('#mc-estimate');
  const mcAutoBtn = q<HTMLButtonElement>('#mc-auto');

  let cutActive = false;
  let cutProgress = 0;
  let cutAnimFrame: number | null = null;
  let numPosTests = 1;

  let traceProduct = false;
  let flipOrder = false;
  let flipProgress = 0;
  let flipAnimFrame: number | null = null;

  let darts: Dart[] = [];
  let totalDarts = 0;
  let totalPos = 0;
  let totalTP = 0;
  let trace: Array<{ n: number; est: number }> = [];
  let autoTimer: number | null = null;

  function syncSwatches() {
    q('#sw-a').style.background = rgba(T.blue, 0.35);
    q('#sw-b').style.background = rgba(T.amber, 0.4);
    q('#sw-ab').style.background = rgba(T.purple, 0.72);
    const swNeither = q('#sw-neither');
    swNeither.style.background = rgba(T.surface, 1);
    swNeither.style.border = `1px solid ${rgba(T.border, 1)}`;
    q('#sw-tp').style.background = rgba(T.crimson, 0.85);
    q('#sw-fp').style.background = rgba(T.amber, 0.7);
    q('#sw-neg').style.background = rgba(T.muted, 0.22);
  }

  function getSquareMetrics() {
    const pA = Number(slPA.value);
    const pBA = Number(slPBA.value);
    const pBnA = Number(slPBnA.value);
    const pAB = pA * pBA;
    const pAonly = pA - pAB;
    const pNotAB = (1 - pA) * pBnA;
    const pB = pAB + pNotAB;
    const pAgivenB = pB > 1e-9 ? pAB / pB : 0;
    const pAgivenNotB = 1 - pB > 1e-9 ? pAonly / (1 - pB) : 0;
    const pUnion = pA + pB - pAB;
    const isIndep = Math.abs(pBA - pBnA) < 0.005;
    return { pA, pBA, pBnA, pAB, pAonly, pNotAB, pB, pAgivenB, pAgivenNotB, pUnion, isIndep };
  }

  function drawSquare() {
    const { ctx, w, h } = fitCanvas(sqCanvas, 305);
    const m = getSquareMetrics();

    valPA.textContent = m.pA.toFixed(2);
    valPBA.textContent = m.pBA.toFixed(2);
    valPBnA.textContent = m.pBnA.toFixed(2);

    const t = flipProgress;
    const showingB = t >= 0.5;
    const wLeftFrac = lerp(m.pA, m.pB, t);
    const hLeftFrac = lerp(m.pBA, m.pAgivenB, t);
    const hRightFrac = lerp(m.pBnA, m.pAgivenNotB, t);
    const pLeft = showingB ? m.pB : m.pA;
    const pCondLeft = showingB ? m.pAgivenB : m.pBA;
    const pCondRight = showingB ? m.pAgivenNotB : m.pBnA;
    const leftName = showingB ? 'B' : 'A';
    const rightName = showingB ? 'A' : 'B';
    const leftCol = showingB ? T.amber : T.blue;
    const rightCol = showingB ? T.blue : T.amber;

    const narrow = w < 520;
    const sqSize = narrow ? Math.min(w - 96, 186) : 204;
    const x0 = narrow ? Math.round((w - sqSize) / 2) + 14 : 82;
    const y0 = 34;
    const yBot = y0 + sqSize;
    const splitX = x0 + wLeftFrac * sqSize;
    const yTopL = y0 + (1 - hLeftFrac) * sqSize;
    const yTopR = y0 + (1 - hRightFrac) * sqSize;

    ctx.clearRect(0, 0, w, h);

    // Base background (Neither)
    ctx.fillStyle = rgba(T.surface, 1);
    ctx.fillRect(x0, y0, sqSize, sqSize);

    // Top-left (leftName only)
    const dimAlpha = traceProduct ? 0.12 : T.dark ? 0.34 : 0.28;
    ctx.fillStyle = rgba(leftCol, dimAlpha);
    ctx.fillRect(x0, y0, wLeftFrac * sqSize, (1 - hLeftFrac) * sqSize);

    // Bottom-right (rightName only)
    const rightAlpha = traceProduct ? 0.14 : T.dark ? 0.45 : 0.36;
    ctx.fillStyle = rgba(rightCol, rightAlpha);
    ctx.fillRect(splitX, yTopR, (1 - wLeftFrac) * sqSize, hRightFrac * sqSize);

    // Bottom-left overlap A ∩ B (always purple!)
    ctx.fillStyle = rgba(T.purple, traceProduct ? (T.dark ? 0.88 : 0.78) : T.dark ? 0.72 : 0.62);
    ctx.fillRect(x0, yTopL, wLeftFrac * sqSize, hLeftFrac * sqSize);

    // Highlight border on overlap rectangle when tracing Product Rule
    if (traceProduct) {
      ctx.strokeStyle = rgba(T.purple, 1);
      ctx.lineWidth = 2.6;
      ctx.strokeRect(x0 + 1, yTopL + 1, Math.max(0, wLeftFrac * sqSize - 2), Math.max(0, hLeftFrac * sqSize - 2));
    }

    // Stepped / flat roof of rightName conditioned on leftName
    ctx.strokeStyle = m.isIndep ? rgba(T.teal, 1) : rgba(showingB ? T.blue : T.amber, traceProduct ? 0.55 : 1);
    ctx.lineWidth = traceProduct ? 2 : 3;
    ctx.beginPath();
    ctx.moveTo(x0, yTopL);
    ctx.lineTo(splitX, yTopL);
    ctx.lineTo(splitX, yTopR);
    ctx.lineTo(x0 + sqSize, yTopR);
    ctx.stroke();

    // Conditioning divider wall
    ctx.strokeStyle = rgba(leftCol, traceProduct ? 0.7 : 0.95);
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(splitX, y0);
    ctx.lineTo(splitX, yBot);
    ctx.stroke();
    ctx.setLineDash([]);

    // Outer unit-square frame
    ctx.strokeStyle = rgba(T.fg, 0.6);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, y0, sqSize, sqSize);

    // Region labels inside square
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const wA = wLeftFrac * sqSize;
    const wnA = (1 - wLeftFrac) * sqSize;
    const hOvl = hLeftFrac * sqSize;
    if (wA > 48 && hOvl > 28) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('A∩B', x0 + wA / 2, yTopL + hOvl / 2 - 7);
      if (traceProduct && wA < 78) {
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      }
      ctx.fillText(
        traceProduct ? `${pLeft.toFixed(2)}×${pCondLeft.toFixed(2)}` : m.pAB.toFixed(3),
        x0 + wA / 2,
        yTopL + hOvl / 2 + 8,
      );
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    }
    if (wA > 44 && (1 - hLeftFrac) * sqSize > 28) {
      ctx.fillStyle = rgba(T.fg, traceProduct ? 0.45 : 0.9);
      ctx.fillText(`${leftName} only`, x0 + wA / 2, y0 + ((1 - hLeftFrac) * sqSize) / 2);
    }
    if (wnA > 48 && hRightFrac * sqSize > 26) {
      ctx.fillStyle = rgba(T.fg, traceProduct ? 0.45 : 0.92);
      ctx.fillText(`${rightName} only`, splitX + wnA / 2, yTopR + (hRightFrac * sqSize) / 2);
    }

    // Top slab width headers
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(leftCol, 1);
    ctx.textBaseline = 'bottom';
    if (wA > 38) ctx.fillText(`${leftName} (${pLeft.toFixed(2)})`, x0 + wA / 2, y0 - 8);
    ctx.fillStyle = rgba(T.muted, traceProduct ? 0.65 : 1);
    if (wnA > 54) ctx.fillText(`not ${leftName} (${(1 - pLeft).toFixed(2)})`, splitX + wnA / 2, y0 - 8);

    // Side height labels or Product Rule dimension brackets
    if (traceProduct) {
      // Left vertical bracket for height = P(rightName | leftName)
      const bx = x0 - 11;
      ctx.strokeStyle = rgba(T.purple, 0.95);
      ctx.lineWidth = 1.6;
      if (hOvl > 6) {
        ctx.beginPath();
        ctx.moveTo(bx + 5, yTopL);
        ctx.lineTo(bx, yTopL);
        ctx.lineTo(bx, yBot);
        ctx.lineTo(bx + 5, yBot);
        ctx.stroke();
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(T.purple, 1);
      const hy = Math.min(yBot - 16, Math.max(y0 + 14, yTopL + hOvl / 2));
      ctx.fillText(narrow ? `h=${pCondLeft.toFixed(2)}` : `P(${rightName}|${leftName})`, bx - 5, narrow ? hy : hy - 7);
      if (!narrow) {
        ctx.fillText(`h = ${pCondLeft.toFixed(2)}`, bx - 5, hy + 8);
      }

      // Bottom horizontal bracket for width = P(leftName)
      const by = yBot + 10;
      ctx.strokeStyle = rgba(leftCol, 0.95);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, by - 5);
      ctx.lineTo(x0, by);
      ctx.lineTo(splitX, by);
      ctx.lineTo(splitX, by - 5);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgba(leftCol, 1);
      ctx.fillText(
        narrow ? `w=${pLeft.toFixed(2)}` : `w = P(${leftName}) = ${pLeft.toFixed(2)}`,
        Math.max(x0 + 36, (x0 + splitX) / 2),
        by + 4,
      );
    } else {
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      ctx.fillStyle = rgba(T.fg, 0.85);
      ctx.fillText(pCondLeft.toFixed(2), x0 - 7, yTopL);
      ctx.textAlign = 'left';
      ctx.fillText(pCondRight.toFixed(2), x0 + sqSize + 7, yTopR);
    }

    // Bottom verdict caption
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = traceProduct ? rgba(T.purple, 1) : m.isIndep ? rgba(T.teal, 1) : rgba(T.amber, 1);
    const verdict = traceProduct
      ? `Overlap area = ${pLeft.toFixed(2)} × ${pCondLeft.toFixed(2)} = ${m.pAB.toFixed(3)}`
      : m.isIndep
        ? 'No step at the wall — A and B are INDEPENDENT'
        : `Step of ${Math.abs(m.pBA - m.pBnA).toFixed(2)} at wall A — A and B are DEPENDENT`;
    ctx.fillText(verdict, x0 + sqSize / 2, traceProduct ? yBot + 34 : yBot + 16);

    // Right panel: 2-Step Probability Tree (when Trace Product Rule is ON) or Exact Areas
    if (!narrow) {
      const px = x0 + sqSize + 52;
      const pw = w - px - 14;
      if (pw > 165) {
        if (traceProduct) {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.font = '700 13px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = rgba(T.fg, 0.92);
          ctx.fillText('2-Step Probability Tree', px, y0 - 2);
          ctx.font = '11px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = rgba(T.muted, 0.9);
          ctx.fillText('Bold branch = width × height', px, y0 + 16);

          const rootX = px + 10;
          const rootY = y0 + 36 + (sqSize - 30) * 0.5;
          const midX = px + pw * 0.36;
          const midTopY = y0 + 36 + (sqSize - 30) * 0.26;
          const midBotY = y0 + 36 + (sqSize - 30) * 0.76;
          const leafX = px + pw * 0.69;
          const leafYs = [
            y0 + 36 + (sqSize - 30) * 0.11,
            y0 + 36 + (sqSize - 30) * 0.39,
            y0 + 36 + (sqSize - 30) * 0.64,
            y0 + 36 + (sqSize - 30) * 0.91,
          ];

          const drawBranch = (x1: number, y1: number, x2: number, y2: number, col: typeof T.blue, active: boolean) => {
            ctx.strokeStyle = rgba(col, active ? 0.98 : 0.42);
            ctx.lineWidth = active ? 2.8 : 1.5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          };

          // First-stage branches
          drawBranch(rootX, rootY, midX, midTopY, leftCol, true);
          drawBranch(rootX, rootY, midX, midBotY, T.muted, false);

          // Second-stage branches
          drawBranch(midX, midTopY, leafX, leafYs[0], T.purple, true);
          drawBranch(midX, midTopY, leafX, leafYs[1], T.muted, false);
          drawBranch(midX, midBotY, leafX, leafYs[2], T.muted, false);
          drawBranch(midX, midBotY, leafX, leafYs[3], T.muted, false);

          // Branch weight labels
          ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = rgba(leftCol, 1);
          ctx.fillText(pLeft.toFixed(2), (rootX + midX) / 2 - 4, (rootY + midTopY) / 2 - 3);
          ctx.fillStyle = rgba(T.muted, 0.85);
          ctx.textBaseline = 'top';
          ctx.fillText((1 - pLeft).toFixed(2), (rootX + midX) / 2 - 4, (rootY + midBotY) / 2 + 4);

          ctx.textBaseline = 'bottom';
          ctx.fillStyle = rgba(T.purple, 1);
          ctx.fillText(pCondLeft.toFixed(2), (midX + leafX) / 2, (midTopY + leafYs[0]) / 2 - 2);
          ctx.fillStyle = rgba(T.muted, 0.8);
          ctx.textBaseline = 'top';
          ctx.fillText((1 - pCondLeft).toFixed(2), (midX + leafX) / 2, (midTopY + leafYs[1]) / 2 + 2);
          ctx.textBaseline = 'bottom';
          ctx.fillText(pCondRight.toFixed(2), (midX + leafX) / 2, (midBotY + leafYs[2]) / 2 - 2);
          ctx.textBaseline = 'top';
          ctx.fillText((1 - pCondRight).toFixed(2), (midX + leafX) / 2, (midBotY + leafYs[3]) / 2 + 2);

          // Node dots
          const dot = (dx: number, dy: number, col: typeof T.blue, r: number) => {
            ctx.fillStyle = rgba(col, 1);
            ctx.beginPath();
            ctx.arc(dx, dy, r, 0, Math.PI * 2);
            ctx.fill();
          };
          dot(rootX, rootY, T.fg, 3.5);
          dot(midX, midTopY, leftCol, 4.5);
          dot(midX, midBotY, T.muted, 3.2);
          dot(leafX, leafYs[0], T.purple, 5);
          dot(leafX, leafYs[1], leftCol, 3);
          dot(leafX, leafYs[2], rightCol, 3);
          dot(leafX, leafYs[3], T.muted, 3);

          // Mid-node labels
          ctx.font = '700 11px system-ui, -apple-system, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = rgba(leftCol, 1);
          ctx.fillText(leftName, midX, midTopY - 7);
          ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = rgba(T.muted, 0.9);
          ctx.textBaseline = 'top';
          ctx.fillText(`¬${leftName}`, midX, midBotY + 7);

          // Leaf labels + joint probabilities
          const pLeftOnly = showingB ? m.pNotAB : m.pAonly;
          const pRightOnly = showingB ? m.pAonly : m.pNotAB;
          const pNeither = Math.max(0, 1 - m.pUnion);
          const leaves: Array<[string, number, typeof T.purple, boolean]> = [
            ['A∩B', m.pAB, T.purple, true],
            [`${leftName} only`, pLeftOnly, T.muted, false],
            [`${rightName} only`, pRightOnly, T.muted, false],
            ['Neither', pNeither, T.muted, false],
          ];
          leaves.forEach(([lbl, val, col, active], idx) => {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = `${active ? '700' : '500'} 10.5px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.fillStyle = rgba(col, active ? 1 : 0.9);
            ctx.fillText(`${lbl} ${val.toFixed(3)}`, leafX + 9, leafYs[idx]);
          });
        } else {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.font = '700 13px system-ui, -apple-system, sans-serif';
          ctx.fillStyle = rgba(T.fg, 0.92);
          ctx.fillText('Exact Areas', px, y0 + 2);

          const rows: Array<[string, number, typeof T.blue]> = [
            ['P(A)', m.pA, T.blue],
            ['P(B)', m.pB, T.amber],
            ['P(A ∩ B)', m.pAB, T.purple],
            ['P(A) · P(B)', m.pA * m.pB, T.muted],
            ['P(A ∪ B)', m.pUnion, T.teal],
          ];
          rows.forEach(([lbl, val, col], idx) => {
            const ry = y0 + 30 + idx * 34;
            ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = rgba(T.muted, 1);
            ctx.fillText(lbl, px, ry);
            ctx.fillStyle = rgba(T.fg, 1);
            ctx.textAlign = 'right';
            ctx.fillText(val.toFixed(3), px + pw, ry);
            ctx.textAlign = 'left';
            const barY = ry + 18;
            ctx.fillStyle = rgba(T.border, 0.65);
            ctx.fillRect(px, barY, pw, 5);
            ctx.fillStyle = rgba(col, 0.85);
            ctx.fillRect(px, barY, Math.max(2, val * pw), 5);
          });
        }
      }
    }

    const prodTex = !flipOrder
      ? `\\mathbb{P}(A \\cap B) = \\mathbb{P}(A)\\cdot \\mathbb{P}(B \\mid A) = ${m.pA.toFixed(2)} \\times ${m.pBA.toFixed(2)} = \\mathbf{${m.pAB.toFixed(3)}}`
      : `\\mathbb{P}(A \\cap B) = \\mathbb{P}(B)\\cdot \\mathbb{P}(A \\mid B) = ${m.pB.toFixed(3)} \\times ${m.pAgivenB.toFixed(3)} = \\mathbf{${m.pAB.toFixed(3)}} = \\mathbb{P}(A)\\cdot \\mathbb{P}(B \\mid A)`;

    sqEq.innerHTML =
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Product Rule</span>${renderInlineMath(prodTex, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Union</span>${renderInlineMath(`\\mathbb{P}(A \\cup B) = \\mathbb{P}(A) + \\mathbb{P}(B) - \\mathbb{P}(A \\cap B) = ${m.pA.toFixed(3)} + ${m.pB.toFixed(3)} - ${m.pAB.toFixed(3)} = \\mathbf{${m.pUnion.toFixed(3)}}`, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Independence</span>${renderInlineMath(`\\mathbb{P}(A \\cap B) = \\mathbf{${m.pAB.toFixed(3)}} \\quad\\text{vs.}\\quad \\mathbb{P}(A)\\cdot \\mathbb{P}(B) = \\mathbf{${(m.pA * m.pB).toFixed(3)}}`, false)}` +
      (m.isIndep ? ' <span style="color:var(--c-teal);font-weight:700">(match!)</span>' : '') +
      `</div>`;
  }

  function animateFlip(target: 0 | 1) {
    flipOrder = target === 1;
    sqFlipBtn.setAttribute('aria-pressed', flipOrder ? 'true' : 'false');
    sqFlipBtn.textContent = flipOrder ? 'Showing: Slice B First' : 'Flip Order: Slice B First';
    if (flipAnimFrame !== null) cancelAnimationFrame(flipAnimFrame);
    if (reducedMotion) {
      flipProgress = target;
      flipAnimFrame = null;
      drawSquare();
      return;
    }
    const startVal = flipProgress;
    const startTs = performance.now();
    const dur = 320;
    const tick = (now: number) => {
      const k = Math.min(1, (now - startTs) / dur);
      flipProgress = lerp(startVal, target, easeInOutCubic(k));
      drawSquare();
      if (k < 1) {
        flipAnimFrame = requestAnimationFrame(tick);
      } else {
        flipAnimFrame = null;
      }
    };
    flipAnimFrame = requestAnimationFrame(tick);
  }

  function applySqPreset(key: string) {
    const p = SQ_PRESETS[key];
    if (!p) return;
    slPA.value = p.pA.toFixed(2);
    slPBA.value = p.pBA.toFixed(2);
    slPBnA.value = p.pBnA.toFixed(2);
    sqScenarioEl.innerHTML = p.desc;
    sqPresetBtns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.sq === key ? 'true' : 'false'));
    drawSquare();
  }

  sqPresetBtns.forEach((btn) =>
    btn.addEventListener('click', () => applySqPreset(btn.dataset.sq ?? 'rain_umbrella')),
  );
  [slPA, slPBA, slPBnA].forEach((el) =>
    el.addEventListener('input', () => {
      sqPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
      sqScenarioEl.innerHTML =
        '<strong>Custom square:</strong> Drag sliders to see whether the roof of B stays flat or steps at wall A.';
      drawSquare();
    }),
  );
  q('#sq-indep-btn').addEventListener('click', () => {
    const avg = Math.round(((Number(slPBA.value) + Number(slPBnA.value)) / 2) * 100) / 100;
    slPBA.value = avg.toFixed(2);
    slPBnA.value = avg.toFixed(2);
    sqPresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    sqScenarioEl.innerHTML =
      '<strong>Snapped to Independent:</strong> Both conditional heights are now identical, so the wall of A has no effect on B.';
    drawSquare();
  });
  sqTraceBtn.addEventListener('click', () => {
    traceProduct = !traceProduct;
    sqTraceBtn.setAttribute('aria-pressed', traceProduct ? 'true' : 'false');
    drawSquare();
  });
  sqFlipBtn.addEventListener('click', () => {
    animateFlip(flipOrder ? 0 : 1);
  });
  sqScenarioEl.innerHTML = SQ_PRESETS.rain_umbrella.desc;

  function fmtDb(v: number): string {
    const abs = Math.abs(v).toFixed(1);
    return v >= 0 ? `+${abs} dB` : `\u2212${abs} dB`;
  }

  function syncBayesTestButtons() {
    bayesAddTestBtn.disabled = numPosTests >= 5;
    bayesResetTestsBtn.hidden = numPosTests <= 1;
  }

  function getBayes() {
    const pD = Number(slPD.value) / 100;
    const sens = Number(slSens.value) / 100;
    const fpr = Number(slFPR.value) / 100;
    const TP = pD * sens;
    const FN = pD * (1 - sens);
    const FP = (1 - pD) * fpr;
    const TN = (1 - pD) * (1 - fpr);
    const pPos = TP + FP;
    const singlePost = pPos > 0 ? TP / pPos : 0;
    const effTP = pD * Math.pow(sens, numPosTests);
    const effFP = (1 - pD) * Math.pow(fpr, numPosTests);
    const post = effTP + effFP > 0 ? effTP / (effTP + effFP) : 0;
    const priorDb = 10 * Math.log10(pD / (1 - pD));
    const stepDb = 10 * Math.log10(sens / fpr);
    const postDb = priorDb + numPosTests * stepDb;
    return { pD, sens, fpr, TP, FN, FP, TN, pPos, singlePost, effTP, effFP, post, priorDb, stepDb, postDb };
  }

  function drawBayes() {
    const { ctx, w, h } = fitCanvas(bayesCanvas, 280);
    const b = getBayes();
    const t = cutProgress;

    valPD.textContent = `${(b.pD * 100).toFixed(1)}%`;
    valSens.textContent = `${(b.sens * 100).toFixed(1)}%`;
    valFPR.textContent = `${(b.fpr * 100).toFixed(1)}%`;
    bayesReadout.textContent =
      numPosTests === 1
        ? `P(D | +) = ${(b.post * 100).toFixed(1)}% (${fmtDb(b.postDb)})`
        : `P(D | ${numPosTests}\u00d7+) = ${(b.post * 100).toFixed(1)}% (${fmtDb(b.postDb)})`;

    ctx.clearRect(0, 0, w, h);

    const padX = Math.max(24, Math.min(54, Math.round(w * 0.08)));
    const boxW = w - padX * 2;
    const sqTop = 44;
    const sqH = 176;

    const tpW0 = Math.max(4, b.pD * boxW);
    const fpW0 = boxW - tpW0;
    const tpH0 = b.sens * sqH;
    const fpH0 = b.fpr * sqH;

    const tpRect0 = { x: padX, y: sqTop + sqH - tpH0, w: tpW0, h: tpH0 };
    const fnRect0 = { x: padX, y: sqTop, w: tpW0, h: sqH - tpH0 };
    const fpRect0 = { x: padX + tpW0, y: sqTop + sqH - fpH0, w: fpW0, h: fpH0 };
    const tnRect0 = { x: padX + tpW0, y: sqTop, w: fpW0, h: sqH - fpH0 };

    const barH = 104;
    const barY = sqTop + (sqH - barH) / 2;
    const tpW1 = Math.max(2, b.post * boxW);
    const fpW1 = boxW - tpW1;
    const tpRect1 = { x: padX, y: barY, w: tpW1, h: barH };
    const fpRect1 = { x: padX + tpW1, y: barY, w: fpW1, h: barH };

    const tpR = {
      x: lerp(tpRect0.x, tpRect1.x, t),
      y: lerp(tpRect0.y, tpRect1.y, t),
      w: lerp(tpRect0.w, tpRect1.w, t),
      h: lerp(tpRect0.h, tpRect1.h, t),
    };
    const fpR = {
      x: lerp(fpRect0.x, fpRect1.x, t),
      y: lerp(fpRect0.y, fpRect1.y, t),
      w: lerp(fpRect0.w, fpRect1.w, t),
      h: lerp(fpRect0.h, fpRect1.h, t),
    };

    const negAlpha = Math.max(0, 1 - t * 1.45);
    if (negAlpha > 0.01) {
      const lift = t * 28;
      ctx.fillStyle = rgba(T.muted, 0.14 * negAlpha);
      ctx.fillRect(fnRect0.x, fnRect0.y - lift, fnRect0.w, fnRect0.h);
      ctx.fillRect(tnRect0.x, tnRect0.y - lift, tnRect0.w, tnRect0.h);

      ctx.strokeStyle = rgba(T.muted, 0.4 * negAlpha);
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(fnRect0.x, fnRect0.y - lift, fnRect0.w, fnRect0.h);
      ctx.strokeRect(tnRect0.x, tnRect0.y - lift, tnRect0.w, tnRect0.h);
      ctx.setLineDash([]);

      if (negAlpha > 0.35 && tnRect0.w > 90 && tnRect0.h > 30) {
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = rgba(T.muted, 0.9 * negAlpha);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `True Negative (${(b.TN * 100).toFixed(1)}%) — discarded by scissors`,
          tnRect0.x + tnRect0.w / 2,
          tnRect0.y + tnRect0.h / 2 - lift,
        );
      }
    }

    ctx.fillStyle = rgba(T.crimson, T.dark ? 0.88 : 0.82);
    ctx.fillRect(tpR.x, tpR.y, tpR.w, tpR.h);
    ctx.fillStyle = rgba(T.amber, T.dark ? 0.72 : 0.66);
    ctx.fillRect(fpR.x, fpR.y, fpR.w, fpR.h);

    ctx.strokeStyle = rgba(T.fg, 0.75);
    ctx.lineWidth = 1.4;
    ctx.strokeRect(tpR.x, tpR.y, tpR.w, tpR.h);
    ctx.strokeRect(fpR.x, fpR.y, fpR.w, fpR.h);

    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(T.fg, 0.94);
    const headline =
      t < 0.5
        ? `Before Scissors: Full population (area = 100%, positive share = ${(b.pPos * 100).toFixed(2)}%)`
        : numPosTests > 1
          ? `After ${numPosTests} Independent Positive (+) Tests: Zoomed to 100%`
          : 'After Scissors: Only Positive (+) results survive (zoomed to 100%)';
    ctx.fillText(headline, w / 2, 12);

    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    if (t > 0.65) {
      if (tpR.w > 64) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`TP: ${(b.post * 100).toFixed(1)}%`, tpR.x + tpR.w / 2, tpR.y + tpR.h / 2);
      }
      if (fpR.w > 78) {
        ctx.fillStyle = rgba(T.fg, 0.95);
        ctx.fillText(`FP: ${((1 - b.post) * 100).toFixed(1)}%`, fpR.x + fpR.w / 2, fpR.y + fpR.h / 2);
      }
    }

    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'top';
    const capY = sqTop + sqH + 14;
    ctx.textAlign = 'left';
    ctx.fillStyle = rgba(T.crimson, 1);
    const tpPct = numPosTests === 1 ? `${(b.TP * 100).toFixed(2)}%` : `${(b.effTP * 100).toFixed(b.effTP < 0.001 ? 3 : 2)}%`;
    const fpPct = numPosTests === 1 ? `${(b.FP * 100).toFixed(2)}%` : `${(b.effFP * 100).toFixed(b.effFP < 0.001 ? 3 : 2)}%`;
    ctx.fillText(numPosTests === 1 ? `TP area = ${tpPct}` : `Joint TP = ${tpPct}`, padX, capY);
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText(numPosTests === 1 ? `FP area = ${fpPct}` : `Joint FP = ${fpPct}`, padX + boxW, capY);

    ctx.textAlign = 'center';
    ctx.fillStyle = rgba(T.muted, 0.95);
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    const bottomHint =
      t < 0.5
        ? 'Note: thin D column is widened slightly on screen for visibility; percentages are exact.'
        : numPosTests > 1
          ? `Of 100 with ${numPosTests}\u00d7+ tests, ~${Math.round(b.post * 100)} are truly D.`
          : `Out of every 100 positive results, ~${Math.round(b.post * 100)} are truly D.`;
    ctx.fillText(bottomHint, w / 2, capY + 22);

    const areaTex =
      numPosTests === 1
        ? `\\displaystyle \\mathbb{P}(D \\mid +) = \\frac{\\mathrm{TP}}{\\mathrm{TP}+\\mathrm{FP}} = \\frac{${(b.pD * 100).toFixed(1)}\\% \\times ${(b.sens * 100).toFixed(1)}\\%}{${(b.TP * 100).toFixed(2)}\\% + ${(b.FP * 100).toFixed(2)}\\%} = \\mathbf{${(b.post * 100).toFixed(1)}\\%}`
        : `\\displaystyle \\mathbb{P}(D \\mid ${numPosTests}\\times{+}) = \\frac{p_D\\cdot\\mathrm{sens}^{${numPosTests}}}{p_D\\cdot\\mathrm{sens}^{${numPosTests}} + (1-p_D)\\cdot\\mathrm{fpr}^{${numPosTests}}} = \\mathbf{${(b.post * 100).toFixed(1)}\\%}`;
    const fmtDbTex = (v: number) => `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(1)}\\text{ dB}`;
    const dbTex = `e = ${fmtDbTex(b.priorDb)} + ${numPosTests}\\times(${fmtDbTex(b.stepDb)}) = \\mathbf{${fmtDbTex(b.postDb)}}`;
    bayesEq.innerHTML =
      `<div class="eq-bridge-row">${renderInlineMath(areaTex, false)}</div>` +
      `<div class="eq-bridge-row"><span class="eq-bridge-tag">Jaynes (dB)</span>${renderInlineMath(dbTex, false)}<span style="font-size:0.78rem;color:var(--muted)">(0 dB = 50/50 odds)</span></div>`;
  }

  function animateScissors(target: 0 | 1) {
    cutActive = target === 1;
    scissorsBtn.setAttribute('aria-pressed', cutActive ? 'true' : 'false');
    scissorsBtn.textContent = cutActive
      ? '↺ Restore Full Unit Square'
      : '✂ Apply Scissors: Condition on (+)';

    if (cutAnimFrame !== null) cancelAnimationFrame(cutAnimFrame);
    if (reducedMotion) {
      cutProgress = target;
      drawBayes();
      return;
    }
    const start = cutProgress;
    const startTime = performance.now();
    const dur = 580;
    const step = (now: number) => {
      const u = Math.min(1, (now - startTime) / dur);
      cutProgress = lerp(start, target, easeInOutCubic(u));
      drawBayes();
      if (u < 1) cutAnimFrame = requestAnimationFrame(step);
      else cutAnimFrame = null;
    };
    cutAnimFrame = requestAnimationFrame(step);
  }

  scissorsBtn.addEventListener('click', () => animateScissors(cutActive ? 0 : 1));

  bayesAddTestBtn.addEventListener('click', () => {
    if (numPosTests >= 5) return;
    numPosTests++;
    syncBayesTestButtons();
    if (!cutActive) animateScissors(1);
    else drawBayes();
  });

  bayesResetTestsBtn.addEventListener('click', () => {
    numPosTests = 1;
    syncBayesTestButtons();
    drawBayes();
  });

  const onBayesParamChange = () => {
    numPosTests = 1;
    syncBayesTestButtons();
    presetBtns.forEach((btn) => btn.setAttribute('aria-pressed', 'false'));
    drawBayes();
    resetMC();
  };
  [slPD, slSens, slFPR].forEach((el) => el.addEventListener('input', onBayesParamChange));

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = BAYES_PRESETS[btn.dataset.preset ?? 'med'];
      if (!p) return;
      numPosTests = 1;
      syncBayesTestButtons();
      slPD.value = String(p.pd);
      slSens.value = String(p.sens);
      slFPR.value = String(p.fpr);
      presetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      drawBayes();
      resetMC();
    });
  });

  function throwDarts(count: number) {
    const b = getBayes();
    for (let i = 0; i < count; i++) {
      const x = Math.random();
      const y = Math.random();
      const isD = x < b.pD;
      const isPos = isD ? y < b.sens : y < b.fpr;
      totalDarts++;
      let type: Dart['type'] = 'neg';
      if (isPos) {
        totalPos++;
        if (isD) {
          totalTP++;
          type = 'tp';
        } else {
          type = 'fp';
        }
        if (totalPos <= 80 || totalPos % 3 === 0) {
          trace.push({ n: totalPos, est: totalTP / totalPos });
        }
      }
      if (darts.length < 1800) {
        darts.push({ x, y, type });
      } else {
        darts[Math.floor(Math.random() * darts.length)] = { x, y, type };
      }
    }
    if (trace.length > 400) {
      trace = trace.filter((_, idx) => idx % 2 === 0 || idx === trace.length - 1);
    }
    drawMC();
  }

  function resetMC() {
    darts = [];
    totalDarts = 0;
    totalPos = 0;
    totalTP = 0;
    trace = [];
    drawMC();
  }

  function drawMC() {
    const { ctx, w, h } = fitCanvas(mcCanvas, 270);
    const b = getBayes();
    const stacked = w < 520;

    ctx.clearRect(0, 0, w, h);

    const sqSize = stacked ? 160 : 204;
    const sx = 24;
    const sy = 36;
    const tx = stacked ? sx + sqSize + 20 : sx + sqSize + 44;
    const tw = w - tx - 16;
    const ty = 36;
    const th = sqSize;

    const dW = b.pD * sqSize;
    ctx.fillStyle = rgba(T.surface, 1);
    ctx.fillRect(sx, sy, sqSize, sqSize);
    ctx.fillStyle = rgba(T.crimson, 0.22);
    ctx.fillRect(sx, sy + sqSize - b.sens * sqSize, Math.max(2, dW), b.sens * sqSize);
    ctx.fillStyle = rgba(T.amber, 0.16);
    ctx.fillRect(sx + dW, sy + sqSize - b.fpr * sqSize, sqSize - dW, b.fpr * sqSize);
    ctx.strokeStyle = rgba(T.fg, 0.55);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(sx, sy, sqSize, sqSize);

    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Unit Square Dartboard', sx, sy - 10);

    for (let i = 0; i < darts.length; i++) {
      const d = darts[i];
      const px = sx + d.x * sqSize;
      const py = sy + (1 - d.y) * sqSize;
      if (d.type === 'tp') {
        ctx.fillStyle = rgba(T.crimson, 0.95);
        ctx.beginPath();
        ctx.arc(px, py, 2.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.type === 'fp') {
        ctx.fillStyle = rgba(T.amber, 0.8);
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = rgba(T.muted, 0.22);
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    if (tw > 110) {
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('Simulated P̂(D | +) vs. Exact Area', tx, ty - 10);

      ctx.strokeStyle = rgba(T.border, 0.65);
      ctx.lineWidth = 1;
      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(T.muted, 0.9);
      for (const frac of [0, 0.5, 1.0]) {
        const gy = ty + th - frac * th;
        ctx.beginPath();
        ctx.moveTo(tx, gy);
        ctx.lineTo(tx + tw, gy);
        ctx.stroke();
        ctx.fillText(`${Math.round(frac * 100)}%`, tx - 6, gy);
      }

      const exactY = ty + th - b.singlePost * th;
      ctx.save();
      ctx.strokeStyle = rgba(T.crimson, 0.95);
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(tx, exactY);
      ctx.lineTo(tx + tw, exactY);
      ctx.stroke();
      ctx.restore();

      if (trace.length > 0) {
        const maxN = Math.max(20, totalPos);
        ctx.strokeStyle = rgba(T.blue, 0.95);
        ctx.lineWidth = 2;
        ctx.beginPath();
        trace.forEach((pt, idx) => {
          const px = tx + (pt.n / maxN) * tw;
          const py = ty + th - pt.est * th;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      } else {
        ctx.font = 'italic 12px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = rgba(T.muted, 0.85);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Click "+10" or "+250 Darts"', tx + tw / 2, ty + th / 2);
      }

      ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = rgba(T.muted, 0.9);
      ctx.fillText(`Positive darts (+) observed: ${totalPos}`, tx + tw / 2, ty + th + 9);
    }

    mcReadout.textContent = `${totalDarts.toLocaleString()} darts (${totalPos} +)`;
    if (totalPos > 0) {
      const est = (totalTP / totalPos) * 100;
      mcEstimate.textContent = `Simulated: ${est.toFixed(1)}%  |  Exact: ${(b.singlePost * 100).toFixed(1)}%`;
    } else {
      mcEstimate.textContent = `Exact target: ${(b.singlePost * 100).toFixed(1)}%`;
    }
  }

  q('#mc-10').addEventListener('click', () => throwDarts(10));
  q('#mc-250').addEventListener('click', () => throwDarts(250));
  q('#mc-reset').addEventListener('click', () => {
    if (autoTimer !== null) {
      window.clearInterval(autoTimer);
      autoTimer = null;
      mcAutoBtn.setAttribute('aria-pressed', 'false');
      mcAutoBtn.textContent = 'Auto-Rain';
    }
    resetMC();
  });
  mcAutoBtn.addEventListener('click', () => {
    if (autoTimer !== null) {
      window.clearInterval(autoTimer);
      autoTimer = null;
      mcAutoBtn.setAttribute('aria-pressed', 'false');
      mcAutoBtn.textContent = 'Auto-Rain';
    } else {
      mcAutoBtn.setAttribute('aria-pressed', 'true');
      mcAutoBtn.textContent = 'Stop Rain';
      autoTimer = window.setInterval(() => throwDarts(25), 90);
    }
  });

  function drawAll() {
    drawSquare();
    drawBayes();
    drawMC();
  }

  syncSwatches();
  syncBayesTestButtons();
  drawAll();
  throwDarts(120);

  const offTheme = onThemeChange(() => {
    T = getThemeColors();
    syncSwatches();
    drawAll();
  });
  const offResize = observeResize([sqCanvas, bayesCanvas, mcCanvas], drawAll);

  return () => {
    offTheme();
    offResize();
    if (cutAnimFrame !== null) cancelAnimationFrame(cutAnimFrame);
    if (flipAnimFrame !== null) cancelAnimationFrame(flipAnimFrame);
    if (autoTimer !== null) window.clearInterval(autoTimer);
  };
}
