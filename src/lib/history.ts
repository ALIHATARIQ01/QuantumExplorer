import { useCallback, useState } from 'react';

/** Undo/redo history for an immutable value. */
export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

export const historyInit = <T,>(present: T): History<T> => ({ past: [], present, future: [] });

export function historyPush<T>(h: History<T>, next: T, limit = 100): History<T> {
  if (Object.is(next, h.present)) return h;
  return { past: [...h.past, h.present].slice(-limit), present: next, future: [] };
}

export function historyUndo<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function historyRedo<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}

export function useHistory<T>(initial: T | (() => T)) {
  const [h, setH] = useState<History<T>>(() => historyInit(typeof initial === 'function' ? (initial as () => T)() : initial));
  const set = useCallback((next: T | ((prev: T) => T)) => setH((cur) => historyPush(cur, typeof next === 'function' ? (next as (p: T) => T)(cur.present) : next)), []);
  const undo = useCallback(() => setH(historyUndo), []);
  const redo = useCallback(() => setH(historyRedo), []);
  /** Replace the value and clear history (e.g. when a shared link is opened). */
  const reset = useCallback((value: T) => setH(historyInit(value)), []);
  return { value: h.present, set, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
