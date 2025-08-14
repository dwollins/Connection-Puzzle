import { db } from '$lib/firebase';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  serverTimestamp,
  query,
  orderBy
} from 'firebase/firestore';

export type ProgressDoc = {
  ts: number;                 // client save timestamp
  words: string[];            // current layout
  selected: number[];         // selected indices
  found: number[][];          // found groups as indices
  run: {
    puzzleId: string;
    title?: string;
    startedAt: number;
    finishedAt?: number;
    moves: number;
    completed: boolean;
  } | null;
  title?: string;             // duplicated for listing
  updatedAt?: any;            // server timestamp
};

export async function saveProgress(uid: string, puzzleId: string, docData: ProgressDoc) {
  const ref = doc(db, 'users', uid, 'progress', puzzleId);
  // Merge so we never nuke fields if we evolve the schema
  await setDoc(ref, { ...docData, updatedAt: serverTimestamp() }, { merge: true });
}

export async function loadProgress(uid: string, puzzleId: string): Promise<ProgressDoc | null> {
  const ref = doc(db, 'users', uid, 'progress', puzzleId);
  const snap = await getDoc(ref);
  return snap.exists() ? (snap.data() as ProgressDoc) : null;
}

export async function listProgress(uid: string): Promise<Array<{ id: string; data: ProgressDoc }>> {
  const col = collection(db, 'users', uid, 'progress');
  // sort by updatedAt if present, else ts
  const q = query(col, orderBy('updatedAt', 'desc'));
  const snap = await getDocs(q).catch(async () => await getDocs(col));
  return snap.docs.map(d => ({ id: d.id, data: d.data() as ProgressDoc }));
}
