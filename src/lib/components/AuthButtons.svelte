<script lang="ts">
  import { auth } from '$lib/firebase';
  import { currentUser, authReady } from '$lib/stores/auth';
  import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';

  function nameFromUser(u: User | null): string {
    if (!u) return '';
    const dn = (u.displayName ?? '').trim();
    if (dn) return dn;
    const email = (u.email ?? '').trim();
    if (!email) return '';
    const local = email.split('@')[0] ?? '';
    return local;
  }

  async function signInGoogle() {
    const provider = new GoogleAuthProvider();
    // Request basic profile to ensure displayName is available.
    provider.addScope('profile');
    provider.addScope('email');
    await signInWithPopup(auth, provider);
  }

  async function signOutNow() {
    await signOut(auth);
  }
</script>

<!-- Compact, reusable auth UI -->
<div class="flex items-center gap-2">
  {#if $authReady}
    {#if $currentUser}
      <span class="chip">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-5 0-9 2.5-9 5.5V22h18v-2.5C21 16.5 17 14 12 14z"
            fill="currentColor"
          />
        </svg>
        Signed in as {nameFromUser($currentUser)}
      </span>
      <button class="btn btn-ghost" on:click={signOutNow}>
        Sign out
      </button>
    {:else}
      <button class="btn btn-primary" on:click={signInGoogle}>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M21.35 11.1H12v2.9h5.3c-.23 1.45-1.6 4.26-5.3 4.26-3.19 0-5.8-2.64-5.8-5.9S8.81 6.46 12 6.46c1.82 0 3.04.77 3.74 1.43l2.55-2.47C16.8 3.77 14.6 2.8 12 2.8 6.96 2.8 2.9 6.86 2.9 11.9s4.06 9.1 9.1 9.1c5.25 0 8.7-3.69 8.7-8.9 0-.6-.06-1.05-.15-1.9z"
            fill="currentColor"
          />
        </svg>
        Sign in with Google
      </button>
    {/if}
  {:else}
    <span class="text-slate-600 text-sm">Checking sign-in…</span>
  {/if}
</div>








