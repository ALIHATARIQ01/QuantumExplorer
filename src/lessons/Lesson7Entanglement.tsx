import { useMemo, useState } from 'react';
import {
  cnot,
  concurrence,
  formatComplex,
  purityOf,
  reducedDensity,
  vonNeumannEntropy,
  measureQubit,
  mul,
  type Operation,
  reducedBloch,
  runCircuit,
  sample,
  single,
  type StateVector,
  sub,
  vectorLength,
} from '../engine';
import { AmplitudeBars, BlochSphere, Button, Card, CircuitEditor, LessonLayout, MatrixView, Panes, Readout, type QuizQuestion, type TourStep } from '../components';
import { num } from '../lib/format';
import { EntanglementAnimation } from './animations';


const quiz: QuizQuestion[] = [
  {
    prompt: 'In the Bell state (|00⟩ + |11⟩)/√2 you measure q0 and get 1. What will q1 give?',
    options: ['0', '1', '0 or 1 at random', 'It cannot be measured anymore'],
    answer: 1,
    explanation: 'Only |00⟩ and |11⟩ have non-zero amplitude, so once q0 = 1 the state is |11⟩ and q1 must be 1.',
  },
  {
    prompt: 'Why is the Bell state not a product of two single-qubit states?',
    options: [
      'Because it has two terms',
      'Because a00·a11 − a01·a10 ≠ 0',
      'Because its amplitudes are not real',
      'Because CNOT was used',
    ],
    answer: 1,
    explanation: 'A product (a|0⟩+b|1⟩)⊗(c|0⟩+d|1⟩) always has a00·a11 = ac·bd = ad·bc = a01·a10. For the Bell state it is ½ − 0 = ½.',
  },
  {
    prompt: 'Each qubit of a Bell pair, looked at alone, has a Bloch vector of length…',
    options: ['1, pointing up', '1, pointing at the equator', '0: it has no definite direction of its own', '2'],
    answer: 2,
    explanation: 'All the information is in the correlations. Each qubit alone is maximally mixed, so its reduced Bloch vector is at the centre.',
  },
];

const PREP: Operation[] = [single('H', 0), cnot(0, 1)];

