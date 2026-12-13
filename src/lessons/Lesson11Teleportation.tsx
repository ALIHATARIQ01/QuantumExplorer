import { useMemo, useState } from 'react';
import { blochFromState, deferredTeleportOps, reducedBloch, stateFromAngles, teleportationCircuit, teleportWith, tensor, zeroState, formatComplex } from '../engine';
import { useCompact } from '../lib/useCompact';
import { AmplitudeBars, BlochSphere, Button, CircuitEditor, CircuitMovie, LessonLayout, Readout, Segmented, Slider, type QuizQuestion, type TourStep } from '../components';
import { num, stateToKet } from '../lib/format';

const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;
type Outcome = 'random' | '00' | '01' | '10' | '11';

const quiz: QuizQuestion[] = [
  {
    prompt: 'What does Alice send to Bob over the ordinary channel?',
    options: ['The qubit itself', 'Two classical bits (her measurement results)', 'α and β written down', 'Nothing'],
    answer: 1,
    explanation: 'Just the two measurement bits. They tell Bob which fix-up (I, X, Z or ZX) turns his qubit into the original state.',
  },
  {
    prompt: 'Alice measured 11. Before Bob applies any correction, his qubit is…',
    options: ['Already the original state', 'The original state with X and Z errors applied', 'Random noise forever', '|0⟩'],
    answer: 1,
    explanation: 'Each outcome leaves Bob with a known Pauli-rotated copy. For 11 he must apply X then Z to recover ψ exactly.',
  },
  {
    prompt: 'Does teleportation copy the qubit?',
    options: ['Yes, Alice keeps the original', 'No: Alice\'s measurement destroys her copy, so the no-cloning rule holds', 'Only for |0⟩ and |1⟩', 'Yes, but slowly'],
    answer: 1,
    explanation: 'After her measurement Alice holds only classical bits. The state exists in exactly one place, now on Bob\'s side.',
  },
];

