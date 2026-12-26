import 'katex/dist/katex.min.css';
import './styles/main.css';

import { CommandPalette } from './components/CommandPalette';
import { Graph3D } from './components/Graph3D';
import { LessonReader } from './components/LessonReader';
import { SequentialRoadmap } from './components/SequentialRoadmap';
import { getGraphModel } from './lib/graph-loader';
import { initThemeSync, isDarkTheme, onThemeChange, toggleTheme } from './lib/theme';

type ActiveRoute = 'roadmap' | 'graph' | 'lesson';

initThemeSync();
const model = getGraphModel();

const app = document.querySelector<HTMLElement>('#app')!;
app.innerHTML = `
  <header class="site-nav">
    <div class="site-nav-inner">
      <a class="brand" href="#/" id="brand-home" aria-label="Visual Probability and Statistics home">
        <span class="brand-mark" aria-hidden="true">P</span>
        <span class="brand-title">Visual Probability <span class="brand-sub">&amp; Statistics</span></span>
      </a>

      <div class="view-switcher" role="group" aria-label="Switch workspace view">
        <button type="button" class="view-switch-btn" id="nav-chapters-btn" aria-pressed="true">Chapters</button>
        <button type="button" class="view-switch-btn" id="nav-graph-btn" aria-pressed="false">3D Graph</button>
      </div>

      <div class="nav-right">
        <button type="button" class="search-trigger" id="search-btn" aria-label="Search topics and metaphors">
          <span aria-hidden="true">&#128269;</span>
          <span class="search-label">Search</span>
          <kbd class="kbd-hint">⌘K</kbd>
        </button>
        <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Toggle color theme">
          <span id="theme-icon" aria-hidden="true">◐</span>
          <span class="theme-label" id="theme-label">Theme</span>
        </button>
      </div>
    </div>
  </header>

  <main class="spa-views">
    <div id="view-roadmap" class="spa-view" tabindex="-1"></div>
    <div id="view-graph" class="spa-view is-inactive" aria-hidden="true" inert tabindex="-1"></div>
    <div id="view-lesson" class="spa-view is-inactive" aria-hidden="true" inert tabindex="-1"></div>
  </main>

  <footer class="site-footer" id="global-footer">
    <span>Visual Probability Theory &amp; Statistics &middot; Intuition-first Probability, Stats, ML &amp; Data Science</span>
    <span>${model.liveCount} live essays &middot; ${model.plannedCount} planned stubs &middot; ${model.categories.length} domains</span>
  </footer>
`;

const viewRoadmap = document.querySelector<HTMLElement>('#view-roadmap')!;
const viewGraph = document.querySelector<HTMLElement>('#view-graph')!;
const viewLesson = document.querySelector<HTMLElement>('#view-lesson')!;
const footerEl = document.querySelector<HTMLElement>('#global-footer')!;
const navChaptersBtn = document.querySelector<HTMLButtonElement>('#nav-chapters-btn')!;
const navGraphBtn = document.querySelector<HTMLButtonElement>('#nav-graph-btn')!;
const themeBtn = document.querySelector<HTMLButtonElement>('#theme-toggle')!;
const themeLabel = document.querySelector<HTMLElement>('#theme-label')!;
const themeIcon = document.querySelector<HTMLElement>('#theme-icon')!;

function syncThemeButton(): void {
  const dark = isDarkTheme();
  themeLabel.textContent = dark ? 'Light' : 'Dark';
  themeIcon.textContent = dark ? '☀' : '☾';
}

syncThemeButton();
themeBtn.addEventListener('click', () => {
  toggleTheme();
});

const roadmap = new SequentialRoadmap(viewRoadmap, model, {
  onOpenTopic: (slug, pathId) => navigateTopic(slug, pathId),
  onExploreGraph: (opts) => navigateGraph(opts),
});

const graph3d = new Graph3D(viewGraph, model, {
  onOpenTopic: (slug, pathId) => navigateTopic(slug, pathId),
  onPathChange: (pathId) => {
    if (!window.location.hash.startsWith('#/graph')) return;
    const [, queryPart = ''] = window.location.hash.slice(1).split('?');
    const params = new URLSearchParams(queryPart);
    if (pathId) params.set('path', pathId);
    else params.delete('path');
    const qs = params.toString();
    const nextHash = qs ? `#/graph?${qs}` : '#/graph';
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  },
});

const lessonReader = new LessonReader(viewLesson, model, {
  onBackToRoadmap: () => navigateRoadmap(),
  onOpenTopic: (slug, pathId) => navigateTopic(slug, pathId),
  onShowInGraph: (slug, pathId) => navigateGraph({ node: slug, pathId }),
});

