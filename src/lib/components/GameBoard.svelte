<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import WordCard from './WordCard.svelte';
  import {
    allWords,
    selectedIndices,
    foundIndices,
    correctGroups,
    shuffleWords,
    clearProgress,
    runMeta,
    type RunMeta
  } from '$lib/stores/gameStore';
  import { doc, getDoc } from 'firebase/firestore';
  import { db } from '$lib/firebase';

  // NEW: allow parent to disable this component’s own banner
  export let showBanner: boolean = true;

  let words: string[] = [];
  let customTitle = '';
  let customAuthor = '';
  let groupDescriptions: string[] = [];
  let isCustom = false;
  let fresh = false;
  let puzzleId: string | null = null;

  function shuffleArray<T>(array: T[]): T[] {
    return array
      .map((value) => ({ value, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map(({ value }) => value);
  }

  function normalizeArray(arr: string[]) {
    return arr.map((w) => w.trim().toLowerCase()).sort();
  }

  function arraysEqualIgnoringOrder(a: string[], b: string[]) {
    if (a.length !== b.length) return false;
    const A = normalizeArray(a);
    const B = normalizeArray(b);
    return A.every((v, i) => v === B[i]);
  }

  function getGroupLabel(idxs: number[]) {
    const groupWords = idxs.map((i) => $allWords[i]);
    const normalized = normalizeArray(groupWords);
    for (let i = 0; i < $correctGroups.length; i++) {
      const correct = normalizeArray($correctGroups[i]);
      if (normalized.every((w, j) => w === correct[j])) {
        return groupDescriptions[i] || `Group ${i + 1}`;
      }
    }
    return 'Unknown Group';
  }

  $: words = $allWords;

  onMount(async () => {
    const q = $page.url.searchParams;
    isCustom = q.get('custom') === '1';
    fresh = q.get('fresh') === '1';
    puzzleId = q.get('id');

    if (fresh) {
      clearProgress();
    }

    if (isCustom && puzzleId) {
      try {
        const ref = doc(db, 'puzzles', puzzleId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as any;
          const groups: string[][] = data.groups?.map((g: any) => g.words ?? g) ?? [];
          const flat = groups.flat();
          customTitle = data.title ?? '';
          customAuthor = data.author ?? '';
          groupDescriptions = data.descriptions ?? [];

          correctGroups.set(groups);
          allWords.set(shuffleArray(flat));

          runMeta.set({
            puzzleId,
            title: customTitle,
            author: customAuthor,
            moves: 0,
            completed: false
          } as RunMeta);
        } else {
          shuffleWords();
        }
      } catch (e) {
        console.warn('Failed to fetch puzzle:', e);
        shuffleWords();
      }
    } else {
      shuffleWords();
    }
  });

  function reshuffle() {
    allWords.set(shuffleArray([...$allWords]));
    selectedIndices.set([]);
  }

  $: if ($selectedIndices.length === 4) {
    const selectedWords = $selectedIndices.map((i) => $allWords[i]);
    const isCorrect = $correctGroups.some((g) => arraysEqualIgnoringOrder(g, selectedWords));
    if (isCorrect) {
      foundIndices.update((f) => [...f, $selectedIndices]);
      selectedIndices.set([]);
    } else {
      selectedIndices.set([]);
    }
  }
</script>

<!-- Only render this banner if the parent didn’t ask us to hide it -->
{#if showBanner && (customTitle || customAuthor)}
  <div class="mb-4 bg-yellow-100 p-3 rounded shadow">
    {#if customTitle}<h2 class="text-xl font-semibold">{customTitle}</h2>{/if}
    {#if customAuthor}<p class="italic text-sm text-gray-700">By {customAuthor}</p>{/if}
  </div>
{/if}

<div class="flex gap-3 mb-4">
  <button class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700" on:click={reshuffle}>
    🔀 Shuffle
  </button>
  <button class="bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-800" on:click={clearProgress}>
    🧹 Clear
  </button>
</div>

<div class="grid grid-cols-4 gap-2">
  {#each words as word, i (i)}
    <WordCard
      word={word}
      index={i}
      disabled={$foundIndices.some((g) => g.includes(i))}
    />
  {/each}
</div>

<div class="mt-6">
  <h3 class="font-bold text-lg mb-2">Found Groups:</h3>
  {#each $foundIndices as idxGroup, gi (gi)}
    <div class="mb-2">
      <p class="font-semibold">{getGroupLabel(idxGroup)}</p>
      <p class="ml-2">{idxGroup.map((i) => $allWords[i]).join(', ')}</p>
    </div>
  {/each}
</div>




