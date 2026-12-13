import { useMemo, useState } from 'react';
import { basisLabel, identifyBellState, type Operation, probabilities, runCircuit, sample } from '../engine';
import { AmplitudeBars, Button, CircuitEditor, Histogram, LessonLayout, Panes, type QuizQuestion, type TourStep } from '../components';
import { pct } from '../lib/format';
import { CircuitPlayback, VerificationAnimation } from './animations';


/** Minimum gate count: one gate cannot entangle |00⟩ (single-qubit gates keep it a product, and CNOT/CZ/SWAP leave |00⟩ unchanged). */
export const MIN_BELL_GATES = 2;
const SHOTS = 1000;

export interface Verification {
  counts: number[];
  passed: boolean;
  reason: string;
}

/**
 * Verify a claimed Bell state from measurement data alone: outcomes must be
 * perfectly correlated (only 00/11) or anti-correlated (only 01/10), and the
 * two allowed outcomes must each appear roughly half the time.
 */
export function verifyByMeasurement(counts: number[]): Verification {
  const shots = counts.reduce((a, b) => a + b, 0);
  const corr = counts[0] + counts[3];
  const anti = counts[1] + counts[2];
  const pair = corr >= anti ? [0, 3] : [1, 2];
  const forbidden = shots - (counts[pair[0]] + counts[pair[1]]);
  const balance = counts[pair[0]] / shots;
  // 5 standard deviations around 0.5 for 1000 shots is about ±0.08.
  const tol = 5 * Math.sqrt(0.25 / shots);
  if (forbidden > 0) return { counts, passed: false, reason: `${forbidden} shot(s) gave uncorrelated outcomes, so the qubits are not perfectly linked.` };
  if (Math.abs(balance - 0.5) > tol) return { counts, passed: false, reason: `Outcomes are lopsided (${pct(balance)} vs ${pct(1 - balance)}); a Bell state gives 50/50.` };
  return {
    counts,
    passed: true,
    reason: `Only ${basisLabel(pair[0], 2)} and ${basisLabel(pair[1], 2)} appeared, about 50/50: ${corr >= anti ? 'perfectly correlated' : 'perfectly anti-correlated'}.`,
  };
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'Why can no single gate turn |00⟩ into a Bell state?',
    options: [
      'Gates are too slow',
      'A single-qubit gate keeps a product state, and CNOT/CZ/SWAP leave |00⟩ unchanged',
      'Bell states need three qubits',
      'It can, using H',
    ],
    answer: 1,
    explanation: 'You first need superposition (one H) and then a two-qubit gate that acts on it (one CNOT), so 2 is the minimum.',
  },
  {
    prompt: 'Your 1000 shots show only 00 and 11, about 50/50. Is that enough to prove the state is entangled?',
    options: [
      'Yes, completely',
      'Not quite: a classical coin copied to both qubits gives the same Z-basis statistics, so you also check in another basis or trust the amplitudes',
      'No, Bell states give all four outcomes',
      'Yes, if you also see 01',
    ],
    answer: 1,
    explanation: 'Correlation in one basis is necessary but not sufficient. Real experiments also measure in the X basis (or test a Bell inequality). Here the engine also checks the amplitudes exactly.',
  },
  {
    prompt: 'You put an X gate on q1 before H and CNOT. Which Bell state comes out?',
    options: ['Φ+ = (|00⟩ + |11⟩)/√2', 'Ψ+ = (|01⟩ + |10⟩)/√2', 'Φ− = (|00⟩ − |11⟩)/√2', 'No Bell state'],
    answer: 1,
    explanation: 'Starting from |01⟩, H on q0 gives (|01⟩ + |11⟩)/√2 and CNOT flips q1 in the second term: (|01⟩ + |10⟩)/√2 = Ψ+. The qubits now always disagree.',
  },
];

