<script lang="ts">
  import DrawerSection from './DrawerSection.svelte';
  import PuzzleList from './PuzzleList.svelte';
  import CreatePuzzleForm from './CreatePuzzleForm.svelte';
  import TutorialSection from './TutorialSection.svelte';
  import type { MergedRow } from '$lib/types';

  // Whether the drawer is visible (parent controls; hamburger toggles this)
  export let open = true;

  // Collapsible sections (parent can bind to keep default-closed)
  export let collapsedCreate = true;
  export let collapsedRecent = true;
  export let collapsedCompleted = true;
  export let collapsedTutorial = true;

  // Data
  export let recent: MergedRow[] = [];
  export let completed: MergedRow[] = [];

  // Optional empty-state notes from parent (used when tutorials were hidden)
  export let recentEmptyNote: string = '';
  export let completedEmptyNote: string = '';

  // Callbacks
  export let onResume: (id: string) => void;
  export let onSubmitted: (id: string) => void;

  // Reference to the CreatePuzzleForm instance so Tutorial can call into it
  let createFormRef: any = null;

  function openCreateSection() {
    collapsedCreate = false;
  }
</script>

<aside
  id="left-drawer"
  role="complementary"
  aria-label="Sidebar"
  class={`${open ? 'block' : 'hidden'} w-72 shrink-0`}
>
  <div
    class="drawer-root sticky top-[4.25rem] h-[calc(100vh-4.25rem-1rem)] overflow-y-auto p-3 glass"
  >
    <!-- Tutorial -->
    <div class="mb-4">
      <DrawerSection title="Tutorial" bind:collapsed={collapsedTutorial}>
        <TutorialSection form={createFormRef} onOpenCreate={openCreateSection} />
      </DrawerSection>
    </div>

    <!-- Create -->
    <div class="mb-4" id="create-section">
      <DrawerSection title="Create a puzzle" bind:collapsed={collapsedCreate}>
        <CreatePuzzleForm bind:this={createFormRef} onSubmitted={onSubmitted} />
      </DrawerSection>
    </div>

    <!-- Recent -->
    <div class="mb-4">
      <DrawerSection title="Recent puzzles" bind:collapsed={collapsedRecent}>
        <PuzzleList
          items={recent}
          emptyText={recentEmptyNote || "No puzzles yet."}
          {onResume}
          resume={onResume}
        />
      </DrawerSection>
    </div>

    <!-- Completed -->
    <div class="mb-2">
      <DrawerSection title="Completed puzzles" bind:collapsed={collapsedCompleted}>
        <PuzzleList
          items={completed}
          emptyText={completedEmptyNote || "No puzzles yet."}
          showAuthor={false}
          {onResume}
          resume={onResume}
        />
      </DrawerSection>
    </div>
  </div>
</aside>

<style>
  /* Hide any unexpected list markers or details markers inside the drawer */
  :global(.drawer-root ul),
  :global(.drawer-root ol) {
    list-style: none;
    padding-left: 0;
    margin-left: 0;
  }
  :global(.drawer-root ::marker) {
    content: '';
  }
  /* Some browsers show a marker on <summary> by default */
  :global(.drawer-root summary::-webkit-details-marker) {
    display: none;
  }
</style>


