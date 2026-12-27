import { fitCanvas, getThemeColors, observeResize, rgba, type RGB } from '../../../src/lib/canvas';
import { renderInlineMath, renderTextWithMath } from '../../../src/lib/markdown';
import { clamp, createSeededRng, lerp, standardNormalSample } from '../../../src/lib/math';
import { onThemeChange, prefersReducedMotion } from '../../../src/lib/theme';
import {
  wireCodeDrawers,
  wireMathHighlights,
  wireQuizCards,
  type MathHighlightDef,
} from '../../../src/components/VizStage';

const MATH_HIGHLIGHTS: Record<string, MathHighlightDef> = {
  'pooled-rate': {
    label: 'Pooled Success Rate',
    tip: 'The collapsed diagonal slope after erasing the wall between strata; unequal subgroup weights can drag it below a rival even when every slab wins.',
    color: 'crimson',
  },
  'stratum-rate': {
    label: 'Within-Stratum Rate',
    tip: 'True success probability inside one subgroup slab, drawn as each arrow\u2019s tilt; Treatment A stays steeper than B in both strata.',
    color: 'teal',
  },
  'slab-weight': {
    label: 'Subgroup Slab Weight',
    tip: 'Share of each group assigned to a difficulty slab, $\\mathbb{P}(Z = z \\mid X = x)$; heavy weight on the harder slab bends the pooled diagonal downward.',
    color: 'gold',
  },
  'within-slope': {
    label: 'Within-Group Term',
    tip: 'Cluster-internal slope $\\beta_W$ scaled by its share of total $X$-spread; even a steep climb loses when cluster centers sit far apart.',
    color: 'blue',
  },
  'between-slope': {
    label: 'Between-Group Lever',
    tip: 'Trend across cluster centers $\\beta_B$ weighted by between-group $X$-variance share; wide spacing lets a negative step overpower every cluster.',
    color: 'amber',
  },
  'do-effect': {
    label: 'Interventional Effect',
    tip: 'Outcome rate when you force treatment $X$ for everyone, $\\mathbb{P}(Y = 1 \\mid \\mathrm{do}(X))$; deciding which estimator matches it requires the causal arrow direction.',
    color: 'teal',
  },
  'backdoor-adj': {
    label: 'Backdoor Adjustment',
    tip: 'Reweighting stratified rates by the shared population mix $\\mathbb{P}(Z = z)$; valid for a confounder fork, yet destructive when $Z$ is a mediator.',
    color: 'gold',
  },
};

function syncCanvasHeight(canvas: HTMLCanvasElement, cssH: number): void {
  const target = `${cssH}px`;
  if (canvas.style.height !== target) canvas.style.height = target;
}

function posMod(i: number, n: number): number {
  return ((i % n) + n) % n;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTextPill(
  ctx: CanvasRenderingContext2D,
  lines: Array<{ text: string; color: string }>,
  x: number,
  y: number,
  bgColor: string,
  borderColor?: string,
  align: CanvasTextAlign = 'left',
  lineH = 15,
  font = '600 11px system-ui, -apple-system, sans-serif',
): void {
  ctx.font = font;
  let maxW = 0;
  for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l.text).width);
  const padX = 7;
  const padY = 4;
  const boxW = maxW + padX * 2;
  const boxH = lines.length * lineH + padY * 2 - 2;
  const bx = align === 'right' ? x - boxW : align === 'center' ? x - boxW / 2 : x;
  drawRoundedRect(ctx, bx, y, boxW, boxH, 5);
  ctx.fillStyle = bgColor;
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.textAlign = align;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillStyle = lines[i].color;
    const tx = align === 'right' ? x - padX : align === 'center' ? x : bx + padX;
    ctx.fillText(lines[i].text, tx, y + padY + 10 + i * lineH);
  }
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  dx: number,
  dy: number,
  size: number,
  color: string,
): void {
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return;
  const ux = dx / len;
  const uy = dy / len;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - ux * size + uy * size * 0.48, ey - uy * size - ux * size * 0.48);
  ctx.lineTo(ex - ux * size - uy * size * 0.48, ey - uy * size + ux * size * 0.48);
  ctx.closePath();
  ctx.fill();
}

function drawPanelFrame(
  ctx: CanvasRenderingContext2D,
  box: { x: number; y: number; w: number; h: number },
  title: string,
  surface: RGB,
  border: RGB,
  muted: RGB,
): void {
  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 8);
  ctx.fillStyle = rgba(surface, 0.56);
  ctx.fill();
  ctx.strokeStyle = rgba(border, 0.92);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = rgba(muted, 1);
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, box.x, box.y - 9);
}

const QUIZ_EXPLANATIONS: Record<string, string> = {
  'sp-q1':
    'When both treatments share identical slab weights ($w_A = w_B$), the pooled rate is the exact same convex combination of Subgroup 1 and Subgroup 2 for both groups. Because $r_{A,1} > r_{B,1}$ and $r_{A,2} > r_{B,2}$, their weighted averages must preserve $(1-w)r_{A,1} + w r_{A,2} > (1-w)r_{B,1} + w r_{B,2}$.',
  'sp-q2':
    'By the Law of Total Covariance, $\\beta_{\\mathrm{pool}} = (S_{XX}^{\\mathrm{W}}/S_{XX}^{\\mathrm{T}})\\beta_W + (S_{XX}^{\\mathrm{B}}/S_{XX}^{\\mathrm{T}})\\beta_B$. Here $0.203(0.850) + 0.797(-1.300) = -0.863$, so the steep downward step between group centers overwhelms the positive within-group slope.',
  'sp-q3':
    'Because $Z$ is a mediator ($X \\to Z \\to Y$), the blood-pressure drop is part of the causal harm caused by Treatment A. Conditioning on $Z$ removes that pathway and compares A unfairly; the unadjusted pooled rate ($\\mathbb{P}(Y=1 \\mid \\mathrm{do}(B)) = 84.0\\%$ vs. $75.0\\%$) gives the valid causal decision: choose Treatment B.',
};

interface SlabPreset {
  name: string;
  labelA: string;
  labelB: string;
  sub1: string;
  sub2: string;
  rA1: number;
  rA2: number;
  rB1: number;
  rB2: number;
  wA: number;
  wB: number;
  exactCounts?: {
    a1: [number, number];
    a2: [number, number];
    b1: [number, number];
    b2: [number, number];
  };
}

