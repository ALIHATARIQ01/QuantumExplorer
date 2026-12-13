import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface Goal {
  text: string;
  /** Live predicate evaluated on the current engine state. */
  done: boolean;
}

/**
 * Live missions. Each goal is checked against the simulator on every render;
 * once achieved it stays ticked (latched), with a small celebration.
 */
export function Goals({ goals, bare = false, onAchieved }: { goals: Goal[]; bare?: boolean; onAchieved?: (index: number) => void }) {
  const [achieved, setAchieved] = useState<boolean[]>(() => goals.map(() => false));
  const [flash, setFlash] = useState<number | null>(null);
  const prev = useRef(achieved);

  const doneKey = goals.map((g) => (g.done ? 1 : 0)).join('');
  useEffect(() => {
    const next = goals.map((g, i) => prev.current[i] || g.done);
    const newly = next.findIndex((v, i) => v && !prev.current[i]);
    if (newly < 0) return;
    next.forEach((v, i) => v && !prev.current[i] && onAchieved?.(i));
    prev.current = next;
    setAchieved(next);
    setFlash(newly);
  }, [doneKey]);

  useEffect(() => {
    if (flash === null) return;
    const t = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(t);
  }, [flash]);

  const count = achieved.filter(Boolean).length;

  return (
    <div className={bare ? '' : 'paper p-4'}>
      <div className={`flex items-center justify-between ${bare ? 'sr-only' : ''}`}>
        <span className="label !text-ink">Challenges</span>
        <span className="text-[11px] tabular-nums text-stone-500">
          {count} / {goals.length}
        </span>
      </div>
      <ul className="mt-2 space-y-1.5">
        {goals.map((g, i) => (
          <motion.li
            key={i}
            className="relative flex items-start gap-2 text-sm"
            animate={flash === i ? { scale: [1, 1.04, 1] } : {}}
            transition={{ duration: 0.4 }}
          >
            <motion.span
              className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full text-xs font-bold ${achieved[i] ? 'bg-leaf-400 text-white ring-1 ring-leaf-800' : 'bg-paper text-amber-600 ring-1 ring-amber-300'}`}
              animate={achieved[i] ? { rotate: [0, -15, 15, 0] } : {}}
              aria-hidden="true"
            >
              {achieved[i] ? '✓' : '○'}
            </motion.span>
            <span className={`text-[12.5px] ${achieved[i] ? 'text-leaf-800' : 'text-stone-700'}`}>
              {g.text}
              <span className="sr-only">{achieved[i] ? ' (achieved)' : ' (not yet)'}</span>
            </span>
            <AnimatePresence>
              {flash === i && (
                <motion.span
                  className="absolute -top-1 right-0 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-white"
                  initial={{ opacity: 0, y: 6, scale: 0.8 }}
                  animate={{ opacity: 1, y: -4, scale: 1 }}
                  exit={{ opacity: 0 }}
                  role="status"
                >
                  Goal reached!
                </motion.span>
              )}
            </AnimatePresence>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
