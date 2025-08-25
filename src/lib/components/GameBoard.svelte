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
  import { saveRun, loadRun, type RunSnapshot } from '$lib/persistence';

  export let showBanner: boolean = true;

  let words: string[] = [];
  let customTitle = '';
  let customAuthor = '';
  let groupDescriptions: string[] = [];
  let isCustom = false;
  let fresh = false;
  let puzzleId: string | null = null;
  let tutorialMode = false;           // mark tutorial runs
  let completedLatched = false;       // NEW: once true, never goes back to false for this session
  // --- NEW: stable IDs per tile (kept in lockstep with words) ---
  let wordIds: string[] = [];

  function makeIds(src: string[]) {
    // stable & unique even with duplicate words
    return src.map((w, i) => `${w.toLowerCase()}::${i}`);
  }

  function shuffleWordsAndIds(wordsArr: string[], idsArr: string[]) {
    const keys = wordsArr.map(() => Math.random() * 100000 + Math.random());
    const zipped = wordsArr.map((w, i) => ({ w, id: idsArr[i], k: keys[i] }));
    zipped.sort((a, b) => a.k - b.k);
    for (let i = 0; i < zipped.length; i++) {
      wordsArr[i] = zipped[i].w;
      idsArr[i]   = zipped[i].id;
    }
  }

  function idsToIndices(ids: string[]): number[] {
    const map = new Map<string, number>();
    wordIds.forEach((id, i) => map.set(id, i));
    return ids
      .map((id) => map.get(id))
      .filter((i): i is number => typeof i === 'number' && i >= 0);
  }

  function shuffleArray<T>(array: T[]): T[] {
    return array
      .map((value) => ({ value, sort: Math.random() * 100000 + Math.random() }))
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

  function currentPuzzleId(): string | null {
    const params = $page.url.searchParams;
    return params.get('id');
  }

  let saveTimer: any = null;
  function queueSave(fn: () => void, ms = 250) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(fn, ms);
  }

  // CHANGED: compute completed with a latch; return tutorial top-level flag
  function snapshot(): RunSnapshot & { tutorial?: boolean } {
    const completed =
      completedLatched || !!$runMeta?.completed || ($foundIndices?.length ?? 0) >= 4; // NEW

       return {
      run: {
        title: $runMeta?.title ?? customTitle ?? '',
        author: $runMeta?.author ?? customAuthor ?? '',
        moves: $runMeta?.moves ?? 0,
        completed,
        selectedIndices: $selectedIndices ?? [],     // keep for back-compat
        foundIndices: $foundIndices ?? [],           // keep for back-compat

        // NEW: ID-based state that survives shuffles
        selectedIds: Array.isArray($selectedIndices)
          ? $selectedIndices.map((i) => wordIds[i]).filter(Boolean)
          : [],
        foundIds: Array.isArray($foundIndices)
          ? $foundIndices.map((grp) => (grp || []).map((i) => wordIds[i]).filter(Boolean))
          : []
      },
      ts: Date.now(),
      tutorial: tutorialMode ? true : undefined
    };

  }

  // CHANGED: compute the snapshot *inside* the timeout so it can’t be stale
  $: (function autosave() {
    const id = currentPuzzleId();
    if (!id) return;
    $selectedIndices, $foundIndices, $runMeta; // reactive deps
    queueSave(() => {
      const snap = snapshot();                 // NEW: compute at fire time
      void saveRun(id, snap);
    }, 250);
  })();

  onMount(async () => {
    const q = $page.url.searchParams;
    isCustom = q.get('custom') === '1';
    fresh = q.get('fresh') === '1';
    puzzleId = q.get('id');
    tutorialMode = q.get('tutorial') === '1';

    if (fresh) {
      completedLatched = false;               // NEW: reset latch on fresh start
      clearProgress();
    }

    if (isCustom && puzzleId) {
      try {
        const ref = doc(db, 'puzzles', puzzleId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data() as any;

          const groups: string[][] = Array.isArray(data.groups)
            ? data.groups.map((g: any) => (Array.isArray(g?.words) ? g.words : g))
            : [];

          const flat = groups.flat();
          customTitle = data.title ?? '';
          customAuthor = data.author ?? '';
          groupDescriptions = data.descriptions ?? [];

          correctGroups.set(groups);
           // NEW: seed words + ids, then shuffle them together
          const wordsSeed = [...flat];
          const idsSeed   = makeIds(flat);
          shuffleWordsAndIds(wordsSeed, idsSeed);
          allWords.set(wordsSeed);
          wordIds = idsSeed;



          runMeta.set({
            puzzleId,
            title: customTitle,
            author: customAuthor,
            moves: 0,
            completed: false
          } as RunMeta);

                    if (!fresh) {
            const saved = await loadRun(puzzleId);
            if (saved?.run) {
              // NEW: prefer ID-based restore, fallback to indices (back-compat)
              const selIds = Array.isArray(saved.run.selectedIds) ? saved.run.selectedIds : [];
              const fndIds = Array.isArray(saved.run.foundIds) ? saved.run.foundIds : [];

              if (selIds.length > 0) {
                selectedIndices.set(idsToIndices(selIds));
              } else {
                selectedIndices.set(saved.run.selectedIndices ?? []);
              }

              if (fndIds.length > 0) {
                const groupsAsIdx = fndIds.map((grp) => idsToIndices(Array.isArray(grp) ? grp : []));
                foundIndices.set(groupsAsIdx);
              } else {
                foundIndices.set(saved.run.foundIndices ?? []);
              }

              runMeta.update((r) => ({
                ...r,
                title: saved.run?.title ?? r?.title ?? customTitle ?? '',
                author: saved.run?.author ?? r?.author ?? customAuthor ?? '',
                moves: saved.run?.moves ?? r?.moves ?? 0,
                completed: !!saved.run?.completed
              }));
              completedLatched = !!saved.run.completed;
            } else {
              completedLatched = false;
            }
          }


          if (tutorialMode) {
            setTimeout(autoPlayTutorial, 500);
          }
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
    const nextWords = [...$allWords];
    const nextIds   = [...wordIds];
    shuffleWordsAndIds(nextWords, nextIds);
    allWords.set(nextWords);
    wordIds = nextIds;
    selectedIndices.set([]);
  }


  // Validate selections and mark completion
  $: if ($selectedIndices.length === 4) {
    const selectedWords = $selectedIndices.map((i) => $allWords[i]);
    const isCorrect = $correctGroups.some((g) => arraysEqualIgnoringOrder(g, selectedWords));

    runMeta.update((r) => ({ ...r, moves: (r?.moves ?? 0) + 1 }));

    if (isCorrect) {
      foundIndices.update((f) => [...f, $selectedIndices]);
      selectedIndices.set([]);

      const nowCompleted = $foundIndices.length + 1 >= 4;
      if (nowCompleted) {
        runMeta.update((r) => ({ ...r, completed: true }));
        completedLatched = true;

        clearTimeout(saveTimer);  
        
        // NEW: lock it in

        // Immediate final write with the *latched* snapshot
        const id = currentPuzzleId();
        if (id) {
          try { void saveRun(id, snapshot()); } catch {}
        }
      }
    } else {
      selectedIndices.set([]);
    }
  }

  // -------- Tutorial autoplay --------
  function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

  async function autoPlayTutorial() {
    try {
      for (const group of $correctGroups) {
        const idxs = group.map((w) => $allWords.findIndex((x) => x.toLowerCase() === w.toLowerCase()));
        if (idxs.some((i) => i < 0)) continue;

        selectedIndices.set([]);
        for (const i of idxs) {
          selectedIndices.update((arr) => (arr.includes(i) ? arr : [...arr, i]));
          await sleep(250);
        }
        await sleep(400);
      }
    } catch (e) {
      console.warn('[Tutorial] autoplay failed:', e);
    }
  }
</script>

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
    <WordCard word={word} index={i} disabled={$foundIndices.some((g) => g.includes(i))} />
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

