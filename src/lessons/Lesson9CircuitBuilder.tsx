import { useEffect, useMemo, useState } from 'react';
import { basisLabel, ccx, cnot, operationQubits, type Operation, probabilities, reducedBloch, runCircuitSteps, sample, single, operationLabel, vectorLength } from '../engine';
import { AmplitudeBars, BlochSphere, Button, CircuitEditor, Histogram, LessonLayout, Panes, Segmented, StepControls, type QuizQuestion, type TourStep } from '../components';
import { num, stateToKet } from '../lib/format';
import { CircuitPlayback } from './animations';


const PRESETS: { name: string; n: number; ops: Operation[] }[] = [
  { name: 'Bell pair', n: 2, ops: [single('H', 0), cnot(0, 1)] },
  { name: 'GHZ (3q)', n: 3, ops: [single('H', 0), cnot(0, 1), cnot(1, 2)] },
  { name: 'Uniform (3q)', n: 3, ops: [single('H', 0), single('H', 1), single('H', 2)] },
  { name: 'Interference', n: 1, ops: [single('H', 0), single('Z', 0), single('H', 0)] },
  { name: 'Toffoli AND', n: 3, ops: [single('H', 0), single('H', 1), ccx(0, 1, 2)] },
  { name: 'GHZ (4q)', n: 4, ops: [single('H', 0), cnot(0, 1), cnot(1, 2), cnot(2, 3)] },
];

const SHOTS = 1000;

const quiz: QuizQuestion[] = [
  {
    prompt: 'The GHZ circuit H, CNOT, CNOT on 3 qubits gives which outcomes?',
    options: ['All 8 equally', 'Only 000 and 111', 'Only 000', 'Only 111'],
    answer: 1,
    explanation: 'It extends the Bell state to three qubits: (|000⟩ + |111⟩)/√2. All three qubits always agree.',
  },
  {
    prompt: 'Two H gates in a row on the same qubit act like…',
    options: ['A NOT gate', 'Nothing (the identity)', 'A measurement', 'A CNOT'],
    answer: 1,
    explanation: 'H is its own inverse: H·H = I. Step through the circuit to see the amplitudes split and then recombine.',
  },
  {
    prompt: 'A Toffoli gate acts on |1, 1, 0⟩ (controls q0 and q1, target q2). What comes out?',
    options: ['|1, 1, 0⟩', '|1, 1, 1⟩', '|0, 0, 1⟩', 'A superposition'],
    answer: 1,
    explanation: 'Both controls are 1, so the target flips: |1, 1, 0⟩ → |1, 1, 1⟩. With any control at 0 nothing happens. Toffoli is a reversible AND.',
  },
];

