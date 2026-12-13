import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  energyLevels,
  exactGroundEnergy,
  H2_HAMILTONIAN,
  type Hamiltonian,
  ISING_HAMILTONIAN,
  vqeAnsatz,
  vqeEnergy,
  vqeEnergyFromShots,
  vqeGradient,
  vqeOptimize,
  vqeState,
  type VqeStep,
} from '../engine';
import { AmplitudeBars, Animator, Button, CircuitEditor, LessonLayout, Readout, Segmented, Slider, type Chapter, type QuizQuestion, type TourStep, Panes } from '../components';
import { num } from '../lib/format';

const HAMS: Record<'h2' | 'ising', { label: string; h: Hamiltonian; unit: string }> = {
  h2: { label: 'H₂ molecule', h: H2_HAMILTONIAN, unit: 'Ha' },
  ising: { label: 'Two spins (Ising)', h: ISING_HAMILTONIAN, unit: '' },
};
const START = [0.4, 2.4, 0.3, -0.2];
const CHEM_ACC = 0.0016;
const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;

const quiz: QuizQuestion[] = [
  {
    prompt: 'Can VQE ever report an energy below the true ground energy (without shot noise)?',
    options: ['Yes, often', 'No: ⟨ψ|H|ψ⟩ ≥ E₀ for every state (the variational principle)', 'Only for H₂', 'Only with many qubits'],
    answer: 1,
    explanation: 'Every state is a mix of energy eigenstates, so its average energy is at least the lowest one. That is why minimizing works.',
  },
  {
    prompt: 'How does the quantum computer estimate ⟨X⊗X⟩?',
    options: ['It reads the amplitudes', 'It rotates both qubits with H, measures many shots and averages the parity (±1)', 'It cannot', 'It asks the classical optimizer'],
    answer: 1,
    explanation: 'Measurements only happen in the Z basis, so X terms are rotated into Z with H first. Each shot contributes +1 or −1 and the average converges to ⟨XX⟩.',
  },
  {
    prompt: 'What does the parameter-shift rule give the classical optimizer?',
    options: ['A random guess', 'The exact gradient from two extra circuit runs per parameter, at θ ± π/2', 'The ground state directly', 'The Hamiltonian'],
    answer: 1,
    explanation: 'For rotation gates ∂E/∂θ = [E(θ + π/2) − E(θ − π/2)] / 2 exactly. The optimizer steps downhill using it.',
  },
];

