// src/lib/persistence.ts
import { db } from '$lib/firebase';
import { ensureUser } from '$lib/stores/auth';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { browser } from '$app/environment';

/* =========================
 * Public Types
 * =======================*/
export type RunSnapshot = {
  run?: {
    title?: string;
    author?: string;
    moves?: number;
    completed?: boolean;
    selectedIndices?: number[];
    // app-facing type; we also save this exact shape to localStorage
    foundIndices?: number[][];
    // shuffle-safe identifiers
    selectedIds?: string[];
    foundIds?: string[][];
  };
  ts: number;
};

export type CreateDraft = {
  title?: string;
  author?: string;
  groups?: string[][];
  descriptions?: string[];
  ts: number;
};

/* =========================
 * LocalStorage helpers (hybrid persistence)
 * =======================*/
const DRAFT_KEY = 'connections:create-draft';

function localSaveRun(puzzleId: string, snapshot: RunSnapshot) {
  if (!browser) return;
  try {
    localStorage.setItem(`connections:${puzzleId}`, JSON.stringify(snapshot));
  } catch {}
}
function localLoadRun(puzzleId: string): RunSnapshot | null {
  if (!browser) return null;
  try {
    const raw = localStorage.getItem(`connections:${puzzleId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.ts === 'number') {
      return parsed as RunSnapshot;
    }
  } catch {}
  return null;
}

function localSaveDraft(draft: CreateDraft) {
  if (!browser) return;
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        title: draft.title ?? '',
        author: draft.author ?? '',
        groups: Array.isArray(draft.groups) ? draft.groups : [[], [], [], []],
        descriptions: Array.isArray(draft.descriptions) ? draft.descriptions : ['', '', '', ''],
        ts: typeof draft.ts === 'number' ? draft.ts : Date.now()
      } as CreateDraft)
    );
  } catch {}
}
function localLoadDraft(): CreateDraft | null {
  if (!browser) return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && typeof d === 'object') {
      return {
        title: d.title ?? '',
        author: d.author ?? '',
        groups: Array.isArray(d.groups) ? d.groups : [[], [], [], []],
        descriptions: Array.isArray(d.descriptions) ? d.descriptions : ['', '', '', ''],
        ts: typeof d.ts === 'number' ? d.ts : Date.now()
      } as CreateDraft;
    }
  } catch {}
  return null;
}
function localClearDraft() {
  if (!browser) return;
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
}

/* =========================
 * Firestore packing helpers
 * =======================*/
// numbers → pack/unpack for Firestore
function packFoundIndices(found?: number[][]): { items: number[] }[] {
  if (!Array.isArray(found)) return [];
  return found.map((arr) => (Array.isArray(arr) ? { items: arr } : { items: [] }));
}
function unpackFoundIndices(raw: unknown): number[][] {
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [];
    if (Array.isArray(raw[0])) return raw as number[][];
    return (raw as any[]).map((o) =>
      Array.isArray((o as any)?.items) ? ((o as any).items as number[]) : []
    );
  }
  return [];
}

// strings → pack/unpack for Firestore (FIX FOR NESTED ARRAYS)
function packFoundIds(found?: string[][]): { items: string[] }[] {
  if (!Array.isArray(found)) return [];
  return found.map((arr) => (Array.isArray(arr) ? { items: arr } : { items: [] }));
}
function unpackFoundIds(raw: unknown): string[][] {
  if (Array.isArray(raw)) {
    if (raw.length === 0) return [];
    if (Array.isArray(raw[0])) return raw as string[][];
    return (raw as any[]).map((o) =>
      Array.isArray((o as any)?.items) ? ((o as any).items as string[]) : []
    );
  }
  return [];
}

function packGroups(groups?: string[][]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const g = Array.isArray(groups) ? groups : [];
  for (let i = 0; i < 4; i++) out[String(i)] = Array.isArray(g[i]) ? g[i] : [];
  return out;
}
function unpackGroups(raw: unknown): string[][] {
  if (Array.isArray(raw)) {
    const g = raw as unknown[];
    const out: string[][] = [];
    for (let i = 0; i < 4; i++) out[i] = Array.isArray(g[i]) ? (g[i] as string[]) : [];
    return out.length ? out : [[], [], [], []];
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const out: string[][] = [];
    for (let i = 0; i < 4; i++) {
      const v = obj[String(i)];
      out[i] = Array.isArray(v) ? (v as string[]) : [];
    }
    return out.length ? out : [[], [], [], []];
  }
  return [[], [], [], []];
}

function packDescriptions(desc?: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const d = Array.isArray(desc) ? desc : [];
  for (let i = 0; i < 4; i++) out[String(i)] = typeof d[i] === 'string' ? d[i] : '';
  return out;
}
function unpackDescriptions(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    const d = raw as unknown[];
    const out: string[] = [];
    for (let i = 0; i < 4; i++) out[i] = typeof d[i] === 'string' ? (d[i] as string) : '';
    return out.length ? out : ['', '', '', ''];
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const out: string[] = [];
    for (let i = 0; i < 4; i++) {
      const v = obj[String(i)];
      out[i] = typeof v === 'string' ? (v as string) : '';
    }
    return out.length ? out : ['', '', '', ''];
  }
  return ['', '', '', ''];
}

function deepSanitize(value: any): any {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(deepSanitize);
  if (value && typeof value === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(value)) out[k] = deepSanitize(v);
    return out;
  }
  return value;
}

/* =========================
 * Paths
 * =======================*/
function userDoc(uid: string) {
  return doc(db, 'users', uid);
}
function runDoc(uid: string, puzzleId: string) {
  return doc(db, 'users', uid, 'runs', puzzleId);
}
function createDraftDoc(uid: string) {
  return doc(db, 'users', uid, 'drafts', 'create');
}

/* =========================
 * RUNS: save/load/clear (+ hybrid)
 * =======================*/
export async function saveRun(puzzleId: string, snapshot: RunSnapshot) {
  // Always persist locally for drawer + instant resume
  localSaveRun(puzzleId, snapshot);

  console.debug('[persist:saveRun] incoming', { puzzleId, snapshot }); // 🔎

  if (!browser) return;
  const user = await ensureUser(); // Firestore rules require auth for runs
  if (!user) return;

  const packedRun = {
    ...snapshot.run,
    // pack nested arrays so Firestore accepts them
    foundIndices: packFoundIndices(snapshot.run?.foundIndices),
    foundIds: packFoundIds(snapshot.run?.foundIds)
  };

  const payload = deepSanitize({
    run: packedRun,
    ts: snapshot.ts ?? Date.now(),
    title: snapshot.run?.title ?? '',
    author: snapshot.run?.author ?? '',
    completed: !!snapshot.run?.completed,
    updatedAt: new Date()
  });

  const userMeta = deepSanitize({
    lastActive: puzzleId,
    lastActiveUpdatedAt: new Date()
  });

  console.debug('[persist:saveRun] payload', { puzzleId, payload }); // 🔎

  try {
    await Promise.all([
      setDoc(runDoc(user.uid, puzzleId), payload, { merge: true }),
      setDoc(userDoc(user.uid), userMeta, { merge: true })
    ]);
    console.debug('[persist:saveRun] success', { puzzleId }); // 🔎
  } catch (e) {
    console.warn('[persist:saveRun] Firestore write failed:', e); // 🔎
  }
}

export async function loadRun(puzzleId: string): Promise<RunSnapshot | null> {
  if (!browser) return localLoadRun(puzzleId);

  let cloud: RunSnapshot | null = null;
  const user = await ensureUser(); // don't create anon here for runs
  if (user) {
    try {
      const snap = await getDoc(runDoc(user.uid, puzzleId));
      if (snap.exists()) {
        const data = snap.data() as any;
        const rawRun = data.run ?? {};
        cloud = {
          ts: typeof data.ts === 'number' ? data.ts : Date.now(),
          run: {
            title: rawRun?.title ?? data.title ?? '',
            author: rawRun?.author ?? data.author ?? '',
            moves: typeof rawRun?.moves === 'number' ? rawRun.moves : 0,
            completed: !!rawRun?.completed,
            selectedIndices: Array.isArray(rawRun?.selectedIndices)
              ? (rawRun.selectedIndices as number[])
              : [],
            foundIndices: unpackFoundIndices(rawRun?.foundIndices),

            // Shuffle-safe (backward-compatible)
            selectedIds: Array.isArray(rawRun?.selectedIds)
              ? (rawRun.selectedIds as string[])
              : [],
            foundIds: unpackFoundIds(rawRun?.foundIds)
          }
        };
        console.debug('[persist:loadRun] cloud', { puzzleId, cloud }); // 🔎
      } else {
        console.debug('[persist:loadRun] no cloud doc', { puzzleId }); // 🔎
      }
    } catch (e) {
      console.warn('[persist:loadRun] Firestore read failed:', e); // 🔎
    }
  }

  if (cloud) {
    // keep local in sync with cloud
    localSaveRun(puzzleId, cloud);
    return cloud;
  }

  // Fallback to local
  const local = localLoadRun(puzzleId);
  if (local) console.debug('[persist:loadRun] local', { puzzleId, local }); // 🔎
  return local;
}

export async function clearRun(puzzleId: string) {
  // mark locally as deleted to hide from drawer
  localSaveRun(puzzleId, {
    ts: Date.now(),
    run: { completed: false, title: '', author: '', moves: 0, selectedIndices: [], foundIndices: [] }
  });

  if (!browser) return;
  const user = await ensureUser();
  if (!user) return;
  const payload = deepSanitize({ deleted: true, updatedAt: new Date() });
  try {
    await setDoc(runDoc(user.uid, puzzleId), payload, { merge: true });
    console.debug('[persist:clearRun] success', { puzzleId }); // 🔎
  } catch (e) {
    console.warn('[persist:clearRun] Firestore write failed:', e); // 🔎
  }
}

export async function getLastActive(): Promise<string | null> {
  if (!browser) return null;
  const user = await ensureUser();
  if (!user) return null;
  const d = await getDoc(userDoc(user.uid));
  const v = d.exists() ? ((d.data() as any)?.lastActive ?? null) : null;
  console.debug('[persist:getLastActive]', v); // 🔎
  return v;
}

/* =========================
 * CREATE DRAFTS: save/load/clear (+ hybrid, allow anonymous)
 * =======================*/
export async function saveCreateDraft(draft: CreateDraft): Promise<void> {
  // Always save locally so drafts persist pre-auth
  localSaveDraft(draft);

  if (!browser) return;
  const user = await ensureUser({ allowAnonymous: true });
  if (!user) return;

  const safe = {
    title: draft.title ?? '',
    author: draft.author ?? '',
    groups: packGroups(draft.groups),
    descriptions: packDescriptions(draft.descriptions),
    ts: typeof draft.ts === 'number' ? draft.ts : Date.now(),
    updatedAt: new Date()
  };

  try {
    await setDoc(createDraftDoc(user.uid), deepSanitize(safe), { merge: true });
    console.debug('[persist:saveCreateDraft] success'); // 🔎
  } catch (e) {
    console.warn('[persist:saveCreateDraft] Firestore write failed:', e); // 🔎
  }
}

export async function loadCreateDraft(): CreateDraft | null {
  if (!browser) return localLoadDraft();

  // Try cloud (create anon if needed so it always works)
  const user = await ensureUser({ allowAnonymous: true });
  if (user) {
    try {
      const snap = await getDoc(createDraftDoc(user.uid));
      if (snap.exists()) {
        const data = snap.data() as any;
        const draft: CreateDraft = {
          title: data?.title ?? '',
          author: data?.author ?? '',
          groups: unpackGroups(data?.groups),
          descriptions: unpackDescriptions(data?.descriptions),
          ts: typeof data?.ts === 'number' ? data.ts : Date.now()
        };
        // sync local for instant restore
        localSaveDraft(draft);
        console.debug('[persist:loadCreateDraft] cloud', draft); // 🔎
        return draft;
      }
    } catch (e) {
      console.warn('[persist:loadCreateDraft] Firestore read failed:', e); // 🔎
    }
  }

  // Fallback to local
  const local = localLoadDraft();
  if (local) console.debug('[persist:loadCreateDraft] local', local); // 🔎
  return local;
}

export async function clearCreateDraft(): Promise<void> {
  localClearDraft();
  if (!browser) return;
  const user = await ensureUser({ allowAnonymous: true });
  if (!user) return;
  try {
    await deleteDoc(createDraftDoc(user.uid));
    console.debug('[persist:clearCreateDraft] success'); // 🔎
  } catch (e) {
    console.warn('[persist:clearCreateDraft] Firestore delete failed:', e); // 🔎
  }
}



