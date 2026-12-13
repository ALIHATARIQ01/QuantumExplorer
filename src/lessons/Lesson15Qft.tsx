import { useMemo, useState } from 'react';
import { arg, basisLabel, basisState, expandCircuit, periodicState, probabilities, qft, reducedBloch, runCircuit, type StateVector, vectorLength } from '../engine';
import { AmplitudeBars, BlochSphere, Button, CircuitEditor, CircuitMovie, LessonLayout, Panes, PredictFirst, Readout, Segmented, Slider, type QuizQuestion, type TourStep } from '../components';
import { num, pct } from '../lib/format';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const deg = (r: number) => `${Math.round(((r * 180) / Math.PI + 360) % 360)}°`;

const quiz: QuizQuestion[] = [
  {
    prompt: 'The QFT of a basis state |x⟩ has which probabilities?',
    options: ['All weight on |x⟩', 'Equal on every outcome (only the phases encode x)', 'All on |0⟩', 'Random'],
    answer: 1,
    explanation: 'QFT|x⟩ = (1/√N) Σ_y e^{2πi·xy/N}|y⟩: every |y⟩ has magnitude 1/√N. The information is in how fast the phase turns from one y to the next.',
  },
  {
    prompt: 'A 4-qubit state (N = 16) repeats with period r = 4. Where does the QFT put the peaks?',
    options: ['At 0, 1, 2, 3', 'At 0, 4, 8, 12', 'Only at 4', 'At 0 and 15'],
    answer: 1,
    explanation: 'The peaks sit at multiples of N/r = 16/4 = 4. Reading one peak and dividing gives the period: the heart of Shor\'s algorithm.',
  },
  {
    prompt: 'Which gates make up the QFT circuit?',
    options: ['Only CNOTs', 'H gates, controlled-phase gates and final SWAPs', 'Only measurements', 'Toffolis'],
    answer: 1,
    explanation: 'Each qubit gets an H and then controlled phases of π/2, π/4, … from the qubits below it; SWAPs reverse the order at the end. That is n(n−1)/2 CP gates.',
  },
];

type Input = 'basis' | 'periodic';

