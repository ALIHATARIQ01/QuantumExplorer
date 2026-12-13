import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import {
  applySingleQubitGate,
  blochFromState,
  FIXED_GATES,
  type FixedSingleGate,
  formatComplex,
  GATE_INFO,
  GATE_ROTATIONS,
  probabilities,
  rotation,
  type StateVector,
  zeroState,
} from '../engine';
import { BlochSphere, Button, LessonLayout, MatrixView, Readout, type QuizQuestion, type TourStep } from '../components';
import { pct } from '../lib/format';
import { GateAnimation } from './animations';


const GATES: FixedSingleGate[] = ['X', 'Y', 'Z', 'H', 'S', 'T'];

const quiz: QuizQuestion[] = [
  {
    prompt: 'Starting from |0⟩, which gate gives an equal superposition of 0 and 1?',
    options: ['X', 'Z', 'H', 'T'],
    answer: 2,
    explanation: 'H rotates |0⟩ (north pole) to |+⟩ on the equator, giving 50/50 probabilities.',
  },
  {
    prompt: 'You apply Z to |0⟩. What changes?',
    options: ['It becomes |1⟩', 'Nothing observable: |0⟩ sits on the z-axis', 'It becomes |+⟩', 'The probabilities become 50/50'],
    answer: 1,
    explanation: 'Z rotates about the z-axis, and |0⟩ lies on that axis, so the point does not move.',
  },
  {
    prompt: 'How many T gates equal one S gate?',
    options: ['1', '2', '4', '8'],
    answer: 1,
    explanation: 'T is a 45° turn about z and S is a 90° turn, so T·T = S (and four T gates make Z).',
  },
];

