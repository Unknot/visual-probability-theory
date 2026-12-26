import ForceGraph3D, { type ForceGraph3DInstance, type LinkObject, type NodeObject } from '3d-force-graph';
import * as THREE from 'three';
import { getThemeColors, observeResize, rgba } from '../lib/canvas';
import { renderTextWithMath } from '../lib/markdown';
import { createSeededRng } from '../lib/math';
import { isDarkTheme, onThemeChange, prefersReducedMotion } from '../lib/theme';
import type { CategoryDef, EdgeType, GraphModel, LearningPath, TopicMeta } from '../lib/types';

export interface Graph3DCallbacks {
  onOpenTopic: (slug: string, pathId?: string) => void;
  onPathChange?: (pathId: string | null) => void;
}

interface GraphNode extends NodeObject {
  id: string;
  topic: TopicMeta;
  category: CategoryDef;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  __group?: THREE.Group;
  __core?: THREE.Mesh;
  __halo?: THREE.Mesh;
  __label?: THREE.Sprite;
}

interface GraphEdge extends LinkObject<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: EdgeType;
  label?: string;
  __lineObj?: THREE.Object3D;
}

interface PathEdgeVisual {
  from: GraphNode;
  to: GraphNode;
  tube: THREE.Mesh;
  arrow: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  arrowMat: THREE.MeshBasicMaterial;
  lastSig: string;
}

function nodeRadius(node: GraphNode): number {
  return node.topic.status === 'live' ? 10 : node.topic.hub ? 7.8 : 5.6;
}

function buildPathCurve(from: GraphNode, to: GraphNode): THREE.QuadraticBezierCurve3 | THREE.CubicBezierCurve3 {
  const vStart = new THREE.Vector3(from.x ?? from.category.anchor[0], from.y ?? from.category.anchor[1], from.z ?? from.category.anchor[2]);
  const vEnd = new THREE.Vector3(to.x ?? to.category.anchor[0], to.y ?? to.category.anchor[1], to.z ?? to.category.anchor[2]);
  const curvature = 0.16;
  const dist = vStart.distanceTo(vEnd);
  if (dist > 0.001) {
    const dx = vEnd.x - vStart.x;
    const dy = vEnd.y - vStart.y;
    const vLine = new THREE.Vector3().subVectors(vEnd, vStart);
    const refAxis = dx !== 0 || dy !== 0 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const cp = vLine
      .clone()
      .multiplyScalar(curvature)
      .cross(refAxis)
      .applyAxisAngle(vLine.clone().normalize(), 0)
      .add(new THREE.Vector3().addVectors(vStart, vEnd).divideScalar(2));
    return new THREE.QuadraticBezierCurve3(vStart, cp, vEnd);
  }
  const d = curvature * 70;
  return new THREE.CubicBezierCurve3(
    vStart,
    new THREE.Vector3(vStart.x, vStart.y + d, vStart.z),
    new THREE.Vector3(vStart.x + d, vStart.y, vStart.z),
    vEnd,
  );
}

