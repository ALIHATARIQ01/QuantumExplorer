import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LESSONS, V1_LESSON_MAP, lessonById } from '../lessons/meta';

/** Key used by version 1 of the app. It is read for migration and never deleted or overwritten. */
export const STORAGE_KEY = 'quantum-explorer:progress:v1';
/** Current key. */
export const STORAGE_KEY_V2 = 'quantum-explorer:progress:v2';

export interface ProgressData {
  completed: number[];
  /** Best quiz result per lesson id: correct on the first try, out of total. */
  quiz: Record<number, { best: number; total: number }>;
  /** Indices of live goals achieved per lesson id. */
  goals: Record<number, number[]>;
  /** Number of "predict first" guesses that matched the engine. */
  predictions: { made: number; correct: number };
  playground: { runs: number; shares: number; exports: number };
}

export const emptyProgress = (): ProgressData => ({
  completed: [],
  quiz: {},
  goals: {},
  predictions: { made: 0, correct: 0 },
  playground: { runs: 0, shares: 0, exports: 0 },
});

const ints = (x: unknown): number[] => (Array.isArray(x) ? x.filter((v): v is number => Number.isInteger(v)) : []);
const validIds = (ids: number[]) => [...new Set(ids.filter((id) => lessonById(id)))].sort((a, b) => a - b);

/** Convert v1 data ({ completed: old lesson ids }) to the current lesson numbering. */
export function migrateV1(completedV1: number[]): number[] {
  return validIds(completedV1.flatMap((id) => V1_LESSON_MAP[id] ?? []));
}

function parseV2(raw: string): ProgressData | null {
  const p: unknown = JSON.parse(raw);
  if (!p || typeof p !== 'object') return null;
  const o = p as Partial<ProgressData>;
  const base = emptyProgress();
  return {
    completed: validIds(ints(o.completed)),
    quiz: typeof o.quiz === 'object' && o.quiz ? o.quiz : base.quiz,
    goals: typeof o.goals === 'object' && o.goals ? o.goals : base.goals,
    predictions: { ...base.predictions, ...(o.predictions ?? {}) },
    playground: { ...base.playground, ...(o.playground ?? {}) },
  };
}

/**
 * Read progress. Prefers the v2 record; if there is none, migrates the v1
 * record (old lesson ids) so earlier progress is kept. Any failure (private
 * mode, bad JSON) yields empty progress.
 */
export function loadProgress(): ProgressData {
  try {
    const raw2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (raw2) {
      const v2 = parseV2(raw2);
      if (v2) return v2;
    }
  } catch {
    /* fall through to v1 */
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return { ...emptyProgress(), completed: migrateV1(ints((parsed as { completed?: unknown }).completed)) };
    }
  } catch {
    /* storage unavailable or corrupted */
  }
  return emptyProgress();
}

export function saveProgress(data: ProgressData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(data));
  } catch {
    /* storage full or blocked: progress just won't persist */
  }
}

/* ---------------------------- XP and badges ---------------------------- */

export const XP = { lesson: 100, challenge: 150, quizPoint: 10, goal: 15, prediction: 5, playgroundRun: 2, share: 10 } as const;

export function xpOf(d: ProgressData): number {
  const lessons = d.completed.reduce((s, id) => s + (lessonById(id)?.challenge ? XP.challenge : XP.lesson), 0);
  const quiz = Object.values(d.quiz).reduce((s, q) => s + q.best * XP.quizPoint, 0);
  const goals = Object.values(d.goals).reduce((s, g) => s + g.length * XP.goal, 0);
  return lessons + quiz + goals + d.predictions.correct * XP.prediction + Math.min(50, d.playground.runs) * XP.playgroundRun + Math.min(5, d.playground.shares) * XP.share;
}

/** Level n needs 250·n XP in total. */
export const levelOf = (xp: number) => ({ level: Math.floor(xp / 250) + 1, into: xp % 250, next: 250 });

export interface Badge {
  id: string;
  name: string;
  icon: string;
  description: string;
  earned: boolean;
}

const has = (d: ProgressData, ids: number[]) => ids.every((id) => d.completed.includes(id));