export default function Lesson2() {
  const [state, setState] = useState<StateVector>(() => zeroState(1));
  const [shown, setShown] = useState(() => blochFromState(zeroState(1)));
  const [lastGate, setLastGate] = useState<FixedSingleGate>('H');
  const [history, setHistory] = useState<FixedSingleGate[]>([]);
  const [busy, setBusy] = useState(false);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => () => stopRef.current(), []);

  function apply(g: FixedSingleGate, from: StateVector = state, prefix: FixedSingleGate[] = history) {
    stopRef.current();
    const start = from;
    const end = applySingleQubitGate(start, FIXED_GATES[g], 0, 1);
    const { axis, angle } = GATE_ROTATIONS[g];
    setLastGate(g);
    setBusy(true);
    // Each animation frame is the engine applying a partial rotation R_axis(t·angle) to the start state.
    const controls = animate(0, 1, {
      duration: 0.6,
      ease: 'easeInOut',
      onUpdate: (t) => setShown(blochFromState(applySingleQubitGate(start, rotation(axis, t * angle), 0, 1))),
      onComplete: () => {
        setState(end);
        setShown(blochFromState(end));
        setHistory([...prefix, g].slice(-12));
        setBusy(false);
      },
    });
    stopRef.current = () => controls.stop();
  }

  function reset() {
    stopRef.current();
    const z = zeroState(1);
    setState(z);
    setShown(blochFromState(z));
    setHistory([]);
    setBusy(false);
  }

  /** Jump to the state after `seq` (computed instantly by the engine), then animate the final gate. */
  function playSequence(seq: FixedSingleGate[]) {
    const prefix = seq.slice(0, -1);
    const start = prefix.reduce((s, g) => applySingleQubitGate(s, FIXED_GATES[g], 0, 1), zeroState(1));
    setState(start);
    setShown(blochFromState(start));
    if (seq.length) apply(seq[seq.length - 1], start, prefix);
    else reset();
  }

  const tour: TourStep[] = [
    { title: 'Start at |0⟩', body: 'Every experiment starts at the north pole.', run: () => playSequence([]) },
    { title: 'H: into superposition', body: 'H rotates 180° about the diagonal axis, taking |0⟩ to |+⟩ on the equator.', run: () => playSequence(['H']) },
    { title: 'Z: flip the phase', body: 'Z turns the point half-way around the equator, to |−⟩. The probabilities are still 50/50.', run: () => playSequence(['H', 'Z']) },
    { title: 'H again: interference', tag: 'insight', note: 'Changing basis turns one kind of flip into another. This trick appears in almost every quantum algorithm.', body: 'H maps |−⟩ to |1⟩. The phase flip became a bit flip: H·Z·H = X.', run: () => playSequence(['H', 'Z', 'H']) },
  ];

  const vec = blochFromState(state);
  const goals = [
    { text: 'Reach |−i⟩ (Bloch y = −1) without pressing Y.', done: vec.y < -0.999 && !history.includes('Y') },
    { text: 'Use at least 4 gates and land back exactly on |0⟩.', done: history.length >= 4 && vec.z > 0.999 },
  ];

  const m = FIXED_GATES[lastGate];
  const [p0, p1] = probabilities(state);
  const rot = GATE_ROTATIONS[lastGate];

  return (
    <LessonLayout
      id={2}
      formula={{ expr: "|ψ'⟩ = U|ψ⟩,  U†U = I", caption: 'Every gate is a unitary matrix, which on the Bloch sphere is a rotation. H = (X + Z)/√2.' }}
      misconception={{ myth: 'The Hadamard gate is a coin flip that randomizes the qubit.', fact: 'H is deterministic and reversible: applying it twice gives back exactly the state you started with. Randomness only appears when you measure.' }}
      metrics={[
        { label: 'Gates applied', value: String(history.length) },
        { label: 'Last gate', value: history.length ? history[history.length - 1] : '—' },
        { label: 'α', value: formatComplex(state[0], 2) },
        { label: 'β', value: formatComplex(state[1], 2) },
        { label: 'P(1)', value: pct(p1, 0), accent: true },
      ]}
      learn={['Gates are 2×2 matrices', 'H makes superposition', 'Z changes phase, not odds', 'Interference: H·Z·H = X']}
      explanation={
        <p>
          Quantum gates change a qubit's state without measuring it. Every single-qubit gate is a 2×2 matrix that multiplies the
          vector (α, β), and geometrically it is a rotation of the Bloch sphere. X, Y and Z are half-turns about their axes, H is a
          half-turn about the diagonal between x and z, and S and T are quarter and eighth turns about z. Gates are reversible: you
          can always undo a rotation.
        </p>
      }
      tryThis={[
        'From |0⟩, press H, then Z, then H again. You end up at |1⟩, even though Z alone does nothing to |0⟩. That is interference.',
        'Press H once, then T eight times. Watch the point travel around the equator in 45° steps and come back where it started.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<GateAnimation />}
      goals={goals}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,320px)_1fr] md:items-start">
        <div className="mx-auto w-full max-w-[320px]">
          <BlochSphere vector={shown} size={320} animated={false} />
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Apply a gate">
            {GATES.map((g) => (
              <Button key={g} variant={g === lastGate ? 'primary' : 'secondary'} className="min-w-[3rem] font-mono text-base" onClick={() => apply(g)} disabled={busy} title={GATE_INFO[g]}>
                {g}
              </Button>
            ))}
            <Button variant="ghost" onClick={reset}>
              Reset to |0⟩
            </Button>
          </div>
          <div className="rounded-xl border border-line p-3">
            <MatrixView label={lastGate} rows={m.map((r) => r.map((z) => formatComplex(z, 3)))} />
            <p className="mt-2 text-sm text-stone-600">
              {GATE_INFO[lastGate]} Rotation of {((rot.angle * 180) / Math.PI).toFixed(0)}° about the {rot.axisLabel} axis.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Readout label="α" value={formatComplex(state[0])} />
            <Readout label="β" value={formatComplex(state[1])} />
            <Readout label="P(0)" value={pct(p0)} />
            <Readout label="P(1)" value={pct(p1)} />
          </div>
          <p className="text-sm text-stone-600" aria-live="polite">
            Gates applied: <span className="font-mono">{history.length ? `|0⟩ → ${history.join(' → ')}` : 'none yet'}</span>
          </p>
        </div>
      </div>
    </LessonLayout>
  );
}
