import categoriesRaw from '../../content/categories.json';
import pathsRaw from '../../content/paths.json';
import type {
  CategoryDef,
  GraphLink,
  GraphModel,
  LearningPath,
  LessonModule,
  ResolvedRelation,
  TopicMeta,
  TopicPathMembership,
} from './types';

const metaModules = import.meta.glob<TopicMeta>('../../content/topics/*/meta.json', {
  eager: true,
  import: 'default',
});

const lessonLoaders = import.meta.glob<string>('../../content/topics/*/lesson.md', {
  query: '?raw',
  import: 'default',
});

const toyLoaders = import.meta.glob<LessonModule>('../../content/topics/*/toys.ts');

let cachedModel: GraphModel | null = null;

export function getGraphModel(): GraphModel {
  if (cachedModel) return cachedModel;

  const categories = categoriesRaw as CategoryDef[];
  const categoryMap = new Map<string, CategoryDef>(categories.map((c) => [c.id, c]));
  const paths = pathsRaw as LearningPath[];

  const topics: TopicMeta[] = Object.values(metaModules).sort((a, b) =>
    a.title.localeCompare(b.title),
  );
  const topicMap = new Map<string, TopicMeta>(topics.map((t) => [t.id, t]));

  const links: GraphLink[] = [];
  const seenEdgeKey = new Set<string>();
  const neighbors = new Map<string, Set<string>>();
  const relations = new Map<string, ResolvedRelation[]>();
  const topicPaths = new Map<string, TopicPathMembership[]>();

  for (const t of topics) {
    neighbors.set(t.id, new Set());
    relations.set(t.id, []);
    topicPaths.set(t.id, []);
  }

  for (const path of paths) {
    const total = path.topics.length;
    path.topics.forEach((slug, idx) => {
      topicPaths.get(slug)?.push({
        path,
        ordinal: idx + 1,
        total,
      });
    });
  }

  for (const topic of topics) {
    for (const edge of topic.edges) {
      const target = topicMap.get(edge.to);
      if (!target) continue;

      const edgeKey = `${topic.id}|${edge.to}|${edge.type}`;
      if (!seenEdgeKey.has(edgeKey)) {
        seenEdgeKey.add(edgeKey);
        links.push({
          source: topic.id,
          target: edge.to,
          type: edge.type,
          label: edge.label,
        });
      }

      neighbors.get(topic.id)?.add(edge.to);
      neighbors.get(edge.to)?.add(topic.id);

      relations.get(topic.id)?.push({
        topic: target,
        type: edge.type,
        direction: 'outgoing',
        label: edge.label,
      });

      relations.get(edge.to)?.push({
        topic,
        type: edge.type,
        direction: 'incoming',
        label: edge.label,
      });
    }
  }

  const liveCount = topics.filter((t) => t.status === 'live').length;
  const plannedCount = topics.length - liveCount;

  cachedModel = {
    categories,
    categoryMap,
    paths,
    topics,
    topicMap,
    links,
    neighbors,
    relations,
    topicPaths,
    liveCount,
    plannedCount,
  };
  return cachedModel;
}

export async function loadLessonMarkdown(slug: string): Promise<string | null> {
  const key = `../../content/topics/${slug}/lesson.md`;
  const loader = lessonLoaders[key];
  if (!loader) return null;
  return loader();
}

export async function loadLessonToys(slug: string): Promise<LessonModule | null> {
  const key = `../../content/topics/${slug}/toys.ts`;
  const loader = toyLoaders[key];
  if (!loader) return null;
  return loader();
}
