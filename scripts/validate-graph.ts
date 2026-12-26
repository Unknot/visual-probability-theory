import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const CONTENT_DIR = join(ROOT, 'content');
const TOPICS_DIR = join(CONTENT_DIR, 'topics');

const VALID_STATUSES = new Set(['live', 'planned']);
const VALID_EDGE_TYPES = new Set([
  'prereq',
  'unlocks',
  'generalizes',
  'special_case',
  'bridge',
  'dual',
  'breaks_when',
]);

interface Category {
  id: string;
  title: string;
  anchor: [number, number, number];
}

interface LearningPath {
  id: string;
  title: string;
  shortTitle: string;
  colorLight: string;
  colorDark: string;
  topics: string[];
}

interface TopicMeta {
  id: string;
  title: string;
  category: string;
  status: string;
  metaphor: string;
  summary: string;
  signatureVisual: string;
  tags: string[];
  edges: Array<{ to: string; type: string; label?: string }>;
}

const errors: string[] = [];

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf8')) as T;
}

if (!existsSync(TOPICS_DIR)) {
  console.error(`Missing directory: ${TOPICS_DIR}`);
  process.exit(1);
}

const categories = readJson<Category[]>(join(CONTENT_DIR, 'categories.json'));
const categoryIds = new Set(categories.map((c) => c.id));
if (categories.length !== 8) {
  errors.push(`Expected 8 categories in categories.json, found ${categories.length}`);
}

const paths = readJson<LearningPath[]>(join(CONTENT_DIR, 'paths.json'));

const topicDirs = readdirSync(TOPICS_DIR).filter((name) =>
  statSync(join(TOPICS_DIR, name)).isDirectory(),
);

const topics = new Map<string, TopicMeta>();

for (const slug of topicDirs) {
  if (/^\d+[-_]/.test(slug)) {
    errors.push(`Topic folder "${slug}" must not use a numeric prefix.`);
  }
  const metaPath = join(TOPICS_DIR, slug, 'meta.json');
  if (!existsSync(metaPath)) {
    errors.push(`Topic "${slug}" is missing meta.json.`);
    continue;
  }

  let meta: TopicMeta;
  try {
    meta = readJson<TopicMeta>(metaPath);
  } catch (err) {
    errors.push(`Invalid JSON in ${metaPath}: ${(err as Error).message}`);
    continue;
  }

  if (meta.id !== slug) {
    errors.push(`Topic "${slug}" meta.id ("${meta.id}") does not match folder name.`);
  }
  if (!meta.title || typeof meta.title !== 'string') {
    errors.push(`Topic "${slug}" is missing a valid title.`);
  }
  if (!categoryIds.has(meta.category)) {
    errors.push(`Topic "${slug}" references unknown category "${meta.category}".`);
  }
  if (!VALID_STATUSES.has(meta.status)) {
    errors.push(`Topic "${slug}" has invalid status "${meta.status}".`);
  }
  if (!meta.metaphor || typeof meta.metaphor !== 'string') {
    errors.push(`Topic "${slug}" is missing a physical metaphor.`);
  }
  if (!meta.summary || typeof meta.summary !== 'string') {
    errors.push(`Topic "${slug}" is missing a summary.`);
  }
  if (!meta.signatureVisual || typeof meta.signatureVisual !== 'string') {
    errors.push(`Topic "${slug}" is missing signatureVisual.`);
  }
  if (!Array.isArray(meta.tags) || meta.tags.length === 0) {
    errors.push(`Topic "${slug}" must have at least one tag.`);
  }
  if (!Array.isArray(meta.edges)) {
    errors.push(`Topic "${slug}" must have an edges array.`);
  }

  if (meta.status === 'live') {
    if (!existsSync(join(TOPICS_DIR, slug, 'lesson.md'))) {
      errors.push(`Live topic "${slug}" is missing lesson.md.`);
    }
    if (!existsSync(join(TOPICS_DIR, slug, 'toys.ts'))) {
      errors.push(`Live topic "${slug}" is missing toys.ts.`);
    }
  }

  topics.set(slug, meta);
}

