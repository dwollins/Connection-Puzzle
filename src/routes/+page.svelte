<script lang="ts">
  import { onMount } from 'svelte';
  import GameBoard from '$lib/components/GameBoard.svelte';
  import AuthButtons from '$lib/components/AuthButtons.svelte';

  import { db } from '$lib/firebase';
  import { collection, getDocs, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';

  // -------- Types --------
  type SavedState = {
    ts: number;
    title?: string;
    run?: { completed?: boolean; title?: string };
  };

  type LocalRow = { id: string; when: number; title: string };

  type PuzzleMeta = {
    id: string;
    title: string;
    author?: string;
    createdAt?: any;
  };

  // -------- State --------
  let lastId: string | null = null;
  let inProgressLocal: LocalRow[] = [];
  let completedLocal: LocalRow[] = [];
  let recentRemote: PuzzleMeta[] = [];
  let loadErr = '';

  // “Now playing” info (shown when URL has ?id=...)
  let playingId: string | null = null;
  let playingTitle = '';
  let playingAuthor = '';

  // -------- Hard navigation helper (bypasses any SPA interception) --------
  function hardNav(href: string) {
    window.location.assign(href);
  }

  function resumeId(id: string) {
    hardNav(`/?custom=1&id=${encodeURIComponent(id)}`);
  }

  function startFreshId(id: string) {
    hardNav(`/?custom=1&id=${encodeURIComponent(id)}&fresh=1`);
  }

  function resumeLast() {
    if (lastId) resumeId(lastId);
  }

  // -------- Local storage scanning (resume lists) --------
  function scanLocal() {
    inProgressLocal = [];
    completedLocal = [];
    lastId = null;

    let latest = 0;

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

        if (data?.run?.completed) {
          completedLocal.push(row);
        } else {
          inProgressLocal.push(row);
        }
      } catch {
        // ignore malformed entries
      }
    }

    inProgressLocal.sort((a, b) => b.when - a.when);
    completedLocal.sort((a, b) => b.when - a.when);
  }

  // -------- Firestore (recent puzzles) --------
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

  // -------- Playing header (title above board) --------
  async function hydratePlayingHeaderFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    playingId = id;

    if (!id) {
      playingTitle = '';
      playingAuthor = '';
      return;
    }

    // 1) Try Firestore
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

    // 2) Fallback to localStorage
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

  onMount(async () => {
    scanLocal();
    await loadRecentRemote();
    await hydratePlayingHeaderFromUrl();
    if (playingId) window.scrollTo({ top: 0, behavior: 'auto' });
  });
</script>

<main class="p-4 max-w-4xl mx-auto">
  <h1 class="text-3xl font-bold mb-4">Connections Game</h1>

  <!-- 🔐 Sign-in / Sign-out -->
  <div class="mb-6">
    <AuthButtons />
  </div>

  <!-- If a puzzle is active, show it first at the top -->
  {#if playingId}
    <section class="mb-6" id="active-board">
      <div class="mb-4 bg-yellow-100 border rounded p-3">
        <div class="text-lg font-semibold">{playingTitle || '(untitled)'}</div>
        {#if playingAuthor}
          <div class="text-sm text-slate-700">by {playingAuthor}</div>
        {/if}
      </div>
      <!-- Hide the internal banner inside GameBoard to avoid duplicates -->
      <GameBoard showBanner={false} />
    </section>
  {/if}

  <!-- Primary actions -->
  <div class="flex flex-wrap items-center gap-3 mb-6">
    <a
      href="/create"
      class="inline-block bg-emerald-600 text-white px-4 py-2 rounded hover:opacity-90"
      >➕ Create New Puzzle</a
    >

    {#if lastId}
      <button
        type="button"
        class="bg-indigo-600 text-white px-4 py-2 rounded hover:opacity-90"
        on:click={resumeLast}
      >
        ▶ Resume last puzzle
      </button>
    {/if}

   
  </div>

  {#if inProgressLocal.length}
    <section class="mb-6">
      <h2 class="text-lg font-semibold mb-2">Continue where you left off</h2>
      <ul class="space-y-2">
        {#each inProgressLocal as it}
          <li class="flex items-center justify-between border rounded p-2">
            <span class="truncate">
              <span class="font-medium">{it.title}</span>
            </span>
            <div class="flex gap-2">
              <button
                type="button"
                class="px-3 py-1 rounded bg-indigo-600 text-white"
                on:click={() => resumeId(it.id)}
              >
                Resume
              </button>
              <button
                type="button"
                class="px-3 py-1 rounded bg-slate-700 text-white"
                on:click={() => startFreshId(it.id)}
              >
                Start fresh
              </button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if completedLocal.length}
    <section class="mb-6">
      <h2 class="text-lg font-semibold mb-2">Completed puzzles (this browser)</h2>
      <ul class="space-y-2">
        {#each completedLocal as it}
          <li class="flex items-center justify-between border rounded p-2">
            <span class="truncate">
              <span class="font-medium">{it.title}</span>
            </span>
            <button
              type="button"
              class="px-3 py-1 rounded bg-slate-700 text-white"
              on:click={() => startFreshId(it.id)}
            >
              Play again
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="mb-6">
    <h2 class="text-lg font-semibold mb-2">Recent puzzles</h2>
    {#if loadErr}<p class="text-red-600 mb-2">{loadErr}</p>{/if}
    {#if recentRemote.length === 0}
      <p class="text-slate-500">No puzzles found yet.</p>
    {:else}
      <ul class="space-y-2">
        {#each recentRemote as p}
          <li class="flex items-center justify-between border rounded p-2">
            <div class="truncate">
              <div class="font-medium">{p.title || '(untitled)'}</div>
              {#if p.author}<div class="text-sm text-slate-600">by {p.author}</div>{/if}
            </div>
            <div class="flex gap-2">
              <button
                type="button"
                class="px-3 py-1 rounded bg-emerald-600 text-white"
                on:click={() => startFreshId(p.id)}
              >
                Start
              </button>
              <button
                type="button"
                class="px-3 py-1 rounded bg-indigo-600 text-white"
                on:click={() => resumeId(p.id)}
              >
                Resume
              </button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <!-- If NO puzzle is active, keep the demo/current board at the bottom like before -->
  {#if !playingId}
    <section class="mt-6" id="demo-board">
      <GameBoard showBanner={false} />
    </section>
  {/if}
</main>
