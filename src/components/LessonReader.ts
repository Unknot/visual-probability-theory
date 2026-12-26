import { loadLessonMarkdown, loadLessonToys } from '../lib/graph-loader';
import { renderInlineMath, renderLessonMarkdown, renderTextWithMath } from '../lib/markdown';
import { isDarkTheme } from '../lib/theme';
import type { CategoryDef, EdgeType, GraphModel, ResolvedRelation, TopicMeta } from '../lib/types';

export interface LessonReaderCallbacks {
  onBackToRoadmap: () => void;
  onOpenTopic: (slug: string, pathId?: string) => void;
  onShowInGraph: (slug: string, pathId?: string) => void;
}

const EDGE_LABELS: Record<EdgeType, string> = {
  prereq: 'Prerequisite',
  unlocks: 'Unlocks',
  generalizes: 'Generalizes',
  special_case: 'Special Case',
  bridge: 'Cross-Domain Bridge',
  dual: 'Dual View',
  breaks_when: 'Breaks When / Caveat',
};

function catColor(cat: CategoryDef | undefined): string {
  if (!cat) return 'var(--accent)';
  return isDarkTheme() ? cat.colorDark : cat.colorLight;
}

function escapeHtml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export class LessonReader {
  private el: HTMLElement;
  private model: GraphModel;
  private cb: LessonReaderCallbacks;
  private cleanupToys: (() => void) | null = null;
  private activeSlug: string | null = null;
  private activePathId: string | undefined = undefined;
  private renderToken = 0;

  constructor(container: HTMLElement, model: GraphModel, cb: LessonReaderCallbacks) {
    this.el = container;
    this.model = model;
    this.cb = cb;
  }

  public disposeToys(): void {
    if (this.cleanupToys) {
      this.cleanupToys();
      this.cleanupToys = null;
    }
  }

  public async show(slug: string, pathId?: string): Promise<void> {
    this.disposeToys();
    this.activeSlug = slug;
    this.activePathId = pathId;
    const token = ++this.renderToken;

    const topic = this.model.topicMap.get(slug);
    if (!topic) {
      this.el.innerHTML = `
        <article class="hero">
          <p class="eyebrow">Topic Not Found</p>
          <h1>Could not find &ldquo;${escapeHtml(slug)}&rdquo;</h1>
          <p class="subtitle">The requested topic slug does not exist in the curriculum graph.</p>
          <button type="button" class="btn-primary" id="nf-back">&larr; Back to Chapters</button>
        </article>
      `;
      this.el.querySelector('#nf-back')?.addEventListener('click', () => this.cb.onBackToRoadmap());
      return;
    }

    const cat = this.model.categoryMap.get(topic.category);
    const col = catColor(cat);
    const isLive = topic.status === 'live';

    // Determine sequential path context for Prev/Next links
    const path =
      (pathId ? this.model.paths.find((p) => p.id === pathId && p.topics.includes(slug)) : undefined) ??
      this.model.paths.find((p) => p.topics.includes(slug));

    const pathIndex = path ? path.topics.indexOf(slug) : -1;
    const prevSlug = path && pathIndex > 0 ? path.topics[pathIndex - 1] : null;
    const nextSlug = path && pathIndex >= 0 && pathIndex < path.topics.length - 1 ? path.topics[pathIndex + 1] : null;
    const prevTopic = prevSlug ? this.model.topicMap.get(prevSlug) : undefined;
    const nextTopic = nextSlug ? this.model.topicMap.get(nextSlug) : undefined;

    const stepBadge =
      path && pathIndex >= 0 ? `${escapeHtml(path.title)} &middot; Step ${pathIndex + 1} of ${path.topics.length}` : escapeHtml(cat?.title ?? '');

    const keyFormulaHtml = topic.keyFormula
      ? `<div class="math-display">${renderInlineMath(topic.keyFormula, true)}</div>`
      : '';

    const relationsHtml = this.buildRelationsHtml(topic.id);

    const memberships = this.model.topicPaths.get(topic.id) ?? [];
    const dark = isDarkTheme();
    const pathPillsHtml = memberships.length
      ? `
        <div class="lesson-path-pills" role="group" aria-label="Learning paths containing this topic">
          ${memberships
            .map((m) => {
              const mc = dark ? m.path.colorDark : m.path.colorLight;
              const isCurrent = path?.id === m.path.id;
              return `
                <button
                  type="button"
                  class="graph-path-chip ${isCurrent ? 'is-active' : ''}"
                  style="--path-color: ${mc};"
                  data-lesson-path="${escapeHtml(m.path.id)}"
                  aria-pressed="${isCurrent ? 'true' : 'false'}"
                >
                  <span class="path-dot" style="background:${mc};"></span>
                  <span>${escapeHtml(m.path.shortTitle)} &middot; #${m.ordinal} of ${m.total}</span>
                </button>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    this.el.innerHTML = `
      <article style="--accent: ${col};">
        <header class="hero">
          <div class="lesson-back-row">
            <a href="#/" id="lr-back" style="text-decoration:none;font-weight:600;">&larr; All Chapters &amp; Paths</a>
            <div class="lesson-nav-links">
              <button type="button" class="pill" id="lr-show-3d">Locate in 3D Graph</button>
            </div>
          </div>
          <p class="eyebrow">
            <span class="cat-dot" style="--cat-color:${col};vertical-align:middle;margin-right:0.35rem;"></span>
            ${escapeHtml(cat?.title ?? topic.category)} &middot; ${stepBadge}
          </p>
          <h1>${escapeHtml(topic.title)}</h1>
          <p class="subtitle">${renderTextWithMath(topic.summary)}</p>
          ${pathPillsHtml}
          <div class="meta-row">
            <span class="badge ${isLive ? 'badge-live' : 'badge-planned'}">${isLive ? 'Live Interactive Essay' : 'Planned Stub'}</span>
            <span><strong>Metaphor:</strong> ${renderTextWithMath(topic.metaphor)}</span>
            <span>${renderTextWithMath(topic.signatureVisual)}</span>
          </div>
        </header>

        <div id="lr-body">
          ${
            isLive
              ? `<section class="prose"><p style="color:var(--muted);font-family:var(--font-sans);font-size:0.9rem;">Loading interactive essay&hellip;</p></section>`
              : this.buildPlannedStubHtml(topic, keyFormulaHtml)
          }
        </div>

        ${relationsHtml}

        <nav class="prev-next-bar" aria-label="Sequential chapter navigation">
          <div>
            ${
              prevTopic
                ? `<a href="#/topic/${escapeHtml(prevTopic.id)}" data-nav-topic="${escapeHtml(prevTopic.id)}">&larr; ${escapeHtml(prevTopic.shortTitle ?? prevTopic.title)}</a>`
                : `<a href="#/" id="lr-foot-home">&larr; Back to Roadmap</a>`
            }
          </div>
          <div>
            ${
              nextTopic
                ? `<a href="#/topic/${escapeHtml(nextTopic.id)}" data-nav-topic="${escapeHtml(nextTopic.id)}">${escapeHtml(nextTopic.shortTitle ?? nextTopic.title)} &rarr;</a>`
                : `<a href="#/graph" id="lr-foot-graph">Explore 3D Knowledge Graph &rarr;</a>`
            }
          </div>
        </nav>
      </article>
    `;

    this.wireChrome(topic.id, path?.id);

    if (isLive) {
      const [md, toyMod] = await Promise.all([loadLessonMarkdown(slug), loadLessonToys(slug)]);
      if (token !== this.renderToken) return; // stale navigation

      const bodyEl = this.el.querySelector<HTMLElement>('#lr-body');
      if (bodyEl && md) {
        bodyEl.innerHTML = renderLessonMarkdown(md);
        // Re-wire inline topic links inside lesson markdown
        bodyEl.querySelectorAll<HTMLAnchorElement>('a[href^="#/topic/"]').forEach((a) => {
          a.addEventListener('click', (ev) => {
            ev.preventDefault();
            const raw = a.getAttribute('href')?.slice('#/topic/'.length) ?? '';
            const [slugPart, queryPart = ''] = raw.split('?');
            const target = decodeURIComponent(slugPart);
            const linkPath = new URLSearchParams(queryPart).get('path') ?? undefined;
            if (target) this.cb.onOpenTopic(target, linkPath);
          });
        });
        if (toyMod?.mountToys) {
          this.cleanupToys = toyMod.mountToys(bodyEl);
        }
      }
    }
  }

  public refreshTheme(): void {
    // Re-color accent dot/CSS variable without resetting live simulation state
    if (!this.activeSlug) return;
    const topic = this.model.topicMap.get(this.activeSlug);
    if (!topic) return;
    const article = this.el.querySelector<HTMLElement>('article');
    const col = catColor(this.model.categoryMap.get(topic.category));
    if (article) article.style.setProperty('--accent', col);
  }

  public getActiveSlug(): string | null {
    return this.activeSlug;
  }

  public getActivePathId(): string | undefined {
    return this.activePathId;
  }

  private wireChrome(slug: string, pathId?: string): void {
    this.el.querySelector('#lr-back')?.addEventListener('click', (ev) => {
      ev.preventDefault();
      this.cb.onBackToRoadmap();
    });
    this.el.querySelector('#lr-foot-home')?.addEventListener('click', (ev) => {
      ev.preventDefault();
      this.cb.onBackToRoadmap();
    });
    this.el.querySelector('#lr-show-3d')?.addEventListener('click', () => {
      this.cb.onShowInGraph(slug, pathId);
    });
    this.el.querySelectorAll<HTMLButtonElement>('[data-lesson-path]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPathId = btn.dataset.lessonPath;
        if (nextPathId) this.cb.onOpenTopic(slug, nextPathId);
      });
    });
    this.el.querySelector('#lr-foot-graph')?.addEventListener('click', (ev) => {
      ev.preventDefault();
      this.cb.onShowInGraph(slug);
    });
    this.el.querySelectorAll<HTMLAnchorElement>('[data-nav-topic]').forEach((a) => {
      a.addEventListener('click', (ev) => {
        ev.preventDefault();
        const target = a.dataset.navTopic;
        if (target) this.cb.onOpenTopic(target, pathId);
      });
    });
  }

  private buildPlannedStubHtml(topic: TopicMeta, keyFormulaHtml: string): string {
    return `
      <section class="prose">
        <div class="planned-stub-card">
          <p class="eyebrow" style="margin-bottom:0.35rem;">Curriculum Stub &mdash; Ready to Author</p>
          <p style="margin-bottom:0.75rem;">
            This topic is mapped in the single-source-of-truth knowledge graph so learners can
            already trace how it connects to live essays, prerequisites, and cross-domain bridges.
          </p>
          ${keyFormulaHtml}
          <div class="planned-stub-grid">
            <div>
              <strong>Physical Metaphor</strong>
              <span>${renderTextWithMath(topic.metaphor)}</span>
            </div>
            <div>
              <strong>Planned Signature Visual</strong>
              <span>${renderTextWithMath(topic.signatureVisual)}</span>
            </div>
            <div>
              <strong>Code Twins Target</strong>
              <span>Concise tabbed <code>R | Python</code> simulation drawer</span>
            </div>
            <div>
              <strong>Tags</strong>
              <div class="stub-tags">${topic.tags.map((t) => `<code>${escapeHtml(t)}</code>`).join('')}</div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  private buildRelationsHtml(slug: string): string {
    const rels = this.model.relations.get(slug) ?? [];
    if (rels.length === 0) return '';

    const prereqs: ResolvedRelation[] = [];
    const unlocks: ResolvedRelation[] = [];
    const bridges: ResolvedRelation[] = [];
    const caveats: ResolvedRelation[] = [];
    const seen = new Set<string>();

    for (const r of rels) {
      const k = `${r.topic.id}|${r.type}|${r.direction}`;
      if (seen.has(k)) continue;
      seen.add(k);

      if (r.type === 'breaks_when') {
        caveats.push(r);
      } else if ((r.type === 'prereq' && r.direction === 'outgoing') || (r.type === 'unlocks' && r.direction === 'incoming')) {
        prereqs.push(r);
      } else if ((r.type === 'unlocks' && r.direction === 'outgoing') || (r.type === 'prereq' && r.direction === 'incoming')) {
        unlocks.push(r);
      } else {
        bridges.push(r);
      }
    }

    const renderGroup = (title: string, items: ResolvedRelation[]) => {
      if (items.length === 0) return '';
      const rows = items
        .map((r) => {
          const cat = this.model.categoryMap.get(r.topic.category);
          const col = catColor(cat);
          const sub = r.label ? r.label : EDGE_LABELS[r.type];
          return `
            <a class="rel-link" href="#/topic/${escapeHtml(r.topic.id)}" data-nav-topic="${escapeHtml(r.topic.id)}">
              <span class="rel-link-title">
                <span class="status-dot ${r.topic.status === 'live' ? 'is-live' : 'is-planned'}" style="--cat-color:${col};"></span>
                <span>${escapeHtml(r.topic.shortTitle ?? r.topic.title)}</span>
              </span>
              <span class="rel-link-sub">${escapeHtml(sub)}</span>
            </a>
          `;
        })
        .join('');
      return `
        <div class="rel-group">
          <div class="rel-group-title">${escapeHtml(title)}</div>
          <div class="rel-list">${rows}</div>
        </div>
      `;
    };

    return `
      <section class="lesson-relations" aria-label="Connected concepts in the knowledge graph">
        <h2>Connected Concepts in the Graph</h2>
        <div class="rel-groups">
          ${renderGroup('Builds On (Prerequisites)', prereqs)}
          ${renderGroup('Unlocks Next', unlocks)}
          ${renderGroup('Bridges, Duals & Hierarchy', bridges)}
          ${renderGroup('Where It Breaks / Caveats', caveats)}
        </div>
      </section>
    `;
  }
}
