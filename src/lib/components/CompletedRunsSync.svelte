<script lang="ts">
  import { onMount, onDestroy, createEventDispatcher } from 'svelte';
  import { db } from '$lib/firebase';
  import { collection, onSnapshot, type Unsubscribe } from 'firebase/firestore';
  import { authReady, currentUser } from '$lib/stores/auth';
  import type { LocalRow } from '$lib/types';

  // Parent binds to this; we write into it.
  export let completedLocal: LocalRow[] = [];

  const dispatch = createEventDispatcher();

  function toMillis(ts: any): number {
    if (ts && typeof ts === 'object' && typeof ts.seconds === 'number') {
      return ts.seconds * 1000 + (ts.nanoseconds ? Math.floor(ts.nanoseconds / 1e6) : 0);
    }
    if (typeof ts === 'number') return ts;
    if (ts instanceof Date) return ts.getTime();
    return 0;
  }

  let unsub: Unsubscribe | null = null;

  function subscribe(uid: string) {
    if (unsub) { unsub(); unsub = null; }

    unsub = onSnapshot(collection(db, 'users', uid, 'runs'), (snap) => {
      const rows: LocalRow[] = [];
      snap.forEach((d) => {
        const data: any = d.data() ?? {};
        const r = data.run ?? {};

        // ✅ must be completed
        const done = !!r.completed || !!data.completed;
        if (!done) return;

        // ✅ exclude tutorials
        const titleRaw =
          (r.title?.toString?.() as string | undefined) ||
          (data.title?.toString?.() as string | undefined) ||
          '';
        const isTutorial = data.tutorial === true || /^tutorial:/i.test(titleRaw.trim());
        if (isTutorial) return;

        const when =
          (typeof data.ts === 'number' && data.ts) ||
          toMillis(data.updatedAt) ||
          toMillis(data.createdAt) ||
          Date.now();

        rows.push({
          id: d.id,
          title: titleRaw || '(untitled)',
          when
        });
      });

      rows.sort((a, b) => b.when - a.when);
      completedLocal = rows;
      dispatch('changed');
    });
  }

  onMount(() => {
    if ($authReady && $currentUser) subscribe($currentUser.uid);
  });

  onDestroy(() => {
    if (unsub) unsub();
  });

  // Re-subscribe if auth becomes ready or user switches
  $: if ($authReady && $currentUser) {
    subscribe($currentUser.uid);
  }
</script>

<!-- headless -->