export default function Lesson19() {
  const [ops, setOps] = useState<Operation[]>([]);
  const [verification, setVerification] = useState<Verification | null>(null);

  const state = useMemo(() => runCircuit(ops, 2), [ops]);
  const bell = identifyBellState(state);
  const minimal = ops.length === MIN_BELL_GATES;
  const solved = Boolean(bell) && minimal && Boolean(verification?.passed);

  function change(next: Operation[]) {
    setOps(next);
    setVerification(null);
  }

  const tour: TourStep[] = [
    { title: 'Can one gate do it?', tag: 'problem', body: 'H alone gives (|00⟩ + |10⟩)/√2: superposition, but still a product state. Not a Bell state.', run: () => change([{ kind: 'single', gate: 'H', target: 0 }]) },
    { title: 'What about CNOT alone?', tag: 'problem', body: 'On |00⟩ the control is 0, so CNOT does nothing at all. Still |00⟩.', run: () => change([{ kind: 'cnot', control: 0, target: 1 }]) },
    { title: 'Your turn', tag: 'try', body: 'So one gate is never enough. Which two gates, in which order? Build it below, then verify by measurement.', run: () => change([]) },
  ];

  const checks = [
    { ok: Boolean(bell), text: bell ? `State is the Bell state ${bell.name} = ${bell.ket}` : 'State is a Bell state (checked exactly by the engine)' },
    { ok: Boolean(bell) && minimal, text: `Uses the minimum of ${MIN_BELL_GATES} gates (you used ${ops.length})` },
    { ok: Boolean(verification?.passed), text: verification ? verification.reason : `Verified by ${SHOTS} measurements` },
  ];

  return (
    <LessonLayout
      id={19}
      formula={{ expr: 'CNOT · (H ⊗ I) |00⟩ = (|00⟩ + |11⟩)/√2', caption: 'One gate for superposition, one gate to link the qubits: the minimum is 2.' }}
      misconception={{ myth: 'Seeing only 00 and 11 in the results proves the qubits are entangled.', fact: 'A classical coin copied to both qubits gives the same Z-basis statistics. Entanglement also needs correlation in a second basis, which is what the CHSH lesson tests.' }}
      metrics={[
        { label: 'Gates used', value: String(ops.length) },
        { label: 'Minimum', value: String(MIN_BELL_GATES) },
        { label: 'Bell state', value: bell ? bell.name : 'no' },
        { label: 'Verified', value: verification ? (verification.passed ? 'yes' : 'failed') : '—', accent: true },
      ]}
      learn={['One gate is never enough', 'Superposition, then a link', 'Verifying from measurements', 'Correlation vs entanglement']}
      explanation={
        <p>
          Time to put it all together. Starting from |00⟩, build any of the four Bell states using as few gates as possible. The engine checks
          your final amplitudes exactly, but a real lab cannot see amplitudes, only measurement results. So after building it, verify your
          state by measuring it 1000 times and checking that the results are perfectly correlated and evenly split.
        </p>
      }
      tryThis={[
        'Build a Bell state with H and CNOT, then press "Verify by measurement".',
        'Find a different Bell state: add one X before the H or the CNOT. Then try the challenge with CZ instead of CNOT (hint: you need extra H gates).',
      ]}
      quiz={quiz}
      tour={tour}
      requirement={{ met: solved, text: 'Solve the challenge first.' }}
    >
      <div className="space-y-5">
        <CircuitEditor numQubits={2} ops={ops} onChange={change} maxOps={10} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => setVerification(verifyByMeasurement(sample(state, SHOTS)))} disabled={ops.length === 0}>
            Verify by measurement ({SHOTS} shots)
          </Button>
        </div>
        {bell && !minimal && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
            That is a Bell state, made with {ops.length} gates. Can you do it with {MIN_BELL_GATES}?
          </p>
        )}
        {solved && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-900" role="status">
            🎉 Challenge solved! You built {bell?.name} with the minimum number of gates and verified it by measurement.
          </p>
        )}
        <Panes
          label="Experiment views"
          panes={[
            {
              label: 'Checklist',
              content: (
              <ul className="space-y-2" aria-label="Challenge checklist">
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
            {
              label: 'Results',
              content: (
              <div className="grid gap-6 lg:grid-cols-2">
                <AmplitudeBars state={state} height={100} />
                {verification ? (
                  <Histogram labels={['00', '01', '10', '11']} counts={verification.counts} ideal={probabilities(state)} height={100} title="Verification shots" />
                ) : (
                  <div className="flex items-center justify-center rounded-xl border-2 border-dashed border-line p-6 text-sm text-stone-500">
                    Measurement results appear here after verification.
                  </div>
                )}
              </div>
              ),
            },
            {
              label: 'Watch your circuit',
              content:
                ops.length > 0 ? (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <CircuitPlayback ops={ops} numQubits={2} title="Your circuit in motion" autoPlay={false} />
                    <VerificationAnimation ops={ops} />
                  </div>
                ) : (
                  <p className="rounded-xl border-2 border-dashed border-line p-6 text-center text-sm text-stone-500">Add a gate to watch your circuit run.</p>
                ),
            },
          ]}
        />
      </div>
    </LessonLayout>
  );
}
