import { useMemo, useState } from 'react';
import { anglesFromVector, blochFromState, formatComplex, probabilities, stateFromAngles } from '../engine';
import { BlochSphere, Button, LessonLayout, Readout, Slider, type QuizQuestion, type TourStep } from '../components';
import { pct, num } from '../lib/format';
import { QubitAnimation } from './animations';


const PRESETS: { label: string; theta: number; phi: number }[] = [
  { label: '|0⟩', theta: 0, phi: 0 },
  { label: '|1⟩', theta: Math.PI, phi: 0 },
  { label: '|+⟩', theta: Math.PI / 2, phi: 0 },
  { label: '|−⟩', theta: Math.PI / 2, phi: Math.PI },
  { label: '|+i⟩', theta: Math.PI / 2, phi: Math.PI / 2 },
  { label: '|−i⟩', theta: Math.PI / 2, phi: -Math.PI / 2 },
];

const quiz: QuizQuestion[] = [
  {
    prompt: 'A qubit is at the north pole of the Bloch sphere. What do you get when you measure it?',
    options: ['Always 0', 'Always 1', '0 or 1 with 50% each', 'It depends on φ'],
    answer: 0,
    explanation: 'The north pole is |0⟩: α = 1, β = 0, so P(0) = |α|² = 1.',
  },
  {
    prompt: 'For any point on the equator, what is P(0)?',
    options: ['0%', '25%', '50%', '100%'],
    answer: 2,
    explanation: 'On the equator θ = 90°, so |α|² = cos²(45°) = 0.5. The angle φ changes the phase, not the probabilities.',
  },
  {
    prompt: 'What does moving the point around the equator (changing φ) change?',
    options: ['The probability of measuring 1', 'The relative phase between |0⟩ and |1⟩', 'The number of qubits', 'Nothing at all'],
    answer: 1,
    explanation: 'φ is the relative phase of β. It is invisible to a direct measurement but matters when gates make amplitudes interfere.',
  },
];

