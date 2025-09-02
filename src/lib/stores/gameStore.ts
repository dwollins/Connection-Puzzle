//src\lib\stores\gamestore.ts

import { writable, type Writable } from 'svelte/store';

/** ===== Stores ===== **/
export const allWords: Writable<string[]> = writable([]);
export const selectedIndices: Writable<number[]> = writable([]);
export const foundIndices: Writable<number[][]> = writable([]);
export const correctGroups: Writable<string[][]> = writable<string[][]>([
  ['red', 'blue', 'green', 'yellow'],
  ['cat', 'dog', 'mouse', 'rabbit'],
  ['piano', 'guitar', 'drums', 'violin'],
  ['car', 'bus', 'bike', 'train']
]);

// 🔹 NEW: a tiny “signal” store that bumps every time a tile toggles.
// GameBoard will subscribe to this to flush a save immediately on click.
export const selectionTouch: Writable<number> = writable(0);

export type RunMeta = {
  puzzleId: string;
  title?: string;
  startedAt: number;
  finishedAt?: number;
  moves: number;
  completed: boolean;
};
export const runMeta: Writable<RunMeta | null> = writable(null);

/** ===== Helpers ===== **/
function shuffle<T>(arr: T[]) {
  return [...arr]
    .map((v) => ({ v, s: Math.random() }))
    .sort((a, b) => a.s - b.s)
    .map(({ v }) => v);
}

/** ===== Public API ===== **/
export function setCorrectGroups(groups: string[][]) {
  correctGroups.set(groups);
  selectedIndices.set([]);
  foundIndices.set([]);
  const flat = groups.flat();
  allWords.set(shuffle(flat));
}

export function shuffleWords() {
  let words: string[] = [];
  allWords.subscribe((w) => (words = w))();
  if (!words.length) {
    let groups: string[][] = [];
    correctGroups.subscribe((g) => (groups = g))();
    words = groups.flat();
  }
  allWords.set(shuffle(words));
  selectedIndices.set([]);
  foundIndices.set([]);
}

export function clearProgress() {
  selectedIndices.set([]);
  foundIndices.set([]);
}

export function incrementMove() {
  runMeta.update((m) => (m ? { ...m, moves: m.moves + 1 } : m));
}

export function markCompleted() {
  runMeta.update((m) => (m ? { ...m, completed: true, finishedAt: Date.now() } : m));
}

/** ===== Local persistence (fallback / guest mode) ===== **/
type SaveShape = {
  ts: number;
  words: string[];
  selected: number[];
  found: number[][];
  run: RunMeta | null;
  title?: string;
};

export function currentSavePayload(): SaveShape {
  let words: string[] = [];
  let sel: number[] = [];
  let found: number[][] = [];
  let runVal: RunMeta | null = null;

  allWords.subscribe((w) => (words = w))();
  selectedIndices.subscribe((s) => (sel = s))();
  foundIndices.subscribe((f) => (found = f))();
  runMeta.subscribe((r) => (runVal = r))();

  return {
    ts: Date.now(),
    words,
    selected: sel,
    found,
    run: runVal,
    title: runVal?.title ?? undefined
  };
}

export function saveState(puzzleId: string) {
  const payload = currentSavePayload();
  try {
    localStorage.setItem('connections:' + puzzleId, JSON.stringify(payload));
  } catch {
    /* ignore quota errors */
  }
}

export function restoreState(puzzleId: string): boolean {
  try {
    const raw = localStorage.getItem('connections:' + puzzleId);
    if (!raw) return false;
    const data = JSON.parse(raw) as SaveShape;
    if (!data || !Array.isArray(data.words)) return false;

    allWords.set(data.words);
    selectedIndices.set(Array.isArray(data.selected) ? data.selected : []);
    foundIndices.set(Array.isArray(data.found) ? data.found : []);
    runMeta.set(data.run ?? null);
    return true;
  } catch {
    return false;
  }
}

