import { useCallback, useMemo, useState } from 'react';
import { applyNoiseToQubit, applyOperationToDensity, densityDiagonal, densityFromState, formatComplex, probabilities, runCircuitSteps, sampleFromProbabilities, single, type Operation, zeroState } from '../engine';
import { AmplitudeBars, Animator, Button, CircuitEditor, Histogram, LessonLayout, PredictFirst, Readout, Segmented, Slider, type Chapter, type QuizQuestion, type TourStep } from '../components';
import { num, pct } from '../lib/format';

const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;

/** Mach–Zehnder in circuit form: H splits, P(φ) shifts one path, H recombines. */
const mzOps = (phi: number): Operation[] => [single('H', 0), single('P', 0, phi), single('H', 0)];

/**
 * Probabilities when a "which-path" measurement happens between the two H gates.
 * The engine evolves a density matrix: full dephasing (p = 1) is exactly an
 * unread measurement of the path.
 */
function whichPathProbabilities(phi: number): number[] {
  let rho = densityFromState(zeroState(1));
  rho = applyOperationToDensity(rho, single('H', 0), 1);
  rho = applyNoiseToQubit(rho, 'dephasing', 1, 0, 1);
  rho = applyOperationToDensity(rho, single('P', 0, phi), 1);
  rho = applyOperationToDensity(rho, single('H', 0), 1);
  return densityDiagonal(rho);
}

/** Two arrows (path contributions to the |0⟩ amplitude) added head to tail. */
function Phasors({ phi, measured }: { phi: number; measured: boolean }) {
  const S = 150;
  const c = S / 2;
  const R = 55;
  // Contribution of path 0 is 1/2, of path 1 is e^{iφ}/2 (from the engine's H·P·H matrix element).
  const a = { x: 0.5, y: 0 };
  const b = { x: 0.5 * Math.cos(phi), y: 0.5 * Math.sin(phi) };
  const sx = (v: number) => c - R + v * R;
  const sy = (v: number) => c - v * R;
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[170px]" role="img" aria-label={`Path amplitudes 0.5 and 0.5 at ${deg(phi)} add to ${num(Math.hypot(a.x + b.x, b.y), 2)}`}>
      <rect width={S} height={S} fill="var(--chart-bg)" rx={8} />
      <line x1={0} x2={S} y1={c} y2={c} stroke="var(--svg-grid)" />
      <line x1={sx(0)} x2={sx(0)} y1={0} y2={S} stroke="var(--svg-grid)" />
      <circle cx={sx(0)} cy={sy(0)} r={R} fill="none" stroke="var(--svg-grid-soft)" strokeDasharray="3 3" />
      <line x1={sx(0)} y1={sy(0)} x2={sx(a.x)} y2={sy(a.y)} stroke="var(--q1)" strokeWidth={3} />
      <line x1={sx(a.x)} y1={sy(a.y)} x2={sx(a.x + b.x)} y2={sy(a.y + b.y)} stroke="var(--q2)" strokeWidth={3} />
      {!measured && <line x1={sx(0)} y1={sy(0)} x2={sx(a.x + b.x)} y2={sy(a.y + b.y)} stroke="var(--svg-ink)" strokeWidth={2} strokeDasharray="4 3" />}
      <circle cx={sx(a.x + b.x)} cy={sy(a.y + b.y)} r={3.5} fill="var(--svg-ink)" />
      <text x={6} y={14} fontSize={10} fill="var(--svg-muted)">amplitude of |0⟩</text>
    </svg>
  );
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'H, then H again, on |0⟩ always gives 0. Why?',
    options: ['H does nothing', 'The two paths into |1⟩ have opposite signs and cancel', 'The qubit forgets', 'Measurement error'],
    answer: 1,
    explanation: 'H·H|0⟩: the amplitude for |1⟩ is (1/√2)(1/√2) + (1/√2)(−1/√2) = 0. Destructive interference removes it entirely.',
  },
  {
    prompt: 'With a phase φ = 180° between the two H gates, the output is…',
    options: ['Always 0', 'Always 1', '50/50', 'Random but biased'],
    answer: 1,
    explanation: 'P(0) = cos²(φ/2) = cos²(90°) = 0. The phase turned the cancellation around: now |0⟩ cancels and |1⟩ adds up.',
  },
  {
    prompt: 'If you measure which path the qubit took (between the H gates), the output becomes…',
    options: ['Always 0', 'Unchanged', '50/50 for every φ', 'Always 1'],
    answer: 2,
    explanation: 'Measuring the path collapses the superposition, so only one path contributes and nothing can cancel. The interference pattern disappears.',
  },
];

