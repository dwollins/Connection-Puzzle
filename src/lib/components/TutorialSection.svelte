<script lang="ts">
  /**
   * TutorialSection
   * - Appears in the left drawer.
   * - On "Start tutorial", it expands the Create section, animates filling the form,
   *   submits it, then opens the board in tutorial autoplay mode.
   */

  // CreatePuzzleForm instance (passed via LeftDrawer bind:this)
  export let form: {
    prefillFromDraft?: (d: TutorialDraft) => Promise<void>;
    runTutorial?: (d: TutorialDraft) => Promise<string>; // returns new puzzle id
  } | null = null;

  // Parent callback to open the Create section accordion
  export let onOpenCreate: (() => void) | null = null;

  type TutorialDraft = {
    title?: string;
    author?: string;
    groups?: string[][];
    descriptions?: string[];
    ts?: number;
    tutorial?: boolean;   // 👈 mark draft as tutorial so it can be excluded later
  };

  // For future multiple tutorials; one for now
  let tutorialKey = 'basic';

  function getTutorialDraft(): TutorialDraft {
    const now = Date.now();
    return {
      title: 'Tutorial: How it works',
      author: '',
      groups: [
        ['red', 'blue', 'green', 'yellow'],
        ['cat', 'dog', 'mouse', 'horse'],
        ['apple', 'pear', 'peach', 'plum'],
        ['north', 'south', 'east', 'west']
      ],
      descriptions: ['Colors', 'Animals', 'Fruits', 'Cardinal Directions'],
      ts: now,
      tutorial: true      // 👈 flag used to filter out from “Completed”
    };
  }

  async function startTutorial() {
    try {
      onOpenCreate?.(); // uncollapse the Create section in the drawer
      const draft = getTutorialDraft();

      // Ask the Create form to animate‑type the tutorial, submit, and return the new puzzle id
      const newId = await form?.runTutorial?.(draft);
      if (!newId) return;

      // Open the new puzzle with tutorial autoplay turned on
      window.location.assign('/?custom=1&id=' + encodeURIComponent(newId) + '&tutorial=1');
    } catch (e) {
      console.warn('[Tutorial] start failed:', e);
    }
  }
</script>

<div class="space-y-3">
  <div>
    <span class="block text-sm font-medium text-slate-700 mb-1">Tutorial</span>
    <label class="sr-only" for="tutorial-select">Choose a tutorial</label>
    <select
      id="tutorial-select"
      class="border rounded px-2 py-1 w-full"
      bind:value={tutorialKey}
      aria-label="Choose a tutorial"
    >
      <option value="basic">Basic demo (colors, animals, fruits, directions)</option>
    </select>
  </div>

  <button
    type="button"
    class="bg-indigo-600 text-white px-3 py-2 rounded hover:bg-indigo-700"
    on:click={startTutorial}
  >
    Start tutorial
  </button>
</div>