function positionArrowOnCurve(
  arrow: THREE.Mesh,
  curve: THREE.Curve<THREE.Vector3>,
  lineLen: number,
  from: GraphNode,
  to: GraphNode,
): void {
  const arrowLen = 10;
  const startR = nodeRadius(from);
  const endR = nodeRadius(to);
  const safeLen = Math.max(lineLen, 1);
  const span = Math.max(0, safeLen - startR - endR - arrowLen);
  const posAlong = Math.min(safeLen - endR, Math.max(startR + arrowLen, startR + arrowLen + span * 0.56));
  const headT = Math.min(0.95, Math.max(0.05, posAlong / safeLen));
  const tailT = Math.min(headT - 0.001, Math.max(0.02, (posAlong - arrowLen) / safeLen));
  const tail = curve.getPoint(tailT);
  const head = curve.getPoint(headT);
  arrow.position.copy(tail);
  arrow.lookAt(head);
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function endpointId(ep: string | GraphNode): string {
  return typeof ep === 'string' ? ep : ep.id;
}

function pathColor(path: LearningPath | undefined, dark: boolean): string {
  if (!path) return dark ? '#f08a38' : '#d95f02';
  return dark ? path.colorDark : path.colorLight;
}

function makeTextSprite(
  text: string,
  options: {
    color: string;
    bg: string;
    border?: string;
    fontSize?: number;
    weight?: string;
    scale?: number;
    ordinal?: number;
    ordinalBg?: string;
    ordinalColor?: string;
  },
): THREE.Sprite {
  const fontSize = options.fontSize ?? 26;
  const weight = options.weight ?? '600';
  const padX = 16;
  const padY = 9;
  const hasOrd = options.ordinal !== undefined;
  const ordText = hasOrd ? String(options.ordinal) : '';
  const ordFontSize = Math.round(fontSize * 0.92);
  const ordGap = 9;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const ordFont = `800 ${ordFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;

  ctx.font = font;
  const textWidth = ctx.measureText(text).width;

  let badgeW = 0;
  const badgeH = fontSize + 6;
  if (hasOrd) {
    ctx.font = ordFont;
    badgeW = Math.max(badgeH, Math.ceil(ctx.measureText(ordText).width + 14));
  }

  const leftPad = hasOrd ? 7 : padX;
  const w = Math.ceil(leftPad + (hasOrd ? badgeW + ordGap : 0) + textWidth + padX);
  const h = Math.ceil(fontSize + padY * 2);
  canvas.width = w;
  canvas.height = h;

  ctx.fillStyle = options.bg;
  const r = h / 2;
  ctx.beginPath();
  ctx.roundRect(1, 1, w - 2, h - 2, r);
  ctx.fill();

  if (options.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = hasOrd ? 2.6 : 2;
    ctx.stroke();
  }

  let textX = w / 2;
  if (hasOrd) {
    const bx = leftPad;
    const by = (h - badgeH) / 2;
    ctx.fillStyle = options.ordinalBg ?? options.border ?? '#d95f02';
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, badgeH / 2);
    ctx.fill();

    ctx.font = ordFont;
    ctx.fillStyle = options.ordinalColor ?? '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ordText, bx + badgeW / 2, h / 2 + 0.5);

    textX = leftPad + badgeW + ordGap + textWidth / 2;
  }

  ctx.font = font;
  ctx.fillStyle = options.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textX, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  const scale = options.scale ?? 0.36;
  sprite.scale.set(w * scale * 0.65, h * scale * 0.65, 1);
  return sprite;
}

function supportsWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

export class Graph3D {
  private el: HTMLElement;
  private model: GraphModel;
  private cb: Graph3DCallbacks;
  private graph: ForceGraph3DInstance<GraphNode, GraphEdge> | null = null;
  private nodes: GraphNode[] = [];
  private nodeMap = new Map<string, GraphNode>();
  private links: GraphEdge[] = [];
  private clusterSprites = new Map<string, THREE.Sprite>();
  private shellEl!: HTMLElement;
  private canvasHost!: HTMLElement;
  private previewEl!: HTMLElement;
  private outlineEl!: HTMLElement;
  private pathRailEl!: HTMLElement;
  private pathSelect!: HTMLSelectElement;
  private pathLegendLine!: HTMLElement;
  private linkMaterials = new Map<GraphEdge, THREE.MeshLambertMaterial>();
  private pathOverlayGroup = new THREE.Group();
  private pathEdgeVisuals: PathEdgeVisual[] = [];
  private sharedPathTime = { value: 0 };
  private dotRafId: number | null = null;
  private lastDotTs: number | null = null;

  private activeCategory: string | null = null;
  private activePathId: string | null = null;
  private activePathSet = new Set<string>();
  private activePathOrdinals = new Map<string, number>();
  private selectedNodeId: string | null = null;
  private hoveredNodeId: string | null = null;
  private outlineOpen = false;
  private initialized = false;
  private visible = false;
  private webglFailed = false;
  private lodTimer: number | null = null;
  private offTheme: (() => void) | null = null;
  private offResize: (() => void) | null = null;

  constructor(container: HTMLElement, model: GraphModel, cb: Graph3DCallbacks) {
    this.el = container;
    this.model = model;
    this.cb = cb;
    this.renderShell();
  }

  public setVisible(isVisible: boolean): void {
    this.visible = isVisible;
    if (isVisible) {
      if (!this.initialized) {
        this.initScene();
      } else if (this.graph) {
        this.resizeGraph();
        this.graph.resumeAnimation();
        this.updateVisualStyles();
      }
      this.startLodLoop();
      this.syncDotAnim();
    } else {
      this.stopLodLoop();
      this.stopDotAnim();
      this.graph?.pauseAnimation();
    }
  }

  public focusCategory(catId: string | null): void {
    this.activeCategory = catId;
    this.syncCategoryPills();
    if (!this.initialized && this.visible) this.initScene();
    this.updateVisualStyles();
    if (!this.graph) return;

    const dur = prefersReducedMotion() ? 0 : 900;
    if (!catId) {
      this.graph.cameraPosition({ x: 0, y: 120, z: 680 }, { x: 0, y: 0, z: 0 }, dur);
      return;
    }
    const cat = this.model.categoryMap.get(catId);
    if (!cat) return;
    const [ax, ay, az] = cat.anchor;
    const members = this.nodes.filter((n) => n.category.id === catId);
    const cx = members.reduce((s, n) => s + (n.x ?? ax), 0) / Math.max(1, members.length);
    const cy = members.reduce((s, n) => s + (n.y ?? ay), 0) / Math.max(1, members.length);
    const cz = members.reduce((s, n) => s + (n.z ?? az), 0) / Math.max(1, members.length);
    const len = Math.hypot(cx, cy, cz) || 1;
    const dist = 250;
    this.graph.cameraPosition(
      { x: cx + (cx / len) * dist, y: cy + 55, z: cz + (cz / len) * dist },
      { x: cx, y: cy, z: cz },
      dur,
    );
  }

  public highlightPath(pathId: string | null, shouldZoom = true, notifyUrl = false): void {
    const validPath = pathId ? this.model.paths.find((p) => p.id === pathId) : undefined;
    this.activePathId = validPath?.id ?? null;
    this.activePathSet.clear();
    this.activePathOrdinals.clear();
    if (this.pathSelect) this.pathSelect.value = this.activePathId ?? '';

    if (validPath) {
      validPath.topics.forEach((slug, idx) => {
        this.activePathSet.add(slug);
        this.activePathOrdinals.set(slug, idx + 1);
      });
    }

    this.syncPathLegend();
    this.renderPathRail();
    this.renderOutline();
    if (this.selectedNodeId) {
      this.renderPreviewCard(this.selectedNodeId);
    }
    this.rebuildNodeLabels();
    this.rebuildActivePathMeshes();
    this.updateVisualStyles();
    this.syncDotAnim();

    if (notifyUrl) {
      this.cb.onPathChange?.(this.activePathId);
    }

    if (shouldZoom && this.activePathId && this.graph) {
      const dur = prefersReducedMotion() ? 0 : 900;
      this.graph.zoomToFit(dur, 90, (n) => this.activePathSet.has(n.id));
    }
  }

  public focusNode(slug: string): void {
    const topic = this.model.topicMap.get(slug);
    if (!topic) return;
    this.activeCategory = null;
    this.syncCategoryPills();
    this.selectedNodeId = slug;
    this.renderPreviewCard(slug);
    this.renderPathRail();
    this.updateVisualStyles();

    const node = this.nodeMap.get(slug);
    if (node && this.graph) {
      const nx = node.x ?? node.category.anchor[0];
      const ny = node.y ?? node.category.anchor[1];
      const nz = node.z ?? node.category.anchor[2];
      const len = Math.hypot(nx, ny, nz) || 1;
      const dur = prefersReducedMotion() ? 0 : 850;
      this.graph.cameraPosition(
        { x: nx + (nx / len) * 165, y: ny + 40, z: nz + (nz / len) * 165 },
        { x: nx, y: ny, z: nz },
        dur,
      );
    }
  }

  public destroy(): void {
    this.stopLodLoop();
    this.stopDotAnim();
    this.offTheme?.();
    this.offResize?.();
    this.clearActivePathMeshes();
    this.graph?.scene().remove(this.pathOverlayGroup);
    for (const mat of this.linkMaterials.values()) {
      mat.dispose();
    }
    this.linkMaterials.clear();
    this.graph?._destructor();
    this.graph = null;
  }

  private getActivePath(): LearningPath | undefined {
    if (!this.activePathId) return undefined;
    return this.model.paths.find((p) => p.id === this.activePathId);
  }

  private getActivePathColor(): string {
    return pathColor(this.getActivePath(), isDarkTheme());
  }

  private renderShell(): void {
    const catPills = this.model.categories
      .map(
        (c) => `
          <button
            type="button"
            class="graph-cat-pill"
            data-cat="${escapeHtml(c.id)}"
            style="--cat-color: ${isDarkTheme() ? c.colorDark : c.colorLight};"
            aria-pressed="false"
          >
            <span class="cat-dot" aria-hidden="true"></span>
            ${escapeHtml(c.shortTitle)}
          </button>
        `,
      )
      .join('');

    const pathOptions = [
      `<option value="">No path trail</option>`,
      ...this.model.paths.map(
        (p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`,
      ),
    ].join('');

    this.el.innerHTML = `
      <div class="graph-shell" id="graph-shell">
        <div class="graph-canvas-host" id="graph-canvas-host" aria-label="Interactive 3D knowledge network of probability, statistics, ML, and data science topics"></div>

        <div class="graph-hud-top">
          <div class="graph-panel graph-categories" role="group" aria-label="Filter and fly to domain cluster">
            <button type="button" class="graph-cat-pill" data-cat="" aria-pressed="true" style="--cat-color: var(--accent);">
              All
            </button>
            ${catPills}
          </div>

          <div class="graph-panel graph-controls-right">
            <label for="graph-path-select" class="sr-only">Highlight sequential path</label>
            <select id="graph-path-select" class="graph-select" title="Highlight a sequential learning path as a directed 3D trail">
              ${pathOptions}
            </select>
            <button type="button" class="pill" id="graph-outline-btn" aria-pressed="false">2D Outline</button>
            <button type="button" class="pill" id="graph-reset-btn" aria-label="Reset camera view">Reset</button>
          </div>
        </div>

        <aside class="graph-outline-drawer" id="graph-outline-drawer" hidden aria-label="2D list outline of all curriculum topics"></aside>
        <aside class="graph-preview-card" id="graph-preview-card" hidden aria-label="Selected topic details"></aside>
        <aside class="graph-path-rail" id="graph-path-rail" hidden aria-label="Active learning path step navigator"></aside>

        <div class="graph-hud-bottom">
          <div class="graph-panel graph-legend">
            <span class="edge-key"><span class="status-dot is-live" style="--cat-color:var(--c-teal);"></span>Live essay</span>
            <span class="edge-key"><span class="status-dot is-planned"></span>Planned stub</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--subtle);"></span>Prereq / Unlocks</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-purple);"></span>Bridge / Dual</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-teal);"></span>Generalizes</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-crimson);"></span>Breaks When</span>
            <span class="edge-key"><span class="edge-line edge-line-dotted" id="graph-path-legend-line" style="border-top-color:var(--c-amber);"></span>Path Trail &rarr;</span>
          </div>
          <div class="graph-panel" style="font-size:0.72rem;color:var(--muted);">
            Drag to orbit &middot; Scroll to zoom &middot; Click node to inspect
          </div>
        </div>
      </div>
    `;

    this.shellEl = this.el.querySelector('#graph-shell')!;
    this.canvasHost = this.el.querySelector('#graph-canvas-host')!;
    this.previewEl = this.el.querySelector('#graph-preview-card')!;
    this.outlineEl = this.el.querySelector('#graph-outline-drawer')!;
    this.pathRailEl = this.el.querySelector('#graph-path-rail')!;
    this.pathSelect = this.el.querySelector('#graph-path-select')!;
    this.pathLegendLine = this.el.querySelector('#graph-path-legend-line')!;

    this.renderOutline();
    this.syncPathLegend();

    this.el.querySelectorAll<HTMLButtonElement>('.graph-cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat || null;
        this.focusCategory(cat);
      });
    });

    this.pathSelect.addEventListener('change', () => {
      this.highlightPath(this.pathSelect.value || null, true, true);
    });

    this.el.querySelector('#graph-reset-btn')?.addEventListener('click', () => {
      this.selectedNodeId = null;
      this.previewEl.hidden = true;
      this.renderPathRail();
      this.focusCategory(null);
    });

    const outlineBtn = this.el.querySelector<HTMLButtonElement>('#graph-outline-btn')!;
    outlineBtn.addEventListener('click', () => {
      this.outlineOpen = !this.outlineOpen;
      this.outlineEl.hidden = !this.outlineOpen;
      outlineBtn.setAttribute('aria-pressed', this.outlineOpen ? 'true' : 'false');
    });
  }

  private syncPathLegend(): void {
    if (!this.pathLegendLine) return;
    this.pathLegendLine.style.borderTopColor = this.getActivePathColor();
  }

  private renderPathRail(): void {
    const path = this.getActivePath();
    if (!path) {
      this.pathRailEl.hidden = true;
      this.shellEl.classList.remove('has-path-rail');
      this.pathRailEl.innerHTML = '';
      return;
    }

    const dark = isDarkTheme();
    const col = pathColor(path, dark);
    const currentIdx = this.selectedNodeId ? path.topics.indexOf(this.selectedNodeId) : -1;
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : -1;
    const nextIdx = currentIdx >= 0 ? (currentIdx < path.topics.length - 1 ? currentIdx + 1 : -1) : 0;

    const stepsHtml = path.topics
      .map((slug, idx) => {
        const topic = this.model.topicMap.get(slug);
        if (!topic) return '';
        const isCurrent = idx === currentIdx;
        const isLive = topic.status === 'live';
        return `
          <button
            type="button"
            class="path-rail-step ${isCurrent ? 'is-current' : ''} ${isLive ? 'is-live' : 'is-planned'}"
            data-rail-slug="${escapeHtml(slug)}"
            aria-current="${isCurrent ? 'step' : 'false'}"
            title="${escapeHtml(topic.title)}"
          >
            <span class="path-rail-ord">${idx + 1}</span>
            <span class="path-rail-title">${escapeHtml(topic.shortTitle ?? topic.title)}</span>
          </button>
        `;
      })
      .join('<span class="path-rail-arrow" aria-hidden="true">&rarr;</span>');

    this.pathRailEl.style.setProperty('--path-color', col);
    this.pathRailEl.innerHTML = `
      <div class="path-rail-head">
        <span class="path-rail-name">
          <span class="path-dot" style="background:${col};"></span>
          <strong>${escapeHtml(path.title)}</strong>
          <span class="path-rail-meta">${currentIdx >= 0 ? `Step ${currentIdx + 1} of ${path.topics.length}` : `${path.topics.length} steps`}</span>
        </span>
        <div class="path-rail-nav">
          <button type="button" class="pill path-rail-btn" id="rail-prev" ${prevIdx < 0 ? 'disabled' : ''}>&larr; Prev</button>
          <button type="button" class="pill path-rail-btn" id="rail-next" ${nextIdx < 0 ? 'disabled' : ''}>Next &rarr;</button>
          <button type="button" class="graph-preview-close" id="rail-clear" aria-label="Clear learning path trail">&times;</button>
        </div>
      </div>
      <div class="path-rail-steps" role="navigation" aria-label="Steps in ${escapeHtml(path.title)}">
        ${stepsHtml}
      </div>
    `;
    this.pathRailEl.hidden = false;
    this.shellEl.classList.add('has-path-rail');

    this.pathRailEl.querySelector('#rail-prev')?.addEventListener('click', () => {
      if (prevIdx >= 0) this.focusNode(path.topics[prevIdx]);
    });
    this.pathRailEl.querySelector('#rail-next')?.addEventListener('click', () => {
      if (nextIdx >= 0) this.focusNode(path.topics[nextIdx]);
    });
    this.pathRailEl.querySelector('#rail-clear')?.addEventListener('click', () => {
      this.highlightPath(null, false, true);
    });
    this.pathRailEl.querySelectorAll<HTMLButtonElement>('[data-rail-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.railSlug;
        if (slug) this.focusNode(slug);
      });
    });

    if (currentIdx >= 0) {
      const currentBtn = this.pathRailEl.querySelector<HTMLElement>('.path-rail-step.is-current');
      currentBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }

  private renderOutline(): void {
    const dark = isDarkTheme();
    const activePath = this.getActivePath();
    const pCol = pathColor(activePath, dark);
    const groups = this.model.categories
      .map((cat) => {
        const items = this.model.topics
          .filter((t) => t.category === cat.id)
          .sort((a, b) => (a.status === b.status ? a.title.localeCompare(b.title) : a.status === 'live' ? -1 : 1));
        const col = dark ? cat.colorDark : cat.colorLight;
        const rows = items
          .map((t) => {
            const ord = this.activePathOrdinals.get(t.id);
            return `
              <li>
                <button type="button" class="graph-outline-btn" data-outline-slug="${escapeHtml(t.id)}">
                  <span style="display:inline-flex;align-items:center;gap:0.42rem;min-width:0;">
                    <span class="status-dot ${t.status === 'live' ? 'is-live' : 'is-planned'}" style="--cat-color:${col};"></span>
                    ${ord !== undefined ? `<span class="outline-ord" style="background:${pCol};">${ord}</span>` : ''}
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.title)}</span>
                  </span>
                  <span style="font-family:var(--font-mono);font-size:0.68rem;color:var(--subtle);flex-shrink:0;">${t.status === 'live' ? 'live' : 'stub'}</span>
                </button>
              </li>
            `;
          })
          .join('');
        return `
          <div class="graph-outline-group">
            <h4>
              <span class="cat-dot" style="--cat-color:${col};"></span>
              ${escapeHtml(cat.title)}
            </h4>
            <ul class="graph-outline-list">${rows}</ul>
          </div>
        `;
      })
      .join('');

    this.outlineEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem;">
        <strong style="font-size:0.84rem;">Curriculum Outline (${this.model.topics.length})</strong>
        <button type="button" class="graph-preview-close" id="outline-close-btn" aria-label="Close outline">&times;</button>
      </div>
      ${groups}
    `;

    this.outlineEl.querySelector('#outline-close-btn')?.addEventListener('click', () => {
      this.outlineOpen = false;
      this.outlineEl.hidden = true;
      this.el.querySelector('#graph-outline-btn')?.setAttribute('aria-pressed', 'false');
    });

    this.outlineEl.querySelectorAll<HTMLButtonElement>('[data-outline-slug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slug = btn.dataset.outlineSlug;
        if (!slug) return;
        if (this.webglFailed) {
          this.cb.onOpenTopic(slug, this.activePathId ?? undefined);
        } else {
          this.focusNode(slug);
        }
      });
    });
  }

  private syncCategoryPills(): void {
    const dark = isDarkTheme();
    this.el.querySelectorAll<HTMLButtonElement>('.graph-cat-pill').forEach((btn) => {
      const catId = btn.dataset.cat || null;
      btn.setAttribute('aria-pressed', catId === this.activeCategory ? 'true' : 'false');
      if (catId) {
        const cat = this.model.categoryMap.get(catId);
        if (cat) btn.style.setProperty('--cat-color', dark ? cat.colorDark : cat.colorLight);
      }
    });
  }

  private initScene(): void {
    this.initialized = true;
    if (!supportsWebGL()) {
      this.showWebGLFallback();
      return;
    }

    const rng = createSeededRng(2026);
    this.nodes = this.model.topics.map((topic) => {
      const category = this.model.categoryMap.get(topic.category) ?? this.model.categories[0];
      const [ax, ay, az] = category.anchor;
      return {
        id: topic.id,
        topic,
        category,
        x: ax + (rng() - 0.5) * 90,
        y: ay + (rng() - 0.5) * 90,
        z: az + (rng() - 0.5) * 90,
      };
    });
    this.nodeMap = new Map(this.nodes.map((n) => [n.id, n]));
    this.links = this.model.links.map((l) => ({
      source: l.source,
      target: l.target,
      type: l.type,
      label: l.label,
    }));

    try {
      const T = getThemeColors();
      const bgHex = rgba(T.bg, 1);

      this.graph = new ForceGraph3D(this.canvasHost, {
        controlType: 'orbit',
        rendererConfig: { antialias: true, alpha: false },
      }) as unknown as ForceGraph3DInstance<GraphNode, GraphEdge>;

      // Configure ALL three-forcegraph link props ONCE so hover/click/LOD never
      // clear state.linkDataMapper or recreate hidden meshes after cooldown.
      this.graph
        .backgroundColor(isDarkTheme() ? '#12151c' : '#faf9f5')
        .showNavInfo(false)
        .nodeLabel((node) => {
          const ord = this.activePathOrdinals.get(node.id);
          const activePath = this.getActivePath();
          const prefix = ord !== undefined && activePath ? `#${ord} in ${activePath.shortTitle} · ` : '';
          return `${prefix}${node.topic.title} — ${node.topic.metaphor}`;
        })
        .nodeThreeObject((node) => this.buildNodeObject(node))
        .linkVisibility(true)
        .linkResolution(6)
        .linkCurvature(0)
        .linkWidth(0.75)
        .linkOpacity(1)
        .linkMaterial((link) => this.getRegularLinkMaterial(link))
        .linkLabel((link) => link.label ?? '')
        .linkDirectionalArrowLength(0)
        .linkDirectionalParticles(0)
        .onEngineTick(() => this.updateActivePathMeshes())
        .onNodeDrag(() => this.updateActivePathMeshes())
        .onNodeDragEnd(() => this.updateActivePathMeshes())
        .onNodeClick((node) => this.focusNode(node.id))
        .onNodeHover((node) => {
          this.hoveredNodeId = node?.id ?? null;
          this.updateVisualStyles();
        })
        .onBackgroundClick(() => {
          if (this.selectedNodeId) {
            this.selectedNodeId = null;
            this.previewEl.hidden = true;
            this.renderPathRail();
            this.updateVisualStyles();
          }
        });

      // Soft 3D cluster anchor force keeping 8 domains distinct
      this.graph.d3Force('cluster', ((alpha: number) => {
        const strength = 0.16 * alpha;
        for (const node of this.nodes) {
          const [ax, ay, az] = node.category.anchor;
          node.vx = (node.vx ?? 0) + (ax - (node.x ?? ax)) * strength;
          node.vy = (node.vy ?? 0) + (ay - (node.y ?? ay)) * strength;
          node.vz = (node.vz ?? 0) + (az - (node.z ?? az)) * strength;
        }
      }) as unknown as never);

      const charge = this.graph.d3Force('charge') as unknown as { strength?: (n: number) => void } | undefined;
      charge?.strength?.(-120);

      const linkForce = this.graph.d3Force('link') as unknown as
        | {
            distance?: (fn: (l: GraphEdge) => number) => void;
            strength?: (fn: (l: GraphEdge) => number) => void;
          }
        | undefined;
      linkForce?.distance?.((l: GraphEdge) => {
        const s = this.nodeMap.get(endpointId(l.source));
        const t = this.nodeMap.get(endpointId(l.target));
        return s && t && s.category.id === t.category.id ? 48 : 115;
      });
      linkForce?.strength?.(() => 0.45);

      this.graph.graphData({ nodes: this.nodes, links: this.links });

      const scene = this.graph.scene();
      scene.fog = new THREE.Fog(isDarkTheme() ? 0x12151c : 0xfaf9f5, 580, 1480);
      this.pathOverlayGroup.name = 'learning-path-overlay';
      scene.add(this.pathOverlayGroup);

      this.buildClusterLabels();

      this.graph.lights([
        new THREE.AmbientLight(0xffffff, isDarkTheme() ? 0.9 : 1.05),
        new THREE.DirectionalLight(0xffffff, 0.7),
      ]);

      this.resizeGraph();
      this.graph.cameraPosition({ x: 0, y: 120, z: 680 }, { x: 0, y: 0, z: 0 }, 0);
      if (bgHex) this.updateVisualStyles();

      if (this.activeCategory) this.focusCategory(this.activeCategory);
      if (this.activePathId) this.highlightPath(this.activePathId, !this.selectedNodeId && !this.activeCategory);
      if (this.selectedNodeId) this.focusNode(this.selectedNodeId);

      this.offTheme = onThemeChange(() => {
        this.syncCategoryPills();
        this.syncPathLegend();
        this.renderOutline();
        this.renderPathRail();
        if (this.selectedNodeId) this.renderPreviewCard(this.selectedNodeId);
        this.rebuildThemeMaterials();
        this.updateVisualStyles();
      });

      this.offResize = observeResize([this.canvasHost], () => {
        if (this.visible) this.resizeGraph();
      });
    } catch (err) {
      console.warn('3D Graph WebGL initialization failed, falling back to 2D outline.', err);
      this.showWebGLFallback();
    }
  }

  private showWebGLFallback(): void {
    this.webglFailed = true;
    this.outlineOpen = true;
    this.outlineEl.hidden = false;
    this.el.querySelector('#graph-outline-btn')?.setAttribute('aria-pressed', 'true');
    this.canvasHost.innerHTML = `
      <div class="graph-fallback-msg">
        <h3>3D WebGL Unavailable</h3>
        <p>Your browser or device could not start a WebGL context, so the complete 2D Curriculum Outline is open on the left for full navigation across all ${this.model.topics.length} topics and ${this.model.categories.length} domains.</p>
      </div>
    `;
  }

  private resizeGraph(): void {
    if (!this.graph) return;
    const rect = this.canvasHost.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.graph.width(rect.width).height(rect.height);
    }
  }

  private createNodeLabelSprite(node: GraphNode): THREE.Sprite {
    const dark = isDarkTheme();
    const isLive = node.topic.status === 'live';
    const colHex = dark ? node.category.colorDark : node.category.colorLight;
    const ord = this.activePathOrdinals.get(node.id);
    const pCol = this.getActivePathColor();
    const radius = isLive ? 10 : node.topic.hub ? 7.8 : 5.6;

    const label = makeTextSprite(node.topic.shortTitle ?? node.topic.title, {
      color: dark ? '#e8ebf0' : '#1c1d21',
      bg: dark ? 'rgba(25, 30, 40, 0.90)' : 'rgba(250, 249, 245, 0.94)',
      border: ord !== undefined ? pCol : isLive ? colHex : undefined,
      fontSize: ord !== undefined || isLive ? 22 : 18,
      weight: ord !== undefined || isLive ? '700' : '500',
      scale: ord !== undefined ? 0.3 : isLive ? 0.28 : 0.24,
      ordinal: ord,
      ordinalBg: pCol,
      ordinalColor: dark ? '#0e131b' : '#ffffff',
    });
    label.position.set(0, radius + 9.5, 0);
    return label;
  }

  private buildNodeObject(node: GraphNode): THREE.Group {
    const group = new THREE.Group();
    const dark = isDarkTheme();
    const colHex = dark ? node.category.colorDark : node.category.colorLight;
    const color = new THREE.Color(colHex);
    const isLive = node.topic.status === 'live';
    const radius = isLive ? 10 : node.topic.hub ? 7.8 : 5.6;

    const coreGeo = isLive
      ? new THREE.SphereGeometry(radius, 24, 24)
      : new THREE.IcosahedronGeometry(radius, 1);

    const coreMat = isLive
      ? new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: dark ? 0.55 : 0.25,
          roughness: 0.28,
          metalness: 0.1,
          transparent: true,
          opacity: 0.96,
        })
      : new THREE.MeshBasicMaterial({
          color,
          wireframe: true,
          transparent: true,
          opacity: 0.48,
        });

    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    let halo: THREE.Mesh | undefined;
    if (isLive) {
      const haloGeo = new THREE.SphereGeometry(radius * 1.55, 20, 20);
      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: dark ? 0.22 : 0.16,
        depthWrite: false,
      });
      halo = new THREE.Mesh(haloGeo, haloMat);
      group.add(halo);
    }

    const label = this.createNodeLabelSprite(node);
    group.add(label);

    node.__group = group;
    node.__core = core;
    node.__halo = halo;
    node.__label = label;
    return group;
  }

  private rebuildNodeLabels(): void {
    for (const node of this.nodes) {
      if (!node.__group) continue;
      if (node.__label) {
        node.__group.remove(node.__label);
        node.__label.material.map?.dispose();
        node.__label.material.dispose();
      }
      const next = this.createNodeLabelSprite(node);
      node.__group.add(next);
      node.__label = next;
    }
  }

  private buildClusterLabels(): void {
    if (!this.graph) return;
    const scene = this.graph.scene();
    for (const old of this.clusterSprites.values()) {
      scene.remove(old);
      old.material.map?.dispose();
      old.material.dispose();
    }
    this.clusterSprites.clear();

    const dark = isDarkTheme();
    for (const cat of this.model.categories) {
      const colHex = dark ? cat.colorDark : cat.colorLight;
      const sprite = makeTextSprite(cat.shortTitle.toUpperCase(), {
        color: colHex,
        bg: dark ? 'rgba(18, 21, 28, 0.78)' : 'rgba(250, 249, 245, 0.84)',
        border: colHex,
        fontSize: 20,
        weight: '800',
        scale: 0.38,
      });
      sprite.position.set(cat.anchor[0], cat.anchor[1] + 54, cat.anchor[2]);
      scene.add(sprite);
      this.clusterSprites.set(cat.id, sprite);
    }
  }

  private rebuildThemeMaterials(): void {
    if (!this.graph) return;
    const dark = isDarkTheme();
    this.graph.backgroundColor(dark ? '#12151c' : '#faf9f5');
    this.graph.scene().fog = new THREE.Fog(dark ? 0x12151c : 0xfaf9f5, 580, 1480);
    this.buildClusterLabels();

    for (const node of this.nodes) {
      const colHex = dark ? node.category.colorDark : node.category.colorLight;
      const color = new THREE.Color(colHex);
      if (node.__core) {
        const mat = node.__core.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        mat.color.copy(color);
        if ('emissive' in mat) mat.emissive.copy(color);
      }
      if (node.__halo) {
        const mat = node.__halo.material as THREE.MeshBasicMaterial;
        mat.color.copy(color);
      }
    }
    this.rebuildNodeLabels();
    this.syncPathOverlayTheme();
    this.updateLinkMaterialsInPlace();
  }

  private getLinkStyle(link: GraphEdge): { hex: number; opacity: number } {
    const dark = isDarkTheme();
    const active = this.isEdgeActive(link);
    if (!active) {
      return {
        hex: dark ? 0x78849a : 0x827e74,
        opacity: (dark ? 0.11 : 0.13) * 0.88,
      };
    }
    switch (link.type) {
      case 'breaks_when':
        return {
          hex: dark ? 0xe86657 : 0xc0392b,
          opacity: (dark ? 0.78 : 0.65) * 0.88,
        };
      case 'bridge':
      case 'dual':
        return {
          hex: dark ? 0xa188dc : 0x6a51a3,
          opacity: (dark ? 0.72 : 0.55) * 0.88,
        };
      case 'generalizes':
      case 'special_case':
        return {
          hex: dark ? 0x34c39a : 0x1b9e77,
          opacity: (dark ? 0.72 : 0.55) * 0.88,
        };
      default:
        return {
          hex: dark ? 0xa6b0c0 : 0x585d68,
          opacity: (dark ? 0.42 : 0.36) * 0.88,
        };
    }
  }

  private isEdgeActive(link: GraphEdge): boolean {
    const a = endpointId(link.source);
    const b = endpointId(link.target);
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    if (focus && (a === focus || b === focus)) return true;
    if (this.activeCategory) {
      const na = this.nodeMap.get(a);
      const nb = this.nodeMap.get(b);
      return na?.category.id === this.activeCategory || nb?.category.id === this.activeCategory;
    }
    if (this.activePathId || focus) return false;
    return true;
  }

  private getRegularLinkMaterial(link: GraphEdge): THREE.MeshLambertMaterial {
    let mat = this.linkMaterials.get(link);
    const { hex, opacity } = this.getLinkStyle(link);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({
        color: new THREE.Color(hex),
        transparent: true,
        opacity,
        depthWrite: false,
      });
      this.linkMaterials.set(link, mat);
    } else {
      mat.color.setHex(hex);
      mat.opacity = opacity;
    }
    return mat;
  }

  private updateLinkMaterialsInPlace(): void {
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    for (const link of this.links) {
      const mat = this.linkMaterials.get(link);
      if (mat) {
        const { hex, opacity } = this.getLinkStyle(link);
        mat.color.setHex(hex);
        mat.opacity = opacity;
      }
      // Scale cylinder radius X/Y without rebuilding geometry or touching linkWidth
      const lineObj = link.__lineObj;
      if (lineObj && lineObj.type === 'Mesh') {
        const isFocused = Boolean(focus && (endpointId(link.source) === focus || endpointId(link.target) === focus));
        const scaleXY = isFocused ? 2.25 : 1;
        lineObj.scale.x = scaleXY;
        lineObj.scale.y = scaleXY;
      }
    }
  }

  private clearActivePathMeshes(): void {
    for (const v of this.pathEdgeVisuals) {
      this.pathOverlayGroup.remove(v.tube);
      this.pathOverlayGroup.remove(v.arrow);
      v.tube.geometry.dispose();
      v.arrow.geometry.dispose();
      v.mat.dispose();
      v.arrowMat.dispose();
    }
    this.pathEdgeVisuals = [];
  }

  private syncPathOverlayTheme(): void {
    if (this.pathEdgeVisuals.length === 0) return;
    const pCol = this.getActivePathColor();
    const baseAlpha = isDarkTheme() ? 0.22 : 0.18;
    for (const v of this.pathEdgeVisuals) {
      v.mat.uniforms.uColor.value.set(pCol);
      v.mat.uniforms.uBaseAlpha.value = baseAlpha;
      v.arrowMat.color.set(pCol);
    }
  }

  private rebuildActivePathMeshes(): void {
    this.clearActivePathMeshes();
    if (!this.graph) return;
    const activePath = this.getActivePath();
    if (!activePath) return;

    const colorHex = this.getActivePathColor();
    const baseAlpha = isDarkTheme() ? 0.22 : 0.18;
    const arrowLen = 10;

    for (let i = 0; i < activePath.topics.length - 1; i++) {
      const from = this.nodeMap.get(activePath.topics[i]);
      const to = this.nodeMap.get(activePath.topics[i + 1]);
      if (!from || !to) continue;

      const curve = buildPathCurve(from, to);
      const len = Math.max(10, curve.getLength());
      const tubeGeo = new THREE.TubeGeometry(curve, 30, 1.4, 8, false);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(colorHex) },
          uTime: this.sharedPathTime,
          uLength: { value: len },
          uBaseAlpha: { value: baseAlpha },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uTime;
          uniform float uLength;
          uniform float uBaseAlpha;
          varying vec2 vUv;
          void main() {
            float dist = vUv.x * uLength;
            float period = 10.5;
            float phase = fract(dist / period - uTime * 1.15);
            float dotMask = smoothstep(0.10, 0.24, phase) * (1.0 - smoothstep(0.60, 0.74, phase));
            float alpha = mix(uBaseAlpha, 0.96, dotMask);
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });
      const tube = new THREE.Mesh(tubeGeo, mat);
      tube.renderOrder = 12;

      const arrowGeo = new THREE.ConeGeometry(arrowLen * 0.25, arrowLen, 8);
      arrowGeo.translate(0, arrowLen / 2, 0);
      arrowGeo.rotateX(Math.PI / 2);
      const arrowMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity: 0.96,
      });
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.renderOrder = 13;
      positionArrowOnCurve(arrow, curve, len, from, to);

      this.pathOverlayGroup.add(tube);
      this.pathOverlayGroup.add(arrow);
      const lastSig = `${(from.x ?? 0).toFixed(2)},${(from.y ?? 0).toFixed(2)},${(from.z ?? 0).toFixed(2)}|${(to.x ?? 0).toFixed(2)},${(to.y ?? 0).toFixed(2)},${(to.z ?? 0).toFixed(2)}`;
      this.pathEdgeVisuals.push({ from, to, tube, arrow, mat, arrowMat, lastSig });
    }
  }

  private updateActivePathMeshes(): void {
    if (this.pathEdgeVisuals.length === 0) return;
    for (const v of this.pathEdgeVisuals) {
      const sig = `${(v.from.x ?? 0).toFixed(2)},${(v.from.y ?? 0).toFixed(2)},${(v.from.z ?? 0).toFixed(2)}|${(v.to.x ?? 0).toFixed(2)},${(v.to.y ?? 0).toFixed(2)},${(v.to.z ?? 0).toFixed(2)}`;
      if (sig === v.lastSig) continue;
      v.lastSig = sig;
      const curve = buildPathCurve(v.from, v.to);
      const len = Math.max(10, curve.getLength());
      const nextGeo = new THREE.TubeGeometry(curve, 30, 1.4, 8, false);
      v.tube.geometry.dispose();
      v.tube.geometry = nextGeo;
      v.mat.uniforms.uLength.value = len;
      positionArrowOnCurve(v.arrow, curve, len, v.from, v.to);
    }
  }

  private updateVisualStyles(): void {
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    const focusNeighbors = focus ? this.model.neighbors.get(focus) : undefined;
    const camPos = this.graph?.cameraPosition() ?? { x: 0, y: 120, z: 680 };
    const camDist = Math.hypot(camPos.x, camPos.y, camPos.z);
    const zoomedOut = camDist > 560;

    for (const node of this.nodes) {
      const isLive = node.topic.status === 'live';
      const inFocus = !focus || node.id === focus || Boolean(focusNeighbors?.has(node.id));
      const inCat = !this.activeCategory || node.category.id === this.activeCategory;
      const inPath = !this.activePathId || this.activePathSet.has(node.id);
      const emphasized = inFocus && inCat && inPath;

      if (node.__core) {
        const mat = node.__core.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        mat.opacity = emphasized ? (isLive ? 0.98 : 0.68) : isLive ? 0.22 : 0.11;
      }
      if (node.__halo) {
        const mat = node.__halo.material as THREE.MeshBasicMaterial;
        const pathBoost = this.activePathId && this.activePathSet.has(node.id);
        mat.opacity = emphasized ? (pathBoost ? 0.42 : isDarkTheme() ? 0.24 : 0.18) : 0.04;
      }
      if (node.__label) {
        const onActivePath = this.activePathId !== null && this.activePathSet.has(node.id);
        const showLabel =
          node.id === focus ||
          onActivePath ||
          (this.activeCategory !== null && node.category.id === this.activeCategory) ||
          (this.activePathId === null && isLive) ||
          (this.activePathId === null && !zoomedOut && emphasized) ||
          (this.activePathId === null && zoomedOut && Boolean(node.topic.hub) && emphasized);
        node.__label.visible = showLabel;
        node.__label.material.opacity = onActivePath || emphasized ? 0.98 : 0.22;
      }
    }

    for (const [catId, sprite] of this.clusterSprites.entries()) {
      const cat = this.model.categoryMap.get(catId);
      const distToCam = cat
        ? Math.hypot(
            camPos.x - cat.anchor[0],
            camPos.y - (cat.anchor[1] + 54),
            camPos.z - cat.anchor[2],
          )
        : 600;
      const dim =
        (this.activeCategory !== null && this.activeCategory !== catId) ||
        this.selectedNodeId !== null ||
        distToCam < 210;
      sprite.material.opacity = dim ? 0.14 : 0.88;
      const scaleFactor = Math.max(0.55, Math.min(1.0, distToCam / 620));
      const img = sprite.material.map?.image as HTMLCanvasElement | undefined;
      if (img) {
        sprite.scale.set(img.width * 0.38 * 0.65 * scaleFactor, img.height * 0.38 * 0.65 * scaleFactor, 1);
      }
    }

    this.updateLinkMaterialsInPlace();
    this.syncPathOverlayTheme();
  }

  private renderPreviewCard(slug: string): void {
    const topic = this.model.topicMap.get(slug);
    if (!topic) {
      this.previewEl.hidden = true;
      return;
    }
    const dark = isDarkTheme();
    const cat = this.model.categoryMap.get(topic.category);
    const col = cat ? (dark ? cat.colorDark : cat.colorLight) : 'var(--accent)';
    const isLive = topic.status === 'live';

    const memberships = this.model.topicPaths.get(slug) ?? [];
    const pathChipsHtml = memberships
      .map((m) => {
        const mc = pathColor(m.path, dark);
        const isActive = m.path.id === this.activePathId;
        return `
          <button
            type="button"
            class="graph-path-chip ${isActive ? 'is-active' : ''}"
            style="--path-color: ${mc};"
            data-switch-path="${escapeHtml(m.path.id)}"
            aria-pressed="${isActive ? 'true' : 'false'}"
          >
            <span class="path-dot" style="background:${mc};"></span>
            <span>${escapeHtml(m.path.shortTitle)} &middot; #${m.ordinal}/${m.total}</span>
          </button>
        `;
      })
      .join('');

    const rels = this.model.relations.get(slug) ?? [];
    const prereqs = rels.filter(
      (r) => (r.type === 'prereq' && r.direction === 'outgoing') || (r.type === 'unlocks' && r.direction === 'incoming'),
    );
    const unlocks = rels.filter(
      (r) => (r.type === 'unlocks' && r.direction === 'outgoing') || (r.type === 'prereq' && r.direction === 'incoming'),
    );
    const bridges = rels.filter((r) => r.type === 'bridge' || r.type === 'dual' || r.type === 'breaks_when');

    const chipList = (arr: typeof rels) => {
      const uniq = new Map<string, (typeof rels)[0]>();
      for (const r of arr) if (!uniq.has(r.topic.id)) uniq.set(r.topic.id, r);
      return [...uniq.values()]
        .slice(0, 4)
        .map(
          (r) =>
            `<button type="button" class="graph-mini-chip" data-jump="${escapeHtml(r.topic.id)}">${escapeHtml(r.topic.shortTitle ?? r.topic.title)}</button>`,
        )
        .join('');
    };

    this.previewEl.style.setProperty('--cat-color', col);
    this.previewEl.innerHTML = `
      <div class="graph-preview-head">
        <div>
          <span class="cat-chip" style="margin-bottom:0.15rem;">
            <span class="cat-dot"></span>
            ${escapeHtml(cat?.title ?? '')} &middot;
            <span class="badge ${isLive ? 'badge-live' : 'badge-planned'}">${isLive ? 'Live' : 'Stub'}</span>
          </span>
          <h3>${escapeHtml(topic.title)}</h3>
        </div>
        <button type="button" class="graph-preview-close" id="preview-close-btn" aria-label="Close topic preview">&times;</button>
      </div>
      <div class="graph-preview-metaphor">Metaphor: ${renderTextWithMath(topic.metaphor)}</div>
      <p class="graph-preview-summary">${renderTextWithMath(topic.summary)}</p>
      <div class="graph-preview-links">
        ${memberships.length ? `<div><strong>In Learning Paths</strong><div class="graph-chip-row">${pathChipsHtml}</div></div>` : ''}
        ${prereqs.length ? `<div><strong>Prerequisites</strong><div class="graph-chip-row">${chipList(prereqs)}</div></div>` : ''}
        ${unlocks.length ? `<div><strong>Unlocks</strong><div class="graph-chip-row">${chipList(unlocks)}</div></div>` : ''}
        ${bridges.length ? `<div><strong>Bridges &amp; Caveats</strong><div class="graph-chip-row">${chipList(bridges)}</div></div>` : ''}
      </div>
      <div style="display:flex;gap:0.45rem;align-items:center;">
        <button type="button" class="btn-primary" id="preview-open-lesson" style="flex:1;justify-content:center;">
          ${isLive ? 'Open Lesson &rarr;' : 'Open Stub &rarr;'}
        </button>
        <button type="button" class="btn-secondary" id="preview-focus-cat">Cluster</button>
      </div>
    `;
    this.previewEl.hidden = false;

    this.previewEl.querySelector('#preview-close-btn')?.addEventListener('click', () => {
      this.selectedNodeId = null;
      this.previewEl.hidden = true;
      this.renderPathRail();
      this.updateVisualStyles();
    });
    this.previewEl.querySelector('#preview-open-lesson')?.addEventListener('click', () => {
      this.cb.onOpenTopic(slug, this.activePathId ?? undefined);
    });
    this.previewEl.querySelector('#preview-focus-cat')?.addEventListener('click', () => {
      this.focusCategory(topic.category);
    });
    this.previewEl.querySelectorAll<HTMLButtonElement>('[data-switch-path]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPathId = btn.dataset.switchPath || null;
        this.highlightPath(nextPathId, false, true);
      });
    });
    this.previewEl.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.jump;
        if (target) this.focusNode(target);
      });
    });
  }

  private startLodLoop(): void {
    if (this.lodTimer !== null) return;
    this.lodTimer = window.setInterval(() => {
      if (this.visible && this.graph) {
        this.updateVisualStyles();
      }
    }, 320);
  }

  private stopLodLoop(): void {
    if (this.lodTimer !== null) {
      window.clearInterval(this.lodTimer);
      this.lodTimer = null;
    }
  }

  private syncDotAnim(): void {
    if (this.visible && this.activePathId !== null && !prefersReducedMotion()) {
      this.startDotAnim();
    } else {
      this.stopDotAnim();
    }
  }

  private startDotAnim(): void {
    if (this.dotRafId !== null) return;
    this.lastDotTs = null;
    const tick = (ts: number) => {
      if (!this.visible || !this.activePathId || prefersReducedMotion()) {
        this.stopDotAnim();
        return;
      }
      if (this.lastDotTs === null) this.lastDotTs = ts;
      const dt = Math.min(0.05, (ts - this.lastDotTs) / 1000);
      this.lastDotTs = ts;
      this.sharedPathTime.value += dt;
      this.dotRafId = requestAnimationFrame(tick);
    };
    this.dotRafId = requestAnimationFrame(tick);
  }

  private stopDotAnim(): void {
    if (this.dotRafId !== null) {
      cancelAnimationFrame(this.dotRafId);
      this.dotRafId = null;
      this.lastDotTs = null;
    }
  }
}