export default function Lesson9() {
  const [n, setN] = useState(2);
  const [ops, setOps] = useState<Operation[]>(PRESETS[0].ops);
  const [step, setStep] = useState(PRESETS[0].ops.length);
  const [counts, setCounts] = useState<number[]>([]);
  // Goals only count circuits the learner edited, not untouched presets.
  const [handBuilt, setHandBuilt] = useState(false);

  const states = useMemo(() => runCircuitSteps(ops, n), [ops, n]);
  const current = states[Math.min(step, states.length - 1)];
  const labels = current.map((_, i) => basisLabel(i, n));

  // Re-sample whenever the state on display changes; the histogram always comes from the engine.
  useEffect(() => {
    setCounts(sample(current, SHOTS));
  }, [current]);

  function changeOps(next: Operation[]) {
    setOps(next);
    setStep(next.length);
  }

  function changeN(q: number) {
    setN(q);
    // Drop gates that touch qubits that no longer exist.
    const kept = ops.filter((op) => operationQubits(op).every((x) => x < q));
    changeOps(kept);
  }

  const load = (p: (typeof PRESETS)[number], s: number) => {
    setN(p.n);
    setOps(p.ops);
    setStep(s);
    setHandBuilt(false);
  };
  const tour: TourStep[] = [
    { title: 'An empty register', body: 'The Bell circuit, before any gate runs: the state is |00⟩.', run: () => load(PRESETS[0], 0) },
    { title: 'Step 1: H', body: 'The first column lights up. The amplitude splits between |00⟩ and |10⟩.', run: () => load(PRESETS[0], 1) },
    { title: 'Step 2: CNOT', body: 'The |10⟩ branch becomes |11⟩. Both small spheres shrink to the centre: entangled.', run: () => load(PRESETS[0], 2) },
    { title: 'Scale up: GHZ', body: 'One more CNOT entangles a third qubit. Only 000 and 111 ever appear in the histogram.', run: () => load(PRESETS[1], 3) },
  ];

  const finalState = states[states.length - 1];
  const finalProbs = probabilities(finalState);
  const goals = [
    {
      text: 'Build a 3-qubit GHZ state yourself: only 000 and 111, 50% each.',
      done: handBuilt && n === 3 && Math.abs(finalProbs[0] - 0.5) < 1e-6 && Math.abs(finalProbs[7] - 0.5) < 1e-6,
    },
    {
      text: 'With 1 qubit, use only H and Z gates to make a circuit that always outputs 1.',
      done: handBuilt && n === 1 && ops.length > 0 && ops.every((o) => o.kind === 'single' && (o.gate === 'H' || o.gate === 'Z')) && finalProbs[1] > 0.999,
    },
  ];

  return (
    <LessonLayout
      id={9}
      formula={{ expr: '|ψ_out⟩ = U_k ⋯ U_2 U_1 |0…0⟩', caption: 'Read a circuit left to right; the matrices multiply right to left. Toffoli: |a, b, c⟩ → |a, b, c ⊕ ab⟩.' }}
      misconception={{ myth: 'A circuit with more gates is always more powerful.', fact: 'Many gate sequences cancel: H·H = I and CNOT·CNOT = I. What matters is the overall unitary, which is what the challenges check.' }}
      metrics={[
        { label: 'Qubits', value: String(n) },
        { label: 'Gates', value: String(ops.length) },
        { label: 'Step', value: `${step} / ${ops.length}` },
        { label: 'Amplitudes', value: String(1 << n) },
        {
          label: 'Top outcome',
          value: (() => {
            const p = probabilities(current);
            const k = p.indexOf(Math.max(...p));
            return `${basisLabel(k, n)} · ${(p[k] * 100).toFixed(0)}%`;
          })(),
          accent: true,
        },
      ]}
      learn={['Reading a circuit left to right', 'Stepping through amplitudes', 'GHZ: entangling three qubits', 'Interference inside a circuit']}
      tour={tour}
      animation={<CircuitPlayback ops={ops} numQubits={n} title="Your circuit, gate by gate" />}
      goals={goals}
      explanation={
        <p>
          A quantum circuit is a sequence of gates applied to a register of qubits, read left to right. The simulator stores all 2ⁿ
          amplitudes and updates them gate by gate, which is exactly what is drawn below. Use the step controls to watch amplitudes
          split, interfere and recombine. The histogram is 1000 simulated measurements of the state at the current step.
        </p>
      }
      tryThis={[
        'Load the GHZ preset and step through it. After the first CNOT you have a Bell pair; the second CNOT spreads it to q2.',
        'Load "Interference", then remove the Z gate. The output changes from always 1 to always 0, because Z flipped the sign of one path.',
      ]}
      quiz={quiz}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Number of qubits" value={n} onChange={changeN} options={[1, 2, 3, 4].map((q) => ({ value: q, label: `${q} qubit${q > 1 ? 's' : ''}` }))} />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Presets">
            {PRESETS.map((p) => (
              <Button key={p.name} className="!px-2.5 !py-1.5 text-xs" onClick={() => load(p, p.ops.length)}>
                {p.name}
              </Button>
            ))}
          </div>
        </div>
        <CircuitEditor numQubits={n} ops={ops} onChange={(o) => { setHandBuilt(true); changeOps(o); }} activeStep={step} onJumpToStep={setStep} gates={n === 1 ? ['H', 'X', 'Y', 'Z', 'S', 'T'] : n === 2 ? ['H', 'X', 'Y', 'Z', 'S', 'T', 'CNOT', 'CZ', 'SWAP', 'CP'] : undefined} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <StepControls step={step} total={ops.length} onStep={(s) => setStep(Math.max(0, Math.min(ops.length, s)))} />
        <p className="text-sm text-stone-600" aria-live="polite">
          {step === 0 ? 'Initial state |' + '0'.repeat(n) + '⟩.' : `After gate ${step}: ${operationLabel(ops[step - 1])}.`}
        </p>
        </div>
        <Panes
          label="Experiment views"
          panes={[
            {
              label: 'Amplitudes & shots',
              content: (
              <div className="grid gap-6 lg:grid-cols-2">
                <AmplitudeBars state={current} height={80} />
                <div>
                  <Histogram labels={labels} counts={counts.length === current.length ? counts : current.map(() => 0)} ideal={probabilities(current)} height={80} />
                  <Button className="mt-1 !py-1 text-xs" onClick={() => setCounts(sample(current, SHOTS))}>
                    Re-run {SHOTS} shots
                  </Button>
                </div>
              </div>
              ),
            },
            {
              label: 'Execution trace',
              content: (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left text-sm" aria-label="Execution trace">
                  <thead className="bg-stone-50 font-mono text-[11px] uppercase tracking-widest text-stone-500">
                    <tr>
                      <th className="px-3 py-2">Step</th>
                      <th className="px-3 py-2">Gate</th>
                      <th className="px-3 py-2">State after this step</th>
                    </tr>
                  </thead>
                  <tbody>
                    {states.map((s, i) => (
                      <tr
                        key={i}
                        className={`cursor-pointer border-t border-stone-100 ${i === step ? 'bg-leaf-50' : 'hover:bg-stone-50'}`}
                        onClick={() => setStep(i)}
                      >
                        <td className="px-3 py-1.5 font-mono tabular-nums">
                          <button type="button" className="w-full text-left" onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined} aria-label={`Go to step ${i}`}>
                            {i}
                          </button>
                        </td>
                        <td className="px-3 py-1.5 font-mono text-stone-700">{i === 0 ? 'start' : operationLabel(ops[i - 1])}</td>
                        <td className={`px-3 py-1.5 font-mono ${i === step ? 'text-leaf-800' : 'text-stone-600'}`}>{stateToKet(s)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              ),
            },
            {
              label: 'Each qubit',
              content: (
                <>
                <div className="flex flex-wrap justify-center gap-4">
                  {Array.from({ length: n }, (_, q) => {
                    const b = reducedBloch(current, q, n);
                    return (
                      <div key={q} className="w-[140px] text-center">
                        <BlochSphere vector={b} size={140} label={`Qubit ${q} reduced Bloch vector, length ${num(vectorLength(b), 2)}`} />
                        <div className="text-xs text-stone-600">
                          q{q}: |r| = {num(vectorLength(b), 2)}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-stone-500">Small spheres show each qubit on its own. A vector shorter than 1 means that qubit is entangled with the others.</p>
                </>
              ),
            },
          ]}
        />
      </div>
    </LessonLayout>
  );
}
