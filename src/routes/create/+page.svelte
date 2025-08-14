<script lang="ts">
  import { goto } from '$app/navigation';
  import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
  import { db } from '$lib/firebase';

  // 🔐 Auth store (already in your project)
  import { currentUser, authReady } from '$lib/stores/auth';

  let groupInputs: string[][] = [[], [], [], []];
  let groupDescriptions: string[] = ['', '', '', ''];
  let title = '';
  let author = '';            // used only when not signed in
  let error = '';
  let isSubmitting = false;

  // ——— inputs ———
  function updateWord(groupIndex: number, wordIndex: number, value: string) {
    // normalize multiple spaces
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
    author = '';
    error = '';
  }

  // Derive the author to save:
  // - If signed in: displayName (or email prefix) is used
  // - If not signed in: fall back to the manual author field
  function deriveSignedInName(): string {
    const u = $currentUser;
    if (!u) return '';
    const name = (u.displayName ?? '').trim();
    if (name) return name;
    const email = (u.email ?? '').trim();
    if (email) return email.split('@')[0] || '';
    return '';
  }

  $: autoAuthor = deriveSignedInName(); // reactive
  $: authorToSave = autoAuthor || author.trim();

  async function submitPuzzle() {
    // normalize and validate
    const normalizedGroups = groupInputs.map((g) => g.map((w) => (w ?? '').trim()));
    const normalizedDescs = groupDescriptions.map((d) => (d ?? '').trim());
    const normalizedTitle = title.trim();

    const groupsAreValid =
      normalizedGroups.length === 4 &&
      normalizedGroups.every((g) => g.length === 4 && g.every((w) => !!w));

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

    // ✅ Save groups as string[][] (no nested objects)
    const payload: any = {
      title: normalizedTitle || '(untitled)',
      author: authorToSave,
      groups: normalizedGroups,        // string[][]
      descriptions: normalizedDescs,
      createdAt: serverTimestamp()
    };

    // Optional: persist who created it
    if ($currentUser?.uid) {
      payload.createdBy = $currentUser.uid;
    }

    try {
      const ref = await addDoc(collection(db, 'puzzles'), payload);
      goto('/?custom=1&id=' + ref.id);
    } catch (e) {
      console.error('Error saving puzzle:', e);
      error = 'Failed to save puzzle. Is your emulator running and rules open?';
    } finally {
      isSubmitting = false;
    }
  }
</script>

<main class="p-4 max-w-2xl mx-auto">
  <h1 class="text-xl font-bold mb-4">Create a Puzzle</h1>

  {#if error}<p class="text-red-500 mb-4">{error}</p>{/if}

  <input
    class="border p-2 mb-2 w-full"
    placeholder="Title"
    bind:value={title}
  />

  {#if $authReady && $currentUser}
    <!-- Signed in: use display name (or email prefix); hide manual input -->
    <div class="mb-2 text-sm text-slate-700">
      <span class="font-semibold">Author:</span> {autoAuthor || '(anonymous)'}
      <span class="ml-2 text-slate-500"></span>
    </div>
  {:else}
    <!-- Not signed in: let the user type an author -->
    <input
      class="border p-2 mb-2 w-full"
      placeholder="Author"
      bind:value={author}
    />
  {/if}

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

  <div class="flex gap-4">
    <button
      class="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 disabled:opacity-60"
      on:click={submitPuzzle}
      disabled={isSubmitting}
    >
      {isSubmitting ? 'Submitting...' : 'Submit Puzzle'}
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
</main>