export default function Lesson1() {
  const [theta, setTheta] = useState(Math.PI / 3);
  const [phi, setPhi] = useState(Math.PI / 4);

  // The engine builds the state from angles; everything shown is derived from it.
  const state = useMemo(() => stateFromAngles(theta, phi), [theta, phi]);
  const bloch = blochFromState(state);
  const [p0, p1] = probabilities(state);
  const set = (t: number, f: number) => {
    setTheta(t);
    setPhi(f);
  };

  const tour: TourStep[] = [
    { title: 'Start at |0⟩', body: 'The north pole: α = 1, β = 0. Measuring always gives 0.', run: () => set(0, 0) },
    { title: 'Flip to |1⟩', body: 'The south pole: α = 0, β = 1. Measuring always gives 1.', run: () => set(Math.PI, 0) },
    { title: 'Superposition |+⟩', body: 'On the equator, α = β = 0.707. Each outcome has probability 50%.', run: () => set(Math.PI / 2, 0) },
    { title: 'Same odds, new phase: |+i⟩', body: 'A quarter turn around the equator makes β = 0.707i. The probabilities are still 50/50; only the phase changed.', run: () => set(Math.PI / 2, Math.PI / 2) },
  ];

  const goals = [
    { text: 'Make a qubit that gives 1 between 70% and 80% of the time.', done: p1 >= 0.7 && p1 <= 0.8 },
    { text: 'Find |−⟩: a 50/50 state pointing away from |+⟩ (Bloch x ≈ −1).', done: bloch.x < -0.97 },
  ];

  return (
    <LessonLayout
      id={1}
      formula={{ expr: '|ψ⟩ = α|0⟩ + β|1⟩,  |α|² + |β|² = 1', caption: 'P(0) = |α|², P(1) = |β|². On the sphere: α = cos(θ/2), β = e^{iφ} sin(θ/2).' }}
      misconception={{ myth: 'A qubit in superposition is secretly 0 or 1, and we just do not know which.', fact: 'Superposition is a definite state with two amplitudes. Gates can make those amplitudes interfere, which a hidden 0-or-1 could never do (see Lesson 4).' }}
      metrics={[
        { label: 'θ polar', value: `${((theta * 180) / Math.PI).toFixed(0)}°` },
        { label: 'φ phase', value: `${((phi * 180) / Math.PI).toFixed(0)}°` },
        { label: 'α', value: formatComplex(state[0], 2) },
        { label: 'β', value: formatComplex(state[1], 2) },
        { label: 'P(1)', value: pct(p1, 0), accent: true },
      ]}
      learn={['What α and β are', 'Why the poles are 0 and 1', 'What superposition means', 'Why phase is invisible to measurement']}
      explanation={
        <p>
          A classical bit is either 0 or 1. A qubit is described by two complex numbers, α and β, written α|0⟩ + β|1⟩, with
          |α|² + |β|² = 1. When you measure it you get 0 with probability |α|² and 1 with probability |β|². Every possible
          qubit state is a point on the surface of a sphere, the Bloch sphere: the poles are |0⟩ and |1⟩, and the angle around the
          equator is the relative phase between them.
        </p>
      }
      tryThis={[
        'Drag the point to the equator. Notice that P(0) and P(1) both become 50%, wherever on the equator you are.',
        'Use the φ slider to spin the state around the z-axis. α and β change, but the probabilities do not.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<QubitAnimation />}
      goals={goals}
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,270px)_1fr] md:items-start">
        <div className="mx-auto w-full max-w-[270px]">
          <BlochSphere
            vector={bloch}
            size={270}
            animated
            onDrag={(v) => {
              const a = anglesFromVector(v);
              setTheta(a.theta);
              setPhi(a.phi);
            }}
          />
          <p className="text-center text-xs text-stone-500">Drag the dot (front half), or use the sliders for any point.</p>
        </div>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Preset states">
            {PRESETS.map((p) => (
              <Button key={p.label} className="font-mono" onClick={() => { setTheta(p.theta); setPhi(p.phi); }}>
                {p.label}
              </Button>
            ))}
          </div>
          <Slider label="θ (polar angle from |0⟩)" value={theta} min={0} max={Math.PI} step={0.01} onChange={setTheta} format={(v) => `${((v * 180) / Math.PI).toFixed(0)}°`} />
          <Slider label="φ (phase angle)" value={phi} min={-Math.PI} max={Math.PI} step={0.01} onChange={setPhi} format={(v) => `${((v * 180) / Math.PI).toFixed(0)}°`} />
          <div className="rounded-xl bg-leaf-50 p-3 text-center font-mono text-base text-leaf-800 sm:text-lg" aria-live="polite">
            |ψ⟩ = ({formatComplex(state[0])})|0⟩ + ({formatComplex(state[1])})|1⟩
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Readout label="α" value={formatComplex(state[0])} />
            <Readout label="β" value={formatComplex(state[1])} />
            <Readout label="P(0) = |α|²" value={pct(p0)} />
            <Readout label="P(1) = |β|²" value={pct(p1)} />
          </div>
          <div>
            <div className="flex h-6 overflow-hidden rounded-full" aria-hidden="true">
              <div className="bg-leaf-400 transition-all" style={{ width: `${p0 * 100}%` }} />
              <div className="bg-orange-400 transition-all" style={{ width: `${p1 * 100}%` }} />
            </div>
            <div className="mt-1 flex justify-between text-xs text-stone-500">
              <span>0 ({pct(p0, 0)})</span>
              <span>1 ({pct(p1, 0)})</span>
            </div>
          </div>
          <p className="text-xs text-stone-500">
            Bloch vector (x, y, z) = ({num(bloch.x, 2)}, {num(bloch.y, 2)}, {num(bloch.z, 2)}), where x = 2Re(α*β), y = 2Im(α*β), z = |α|² − |β|².
          </p>
        </div>
      </div>
    </LessonLayout>
  );
}
