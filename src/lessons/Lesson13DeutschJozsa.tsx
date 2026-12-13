import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { basisLabel, djCircuit, djEvaluate, type DJOracle, runDeutschJozsa, sampleFromProbabilities } from '../engine';
import { Button, CircuitEditor, CircuitMovie, Histogram, LessonLayout, Segmented, type QuizQuestion, type TourStep } from '../components';
import { PredictFirst } from '../components/PredictFirst';
import { pct } from '../lib/format';
import { CircuitPlayback } from './animations';

const quiz: QuizQuestion[] = [
  {
    prompt: 'Deutsch–Jozsa measures all inputs as 0. What does that mean?',
    options: ['f is balanced', 'f is constant', 'f(0) = 0', 'The run failed'],
    answer: 1,
    explanation: 'For a constant f the phases from the oracle are all the same, so the final Hadamards send all amplitude back to |0…0⟩.',
  },
  {
    prompt: 'Why is the helper qubit prepared in |−⟩ = (|0⟩ − |1⟩)/√2?',
    options: ['To make it random', 'So that XOR-ing f(x) into it becomes a phase (−1)^f(x) on the input (phase kickback)', 'Because the oracle needs two qubits', 'It is measured at the end'],
    answer: 1,
    explanation: 'X|−⟩ = −|−⟩, so when f(x) = 1 the oracle flips the sign of that branch instead of changing the helper. The answer ends up in the phases.',
  },
  {
    prompt: 'With n = 3 input bits, how many classical queries might you need to be certain?',
    options: ['1', '2', '5', '8'],
    answer: 2,
    explanation: 'In the worst case the first 2ⁿ⁻¹ = 4 answers are all equal, and only the 5th tells you. The quantum circuit always needs exactly 1 query.',
  },
];

/* ------------------------- Deutsch–Jozsa ------------------------- */

function oracleName(o: DJOracle, n: number): string {
  return o.type === 'constant' ? `Constant f(x) = ${o.value}` : `Balanced: f(x) = parity of bits ${o.mask.toString(2).padStart(n, '0')}`;
}

interface DJState {
  n: number;
  oracle: DJOracle;
  mystery: boolean;
  revealed: boolean;
  counts: number[] | null;
}
const DJ_INITIAL: DJState = { n: 2, oracle: { type: 'balanced', mask: 3 }, mystery: false, revealed: false, counts: null };

/** Run the DJ circuit and sample 100 shots of the input register. */
const runDJ = (s: DJState): DJState => ({ ...s, counts: sampleFromProbabilities(runDeutschJozsa(s.oracle, s.n).inputProbabilities, 100) });

