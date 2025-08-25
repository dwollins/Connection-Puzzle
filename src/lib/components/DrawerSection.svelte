<script lang="ts">
  export let title = '';
  export let collapsed = true; // default collapsed
  export let icon: string | null = null; // optional leading icon
  // parent can do: bind:collapsed to control it externally
</script>

<button
  type="button"
  class="w-full flex items-center justify-between font-semibold px-2 py-2 rounded hover:bg-slate-50"
  on:click={() => (collapsed = !collapsed)}
  aria-expanded={!collapsed}
>
  <span class="inline-flex items-center gap-2">
    {#if icon}<span aria-hidden="true">{@html icon}</span>{/if}
    {title}
  </span>
  <svg class={`transition-transform ${collapsed ? '' : 'rotate-90'}`} width="18" height="18" viewBox="0 0 24 24" fill="none">
    <path d="M8 5l8 7-8 7" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
</button>

{#if !collapsed}
  <div class="mt-2">
    <slot />
  </div>
{/if}
