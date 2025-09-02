<script lang="ts">
  import { selectedIndices, selectionTouch } from '$lib/stores/gameStore';

  export let word: string;
  export let index: number;
  export let disabled: boolean = false;

  function toggle() {
    if (disabled) return;
    selectedIndices.update((curr) => {
      // deselect
      if (curr.includes(index)) return curr.filter((i) => i !== index);
      // select (cap at 4)
      if (curr.length >= 4) return curr;
      return [...curr, index];
    });
    // 🔹 NEW: bump the touch counter so GameBoard can flush immediately
    selectionTouch.update((n) => n + 1);
  }
</script>

<button
  type="button"
  class="tile"
  class:is-selected={$selectedIndices.includes(index)}
  class:is-disabled={disabled}
  disabled={disabled}
  aria-pressed={$selectedIndices.includes(index)}
  aria-disabled={disabled}
  on:click={toggle}
>
  {word}
</button>



