// src/lib/stores/auth.ts
import { writable } from 'svelte/store';
import { auth } from '$lib/firebase';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';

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

export async function signOutUser() {
  await signOut(auth);
}