function InterferenceAnimation() {
  const N = 90;
  const frames = useMemo(
    () =>
      Array.from({ length: N + 1 }, (_, k) => {
        const phi = (2 * Math.PI * k) / N;
        return { phi, p: probabilities(runCircuitSteps(mzOps(phi), 1).at(-1)!), which: whichPathProbabilities(phi) };
      }),
    [],
  );
  const chapters: Chapter[] = [
    { at: 0, label: 'Constructive', caption: 'At φ = 0 both path arrows point the same way: the |0⟩ amplitude is 1, so the output is always 0.' },
    { at: N / 2 - 10, label: 'Destructive', caption: 'Near φ = 180° the second arrow turns back on the first: they cancel and the output is always 1.' },
    { at: N / 2 + 15, label: 'Back again', caption: 'The pattern repeats every 360°. Grey dots: with a which-path measurement, every φ gives 50/50.' },
  ];
  const W = 280;
  const Hh = 90;
  const render = useCallback(
    (i: number) => {
      const f = frames[i];
      const curve = frames.slice(0, i + 1).map((g, k) => `${k ? 'L' : 'M'}${(g.phi / (2 * Math.PI)) * W},${Hh - g.p[0] * Hh}`).join('');
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
          <Phasors phi={f.phi} measured={false} />
          <div className="space-y-2">
            <div className="font-mono text-[12px]">φ = {deg(f.phi)} · P(0) = {pct(f.p[0], 0)}</div>
            <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" role="img" aria-label={`Interference fringe up to φ = ${deg(f.phi)}`}>
              <rect width={W} height={Hh} fill="var(--chart-bg)" />
              <line x1={0} x2={W} y1={Hh / 2} y2={Hh / 2} stroke="var(--svg-muted)" strokeDasharray="2 4" />
              <path d={curve} fill="none" stroke="var(--q1)" strokeWidth={2.5} />
              <circle cx={(f.phi / (2 * Math.PI)) * W} cy={Hh - f.which[0] * Hh} r={3} fill="var(--svg-muted)" />
            </svg>
            <div className="text-[11px] text-stone-500">Blue: P(0) from the engine as φ sweeps 0 → 360°. Dashed: 50%, what you get without interference.</div>
          </div>
        </div>
      );
    },
    [frames],
  );
  return <Animator title="Interference in motion" frameCount={frames.length} render={render} chapters={chapters} fps={20} />;
}