export default function Lesson15() {
  const [n, setN] = useState(3);
  const [mode, setMode] = useState<Input>('basis');
  const [x, setX] = useState(5);
  const [period, setPeriod] = useState(2);
  const [offset, setOffset] = useState(0);
  const [inverse, setInverse] = useState(false);
  const [own, setOwn] = useState(false);
  const N = 1 << n;
  const input: StateVector = useMemo(() => (mode === 'basis' ? basisState(Math.min(x, N - 1), n) : periodicState(n, period, Math.min(offset, period - 1))), [mode, x, n, N, period, offset]);
  const ops = useMemo(() => [qft(range(n)), ...(inverse ? [qft(range(n), true)] : [])], [n, inverse]);
  const out = useMemo(() => runCircuit([qft(range(n))], n, input), [n, input]);
  const roundTrip = useMemo(() => runCircuit(ops, n, input), [ops, n, input]);
  const shown = inverse ? roundTrip : out;
  const probs = probabilities(out);
  const peaks = probs.filter((p) => p > 1e-6).length;
  const blochs = range(n).map((q) => reducedBloch(out, q, n));

  const config = (nn: number, m: Input, xx: number, r: number) => {
    setOwn(false);
    setN(nn);
    setMode(m);
    setX(xx);
    setPeriod(r);
    setOffset(0);
    setInverse(false);
  };
  const tour: TourStep[] = [
    { title: 'Basis state in, phases out', body: 'QFT|5⟩ on 3 qubits: every outcome has probability 1/8. Only the phase dials differ: they turn by 5 × 45° from one bar to the next.', run: () => config(3, 'basis', 5, 2) },
    { title: 'Each qubit holds one frequency', body: 'The output is a product state: qubit k sits on the equator at phase 2π·x/2^(k+1). See the small spheres.', run: () => config(3, 'basis', 5, 2) },
    { title: 'A periodic input', body: 'Now the input is spread over 0, 4, 8, 12 (period 4 on 16 states). The QFT turns this into 4 sharp peaks.', run: () => config(4, 'periodic', 0, 4) },
    { title: 'Peaks at multiples of N/r', tag: 'insight' as const, note: 'Shor\'s algorithm factors numbers by finding a period this way.', body: 'The peaks are at 0, 4, 8, 12, multiples of 16/4. Shifting the input (offset) only changes phases, not where the peaks are.', run: () => config(4, 'periodic', 0, 4) },
  ];
  const goals = [
    { text: 'With 4 qubits, choose a period whose QFT has exactly 8 peaks.', done: own && n === 4 && mode === 'periodic' && peaks === 8 },
    { text: 'Add the inverse QFT and get your input back exactly.', done: own && inverse && probabilities(roundTrip).every((p, i) => Math.abs(p - probabilities(input)[i]) < 1e-9) },
  ];
  const flat = expandCircuit([qft(range(n))]);
  return (
    <LessonLayout
      id={15}
      formula={{ expr: 'QFT|x⟩ = (1/√N) Σ_y e^{2πi·xy/N} |y⟩', caption: 'The discrete Fourier transform of the amplitudes, built from n H gates, n(n−1)/2 controlled phases and ⌊n/2⌋ SWAPs.' }}
      misconception={{ myth: 'The QFT computes the Fourier transform of your data and lets you read it all out.', fact: 'It transforms amplitudes, which you cannot read directly. A measurement gives one sample, so the QFT is useful when the answer is a few sharp peaks, as in period finding.' }}
      metrics={[
        { label: 'Qubits', value: String(n) },
        { label: 'Input', value: mode === 'basis' ? `|${basisLabel(Math.min(x, N - 1), n)}⟩` : `period ${period}` },
        { label: 'Gates', value: String(flat.length) },
        { label: 'Peaks', value: String(peaks) },
        { label: 'Max P', value: pct(Math.max(...probs), 1), accent: true },
      ]}
      learn={['QFT as a change of basis', 'Phases encode the input', 'Periodic inputs give sharp peaks', 'Built from H and controlled phases']}
      explanation={
        <p>
          The quantum Fourier transform rewrites a state in a basis of "frequencies". A single basis state |x⟩ becomes an equal superposition whose
          phases rotate at a speed set by x. A state that repeats with period r becomes a few sharp peaks at multiples of N/r, so measuring reveals the
          period. The circuit uses only H gates, controlled-phase gates and SWAPs, about n² gates for n qubits instead of N·log N classical steps.
        </p>
      }
      tryThis={[
        'Pick basis input |001⟩ and then |010⟩: watch the phase dials turn twice as fast.',
        'Predict how many peaks a period-2 input on 4 qubits makes, then check.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={
        <CircuitMovie
          ops={[qft(range(n))]}
          numQubits={n}
          initial={input}
          title="QFT in motion"
          perGate={10}
          side={(s) => (
            <div className="space-y-1 font-mono text-[11px]">
              {range(n).map((q) => {
                const b = reducedBloch(s, q, n);
                return (
                  <div key={q}>
                    q{q}: |r| {num(vectorLength(b), 2)}, phase {deg(Math.atan2(b.y, b.x))}
                  </div>
                );
              })}
            </div>
          )}
        />
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Qubits" value={n} onChange={(v) => { setOwn(true); setN(v); }} options={[2, 3, 4, 5].map((q) => ({ value: q, label: `${q}q` }))} />
          <Segmented label="Input" value={mode} onChange={(v) => { setOwn(true); setMode(v); }} options={[{ value: 'basis', label: 'Basis |x⟩' }, { value: 'periodic', label: 'Periodic' }]} />
          <Button className="!py-1 text-xs" onClick={() => { setOwn(true); setInverse((v) => !v); }} aria-pressed={inverse}>
            {inverse ? '✓ QFT then QFT†' : '+ add inverse QFT'}
          </Button>
        </div>
        {mode === 'basis' ? (
          <Slider label="Input x" value={Math.min(x, N - 1)} min={0} max={N - 1} step={1} onChange={(v) => { setOwn(true); setX(v); }} format={(v) => `${v} = |${basisLabel(v, n)}⟩`} />
        ) : (
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Slider label="Period r" value={period} min={1} max={N} step={1} onChange={(v) => { setOwn(true); setPeriod(v); setOffset(0); }} />
            <Slider label="Offset" value={Math.min(offset, period - 1)} min={0} max={Math.max(0, period - 1)} step={1} onChange={(v) => { setOwn(true); setOffset(v); }} />
          </div>
        )}
        {mode === 'periodic' && (
          <PredictFirst
            key={`${n}-${period}`}
            question={`Period ${period} on ${N} states: how many peaks after the QFT?`}
            options={['1', '2', '4', '8', 'Spread out']}
            answer={N % period !== 0 ? 4 : ['1', '2', '4', '8'].indexOf(String(peaks)) >= 0 ? ['1', '2', '4', '8'].indexOf(String(peaks)) : 4}
            onRun={() => setOwn(true)}
            runLabel="Check"
          />
        )}
        <Panes
          label="QFT views"
          initial={1}
          panes={[
            { label: 'Circuit', content: <CircuitEditor numQubits={n} ops={ops} /> },
            {
              label: 'Amplitudes',
              content: (
                <div className="space-y-3">
                <div className="grid gap-4 lg:grid-cols-2">
                  <AmplitudeBars state={input} height={60} caption="Input amplitudes." />
                  <AmplitudeBars state={shown} height={60} caption={inverse ? 'After QFT then QFT†: the input again.' : 'After the QFT: colour and dial show each phase.'} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mode === 'basis' &&
                    blochs.map((b, q) => (
                      <div key={q} className="w-[84px] text-center">
                        <BlochSphere vector={b} size={84} animated={false} label={`Qubit ${q} after the QFT`} />
                        <div className="font-mono text-[10px] text-stone-600">q{q} {deg(arg({ re: b.x, im: b.y }))}</div>
                      </div>
                    ))}
                  <Readout label="Peaks (P > 0)" value={String(peaks)} />
                  {mode === 'periodic' && N % period === 0 && <Readout label="N / r" value={String(N / period)} />}
                </div>
                </div>
              ),
            },
          ]}
        />
      </div>
    </LessonLayout>
  );
}
