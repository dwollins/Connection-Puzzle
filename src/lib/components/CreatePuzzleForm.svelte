<script lang="ts">
  import { onMount } from 'svelte';
  import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
  import { db } from '$lib/firebase';
  import { currentUser, authReady } from '$lib/stores/auth';
  import {
    saveCreateDraft,
    loadCreateDraft,
    clearCreateDraft,
    type CreateDraft
  } from '$lib/persistence';

  export let onSubmitted: (newId: string) => void;

  // ---- Local state ----
  let groupInputs: string[][] = [[], [], [], []];
  let groupDescriptions: string[] = ['', '', '', ''];
  let title = '';
  let authorInput = '';
  let error = '';
  let isSubmitting = false;


  function displayNameOrEmailLocal() {
    const u = $currentUser;
    if (!u) return '';
    const name = (u.displayName ?? '').trim();
    if (name) return name;
    const email = (u.email ?? '').trim();
    if (email) return email.split('@')[0] || '';
    return '';
  }

  // Prefill author (do not overwrite what the user typed)
  $: if ($authReady && $currentUser && !authorInput) {
    authorInput = displayNameOrEmailLocal();
  }

  // ---- form helpers ----
  function updateWord(groupIndex: number, wordIndex: number, value: string) {
    groupInputs[groupIndex][wordIndex] = value.replace(/\s+/g, ' ');
  }
  function updateDescription(groupIndex: number, value: string) {
    groupDescriptions[groupIndex] = value;
  }

  function shuffleWords() {
    const allWords = groupInputs.flat().map((w) => (w ?? '').trim());
    if (allWords.length !== 16 || allWords.some((w) => !w)) {
      error = 'All 16 words must be filled before shuffling.';
      return;
    }
    error = '';
    const shuffled = [...allWords].sort(() => Math.random() - 0.5);
    groupInputs = [];
    for (let i = 0; i < 4; i++) groupInputs.push(shuffled.slice(i * 4, i * 4 + 4));
  }

  function clearAll() {
    groupInputs = [[], [], [], []];
    groupDescriptions = ['', '', '', ''];
    title = '';
    authorInput = '';
    error = '';
  }

    // ---------- DRAFT AUTOSAVE / RESTORE (single source of truth) ----------
  let draftLoaded = false;
  let restoring = false;
  let draftTimer: any = null;

  async function restoreDraftIfAny() {
    // loadCreateDraft() already handles auth/anon via persistence.ts
    if (restoring || draftLoaded) return;

    restoring = true;
    try {
      const draft = await loadCreateDraft();
      if (draft) {
        title = draft.title ?? '';
        authorInput = draft.author ?? authorInput;

        groupInputs =
          Array.isArray(draft.groups) && draft.groups.length === 4
            ? draft.groups.map((g) => g ?? [])
            : [[], [], [], []];

        groupDescriptions =
          Array.isArray(draft.descriptions) && draft.descriptions.length === 4
            ? draft.descriptions.map((d) => d ?? '')
            : ['', '', '', ''];
      }
    } finally {
      draftLoaded = true;   // allow autosave after we've attempted restore
      restoring = false;
    }
  }

  // One-time restore on mount
  onMount(() => restoreDraftIfAny());

  // Debounced autosave (persistence handles anon + local fallback)
  function queueDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(async () => {
      if (!draftLoaded) return; // wait until restore finished
      const draft: CreateDraft = {
        title,
        author: authorInput || displayNameOrEmailLocal(),
        groups: groupInputs.map((g) => g.map((w) => (w ?? '').trim())),
        descriptions: groupDescriptions.map((d) => (d ?? '').trim()),
        ts: Date.now()
      };
      await saveCreateDraft(draft);
    }, 300);
  }

  // Trigger autosave on any change (post-restore)
  $: {
    title; authorInput; groupInputs; groupDescriptions;
    if (draftLoaded) queueDraftSave();
  }


  // ---------- SUBMIT ----------
  async function submitPuzzle(): Promise<string | undefined> {
    const normalizedGroups = groupInputs.map((g) => g.map((w) => (w ?? '').trim()));
    const normalizedDescs = groupDescriptions.map((d) => (d ?? '').trim());
    const normalizedTitle = title.trim();
    const authorToSave = (authorInput || displayNameOrEmailLocal()).trim();

    const groupsAreValid =
      normalizedGroups.length === 4 && normalizedGroups.every((g) => g.length === 4 && g.every((w) => !!w));

    if (!groupsAreValid) {
      error = 'Each group must have exactly 4 non-empty words.';
      return;
    }
    if (normalizedDescs.length !== 4 || normalizedDescs.some((d) => !d)) {
      error = 'Each group must have a description.';
      return;
    }
    if (!authorToSave) {
      error = 'Please provide an author.';
      return;
    }

    error = '';
    isSubmitting = true;

    try {
      const payload: any = {
        title: normalizedTitle || '(untitled)',
        author: authorToSave,
        groups: normalizedGroups.map((words) => ({ words })), // [{ words: [...] }]
        descriptions: normalizedDescs,
        createdAt: serverTimestamp()
      };
      if ($currentUser?.uid) payload.createdBy = $currentUser.uid;

      const ref = await addDoc(collection(db, 'puzzles'), payload);

          await clearCreateDraft(); // clears Firestore (anon ok) + local fallback
      clearAll();


      onSubmitted?.(ref.id);
      return ref.id;
    } catch (e) {
      console.error('Error saving puzzle:', e);
      error = 'Failed to save puzzle. Check Firestore rules and that you are signed in.';
      return;
    } finally {
      isSubmitting = false;
    }
  }

  /* ===========================================================
   *  EXPORTED METHODS for Tutorial
   * =========================================================*/
  export async function prefillFromDraft(draft: CreateDraft) {
    title = draft.title ?? '';
    authorInput = draft.author ?? authorInput;
    groupInputs =
      Array.isArray(draft.groups) && draft.groups.length === 4
        ? draft.groups.map((g) => g ?? [])
        : [[], [], [], []];
    groupDescriptions =
      Array.isArray(draft.descriptions) && draft.descriptions.length === 4
        ? draft.descriptions.map((d) => d ?? '')
        : ['', '', '', ''];
  }

  function sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  export async function runTutorial(draft: CreateDraft): Promise<string> {
    // Animate typing into the form
    await prefillFromDraft({ title: '', author: '', groups: [[], [], [], []], descriptions: ['', '', '', ''] });

    // Title
    title = '';
    for (const ch of (draft.title ?? 'Tutorial')) {
      title += ch;
      await sleep(70);
    }
    await sleep(240);

    // Author (use current user’s displayName/email-local-part fallback)
    const a = draft.author ?? displayNameOrEmailLocal();
    authorInput = '';
    for (const ch of a) {
      authorInput += ch;
      await sleep(50);
    }
    await sleep(240);

    // Groups & descriptions
    for (let gi = 0; gi < 4; gi++) {
      groupDescriptions[gi] = '';
      const desc = draft.descriptions?.[gi] ?? '';
      for (const ch of desc) {
        groupDescriptions[gi] += ch;
        await sleep(36);
      }
      await sleep(160);

      groupInputs[gi] = ['', '', '', ''];
      for (let wi = 0; wi < 4; wi++) {
        const word = draft.groups?.[gi]?.[wi] ?? '';
        let typed = '';
        for (const ch of word) {
          typed += ch;
          groupInputs[gi][wi] = typed;
          await sleep(32);
        }
        await sleep(100);
      }
      await sleep(240);
    }

    // Submit and return the new id
    const id = await submitPuzzle();
    if (!id) throw new Error('Tutorial submit failed');
    return id;
  }
