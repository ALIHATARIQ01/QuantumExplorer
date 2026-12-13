import { useMemo, useState } from 'react';
import { basisLabel, factorTwoQubit, formatComplex, type Operation, runCircuit, type SingleGateName } from '../engine';
import { TensorAnimation } from './animations';
import { pct } from '../lib/format';
import { AmplitudeBars, Button, CircuitEditor, LessonLayout, type QuizQuestion, type TourStep } from '../components';

const quiz: QuizQuestion[] = [
  {
    prompt: 'How many complex amplitudes describe a 2-qubit state? A 5-qubit state?',
    options: ['2 and 5', '4 and 10', '4 and 32', '2 and 32'],
    answer: 2,
    explanation: 'n qubits need 2^n amplitudes: 4 for two qubits and 32 for five. This exponential growth is why simulating large quantum computers is hard.',
  },
  {
    prompt: 'The state is |10⟩. What does CNOT (control q0, target q1) produce?',
    options: ['|10⟩', '|11⟩', '|00⟩', '|01⟩'],
    answer: 1,
    explanation: 'The control q0 is 1, so the target q1 is flipped from 0 to 1.',
  },
  {
    prompt: 'What is |+⟩ ⊗ |0⟩ written out?',
    options: ['(|00⟩ + |10⟩)/√2', '(|00⟩ + |01⟩)/√2', '(|00⟩ + |11⟩)/√2', '|00⟩'],
    answer: 0,
    explanation: 'Multiply out (|0⟩ + |1⟩)/√2 ⊗ |0⟩ = (|00⟩ + |10⟩)/√2. The first qubit varies, the second stays 0.',
  },
];

export default function Lesson6() {
  const [ops, setOps] = useState<Operation[]>([]);
  const state = useMemo(() => runCircuit(ops, 2), [ops]);
  const factors = factorTwoQubit(state);

  const add = (op: Operation) => setOps((o) => (o.length >= 12 ? o : [...o, op]));
  const single = (gate: SingleGateName, target: number): Operation => ({ kind: 'single', gate, target });

  const probs = state.map((a) => a.re * a.re + a.im * a.im);
  const tour: TourStep[] = [
    { title: 'Two qubits, four amplitudes', body: 'Everything starts in |00⟩: one bar at full height, three at zero.', run: () => setOps([]) },
    { title: 'X on q0', body: 'The left digit flips: |00⟩ → |10⟩. Still a product of two separate qubits.', run: () => setOps([single('X', 0)]) },
    { title: 'CNOT copies the 1', body: 'The control q0 is 1, so the target q1 flips: |10⟩ → |11⟩.', run: () => setOps([single('X', 0), { kind: 'cnot', control: 0, target: 1 }]) },
    { title: 'H then CNOT', body: 'Now the control is in superposition. The result, (|00⟩ + |11⟩)/√2, cannot be split into two qubits.', run: () => setOps([single('H', 0), { kind: 'cnot', control: 0, target: 1 }]) },
  ];
  const goals = [
    { text: 'Make exactly |01⟩.', done: probs[1] > 0.999 },
    { text: 'Spread the state evenly over all four basis states (25% each).', done: probs.every((p) => Math.abs(p - 0.25) < 1e-6) },
  ];

  const fmtQubit = (v: { re: number; im: number }[]) => `(${formatComplex(v[0], 2)}|0⟩ + ${formatComplex(v[1], 2)}|1⟩)`;

  return (
    <LessonLayout
      id={6}
      formula={{ expr: '(a|0⟩+b|1⟩) ⊗ (c|0⟩+d|1⟩) = ac|00⟩ + ad|01⟩ + bc|10⟩ + bd|11⟩', caption: 'n qubits need 2ⁿ amplitudes. CNOT: |a, b⟩ → |a, a ⊕ b⟩.' }}
      misconception={{ myth: 'Two qubits hold 2 numbers, just like two bits.', fact: 'Two qubits are described by 4 complex amplitudes, n qubits by 2ⁿ. That is why classical simulation gets hard so fast.' }}
      metrics={[
        { label: 'Gates', value: String(ops.length) },
        ...probs.map((p, i) => ({ label: `P(${basisLabel(i, 2)})`, value: pct(p, 0) })),
        { label: 'Factors?', value: factors ? 'product' : 'entangled', accent: true },
      ]}
      learn={['Two qubits need four amplitudes', 'The tensor product', 'What CNOT does', 'When a state stops factoring']}
      explanation={
        <p>
          Two qubits have four basis states, |00⟩, |01⟩, |10⟩ and |11⟩, and the state is a list of four amplitudes. If each qubit has its
          own state, the pair is their tensor product: (a|0⟩ + b|1⟩) ⊗ (c|0⟩ + d|1⟩) = ac|00⟩ + ad|01⟩ + bc|10⟩ + bd|11⟩. The CNOT gate
          acts on two qubits at once: it flips the target qubit only when the control qubit is 1. In the labels below, the left digit is
          q0 and the right digit is q1.
        </p>
      }
      tryThis={[
        'Press X on q0, then CNOT. The state goes |00⟩ → |10⟩ → |11⟩: CNOT copied the 1 onto q1.',
        'Press H on q0, then CNOT. The "tensor product" line disappears: this state cannot be split into two separate qubits. That is the next lesson.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<TensorAnimation />}
      goals={goals}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Apply gates">
          {[0, 1].map((q) => (
            <div key={q} className="flex items-center gap-1 rounded-xl bg-stone-100 p-1">
              <span className="px-2 font-mono text-sm text-stone-600">q{q}</span>
              {(['X', 'H'] as const).map((g) => (
                <Button key={g} className="font-mono" onClick={() => add(single(g, q))}>
                  {g}
                </Button>
              ))}
            </div>
          ))}
          <Button variant="primary" className="font-mono" onClick={() => add({ kind: 'cnot', control: 0, target: 1 })}>
            CNOT q0→q1
          </Button>
          <Button variant="ghost" onClick={() => setOps([])}>
            Reset
          </Button>
        </div>
        <CircuitEditor numQubits={2} ops={ops} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
        <AmplitudeBars state={state} height={130} />
        <div className="rounded-xl bg-leaf-50 p-3 text-sm text-leaf-800" aria-live="polite">
          <div className="font-mono">
            |ψ⟩ ={' '}
            {state
              .map((a, i) => ({ a, i }))
              .filter(({ a }) => a.re * a.re + a.im * a.im > 1e-9)
              .map(({ a, i }) => `${formatComplex(a, 2)}|${basisLabel(i, 2)}⟩`)
              .join(' + ')}
          </div>
          <div className="mt-1">
            {factors ? (
              <>
                Product state: |ψ⟩ = <span className="font-mono">{fmtQubit(factors[0])} ⊗ {fmtQubit(factors[1])}</span> (q0 ⊗ q1, up to a global phase)
              </>
            ) : (
              <strong>Entangled: no pair of single-qubit states multiplies to give this state.</strong>
            )}
          </div>
        </div>
        </div>
      </div>
    </LessonLayout>
  );
}