function DeutschJozsa({ dj, setDj }: { dj: DJState; setDj: Dispatch<SetStateAction<DJState>> }) {
  const { n, oracle, mystery, revealed, counts } = dj;
  const patch = (p: Partial<DJState>) => setDj((s) => ({ ...s, ...p }));
  const setRevealed = (r: boolean) => patch({ revealed: r });
  const setCounts = (c: number[] | null) => patch({ counts: c });

  const options: DJOracle[] = useMemo(
    () => [
      { type: 'constant', value: 0 },
      { type: 'constant', value: 1 },
      ...Array.from({ length: (1 << n) - 1 }, (_, i) => ({ type: 'balanced' as const, mask: i + 1 })),
    ],
    [n],
  );

  const result = useMemo(() => runDeutschJozsa(oracle, n), [oracle, n]);
  const ops = useMemo(() => djCircuit(oracle, n), [oracle, n]);
  const hidden = mystery && !revealed;

  function pick(o: DJOracle) {
    patch({ oracle: o, mystery: false, counts: null });
  }

  function pickMystery() {
    patch({ oracle: options[Math.floor(Math.random() * options.length)], mystery: true, revealed: false, counts: null });
  }

  function changeN(q: number) {
    patch({ n: q, oracle: { type: 'constant', value: 0 }, mystery: false, counts: null });
  }

  return (
    <div className="space-y-4">
      <details className="rounded-lg border border-line bg-paper/70 px-3 py-1.5 text-sm text-stone-700">
        <summary className="label cursor-pointer">How it works</summary>
        <p className="mt-1">
          A black-box function f takes n bits and is promised to be either <strong>constant</strong> (same output for every input) or{' '}
          <strong>balanced</strong> (0 for half the inputs, 1 for the other half). Classically you may need {(1 << (n - 1)) + 1} queries to be
          sure. The quantum circuit queries f once, on a superposition of all inputs, and measures.
        </p>
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Input qubits" value={n} onChange={changeN} options={[1, 2, 3].map((q) => ({ value: q, label: `n = ${q}` }))} />
        <Button variant="primary" onClick={pickMystery}>
          🎲 Mystery oracle
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose oracle">
        {options.map((o) => {
          const active = !mystery && JSON.stringify(o) === JSON.stringify(oracle);
          return (
            <Button key={JSON.stringify(o)} variant={active ? 'primary' : 'secondary'} className="!px-2.5 !py-1.5 text-xs" onClick={() => pick(o)}>
              {o.type === 'constant' ? `const ${o.value}` : `balanced ${o.mask.toString(2).padStart(n, '0')}`}
            </Button>
          );
        })}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          {hidden ? (
            <div className="flex h-32 items-center justify-center rounded-xl border-2 border-dashed border-stone-300 text-stone-500">Oracle hidden: run it and decide!</div>
          ) : (
            <CircuitEditor numQubits={n + 1} ops={ops} />
          )}
          {!hidden && (
            <details className="rounded-xl border border-line bg-paper p-2">
              <summary className="cursor-pointer text-sm font-medium text-leaf-800">▶ Watch this circuit run gate by gate</summary>
              <div className="mt-2">
                <CircuitPlayback ops={ops} numQubits={n + 1} title="Deutsch–Jozsa in motion" autoPlay={false} />
              </div>
            </details>
          )}
          <p className="text-xs text-stone-500">Qubits q0…q{n - 1} are inputs; q{n} is the helper qubit, prepared in |−⟩ so the oracle writes f(x) into the phase.</p>
          <div className="overflow-x-auto">
            <table className="text-center text-sm" aria-label="Truth table">
              <tbody>
                <tr>
                  <th className="pr-3 text-left font-medium text-stone-600">x</th>
                  {Array.from({ length: 1 << n }, (_, x) => (
                    <td key={x} className="px-2 font-mono">{basisLabel(x, n)}</td>
                  ))}
                </tr>
                <tr>
                  <th className="pr-3 text-left font-medium text-stone-600">f(x)</th>
                  {Array.from({ length: 1 << n }, (_, x) => (
                    <td key={x} className="px-2 font-mono">{hidden ? '?' : djEvaluate(oracle, x)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="space-y-3">
          <PredictFirst
            key={JSON.stringify(oracle) + n + String(mystery)}
            question="Before running: will the input register read all zeros?"
            options={['Yes: f is constant', 'No: f is balanced']}
            answer={result.verdict === 'constant' ? 0 : 1}
            onRun={() => setCounts(sampleFromProbabilities(result.inputProbabilities, 100))}
            runLabel="Run circuit (100 shots)"
          />
          {counts && (
            <>
              <Histogram labels={Array.from({ length: 1 << n }, (_, x) => basisLabel(x, n))} counts={counts} ideal={result.inputProbabilities} height={110} title="Input register measurements" />
              <p className="rounded-lg bg-leaf-50 p-3 text-sm text-leaf-800" role="status">
                P(all zeros) = {pct(result.probAllZeros, 0)}, so f is <strong>{result.verdict}</strong>, decided with a single oracle query.
                {mystery && !revealed && (
                  <button type="button" className="ml-2 underline" onClick={() => setRevealed(true)}>
                    Reveal oracle
                  </button>
                )}
                {mystery && revealed && <span className="block mt-1">It was: {oracleName(oracle, n)}.</span>}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}


export default function Lesson13() {
  const [dj, setDj] = useState<DJState>(DJ_INITIAL);
  const [solvedMystery, setSolvedMystery] = useState(false);
  const tour: TourStep[] = [
    {
      title: 'Constant oracle, one query',
      body: 'f(x) = 0 for every input. After one run, every shot reads 00: the verdict is "constant".',
      run: () => setDj(runDJ({ ...DJ_INITIAL, oracle: { type: 'constant', value: 0 } })),
    },
    {
      title: 'Constant 1 looks the same',
      body: 'f(x) = 1 everywhere only adds a global sign, which no measurement can see: still all 00.',
      run: () => setDj(runDJ({ ...DJ_INITIAL, oracle: { type: 'constant', value: 1 } })),
    },
    {
      title: 'Balanced oracle, one query',
      body: 'f(x) = parity of both bits. Half the branches get a minus sign, and the final Hadamards send all amplitude away from 00: "balanced".',
      run: () => setDj(runDJ({ ...DJ_INITIAL, oracle: { type: 'balanced', mask: 3 } })),
    },
    {
      title: 'Scale up to 3 bits',
      tag: 'insight' as const,
      note: 'The quantum circuit always uses one query; the classical worst case grows as 2ⁿ⁻¹ + 1.',
      body: 'With 3 input bits a classical check may need 5 queries. The circuit still needs exactly one.',
      run: () => setDj(runDJ({ n: 3, oracle: { type: 'balanced', mask: 5 }, mystery: false, revealed: false, counts: null })),
    },
  ];
  if (dj.mystery && dj.revealed && dj.counts && !solvedMystery) setSolvedMystery(true);
  const goals = [
    { text: 'Run a mystery oracle, decide constant or balanced, then reveal it.', done: solvedMystery },
    { text: 'Run a balanced oracle with 3 input bits and see P(000) = 0.', done: dj.n === 3 && dj.oracle.type === 'balanced' && dj.counts !== null },
  ];
  const result = runDeutschJozsa(dj.oracle, dj.n);
  return (
    <LessonLayout
      id={13}
      formula={{ expr: 'P(0…0) = | (1/2ⁿ) Σₓ (−1)^f(x) |²', caption: 'Constant f: every term has the same sign, so P = 1. Balanced f: the terms cancel exactly, so P = 0.' }}
      misconception={{ myth: 'The quantum computer evaluates f on all inputs and reads out every answer.', fact: 'You only get one measurement. The trick is interference: the circuit arranges for a global property (constant or balanced) to show up in one outcome, not to reveal every f(x).' }}
      metrics={[
        { label: 'Input qubits', value: String(dj.n) },
        { label: 'Oracle queries', value: '1' },
        { label: 'Classical worst case', value: String((1 << (dj.n - 1)) + 1) },
        { label: 'P(all zeros)', value: dj.mystery && !dj.revealed && !dj.counts ? '?' : pct(result.probAllZeros, 0) },
        { label: 'Verdict', value: dj.counts ? (dj.mystery && !dj.revealed ? '? run → decide' : result.verdict) : '—', accent: true },
      ]}
      learn={['Oracles as black boxes', 'Phase kickback with |−⟩', 'One query, certain answer', 'Interference picks out a global property']}
      explanation={
        <p>
          A black-box function f takes n bits and is promised to be either <strong>constant</strong> or <strong>balanced</strong> (0 on exactly half the
          inputs). A classical computer may need 2ⁿ⁻¹ + 1 queries to be sure. Deutsch–Jozsa queries f once on a superposition of all inputs. The oracle
          writes f(x) into the sign of each branch, and the final Hadamards make those signs interfere: all amplitude returns to 0…0 if f is constant
          and none does if it is balanced.
        </p>
      }
      tryThis={[
        'Press "Mystery oracle", predict the verdict, run it, then reveal the oracle.',
        'Switch to n = 3 and compare "const 1" with "balanced 001": one query separates them every time.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<CircuitMovie ops={djCircuit(dj.oracle, dj.n)} numQubits={dj.n + 1} title="Deutsch–Jozsa in motion" signed={false} />}
    >
      <DeutschJozsa dj={dj} setDj={setDj} />
    </LessonLayout>
  );
}
