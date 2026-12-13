import { useCallback, useMemo, useState } from 'react';
import { applyGlobalPhase, applySingleQubitGate, blochFromState, formatComplex, H, Phase, probabilities, type StateVector, zeroState } from '../engine';
import { AmplitudeBars, Animator, BlochSphere, Button, LessonLayout, Readout, Slider, type Chapter, type QuizQuestion, type TourStep } from '../components';
import { num, pct } from '../lib/format';

const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;

/** e^{iγ}·(|0⟩ + e^{iφ}|1⟩)/√2, built from engine gates: H, then P(φ), then a global phase. */
export function phaseState(gamma: number, phi: number): StateVector {
  return applyGlobalPhase(applySingleQubitGate(applySingleQubitGate(zeroState(1), H, 0, 1), Phase(phi), 0, 1), gamma);
}
const afterH = (s: StateVector) => applySingleQubitGate(s, H, 0, 1);

const quiz: QuizQuestion[] = [
  {
    prompt: 'You multiply the whole state by e^{iπ/2} = i. What changes in any measurement?',
    options: ['P(0) and P(1) swap', 'Nothing at all', 'The Bloch vector rotates 90°', 'Only X-basis results change'],
    answer: 1,
    explanation: 'A global phase multiplies every amplitude by the same unit number, so every |amplitude|² and every interference pattern stays the same.',
  },
  {
    prompt: '|+⟩ = (|0⟩ + |1⟩)/√2 and |−⟩ = (|0⟩ − |1⟩)/√2 differ by a relative phase of π. How can you tell them apart?',
    options: ['Measure in the 0/1 basis', 'Apply H first, then measure: |+⟩ gives 0, |−⟩ gives 1', 'You cannot', 'Measure twice'],
    answer: 1,
    explanation: 'In the 0/1 basis both are 50/50. H turns the relative phase into a difference in amplitudes: H|+⟩ = |0⟩ and H|−⟩ = |1⟩.',
  },
  {
    prompt: 'On the Bloch sphere, a relative phase φ is…',
    options: ['The height of the vector', 'The angle around the equator (about the z-axis)', 'The length of the vector', 'Not shown at all'],
    answer: 1,
    explanation: 'The relative phase φ is the azimuth: changing it spins the vector about z. A global phase has no position on the sphere at all.',
  },
];

function PhaseAnimation() {
  const N = 72;
  const frames = useMemo(() => {
    const out: { gamma: number; phi: number }[] = [];
    for (let k = 0; k <= N; k++) out.push({ gamma: (2 * Math.PI * k) / N, phi: 0 });
    for (let k = 1; k <= N; k++) out.push({ gamma: 0, phi: (2 * Math.PI * k) / N });
    return out.map((f) => ({ ...f, state: phaseState(f.gamma, f.phi) }));
  }, []);
  const chapters: Chapter[] = [
    { at: 0, label: 'Global phase', caption: 'Turning the global phase γ rotates both amplitude dials together. The Bloch vector and every probability stay exactly where they are.' },
    { at: N + 1, label: 'Relative phase', caption: 'Turning the relative phase φ spins only β. The Bloch vector circles the equator, and after H the odds of 0 swing from 100% to 0% and back.' },
  ];
  const render = useCallback(
    (i: number) => {
      const f = frames[i];
      const h = probabilities(afterH(f.state));
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,200px)_1fr]">
          <BlochSphere vector={blochFromState(f.state)} size={200} animated={false} />
          <div className="space-y-2">
            <div className="font-mono text-[12px] text-stone-600">
              γ = {deg(f.gamma)} · φ = {deg(f.phi)}
            </div>
            <AmplitudeBars state={f.state} height={70} />
            <div className="font-mono text-[12px]">After H: P(0) = {pct(h[0], 0)}</div>
            <div className="h-3 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
              <div className="h-full bg-leaf-400" style={{ width: `${h[0] * 100}%` }} />
            </div>
          </div>
        </div>
      );
    },
    [frames],
  );
  return <Animator title="Global versus relative phase in motion" frameCount={frames.length} render={render} chapters={chapters} fps={24} />;
}

