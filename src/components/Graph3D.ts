import ForceGraph3D, { type ForceGraph3DInstance, type LinkObject, type NodeObject } from '3d-force-graph';
import * as THREE from 'three';
import { getThemeColors, observeResize, rgba } from '../lib/canvas';
import { createSeededRng } from '../lib/math';
import { isDarkTheme, onThemeChange, prefersReducedMotion } from '../lib/theme';
import type { CategoryDef, EdgeType, GraphModel, TopicMeta } from '../lib/types';

export interface Graph3DCallbacks {
  onOpenTopic: (slug: string, pathId?: string) => void;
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
  __labelKey?: string;
}

interface GraphEdge extends LinkObject<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  type: EdgeType;
  label?: string;
  isPathTrail?: boolean;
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

function makeTextSprite(
  text: string,
  options: {
    color: string;
    bg: string;
    border?: string;
    fontSize?: number;
    weight?: string;
    scale?: number;
  },
): THREE.Sprite {
  const fontSize = options.fontSize ?? 26;
  const weight = options.weight ?? '600';
  const padX = 16;
  const padY = 9;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = `${weight} ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const w = Math.ceil(metrics.width + padX * 2);
  const h = Math.ceil(fontSize + padY * 2);
  canvas.width = w;
  canvas.height = h;

  ctx.font = font;
  ctx.fillStyle = options.bg;
  const r = h / 2;
  ctx.beginPath();
  ctx.roundRect(1, 1, w - 2, h - 2, r);
  ctx.fill();

  if (options.border) {
    ctx.strokeStyle = options.border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = options.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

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
  private canvasHost!: HTMLElement;
  private previewEl!: HTMLElement;
  private outlineEl!: HTMLElement;
  private pathSelect!: HTMLSelectElement;

  private activeCategory: string | null = null;
  private activePathId: string | null = null;
  private activePathSet = new Set<string>();
  private activePathEdgeSet = new Set<string>();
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
    } else {
      this.stopLodLoop();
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
    // Compute centroid of cluster nodes if simulated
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

  public highlightPath(pathId: string | null): void {
    this.activePathId = pathId;
    this.activePathSet.clear();
    this.activePathEdgeSet.clear();
    if (this.pathSelect) this.pathSelect.value = pathId ?? '';

    if (pathId) {
      const path = this.model.paths.find((p) => p.id === pathId);
      if (path) {
        for (const slug of path.topics) this.activePathSet.add(slug);
        for (let i = 0; i < path.topics.length - 1; i++) {
          const a = path.topics[i];
          const b = path.topics[i + 1];
          this.activePathEdgeSet.add(`${a}|${b}`);
          this.activePathEdgeSet.add(`${b}|${a}`);
        }
      }
    }
    this.updateVisualStyles();
    if (pathId && this.graph) {
      const dur = prefersReducedMotion() ? 0 : 900;
      this.graph.zoomToFit(dur, 80, (n) => this.activePathSet.has(n.id));
    }
  }

  public focusNode(slug: string): void {
    const topic = this.model.topicMap.get(slug);
    if (!topic) return;
    this.activeCategory = null;
    this.syncCategoryPills();
    this.selectedNodeId = slug;
    this.renderPreviewCard(slug);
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
    this.offTheme?.();
    this.offResize?.();
    this.graph?._destructor();
    this.graph = null;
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
      <div class="graph-shell">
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
            <select id="graph-path-select" class="graph-select" title="Highlight a sequential learning path as a 3D trail">
              ${pathOptions}
            </select>
            <button type="button" class="pill" id="graph-outline-btn" aria-pressed="false">2D Outline</button>
            <button type="button" class="pill" id="graph-reset-btn" aria-label="Reset camera view">Reset</button>
          </div>
        </div>

        <aside class="graph-outline-drawer" id="graph-outline-drawer" hidden aria-label="2D list outline of all curriculum topics"></aside>
        <aside class="graph-preview-card" id="graph-preview-card" hidden aria-label="Selected topic details"></aside>

        <div class="graph-hud-bottom">
          <div class="graph-panel graph-legend">
            <span class="edge-key"><span class="status-dot is-live" style="--cat-color:var(--c-teal);"></span>Live essay</span>
            <span class="edge-key"><span class="status-dot is-planned"></span>Planned stub</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--subtle);"></span>Prereq / Unlocks</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-purple);"></span>Bridge / Dual</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-teal);"></span>Generalizes</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-crimson);"></span>Breaks When</span>
            <span class="edge-key"><span class="edge-line" style="background:var(--c-amber);"></span>Path Trail</span>
          </div>
          <div class="graph-panel" style="font-size:0.72rem;color:var(--muted);">
            Drag to orbit &middot; Scroll to zoom &middot; Click node to inspect
          </div>
        </div>
      </div>
    `;

    this.canvasHost = this.el.querySelector('#graph-canvas-host')!;
    this.previewEl = this.el.querySelector('#graph-preview-card')!;
    this.outlineEl = this.el.querySelector('#graph-outline-drawer')!;
    this.pathSelect = this.el.querySelector('#graph-path-select')!;

    this.renderOutline();

    this.el.querySelectorAll<HTMLButtonElement>('.graph-cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat || null;
        this.focusCategory(cat);
      });
    });

    this.pathSelect.addEventListener('change', () => {
      this.highlightPath(this.pathSelect.value || null);
    });

    this.el.querySelector('#graph-reset-btn')?.addEventListener('click', () => {
      this.selectedNodeId = null;
      this.previewEl.hidden = true;
      this.focusCategory(null);
    });

    const outlineBtn = this.el.querySelector<HTMLButtonElement>('#graph-outline-btn')!;
    outlineBtn.addEventListener('click', () => {
      this.outlineOpen = !this.outlineOpen;
      this.outlineEl.hidden = !this.outlineOpen;
      outlineBtn.setAttribute('aria-pressed', this.outlineOpen ? 'true' : 'false');
    });
  }

  private renderOutline(): void {
    const dark = isDarkTheme();
    const groups = this.model.categories
      .map((cat) => {
        const items = this.model.topics
          .filter((t) => t.category === cat.id)
          .sort((a, b) => (a.status === b.status ? a.title.localeCompare(b.title) : a.status === 'live' ? -1 : 1));
        const col = dark ? cat.colorDark : cat.colorLight;
        const rows = items
          .map(
            (t) => `
              <li>
                <button type="button" class="graph-outline-btn" data-outline-slug="${escapeHtml(t.id)}">
                  <span style="display:inline-flex;align-items:center;gap:0.42rem;min-width:0;">
                    <span class="status-dot ${t.status === 'live' ? 'is-live' : 'is-planned'}" style="--cat-color:${col};"></span>
                    <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.title)}</span>
                  </span>
                  <span style="font-family:var(--font-mono);font-size:0.68rem;color:var(--subtle);flex-shrink:0;">${t.status === 'live' ? 'live' : 'stub'}</span>
                </button>
              </li>
            `,
          )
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

    // Ensure sequential path edges exist visually even if not directly declared
    const existingPairs = new Set<string>();
    for (const l of this.links) {
      const a = endpointId(l.source);
      const b = endpointId(l.target);
      existingPairs.add(`${a}|${b}`);
      existingPairs.add(`${b}|${a}`);
    }
    for (const path of this.model.paths) {
      for (let i = 0; i < path.topics.length - 1; i++) {
        const a = path.topics[i];
        const b = path.topics[i + 1];
        if (!existingPairs.has(`${a}|${b}`)) {
          existingPairs.add(`${a}|${b}`);
          existingPairs.add(`${b}|${a}`);
          this.links.push({ source: a, target: b, type: 'unlocks', isPathTrail: true });
        }
      }
    }

    try {
      const T = getThemeColors();
      const bgHex = rgba(T.bg, 1);

      this.graph = new ForceGraph3D(this.canvasHost, {
        controlType: 'orbit',
        rendererConfig: { antialias: true, alpha: false },
      }) as unknown as ForceGraph3DInstance<GraphNode, GraphEdge>;

      this.graph
        .backgroundColor(isDarkTheme() ? '#12151c' : '#faf9f5')
        .showNavInfo(false)
        .nodeLabel((node) => `${node.topic.title} — ${node.topic.metaphor}`)
        .nodeThreeObject((node) => this.buildNodeObject(node))
        .linkColor((link) => this.getLinkColor(link))
        .linkWidth((link) => this.getLinkWidth(link))
        .linkOpacity(0.85)
        .linkDirectionalParticles((link) => (prefersReducedMotion() ? 0 : this.isHighlightedPathEdge(link) ? 3 : 0))
        .linkDirectionalParticleWidth(2.4)
        .linkDirectionalParticleSpeed(0.006)
        .linkDirectionalParticleColor(() => (isDarkTheme() ? '#f08a38' : '#d95f02'))
        .onNodeClick((node) => this.focusNode(node.id))
        .onNodeHover((node) => {
          this.hoveredNodeId = node?.id ?? null;
          this.updateVisualStyles();
        })
        .onBackgroundClick(() => {
          if (this.selectedNodeId) {
            this.selectedNodeId = null;
            this.previewEl.hidden = true;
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

      const linkForce = this.graph.d3Force('link') as unknown as { distance?: (fn: (l: GraphEdge) => number) => void } | undefined;
      linkForce?.distance?.((l: GraphEdge) => {
        const s = this.nodeMap.get(endpointId(l.source));
        const t = this.nodeMap.get(endpointId(l.target));
        return s && t && s.category.id === t.category.id ? 48 : 115;
      });

      this.graph.graphData({ nodes: this.nodes, links: this.links });

      // Add subtle fog matching editorial background
      const scene = this.graph.scene();
      scene.fog = new THREE.Fog(isDarkTheme() ? 0x12151c : 0xfaf9f5, 580, 1480);

      // Add category constellation banners
      this.buildClusterLabels();

      // Add gentle ambient lighting polish
      this.graph.lights([
        new THREE.AmbientLight(0xffffff, isDarkTheme() ? 0.9 : 1.05),
        new THREE.DirectionalLight(0xffffff, 0.7),
      ]);

      this.resizeGraph();
      this.graph.cameraPosition({ x: 0, y: 120, z: 680 }, { x: 0, y: 0, z: 0 }, 0);
      if (bgHex) this.updateVisualStyles();

      if (this.activeCategory) this.focusCategory(this.activeCategory);
      if (this.activePathId) this.highlightPath(this.activePathId);
      if (this.selectedNodeId) this.focusNode(this.selectedNodeId);

      this.offTheme = onThemeChange(() => {
        this.syncCategoryPills();
        this.renderOutline();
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

    const labelText = node.topic.shortTitle ?? node.topic.title;
    const label = makeTextSprite(labelText, {
      color: dark ? '#e8ebf0' : '#1c1d21',
      bg: dark ? 'rgba(25, 30, 40, 0.88)' : 'rgba(250, 249, 245, 0.92)',
      border: isLive ? colHex : undefined,
      fontSize: isLive ? 22 : 18,
      weight: isLive ? '700' : '500',
      scale: isLive ? 0.28 : 0.24,
    });
    label.position.set(0, radius + 9.5, 0);
    group.add(label);

    node.__group = group;
    node.__core = core;
    node.__halo = halo;
    node.__label = label;
    node.__labelKey = `${dark ? 'd' : 'l'}:${isLive ? '1' : '0'}`;
    return group;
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
      if (node.__group && node.__label) {
        node.__group.remove(node.__label);
        node.__label.material.map?.dispose();
        node.__label.material.dispose();
        const isLive = node.topic.status === 'live';
        const label = makeTextSprite(node.topic.shortTitle ?? node.topic.title, {
          color: dark ? '#e8ebf0' : '#1c1d21',
          bg: dark ? 'rgba(25, 30, 40, 0.88)' : 'rgba(250, 249, 245, 0.92)',
          border: isLive ? colHex : undefined,
          fontSize: isLive ? 22 : 18,
          weight: isLive ? '700' : '500',
          scale: isLive ? 0.28 : 0.24,
        });
        label.position.set(0, (isLive ? 10 : node.topic.hub ? 7.8 : 5.6) + 9.5, 0);
        node.__group.add(label);
        node.__label = label;
      }
    }

    this.graph
      .linkColor((l) => this.getLinkColor(l))
      .linkWidth((l) => this.getLinkWidth(l))
      .linkDirectionalParticleColor(() => (dark ? '#f08a38' : '#d95f02'));
  }

  private isHighlightedPathEdge(link: GraphEdge): boolean {
    if (!this.activePathId) return false;
    const a = endpointId(link.source);
    const b = endpointId(link.target);
    return this.activePathEdgeSet.has(`${a}|${b}`);
  }

  private isEdgeActive(link: GraphEdge): boolean {
    const a = endpointId(link.source);
    const b = endpointId(link.target);
    if (this.activePathId && this.activePathEdgeSet.has(`${a}|${b}`)) return true;
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    if (focus && (a === focus || b === focus)) return true;
    if (this.activeCategory) {
      const na = this.nodeMap.get(a);
      const nb = this.nodeMap.get(b);
      if (na?.category.id === this.activeCategory || nb?.category.id === this.activeCategory) {
        return true;
      }
      return false;
    }
    if (this.activePathId || focus) return false;
    return !link.isPathTrail;
  }

  private getLinkColor(link: GraphEdge): string {
    const dark = isDarkTheme();
    if (this.isHighlightedPathEdge(link)) {
      return dark ? '#f08a38' : '#d95f02';
    }
    const active = this.isEdgeActive(link);
    if (!active) {
      return dark ? 'rgba(120, 132, 154, 0.12)' : 'rgba(130, 126, 116, 0.14)';
    }
    switch (link.type) {
      case 'breaks_when':
        return dark ? 'rgba(232, 102, 87, 0.78)' : 'rgba(192, 57, 43, 0.65)';
      case 'bridge':
      case 'dual':
        return dark ? 'rgba(161, 136, 220, 0.72)' : 'rgba(106, 81, 163, 0.55)';
      case 'generalizes':
      case 'special_case':
        return dark ? 'rgba(52, 195, 154, 0.72)' : 'rgba(27, 158, 119, 0.55)';
      default:
        return dark ? 'rgba(166, 176, 192, 0.42)' : 'rgba(88, 93, 104, 0.36)';
    }
  }

  private getLinkWidth(link: GraphEdge): number {
    if (this.isHighlightedPathEdge(link)) return 2.8;
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    if (focus) {
      const a = endpointId(link.source);
      const b = endpointId(link.target);
      if (a === focus || b === focus) return 1.8;
    }
    return link.isPathTrail ? 0 : 0.75;
  }

  private updateVisualStyles(): void {
    const focus = this.hoveredNodeId ?? this.selectedNodeId;
    const focusNeighbors = focus ? this.model.neighbors.get(focus) : undefined;
    const camPos = this.graph?.cameraPosition() ?? { x: 0, y: 120, z: 680 };
    const camDist = Math.hypot(camPos.x, camPos.y, camPos.z);
    const zoomedOut = camDist > 560;

    for (const node of this.nodes) {
      const isLive = node.topic.status === 'live';
      const inFocus =
        !focus ||
        node.id === focus ||
        Boolean(focusNeighbors?.has(node.id));
      const inCat = !this.activeCategory || node.category.id === this.activeCategory;
      const inPath = !this.activePathId || this.activePathSet.has(node.id);

      const emphasized = inFocus && inCat && inPath;

      if (node.__core) {
        const mat = node.__core.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        mat.opacity = emphasized ? (isLive ? 0.98 : 0.62) : isLive ? 0.24 : 0.12;
      }
      if (node.__halo) {
        const mat = node.__halo.material as THREE.MeshBasicMaterial;
        const pathBoost = this.activePathId && this.activePathSet.has(node.id);
        mat.opacity = emphasized ? (pathBoost ? 0.42 : isDarkTheme() ? 0.24 : 0.18) : 0.04;
      }
      if (node.__label) {
        const showLabel =
          node.id === focus ||
          (this.activeCategory !== null && node.category.id === this.activeCategory) ||
          (this.activePathId !== null && this.activePathSet.has(node.id)) ||
          isLive ||
          (!zoomedOut && emphasized) ||
          (zoomedOut && Boolean(node.topic.hub) && emphasized);
        node.__label.visible = showLabel;
        node.__label.material.opacity = emphasized ? 0.96 : 0.25;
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
      // Gently clamp perceived size when camera moves close to foreground clusters
      const scaleFactor = Math.max(0.55, Math.min(1.0, distToCam / 620));
      const img = sprite.material.map?.image as HTMLCanvasElement | undefined;
      if (img) {
        sprite.scale.set(img.width * 0.38 * 0.65 * scaleFactor, img.height * 0.38 * 0.65 * scaleFactor, 1);
      }
    }

    if (this.graph) {
      this.graph
        .linkColor((l) => this.getLinkColor(l))
        .linkWidth((l) => this.getLinkWidth(l))
        .linkDirectionalParticles((l) => (prefersReducedMotion() ? 0 : this.isHighlightedPathEdge(l) ? 3 : 0));
    }
  }

  private renderPreviewCard(slug: string): void {
    const topic = this.model.topicMap.get(slug);
    if (!topic) {
      this.previewEl.hidden = true;
      return;
    }
    const cat = this.model.categoryMap.get(topic.category);
    const col = cat ? (isDarkTheme() ? cat.colorDark : cat.colorLight) : 'var(--accent)';
    const isLive = topic.status === 'live';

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
      <div class="graph-preview-metaphor">Metaphor: ${escapeHtml(topic.metaphor)}</div>
      <p class="graph-preview-summary">${escapeHtml(topic.summary)}</p>
      <div class="graph-preview-links">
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
      this.updateVisualStyles();
    });
    this.previewEl.querySelector('#preview-open-lesson')?.addEventListener('click', () => {
      this.cb.onOpenTopic(slug, this.activePathId ?? undefined);
    });
    this.previewEl.querySelector('#preview-focus-cat')?.addEventListener('click', () => {
      this.focusCategory(topic.category);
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
}
