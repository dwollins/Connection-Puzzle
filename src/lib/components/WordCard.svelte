<script lang="ts">
  import { selectedIndices } from '$lib/stores/gameStore';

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
  }
</script>

<style>
  button {
    padding: 0.8rem 1rem;
    margin: 0.3rem;
    border: 2px solid #444;
    border-radius: 8px;
    cursor: pointer;
    user-select: none;
    background-color: rgba(255, 255, 255, 0.425);
    transition: background-color 0.2s ease;
    width: 100%;
  }
  button.selected {
    background-color: #4caf50;
    color: white;
  }
  button.disabled {
    opacity: 0.5;
    cursor: not-allowed;
    pointer-events: none;
  }
</style>

<button
  class:selected={$selectedIndices.includes(index)}
  class:disabled={disabled}
  type="button"
  disabled={disabled}
  on:click={toggle}
>
  {word}
</button>

