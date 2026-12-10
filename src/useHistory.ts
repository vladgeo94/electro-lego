import { useCallback, useRef, useState } from 'preact/hooks';
import { type Project, pruneWires } from './model/project';

interface H {
  past: Project[];
  present: Project;
  future: Project[];
}

const LIMIT = 100;

/**
 * Starea proiectului cu Anulează / Refă.
 * `mergeKey`: modificările rapide pe același câmp (ex. tastare) se adună într-un singur pas.
 */
export function useProjectHistory(initial: Project) {
  const [h, setH] = useState<H>({ past: [], present: initial, future: [] });
  const last = useRef<{ key?: string; t: number }>({ t: 0 });

  const update = useCallback((fn: (draft: Project) => void, mergeKey?: string) => {
    setH((cur) => {
      const draft = structuredClone(cur.present);
      fn(draft);
      pruneWires(draft);
      draft.updatedAt = Date.now();
      const now = Date.now();
      const merge = mergeKey && last.current.key === mergeKey && now - last.current.t < 1500;
      last.current = { key: mergeKey, t: now };
      return {
        past: merge ? cur.past : [...cur.past, cur.present].slice(-LIMIT),
        present: draft,
        future: [],
      };
    });
  }, []);

  const undo = useCallback(() => {
    last.current = { t: 0 };
    setH((cur) =>
      cur.past.length
        ? { past: cur.past.slice(0, -1), present: cur.past[cur.past.length - 1], future: [cur.present, ...cur.future] }
        : cur,
    );
  }, []);

  const redo = useCallback(() => {
    last.current = { t: 0 };
    setH((cur) =>
      cur.future.length ? { past: [...cur.past, cur.present], present: cur.future[0], future: cur.future.slice(1) } : cur,
    );
  }, []);

  return { project: h.present, update, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