</script>

{#if error}<p class="text-red-500 mb-3">{error}</p>{/if}

<input class="border p-2 mb-2 w-full" placeholder="Title" bind:value={title} />

<div class="mb-2">
  <label for="author-input" class="block text-sm font-medium text-slate-700 mb-1">Author</label>
  <input
    id="author-input"
    class="border p-2 w-full"
    placeholder={$authReady && $currentUser ? '(auto-filled — you can edit)' : 'Type your name'}
    bind:value={authorInput}
  />
</div>

{#each [0, 1, 2, 3] as groupIndex}
  <div class="mb-6 border p-3 rounded">
    <h2 class="font-semibold mb-2">Group {groupIndex + 1}</h2>

    <div class="grid grid-cols-4 gap-2 mb-2">
      {#each Array(4) as _, wordIndex}
        <input
          class="border p-2"
          placeholder="Word"
          value={groupInputs[groupIndex]?.[wordIndex] || ''}
          on:input={(e) => updateWord(groupIndex, wordIndex, e.currentTarget.value)}
        />
      {/each}
    </div>

    <textarea
      class="border p-2 w-full"
      placeholder="Group description"
      bind:value={groupDescriptions[groupIndex]}
    ></textarea>
  </div>
{/each}

<div class="flex gap-3">
  <button
    class="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-60"
    on:click={() => submitPuzzle()}
    disabled={isSubmitting}
  >
    {isSubmitting ? 'Submitting…' : 'Submit Puzzle'}
  </button>

  <button
    class="bg-gray-300 text-black px-4 py-2 rounded hover:bg-gray-400 disabled:opacity-60"
    on:click={shuffleWords}
    disabled={isSubmitting}
  >
    Shuffle Words
  </button>

  <button
    class="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 disabled:opacity-60"
    on:click={clearAll}
    disabled={isSubmitting}
  >
    Clear All
  </button>
</div>