export default function Lesson4() {
  const [phi, setPhi] = useState(0);
  const [measured, setMeasured] = useState(false);
  const [counts, setCounts] = useState<number[]>([0, 0]);
  const [own, setOwn] = useState(false);
  const ops = useMemo(() => mzOps(phi), [phi]);
  const states = useMemo(() => runCircuitSteps(ops, 1), [ops]);
  const probs = measured ? whichPathProbabilities(phi) : probabilities(states[3]);
  const p0 = probs[0];

  const config = (f: number, m: boolean) => {
    setOwn(false);
    setPhi(f);
    setMeasured(m);
    setCounts([0, 0]);
  };
  const tour: TourStep[] = [
    { title: 'Split', body: 'The first H puts the qubit into two "paths" at once: (|0⟩ + |1⟩)/√2.', run: () => config(0, false) },
    { title: 'Recombine: constructive', body: 'The second H sends each path into both outputs. For |0⟩ the two contributions add; for |1⟩ they cancel. Output: always 0.', run: () => config(0, false) },
    { title: 'Shift one path by 180°', body: 'Now the |0⟩ contributions cancel and the |1⟩ ones add. Output: always 1. Nothing was "flipped"; the paths interfered differently.', run: () => config(Math.PI, false) },
    { title: 'Look at the path', tag: 'problem' as const, note: 'This is why measuring in the middle of an algorithm destroys its advantage.', body: 'Measure which path the qubit took between the H gates: interference vanishes and every φ gives 50/50.', run: () => config(Math.PI, true) },
  ];
  const goals = [
    { text: 'Choose a phase that makes the output 1 at least 99% of the time.', done: own && !measured && probs[1] > 0.99 },
    { text: 'Turn on the which-path measurement and show that no phase gets above 50%.', done: own && measured && Math.abs(phi) > 1 },
  ];
  const answerIndex = p0 > 0.99 ? 0 : p0 < 0.01 ? 1 : Math.abs(p0 - 0.5) < 0.02 ? 2 : p0 > 0.5 ? 3 : 4;
  return (
    <LessonLayout
      id={4}
      formula={{ expr: 'P(0) = |½ + ½·e^{iφ}|² = cos²(φ/2)', caption: 'Each path contributes an amplitude; amplitudes add before squaring. With a which-path measurement: P(0) = ½ + ½·0 = ½.' }}
      misconception={{ myth: 'Interference means the qubit splits in two and the halves bump into each other.', fact: 'Interference is arithmetic on amplitudes: contributions to the same outcome are added as complex numbers, so they can cancel. Probabilities alone never cancel.' }}
      metrics={[
        { label: 'Phase φ', value: deg(phi) },
        { label: 'Path known?', value: measured ? 'yes' : 'no' },
        { label: '|0⟩ amplitude', value: measured ? '—' : formatComplex(states[3][0], 2) },
        { label: 'cos²(φ/2)', value: num(Math.cos(phi / 2) ** 2, 2) },
        { label: 'P(0)', value: pct(p0, 0), accent: true },
      ]}
      learn={['Superposition as two paths', 'Amplitudes add, then square', 'A phase shift moves the fringe', 'Measuring the path kills interference']}
      explanation={
        <p>
          Superposition means a qubit follows several "paths" at once, each with an amplitude. When paths lead to the same outcome, their amplitudes are{' '}
          <strong>added</strong> before squaring, so they can reinforce (constructive) or cancel (destructive) interference. This circuit is the
          qubit version of a Mach–Zehnder interferometer: H splits, a phase φ shifts one path, H recombines. Learning which path was taken removes the
          interference.
        </p>
      }
      tryThis={[
        'Predict the output for φ = 180°, then check. Then slide φ slowly and watch the fringe move.',
        'Turn on "measure the path" and slide φ: the output is stuck at 50/50, whatever the phase.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<InterferenceAnimation />}
    >
      <div className="space-y-3">
        <CircuitEditor numQubits={1} ops={ops} />
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Slider label="Phase φ on the |1⟩ path" value={phi} min={-Math.PI} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setPhi(v); }} format={deg} />
          <Segmented label="Which-path measurement" value={measured ? 'on' : 'off'} onChange={(v) => { setOwn(true); setMeasured(v === 'on'); }} options={[{ value: 'off', label: 'Path unknown' }, { value: 'on', label: 'Measure the path' }]} />
        </div>
        <PredictFirst
          key={`${phi.toFixed(2)}-${measured}`}
          question={`With φ = ${deg(phi)}${measured ? ' and the path measured' : ''}, what will 200 shots show?`}
          options={['Always 0', 'Always 1', '50/50', 'Mostly 0', 'Mostly 1']}
          answer={answerIndex}
          onRun={() => setCounts(sampleFromProbabilities(probs, 200))}
          runLabel="Run 200 shots"
        />
        <div className="grid gap-4 md:grid-cols-[auto_1fr_1fr] md:items-start">
          <div className="text-center">
            <Phasors phi={phi} measured={measured} />
            <div className="text-[11px] text-stone-500">{measured ? 'Path known: arrows no longer add' : 'Blue + orange = |0⟩ amplitude'}</div>
          </div>
          <AmplitudeBars state={states[1]} height={70} caption="After the first H: two paths." />
          <div>
            <Histogram labels={['0', '1']} counts={counts} ideal={probs} height={70} />
            <Button variant="ghost" className="!py-0.5 text-xs" onClick={() => setCounts([0, 0])}>Clear</Button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Readout label="Path 0 → |0⟩" value="+0.50" />
          <Readout label="Path 1 → |0⟩" value={measured ? '(no longer adds)' : `${num(0.5 * Math.cos(phi), 2)}${Math.sin(phi) >= 0 ? '+' : '−'}${num(Math.abs(0.5 * Math.sin(phi)), 2)}i`} />
          <Readout label="P(0)" value={pct(p0, 1)} />
        </div>
      </div>
    </LessonLayout>
  );
}
