import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { basisLabel, groverIterationStates, groverOracle, groverTheoreticalSuccess, optimalGroverIterations, probabilities, runCircuit } from '../engine';
import { AmplitudeBars, Button, LessonLayout, Readout, Segmented, Slider, type QuizQuestion, type TourStep } from '../components';
import { PredictFirst } from '../components/PredictFirst';
import { pct } from '../lib/format';
import { GroverAnimation } from './animations';

const quiz: QuizQuestion[] = [
  {
    prompt: 'With 2 qubits (4 items), how many Grover iterations find the marked item with certainty?',
    options: ['1', '2', '4', 'It is never certain'],
    answer: 0,
    explanation: 'For N = 4 a single iteration rotates the state exactly onto the marked item: success probability sin²(3·30°) = 100%.',
  },
  {
    prompt: 'What happens if you run more Grover iterations than the optimum?',
    options: ['Success stays at the maximum', 'The probability goes down again (overshoot)', 'It finds a second item', 'The state becomes classical'],
    answer: 1,
    explanation: 'Each iteration rotates the state by a fixed angle. Past the target it rotates away again, so success is periodic in the number of iterations.',
  },
  {
    prompt: 'What does the diffuser do to the amplitudes?',
    options: ['Sorts them', 'Reflects each one about the mean amplitude', 'Measures them', 'Sets them all equal'],
    answer: 1,
    explanation: 'The diffuser is 2|s⟩⟨s| − I: each amplitude a becomes 2·mean − a. The marked one, pushed below zero by the oracle, lands far above the mean.',
  },
];

/* ----------------------------- Grover ----------------------------- */

/** Line = closed-form theory sin²((2k+1)θ); dots = success probability measured from the engine's state after k iterations. */
function SuccessChart({ n, values, current }: { n: number; values: number[]; current: number }) {
  const maxIter = values.length - 1;
  const W = 300;
  const H = 120;
  const pad = 24;
  const x = (k: number) => pad + (k / maxIter) * (W - 2 * pad);
  const y = (p: number) => H - pad - p * (H - 2 * pad);
  const curve = Array.from({ length: 101 }, (_, i) => {
    const k = (i / 100) * maxIter;
    return `${i ? 'L' : 'M'}${x(k)},${y(groverTheoreticalSuccess(n, k))}`;
  }).join('');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-sm" role="img" aria-label="Success probability versus iterations">
      <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke="var(--svg-grid)" />
      <line x1={pad} x2={W - pad} y1={y(1)} y2={y(1)} stroke="var(--svg-grid-soft)" strokeDasharray="3 3" />
      <path d={curve} fill="none" stroke="var(--q1-soft)" strokeWidth={2} />
      {values.map((v, k) => (
        <g key={k}>
          <circle cx={x(k)} cy={y(v)} r={k === current ? 6 : 3.5} fill={k === current ? 'var(--q1)' : 'var(--q1-mid)'} />
          <text x={x(k)} y={H - 6} fontSize={10} textAnchor="middle" fill="var(--svg-muted)">{k}</text>
        </g>
      ))}
      <text x={4} y={y(1) + 4} fontSize={10} fill="var(--svg-muted)">1</text>
      <text x={4} y={y(0) + 4} fontSize={10} fill="var(--svg-muted)">0</text>
    </svg>
  );
}

interface GroverState {
  n: number;
  marked: number;
  halfSteps: number;
}

