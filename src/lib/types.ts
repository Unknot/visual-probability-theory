export type TopicStatus = 'live' | 'planned';

export type EdgeType =
  | 'prereq'
  | 'unlocks'
  | 'generalizes'
  | 'special_case'
  | 'bridge'
  | 'dual'
  | 'breaks_when';

export interface TopicEdge {
  to: string;
  type: EdgeType;
  label?: string;
}

export interface CategoryDef {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  colorLight: string;
  colorDark: string;
  anchor: [number, number, number];
}

export interface LearningPath {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  colorLight: string;
  colorDark: string;
  topics: string[];
}

export interface TopicPathMembership {
  path: LearningPath;
  ordinal: number;
  total: number;
}

export interface TopicMeta {
  id: string;
  title: string;
  shortTitle?: string;
  category: string;
  status: TopicStatus;
  metaphor: string;
  summary: string;
  signatureVisual: string;
  keyFormula?: string;
  tags: string[];
  edges: TopicEdge[];
  hub?: boolean;
}

export interface GraphLink {
  source: string;
  target: string;
  type: EdgeType;
  label?: string;
}

export interface ResolvedRelation {
  topic: TopicMeta;
  type: EdgeType;
  direction: 'outgoing' | 'incoming';
  label?: string;
}

export interface GraphModel {
  categories: CategoryDef[];
  categoryMap: Map<string, CategoryDef>;
  paths: LearningPath[];
  topics: TopicMeta[];
  topicMap: Map<string, TopicMeta>;
  links: GraphLink[];
  neighbors: Map<string, Set<string>>;
  relations: Map<string, ResolvedRelation[]>;
  topicPaths: Map<string, TopicPathMembership[]>;
  liveCount: number;
  plannedCount: number;
}

export type ToyMountFn = (container: HTMLElement) => (() => void) | void;

export interface LessonModule {
  mountToys: (root: HTMLElement) => () => void;
}
