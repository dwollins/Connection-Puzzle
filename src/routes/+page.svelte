<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import GameBoard from '$lib/components/GameBoard.svelte';
  import AuthButtons from '$lib/components/AuthButtons.svelte';
  import LeftDrawer from '$lib/components/LeftDrawer.svelte';
  import CompletedRunsSync from '$lib/components/CompletedRunsSync.svelte';

  import { db } from '$lib/firebase';
  import { collection, getDocs, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';

  import type { SavedState, LocalRow, PuzzleMeta, MergedRow } from '$lib/types';
  import { mergeLists } from '$lib/utils/mergePuzzles';

  // -------- State --------
  let lastId: string | null = null;

  // Local-only buckets
  let inProgressLocal: LocalRow[] = [];
  let completedLocal: LocalRow[] = [];   // kept in sync by CompletedRunsSync
  let recentRemote: PuzzleMeta[] = [];
  let loadErr = '';

  let mergedRecent: MergedRow[] = [];
  let mergedCompleted: MergedRow[] = [];

  let playingId: string | null = null;
  let playingTitle = '';
  let playingAuthor = '';

  // Drawer visibility + section collapse states
  let drawerOpen = true;          // default open
  let collapsedCreate = true;
  let collapsedRecent = true;
  let collapsedCompleted = true;

  // -------- Navigation helpers --------
  function hardNav(href: string) {
    window.location.assign(href);
  }
  function resumeId(id: string) {
    hardNav(`/?custom=1&id=${encodeURIComponent(id)}`);
  }

  // -------- Tutorial detection helper (title rule) --------
  function isTutorialTitle(t: string | undefined) {
    return (t ?? '').trim().toLowerCase().startsWith('tutorial:');
  }

  // -------- Local scanning (in-progress from localStorage) --------
  function scanLocal() {
    inProgressLocal = [];
    // keep whatever cloud populated for completedLocal
    let latest = 0;
    lastId = null;

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith('connections:')) continue;

      const raw = localStorage.getItem(k);
      if (!raw) continue;

      try {
        const data: SavedState = JSON.parse(raw);
        const ts = Number(data.ts) || 0;
        const id = k.replace('connections:', '');
        const title =
          (data?.run?.title?.toString?.() as string | undefined) ||
          (data?.title?.toString?.() as string | undefined) ||
          '(untitled)';

        if (ts > latest) {
          latest = ts;
          lastId = id;
        }

        const row: LocalRow = { id, when: ts, title };

        // Only track *in-progress* here; completed comes from cloud
        if (!data?.run?.completed) {
          inProgressLocal.push(row);
        }
      } catch {
        // ignore malformed entries
      }
    }

    inProgressLocal.sort((a, b) => b.when - a.when);
  }

  // -------- Remote recent --------
  async function loadRecentRemote() {
    try {
      const qy = query(collection(db, 'puzzles'), orderBy('createdAt', 'desc'), limit(10));
      const snap = await getDocs(qy);
      recentRemote = snap.docs.map((d) => {
        const x = d.data() as any;
        return {
          id: d.id,
          title: String(x?.title ?? ''),
          author: String(x?.author ?? ''),
          createdAt: x?.createdAt
        };
      });
    } catch (e) {
      loadErr = 'Could not fetch recent puzzles (is the emulator running?)';
      recentRemote = [];
      console.warn('[Home] loadRecentRemote failed:', e);
    }
  }

  // Notes for empty states when items are hidden as tutorials
  let completedHiddenNote = '';
  let recentHiddenNote = '';

  function rebuildMerged() {
    // 1) Completed list: filter out tutorials
    const tutorialCompletedCount = completedLocal.filter((r) => isTutorialTitle(r.title)).length;
    const filteredCompletedLocal = completedLocal.filter((r) => !isTutorialTitle(r.title));

    // 2) Recent list inputs (in‑progress local + remote): filter out tutorials
    const tutorialInProgressHidden = inProgressLocal.filter((r) => isTutorialTitle(r.title)).length;
    const filteredInProgressLocal = inProgressLocal.filter((r) => !isTutorialTitle(r.title));

    const tutorialRemoteHidden = recentRemote.filter((r) => isTutorialTitle(r.title)).length;
    const filteredRecentRemote = recentRemote.filter((r) => !isTutorialTitle(r.title));

    // 3) Merge with filtered sources
    const { recent, completed } = mergeLists(filteredInProgressLocal, filteredCompletedLocal, filteredRecentRemote);
    mergedRecent = recent;
    mergedCompleted = completed;

    // 4) Friendly notes if lists are empty *because* tutorials were hidden
    completedHiddenNote =
      mergedCompleted.length === 0 && tutorialCompletedCount > 0
        ? 'Tutorial completions are hidden'
        : '';

    recentHiddenNote =
      mergedRecent.length === 0 && (tutorialInProgressHidden > 0 || tutorialRemoteHidden > 0)
        ? 'Tutorial puzzles are hidden'
        : '';
  }

  // -------- Playing header --------
  async function hydratePlayingHeaderFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    playingId = id;

    if (!id) {
      playingTitle = '';
      playingAuthor = '';
      return;
    }

    try {
      const ref = doc(db, 'puzzles', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data() as any;
        playingTitle = String(data?.title ?? '') || '(untitled)';
        playingAuthor = String(data?.author ?? '');
        return;
      }
    } catch (e) {
      console.warn('[Home] Failed to fetch puzzle meta from Firestore:', e);
    }

    try {
      const raw = localStorage.getItem(`connections:${id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        playingTitle =
          parsed?.run?.title?.toString?.() ||
          parsed?.title?.toString?.() ||
          '(untitled)';
        playingAuthor = '';
      }
    } catch {
      // ignore
    }
  }

  function scrollTopNow() {
    try { history.scrollRestoration = 'manual'; } catch {}
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    });
  }

  let pollId: number | null = null;

  onMount(async () => {
    scanLocal();
    await loadRecentRemote();
    await hydratePlayingHeaderFromUrl();
    rebuildMerged();

    // keep the local in-progress fresh
    pollId = window.setInterval(() => {
      scanLocal();
      rebuildMerged();
    }, 1500);

    if (playingId) scrollTopNow();
  });

  onDestroy(() => {
    if (pollId) window.clearInterval(pollId);
  });

  function onPopstate() {
    hydratePlayingHeaderFromUrl().then(() => {
      if (playingId) scrollTopNow();
      scanLocal();
      rebuildMerged();
    });
  }

  // callback when the create form saves successfully
  function handleSubmitted(newId: string) {
    hardNav('/?custom=1&id=' + newId);
  }
</script>

<svelte:window
  on:popstate={onPopstate}
  on:focus={() => { scanLocal(); rebuildMerged(); }}
  on:visibilitychange={() => { scanLocal(); rebuildMerged(); }}
/>

<!-- Headless sync component: keeps completedLocal in sync from Firestore -->
<CompletedRunsSync bind:completedLocal on:changed={rebuildMerged} />

<!-- Top App Bar (simple) -->
<header class="sticky top-0 z-30 bg-white/90 backdrop-blur border-b">
  <div class="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
    <h1 class="text-2xl font-bold">Connections Game</h1>
    <div class="glass px-3 py-1.5 rounded-xl">
      <AuthButtons />
    </div>
  </div>
</header>

<!-- Body: left rail with button + drawer; main content to the right -->
<div class="flex">
  <!-- Left rail -->
  <div class="flex flex-col">
    <div class="px-3 py-3">
      <button
        type="button"
        class="btn btn-ghost px-3 py-2 rounded-md"
        aria-label="Toggle drawer"
        aria-controls="left-drawer"
        aria-expanded={drawerOpen}
        on:click={() => (drawerOpen = !drawerOpen)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span class="ml-2 font-medium">Puzzles</span>
      </button>
    </div>

    <LeftDrawer
      bind:open={drawerOpen}
      bind:collapsedCreate
      bind:collapsedRecent
      bind:collapsedCompleted
      recent={mergedRecent}
      completed={mergedCompleted}
      recentEmptyNote={recentHiddenNote}
      completedEmptyNote={completedHiddenNote}
      onResume={resumeId}
      onSubmitted={handleSubmitted}
    />
  </div>

  <!-- Main column -->
  <div class="flex-1">
    <div class="mx-auto max-w-6xl px-4 py-4">
      <main class="flex-1">
        {#if playingId}
          <section class="mb-6" id="active-board">
            <div class="board-banner mb-4">
              <div class="text-lg font-semibold">{playingTitle || '(untitled)'}</div>
              {#if playingAuthor}
                <div class="text-sm text-slate-700">by {playingAuthor}</div>
              {/if}
            </div>
            <div class="mx-auto max-w-[48rem]">
              <GameBoard showBanner={false} />
            </div>
          </section>
        {:else}
          <section id="demo-board">
            <div class="mx-auto max-w-[48rem]">
              <GameBoard showBanner={false} />
            </div>
          </section>
        {/if}
      </main>
    </div>
  </div>
</div>
