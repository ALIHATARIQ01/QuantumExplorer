import { useEffect, useMemo, useState } from 'react';
import {
  applyNoise,
  applyUnitaryToDensity,
  basisLabel,
  fidelityWithPure,
  ghzOps,
  noisyProbabilities,
  probabilities,
  purityOf,
  runCircuit,
  runNoisyCircuitSteps,
  densityBloch,
  densityProbabilities,
  H,
  NOISE_LABELS,
  type NoiseType,
  pureDensity,
  purity,
  sampleFromProbabilities,
  stateFromAngles,
  vectorLength,
} from '../engine';
import { BlochSphere, Button, Histogram, LessonLayout, Panes, Readout, Segmented, Slider, type QuizQuestion, type TourStep } from '../components';
import { num, pct } from '../lib/format';
import { NoiseAnimation } from './animations';


const PRESETS = [
  { label: '|0⟩', theta: 0, phi: 0 },
  { label: '|1⟩', theta: Math.PI, phi: 0 },
  { label: '|+⟩', theta: Math.PI / 2, phi: 0 },
  { label: '|+i⟩', theta: Math.PI / 2, phi: Math.PI / 2 },
];

const SHOTS = 1000;

const quiz: QuizQuestion[] = [
  {
    prompt: 'What does a Bloch vector shorter than 1 mean?',
    options: ['The qubit is in |0⟩', 'The state is mixed: the qubit has lost information to its environment', 'The qubit is entangled with itself', 'A measurement happened'],
    answer: 1,
    explanation: 'Pure states lie on the surface. Noise makes a statistical mixture, whose vector lies inside; the centre is a completely random qubit.',
  },
  {
    prompt: 'You apply dephasing to |+⟩ and measure in the usual 0/1 basis. What changes?',
    options: ['Nothing: P(0) stays 50%', 'P(0) goes to 100%', 'P(1) goes to 100%', 'The histogram becomes 25/75'],
    answer: 0,
    explanation: 'Dephasing destroys phase (x and y) but keeps z. Switch to X-basis measurement to see the damage.',
  },
  {
    prompt: 'Which noise drags every state toward |0⟩?',
    options: ['Depolarizing', 'Dephasing', 'Amplitude damping', 'None of them'],
    answer: 2,
    explanation: 'Amplitude damping models energy loss: an excited |1⟩ decays to the ground state |0⟩.',
  },
];