export function badgesOf(d: ProgressData): Badge[] {
  const perfect = Object.values(d.quiz).filter((q) => q.best === q.total && q.total > 0).length;
  return [
    { id: 'first', name: 'First qubit', icon: '◉', description: 'Complete any lesson.', earned: d.completed.length > 0 },
    { id: 'basics', name: 'Bloch master', icon: '🧭', description: 'Complete all Basics lessons.', earned: has(d, [1, 2, 3, 4, 5]) },
    { id: 'entangler', name: 'Entangler', icon: '∞', description: 'Complete the Multi-qubit module.', earned: has(d, [6, 7, 8, 9]) },
    { id: 'protocols', name: 'Protocol pro', icon: '⇝', description: 'Complete superdense coding, teleportation and BB84.', earned: has(d, [10, 11, 12]) },
    { id: 'algorithms', name: 'Speed-up', icon: '⚡', description: 'Complete Deutsch–Jozsa, Grover and the QFT.', earned: has(d, [13, 14, 15]) },
    { id: 'real', name: 'Noise tamer', icon: '⛨', description: 'Complete the Real World module.', earned: has(d, [16, 17, 18]) },
    { id: 'challenger', name: 'Challenger', icon: '★', description: 'Solve all four challenges.', earned: has(d, [19, 20, 21, 22]) },
    { id: 'quiz', name: 'Sharp mind', icon: '✓', description: 'Get 5 quizzes right on the first try.', earned: perfect >= 5 },
    { id: 'oracle', name: 'Oracle', icon: '🔮', description: 'Make 10 correct predictions before running.', earned: d.predictions.correct >= 10 },
    { id: 'builder', name: 'Builder', icon: '⎍', description: 'Run 10 circuits in the Playground.', earned: d.playground.runs >= 10 },
    { id: 'sharer', name: 'Sharer', icon: '🔗', description: 'Share or export a circuit.', earned: d.playground.shares + d.playground.exports > 0 },
    { id: 'graduate', name: 'Graduate', icon: '🎓', description: `Complete all ${LESSONS.length} lessons and challenges.`, earned: d.completed.length === LESSONS.length },
  ];
}

/* ------------------------------- Context ------------------------------- */

interface ProgressContextValue {
  data: ProgressData;
  completed: Set<number>;
  xp: number;
  markComplete: (lessonId: number) => void;
  recordQuiz: (lessonId: number, firstTryCorrect: number, total: number) => void;
  recordGoal: (lessonId: number, goalIndex: number) => void;
  recordPrediction: (correct: boolean) => void;
  recordPlayground: (kind: 'runs' | 'shares' | 'exports') => void;
  reset: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ProgressData>(() => {
    const d = loadProgress();
    saveProgress(d); // persists a v1 → v2 migration immediately
    return d;
  });

  const update = useCallback((f: (d: ProgressData) => ProgressData) => {
    setData((prev) => {
      const next = f(prev);
      if (next !== prev) saveProgress(next);
      return next;
    });
  }, []);

  const markComplete = useCallback(
    (id: number) => update((d) => (d.completed.includes(id) ? d : { ...d, completed: [...d.completed, id].sort((a, b) => a - b) })),
    [update],
  );
  const recordQuiz = useCallback(
    (id: number, best: number, total: number) =>
      update((d) => {
        const prev = d.quiz[id];
        if (prev && prev.best >= best) return d;
        return { ...d, quiz: { ...d.quiz, [id]: { best, total } } };
      }),
    [update],
  );
  const recordGoal = useCallback(
    (id: number, i: number) => update((d) => ((d.goals[id] ?? []).includes(i) ? d : { ...d, goals: { ...d.goals, [id]: [...(d.goals[id] ?? []), i] } })),
    [update],
  );
  const recordPrediction = useCallback(
    (correct: boolean) => update((d) => ({ ...d, predictions: { made: d.predictions.made + 1, correct: d.predictions.correct + (correct ? 1 : 0) } })),
    [update],
  );
  const recordPlayground = useCallback((k: 'runs' | 'shares' | 'exports') => update((d) => ({ ...d, playground: { ...d.playground, [k]: d.playground[k] + 1 } })), [update]);
  const reset = useCallback(() => update(() => emptyProgress()), [update]);

  const value = useMemo(
    () => ({ data, completed: new Set(data.completed), xp: xpOf(data), markComplete, recordQuiz, recordGoal, recordPrediction, recordPlayground, reset }),
    [data, markComplete, recordQuiz, recordGoal, recordPrediction, recordPlayground, reset],
  );
  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}
