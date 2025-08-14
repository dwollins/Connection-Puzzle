<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { initAuthListener } from '$lib/stores/auth';

  onMount(() => {
    initAuthListener();
  });
</script>

<slot />