export default function Lesson3() {
  const [gamma, setGamma] = useState(0);
  const [phi, setPhi] = useState(0);
  // Goals count only the learner's own slider moves, never tour steps.
  const [own, setOwn] = useState(false);
  const state = useMemo(() => phaseState(gamma, phi), [gamma, phi]);
  const after = useMemo(() => afterH(state), [state]);
  const [pz0] = probabilities(state);
  const [px0, px1] = probabilities(after);
  const b = blochFromState(state);

  const set = (g: number, f: number) => {
    setOwn(false);
    setGamma(g);
    setPhi(f);
  };
  const tour: TourStep[] = [
    { title: 'Start with |+⟩', body: 'H on |0⟩ gives (|0⟩ + |1⟩)/√2. Both amplitudes are real and positive, and H turns it back into |0⟩.', run: () => set(0, 0) },
    { title: 'Add a global phase', body: 'γ = 90° multiplies everything by i: both dials turn. Probabilities, the Bloch vector and the result after H do not change at all.', run: () => set(Math.PI / 2, 0) },
    { title: 'Now a relative phase', body: 'φ = 180° flips the sign of β only: this is |−⟩. The 0/1 odds are still 50/50, but after H it always gives 1.', run: () => set(0, Math.PI) },
    { title: 'Halfway: φ = 90°', tag: 'insight' as const, note: 'Only differences in phase between amplitudes can ever be measured.', body: 'With β = i/√2 the state is |+i⟩. After H the odds are 50/50 again: the relative phase controls how the two paths interfere.', run: () => set(0, Math.PI / 2) },
  ];
  const goals = [
    { text: 'Set a non-zero global phase AND a relative phase so that H gives 1 every time.', done: own && Math.abs(gamma) > 0.1 && px1 > 0.99 },
    { text: 'Find a relative phase that makes H give 0 exactly 75% of the time.', done: own && Math.abs(px0 - 0.75) < 0.01 },
  ];
  return (
    <LessonLayout
      id={3}
      formula={{ expr: 'e^{iγ}(α|0⟩ + β|1⟩)  ≡  α|0⟩ + β|1⟩,  but  |0⟩ + e^{iφ}|1⟩ ≠ |0⟩ + |1⟩', caption: 'After H: P(0) = cos²(φ/2). It depends on φ, never on γ.' }}
      misconception={{ myth: 'Phase is invisible, so it does not matter.', fact: 'Only the global phase is invisible. Relative phases decide how amplitudes interfere, and every quantum algorithm is built on them.' }}
      metrics={[
        { label: 'Global γ', value: deg(gamma) },
        { label: 'Relative φ', value: deg(phi) },
        { label: 'P(0) direct', value: pct(pz0, 0) },
        { label: 'Bloch x', value: num(b.x, 2) },
        { label: 'P(0) after H', value: pct(px0, 0), accent: true },
      ]}
      learn={['What a global phase is', 'Why it can never be measured', 'What a relative phase is', 'How H turns phase into odds']}
      explanation={
        <p>
          Amplitudes are complex numbers, so each has a size and a phase (an angle). If you rotate the phase of <em>every</em> amplitude by the same angle γ,
          that is a <strong>global phase</strong>: no experiment can ever detect it. If you change the phase of β relative to α, that is a{' '}
          <strong>relative phase</strong> φ. It does not change the 0/1 odds directly, but it moves the state around the Bloch sphere's equator, and a gate
          like H turns it into a real difference in measurement results.
        </p>
      }
      tryThis={[
        'Sweep the global phase slider all the way round. Watch which readouts move (amplitude dials) and which never do (every probability).',
        'Set φ = 180° to make |−⟩, then add any global phase you like. H still gives 1 every time.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<PhaseAnimation />}
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,240px)_1fr] md:items-start">
        <div className="mx-auto w-full max-w-[240px] text-center">
          <BlochSphere vector={b} size={240} label={`Bloch vector at azimuth ${deg(phi)}; the global phase has no effect on it`} />
          <p className="text-xs text-stone-500">The sphere shows φ (azimuth). γ has no place on it.</p>
        </div>
        <div className="space-y-3">
          <Slider label="Global phase γ (multiplies the whole state)" value={gamma} min={-Math.PI} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setGamma(v); }} format={deg} />
          <Slider label="Relative phase φ (on |1⟩ only)" value={phi} min={-Math.PI} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setPhi(v); }} format={deg} />
          <div className="flex flex-wrap gap-1.5">
            <Button className="!py-1 text-xs" onClick={() => { setOwn(true); setPhi(0); }}>|+⟩</Button>
            <Button className="!py-1 text-xs" onClick={() => { setOwn(true); setPhi(Math.PI); }}>|−⟩</Button>
            <Button className="!py-1 text-xs" onClick={() => { setOwn(true); setPhi(Math.PI / 2); }}>|+i⟩</Button>
            <Button variant="ghost" className="!py-1 text-xs" onClick={() => { setOwn(true); setGamma(0); setPhi(0); }}>Reset</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="label">State</div>
              <p className="font-mono text-[12px] text-leaf-800">({formatComplex(state[0], 2)})|0⟩ + ({formatComplex(state[1], 2)})|1⟩</p>
              <AmplitudeBars state={state} height={70} caption="Dials: phase of each amplitude." />
            </div>
            <div>
              <div className="label">After H</div>
              <p className="font-mono text-[12px] text-leaf-800">({formatComplex(after[0], 2)})|0⟩ + ({formatComplex(after[1], 2)})|1⟩</p>
              <AmplitudeBars state={after} height={70} caption="H mixes α and β: their phase difference now sets the odds." />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Readout label="P(0) without H" value={pct(pz0, 1)} />
            <Readout label="P(0) after H" value={pct(px0, 1)} />
            <Readout label="cos²(φ/2)" value={num(Math.cos(phi / 2) ** 2, 3)} />
          </div>
        </div>
      </div>
    </LessonLayout>
  );
}