/** Energy landscape over (θ0, θ1) with θ2, θ3 held fixed, coloured by the engine's energy. */
function Landscape({ h, theta, path, onPick }: { h: Hamiltonian; theta: number[]; path: VqeStep[]; onPick: (a: number, b: number) => void }) {
  const G = 36;
  const S = 200;
  const grid = useMemo(() => {
    const vals: number[][] = [];
    for (let i = 0; i < G; i++) {
      const row: number[] = [];
      for (let j = 0; j < G; j++) row.push(vqeEnergy([(-Math.PI + (2 * Math.PI * j) / (G - 1)), (-Math.PI + (2 * Math.PI * i) / (G - 1)), theta[2], theta[3]], h));
      vals.push(row);
    }
    return vals;
  }, [h, theta[2], theta[3]]);
  const lo = Math.min(...grid.flat());
  const hi = Math.max(...grid.flat());
  const px = (a: number) => (((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * S;
  return (
    <svg
      viewBox={`0 0 ${S} ${S}`}
      className="w-full max-w-[220px] cursor-crosshair touch-none"
      role="img"
      aria-label="Energy landscape over θ0 and θ1. Click to move there."
      onPointerDown={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
        onPick(((e.clientX - r.left) / r.width) * 2 * Math.PI - Math.PI, ((e.clientY - r.top) / r.height) * 2 * Math.PI - Math.PI);
      }}
    >
      {grid.map((row, i) =>
        row.map((v, j) => {
          const t = (v - lo) / (hi - lo || 1);
          return <rect key={`${i}-${j}`} x={(j * S) / G} y={(i * S) / G} width={S / G + 0.5} height={S / G + 0.5} fill={`hsl(${250 - 220 * (1 - t)} 65% ${30 + 45 * t}%)`} />;
        }),
      )}
      <path d={path.map((p, k) => `${k ? 'L' : 'M'}${px(p.theta[0])},${px(p.theta[1])}`).join('')} fill="none" stroke="#fff" strokeWidth={1.5} opacity={0.9} />
      <circle cx={px(theta[0])} cy={px(theta[1])} r={5} fill="#fff" stroke="#111" strokeWidth={1.5} />
    </svg>
  );
}

function VqeAnimation() {
  const h = H2_HAMILTONIAN;
  const traj = useMemo(() => vqeOptimize(START, h, 60, 0.45), [h]);
  const e0 = exactGroundEnergy(h);
  const chapters: Chapter[] = [
    { at: 0, label: 'Guess', caption: 'Start from arbitrary angles. The engine prepares the ansatz state and evaluates ⟨H⟩.' },
    { at: 1, label: 'Descend', caption: 'Each step measures the gradient with the parameter-shift rule and moves the angles downhill.' },
    { at: 25, label: 'Converge', caption: 'The energy settles on the exact ground energy (dashed), within chemical accuracy.' },
  ];
  const W = 260;
  const H = 110;
  const top = Math.max(...traj.map((t) => t.energy));
  const y = (e: number) => 6 + ((top - e) / (top - e0 + 0.05)) * (H - 12);
  const render = useCallback(
    (i: number) => (
      <div className="grid gap-4 sm:grid-cols-[1fr_minmax(0,220px)]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Energy ${num(traj[i].energy, 4)} after ${i} steps`}>
          <rect width={W} height={H} fill="var(--chart-bg)" />
          <line x1={0} x2={W} y1={y(e0)} y2={y(e0)} stroke="var(--q1)" strokeDasharray="4 3" />
          <path d={traj.slice(0, i + 1).map((t, k) => `${k ? 'L' : 'M'}${(k / (traj.length - 1)) * W},${y(t.energy)}`).join('')} fill="none" stroke="var(--q2)" strokeWidth={2.5} />
        </svg>
        <div className="space-y-2">
          <div className="font-mono text-[12px]">step {i} · E = {num(traj[i].energy, 4)} Ha · error {num(traj[i].energy - e0, 4)}</div>
          <AmplitudeBars state={vqeState(traj[i].theta)} height={60} />
        </div>
      </div>
    ),
    [traj, e0],
  );
  return <Animator title="VQE optimisation in motion" frameCount={traj.length} render={render} chapters={chapters} fps={8} />;
}

export default function Lesson18() {
  const [hk, setHk] = useState<'h2' | 'ising'>('h2');
  const [theta, setTheta] = useState<number[]>(START);
  const [shots, setShots] = useState(1000);
  const [path, setPath] = useState<VqeStep[]>([]);
  const [playing, setPlaying] = useState<VqeStep[] | null>(null);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [own, setOwn] = useState(false);
  const [optimized, setOptimized] = useState(false);
  const { h, unit } = HAMS[hk];
  const E = vqeEnergy(theta, h);
  const e0 = useMemo(() => exactGroundEnergy(h), [h]);
  const levels = useMemo(() => energyLevels(h), [h]);
  const grad = vqeGradient(theta, h);

  // Play an optimisation run one engine step at a time.
  useEffect(() => {
    if (!playing || playing.length === 0) return;
    const t = window.setTimeout(() => {
      setTheta(playing[0].theta);
      setPath((p) => [...p, playing[0]]);
      setPlaying(playing.length > 1 ? playing.slice(1) : null);
    }, 60);
    return () => window.clearTimeout(t);
  }, [playing]);

  function optimize(byUser = true, from: number[] = theta, ham: Hamiltonian = h) {
    const traj = vqeOptimize(from, ham, 80, 0.45);
    setPath([traj[0]]);
    setPlaying(traj.slice(1));
    if (byUser) setOptimized(true);
  }
  const setK = (k: number) => (v: number) => {
    setOwn(true);
    setTheta((t) => t.map((x, i) => (i === k ? v : x)));
    setEstimate(null);
  };
  const config = (key: 'h2' | 'ising', th: number[]) => {
    setOwn(false);
    setHk(key);
    setTheta(th);
    setPath([]);
    setPlaying(null);
    setEstimate(null);
  };
  const tour: TourStep[] = [
    { title: 'The problem', body: 'H₂\'s energy is a sum of Pauli terms on 2 qubits. Its lowest eigenvalue (dashed line, −1.857 Ha) is what chemists want.', run: () => config('h2', START) },
    { title: 'A trial circuit', body: 'Four Ry angles and a CNOT prepare a trial state. The engine computes its energy ⟨ψ|H|ψ⟩: higher than the ground energy, always.', run: () => config('h2', START) },
    { title: 'Measure it like hardware', body: 'Real devices estimate each Pauli term from shots. With 1000 shots the estimate wobbles by about ±0.01 Ha.', run: () => { config('h2', START); setEstimate(vqeEnergyFromShots(START, H2_HAMILTONIAN, 1000)); } },
    { title: 'Let the optimizer descend', tag: 'insight' as const, note: 'This loop (quantum circuit inside, classical optimizer outside) is what makes VQE suited to today\'s small, noisy machines.', body: 'Gradient descent with the parameter-shift rule walks downhill on the landscape until it reaches the ground energy.', run: () => { config('h2', START); optimize(false, START, H2_HAMILTONIAN); } },
  ];
  const goals = [
    { text: 'By hand (sliders or landscape), get within 0.05 of the ground energy.', done: own && !playing && E - e0 < 0.05 },
    { text: 'Run the optimizer yourself and reach chemical accuracy (1.6 mHa).', done: optimized && !playing && E - e0 < CHEM_ACC },
  ];
  return (
    <LessonLayout
      id={18}
      formula={{ expr: 'E(θ) = ⟨ψ(θ)| H |ψ(θ)⟩ ≥ E₀,   H = Σₖ cₖ Pₖ', caption: 'Minimise E(θ) over the circuit angles. Gradient: ∂E/∂θ = [E(θ + π/2) − E(θ − π/2)] / 2.' }}
      misconception={{ myth: 'VQE solves chemistry exponentially faster than classical computers today.', fact: 'VQE is a heuristic for small, noisy machines. Its answer is only as good as the ansatz and the number of shots, and no general speed-up is proven.' }}
      metrics={[
        { label: 'Hamiltonian', value: HAMS[hk].label },
        { label: 'Energy ⟨H⟩', value: `${num(E, 4)} ${unit}`, accent: true },
        { label: 'Exact E₀', value: `${num(e0, 4)} ${unit}` },
        { label: 'Error', value: `${num(E - e0, 4)}` },
        { label: '|∇E|', value: num(Math.hypot(...grad), 3) },
      ]}
      learn={['Hamiltonians as Pauli sums', 'Expectation values from shots', 'The variational principle', 'Parameter-shift gradients']}
      explanation={
        <p>
          The Variational Quantum Eigensolver finds the lowest energy of a system. A small circuit with adjustable angles prepares a trial state, the
          quantum computer estimates its energy ⟨ψ|H|ψ⟩ by measuring each Pauli term, and a classical optimizer adjusts the angles to lower it. Because no
          state can have less than the ground energy, the lowest value found is an upper bound that approaches the true answer. Here H is the 2-qubit
          Hamiltonian of the hydrogen molecule.
        </p>
      }
      tryThis={[
        'Click around the energy landscape to jump to new angles. Dark blue is low energy.',
        'Estimate the energy with 100 shots and then 10,000 shots, and compare with the exact value.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<VqeAnimation />}
    >
      <Panes
        label="Experiment views"
        panes={[
          {
            label: 'Tune the circuit',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented label="Hamiltonian" value={hk} onChange={(k) => { setOwn(true); setHk(k); setPath([]); }} options={[{ value: 'h2', label: 'H₂ molecule' }, { value: 'ising', label: 'Two spins' }]} />
                  <Button variant="primary" onClick={() => optimize(true)} disabled={!!playing}>
                    {playing ? 'Optimizing…' : '▶ Run optimizer'}
                  </Button>
                  <Button variant="ghost" onClick={() => { setOwn(true); setTheta(START); setPath([]); }}>Reset angles</Button>
                </div>
                <div className="grid gap-4 md:grid-cols-[auto_1fr]">
                  <div className="text-center">
                    <Landscape h={h} theta={theta} path={path} onPick={(a, b) => { setOwn(true); setTheta((t) => [a, b, t[2], t[3]]); }} />
                    <div className="text-[11px] text-stone-500">Energy over θ₀ (→) and θ₁ (↓). Click to move.</div>
                  </div>
                  <div className="space-y-1">
                    {[0, 1, 2, 3].map((k) => (
                      <Slider key={k} label={`θ${k} (Ry on q${k % 2}${k > 1 ? ', after CNOT' : ''})`} value={theta[k]} min={-Math.PI} max={Math.PI} step={0.01} onChange={setK(k)} format={deg} />
                    ))}
                    <EnergyBar e={E} levels={levels} />
                  </div>
                </div>
              </div>
            ),
          },
          {
            label: 'Circuit & shots',
            content: (
              <div className="space-y-3">
                <CircuitEditor numQubits={2} ops={vqeAnsatz(theta)} />
                <div className="grid gap-4 md:grid-cols-2">
                  <AmplitudeBars state={vqeState(theta)} height={80} />
                  <div className="space-y-2">
                    <Segmented label="Shots per term" value={shots} onChange={setShots} options={[100, 1000, 10000].map((s) => ({ value: s, label: String(s) }))} />
                    <Button onClick={() => setEstimate(vqeEnergyFromShots(theta, h, shots))}>Estimate from {shots} shots per term</Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Readout label="Exact ⟨H⟩" value={num(E, 4)} />
                      <Readout label="From shots" value={estimate === null ? '—' : num(estimate, 4)} />
                    </div>
                    <table className="w-full text-[12px]" aria-label="Hamiltonian terms">
                      <tbody>
                        {h.map((t) => (
                          <tr key={t.pauli}>
                            <td className="font-mono">{t.pauli}</td>
                            <td className="text-right font-mono">{num(t.coef, 4)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ),
          },
        ]}
      />
    </LessonLayout>
  );
}

/** Where the current energy sits among the exact energy levels. */
function EnergyBar({ e, levels }: { e: number; levels: number[] }) {
  const lo = levels[0] - 0.1;
  const hi = levels[levels.length - 1] + 0.1;
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  return (
    <div className="pt-2">
      <div className="relative h-6 rounded bg-stone-100" aria-label={`Energy ${num(e, 3)} between levels ${levels.map((l) => num(l, 2)).join(', ')}`} role="img">
        {levels.map((l, i) => (
          <div key={i} className={`absolute top-0 h-full w-[2px] ${i === 0 ? 'bg-[var(--q1)]' : 'bg-stone-400'}`} style={{ left: x(l) }} />
        ))}
        <div className="absolute top-1 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-ink bg-[var(--q2)]" style={{ left: x(e) }} />
      </div>
      <div className="mt-0.5 flex justify-between text-[10.5px] text-stone-500">
        <span>E₀ = {num(levels[0], 3)} (blue)</span>
        <span>other levels: grey</span>
      </div>
    </div>
  );
}