/** Noise on whole circuits: the engine evolves the full n-qubit density matrix gate by gate. */
function MultiQubitNoise() {
  const [n, setN] = useState(3);
  const [p, setP] = useState(0.03);
  const [kind, setKind] = useState<NoiseType>('depolarizing');
  const [readout, setReadout] = useState(0.02);
  const ops = useMemo(() => ghzOps(n), [n]);
  const ideal = useMemo(() => runCircuit(ops, n), [ops, n]);
  const steps = useMemo(() => runNoisyCircuitSteps(ops, n, { type: kind, p }), [ops, n, kind, p]);
  const rho = steps[steps.length - 1];
  const fid = steps.map((r, k) => fidelityWithPure(r, runCircuit(ops.slice(0, k), n)));
  const probs = noisyProbabilities(rho, readout);
  const idealP = probabilities(ideal);
  const labels = idealP.map((_, i) => basisLabel(i, n));
  const W = 220;
  const Hh = 70;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="GHZ size" value={n} onChange={setN} options={[2, 3, 4, 5].map((q) => ({ value: q, label: `${q} qubits` }))} />
        <Segmented label="Gate noise" value={kind} onChange={setKind} options={(Object.keys(NOISE_LABELS) as NoiseType[]).map((t) => ({ value: t, label: NOISE_LABELS[t] }))} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Slider label="Error per gate, per qubit" value={p} min={0} max={0.2} step={0.005} onChange={setP} format={(v) => `${(v * 100).toFixed(1)}%`} />
        <Slider label="Readout error" value={readout} min={0} max={0.1} step={0.005} onChange={setReadout} format={(v) => `${(v * 100).toFixed(1)}%`} />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,240px)]">
        <div>
          <div className="flex items-end gap-1 overflow-x-auto" role="list" aria-label="Ideal versus noisy outcome probabilities">
            {labels.map((l, i) => (
              <div key={l} role="listitem" className="flex min-w-[1.4rem] flex-1 flex-col items-center" aria-label={`${l}: ideal ${pct(idealP[i], 0)}, noisy ${pct(probs[i], 1)}`}>
                <div className="relative flex h-[110px] w-full items-end justify-center gap-[2px]">
                  <div className="w-1/3 rounded-t bg-stone-400" style={{ height: `${idealP[i] * 100}%` }} />
                  <div className="w-1/3 rounded-t bg-[var(--q2-dark)]" style={{ height: `${probs[i] * 100}%` }} />
                </div>
                <span className="mt-0.5 font-mono text-[9px] text-stone-600">{l}</span>
              </div>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-stone-500">Grey: ideal GHZ (only all-0 and all-1). Orange: noisy simulation, including readout error.</p>
        </div>
        <div className="space-y-2">
          <Readout label="Fidelity ⟨GHZ|ρ|GHZ⟩" value={num(fid[fid.length - 1], 3)} />
          <Readout label="Purity Tr(ρ²)" value={num(purityOf(rho), 3)} />
          <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full" role="img" aria-label={`Fidelity after each gate, ending at ${num(fid[fid.length - 1], 2)}`}>
            <rect width={W} height={Hh} fill="var(--chart-bg)" />
            <path d={fid.map((v, k) => `${k ? 'L' : 'M'}${(k / Math.max(1, fid.length - 1)) * (W - 10) + 5},${Hh - 5 - v * (Hh - 10)}`).join('')} fill="none" stroke="var(--q2-dark)" strokeWidth={2} />
            {fid.map((v, k) => (
              <circle key={k} cx={(k / Math.max(1, fid.length - 1)) * (W - 10) + 5} cy={Hh - 5 - v * (Hh - 10)} r={2.5} fill="var(--q2-dark)" />
            ))}
          </svg>
          <p className="text-[11px] text-stone-500">Fidelity after each of the {ops.length} gates: every noisy gate costs a little more.</p>
        </div>
      </div>
    </div>
  );
}

export default function Lesson16() {
  const [preset, setPreset] = useState(2);
  const [type, setType] = useState<NoiseType>('dephasing');
  const [strength, setStrength] = useState(0.3);
  const [repeats, setRepeats] = useState(1);
  const [basis, setBasis] = useState<'Z' | 'X'>('X');
  const [seed, setSeed] = useState(0);

  const { theta, phi } = PRESETS[preset];
  const ideal = useMemo(() => {
    const psi = stateFromAngles(theta, phi);
    return pureDensity(psi[0], psi[1]);
  }, [theta, phi]);

  // Apply the noise channel `repeats` times, as if the qubit sat idle through several noisy time steps.
  const noisy = useMemo(() => {
    let rho = ideal;
    for (let i = 0; i < repeats; i++) rho = applyNoise(rho, type, strength);
    return rho;
  }, [ideal, type, strength, repeats]);

  // Measuring in the X basis = apply H, then measure in Z.
  const toBasis = (rho: typeof ideal) => (basis === 'X' ? applyUnitaryToDensity(rho, H) : rho);
  const pIdeal = densityProbabilities(toBasis(ideal));
  const pNoisy = densityProbabilities(toBasis(noisy));

  const [countsIdeal, setCountsIdeal] = useState<number[]>([0, 0]);
  const [countsNoisy, setCountsNoisy] = useState<number[]>([0, 0]);
  useEffect(() => {
    setCountsIdeal(sampleFromProbabilities(pIdeal, SHOTS));
    setCountsNoisy(sampleFromProbabilities(pNoisy, SHOTS));
  }, [pIdeal[0], pNoisy[0], seed]);

  const vIdeal = densityBloch(ideal);
  const vNoisy = densityBloch(noisy);
  const labels = basis === 'Z' ? ['0', '1'] : ['+', '−'];

  const configure = (p: number, t: NoiseType, s: number, r: number, b: 'Z' | 'X') => {
    setPreset(p);
    setType(t);
    setStrength(s);
    setRepeats(r);
    setBasis(b);
  };
  const tour: TourStep[] = [
    { title: 'A perfect |+⟩', body: 'No noise: the orange vector lies on the sphere, exactly on top of the ideal one.', run: () => configure(2, 'dephasing', 0, 1, 'X') },
    { title: 'Dephasing creeps in', body: 'Strength 0.5: the vector shrinks to half length along x. The phase information is fading.', run: () => configure(2, 'dephasing', 0.5, 1, 'Z') },
    { title: 'Look in the right basis', tag: 'insight', note: 'Noise can hide from one kind of measurement. Real labs characterise qubits in several bases.', body: 'Measured as 0/1 nothing seemed wrong. In the +/− basis, the noisy histogram has drifted toward 50/50.', run: () => configure(2, 'dephasing', 0.5, 1, 'X') },
    { title: 'Energy loss', body: 'Start in |1⟩ with amplitude damping over 5 steps. The vector slides up toward |0⟩, like an excited atom decaying.', run: () => configure(1, 'amplitude-damping', 0.3, 5, 'Z') },
  ];
  const rNoisy = vectorLength(vNoisy);
  const goals = [
    { text: 'Use dephasing to shrink the Bloch vector below length 0.5.', done: type === 'dephasing' && rNoisy < 0.5 },
    { text: 'Find a starting state that strong dephasing (≥ 0.5) cannot damage at all.', done: type === 'dephasing' && strength >= 0.5 && rNoisy > 0.999 },
  ];

  return (
    <LessonLayout
      id={16}
      formula={{ expr: 'ρ → Σₖ Kₖ ρ Kₖ† ,  Σₖ Kₖ†Kₖ = I', caption: 'Noise is a channel with Kraus operators Kₖ. Purity Tr(ρ²) drops below 1 and fidelity ⟨ψ|ρ|ψ⟩ falls with every noisy gate.' }}
      misconception={{ myth: 'Noise just adds a small random error to the final answer.', fact: 'Noise destroys the phases that interference needs, so errors compound with circuit depth. Long circuits on noisy hardware lose the quantum advantage entirely.' }}
      metrics={[
        { label: 'Noise', value: NOISE_LABELS[type] },
        { label: 'Strength × steps', value: `${strength.toFixed(2)} × ${repeats}` },
        { label: '|r| noisy', value: num(vectorLength(vNoisy), 2), accent: true },
        { label: 'Purity', value: num(purity(noisy), 2) },
        { label: `P(${labels[0]}) noisy`, value: `${(pNoisy[0] * 100).toFixed(0)}%` },
      ]}
      learn={['Pure vs mixed states', 'Depolarizing noise', 'Dephasing hides in the Z basis', 'Amplitude damping decays to |0⟩']}
      explanation={
        <p>
          Real qubits are not isolated: stray interactions with the environment leak information out, a process called decoherence. We
          describe this with a density matrix ρ and noise channels built from Kraus operators. On the Bloch sphere, noise pulls the vector
          inside the sphere, so the qubit becomes partly random. Depolarizing noise shrinks it toward the centre, dephasing squeezes it
          onto the z-axis, and amplitude damping drags it toward |0⟩.
        </p>
      }
      tryThis={[
        'Choose |+⟩ and dephasing. Measure in the Z basis: the histograms match. Switch to the X basis: the noisy one drifts toward 50/50.',
        'Choose |1⟩ and amplitude damping, then increase "time steps". The vector slides up to |0⟩, like an excited atom decaying.',
      ]}
      quiz={quiz}
      tour={tour}
      animation={<NoiseAnimation />}
      goals={goals}
    >
      <Panes
        label="Experiment views"
        panes={[
          {
            label: 'Bloch sphere',
            content: (
              <div className="grid gap-6 md:grid-cols-[minmax(0,260px)_1fr] md:items-start">
                <div className="mx-auto w-full max-w-[260px] text-center">
                  <BlochSphere vector={vNoisy} ghost={vIdeal} size={260} color="var(--q2-dark)" label={`Noisy Bloch vector length ${num(vectorLength(vNoisy), 2)}; dashed is ideal`} />
                  <p className="text-xs text-stone-500">Orange: noisy state. Dashed grey: ideal state.</p>
                </div>
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Initial state">
                    {PRESETS.map((p, i) => (
                      <Button key={p.label} variant={i === preset ? 'primary' : 'secondary'} className="font-mono" onClick={() => setPreset(i)}>
                        {p.label}
                      </Button>
                    ))}
                  </div>
                  <Segmented label="Noise type" value={type} onChange={setType} options={(Object.keys(NOISE_LABELS) as NoiseType[]).map((t) => ({ value: t, label: NOISE_LABELS[t] }))} />
                  <Slider label="Strength per step (p or γ)" value={strength} min={0} max={1} step={0.01} onChange={setStrength} format={(v) => v.toFixed(2)} />
                  <Slider label="Time steps" value={repeats} min={1} max={10} step={1} onChange={setRepeats} />
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Readout label="|r| ideal" value={num(vectorLength(vIdeal), 3)} />
                    <Readout label="|r| noisy" value={num(vectorLength(vNoisy), 3)} />
                    <Readout label="Purity Tr(ρ²)" value={num(purity(noisy), 3)} />
                    <Readout label="ρ₀₁ (coherence)" value={`${num(noisy[0][1].re, 2)}${noisy[0][1].im >= 0 ? '+' : '−'}${num(Math.abs(noisy[0][1].im), 2)}i`} />
                  </div>
                </div>
              </div>
            ),
          },
          { label: 'Multi-qubit circuit', content: <MultiQubitNoise /> },
          {
            label: 'Measure 1000 shots',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Segmented
                    label="Measurement basis"
                    value={basis}
                    onChange={setBasis}
                    options={[
                      { value: 'Z', label: 'Measure 0/1 (Z basis)' },
                      { value: 'X', label: 'Measure +/− (X basis)' },
                    ]}
                  />
                  <Button onClick={() => setSeed((s) => s + 1)}>Re-run {SHOTS} shots</Button>
                </div>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Histogram title="Ideal (no noise)" labels={labels} counts={countsIdeal} ideal={pIdeal} height={120} color="var(--svg-muted)" />
                  <Histogram title={`Noisy (${NOISE_LABELS[type].toLowerCase()})`} labels={labels} counts={countsNoisy} ideal={pNoisy} height={120} color="var(--q2-dark)" />
                </div>
              </div>
            ),
          },
        ]}
      />
    </LessonLayout>
  );
}
