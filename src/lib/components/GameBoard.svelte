<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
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
  let tutorialMode = false;
  let completedLatched = false;

  // Stable IDs per tile (kept in lockstep with words)
  let wordIds: string[] = [];

  // Guards
  let myPuzzleId: string | null = null; // id for this component instance
  let hydrating = true;                 // pause autosave until restore completes
  let destroyed = false;                // block saves after unmount

  // Mirrors (authoritative for saving)
  let selMirror: number[] = [];
  let foundMirror: number[][] = [];
  let metaMirror: RunMeta | null = null;

  // ---- Small coalescing scheduler for saves (prevents out-of-order/empty overwrites)
  let saveTimer: number | null = null;
  function scheduleSave(ms = 120) {
    if (destroyed || hydrating || !myPuzzleId) return;
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      console.debug('[GB:scheduleSave→flushNow]', { myPuzzleId, selMirror, foundMirror, metaMirror }); // 🔎
      flushNow();               // only the latest state is written
    }, ms);
  }

  function makeIds(src: string[]) {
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

  // Single-point save using mirrors
  function flushNow() {
    if (destroyed) return;
    const id = myPuzzleId || currentPuzzleId();
    if (!id) return;
    const snap = snapshotFromMirrors();
    console.debug('[GB:flushNow] saving', { id, snap }); // 🔎
    void saveRun(id, snap);
  }

  // Build snapshot **from mirrors** (avoids stale $store reads)
  function snapshotFromMirrors(): RunSnapshot & { tutorial?: boolean } {
    const completed =
      completedLatched || !!metaMirror?.completed || (foundMirror?.length ?? 0) >= 4;

    return {
      run: {
        title: metaMirror?.title ?? customTitle ?? '',
        author: metaMirror?.author ?? customAuthor ?? '',
        moves: metaMirror?.moves ?? 0,
        completed,

        // Back-compat
        selectedIndices: selMirror ?? [],
        foundIndices: foundMirror ?? [],

        // ID-based (survives shuffles)
        selectedIds: Array.isArray(selMirror)
          ? selMirror.map((i) => wordIds[i]).filter(Boolean)
          : [],
        foundIds: Array.isArray(foundMirror)
          ? foundMirror.map((grp) => (grp || []).map((i) => wordIds[i]).filter(Boolean))
          : []
      },
      ts: Date.now(),
      tutorial: tutorialMode ? true : undefined
    };
  }

  // Live subscriptions – save on ANY change (with “skip first” guards)
  let unsubSel: (() => void) | null = null;
  let unsubFound: (() => void) | null = null;
  let unsubMeta: (() => void) | null = null;

  let skipSelFirst = true;
  let skipFoundFirst = true;
  let skipMetaFirst = true;

  // Heartbeat autosave (extra safety)
  let heartbeat: number | null = null;

  onMount(async () => {
    const q = $page.url.searchParams;
    isCustom = q.get('custom') === '1';
    fresh = q.get('fresh') === '1';
    puzzleId = q.get('id');
    tutorialMode = q.get('tutorial') === '1';

    myPuzzleId = puzzleId;

    if (fresh) {
      completedLatched = false;
      clearProgress();
      console.debug('[GB:onMount] fresh start → cleared progress'); // 🔎
    }

    try {
      if (isCustom && myPuzzleId) {
        const ref = doc(db, 'puzzles', myPuzzleId);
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

          // seed words + ids, then shuffle them together
          const wordsSeed = [...flat];
          const idsSeed   = makeIds(flat);
          shuffleWordsAndIds(wordsSeed, idsSeed);
          allWords.set(wordsSeed);
          wordIds = idsSeed;

          runMeta.set({
            puzzleId: myPuzzleId,
            title: customTitle,
            author: customAuthor,
            moves: 0,
            completed: false,
            startedAt: Date.now()
          } as RunMeta);

          if (!fresh) {
            const saved = await loadRun(myPuzzleId);
            console.debug('[GB:onMount] loaded saved run', saved); // 🔎
            if (saved?.run) {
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
                ...(r ?? {}),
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
      } else {
        shuffleWords();
      }
    } catch (e) {
      console.warn('Failed to fetch puzzle:', e);
      shuffleWords();
    } finally {
      hydrating = false;
      console.debug('[GB:onMount] hydration complete; wiring subscriptions'); // 🔎

      // Wire up store subscriptions AFTER hydration; keep mirrors in sync
      unsubSel = selectedIndices.subscribe((v) => {
        selMirror = v;
        if (destroyed || hydrating || !myPuzzleId) return;
        if (skipSelFirst) { skipSelFirst = false; return; } // prevent initial empty overwrite
        console.debug('[GB:selectedIndices]', v); // 🔎
        scheduleSave();                // coalesced save on 1,2,3,4 selections
      });

      unsubFound = foundIndices.subscribe((v) => {
        foundMirror = v;
        if (destroyed || hydrating || !myPuzzleId) return;
        if (skipFoundFirst) { skipFoundFirst = false; return; } // prevent initial empty overwrite
        console.debug('[GB:foundIndices]', v); // 🔎
        scheduleSave();                // coalesced save when groups are found
      });

      unsubMeta = runMeta.subscribe((v) => {
        metaMirror = v;
        if (destroyed || hydrating || !myPuzzleId) return;
        if (skipMetaFirst) { skipMetaFirst = false; return; } // prevent initial empty overwrite
        console.debug('[GB:runMeta]', v); // 🔎
        scheduleSave();                // meta changes too
      });

      // Persist the restored/initial state once after hydration
      flushNow();

      // Heartbeat autosave each 800ms if there is anything selected or found
      heartbeat = window.setInterval(() => {
        if (destroyed || hydrating || !myPuzzleId) return;
        if ((selMirror?.length ?? 0) > 0 || (foundMirror?.length ?? 0) > 0) {
          console.debug('[GB:heartbeat] flush'); // 🔎
          flushNow();
        }
      }, 800);

      window.addEventListener('visibilitychange', onVis);
      window.addEventListener('beforeunload', onUnload);
    }
  });

  function onVis() {
    if (document.hidden) {
      console.debug('[GB:visibilitychange] hidden → flush'); // 🔎
      flushNow();
    }
  }
  function onUnload() {
    console.debug('[GB:beforeunload] flush'); // 🔎
    flushNow();
  }

  function reshuffle() {
    const nextWords = [...$allWords];
    const nextIds   = [...wordIds];
    shuffleWordsAndIds(nextWords, nextIds);
    allWords.set(nextWords);
    wordIds = nextIds;
    selectedIndices.set([]);
    console.debug('[GB:reshuffle] reshuffled and cleared selection'); // 🔎
    // mirrors update via subscribe; persist reshuffle
    scheduleSave(0);
  }

  // Validate selections and mark completion
  $: (async () => {
    if (selMirror.length !== 4 || hydrating || !myPuzzleId) return;

    // Save the exact 4-card state BEFORE resolution (immediate, not coalesced)
    console.debug('[GB:resolve-start] selectedIndices(4)=', selMirror, 'words=', selMirror.map(i => $allWords[i])); // 🔎
    flushNow();

    try {
      const selectedWords = selMirror.map((i) => $allWords[i]);
      const isCorrect = $correctGroups.some((g) => arraysEqualIgnoringOrder(g, selectedWords));

      runMeta.update((r) => ({ ...(r ?? {}), moves: (r?.moves ?? 0) + 1 }));

      if (isCorrect) {
        foundIndices.update((f) => [...f, selMirror]);
        selectedIndices.set([]);

        const nowCompleted = (foundMirror.length + 1) >= 4;
        if (nowCompleted) {
          runMeta.update((r) => ({ ...(r ?? {}), completed: true }));
          completedLatched = true;
        }
        console.debug('[GB:resolve-correct] foundIndices=', $foundIndices); // 🔎
      } else {
        selectedIndices.set([]);
        console.debug('[GB:resolve-wrong] cleared selection'); // 🔎
      }

      // Save the post-resolution state after stores settle (immediate)
      await tick();
      flushNow();
      await tick();
      flushNow();
    } catch (e) {
      console.warn('[GB:resolve-error]', e);
    }
  })();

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

  onDestroy(() => {
    destroyed = true;
    if (saveTimer) window.clearTimeout(saveTimer);
    if (unsubSel) unsubSel();
    if (unsubFound) unsubFound();
    if (unsubMeta) unsubMeta();
    if (heartbeat) window.clearInterval(heartbeat);
    window.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('beforeunload', onUnload);
    console.debug('[GB:onDestroy] cleaned up'); // 🔎
  });
</script>

{#if showBanner && (customTitle || customAuthor)}
  <div class="board-banner mb-4">
    {#if customTitle}<h2 class="text-xl font-semibold">{customTitle}</h2>{/if}
    {#if customAuthor}<p class="italic text-sm text-gray-700">By {customAuthor}</p>{/if}
  </div>
{/if}

<div class="flex gap-3 mb-4">
  <button class="btn btn-primary" on:click={reshuffle}>
    🔀 Shuffle
  </button>
  <button class="btn btn-secondary" on:click={clearProgress}>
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