const palette = new CommandPalette(model, {
  onSelectTopic: (slug) => navigateTopic(slug),
  onFocusInGraph: (slug) => navigateGraph({ node: slug }),
});

document.querySelector('#search-btn')?.addEventListener('click', () => palette.open());
document.querySelector('#brand-home')?.addEventListener('click', (ev) => {
  ev.preventDefault();
  navigateRoadmap();
});
navChaptersBtn.addEventListener('click', () => navigateRoadmap());
navGraphBtn.addEventListener('click', () => navigateGraph());

onThemeChange(() => {
  syncThemeButton();
  roadmap.refreshTheme();
  lessonReader.refreshTheme();
});

function setActiveContainer(route: ActiveRoute): void {
  const views: Array<[ActiveRoute, HTMLElement]> = [
    ['roadmap', viewRoadmap],
    ['graph', viewGraph],
    ['lesson', viewLesson],
  ];
  for (const [id, el] of views) {
    const active = id === route;
    el.classList.toggle('is-inactive', !active);
    el.setAttribute('aria-hidden', active ? 'false' : 'true');
    if (active) el.removeAttribute('inert');
    else el.setAttribute('inert', 'inert');
  }

  navChaptersBtn.setAttribute('aria-pressed', route === 'roadmap' || route === 'lesson' ? 'true' : 'false');
  navGraphBtn.setAttribute('aria-pressed', route === 'graph' ? 'true' : 'false');
  footerEl.hidden = route === 'graph';
  graph3d.setVisible(route === 'graph');

  if (route !== 'lesson') {
    lessonReader.disposeToys();
  }
}

function setHash(hash: string): void {
  if (window.location.hash !== hash) {
    window.history.pushState(null, '', hash);
  }
}

function navigateRoadmap(push = true): void {
  if (push) setHash('#/');
  document.title = 'Visual Probability Theory & Statistics';
  setActiveContainer('roadmap');
  window.scrollTo({ top: 0, behavior: 'auto' });
  viewRoadmap.focus({ preventScroll: true });
}

function navigateGraph(
  opts?: { category?: string; pathId?: string; node?: string },
  push = true,
): void {
  const params = new URLSearchParams();
  if (opts?.category) params.set('cat', opts.category);
  if (opts?.pathId) params.set('path', opts.pathId);
  if (opts?.node) params.set('node', opts.node);
  const qs = params.toString();
  if (push) setHash(qs ? `#/graph?${qs}` : '#/graph');
  document.title = '3D Knowledge Graph — Visual Probability Theory & Statistics';
  setActiveContainer('graph');
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (opts?.pathId) graph3d.highlightPath(opts.pathId, !opts.node && !opts.category);
  if (opts?.category) graph3d.focusCategory(opts.category);
  else if (opts?.node) graph3d.focusNode(opts.node);
  viewGraph.focus({ preventScroll: true });
}

function navigateTopic(slug: string, pathId?: string, push = true): void {
  const qs = pathId ? `?path=${encodeURIComponent(pathId)}` : '';
  if (push) setHash(`#/topic/${encodeURIComponent(slug)}${qs}`);
  const topic = model.topicMap.get(slug);
  document.title = topic
    ? `${topic.title} — Visual Probability Theory & Statistics`
    : 'Visual Probability Theory & Statistics';
  setActiveContainer('lesson');
  window.scrollTo({ top: 0, behavior: 'auto' });
  void lessonReader.show(slug, pathId);
  viewLesson.focus({ preventScroll: true });
}

function applyHashRoute(): void {
  const raw = window.location.hash || '#/';
  if (raw === '#' || raw === '#/' || raw === '') {
    navigateRoadmap(false);
    return;
  }
  const [pathPart, queryPart = ''] = raw.slice(1).split('?');
  const params = new URLSearchParams(queryPart);

  if (pathPart === '/graph') {
    navigateGraph(
      {
        category: params.get('cat') ?? undefined,
        pathId: params.get('path') ?? undefined,
        node: params.get('node') ?? undefined,
      },
      false,
    );
    return;
  }

  if (pathPart.startsWith('/topic/')) {
    const slug = decodeURIComponent(pathPart.slice('/topic/'.length));
    navigateTopic(slug, params.get('path') ?? undefined, false);
    return;
  }

  navigateRoadmap(false);
}

window.addEventListener('hashchange', applyHashRoute);
window.addEventListener('popstate', applyHashRoute);
applyHashRoute();
