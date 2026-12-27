import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import katex from 'katex';
import {
  extractInlineMathExpressions,
  extractLessonMathExpressions,
  KATEX_MACROS,
  KATEX_STRICT,
  KATEX_TRUST,
} from '../src/lib/markdown.ts';

const ROOT = resolve(process.cwd());
const CONTENT_DIR = join(ROOT, 'content');
const TOPICS_DIR = join(CONTENT_DIR, 'topics');

interface LearningPath {
  id: string;
  title: string;
  topics: string[];
}

interface TopicMeta {
  id: string;
  title: string;
  status: 'live' | 'planned';
  metaphor: string;
  summary: string;
  signatureVisual: string;
  keyFormula?: string;
  edges: Array<{ to: string; type: string; label?: string }>;
}

const errors: string[] = [];
const report: string[] = [];

const NOTATION_RULES: Array<{ name: string; re: RegExp; hint: string }> = [
  {
    name: 'lowercase-sd',
    re: /\\mathrm\s*\{\s*sd\s*\}/,
    hint: 'Use \\mathrm{SD} instead of \\mathrm{sd}.',
  },
  {
    name: 'bare-d-kl',
    re: /D_KL\b/,
    hint: 'Use D_{\\mathrm{KL}} instead of D_KL.',
  },
  {
    name: 'italic-var-cov',
    re: /(?<!\\mathrm\{)(?<![A-Za-z\\])(?:Var|Cov)\s*\(/,
    hint: 'Use upright \\mathrm{Var}( / \\mathrm{Cov}(.',
  },
  {
    name: 'bare-event-P',
    re: /(?<![A-Za-z\\])P\s*\(/,
    hint: 'Use \\mathbb{P}( for event probabilities in KaTeX math.',
  },
];

const VALID_HL_COLORS = new Set(['blue', 'amber', 'teal', 'crimson', 'purple', 'gold']);
const HL_MACRO_RE = /\\hl\{([^}]+)\}\{([^}]+)\}/g;

function checkMath(tex: string, displayMode: boolean, location: string): void {
  try {
    katex.renderToString(tex, {
      displayMode,
      throwOnError: true,
      strict: KATEX_STRICT,
      trust: KATEX_TRUST,
      macros: KATEX_MACROS,
    });
  } catch (err) {
    errors.push(`${location}: invalid KaTeX "${tex.slice(0, 80)}" — ${(err as Error).message}`);
  }
  for (const m of tex.matchAll(HL_MACRO_RE)) {
    const [, hlId, hlColor] = m;
    if (!/^[a-z0-9-]+$/.test(hlId)) {
      errors.push(`${location}: invalid \\hl id "${hlId}" (use lowercase letters, digits, hyphens).`);
    }
    if (!VALID_HL_COLORS.has(hlColor)) {
      errors.push(`${location}: invalid \\hl color "${hlColor}" (expected blue|amber|teal|crimson|purple|gold).`);
    }
  }
  for (const rule of NOTATION_RULES) {
    if (rule.re.test(tex)) {
      errors.push(`${location}: notation rule [${rule.name}] in "${tex.slice(0, 80)}" — ${rule.hint}`);
    }
  }
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

const paths = readJson<LearningPath[]>(join(CONTENT_DIR, 'paths.json'));
const pathIds = new Set(paths.map((p) => p.id));

const topicDirs = readdirSync(TOPICS_DIR).filter((name) =>
  statSync(join(TOPICS_DIR, name)).isDirectory(),
);

const topics = new Map<string, TopicMeta>();
for (const slug of topicDirs) {
  const metaPath = join(TOPICS_DIR, slug, 'meta.json');
  if (existsSync(metaPath)) {
    topics.set(slug, readJson<TopicMeta>(metaPath));
  }
}

let mathCount = 0;
let linkCount = 0;
let drawerCount = 0;

// 1. Validate meta.json KaTeX formulas & inline math across ALL topics
for (const [slug, meta] of topics.entries()) {
  if (meta.keyFormula) {
    mathCount++;
    checkMath(meta.keyFormula, true, `${slug}/meta.json#keyFormula`);
  }
  for (const field of ['summary', 'metaphor', 'signatureVisual'] as const) {
    const val = meta[field];
    if (!val) continue;
    for (const tex of extractInlineMathExpressions(val)) {
      mathCount++;
      checkMath(tex, false, `${slug}/meta.json#${field}`);
    }
  }
}

// 2. Validate live topics: lesson.md math, links, DOM IDs, code drawers, quiz cards, toys.ts selectors
for (const [slug, meta] of topics.entries()) {
  if (meta.status !== 'live') continue;

  const lessonPath = join(TOPICS_DIR, slug, 'lesson.md');
  const toysPath = join(TOPICS_DIR, slug, 'toys.ts');
  if (!existsSync(lessonPath) || !existsSync(toysPath)) continue;

  const lessonMd = readFileSync(lessonPath, 'utf8');
  const toysTs = readFileSync(toysPath, 'utf8');

  // 2a. KaTeX & notation checks on lesson.md
  for (const expr of extractLessonMathExpressions(lessonMd)) {
    mathCount++;
    checkMath(expr.tex, expr.displayMode, `${slug}/lesson.md`);
  }

  // 2b. Internal #/topic/... links
  const plannedLinks: string[] = [];
  const linkRe = /href="#\/topic\/([^"#]+)"/g;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRe.exec(lessonMd)) !== null) {
    linkCount++;
    const raw = linkMatch[1];
    const [slugPart, queryPart = ''] = raw.split('?');
    const targetSlug = decodeURIComponent(slugPart);
    const targetMeta = topics.get(targetSlug);
    if (!targetMeta) {
      errors.push(`${slug}/lesson.md: broken internal link "#/topic/${raw}" (unknown topic "${targetSlug}").`);
      continue;
    }
    if (queryPart) {
      const linkPath = new URLSearchParams(queryPart).get('path');
      if (linkPath && !pathIds.has(linkPath)) {
        errors.push(`${slug}/lesson.md: internal link "#/topic/${raw}" references unknown path "${linkPath}".`);
      }
    }
    if (targetMeta.status === 'planned') {
      plannedLinks.push(targetSlug);
    }
  }

  // 2c. Duplicate DOM IDs inside lesson.md
  const idCounts = new Map<string, number>();
  const idRe = /\bid="([^"]+)"/g;
  let idMatch: RegExpExecArray | null;
  while ((idMatch = idRe.exec(lessonMd)) !== null) {
    const id = idMatch[1];
    idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
  }
  for (const [id, count] of idCounts.entries()) {
    if (count > 1) {
      errors.push(`${slug}/lesson.md: duplicate id="${id}" (${count} occurrences).`);
    }
  }

  // 2d. Code drawers: tab/tabpanel pairing, R + Python tabs, no placeholders
  const drawerRe = /<details class="code-drawer"[\s\S]*?<\/details>/g;
  let drawerMatch: RegExpExecArray | null;
  let localDrawers = 0;
  while ((drawerMatch = drawerRe.exec(lessonMd)) !== null) {
    localDrawers++;
    drawerCount++;
    const block = drawerMatch[0];
    if (block.includes('code-panel-placeholder')) {
      errors.push(`${slug}/lesson.md: code drawer #${localDrawers} still contains a .code-panel-placeholder.`);
    }

    const tabs = new Map<string, string>();
    const tabRe = /<button[^>]*role="tab"[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g;
    let tabMatch: RegExpExecArray | null;
    while ((tabMatch = tabRe.exec(block)) !== null) {
      tabs.set(tabMatch[1], tabMatch[2].replace(/<[^>]+>/g, '').trim());
    }

    const panelLabels = new Set<string>();
    const panelRe = /<div[^>]*role="tabpanel"[^>]*aria-labelledby="([^"]+)"/g;
    let panelMatch: RegExpExecArray | null;
    while ((panelMatch = panelRe.exec(block)) !== null) {
      panelLabels.add(panelMatch[1]);
    }

    for (const [tabId] of tabs) {
      if (!panelLabels.has(tabId)) {
        errors.push(`${slug}/lesson.md: code drawer #${localDrawers} tab "${tabId}" has no matching role="tabpanel".`);
      }
    }
    for (const labelId of panelLabels) {
      if (!tabs.has(labelId)) {
        errors.push(`${slug}/lesson.md: code drawer #${localDrawers} tabpanel references missing tab "${labelId}".`);
      }
    }

    const tabNames = new Set(tabs.values());
    if (!tabNames.has('R') || !tabNames.has('Python')) {
      errors.push(`${slug}/lesson.md: code drawer #${localDrawers} must include both "R" and "Python" tabs.`);
    }
  }

  // 2e. Quiz cards: matching data-answer and data-choice, plus wireQuizCards call in toys.ts
  const quizStartRe = /<div class="quiz-card"[^>]*>/g;
  const quizChunks = lessonMd.split(/(?=<div class="quiz-card")/);
  let quizCount = 0;
  for (const chunk of quizChunks) {
    const startMatch = chunk.match(quizStartRe);
    if (!startMatch) continue;
    quizCount++;
    const ansMatch = startMatch[0].match(/data-answer="([^"]+)"/);
    if (!ansMatch) {
      errors.push(`${slug}/lesson.md: quiz card #${quizCount} is missing data-answer.`);
      continue;
    }
    const choices = new Set<string>();
    const choiceRe = /data-choice="([^"]+)"/g;
    let cMatch: RegExpExecArray | null;
    while ((cMatch = choiceRe.exec(chunk)) !== null) {
      choices.add(cMatch[1]);
    }
    if (!choices.has(ansMatch[1])) {
      errors.push(`${slug}/lesson.md: quiz card #${quizCount} data-answer="${ansMatch[1]}" matches no data-choice.`);
    }
  }
  if (quizCount > 0 && !/\bwireQuizCards\s*\(/.test(toysTs)) {
    errors.push(`${slug}/toys.ts: lesson.md has ${quizCount} quiz card(s), but wireQuizCards() is not called.`);
  }
  if (localDrawers > 0 && !/\bwireCodeDrawers\s*\(/.test(toysTs)) {
    errors.push(`${slug}/toys.ts: lesson.md has ${localDrawers} code drawer(s), but wireCodeDrawers() is not called.`);
  }

  // 2f. toys.ts DOM ID queries must match lesson.md (or dynamic IDs created in toys.ts)
  const knownIds = new Set<string>(idCounts.keys());
  const dynIdRe = /\bid\s*=\s*["']([A-Za-z0-9_-]+)["']/g;
  let dynMatch: RegExpExecArray | null;
  while ((dynMatch = dynIdRe.exec(toysTs)) !== null) {
    knownIds.add(dynMatch[1]);
  }
  const selRe = /(?:\bq|querySelector)\s*(?:<[^>]+>)?\s*\(\s*['"]#([A-Za-z0-9_-]+)['"]\s*\)|getElementById\s*\(\s*['"]([A-Za-z0-9_-]+)['"]\s*\)/g;
  let selMatch: RegExpExecArray | null;
  while ((selMatch = selRe.exec(toysTs)) !== null) {
    const targetId = selMatch[1] ?? selMatch[2];
    if (!knownIds.has(targetId)) {
      errors.push(`${slug}/toys.ts: queries "#${targetId}" which does not exist in lesson.md (or dynamic template HTML).`);
    }
  }

  // 2f-bis. Interactive KaTeX hover-highlight cross-links (\hl{id}{color}{...} and data-hl="id")
  const hlIds = new Set<string>();
  for (const m of lessonMd.matchAll(HL_MACRO_RE)) {
    hlIds.add(m[1]);
  }
  for (const m of lessonMd.matchAll(/\bdata-hl="([^"]+)"/g)) {
    hlIds.add(m[1]);
  }
  for (const m of toysTs.matchAll(/\\\\hl\{([^}]+)\}\{([^}]+)\}/g)) {
    const [, hlId, hlColor] = m;
    if (!/^[a-z0-9-]+$/.test(hlId)) {
      errors.push(`${slug}/toys.ts: invalid \\\\hl id "${hlId}".`);
    }
    if (!VALID_HL_COLORS.has(hlColor)) {
      errors.push(`${slug}/toys.ts: invalid \\\\hl color "${hlColor}".`);
    }
    hlIds.add(hlId);
  }
  if (hlIds.size > 0) {
    if (!/\bwireMathHighlights\s*\(/.test(toysTs)) {
      errors.push(`${slug}/toys.ts: uses ${hlIds.size} math highlight id(s), but wireMathHighlights() is not called.`);
    }
    for (const id of hlIds) {
      const keyRe = new RegExp(`['"]${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]\\s*:`);
      if (!keyRe.test(toysTs)) {
        errors.push(`${slug}/toys.ts: highlight id "${id}" is referenced in lesson.md/toys.ts but missing from MATH_HIGHLIGHTS definitions.`);
      }
    }
  }

  // 2g. Non-blocking continuity report (planned prereqs, foreshadowing links, path ordering)
  const plannedPrereqs = (meta.edges ?? [])
    .filter((e) => e.type === 'prereq' && topics.get(e.to)?.status === 'planned')
    .map((e) => e.to);
  if (plannedPrereqs.length > 0) {
    report.push(`${slug}: planned prereq(s) -> ${plannedPrereqs.join(', ')}`);
  }
  if (plannedLinks.length > 0) {
    report.push(`${slug}: foreshadowing link(s) to planned stub(s) -> ${[...new Set(plannedLinks)].join(', ')}`);
  }
  for (const path of paths) {
    const selfIdx = path.topics.indexOf(slug);
    if (selfIdx === -1) continue;
    for (const edge of meta.edges ?? []) {
      if (edge.type !== 'prereq') continue;
      const prereqIdx = path.topics.indexOf(edge.to);
      if (prereqIdx > selfIdx) {
        report.push(`${slug}: prereq "${edge.to}" appears later on path "${path.id}" (#${selfIdx + 1} before #${prereqIdx + 1})`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`Content validation failed with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(`  ✗ ${err}`);
  }
  process.exit(1);
}

const liveCount = [...topics.values()].filter((t) => t.status === 'live').length;
console.log(
  `✓ Content valid: ${topics.size} topics checked (${liveCount} live), ` +
    `${mathCount} KaTeX expression(s), ${linkCount} internal link(s), ${drawerCount} R|Python code drawer(s), 0 errors.`,
);
if (report.length > 0) {
  console.log('Continuity notes (non-blocking):');
  for (const line of report) {
    console.log(`  ℹ ${line}`);
  }
}