const SLAB_PRESETS: Record<string, SlabPreset> = {
  kidney: {
    name: 'Kidney Stones',
    labelA: 'Open Surg (A)',
    labelB: 'PCNL (B)',
    sub1: 'Small',
    sub2: 'Large',
    rA1: 81 / 87,
    rA2: 192 / 263,
    rB1: 234 / 270,
    rB2: 55 / 80,
    wA: 263 / 350,
    wB: 80 / 350,
    exactCounts: { a1: [81, 87], a2: [192, 263], b1: [234, 270], b2: [55, 80] },
  },
  berkeley: {
    name: 'UC Berkeley (A & F)',
    labelA: 'Women (A)',
    labelB: 'Men (B)',
    sub1: 'Dept A',
    sub2: 'Dept F',
    rA1: 89 / 108,
    rA2: 24 / 341,
    rB1: 512 / 825,
    rB2: 22 / 373,
    wA: 341 / 449,
    wB: 373 / 1198,
    exactCounts: { a1: [89, 108], a2: [24, 341], b1: [512, 825], b2: [22, 373] },
  },
  triage: {
    name: 'Hospital Triage',
    labelA: 'Hospital A',
    labelB: 'Hospital B',
    sub1: 'Mild',
    sub2: 'Severe',
    rA1: 48 / 50,
    rA2: 150 / 250,
    rB1: 225 / 250,
    rB2: 25 / 50,
    wA: 250 / 300,
    wB: 50 / 300,
    exactCounts: { a1: [48, 50], a2: [150, 250], b1: [225, 250], b2: [25, 50] },
  },
  balanced: {
    name: 'Balanced No-Paradox',
    labelA: 'Open Surg (A)',
    labelB: 'PCNL (B)',
    sub1: 'Small',
    sub2: 'Large',
    rA1: 81 / 87,
    rA2: 192 / 263,
    rB1: 234 / 270,
    rB2: 55 / 80,
    wA: 0.5,
    wB: 0.5,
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
  // Stage 01 — Pooled vs. Stratified Slabs & Baker-Kramer Vector Addition
  // =========================================================================
  const s1Canvas = q<HTMLCanvasElement>('#canvas-sp-slabs');
  const sp1PresetBtns = qa<HTMLButtonElement>('.sp1-preset');
  const btnSp1Anim = q<HTMLButtonElement>('#btn-sp1-anim');
  const slSp1Wa = q<HTMLInputElement>('#sl-sp1-wa');
  const slSp1Mix = q<HTMLInputElement>('#sl-sp1-mix');
  const valSp1Wa = q<HTMLElement>('#val-sp1-wa');
  const valSp1Mix = q<HTMLElement>('#val-sp1-mix');
  const lblSp1A = q<HTMLElement>('#lbl-sp1-a');
  const lblSp1B = q<HTMLElement>('#lbl-sp1-b');
  const sp1Readout = q<HTMLElement>('#sp1-readout');
  const sp1Eq = q<HTMLElement>('#sp1-eq');

  const s1State = {
    preset: 'kidney',
    wA: SLAB_PRESETS.kidney.wA,
    mix: 0,
    animating: false,
    phase: 0,
  };
  let s1Raf: number | null = null;
  let s1LastTick = 0;

  function stopS1Anim() {
    s1State.animating = false;
    if (s1Raf !== null) {
      cancelAnimationFrame(s1Raf);
      s1Raf = null;
    }
    btnSp1Anim.setAttribute('aria-pressed', 'false');
    btnSp1Anim.textContent = 'Animate Collapse';
  }

  function stepS1Anim(now: number) {
    if (!s1State.animating) return;
    const dt = Math.max(0, Math.min(0.1, (now - s1LastTick) / 1000));
    s1LastTick = now;
    // Smooth oscillating collapse (0 -> 1 -> 0) with gentle dwell at endpoints
    s1State.phase += dt * 0.42;
    const cyc = s1State.phase % 2.4;
    let m = 0;
    if (cyc < 0.8) m = cyc / 0.8;
    else if (cyc < 1.2) m = 1;
    else if (cyc < 2.0) m = 1 - (cyc - 1.2) / 0.8;
    else m = 0;
    const eased = m * m * (3 - 2 * m);
    s1State.mix = eased;
    slSp1Mix.value = eased.toFixed(2);
    drawSlabs();
    s1Raf = requestAnimationFrame(stepS1Anim);
  }

  function drawSlabs() {
    const rectW = Math.max(260, Math.floor(s1Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 600 : 360;
    syncCanvasHeight(s1Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s1Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const p = SLAB_PRESETS[s1State.preset];
    const wA = s1State.wA;
    const wB = p.wB;
    const mix = s1State.mix;
    const pA = (1 - wA) * p.rA1 + wA * p.rA2;
    const pB = (1 - wB) * p.rB1 + wB * p.rB2;
    const wAStar = clamp((pB - p.rA1) / (p.rA2 - p.rA1), 0, 1);
    const subAWins = p.rA1 > p.rB1 && p.rA2 > p.rB2;
    const paradox = subAWins && pA < pB;

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.49), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 256 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left Panel: Stratified slabs collapsing into pooled unit-square bar
    drawPanelFrame(
      ctx,
      lBox,
      mix < 0.05 ? 'Unit-Square Slabs (Stratified)' : mix > 0.95 ? 'Wall Dissolved (Pooled Average)' : 'Collapsing Two Slabs Into One',
      T.surface,
      T.border,
      T.muted,
    );

    const colA = T.teal;
    const colB = T.amber;
    const hlPool = activeHl === 'pooled-rate';
    const hlStratum = activeHl === 'stratum-rate';
    const hlWeight = activeHl === 'slab-weight';
    const innerPadX = 36;
    const barGap = 24;
    const plotW = lBox.w - innerPadX - 18;
    const unitW = (plotW - barGap) / 2;
    const axLeft = lBox.x + innerPadX;
    const plotTop = lBox.y + 42;
    const plotBot = lBox.y + lBox.h - 46;
    const plotH = plotBot - plotTop;
    const toY = (rate: number) => plotBot - clamp(rate, 0, 1) * plotH;

    // Horizontal gridlines
    ctx.strokeStyle = rgba(T.border, 0.72);
    ctx.lineWidth = 1;
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    for (const yv of [0, 0.25, 0.5, 0.75, 1]) {
      const yy = toY(yv);
      ctx.beginPath();
      ctx.moveTo(axLeft, yy);
      ctx.lineTo(axLeft + plotW, yy);
      ctx.stroke();
      ctx.fillStyle = rgba(T.subtle, 1);
      ctx.fillText(`${Math.round(yv * 100)}%`, axLeft - 6, yy + 3.5);
    }

    // Draw each group's unit-width bar partitioned into sub1 (left) and sub2 (right)
    const groups = [
      { x0: axLeft, name: p.labelA, w2: wA, r1: p.rA1, r2: p.rA2, pool: pA, col: colA },
      { x0: axLeft + unitW + barGap, name: p.labelB, w2: wB, r1: p.rB1, r2: p.rB2, pool: pB, col: colB },
    ];

    for (const g of groups) {
      const w1 = 1 - g.w2;
      const sx1 = g.x0;
      const sw1 = unitW * w1;
      const sx2 = g.x0 + sw1;
      const sw2 = unitW * g.w2;

      // Interpolated slab heights: collapse smoothly from (r1, r2) to (pool, pool)
      const h1 = lerp(g.r1, g.pool, mix);
      const h2 = lerp(g.r2, g.pool, mix);

      // Background container (unit square height = 1.0)
      ctx.fillStyle = rgba(T.card, 0.52);
      ctx.fillRect(g.x0, plotTop, unitW, plotH);

      // Slab 1 (easier)
      const s1Alpha = hlPool ? lerp(0.50, 0.42, mix) : hlWeight ? lerp(0.58, 0.50, mix) : lerp(0.86, 0.72, mix);
      ctx.fillStyle = rgba(g.col, s1Alpha);
      ctx.fillRect(sx1, toY(h1), sw1, plotBot - toY(h1));

      // Slab 2 (harder — slightly deeper/muted shade via hatch tint)
      const s2Alpha = hlPool ? lerp(0.28, 0.42, mix) : hlWeight ? lerp(0.62, 0.74, mix) : lerp(0.46, 0.72, mix);
      ctx.fillStyle = rgba(g.col, s2Alpha);
      ctx.fillRect(sx2, toY(h2), sw2, plotBot - toY(h2));

      // Subtle diagonal stripe on harder slab when wall exists
      if (mix < 0.85 && sw2 > 4) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx2, toY(h2), sw2, plotBot - toY(h2));
        ctx.clip();
        ctx.strokeStyle = rgba(hlWeight ? T.gold : T.bg, (hlWeight ? 0.36 : 0.28) * (1 - mix));
        ctx.lineWidth = 2;
        for (let d = -plotH; d < sw2 + plotH; d += 9) {
          ctx.beginPath();
          ctx.moveTo(sx2 + d, toY(h2));
          ctx.lineTo(sx2 + d - plotH * 0.6, plotBot);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Outer border
      ctx.strokeStyle = rgba(g.col, hlPool ? 0.55 : 0.96);
      ctx.lineWidth = 1.6;
      ctx.strokeRect(g.x0, plotTop, unitW, plotH);

      // Spotlight: slab-weight outlines harder slab & dividing wall + width bracket
      if (hlWeight && sw2 > 2) {
        ctx.save();
        ctx.strokeStyle = rgba(T.gold, 0.36);
        ctx.lineWidth = 7;
        ctx.strokeRect(sx2, toY(h2), sw2, plotBot - toY(h2));
        ctx.strokeStyle = rgba(T.gold, 0.98);
        ctx.lineWidth = 2.4;
        ctx.strokeRect(sx2, toY(h2), sw2, plotBot - toY(h2));
        // Width bracket just above bar spanning hard slab share w_x
        const brY = plotTop - 5;
        ctx.beginPath();
        ctx.moveTo(sx2, brY + 3.5);
        ctx.lineTo(sx2, brY);
        ctx.lineTo(sx2 + sw2, brY);
        ctx.lineTo(sx2 + sw2, brY + 3.5);
        ctx.stroke();
        ctx.restore();
      }

      // Hidden dividing wall between sub1 and sub2
      if (mix < 0.96) {
        ctx.save();
        if (hlWeight) {
          ctx.strokeStyle = rgba(T.gold, 0.35);
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(sx2, plotTop);
          ctx.lineTo(sx2, plotBot);
          ctx.stroke();
        }
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(hlWeight ? T.gold : T.fg, (hlWeight ? 0.98 : 0.65) * (1 - mix));
        ctx.lineWidth = hlWeight ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.moveTo(sx2, plotTop);
        ctx.lineTo(sx2, plotBot);
        ctx.stroke();
        ctx.restore();
      }

      // Spotlight: stratum-rate caps both slab roofs with teal glow
      if (hlStratum) {
        ctx.save();
        const capSegs: Array<[number, number, number]> = [];
        if (sw1 > 2) capSegs.push([sx1, sx1 + sw1, toY(h1)]);
        if (sw2 > 2) capSegs.push([sx2, sx2 + sw2, toY(h2)]);
        for (const [xa, xb, yy] of capSegs) {
          ctx.strokeStyle = rgba(T.teal, 0.36);
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(xa, yy);
          ctx.lineTo(xb, yy);
          ctx.stroke();
          ctx.strokeStyle = rgba(T.teal, 1);
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(xa, yy);
          ctx.lineTo(xb, yy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Pooled horizontal dashed line
      ctx.save();
      if (hlPool) {
        ctx.strokeStyle = rgba(T.crimson, 0.32);
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(g.x0 - 4, toY(g.pool));
        ctx.lineTo(g.x0 + unitW + 4, toY(g.pool));
        ctx.stroke();
      }
      ctx.setLineDash([5, 3]);
      ctx.strokeStyle = rgba(T.crimson, hlStratum || hlWeight ? 0.36 : hlPool ? 1 : 0.9);
      ctx.lineWidth = hlPool ? 3.2 : 2.0;
      ctx.beginPath();
      ctx.moveTo(g.x0 - 3, toY(g.pool));
      ctx.lineTo(g.x0 + unitW + 3, toY(g.pool));
      ctx.stroke();
      if (hlPool) {
        ctx.setLineDash([]);
        ctx.fillStyle = rgba(T.crimson, 1);
        for (const cxCap of [g.x0 - 3, g.x0 + unitW + 3]) {
          ctx.beginPath();
          ctx.arc(cxCap, toY(g.pool), 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Rate labels inside slabs if wide enough
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      if (mix < 0.65) {
        if (sw1 >= 34) {
          ctx.fillStyle = h1 > 0.2 ? '#ffffff' : rgba(T.fg, 0.95);
          ctx.fillText(`${(g.r1 * 100).toFixed(0)}%`, sx1 + sw1 / 2, Math.min(plotBot - 6, toY(h1) + 14));
          ctx.font = '500 9.5px system-ui, -apple-system, sans-serif';
          ctx.fillText(p.sub1, sx1 + sw1 / 2, plotBot - 19);
        }
        ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
        if (sw2 >= 34) {
          ctx.fillStyle = rgba(T.fg, 0.95);
          ctx.fillText(`${(g.r2 * 100).toFixed(0)}%`, sx2 + sw2 / 2, Math.min(plotBot - 6, toY(h2) + 14));
          ctx.font = '500 9.5px system-ui, -apple-system, sans-serif';
          ctx.fillText(p.sub2, sx2 + sw2 / 2, plotBot - 19);
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(`${(g.pool * 100).toFixed(1)}%`, g.x0 + unitW / 2, Math.min(plotBot - 8, toY(g.pool) + 18));
      }

      // Group label & pooled caption below bar
      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
      ctx.fillText(g.name, g.x0 + unitW / 2, plotBot + 17);
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`pool ${(g.pool * 100).toFixed(1)}% · w₂=${(g.w2 * 100).toFixed(0)}%`, g.x0 + unitW / 2, plotBot + 32);
    }

    // Status pill at top of Left Panel
    drawTextPill(
      ctx,
      [
        {
          text: paradox
            ? `PARADOX! A wins both slabs, B wins pooled`
            : `No reversal: A wins both slabs & pooled`,
          color: rgba(paradox ? T.crimson : T.teal, 0.98),
        },
      ],
      lBox.x + lBox.w / 2,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      rgba(paradox ? T.crimson : T.teal, 0.42),
      'center',
    );

    // Right Panel: Baker-Kramer Vector-Addition Slope Diagram
    drawPanelFrame(
      ctx,
      rBox,
      stacked ? 'Baker–Kramer Vectors (Slope = Rate)' : 'Baker–Kramer Vector Sum (Slope = Rate)',
      T.surface,
      T.border,
      T.muted,
    );

    const vx0 = rBox.x + 38;
    const vy0 = rBox.y + rBox.h - 40;
    const vw = rBox.w - 58;
    const vh = rBox.h - 82;
    const toVX = (u: number) => vx0 + clamp(u, 0, 1) * vw;
    const toVY = (s: number) => vy0 - clamp(s, 0, 1) * vh;

    // Subtle unit-square reference frame + slope rays
    ctx.strokeStyle = rgba(T.border, 0.72);
    ctx.lineWidth = 1;
    ctx.strokeRect(vx0, vy0 - vh, vw, vh);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.textAlign = 'right';
    for (const s of [0, 0.5, 1]) {
      const yy = toVY(s);
      ctx.beginPath();
      ctx.moveTo(vx0, yy);
      ctx.lineTo(vx0 + vw, yy);
      ctx.stroke();
      ctx.fillText(`${Math.round(s * 100)}%`, vx0 - 5, yy + 3.5);
    }
    ctx.textAlign = 'center';
    for (const u of [0, 0.5, 1]) {
      ctx.fillText(u.toFixed(1), toVX(u), vy0 + 15);
    }
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '500 10.5px system-ui, -apple-system, sans-serif';
    ctx.fillText('Cumulative case share (run = 1.0)', vx0 + vw / 2, vy0 + 30);

    // Draw both parallelograms (Group B first so A overlays cleanly)
    const vecs = [
      { name: 'B', w2: wB, r1: p.rB1, r2: p.rB2, pool: pB, col: colB },
      { name: 'A', w2: wA, r1: p.rA1, r2: p.rA2, pool: pA, col: colA },
    ];

    for (const v of vecs) {
      const w1 = 1 - v.w2;
      const e1x = w1;
      const e1y = w1 * v.r1;
      const e2x = v.w2;
      const e2y = v.w2 * v.r2;

      // Soft parallelogram interior fill
      ctx.beginPath();
      ctx.moveTo(toVX(0), toVY(0));
      ctx.lineTo(toVX(e1x), toVY(e1y));
      ctx.lineTo(toVX(1), toVY(v.pool));
      ctx.lineTo(toVX(e2x), toVY(e2y));
      ctx.closePath();
      ctx.fillStyle = rgba(v.col, 0.08);
      ctx.fill();

      // Secondary ordering (hard -> easy) faint dashed
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = rgba(v.col, 0.36);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(toVX(0), toVY(0));
      ctx.lineTo(toVX(e2x), toVY(e2y));
      ctx.lineTo(toVX(1), toVY(v.pool));
      ctx.stroke();
      ctx.restore();

      // Primary tip-to-tail path (easy -> hard)
      const vecAlpha1 = hlPool ? 0.34 : hlWeight ? 0.36 : 0.92;
      const vecAlpha2 = hlPool ? 0.34 : 0.92;
      if (hlStratum) {
        ctx.save();
        ctx.strokeStyle = rgba(v.col, 0.34);
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toVX(0), toVY(0));
        ctx.lineTo(toVX(e1x), toVY(e1y));
        ctx.lineTo(toVX(1), toVY(v.pool));
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(v.col, vecAlpha1);
      ctx.lineWidth = hlStratum ? 3.4 : 2.2;
      ctx.beginPath();
      ctx.moveTo(toVX(0), toVY(0));
      ctx.lineTo(toVX(e1x), toVY(e1y));
      ctx.stroke();
      drawArrowHead(ctx, toVX(e1x), toVY(e1y), toVX(e1x) - toVX(0), toVY(e1y) - toVY(0), hlStratum ? 9 : 7, rgba(v.col, vecAlpha1));

      if (hlWeight) {
        ctx.save();
        ctx.strokeStyle = rgba(T.gold, 0.38);
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toVX(e1x), toVY(e1y));
        ctx.lineTo(toVX(1), toVY(v.pool));
        ctx.stroke();
        // Horizontal run projection for hard-slab weight w_x
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba(T.gold, 0.72);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(toVX(e1x), toVY(e1y));
        ctx.lineTo(toVX(e1x), vy0);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = rgba(T.gold, 0.96);
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(toVX(e1x), vy0 - (v.name === 'A' ? 3 : 8));
        ctx.lineTo(toVX(1), vy0 - (v.name === 'A' ? 3 : 8));
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = rgba(hlWeight ? T.gold : v.col, hlWeight ? 0.98 : vecAlpha2);
      ctx.lineWidth = hlStratum || hlWeight ? 3.4 : 2.2;
      ctx.beginPath();
      ctx.moveTo(toVX(e1x), toVY(e1y));
      ctx.lineTo(toVX(1), toVY(v.pool));
      ctx.stroke();
      drawArrowHead(ctx, toVX(1), toVY(v.pool), toVX(1) - toVX(e1x), toVY(v.pool) - toVY(e1y), hlStratum || hlWeight ? 9 : 7, rgba(hlWeight ? T.gold : v.col, hlWeight ? 0.98 : vecAlpha2));

      // Pooled sum diagonal from (0,0) to (1, pool)
      ctx.save();
      if (hlPool) {
        ctx.strokeStyle = rgba(T.crimson, 0.30);
        ctx.lineWidth = 9.5;
        ctx.beginPath();
        ctx.moveTo(toVX(0), toVY(0));
        ctx.lineTo(toVX(1), toVY(v.pool));
        ctx.stroke();
      }
      ctx.setLineDash([5, 3]);
      ctx.strokeStyle = rgba(hlPool ? T.crimson : v.col, hlStratum || hlWeight ? 0.30 : hlPool ? 1 : 0.85);
      ctx.lineWidth = hlPool ? 3.1 : 1.9;
      ctx.beginPath();
      ctx.moveTo(toVX(0), toVY(0));
      ctx.lineTo(toVX(1), toVY(v.pool));
      ctx.stroke();
      ctx.restore();

      // Endpoint dot & pooled percentage tag
      if (hlPool) {
        ctx.fillStyle = rgba(T.crimson, 0.28);
        ctx.beginPath();
        ctx.arc(toVX(1), toVY(v.pool), 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(hlPool ? T.crimson : v.col, 1);
      ctx.beginPath();
      ctx.arc(toVX(1), toVY(v.pool), hlPool ? 5.6 : 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(T.bg, 1);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    // Offset A & B right-edge labels so they never overlap
    const ya = toVY(pA);
    const yb = toVY(pB);
    let labelYa = ya;
    let labelYb = yb;
    if (Math.abs(ya - yb) < 16) {
      const mid = (ya + yb) / 2;
      if (pA >= pB) {
        labelYa = mid - 9;
        labelYb = mid + 9;
      } else {
        labelYa = mid + 9;
        labelYb = mid - 9;
      }
    }
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = rgba(colA, 1);
    ctx.fillText(`A ${(pA * 100).toFixed(1)}%`, toVX(1) - 8, clamp(labelYa + 3, vy0 - vh + 12, vy0 - 5));
    ctx.fillStyle = rgba(colB, 1);
    ctx.fillText(`B ${(pB * 100).toFixed(1)}%`, toVX(1) - 8, clamp(labelYb + 3, vy0 - vh + 12, vy0 - 5));

    // Critical crossover marker on top pill
    drawTextPill(
      ctx,
      [
        {
          text: `Crossover wA* = ${wAStar.toFixed(3)} · wB = ${wB.toFixed(3)}`,
          color: rgba(T.muted, 1),
        },
        {
          text: `Slopes: A(${(p.rA1 * 100).toFixed(1)}%/${(p.rA2 * 100).toFixed(1)}%) > B(${(p.rB1 * 100).toFixed(1)}%/${(p.rB2 * 100).toFixed(1)}%)`,
          color: rgba(T.fg, 0.9),
        },
      ],
      rBox.x + 8,
      rBox.y + 8,
      rgba(T.bg, 0.88),
      rgba(T.border, 0.8),
      'left',
      14,
      '600 10.5px system-ui, -apple-system, sans-serif',
    );

    // Sync DOM text
    valSp1Wa.textContent = wA.toFixed(3);
    valSp1Mix.textContent = mix.toFixed(2);
    lblSp1A.textContent = p.labelA;
    lblSp1B.textContent = p.labelB;

    const gapPts = (pA - pB) * 100;
    sp1Readout.textContent = `${p.name} · ${p.sub1}: A ${(p.rA1 * 100).toFixed(1)}% vs B ${(p.rB1 * 100).toFixed(1)}% · ${p.sub2}: A ${(p.rA2 * 100).toFixed(1)}% vs B ${(p.rB2 * 100).toFixed(1)}% · Pooled: A ${(pA * 100).toFixed(1)}% vs B ${(pB * 100).toFixed(1)}% (${gapPts >= 0 ? '+' : ''}${gapPts.toFixed(1)} pp) · ${paradox ? 'REVERSAL!' : 'Aligned'}`;
    sp1Eq.innerHTML = renderInlineMath(
      `\\hl{pooled-rate}{crimson}{\\widehat{\\mathbb{P}}(Y=1\\mid A)} = ${(1 - wA).toFixed(2)}(\\hl{stratum-rate}{teal}{${p.rA1.toFixed(3)}}) + \\hl{slab-weight}{gold}{${wA.toFixed(2)}}(\\hl{stratum-rate}{teal}{${p.rA2.toFixed(3)}}) = ${pA.toFixed(3)}, \\qquad \\hl{pooled-rate}{crimson}{\\widehat{\\mathbb{P}}(Y=1\\mid B)} = ${pB.toFixed(3)}`,
    );
  }

  sp1PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopS1Anim();
      sp1PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const key = btn.dataset.preset ?? 'kidney';
      s1State.preset = key;
      s1State.wA = SLAB_PRESETS[key].wA;
      s1State.mix = 0;
      slSp1Wa.value = s1State.wA.toFixed(3);
      slSp1Mix.value = '0';
      drawSlabs();
    });
  });

  slSp1Wa.addEventListener('input', () => {
    s1State.wA = Number(slSp1Wa.value);
    drawSlabs();
  });

  slSp1Mix.addEventListener('input', () => {
    stopS1Anim();
    s1State.mix = Number(slSp1Mix.value);
    drawSlabs();
  });

  btnSp1Anim.addEventListener('click', () => {
    if (s1State.animating) {
      stopS1Anim();
      return;
    }
    if (prefersReducedMotion()) {
      s1State.mix = s1State.mix > 0.5 ? 0 : 1;
      slSp1Mix.value = s1State.mix.toFixed(2);
      drawSlabs();
      return;
    }
    s1State.animating = true;
    s1State.phase = s1State.mix > 0.5 ? 1.2 : 0;
    s1LastTick = performance.now();
    btnSp1Anim.setAttribute('aria-pressed', 'true');
    btnSp1Anim.textContent = 'Pause';
    s1Raf = requestAnimationFrame(stepS1Anim);
  });

  // =========================================================================
  // Stage 02 — Continuous Regression Cloud Reversal & Balance Beam
  // =========================================================================
  const s2Canvas = q<HTMLCanvasElement>('#canvas-sp-reg');
  const sp2PresetBtns = qa<HTMLButtonElement>('.sp2-preset');
  const slSp2Dy = q<HTMLInputElement>('#sl-sp2-dy');
  const slSp2Dx = q<HTMLInputElement>('#sl-sp2-dx');
  const valSp2Dy = q<HTMLElement>('#val-sp2-dy');
  const valSp2Dx = q<HTMLElement>('#val-sp2-dx');
  const sp2Readout = q<HTMLElement>('#sp2-readout');
  const sp2Eq = q<HTMLElement>('#sp2-eq');

  // Pre-generate 3 orthogonally centered clusters (exact beta_W = 0.850 in every cluster)
  const N_PER_G = 40;
  const BETA_W = 0.85;
  const X_SD = 0.8;
  const rng2 = createSeededRng(42);
  const baseClusters: Array<Array<{ x0: number; e0: number }>> = [];
  for (let g = 0; g < 3; g++) {
    const rawX: number[] = [];
    const rawE: number[] = [];
    for (let i = 0; i < N_PER_G; i++) {
      rawX.push(standardNormalSample(rng2));
      rawE.push(standardNormalSample(rng2) * 0.55);
    }
    const mx = rawX.reduce((a, b) => a + b, 0) / N_PER_G;
    const cx = rawX.map((v) => v - mx);
    const sx = Math.sqrt(cx.reduce((a, b) => a + b * b, 0) / N_PER_G) || 1;
    const normX = cx.map((v) => (v / sx) * X_SD);

    const me = rawE.reduce((a, b) => a + b, 0) / N_PER_G;
    const ce = rawE.map((v) => v - me);
    const covXE = ce.reduce((a, b, idx) => a + b * normX[idx], 0);
    const varX = normX.reduce((a, b) => a + b * b, 0) || 1;
    const orthoE = ce.map((v, idx) => v - (covXE / varX) * normX[idx]);

    baseClusters.push(normX.map((x0, idx) => ({ x0, e0: orthoE[idx] })));
  }

  const s2State = { dy: -2.6, dx: 2.0 };

  function drawReg() {
    const rectW = Math.max(260, Math.floor(s2Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 600 : 360;
    syncCanvasHeight(s2Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s2Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { dy, dx } = s2State;
    const gCentersX = [-dx, 0, dx];
    const gCentersY = [-dy, 0, dy]; // dy < 0 => left cluster high, right cluster low
    const gCols: RGB[] = [T.blue, T.teal, T.amber];
    const hlWithin = activeHl === 'within-slope';
    const hlBetween = activeHl === 'between-slope';

    // Exact variance decomposition
    const sxxW = 3 * N_PER_G * X_SD * X_SD;
    const sxxB = N_PER_G * (dx * dx + 0 + dx * dx);
    const sxxT = sxxW + sxxB;
    const wW = sxxW / sxxT;
    const wB = sxxB / sxxT;
    const betaB = dy / dx;
    const betaPool = wW * BETA_W + wB * betaB;
    const reversal = betaPool < 0;

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 266 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.56), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 244 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left Panel: Scatter Cloud + Within OLS Lines + Pooled OLS Line
    drawPanelFrame(ctx, lBox, '3 Clusters (βW = +0.850 in every group)', T.surface, T.border, T.muted);

    const pL = lBox.x + 34;
    const pR = lBox.x + lBox.w - 14;
    const pT = lBox.y + 38;
    const pB = lBox.y + lBox.h - 28;
    const xSpan = 5.4;
    const ySpan = 6.2;
    const toX = (xv: number) => pL + ((xv + xSpan) / (2 * xSpan)) * (pR - pL);
    const toY = (yv: number) => pB - ((yv + ySpan) / (2 * ySpan)) * (pB - pT);

    // Gridlines
    ctx.strokeStyle = rgba(T.border, 0.55);
    ctx.lineWidth = 1;
    for (const gx of [-4, -2, 0, 2, 4]) {
      ctx.beginPath();
      ctx.moveTo(toX(gx), pT);
      ctx.lineTo(toX(gx), pB);
      ctx.stroke();
    }
    for (const gy of [-4, -2, 0, 2, 4]) {
      ctx.beginPath();
      ctx.moveTo(pL, toY(gy));
      ctx.lineTo(pR, toY(gy));
      ctx.stroke();
    }
    // Axes ticks
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const gx of [-4, -2, 0, 2, 4]) ctx.fillText(`${gx}`, toX(gx), pB + 14);
    ctx.textAlign = 'right';
    for (const gy of [-4, 0, 4]) ctx.fillText(`${gy}`, pL - 5, toY(gy) + 3.5);

    ctx.save();
    ctx.beginPath();
    ctx.rect(pL, pT, pR - pL, pB - pT);
    ctx.clip();

    // Dotted between-group trendline connecting cluster centroids
    ctx.save();
    if (hlBetween) {
      ctx.strokeStyle = rgba(T.amber, 0.34);
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(toX(gCentersX[0]), toY(gCentersY[0]));
      ctx.lineTo(toX(gCentersX[2]), toY(gCentersY[2]));
      ctx.stroke();
    } else {
      ctx.setLineDash([2, 4]);
    }
    ctx.strokeStyle = rgba(hlBetween ? T.amber : T.muted, hlBetween ? 0.98 : hlWithin ? 0.25 : 0.6);
    ctx.lineWidth = hlBetween ? 3.2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(toX(gCentersX[0]), toY(gCentersY[0]));
    ctx.lineTo(toX(gCentersX[2]), toY(gCentersY[2]));
    ctx.stroke();
    ctx.restore();

    // Pooled OLS line (flips crimson when negative!)
    const poolCol = reversal ? T.crimson : T.teal;
    ctx.save();
    ctx.setLineDash([7, 4]);
    ctx.strokeStyle = rgba(poolCol, hlWithin || hlBetween ? 0.34 : 0.96);
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(toX(-xSpan), toY(betaPool * -xSpan));
    ctx.lineTo(toX(xSpan), toY(betaPool * xSpan));
    ctx.stroke();
    ctx.restore();

    // Clusters & within-group OLS segments
    for (let g = 0; g < 3; g++) {
      const col = gCols[posMod(g, gCols.length)];
      const cx = gCentersX[g];
      const cy = gCentersY[g];
      ctx.fillStyle = rgba(col, hlBetween ? 0.32 : hlWithin ? 0.84 : 0.72);
      for (const pt of baseClusters[g]) {
        const px = toX(cx + pt.x0);
        const py = toY(cy + BETA_W * pt.x0 + pt.e0);
        ctx.beginPath();
        ctx.arc(px, py, 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Solid within-group OLS line
      if (hlWithin) {
        ctx.save();
        ctx.strokeStyle = rgba(col, 0.34);
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(toX(cx - 1.55), toY(cy - BETA_W * 1.55));
        ctx.lineTo(toX(cx + 1.55), toY(cy + BETA_W * 1.55));
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = rgba(col, hlBetween ? 0.34 : 0.98);
      ctx.lineWidth = hlWithin ? 3.6 : 2.2;
      ctx.beginPath();
      ctx.moveTo(toX(cx - 1.55), toY(cy - BETA_W * 1.55));
      ctx.lineTo(toX(cx + 1.55), toY(cy + BETA_W * 1.55));
      ctx.stroke();

      // Centroid ring
      if (hlBetween) {
        ctx.fillStyle = rgba(T.amber, 0.28);
        ctx.beginPath();
        ctx.arc(toX(cx), toY(cy), 9.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(T.bg, 1);
      ctx.beginPath();
      ctx.arc(toX(cx), toY(cy), hlBetween ? 5.6 : 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(hlBetween ? T.amber : col, 1);
      ctx.lineWidth = hlBetween ? 2.8 : 2;
      ctx.stroke();
    }

    ctx.restore();

    drawTextPill(
      ctx,
      [
        {
          text: reversal
            ? `REVERSAL! β_pool = ${betaPool.toFixed(3)} (< 0)`
            : `Aligned: β_pool = +${betaPool.toFixed(3)}`,
          color: rgba(poolCol, 0.98),
        },
      ],
      lBox.x + lBox.w / 2,
      lBox.y + 8,
      rgba(T.bg, 0.9),
      rgba(poolCol, 0.45),
      'center',
    );

    // Right Panel: Variance-Weighted Slope Balance Beam
    drawPanelFrame(
      ctx,
      rBox,
      stacked ? 'Slope Balance Beam' : 'Slope Balance Beam (Total Covariance)',
      T.surface,
      T.border,
      T.muted,
    );

    const bMin = -2.2;
    const bMax = 2.2;
    const bxL = rBox.x + 22;
    const bxR = rBox.x + rBox.w - 22;
    const toBX = (slope: number) => bxL + ((clamp(slope, bMin, bMax) - bMin) / (bMax - bMin)) * (bxR - bxL);
    const beamY = rBox.y + Math.floor(rBox.h * 0.48);

    // Background scale & zero marker
    ctx.strokeStyle = rgba(T.border, 0.95);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bxL, beamY);
    ctx.lineTo(bxR, beamY);
    ctx.stroke();

    // Negative sign zone tint
    ctx.fillStyle = rgba(T.crimson, 0.08);
    ctx.fillRect(bxL, beamY - 38, toBX(0) - bxL, 76);
    ctx.fillStyle = rgba(T.teal, 0.07);
    ctx.fillRect(toBX(0), beamY - 38, bxR - toBX(0), 76);

    // Zero dashed vertical line
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = rgba(T.fg, 0.5);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(toBX(0), beamY - 42);
    ctx.lineTo(toBX(0), beamY + 42);
    ctx.stroke();
    ctx.restore();

    // Thick balance beam spanning between beta_W and beta_B
    const xW = toBX(BETA_W);
    const xB = toBX(betaB);
    const xP = toBX(betaPool);
    ctx.strokeStyle = rgba(T.fg, 0.78);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(Math.min(xW, xB), beamY);
    ctx.lineTo(Math.max(xW, xB), beamY);
    ctx.stroke();

    // Weight mass for Within-group slope (radius reflects sqrt weight)
    const rW = 9 + Math.sqrt(wW) * 14;
    const rB = 9 + Math.sqrt(wB) * 14;
    if (hlWithin) {
      ctx.fillStyle = rgba(T.blue, 0.30);
      ctx.beginPath();
      ctx.arc(xW, beamY - rW - 4, rW + 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.blue, hlBetween ? 0.34 : 0.92);
    ctx.beginPath();
    ctx.arc(xW, beamY - rW - 4, rW, 0, Math.PI * 2);
    ctx.fill();
    if (hlWithin) {
      ctx.strokeStyle = rgba(T.fg, 0.92);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('W', xW, beamY - rW - 1);

    if (hlBetween) {
      ctx.fillStyle = rgba(T.amber, 0.30);
      ctx.beginPath();
      ctx.arc(xB, beamY - rB - 4, rB + 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgba(T.amber, hlWithin ? 0.34 : 0.92);
    ctx.beginPath();
    ctx.arc(xB, beamY - rB - 4, rB, 0, Math.PI * 2);
    ctx.fill();
    if (hlBetween) {
      ctx.strokeStyle = rgba(T.fg, 0.92);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText('B', xB, beamY - rB - 1);

    // Fulcrum triangle at exact beta_pool
    ctx.fillStyle = rgba(poolCol, 0.96);
    ctx.beginPath();
    ctx.moveTo(xP, beamY + 2);
    ctx.lineTo(xP - 9, beamY + 18);
    ctx.lineTo(xP + 9, beamY + 18);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`pool ${betaPool >= 0 ? '+' : ''}${betaPool.toFixed(2)}`, clamp(xP, bxL + 36, bxR - 36), beamY + 32);

    // Scale labels
    ctx.fillStyle = rgba(T.subtle, 1);
    ctx.font = '10.5px system-ui, -apple-system, sans-serif';
    for (const tick of [-2, -1, 0, 1, 2]) {
      ctx.fillText(`${tick}`, toBX(tick), beamY + 51);
    }

    // Stacked variance share bar at bottom of right panel
    const barY = rBox.y + rBox.h - 46;
    const barW = rBox.w - 44;
    const barH = 16;
    const wPx = barW * wW;
    ctx.fillStyle = rgba(T.blue, hlBetween ? 0.34 : 0.88);
    ctx.fillRect(bxL, barY, wPx, barH);
    ctx.fillStyle = rgba(T.amber, hlWithin ? 0.34 : 0.88);
    ctx.fillRect(bxL + wPx, barY, barW - wPx, barH);
    ctx.strokeStyle = rgba(T.bg, 0.8);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bxL, barY, barW, barH);
    if (hlWithin) {
      ctx.strokeStyle = rgba(T.blue, 0.35);
      ctx.lineWidth = 6;
      ctx.strokeRect(bxL, barY, wPx, barH);
      ctx.strokeStyle = rgba(T.fg, 0.9);
      ctx.lineWidth = 2;
      ctx.strokeRect(bxL, barY, wPx, barH);
    } else if (hlBetween) {
      ctx.strokeStyle = rgba(T.amber, 0.35);
      ctx.lineWidth = 6;
      ctx.strokeRect(bxL + wPx, barY, barW - wPx, barH);
      ctx.strokeStyle = rgba(T.fg, 0.9);
      ctx.lineWidth = 2;
      ctx.strokeRect(bxL + wPx, barY, barW - wPx, barH);
    }

    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.textAlign = 'left';
    ctx.fillText(`Within share ${(wW * 100).toFixed(1)}%`, bxL, barY - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`Between share ${(wB * 100).toFixed(1)}%`, bxR, barY - 6);

    ctx.textAlign = 'center';
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = rgba(T.fg, 0.9);
    ctx.fillText(`βW = +${BETA_W.toFixed(2)}  ·  βB = ${betaB >= 0 ? '+' : ''}${betaB.toFixed(2)}`, rBox.x + rBox.w / 2, barY + 32);

    // Sync DOM text
    valSp2Dy.textContent = dy >= 0 ? `+${dy.toFixed(2)}` : `${dy.toFixed(2)}`;
    valSp2Dx.textContent = dx.toFixed(2);
    sp2Readout.textContent = `β_within = +${BETA_W.toFixed(3)} · β_between = ${betaB >= 0 ? '+' : ''}${betaB.toFixed(3)} · β_pool = ${betaPool >= 0 ? '+' : ''}${betaPool.toFixed(3)} · shares: within ${(wW * 100).toFixed(1)}% / between ${(wB * 100).toFixed(1)}% · ${reversal ? 'SIGN REVERSED!' : 'Same sign'}`;
    sp2Eq.innerHTML = renderInlineMath(
      `\\beta_{\\mathrm{pool}} = \\hl{within-slope}{blue}{${wW.toFixed(3)}(${BETA_W.toFixed(2)})} + \\hl{between-slope}{amber}{${wB.toFixed(3)}(${betaB.toFixed(2)})} = ${betaPool.toFixed(3)}`,
    );
  }

  sp2PresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sp2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      const key = btn.dataset.preset ?? 'paradox';
      if (key === 'paradox') {
        s2State.dy = -2.6;
        s2State.dx = 2.0;
      } else if (key === 'flat') {
        const sxxW = 3 * N_PER_G * X_SD * X_SD;
        const dx = 2.0;
        const sxxB = N_PER_G * 2 * dx * dx;
        s2State.dx = dx;
        s2State.dy = Number((-BETA_W * (sxxW / sxxB) * dx).toFixed(2));
      } else if (key === 'aligned') {
        s2State.dy = 2.0;
        s2State.dx = 2.0;
      } else if (key === 'tight') {
        s2State.dy = -2.6;
        s2State.dx = 0.6;
      }
      slSp2Dy.value = s2State.dy.toFixed(2);
      slSp2Dx.value = s2State.dx.toFixed(2);
      drawReg();
    });
  });

  slSp2Dy.addEventListener('input', () => {
    s2State.dy = Number(slSp2Dy.value);
    sp2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawReg();
  });
  slSp2Dx.addEventListener('input', () => {
    s2State.dx = Number(slSp2Dx.value);
    sp2PresetBtns.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    drawReg();
  });

  // =========================================================================
  // Stage 03 — Identical 2x2x2 Table: Confounder vs. Mediator
  // =========================================================================
  const s3Canvas = q<HTMLCanvasElement>('#canvas-sp-causal');
  const sp3StoryBtns = qa<HTMLButtonElement>('.sp3-story');
  const sp3AdjBtns = qa<HTMLButtonElement>('.sp3-adj');
  const sp3Readout = q<HTMLElement>('#sp3-readout');
  const sp3Eq = q<HTMLElement>('#sp3-eq');

  const s3State = {
    story: 'confounder' as 'confounder' | 'mediator',
    adj: 'stratified' as 'stratified' | 'pooled',
  };

  function drawDagArrow(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    rNode: number,
    color: string,
    width: number,
    dashed = false,
  ) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const sx = ax + ux * (rNode + 3);
    const sy = ay + uy * (rNode + 3);
    const ex = bx - ux * (rNode + 5);
    const ey = by - uy * (rNode + 5);
    ctx.save();
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
    drawArrowHead(ctx, ex, ey, dx, dy, 8.5, color);
  }

  function drawCausal() {
    const rectW = Math.max(260, Math.floor(s3Canvas.getBoundingClientRect().width));
    const stacked = rectW < 560;
    const cssH = stacked ? 610 : 365;
    syncCanvasHeight(s3Canvas, cssH);
    const { ctx, w, h } = fitCanvas(s3Canvas, cssH);

    ctx.fillStyle = rgba(T.bg, 1);
    ctx.fillRect(0, 0, w, h);

    const { story, adj } = s3State;
    const isConf = story === 'confounder';
    const isStrat = adj === 'stratified';
    const isValid = (isConf && isStrat) || (!isConf && !isStrat);

    // Exact identical 2x2x2 numbers
    const estA = isStrat ? 0.825 : 0.75;
    const estB = isStrat ? 0.75 : 0.84;
    const choice = estA > estB ? 'A' : 'B';

    const padL = 18;
    const padR = 16;
    const gap = stacked ? 38 : 30;
    const lBox = stacked
      ? { x: padL, y: 28, w: w - padL - padR, h: 256 }
      : { x: padL, y: 34, w: Math.floor((w - padL - padR - gap) * 0.47), h: h - 56 };
    const rBox = stacked
      ? { x: padL, y: lBox.y + lBox.h + gap, w: w - padL - padR, h: 266 }
      : { x: lBox.x + lBox.w + gap, y: 34, w: w - (lBox.x + lBox.w + gap) - padR, h: h - 56 };

    // Left Panel: 3-node Causal DAG
    drawPanelFrame(
      ctx,
      lBox,
      isConf
        ? stacked ? 'Causal DAG — Confounder' : 'Causal DAG — Confounder (Z before X)'
        : stacked ? 'Causal DAG — Mediator' : 'Causal DAG — Mediator (Z after X)',
      T.surface,
      T.border,
      T.muted,
    );

    const cx = lBox.x + lBox.w / 2;
    const rNode = Math.min(28, Math.max(22, lBox.w * 0.088));
    const spreadX = Math.min(lBox.w * 0.34, 108);
    const zNode = { x: cx, y: lBox.y + 84 };
    const xNode = { x: cx - spreadX, y: lBox.y + lBox.h - 68 };
    const yNode = { x: cx + spreadX, y: lBox.y + lBox.h - 68 };

    const colOk = T.teal;
    const colBad = T.crimson;
    const colStatus = isValid ? colOk : colBad;
    const hlDo = activeHl === 'do-effect';
    const hlAdj = activeHl === 'backdoor-adj';

    // Edges
    if (isConf) {
      // Backdoor: Z -> X and Z -> Y
      if (hlAdj) {
        drawDagArrow(ctx, zNode.x, zNode.y, xNode.x, xNode.y, rNode, rgba(T.gold, 0.34), 9, false);
        drawDagArrow(ctx, zNode.x, zNode.y, yNode.x, yNode.y, rNode, rgba(T.gold, 0.34), 9, false);
      }
      const backCol = hlAdj ? rgba(T.gold, 0.96) : isStrat ? rgba(T.subtle, 0.45) : rgba(colBad, 0.92);
      drawDagArrow(ctx, zNode.x, zNode.y, xNode.x, xNode.y, rNode, backCol, hlAdj ? 3.0 : isStrat ? 1.8 : 2.8, isStrat && !hlAdj);
      drawDagArrow(ctx, zNode.x, zNode.y, yNode.x, yNode.y, rNode, backCol, hlAdj ? 3.0 : isStrat ? 1.8 : 2.8, isStrat && !hlAdj);
    } else {
      // Mediator chain: X -> Z -> Y
      if (hlDo) {
        drawDagArrow(ctx, xNode.x, xNode.y, zNode.x, zNode.y, rNode, rgba(T.teal, 0.30), 9.5, false);
        drawDagArrow(ctx, zNode.x, zNode.y, yNode.x, yNode.y, rNode, rgba(T.teal, 0.30), 9.5, false);
      } else if (hlAdj) {
        drawDagArrow(ctx, xNode.x, xNode.y, zNode.x, zNode.y, rNode, rgba(T.gold, 0.34), 9, false);
        drawDagArrow(ctx, zNode.x, zNode.y, yNode.x, yNode.y, rNode, rgba(T.gold, 0.34), 9, false);
      }
      const medCol = hlDo ? rgba(T.teal, 0.96) : hlAdj ? rgba(T.gold, 0.96) : isStrat ? rgba(colBad, 0.45) : rgba(T.blue, 0.92);
      drawDagArrow(ctx, xNode.x, xNode.y, zNode.x, zNode.y, rNode, medCol, hlDo || hlAdj ? 3.0 : isStrat ? 1.8 : 2.8, isStrat && !hlAdj && !hlDo);
      drawDagArrow(ctx, zNode.x, zNode.y, yNode.x, yNode.y, rNode, medCol, hlDo || hlAdj ? 3.0 : isStrat ? 1.8 : 2.8, isStrat && !hlAdj && !hlDo);
    }
    // Direct causal edge X -> Y
    if (hlDo) {
      drawDagArrow(ctx, xNode.x, xNode.y, yNode.x, yNode.y, rNode, rgba(T.teal, 0.34), 10, false);
    }
    drawDagArrow(ctx, xNode.x, xNode.y, yNode.x, yNode.y, rNode, rgba(T.teal, hlAdj ? 0.38 : 0.95), hlDo ? 3.6 : 2.8, false);

    // Draw nodes
    const nodes = [
      { pos: zNode, title: 'Z', sub: isConf ? 'Severity' : 'BP Drop', ring: isStrat || hlAdj ? T.gold : T.muted, conditioned: isStrat, glow: hlAdj ? T.gold : null },
      { pos: xNode, title: 'X', sub: 'Treatment', ring: T.teal, conditioned: false, glow: hlDo ? T.teal : null },
      { pos: yNode, title: 'Y', sub: 'Recovery', ring: T.blue, conditioned: false, glow: hlDo ? T.teal : null },
    ];
    for (const nd of nodes) {
      if (nd.glow) {
        ctx.fillStyle = rgba(nd.glow, 0.24);
        ctx.beginPath();
        ctx.arc(nd.pos.x, nd.pos.y, rNode + 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(nd.pos.x, nd.pos.y, rNode, 0, Math.PI * 2);
      ctx.fillStyle = nd.conditioned || (hlAdj && nd.title === 'Z') ? rgba(T.gold, 0.24) : rgba(T.card, 0.96);
      ctx.fill();
      ctx.strokeStyle = rgba(nd.ring, 0.96);
      ctx.lineWidth = nd.conditioned || nd.glow ? 3.2 : 2.2;
      ctx.stroke();

      if (nd.conditioned || (hlAdj && nd.title === 'Z')) {
        // Outer double ring signifying conditioning / stratification on Z
        ctx.save();
        if (hlAdj && !nd.conditioned) ctx.setLineDash([4, 3]);
        ctx.strokeStyle = rgba(T.gold, hlAdj ? 0.96 : 0.65);
        ctx.lineWidth = hlAdj ? 2.2 : 1.6;
        ctx.strokeRect(nd.pos.x - rNode - 5, nd.pos.y - rNode - 5, (rNode + 5) * 2, (rNode + 5) * 2);
        ctx.restore();
      }

      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(nd.title, nd.pos.x, nd.pos.y + 4);
      ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.muted, 1);
      ctx.fillText(nd.sub, nd.pos.x, nd.pos.y + rNode + 17);
    }

    // Small tag above Z when conditioned
    if (isStrat) {
      ctx.font = '700 9.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.gold, 1);
      ctx.textAlign = 'center';
      ctx.fillText('CONDITIONED ON Z', zNode.x, zNode.y - rNode - 11);
    }

    // Status message pill at bottom of Left Panel
    const statusText = isConf
      ? isStrat
        ? 'Backdoor Z blocked → unbiased!'
        : 'Backdoor X←Z→Y OPEN → biased!'
      : isStrat
        ? 'Mediator X→Z→Y BLOCKED → biased!'
        : 'Full path X→Z→Y intact → unbiased!';
    drawTextPill(
      ctx,
      [{ text: statusText, color: rgba(colStatus, 0.98) }],
      cx,
      lBox.y + lBox.h - 32,
      rgba(T.bg, 0.92),
      rgba(colStatus, 0.5),
      'center',
    );

    // Right Panel: Identical 2x2x2 Table + Causal Verdict Bars
    drawPanelFrame(ctx, rBox, 'Same 2×2×2 Table (N = 400) & Resulting Verdict', T.surface, T.border, T.muted);

    const tx = rBox.x + 14;
    const tw = rBox.w - 28;
    const tTop = rBox.y + 18;
    const rowH = 26;
    const colXs = [tx + 6, tx + tw * 0.36, tx + tw * 0.68];

    // Table header
    ctx.fillStyle = rgba(T.card, 0.85);
    ctx.fillRect(tx, tTop, tw, rowH);
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Stratum (Z)', colXs[0], tTop + 17);
    ctx.fillStyle = rgba(T.teal, 1);
    ctx.fillText('Treat A', colXs[1], tTop + 17);
    ctx.fillStyle = rgba(T.amber, 1);
    ctx.fillText('Treat B', colXs[2], tTop + 17);

    const tableRows = [
      {
        label: isConf ? 'Z=0 (Mild)' : 'Z=0 (No drop)',
        a: stacked ? '38/40 95%' : '38/40  95.0%',
        b: stacked ? '144/160 90%' : '144/160  90.0%',
        active: isStrat,
      },
      {
        label: isConf ? 'Z=1 (Severe)' : 'Z=1 (BP drop)',
        a: stacked ? '112/160 70%' : '112/160  70.0%',
        b: stacked ? '24/40 60%' : '24/40  60.0%',
        active: isStrat,
      },
      {
        label: 'Pooled (All)',
        a: stacked ? '150/200 75%' : '150/200  75.0%',
        b: stacked ? '168/200 84%' : '168/200  84.0%',
        active: !isStrat,
      },
    ];

    tableRows.forEach((row, idx) => {
      const ry = tTop + rowH * (idx + 1);
      const isStratRow = idx < 2;
      const goldRow = hlAdj && isStratRow;
      ctx.fillStyle = goldRow ? rgba(T.gold, 0.16) : row.active ? rgba(colStatus, 0.12) : rgba(T.bg, 0.35);
      ctx.fillRect(tx, ry, tw, rowH);
      ctx.strokeStyle = goldRow ? rgba(T.gold, 0.88) : row.active ? rgba(colStatus, 0.55) : rgba(T.border, 0.7);
      ctx.lineWidth = goldRow ? 2.1 : row.active ? 1.5 : 0.8;
      ctx.strokeRect(tx, ry, tw, rowH);

      const dimRow = hlAdj && !isStratRow;
      ctx.font = row.active || goldRow ? '700 10.5px system-ui, -apple-system, sans-serif' : '500 10.5px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = rgba(T.fg, dimRow ? 0.42 : row.active || goldRow ? 0.98 : 0.78);
      ctx.textAlign = 'left';
      ctx.fillText(row.label, colXs[0], ry + 17);

      ctx.font = row.active || goldRow ? '700 10px ui-monospace, SFMono-Regular, monospace' : '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = rgba(T.teal, dimRow ? 0.40 : row.active || goldRow ? 1 : 0.78);
      ctx.fillText(row.a, colXs[1], ry + 17);
      ctx.fillStyle = rgba(T.amber, dimRow ? 0.40 : row.active || goldRow ? 1 : 0.78);
      ctx.fillText(row.b, colXs[2], ry + 17);
    });
    if (hlAdj) {
      ctx.save();
      ctx.strokeStyle = rgba(T.gold, 0.32);
      ctx.lineWidth = 6;
      ctx.strokeRect(tx, tTop + rowH, tw, rowH * 2);
      ctx.restore();
    }

    // Verdict bar chart
    const bTop = tTop + rowH * 4 + 28;
    if (hlDo) {
      ctx.save();
      drawRoundedRect(ctx, tx - 6, bTop - 22, tw + 12, 134, 8);
      ctx.fillStyle = rgba(T.teal, 0.08);
      ctx.fill();
      ctx.strokeStyle = rgba(T.teal, 0.72);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = rgba(T.muted, 1);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(isStrat ? 'Stratified Estimate (50/50 weights)' : 'Pooled Marginal Estimate', tx, bTop - 8);

    const bars = [
      { label: 'Treatment A', val: estA, col: T.teal },
      { label: 'Treatment B', val: estB, col: T.amber },
    ];
    const lblW = 82;
    const valW = 48;
    const maxBarW = Math.max(80, tw - lblW - valW);
    bars.forEach((b, idx) => {
      const by = bTop + idx * 32;
      ctx.fillStyle = rgba(T.fg, 0.9);
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(b.label, tx, by + 15);
      ctx.fillStyle = rgba(T.border, 0.5);
      ctx.fillRect(tx + lblW, by + 3, maxBarW, 16);
      ctx.fillStyle = rgba(b.col, 0.9);
      ctx.fillRect(tx + lblW, by + 3, maxBarW * b.val, 16);
      ctx.fillStyle = rgba(T.fg, 0.96);
      ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${(b.val * 100).toFixed(1)}%`, tx + tw, by + 15);
    });

    // Prominent Verdict Banner
    const vTop = bTop + 72;
    drawRoundedRect(ctx, tx, vTop, tw, 36, 6);
    ctx.fillStyle = rgba(colStatus, 0.14);
    ctx.fill();
    ctx.strokeStyle = rgba(colStatus, 0.72);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const gain = ((choice === 'A' ? estA - estB : estB - estA) * 100).toFixed(1);
    const verdictMsg = isValid
      ? `VALID — Choose Treat ${choice} (+${gain} pp)`
      : `BIASED! Wrongly picks Treat ${choice}`;
    ctx.fillStyle = rgba(colStatus, 1);
    ctx.font = stacked ? '700 10.5px system-ui, -apple-system, sans-serif' : '700 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(verdictMsg, tx + tw / 2, vTop + 22);

    // Sync DOM text
    sp3Readout.textContent = `Story: ${isConf ? 'Confounder (Z→X)' : 'Mediator (X→Z)'} · Method: ${isStrat ? 'Stratified' : 'Pooled'} · A=${(estA * 100).toFixed(1)}% vs B=${(estB * 100).toFixed(1)}% · ${isValid ? `VALID → choose ${choice}` : `BIASED → wrongly picks ${choice}`}`;
    sp3Eq.innerHTML = renderTextWithMath(
      isValid
        ? isConf
          ? `Confounder backdoor closed via $\\hl{backdoor-adj}{gold}{\\sum_z \\mathbb{P}(Y=1\\mid X,Z=z)\\mathbb{P}(Z=z)}$: $\\hl{do-effect}{teal}{\\mathbb{P}(Y=1 \\mid \\mathrm{do}(A))} = ${estA.toFixed(3)} > \\hl{do-effect}{teal}{\\mathbb{P}(Y=1 \\mid \\mathrm{do}(B))} = ${estB.toFixed(3)}$ — choose A.`
          : `Mediator pathway kept intact: $\\hl{do-effect}{teal}{\\mathbb{P}(Y=1 \\mid \\mathrm{do}(B))} = ${estB.toFixed(3)} > \\hl{do-effect}{teal}{\\mathbb{P}(Y=1 \\mid \\mathrm{do}(A))} = ${estA.toFixed(3)}$ — choose B.`
        : isConf
          ? `Ignoring confounder $Z$ leaves the backdoor open: pooled rate wrongly favors B (${estB.toFixed(3)} vs. ${estA.toFixed(3)}).`
          : `Stratifying on mediator $Z$ via $\\hl{backdoor-adj}{gold}{\\sum_z \\mathbb{P}(Y=1\\mid X,Z=z)\\mathbb{P}(Z=z)}$ blocks the side-effect harm and wrongly favors A (${estA.toFixed(3)} vs. ${estB.toFixed(3)}).`,
    );
  }

  sp3StoryBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sp3StoryBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.story = (btn.dataset.story as 'confounder' | 'mediator') ?? 'confounder';
      drawCausal();
    });
  });

  sp3AdjBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      sp3AdjBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
      s3State.adj = (btn.dataset.adj as 'stratified' | 'pooled') ?? 'stratified';
      drawCausal();
    });
  });

  // =========================================================================
  // Theme, Swatches & Resize Sync
  // =========================================================================
  function syncSwatches() {
    q('#sw-sp1-a').style.background = rgba(T.teal, 0.92);
    q('#sw-sp1-b').style.background = rgba(T.amber, 0.92);
    q('#sw-sp1-pool').style.borderColor = rgba(T.crimson, 0.9);
    q('#sw-sp2-g1').style.background = rgba(T.blue, 0.9);
    q('#sw-sp2-g2').style.background = rgba(T.teal, 0.9);
    q('#sw-sp2-g3').style.background = rgba(T.amber, 0.9);
    q('#sw-sp2-pool').style.borderColor = rgba(T.crimson, 0.92);
    q('#sw-sp3-a').style.background = rgba(T.teal, 0.92);
    q('#sw-sp3-b').style.background = rgba(T.amber, 0.92);
    q('#sw-sp3-ok').style.background = rgba(T.teal, 0.92);
    q('#sw-sp3-bad').style.background = rgba(T.crimson, 0.92);
  }

  function redrawAll() {
    syncSwatches();
    drawSlabs();
    drawReg();
    drawCausal();
  }

  redrawAll();
  const offMathHl = wireMathHighlights(root, MATH_HIGHLIGHTS, (key) => {
    activeHl = key;
    redrawAll();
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
    stopS1Anim();
    offMathHl();
    offTheme();
    offResize();
  };
}
