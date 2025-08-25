// src/lib/tutorial/autoPlay.ts
import {
  allWords,
  correctGroups,
  selectedIndices,
  foundIndices
} from '$lib/stores/gameStore';

type AutoPlayOptions = {
  delayMs?: number;   // delay between clicks
  groupPauseMs?: number; // pause after each group resolves
};

export async function runAutoPlay(opts: AutoPlayOptions = {}) {
  const delayMs = opts.delayMs ?? 350;
  const groupPauseMs = opts.groupPauseMs ?? 500;

  const $allWords = getStore(allWords);
  const $correctGroups = getStore(correctGroups);

  // Resolve each group by selecting the indices of its words in the current board
  for (const group of $correctGroups) {
    const indices: number[] = group.map((w) => indexOfWord($allWords, w)).filter((i) => i >= 0);

    // Click each index with a delay
    for (const i of indices) {
      selectedIndices.update((arr) => {
        // if this index was already found as part of a solved group, skip
        const solved = getStore(foundIndices).some((g) => g.includes(i));
        if (solved) return arr;
        return [...arr.filter((x) => x !== i), i].slice(-4);
      });
      await sleep(delayMs);
    }
    // Give the app a moment to mark the group as found and clear selection
    await sleep(groupPauseMs);
  }
}

function indexOfWord(words: string[], w: string) {
  const needle = (w ?? '').trim().toLowerCase();
  return words.findIndex((x) => (x ?? '').trim().toLowerCase() === needle);
}
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
function getStore<T>(store: { subscribe: (fn: (v: T) => void) => () => void }): T {
  let value!: T;
  const unsub = store.subscribe((v) => (value = v));
  unsub();
  return value;
}