export default function Lesson7() {
  const [ops, setOps] = useState<Operation[]>([]);
  // After a measurement the state is no longer the circuit output, so keep it separately.
  const [measured, setMeasured] = useState<{ state: StateVector; note: string } | null>(null);
  const [pairs, setPairs] = useState<number[]>([0, 0, 0, 0]);
  const [collapsedBell, setCollapsedBell] = useState(false);

  const circuitState = useMemo(() => runCircuit(ops, 2), [ops]);
  const state = measured?.state ?? circuitState;
  const det = sub(mul(state[0], state[3]), mul(state[1], state[2]));
  const C = concurrence(state);
  const b0 = reducedBloch(state, 0, 2);
  const b1 = reducedBloch(state, 1, 2);

  function addGate(op: Operation) {
    setMeasured(null);
    setOps((o) => [...o, op]);
  }

  function measure(q: 0 | 1) {
    if (concurrence(state) > 0.5) setCollapsedBell(true);
    const r = measureQubit(state, q, 2);
    const other = q === 0 ? 1 : 0;
    const otherP1 = reducedBloch(r.state, other, 2);
    setMeasured({
      state: r.state,
      note: `Measured q${q} = ${r.outcome} (this had probability ${num(r.probability, 2)}). q${other} now has P(1) = ${num((1 - otherP1.z) / 2, 2)}.`,
    });
  }

  function runPairs(n: number) {
    // Prepare the Bell state fresh and measure both qubits each shot.
    const c = sample(runCircuit(PREP, 2), n);
    setPairs((p) => p.map((v, i) => v + c[i]));
  }

  const isBell = C > 0.999;

  /** Measure q0 of a freshly prepared Bell pair (used by the tour). */
  function bellThenMeasure() {
    setOps(PREP);
    const r = measureQubit(runCircuit(PREP, 2), 0, 2);
    setMeasured({ state: r.state, note: `Measured q0 = ${r.outcome}. q1 is now certain to give ${r.outcome} as well.` });
  }

  const tour: TourStep[] = [
    { title: 'Two independent qubits', body: 'Start with |00⟩. Each qubit has its own Bloch vector of length 1.', run: () => { setMeasured(null); setOps([]); } },
    { title: 'H on q0', body: 'q0 is now in superposition, q1 is still |0⟩. Still a product state: the determinant below is 0.', run: () => { setMeasured(null); setOps([single('H', 0)]); } },
    { title: 'CNOT: entangle', body: 'Now (|00⟩ + |11⟩)/√2. Both small Bloch vectors shrink to the centre: neither qubit has a state of its own.', run: () => { setMeasured(null); setOps(PREP); } },
    { title: 'Measure q0', note: 'No message travels: on its own, q1 still gives 0 or 1 at random. Only comparing results reveals the link.', body: 'The outcome is random, but q1 instantly becomes the same value. Its Bloch vector jumps to a pole.', run: bellThenMeasure },
  ];

  const goals = [
    { text: 'Build an entangled pair whose qubits always DISAGREE (only 01 and 10 possible).', done: isBell && Math.abs(state[1].re ** 2 + state[1].im ** 2 + state[2].re ** 2 + state[2].im ** 2 - 1) < 1e-6 },
    { text: 'Entangle the qubits yourself, then press Measure and watch the partner collapse.', done: collapsedBell },
  ];

  return (
    <LessonLayout
      id={7}
      formula={{ expr: '|Φ⁺⟩ = (|00⟩ + |11⟩)/√2 ≠ |a⟩ ⊗ |b⟩', caption: 'Test: a product state has a₀₀·a₁₁ − a₀₁·a₁₀ = 0. Each half alone is ρ = Tr₂|Φ⁺⟩⟨Φ⁺| = I/2.' }}
      misconception={{ myth: 'Entanglement lets you send messages faster than light.', fact: 'Each side alone sees 50/50 random results whatever the other side does. The correlation only shows up when the results are compared over an ordinary channel.' }}
      metrics={[
        { label: 'Concurrence', value: num(C, 2), accent: true },
        { label: '|r| q0', value: num(vectorLength(b0), 2) },
        { label: '|r| q1', value: num(vectorLength(b1), 2) },
        { label: 'Measured', value: measured ? 'yes' : 'no' },
      ]}
      learn={['How H + CNOT entangles', 'Why a Bell state cannot be factored', 'Each half alone is random', 'Measuring one fixes the other']}
      explanation={
        <p>
          Apply H to q0 and then CNOT, and you get the Bell state (|00⟩ + |11⟩)/√2. Each qubit on its own is a perfect coin flip, yet the
          two always agree: measuring one instantly fixes what the other will show. This state cannot be written as "state of q0" ⊗
          "state of q1", which is what entangled means. It does not let you send messages faster than light, because each side alone
          still sees random results.
        </p>
      }
      tryThis={[
        'Build the Bell state (H, then CNOT), then press "Measure q0". Look at q1\'s Bloch sphere: it jumps from the centre to a pole.',
        'Run 1000 Bell pairs and look at the table: 01 and 10 never appear, even though each qubit alone is 50/50.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<EntanglementAnimation />}
      goals={goals}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Build and measure">
          <Button className="!px-2.5 !py-1 font-mono text-xs" onClick={() => addGate(single('H', 0))}>H on q0</Button>
          <Button className="!px-2.5 !py-1 font-mono text-xs" onClick={() => addGate(single('X', 1))}>X on q1</Button>
          <Button className="!px-2.5 !py-1 font-mono text-xs" onClick={() => addGate(cnot(0, 1))}>CNOT q0→q1</Button>
          <Button variant="primary" className="!px-2.5 !py-1 text-xs" onClick={() => { setMeasured(null); setOps(PREP); }}>Build Bell state</Button>
          <Button className="!px-2.5 !py-1 text-xs" onClick={() => measure(0)}>Measure q0</Button>
          <Button className="!px-2.5 !py-1 text-xs" onClick={() => measure(1)}>Measure q1</Button>
          <Button variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => { setMeasured(null); setOps([]); }}>Reset</Button>
        </div>
        <CircuitEditor numQubits={2} ops={ops} />
        {measured && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
            {measured.note}
          </p>
        )}
        <Panes
          label="Experiment views"
          panes={[
            {
              label: 'State',
              content: (
                <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
                    <AmplitudeBars state={state} height={130} />
                    <div className="flex justify-center gap-3">
                      {[b0, b1].map((b, q) => (
                        <div key={q} className="w-[130px] text-center">
                          <BlochSphere vector={b} size={130} label={`Reduced Bloch vector of q${q}, length ${num(vectorLength(b), 2)}`} />
                          <div className="text-xs text-stone-600">
                            q{q} alone, length {num(vectorLength(b), 2)}
                          </div>
                        </div>
                      ))}
                    </div>
                </div>
              ),
            },
            {
              label: 'Factoring test',
              content: (
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Readout label="a00·a11 − a01·a10" value={formatComplex(det, 3)} hint="Zero exactly when the state factors" />
                    <Readout label="Entanglement (concurrence)" value={num(C, 3)} />
                    <Readout label="Can it be factored?" value={C < 1e-6 ? 'Yes: product state' : 'No: entangled'} />
                  </div>
                  <p className="text-sm text-stone-600">
                    Why it cannot be factored: a product (a|0⟩+b|1⟩)⊗(c|0⟩+d|1⟩) has amplitudes ac, ad, bc, bd, so a00·a11 = abcd = a01·a10 and the
                    difference above is always 0. {isBell ? 'Here it is ½, so no choice of a, b, c, d works.' : ''}
                  </p>
                </div>
              ),
            },
            {
              label: 'Partial trace',
              content: (
                <div className="grid gap-4 md:grid-cols-2">
                  {[0, 1].map((q) => {
                    const rho = reducedDensity(state, [q], 2);
                    return (
                      <div key={q} className="space-y-2">
                        <MatrixView label={`ρ(q${q}) = Tr_q${1 - q}`} rows={rho.map((r) => r.map((z) => formatComplex(z, 2)))} />
                        <div className="grid grid-cols-2 gap-2">
                          <Readout label="Purity Tr(ρ²)" value={num(purityOf(rho), 3)} />
                          <Readout label="Entropy S(ρ)" value={`${num(vonNeumannEntropy(rho), 3)} bit`} />
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-sm text-stone-600 md:col-span-2">
                    The partial trace sums over the other qubit and gives what one side can see on its own. For a Bell pair it is I/2: purity ½ and
                    1 bit of entropy, a perfectly random coin, even though the pair as a whole is a pure state.
                  </p>
                </div>
              ),
            },
            {
              label: 'Repeat 1000×',
              content: (
              <Card title="Repeat the experiment">
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={() => runPairs(100)}>Prepare & measure 100 pairs</Button>
                  <Button variant="primary" onClick={() => runPairs(1000)}>1000 pairs</Button>
                  <Button variant="ghost" onClick={() => setPairs([0, 0, 0, 0])}>Clear</Button>
                </div>
                <table className="mt-3 w-full max-w-sm text-center text-sm" aria-label="Joint measurement counts">
                  <thead>
                    <tr>
                      <th className="p-2" />
                      <th className="p-2 font-medium text-stone-600">q1 = 0</th>
                      <th className="p-2 font-medium text-stone-600">q1 = 1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[0, 1].map((a) => (
                      <tr key={a}>
                        <th className="p-2 font-medium text-stone-600">q0 = {a}</th>
                        {[0, 1].map((b) => (
                          <td key={b} className={`rounded p-2 font-mono tabular-nums ${a === b ? 'bg-leaf-50 text-leaf-800' : 'text-stone-400'}`}>
                            {pairs[(a << 1) | b]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
              ),
            },
          ]}
        />
      </div>
    </LessonLayout>
  );
}
