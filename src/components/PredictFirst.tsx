import { useState, type ReactNode } from 'react';
import { useProgress } from '../lib/progress';

interface PredictFirstProps {
  question: ReactNode;
  options: string[];
  /** Index of the option the engine's result matches. */
  answer: number;
  /** Runs the experiment (the engine result is what `answer` was computed from). */
  onRun: () => void;
  runLabel?: string;
  /** Optional explanation shown after the reveal. */
  explain?: ReactNode;
}

/**
 * "Predict first": the learner commits to a guess before the engine runs,
 * then sees their guess next to the actual result. Guesses count toward XP.
 */
export function PredictFirst({ question, options, answer, onRun, runLabel = 'Run', explain }: PredictFirstProps) {
  const [guess, setGuess] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { recordPrediction } = useProgress();
  const right = guess === answer;
  return (
    <div className="rounded-xl border border-violet-700/40 bg-violet-50 p-2.5" role="group" aria-label="Predict first">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="label !text-violet-800">Predict first</span>
        <span className="text-[12.5px] text-stone-700">{question}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <div role="radiogroup" aria-label="Your prediction" className="flex flex-wrap gap-1">
          {options.map((o, i) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={guess === i}
              disabled={revealed}
              onClick={() => setGuess(i)}
              className={`rounded-lg border-[1.5px] px-2 py-0.5 text-[12px] ${guess === i ? 'border-violet-700 bg-violet-100 font-bold text-violet-800' : 'border-line bg-paper text-stone-700 hover:border-ink'} disabled:cursor-default`}
            >
              {o}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ink-btn leaf-btn ml-auto px-2.5 py-0.5 text-[12px] font-semibold"
          disabled={guess === null}
          onClick={() => {
            onRun();
            if (!revealed) recordPrediction(guess === answer);
            setRevealed(true);
          }}
        >
          {guess === null ? 'Pick a guess first' : runLabel}
        </button>
      </div>
      {revealed && guess !== null && (
        <p className={`mt-1.5 text-[12px] ${right ? 'text-emerald-800' : 'text-rose-800'}`} role="status">
          {right ? '✓ Your prediction matched: ' : '✗ You predicted "' + options[guess] + '". The engine says: '}
          <strong>{options[answer]}</strong>. {explain}
          <button type="button" className="ml-2 underline" onClick={() => { setGuess(null); setRevealed(false); }}>
            Predict again
          </button>
        </p>
      )}
    </div>
  );
}
