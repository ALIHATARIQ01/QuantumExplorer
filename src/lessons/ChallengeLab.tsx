import { useMemo, useState, type ReactNode } from 'react';
import { type Operation, probabilities, runCircuit, basisLabel } from '../engine';
import { AmplitudeBars, CircuitEditor, CircuitMovie, Histogram, LessonLayout, Panes, type PaletteGate, type QuizQuestion, type TourStep } from '../components';

export interface Check {
  ok: boolean;
  text: string;
}

interface ChallengeLabProps {
  id: number;
  n: number;
  gates: PaletteGate[];
  budget: number;
  /** Engine checks of the learner's circuit; all must pass. */
  check: (ops: Operation[]) => Check[];
  explanation: ReactNode;
  formula: { expr: ReactNode; caption?: ReactNode };
  misconception: { myth: ReactNode; fact: ReactNode };
  tryThis: ReactNode[];
  quiz: QuizQuestion[];
  hints: string[];
  learn: string[];
  /** Extra panel (e.g. a truth table) computed from the learner's circuit. */
  extra?: (ops: Operation[]) => { label: string; content: ReactNode };
  cpAngles?: number[];
}

/**
 * Shared layout for the engine-graded challenges. The learner builds a
 * circuit; every check is computed by the simulator on that circuit (states
 * or the full unitary), so there is no answer key to match by text.
 */
export function ChallengeLab({ id, n, gates, budget, check, explanation, formula, misconception, tryThis, quiz, hints, learn, extra, cpAngles }: ChallengeLabProps) {
  const [ops, setOps] = useState<Operation[]>([]);
  const [hintCount, setHintCount] = useState(0);
  const checks = useMemo(() => check(ops), [check, ops]);
  const solved = ops.length > 0 && checks.every((c) => c.ok);
  const state = useMemo(() => runCircuit(ops, n), [ops, n]);
  const tour: TourStep[] = hints.map((h, i) => ({
    title: `Hint ${i + 1}`,
    tag: i === hints.length - 1 ? 'insight' : 'try',
    body: h,
    // Hints only reveal text; they never build the circuit for the learner.
    run: () => setHintCount((c) => Math.max(c, i + 1)),
  }));
  const extraPane = extra?.(ops);
  return (
    <LessonLayout
      id={id}
      formula={formula}
      misconception={misconception}
      metrics={[
        { label: 'Gates used', value: String(ops.length) },
        { label: 'Budget', value: `≤ ${budget}` },
        { label: 'Checks passed', value: `${checks.filter((c) => c.ok).length} / ${checks.length}` },
        { label: 'Hints seen', value: String(hintCount) },
        { label: 'Status', value: solved ? 'Solved ✓' : 'Open', accent: true },
      ]}
      learn={learn}
      explanation={explanation}
      tryThis={tryThis}
      quiz={quiz}
      tour={tour}
      requirement={{ met: solved, text: 'Solve the challenge: every engine check must pass.' }}
      animation={
        ops.length > 0 ? (
          <CircuitMovie ops={ops} numQubits={n} title="Your circuit in motion" perGate={10} autoPlay={false} />
        ) : (
          <p className="rounded-xl border-2 border-dashed border-line p-6 text-center text-sm text-stone-500">Build a circuit on the Explore screen to watch it run here.</p>
        )
      }
    >
      <div className="space-y-3">
        <CircuitEditor numQubits={n} ops={ops} onChange={setOps} gates={gates} maxOps={Math.max(budget + 4, 10)} cpAngles={cpAngles} />
        {solved && (
          <p className="rounded-lg bg-emerald-50 p-2.5 text-sm font-medium text-emerald-900" role="status">
            🎉 Challenge solved! Every check passed on the engine. Pass the quiz to complete it.
          </p>
        )}
        <Panes
          label="Challenge views"
          panes={[
            {
              label: 'Checks',
              content: (
                <ul className="space-y-1.5" aria-label="Challenge checklist">
                  {checks.map((c, i) => (
                    <li key={i} className={`flex items-start gap-2 text-sm ${c.ok ? 'text-emerald-800' : 'text-stone-600'}`}>
                      <span className={`mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full text-xs font-bold ${c.ok ? 'bg-emerald-500 text-white' : 'bg-stone-200 text-stone-500'}`} aria-hidden="true">
                        {c.ok ? '✓' : i + 1}
                      </span>
                      <span>
                        {c.text}
                        <span className="sr-only">{c.ok ? ' (done)' : ' (not yet)'}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ),
            },
            ...(extraPane ? [extraPane] : []),
            {
              label: 'State',
              content: (
                <div className="grid gap-4 lg:grid-cols-2">
                  <AmplitudeBars state={state} height={75} />
                  <Histogram labels={state.map((_, i) => basisLabel(i, n))} counts={probabilities(state).map((p) => Math.round(p * 1000))} ideal={probabilities(state)} height={75} title="Expected counts in 1000 shots" />
                </div>
              ),
            },
          ]}
        />
      </div>
    </LessonLayout>
  );
}