export default function Lesson11() {
  const compact = useCompact();
  const [theta, setTheta] = useState((2 * Math.PI) / 3);
  const [phi, setPhi] = useState(Math.PI / 3);
  const [outcome, setOutcome] = useState<Outcome>('11');
  const [correct, setCorrect] = useState(true);
  const [step, setStep] = useState(7);
  const [seed, setSeed] = useState(0);
  const [branches, setBranches] = useState<string[]>([]);
  const [own, setOwn] = useState(false);

  const psi = useMemo(() => stateFromAngles(theta, phi), [theta, phi]);
  const run = useMemo(
    () => teleportWith(psi, { outcomes: outcome === 'random' ? undefined : [Number(outcome[0]) as 0 | 1, Number(outcome[1]) as 0 | 1], correct }),
    // seed re-samples random outcomes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [psi, outcome, correct, seed],
  );
  const shownStep = Math.min(step, run.steps.length - 1);
  const state = run.steps[shownStep].state;
  const bobNow = reducedBloch(state, 2, 3);
  const aliceNow = reducedBloch(state, 0, 3);
  const finished = shownStep === run.steps.length - 1;
  const mKey = run.m.join('');

  const go = (s: number, byUser = false) => {
    setStep(s);
    if ((own || byUser) && s >= run.steps.length - 1 && correct && !branches.includes(mKey)) setBranches((b) => [...b, mKey]);
  };
  const config = (t: number, f: number, o: Outcome, c: boolean, s: number) => {
    setOwn(false);
    setTheta(t);
    setPhi(f);
    setOutcome(o);
    setCorrect(c);
    setStep(s);
  };
  const tour: TourStep[] = [
    { title: 'An unknown state', body: 'Alice holds ψ on q0 (left sphere). Bob\'s qubit q2 starts as |0⟩. Nobody needs to know α and β.', run: () => config((2 * Math.PI) / 3, Math.PI / 3, '11', true, 0) },
    { title: 'Share entanglement', body: 'H and CNOT make a Bell pair between Alice\'s q1 and Bob\'s q2.', run: () => config((2 * Math.PI) / 3, Math.PI / 3, '11', true, 2) },
    { title: 'Alice measures', body: 'CNOT q0→q1 and H on q0, then Alice measures both her qubits. She gets 11; each of the four results has probability 1/4.', run: () => config((2 * Math.PI) / 3, Math.PI / 3, '11', true, 5) },
    { title: 'Bob fixes up', body: 'Alice phones "11". Bob applies X then Z, and his sphere now matches the original exactly: fidelity 1.', run: () => config((2 * Math.PI) / 3, Math.PI / 3, '11', true, 6) },
    { title: 'Skip the bits?', tag: 'problem' as const, note: 'The classical bits travel no faster than light, so teleportation cannot send information faster than light.', body: 'Without Alice\'s bits Bob cannot know which fix-up to use. Here he skips it and ends up with the wrong state.', run: () => config((2 * Math.PI) / 3, Math.PI / 3, '11', false, 6) },
  ];
  const goals = [
    { text: 'Teleport your own state through all four measurement branches (00, 01, 10, 11) with corrections on.', done: ['00', '01', '10', '11'].every((b) => branches.includes(b)) },
    { text: 'Turn corrections off and find a branch where Bob still gets the right state anyway.', done: own && !correct && finished && run.fidelity > 0.999 },
  ];
  return (
    <LessonLayout
      id={11}
      formula={{ expr: '|ψ⟩|Φ⁺⟩ = ½ Σ_{m₀m₁} |m₀m₁⟩ ⊗ X^{m₁}Z^{m₀}… |ψ⟩', caption: 'Rewritten in Alice\'s Bell basis, every measurement result leaves Bob with ψ up to a known Pauli. Bob applies X^{m₁} then Z^{m₀}.' }}
      misconception={{ myth: 'Teleportation moves matter, or sends the state instantly.', fact: 'Only quantum information moves, and Bob cannot use it until two ordinary classical bits arrive. Before that his qubit is completely random.' }}
      metrics={[
        { label: 'Step', value: `${shownStep} / ${run.steps.length - 1}` },
        { label: 'Alice measured', value: shownStep >= 5 ? mKey : '—' },
        { label: 'Corrections', value: correct ? 'on' : 'off' },
        { label: '|r| Bob', value: num(Math.hypot(bobNow.x, bobNow.y, bobNow.z), 2) },
        { label: 'Fidelity', value: finished ? num(run.fidelity, 3) : '—', accent: true },
      ]}
      learn={['Entanglement as a channel', 'Bell-basis measurement', 'Two classical bits are essential', 'No cloning: the original is destroyed']}
      explanation={
        <p>
          Teleportation moves an unknown qubit state from Alice to Bob using one shared Bell pair and two classical bits, without sending the qubit
          itself. Alice entangles her state with her half of the pair and measures both her qubits. Her two random results tell Bob which of four
          simple gates (I, X, Z or XZ) turns his qubit into an exact copy of the original, which Alice's measurement has destroyed.
        </p>
      }
      tryThis={[
        'Pick a state with the sliders, then force each of the four measurement results. Bob\'s fidelity is 1 every time.',
        'Turn corrections off. Which branch still works without any fix-up, and why?',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={
        <CircuitMovie
          ops={deferredTeleportOps()}
          numQubits={3}
          initial={tensor(psi, zeroState(2))}
          title="Teleportation in motion (measurements deferred)"
          perGate={12}
          side={(s) => (
            <div className="text-center">
              <BlochSphere vector={reducedBloch(s, 2, 3)} ghost={blochFromState(psi)} size={150} animated={false} label="Bob's qubit q2" />
              <div className="text-[11px] text-stone-500">Bob's q2 (dashed: Alice's original). The last two gates are the fix-ups, controlled by Alice's qubits.</div>
            </div>
          )}
        />
      }
    >
      <div className="space-y-3">
        <div className="grid gap-x-4 sm:grid-cols-2">
          <Slider label="State to teleport: θ" value={theta} min={0} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setTheta(v); }} format={deg} />
          <Slider label="φ" value={phi} min={-Math.PI} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setPhi(v); }} format={deg} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented label="Alice's measurement" value={outcome} onChange={(o) => { setOwn(true); setOutcome(o); }} options={(['random', '00', '01', '10', '11'] as Outcome[]).map((o) => ({ value: o, label: o === 'random' ? '🎲 random' : o }))} />
          {outcome === 'random' && <Button className="!py-1 text-xs" onClick={() => setSeed((x) => x + 1)}>Measure again</Button>}
          <Segmented label="Bob's corrections" value={correct ? 'on' : 'off'} onChange={(v) => { setOwn(true); setCorrect(v === 'on'); }} options={[{ value: 'on', label: 'Corrections on' }, { value: 'off', label: 'off' }]} />
        </div>
        <CircuitEditor numQubits={3} ops={teleportationCircuit()} activeStep={Math.min(shownStep, 4)} />
        <div className="flex flex-wrap items-center gap-2">
          <Button className="!py-1 text-xs" onClick={() => go(Math.max(0, shownStep - 1))} disabled={shownStep === 0}>◀ Back</Button>
          <Button variant="primary" className="!py-1 text-xs" onClick={() => { setOwn(true); go(Math.min(run.steps.length - 1, shownStep + 1), true); }} disabled={finished}>Step ▶</Button>
          <Button className="!py-1 text-xs" onClick={() => { setOwn(true); go(run.steps.length - 1, true); }}>Run all</Button>
          <span className="text-[12.5px] text-stone-700" aria-live="polite">{run.steps[shownStep].label}</span>
        </div>
        <div className="grid gap-4 md:grid-cols-[auto_1fr] md:items-start">
          <div className="flex justify-center gap-2">
            <div className="w-[130px] text-center">
              <BlochSphere vector={shownStep === 0 ? blochFromState(psi) : aliceNow} size={compact ? 96 : 130} animated={false} label="Alice's q0" />
              <div className="text-[11px] text-stone-500">Alice q0</div>
            </div>
            <div className="w-[130px] text-center">
              <BlochSphere vector={bobNow} ghost={blochFromState(psi)} size={compact ? 96 : 130} animated={false} color="var(--q2)" label="Bob's q2" />
              <div className="text-[11px] text-stone-500">Bob q2 (dashed: target)</div>
            </div>
          </div>
          <div className="space-y-2">
            <AmplitudeBars state={state} height={70} />
            <p className="truncate font-mono text-[11px] text-stone-600" title={stateToKet(state)}>{stateToKet(state)}</p>
            <div className="grid grid-cols-3 gap-2">
              <Readout label="ψ = α|0⟩ + β|1⟩" value={`${formatComplex(psi[0], 2)}, ${formatComplex(psi[1], 2)}`} />
              <Readout label="Branches done" value={branches.length ? branches.sort().join(' ') : '—'} />
              <Readout label="Fidelity" value={finished ? num(run.fidelity, 3) : 'run to end'} />
            </div>
          </div>
        </div>
      </div>
    </LessonLayout>
  );
}
