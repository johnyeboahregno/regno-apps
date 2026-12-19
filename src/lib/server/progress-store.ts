// The live /anchor progress, held in memory (one replica, no volume). It starts from the baseline snapshot built into this
// version (src/lib/server/anchor-data.ts), so after a restart or a deploy the page shows the progress as of that build; pushed
// updates are added on top, and scripts/anchor-progress.ts keeps the local snapshot in step so the next build carries them.
import { applyUpdate, type Snapshot, type UpdateResult } from '#lib/anchor/progress.ts';
import { baseline, ITEM_IDS } from './anchor-data.ts';

export interface ProgressStore {
  get: () => Snapshot;
  apply: (body: unknown) => UpdateResult;
  subscribe: (listener: (s: Snapshot) => void) => () => void;
}

export function createProgressStore(initial: Snapshot, ids: ReadonlySet<string>): ProgressStore {
  let current = initial;
  const listeners = new Set<(s: Snapshot) => void>();
  return {
    get: () => current,
    apply(body) {
      const result = applyUpdate(current, body, ids);
      if (result.ok) {
        current = result.snapshot;
        for (const l of listeners) {
          try { l(current); } catch { /* one broken stream must not stop the others */ }
        }
      }
      return result;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

export const progress = createProgressStore(baseline, ITEM_IDS);
