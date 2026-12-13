import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface QuizQuestion {
  prompt: string;
  options: string[];
  /** Index of the correct option. */
  answer: number;
  explanation: string;
}

interface QuizProps {
  questions: QuizQuestion[];
  /** Called once every question has been answered correctly. */
  onPassed?: () => void;
  /** Show one question at a time with a pager instead of all at once. */
  paged?: boolean;
  /** Called once when the quiz is passed, with the number of questions answered right on the first try. */
  onScore?: (firstTryCorrect: number, total: number) => void;
}

/**
 * Multiple-choice quiz with instant feedback. A wrong answer shows the
 * explanation and lets the learner try again; the quiz passes when every
 * question has been answered correctly.
 */
export function Quiz({ questions, onPassed, paged = false, onScore }: QuizProps) {
  const [choices, setChoices] = useState<(number | null)[]>(() => questions.map(() => null));
  const [page, setPage] = useState(0);
  // The first option picked for each question decides the score.
  const [first, setFirst] = useState<(number | null)[]>(() => questions.map(() => null));
  const solved = choices.map((c, i) => c === questions[i].answer);
  const allSolved = solved.every(Boolean);

  const firstTry = first.filter((f, i) => f === questions[i].answer).length;
  useEffect(() => {
    if (!allSolved) return;
    onPassed?.();
    onScore?.(firstTry, questions.length);
    // Report once, when the quiz becomes solved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSolved]);

  return (
    <div className="space-y-4">
      {paged && (
        <div className="flex items-center gap-2" role="tablist" aria-label="Quiz questions">
          {questions.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={page === i}
              aria-label={`Question ${i + 1}${solved[i] ? ' (correct)' : ''}`}
              onClick={() => setPage(i)}
              className={`flex h-7 w-7 items-center justify-center rounded-full border-[1.5px] text-[11px] font-bold ${
                solved[i] ? 'border-leaf-800 bg-leaf-400 text-white' : page === i ? 'border-ink bg-paper text-ink ring-4 ring-leaf-100' : 'border-stone-400 bg-paper text-stone-500'
              }`}
            >
              {solved[i] ? '✓' : i + 1}
            </button>
          ))}
          <span className="ml-1 text-[11px] text-stone-500">
            Question {page + 1} of {questions.length}
          </span>
        </div>
      )}
      {questions.map((q, qi) => {
        if (paged && qi !== page) return null;
        const choice = choices[qi];
        const correct = choice === q.answer;
        return (
          <fieldset key={qi} className="rounded-xl border border-line p-4">
            <legend className="px-1 text-sm font-semibold text-stone-800">
              {qi + 1}. {q.prompt}
            </legend>
            <div className="mt-2 grid gap-2">
              {q.options.map((opt, oi) => {
                const picked = choice === oi;
                const state = picked ? (oi === q.answer ? 'right' : 'wrong') : 'idle';
                return (
                  <button
                    key={oi}
                    type="button"
                    disabled={solved[qi]}
                    onClick={() => {
                      setChoices((prev) => prev.map((c, i) => (i === qi ? oi : c)));
                      setFirst((prev) => prev.map((f, i) => (i === qi && f === null ? oi : f)));
                    }}
                    aria-pressed={picked}
                    className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default ${
                      state === 'right'
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                        : state === 'wrong'
                          ? 'border-rose-400 bg-rose-50 text-rose-900'
                          : 'border-line bg-paper hover:border-ink'
                    }`}
                  >
                    <span className="mr-2 font-mono text-xs text-stone-400">{String.fromCharCode(65 + oi)}</span>
                    {opt}
                  </button>
                );
              })}
            </div>
            <AnimatePresence>
              {choice !== null && (
                <motion.p
                  key={`${choice}`}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`mt-3 text-sm ${correct ? 'text-emerald-700' : 'text-rose-700'}`}
                  role="status"
                >
                  <strong>{correct ? 'Correct. ' : 'Not quite, try again. '}</strong>
                  {q.explanation}
                </motion.p>
              )}
            </AnimatePresence>
            {paged && solved[qi] && qi < questions.length - 1 && (
              <button type="button" className="ink-btn leaf-btn mt-3 px-3 py-1.5 text-[13px] font-semibold" onClick={() => setPage(qi + 1)}>
                Next question →
              </button>
            )}
          </fieldset>
        );
      })}
      <p className="text-sm text-stone-500" aria-live="polite">
        {solved.filter(Boolean).length} / {questions.length} correct{allSolved ? `, quiz passed! ${firstTry} / ${questions.length} on the first try.` : ''}
      </p>
    </div>
  );
}