// Validate edges, undirected degrees (no orphans), and prereq DAG (no cycles)
const undirectedDegree = new Map<string, number>();
const prereqDeps = new Map<string, Set<string>>();
for (const slug of topics.keys()) {
  undirectedDegree.set(slug, 0);
  prereqDeps.set(slug, new Set());
}

let edgeCount = 0;
for (const [slug, meta] of topics.entries()) {
  for (const edge of meta.edges ?? []) {
    edgeCount++;
    if (!VALID_EDGE_TYPES.has(edge.type)) {
      errors.push(`Topic "${slug}" has invalid edge type "${edge.type}".`);
    }
    if (edge.to === slug) {
      errors.push(`Topic "${slug}" has a self-loop edge.`);
    }
    if (!topics.has(edge.to)) {
      errors.push(`Topic "${slug}" has edge pointing to missing topic "${edge.to}".`);
      continue;
    }
    undirectedDegree.set(slug, (undirectedDegree.get(slug) ?? 0) + 1);
    undirectedDegree.set(edge.to, (undirectedDegree.get(edge.to) ?? 0) + 1);

    if (edge.type === 'prereq') {
      prereqDeps.get(slug)?.add(edge.to);
    } else if (edge.type === 'unlocks') {
      prereqDeps.get(edge.to)?.add(slug);
    }
  }
}

for (const [slug, deg] of undirectedDegree.entries()) {
  if (deg === 0) {
    errors.push(`Orphan topic detected: "${slug}" has no incoming or outgoing edges.`);
  }
}

// Cycle detection on prerequisite DAG (DFS 3-color)
const color = new Map<string, 0 | 1 | 2>();
const stack: string[] = [];

function dfs(node: string): boolean {
  color.set(node, 1);
  stack.push(node);
  for (const dep of prereqDeps.get(node) ?? []) {
    const state = color.get(dep) ?? 0;
    if (state === 1) {
      const cycleStart = stack.indexOf(dep);
      errors.push(`Prerequisite cycle detected: ${[...stack.slice(cycleStart), dep].join(' -> ')}`);
      return true;
    }
    if (state === 0 && dfs(dep)) return true;
  }
  stack.pop();
  color.set(node, 2);
  return false;
}

for (const slug of topics.keys()) {
  if ((color.get(slug) ?? 0) === 0) dfs(slug);
}

// Validate learning paths
for (const path of paths) {
  if (!path.id || !path.title || !Array.isArray(path.topics) || path.topics.length === 0) {
    errors.push(`Invalid learning path entry: ${JSON.stringify(path.id)}`);
    continue;
  }
  if (!path.shortTitle || typeof path.shortTitle !== 'string') {
    errors.push(`Path "${path.id}" is missing a valid shortTitle.`);
  }
  if (!path.colorLight || typeof path.colorLight !== 'string') {
    errors.push(`Path "${path.id}" is missing a valid colorLight.`);
  }
  if (!path.colorDark || typeof path.colorDark !== 'string') {
    errors.push(`Path "${path.id}" is missing a valid colorDark.`);
  }
  const seen = new Set<string>();
  for (const slug of path.topics) {
    if (!topics.has(slug)) {
      errors.push(`Path "${path.id}" references missing topic "${slug}".`);
    }
    if (seen.has(slug)) {
      errors.push(`Path "${path.id}" contains duplicate topic "${slug}".`);
    }
    seen.add(slug);
  }
}

if (errors.length > 0) {
  console.error(`Graph validation failed with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(`  ✗ ${err}`);
  }
  process.exit(1);
}

const liveCount = [...topics.values()].filter((t) => t.status === 'live').length;
const plannedCount = topics.size - liveCount;
console.log(
  `✓ Graph valid: ${topics.size} topics (${liveCount} live, ${plannedCount} planned), ` +
    `${edgeCount} edges, ${categories.length} categories, ${paths.length} paths, 0 cycles, 0 orphans.`,
);
