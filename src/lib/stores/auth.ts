// src/lib/stores/auth.ts
import { writable, get } from 'svelte/store';
import { auth } from '$lib/firebase';
import {
  onAuthStateChanged,
  type User,
  signInAnonymously
} from 'firebase/auth';

export const currentUser = writable<User | null>(null);
export const authReady = writable(false);

let unsub: (() => void) | null = null;

export function initAuthListener() {
  if (unsub) return;
  unsub = onAuthStateChanged(auth, (u) => {
    currentUser.set(u);
    authReady.set(true);
  });
}

/**
 * Return the current user if signed in.
 * If none and allowAnonymous=true, create an anonymous user.
 * Default: do NOT create anonymous users (prevents "User"/anonymous UI).
 */
export async function ensureUser(options: { allowAnonymous?: boolean } = {}): Promise<User | null> {
  const { allowAnonymous = false } = options;

  initAuthListener();

  // wait for the first auth state event
  await new Promise<void>((resolve) => {
    const stop = onAuthStateChanged(auth, () => {
      stop();
      resolve();
    });
  });

  if (auth.currentUser) return auth.currentUser;

  if (allowAnonymous) {
    await signInAnonymously(auth);
    return auth.currentUser;
  }

  // no user and we didn't create anonymous
  return null;
}

