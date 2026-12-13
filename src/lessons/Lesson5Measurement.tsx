import { useMemo, useState } from 'react';
import { blochFromState, formatComplex, probabilities, sample, stateFromAngles } from '../engine';
import { BlochSphere, Button, Histogram, LessonLayout, Readout, Slider, type QuizQuestion, type TourStep } from '../components';
import { pct } from '../lib/format';
import { MeasurementAnimation } from './animations';


const quiz: QuizQuestion[] = [
  {
    prompt: 'A qubit has P(0) = 75%. You measure one copy and get 1. What does that tell you?',
    options: ['The probabilities were wrong', 'Nothing unusual: 1 happens 25% of the time', 'The qubit was |1⟩ all along', 'The simulator is broken'],
    answer: 1,
    explanation: 'A single shot is random. Only the statistics of many shots reveal the probabilities.',
  },
  {
    prompt: 'Right after you measure a qubit and get 0, what is its state?',
    options: ['Still the original superposition', '|0⟩', '|1⟩', '|+⟩'],
    answer: 1,
    explanation: 'Measurement collapses the state onto the outcome you saw. Measuring again immediately gives 0 again.',
  },
  {
    prompt: 'Why does the histogram get closer to the black lines as you measure more?',
    options: ['The qubit learns', 'The law of large numbers: frequencies converge to probabilities', 'Measurements change the probabilities', 'The black lines move'],
    answer: 1,
    explanation: 'Each shot is independent, so the observed frequency converges to |amplitude|², with error shrinking like 1/√N.',
  },
];

export default function Lesson5() {
  const [theta, setTheta] = useState((2 * Math.PI) / 3);
  const [counts, setCounts] = useState<number[]>([0, 0]);
  const [last, setLast] = useState<number | null>(null);

  const state = useMemo(() => stateFromAngles(theta, 0), [theta]);
  const probs = probabilities(state);
  const shots = counts[0] + counts[1];

  function measure(n: number, st = state) {
    // The engine samples n independent shots from the Born-rule distribution.
    const c = sample(st, n);
    setCounts((prev) => [prev[0] + c[0], prev[1] + c[1]]);
    if (n === 1) setLast(c[0] ? 0 : 1);
    else setLast(null);
  }

  function changeTheta(v: number) {
    setTheta(v);
    setCounts([0, 0]);
    setLast(null);
  }

  /** Prepare a fresh state, clear the histogram and take `n` shots of it. */
  function prepareAndMeasure(t: number, n: number) {
    setTheta(t);
    setCounts([0, 0]);
    setLast(null);
    if (n) measure(n, stateFromAngles(t, 0));
  }

  const tour: TourStep[] = [
    { title: 'One shot', tag: 'try', body: 'An equal superposition, measured once. You get a single random bit: no sign of the 50/50 yet.', run: () => prepareAndMeasure(Math.PI / 2, 1) },
    { title: 'Ten shots', body: 'Ten fresh copies. The split is rarely exactly 5 and 5.', run: () => prepareAndMeasure(Math.PI / 2, 10) },
    { title: 'A thousand shots', note: 'With N shots the typical error is about √(p(1−p)/N): 1.6% for N = 1000.', body: 'Now the bars sit almost on the black lines. The error shrinks like 1/√N.', run: () => prepareAndMeasure(Math.PI / 2, 1000) },
    { title: 'Unequal odds', body: 'Tilt to θ = 120°: P(0) = cos²(60°) = 25%. A thousand shots find it.', run: () => prepareAndMeasure((2 * Math.PI) / 3, 1000) },
  ];

  const freq0 = shots ? counts[0] / shots : 0;
  const goals = [
    { text: 'Tilt the qubit so P(0) is between 60% and 90%, then get the observed P(0) within 1% of ideal (500+ shots).', done: shots >= 500 && probs[0] > 0.6 && probs[0] < 0.9 && Math.abs(freq0 - probs[0]) < 0.01 },
    { text: 'Prepare a qubit that always gives 1, and prove it with 100 or more shots.', done: shots >= 100 && counts[0] === 0 && probs[1] > 0.999 },
  ];
  const err = shots ? Math.abs(freq0 - probs[0]) : null;

  return (
    <LessonLayout
      id={5}
      formula={{ expr: 'P(i) = |⟨i|ψ⟩|² ,  |ψ⟩ → |i⟩', caption: 'The Born rule gives the odds; after the measurement the state collapses to the outcome.' }}
      misconception={{ myth: 'Measuring a qubit just reads out a value without disturbing it.', fact: 'Measurement changes the state: a superposition collapses to |0⟩ or |1⟩, and measuring again gives the same answer every time.' }}
      metrics={[
        { label: 'Shots', value: String(shots) },
        { label: 'Ideal P(0)', value: pct(probs[0], 0) },
        { label: 'Observed P(0)', value: shots ? pct(freq0) : '—' },
        { label: '|Error|', value: err === null ? '—' : pct(err, 1), accent: true },
      ]}
      learn={['One shot gives one random bit', 'Statistics reveal |α|²', 'Error shrinks like 1/√N', 'Measurement collapses the state']}
      explanation={
        <p>
          Measuring a qubit gives a single classical bit, chosen at random with the Born rule: P(0) = |α|² and P(1) = |β|². One
          measurement tells you almost nothing about α and β. Repeat the experiment on many identically prepared qubits, though, and
          the histogram of results converges to those probabilities. Measurement also changes the qubit: afterwards it is in the
          state you observed.
        </p>
      }
      tryThis={[
        'Press "Measure 1×" a few times. The outcomes look random. Then press "Measure 1000×" and watch the bars settle on the black lines.',
        'Set θ to 90° (an equal superposition) and measure 10 shots at a time. How often do you get exactly 5 and 5?',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<MeasurementAnimation />}
      goals={goals}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,230px)_1fr] md:items-start">
        <div className="mx-auto w-full max-w-[230px] space-y-3">
          <BlochSphere vector={blochFromState(state)} size={230} />
          <Slider label="Prepare state: θ" value={theta} min={0} max={Math.PI} step={0.01} onChange={changeTheta} format={(v) => `${((v * 180) / Math.PI).toFixed(0)}°`} />
          <p className="text-center font-mono text-sm text-stone-700">
            {formatComplex(state[0])}|0⟩ + {formatComplex(state[1])}|1⟩
          </p>
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Measure">
            {[1, 10, 100, 1000].map((n) => (
              <Button key={n} variant={n === 1000 ? 'primary' : 'secondary'} onClick={() => measure(n)}>
                Measure {n}×
              </Button>
            ))}
            <Button variant="ghost" onClick={() => { setCounts([0, 0]); setLast(null); }}>
              Clear
            </Button>
          </div>
          <Histogram labels={['0', '1']} counts={counts} ideal={probs} height={130} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Readout label="Ideal P(0)" value={pct(probs[0])} />
            <Readout label="Observed P(0)" value={shots ? pct(freq0) : '—'} />
            <Readout label="|error|" value={err === null ? '—' : pct(err, 2)} />
            <Readout label="Expected error ~ 1/√N" value={shots ? pct(Math.sqrt((probs[0] * probs[1]) / shots), 2) : '—'} />
          </div>
          {last !== null && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
              You got <strong>{last}</strong>. That qubit has now collapsed to <span className="font-mono">|{last}⟩</span>; the next shot uses a
              freshly prepared copy.
            </p>
          )}
        </div>
      </div>
    </LessonLayout>
  );
}