function Grover({ g, setG }: { g: GroverState; setG: Dispatch<SetStateAction<GroverState>> }) {
  const { n, marked, halfSteps } = g;
  const setN = (q: number) => setG((s) => ({ ...s, n: q }));
  const setMarked = (m: number) => setG((s) => ({ ...s, marked: m }));
  const setHalfSteps = (h: number) => setG((s) => ({ ...s, halfSteps: h }));
  const maxIter = n === 2 ? 4 : 6;

  const iterStates = useMemo(() => groverIterationStates(n, marked, maxIter), [n, marked, maxIter]);
  const k = Math.floor(halfSteps / 2);
  const afterOracle = halfSteps % 2 === 1;
  // Odd half-steps show the state after the oracle only: the engine applies the oracle to the k-iteration state.
  const state = useMemo(() => (afterOracle ? runCircuit(groverOracle(n, marked), n, iterStates[k]) : iterStates[k]), [afterOracle, iterStates, k, n, marked]);
  const pMarked = probabilities(state)[marked];
  const opt = optimalGroverIterations(n);

  function changeN(q: number) {
    setN(q);
    setMarked(q === 2 ? 2 : 5);
    setHalfSteps(0);
  }

  return (
    <div className="space-y-4">
      <details className="rounded-lg border border-line bg-paper/70 px-3 py-1.5 text-sm text-stone-700">
        <summary className="label cursor-pointer">How it works</summary>
        <p className="mt-1">
          Grover search finds a marked item among N = 2ⁿ in about √N steps. Each iteration has two parts: the <strong>oracle</strong> flips the
          sign of the marked amplitude, and the <strong>diffuser</strong> reflects every amplitude about the mean (dashed line). Together they
          move amplitude onto the marked item.
        </p>
      </details>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Qubits" value={n} onChange={changeN} options={[2, 3].map((q) => ({ value: q, label: `${q} qubits (N=${1 << q})` }))} />
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Marked item">
          <span className="mr-1 text-sm text-stone-600">Marked:</span>
          {Array.from({ length: 1 << n }, (_, i) => (
            <Button key={i} variant={i === marked ? 'primary' : 'secondary'} className="!px-2 !py-1 font-mono text-xs" onClick={() => { setMarked(i); setHalfSteps(0); }}>
              {basisLabel(i, n)}
            </Button>
          ))}
        </div>
      </div>
      <PredictFirst
        key={`${n}-${marked}`}
        question={`How many full iterations give the best chance of finding ${basisLabel(marked, n)} among ${1 << n} items?`}
        options={['1', '2', '3', '4']}
        answer={optimalGroverIterations(n) - 1}
        onRun={() => setHalfSteps(2 * optimalGroverIterations(n))}
        runLabel="Jump to the optimum"
      />
      <Slider
        label="Grover steps"
        value={halfSteps}
        min={0}
        max={maxIter * 2}
        step={1}
        onChange={setHalfSteps}
        format={() => (afterOracle ? `${k} iteration${k === 1 ? '' : 's'} + oracle` : `${k} iteration${k === 1 ? '' : 's'}`)}
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_auto]">
        <AmplitudeBars state={state} mode="signed" showMean highlight={[marked]} height={140} />
        <div className="space-y-2">
          <SuccessChart n={n} values={iterStates.map((st) => probabilities(st)[marked])} current={afterOracle ? -1 : k} />
          <div className="grid grid-cols-2 gap-2">
            <Readout label={`P(${basisLabel(marked, n)})`} value={pct(pMarked)} />
            <Readout label="Optimal iterations" value={`${opt} (${pct(probabilities(iterStates[opt])[marked], 1)})`} />
          </div>
          {!afterOracle && k > opt && (
            <p className="rounded-lg bg-orange-50 p-2 text-sm text-orange-900" role="status">
              Overshoot! After {opt} iteration{opt > 1 ? 's' : ''} the probability falls again.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}


export default function Lesson14() {
  const [g, setG] = useState<GroverState>({ n: 3, marked: 5, halfSteps: 0 });
  const tour: TourStep[] = [
    { title: 'Uniform start', body: 'H on every qubit: all 8 items have amplitude 1/√8 ≈ 0.35, so P = 12.5% each.', run: () => setG({ n: 3, marked: 5, halfSteps: 0 }) },
    { title: 'The oracle marks 101', body: 'The oracle flips the sign of the marked item (orange bar below zero). Probabilities have not changed yet.', run: () => setG({ n: 3, marked: 5, halfSteps: 1 }) },
    { title: 'Diffuser: reflect about the mean', body: 'Every bar is reflected about the dashed mean. The marked one jumps to about 78%.', run: () => setG({ n: 3, marked: 5, halfSteps: 2 }) },
    { title: 'Two iterations: 94.5%', body: 'A second round lifts it to 94.5%. Two rounds are optimal for 8 items.', run: () => setG({ n: 3, marked: 5, halfSteps: 4 }) },
    {
      title: 'Overshoot',
      tag: 'problem' as const,
      note: 'Grover is a rotation by a fixed angle, so you must stop at the right moment: about (π/4)·√N iterations.',
      body: 'Keep going and the state rotates past the target: after 4 rounds the success probability is almost 0.',
      run: () => setG({ n: 3, marked: 5, halfSteps: 8 }),
    },
  ];
  const goals = [
    { text: 'Switch to 2 qubits (N = 4) and find the iteration count that gives 100% success.', done: g.n === 2 && g.halfSteps === 2 * optimalGroverIterations(2) },
    { text: 'Mark a different item with 3 qubits and reach more than 90% success.', done: g.n === 3 && g.marked !== 5 && g.halfSteps % 2 === 0 && probabilities(groverIterationStates(3, g.marked, g.halfSteps / 2).at(-1)!)[g.marked] > 0.9 },
  ];
  return (
    <LessonLayout
      id={14}
      formula={{ expr: 'P_k = sin²((2k + 1)·θ),  sin θ = 1/√N', caption: 'Each iteration rotates the state by 2θ toward the marked item. Best k ≈ (π/4)·√N.' }}
      misconception={{ myth: 'Grover checks all N items at once, so it finds the answer in one step.', fact: 'It needs about √N oracle calls, a quadratic (not exponential) speed-up. More iterations than the optimum make the answer worse again.' }}
      metrics={[
        { label: 'Items N', value: String(1 << g.n) },
        { label: 'Iterations', value: `${Math.floor(g.halfSteps / 2)}${g.halfSteps % 2 ? ' + oracle' : ''}` },
        { label: 'Optimal', value: String(optimalGroverIterations(g.n)) },
        { label: 'Theory', value: pct(groverTheoreticalSuccess(g.n, Math.floor(g.halfSteps / 2)), 1) },
        {
          label: `P(${basisLabel(g.marked, g.n)})`,
          value: pct(probabilities(groverIterationStates(g.n, g.marked, Math.floor(g.halfSteps / 2)).at(-1)!)[g.marked], 1),
          accent: true,
        },
      ]}
      learn={['The oracle flips a sign', 'The diffuser inverts about the mean', 'About √N iterations are optimal', 'Too many iterations overshoot']}
      explanation={
        <p>
          Grover's algorithm searches N = 2ⁿ unsorted items for a marked one in about √N steps instead of N. It starts from an equal superposition. Each
          iteration has two parts: the <strong>oracle</strong> flips the sign of the marked amplitude, and the <strong>diffuser</strong> reflects every
          amplitude about the mean. Together they rotate the state a fixed angle toward the answer, so the marked probability grows, then shrinks if you
          keep going.
        </p>
      }
      tryThis={[
        'With 3 qubits, step through iterations 1 and 2 (about 95%), then continue to 3 and 4 to see the overshoot.',
        'Predict how many iterations a 2-qubit search needs before sliding, then check.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<GroverAnimation />}
      goals={goals}
    >
      <Grover g={g} setG={setG} />
    </LessonLayout>
  );
}
