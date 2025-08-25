// src/lib/utils/mergePuzzles.ts
import type { LocalRow, PuzzleMeta, MergedRow } from '$lib/types';

export function toMillis(ts: any): number {
  if (ts && typeof ts === 'object' && typeof ts.seconds === 'number') {
    return ts.seconds * 1000 + (ts.nanoseconds ? Math.floor(ts.nanoseconds / 1e6) : 0);
  }
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  return 0;
}

export function mergeLists(
  inProgressLocal: LocalRow[],
  completedLocal: LocalRow[],
  recentRemote: PuzzleMeta[]
): { recent: MergedRow[]; completed: MergedRow[] } {
  const map = new Map<string, MergedRow>();

  // ---- Local in-progress (exclude tutorial by title convention) ----
  for (const it of inProgressLocal) {
    const t = (it.title ?? '').trim().toLowerCase();
    if (t.startsWith('tutorial:')) continue; // ⬅️ NEW: don't show tutorial in Recent
    map.set(it.id, {
      id: it.id,
      title: it.title,
      author: undefined,
      when: it.when || 0,
      source: 'local'
    });
  }

  // ---- Remote recent (skip items completed locally + tutorials) ----
  const completedSet = new Set(completedLocal.map((c) => c.id));
  for (const r of recentRemote) {
    // ⬅️ keep this guard so tutorials from Firestore are also hidden
    //if ((r.title ?? '').trim().toLowerCase().startsWith('tutorial:')) continue;
   

    const existing = map.get(r.id);
    const entry: MergedRow = {
      id: r.id,
      title: existing?.title || r.title || '(untitled)',
      author: r.author || existing?.author,
      when: Math.max(existing?.when ?? 0, toMillis(r.createdAt)),
      source: existing ? 'both' : 'remote'
    };
    map.set(r.id, entry);
  }

  const recent = Array.from(map.values())
    .sort((a, b) => b.when - a.when)
    .slice(0, 5);

  // Completed comes from cloud sync only (CompletedRunsSync already filters tutorials)
  const completed: MergedRow[] = completedLocal.map((c) => ({
    id: c.id,
    title: c.title,
    author: undefined,
    when: c.when || 0,
    source: 'local'
  }));

  return { recent, completed };
}

