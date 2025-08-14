<script lang="ts">
  import { onMount } from 'svelte';
  import { currentUser, authReady, initAuthListener } from '$lib/stores/auth';
  import { auth } from '$lib/firebase';
  import {
    GoogleAuthProvider,
    OAuthProvider,
    signInWithPopup,
    signInWithRedirect,
    signOut
  } from 'firebase/auth';

  const isDev = import.meta.env.DEV;

  onMount(() => {
    // make sure the auth store starts listening
    initAuthListener();
  });

  // -------- Sign-in helpers --------
  async function signInGoogle() {
    const provider = new GoogleAuthProvider();
    if (isDev) {
      await signInWithRedirect(auth, provider); // emulator is happiest with redirect
    } else {
      try {
        await signInWithPopup(auth, provider);
      } catch {
        await signInWithRedirect(auth, provider);
      }
    }
  }

  async function signInApple() {
    const provider = new OAuthProvider('apple.com');
    provider.addScope('name');
    provider.addScope('email');
    if (isDev) {
      await signInWithRedirect(auth, provider);
    } else {
      try {
        await signInWithPopup(auth, provider);
      } catch {
        await signInWithRedirect(auth, provider);
      }
    }
  }

  async function logout() {
    await signOut(auth);
  }

  // -------- UI helpers --------
  function initials(name: string | null | undefined) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || '?';
  }
</script>

{#if $authReady}
  {#if $currentUser}
    <!-- Signed-in state -->
    <div class="flex items-center gap-3">
      {#if $currentUser.photoURL}
        <img
          src="{$currentUser.photoURL}"
          alt="{$currentUser.displayName || 'Profile'}"
          class="h-8 w-8 rounded-full object-cover ring-2 ring-slate-200"
          referrerpolicy="no-referrer"
        />
      {:else}
        <!-- Fallback avatar -->
        <div
          class="h-8 w-8 rounded-full bg-slate-300 text-slate-700 flex items-center justify-center text-sm font-semibold ring-2 ring-slate-200"
          aria-hidden="true"
          title={$currentUser.displayName || 'User'}
        >
          {initials($currentUser.displayName || $currentUser.email || '')}
        </div>
      {/if}

      <div class="text-sm">
        <span class="text-slate-600">Signed in as</span>
        <span class="ml-1 font-medium">
          {$currentUser.displayName || $currentUser.email || 'User'}
        </span>
      </div>

      <button
        class="ml-2 bg-slate-700 text-white px-3 py-1 rounded hover:opacity-90"
        on:click={logout}
        type="button"
      >
        Sign out
      </button>
    </div>
  {:else}
    <!-- Signed-out state -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        class="bg-white border px-3 py-1 rounded hover:bg-slate-50 flex items-center gap-2"
        on:click={signInGoogle}
        type="button"
        title="Sign in with Google"
      >
        <!-- Google “G” SVG (brand colors) -->
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12  s5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C32.91,6.053,28.671,4,24,4C12.955,4,4,12.955,4,24  s8.955,20,20,20s20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"/>
          <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.535,16.021,18.882,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657  C32.91,6.053,28.671,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"/>
          <path fill="#4CAF50" d="M24,44c4.605,0,8.799-1.767,11.965-4.651l-5.52-5.207C28.422,35.317,26.302,36,24,36  c-5.202,0-9.62-3.317-11.283-7.957l-6.54,5.036C9.5,39.556,16.227,44,24,44z"/>
          <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.791,2.233-2.231,4.141-4.338,5.489l5.52,5.207  C39.671,35.787,44,30,44,24C44,22.659,43.862,21.35,43.611,20.083z"/>
        </svg>
        <span>Sign in with Google</span>
      </button>

      <button
        class="bg-white border px-3 py-1 rounded hover:bg-slate-50 flex items-center gap-2"
        on:click={signInApple}
        type="button"
        title="Sign in with Apple"
      >
        <!-- Apple logo SVG -->
        <svg width="18" height="18" viewBox="0 0 14 17" fill="currentColor" aria-hidden="true">
          <path d="M13.99 13.04c-.17.39-.37.75-.6 1.09-.32.48-.58.82-.78 1.02-.31.34-.63.52-.97.52-.25 0-.56-.07-.93-.22-.37-.15-.71-.22-1.01-.22-.32 0-.66.07-1.03.22-.37.15-.67.23-.9.23-.36 0-.69-.17-1-.5-.21-.2-.48-.54-.82-1.03-.36-.51-.66-1.1-.91-1.78-.26-.74-.39-1.45-.39-2.13 0-.78.17-1.45.51-2 .34-.55.79-.83 1.34-.83.26 0 .61.08 1.05.25.44.17.73.25.87.25.1 0 .38-.09.84-.26.45-.17.84-.25 1.17-.23.86.07 1.5.41 1.9 1.02-.76.46-1.14 1.11-1.14 1.94 0 .65.24 1.19.71 1.62.34.32.72.52 1.13.6-.09.26-.19.51-.31.76zM10.1 0c0 .48-.18.96-.55 1.45-.45.56-.99.88-1.59.83-.01-.09-.02-.18-.02-.27 0-.46.21-.96.57-1.41.18-.23.42-.43.73-.59.31-.16.61-.25.9-.26.01.08.02.16.02.25z"/>
        </svg>
        <span>Sign in with Apple</span>
      </button>
    </div>
  {/if}
{:else}
  <!-- Optional: tiny placeholder while auth initializes -->
  <div class="h-8 w-40 bg-slate-100 rounded animate-pulse" aria-hidden="true"></div>
{/if}




