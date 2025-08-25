export type SavedState = {
  ts: number;
  title?: string;
  run?: { completed?: boolean; title?: string };
};

export type LocalRow = { id: string; when: number; title: string };

export type PuzzleMeta = {
  id: string;
  title: string;
  author?: string;
  createdAt?: any;
};

export type MergedRow = {
  id: string;
  title: string;
  author?: string;
  when: number; // ms epoch, for sorting
  source: 'local' | 'remote' | 'both';
};
