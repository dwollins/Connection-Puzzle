<script lang="ts">
  import type { MergedRow } from '$lib/types';

  export let items: MergedRow[] = [];
  export let emptyText = 'No puzzles yet.';
  export let showAuthor = true;
  export let resume: (id: string) => void;

  function formatWhen(ms: number) {
    if (!ms) return '';
    try { return new Date(ms).toLocaleString(); } catch { return ''; }
  }
</script>

{#if items.length === 0}
  <p class="text-slate-500 text-sm px-2 py-1">{emptyText}</p>
{:else}
  <ul class="mt-1 space-y-2" role="list">
    {#each items as it}
      <li class="border rounded-lg p-2" role="listitem">
        <div class="font-medium truncate">{it.title || '(untitled)'}</div>

        {#if showAuthor && it.author}
          <div class="text-sm text-slate-600 truncate">by {it.author}</div>
        {/if}

        {#if it.when}
          <div class="text-xs text-slate-500">{formatWhen(it.when)}</div>
        {/if}

        <div class="mt-2">
          <button
            type="button"
            class="btn btn-secondary"
            on:click={() => resume(it.id)}
            aria-label={`Resume ${it.title || 'untitled'} puzzle`}
          >
            Resume
          </button>
        </div>
      </li>
    {/each}
  </ul>
{/if}

