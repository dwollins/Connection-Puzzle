<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { initAuthListener } from '$lib/stores/auth';

  onMount(() => {
    initAuthListener();
  });
</script>

<div class="min-h-screen bg-gray-600">
  <slot />
</div>



