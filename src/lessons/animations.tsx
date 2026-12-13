/**
 * Concept animations, one per lesson. Every frame is computed by the engine
 * (see engine/frames.ts and the algorithm modules); the Animator only picks
 * which precomputed frame to show.
 */
import { useCallback, useMemo, useState } from 'react';
import {
  abs2,
  basisLabel,
  bellCollapseFrames,
  blochFromState,
  concurrence,
  densityBloch,
  densityProbabilities,
  factorTwoQubit,
  FIXED_GATES,
  type FixedSingleGate,
  formatComplex,
  GATE_ROTATIONS,
  gateSequenceFrames,
  groverIterationStates,
  groverOracle,
  measureQubit,
  NOISE_LABELS,
  type NoiseType,
  noiseFrames,
  type Operation,
  operationLabel,
  probabilities,
  purity,
  qubitTourFrames,
  reducedBloch,
  runCircuit,
  runCircuitSteps,
  sampleIndex,
  stateFromAngles,
  type StateVector,
  twoQubitBuildFrames,
  vectorLength,
} from '../engine';
import { AmplitudeBars, Animator, BlochSphere, CircuitEditor, Histogram, MatrixView, Readout, Segmented, type Chapter } from '../components';
import { num, pct } from '../lib/format';

/** A small horizontal meter (0..1). */
function Meter({ label, value, color = 'var(--q1)' }: { label: string; value: number; color?: string }) {
  return (
    <div>
      <div className="flex justify-between font-mono text-[11px] uppercase tracking-wider text-stone-500">
        <span>{label}</span>
        <span className="tabular-nums text-stone-800">{num(value, 2)}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function ProbBar({ p0 }: { p0: number }) {
  return (
    <div>
      <div className="flex h-4 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-leaf-400" style={{ width: `${p0 * 100}%` }} />
        <div className="bg-orange-400" style={{ width: `${(1 - p0) * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-stone-500">
        <span>P(0) {pct(p0, 0)}</span>
        <span>P(1) {pct(1 - p0, 0)}</span>
      </div>
    </div>
  );
}

/* ------------------------------ Lesson 1 ------------------------------ */

export function QubitAnimation() {
  const frames = useMemo(() => qubitTourFrames(36), []);
  const blochs = useMemo(() => frames.map((f) => blochFromState(f.state)), [frames]);
  const chapters: Chapter[] = [
    { at: 0, label: 'Tip into superposition', caption: 'Tilting from |0⟩ toward the equator moves probability from 0 to 1: watch the bar.' },
    { at: 37, label: 'Spin the phase', caption: 'Going around the equator changes the phase of β (it becomes complex), but P(0) stays at 50% the whole way.' },
    { at: 109, label: 'Down to |1⟩', caption: 'Continuing to the south pole makes β = 1: the qubit now always reads 1.' },
  ];
  const render = useCallback(
    (i: number) => {
      const s = frames[i].state;
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,240px)_1fr]">
          <div className="mx-auto w-full max-w-[240px]">
            <BlochSphere vector={blochs[i]} trail={blochs.slice(Math.max(0, i - 45), i + 1)} size={240} animated={false} />
          </div>
          <div className="space-y-3">
            <div className="rounded-xl bg-paper p-3 text-center font-mono text-base text-leaf-800 ring-1 ring-leaf-200">
              ({formatComplex(s[0], 2)})|0⟩ + ({formatComplex(s[1], 2)})|1⟩
            </div>
            <ProbBar p0={abs2(s[0])} />
          </div>
        </div>
      );
    },
    [frames, blochs],
  );
  return <Animator title="The qubit in motion" frameCount={frames.length} render={render} chapters={chapters} />;
}

/* ------------------------------ Lesson 2 ------------------------------ */

const SEQUENCES: { key: string; label: string; gates: FixedSingleGate[]; note: string }[] = [
  { key: 'hzh', label: 'H · Z · H', gates: ['H', 'Z', 'H'], note: 'Three rotations that together act like X.' },
  { key: 'ht', label: 'H · T · T · T · T', gates: ['H', 'T', 'T', 'T', 'T'], note: 'Four 45° turns about z add up to Z.' },
  { key: 'xy', label: 'X · Y', gates: ['X', 'Y'], note: 'Two half-turns about different axes.' },
];

export function GateAnimation() {
  const [seqKey, setSeqKey] = useState('hzh');
  const seq = SEQUENCES.find((s) => s.key === seqKey)!;
  const per = 30;
  const frames = useMemo(() => gateSequenceFrames(seq.gates, per), [seq]);
  const blochs = useMemo(() => frames.map((f) => blochFromState(f.state)), [frames]);
  const chapters: Chapter[] = seq.gates.map((g, gi) => ({
    at: gi * per + 1,
    label: g,
    caption: `${g}: rotate ${((GATE_ROTATIONS[g].angle * 180) / Math.PI).toFixed(0)}° about the ${GATE_ROTATIONS[g].axisLabel} axis.`,
  }));
  const render = useCallback(
    (i: number) => {
      const g = frames[i].gate;
      const gateStart = Math.max(0, g * per);
      const s = frames[i].state;
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,240px)_1fr]">
          <div className="mx-auto w-full max-w-[240px]">
            <BlochSphere vector={blochs[i]} trail={blochs.slice(gateStart, i + 1)} size={240} animated={false} />
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5 font-mono">
              <span className="text-sm text-stone-500">|0⟩</span>
              {seq.gates.map((gate, k) => (
                <span key={k} className={`rounded-md px-2 py-1 text-sm font-semibold ${k === g ? 'bg-leaf-200 text-leaf-800 border-[1.5px] border-leaf-800' : k < g ? 'bg-leaf-100 text-leaf-800' : 'bg-paper text-stone-400 ring-1 ring-stone-200'}`}>
                  {gate}
                </span>
              ))}
            </div>
            {g >= 0 && <MatrixView label={seq.gates[g]} rows={FIXED_GATES[seq.gates[g]].map((r) => r.map((z) => formatComplex(z, 2)))} />}
            <div className="font-mono text-sm text-leaf-800">
              ({formatComplex(s[0], 2)})|0⟩ + ({formatComplex(s[1], 2)})|1⟩
            </div>
          </div>
        </div>
      );
    },
    [frames, blochs, seq],
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Gate sequence" value={seqKey} onChange={setSeqKey} options={SEQUENCES.map((s) => ({ value: s.key, label: s.label }))} />
        <span className="text-sm text-stone-600">{seq.note}</span>
      </div>
      <Animator title="Gates as rotations" frameCount={frames.length} render={render} chapters={chapters} resetKey={seqKey} />
    </div>
  );
}

/* ------------------------- Shot stream (3 and 9) ------------------------- */

/** Frames 0..20 add one shot each; after that each frame adds `fast` shots. */
const shotsAt = (frame: number, fast: number) => (frame <= 20 ? frame : 20 + (frame - 20) * fast);

function useShotStream(state: StateVector, total: number, seed: number) {
  // Each outcome is drawn from the engine's Born-rule probabilities.
  return useMemo(() => {
    const probs = probabilities(state);
    return Array.from({ length: total }, () => sampleIndex(probs));
  }, [state, total, seed]);
}

export function MeasurementAnimation() {
  const [seed, setSeed] = useState(0);
  const state = useMemo(() => stateFromAngles((2 * Math.PI) / 3, 0), []); // P(0) = 25%
  const total = 500;
  const fast = 8;
  const outcomes = useShotStream(state, total, seed);
  const frameCount = 21 + Math.ceil((total - 20) / fast);
  const probs = probabilities(state);
  const chapters: Chapter[] = [
    { at: 0, label: 'One shot at a time', caption: 'Each shot prepares a fresh qubit (dashed) and measures it. It collapses to a pole: 0 or 1, at random.' },
    { at: 21, label: 'Many shots', caption: 'Speeding up: the observed frequency (orange line) wobbles, then settles on the Born-rule probability of 75% for 1.' },
  ];
  const render = useCallback(
    (f: number) => {
      const k = Math.min(total, shotsAt(f, fast));
      const counts = [0, 0];
      const running: number[] = [];
      for (let i = 0; i < k; i++) {
        counts[outcomes[i]]++;
        running.push(counts[1] / (i + 1));
      }
      const lastOutcome = k > 0 ? outcomes[k - 1] : null;
      const vec = lastOutcome === null ? blochFromState(state) : { x: 0, y: 0, z: lastOutcome === 0 ? 1 : -1 };
      const W = 260;
      const H = 80;
      const path = running.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, total - 1)) * W},${H - v * H}`).join('');
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,200px)_1fr_1fr]">
          <div className="mx-auto w-full max-w-[200px] text-center">
            <BlochSphere vector={vec} ghost={blochFromState(state)} size={200} animated={false} />
            <div className="font-mono text-xs text-stone-600">{lastOutcome === null ? 'prepared, not measured' : `shot ${k}: measured ${lastOutcome}`}</div>
          </div>
          <Histogram labels={['0', '1']} counts={counts} ideal={probs} height={110} />
          <div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Running frequency of 1: ${k ? pct(counts[1] / k) : 'none yet'}`}>
              <rect width={W} height={H} fill="var(--chart-bg)" />
              <line x1={0} x2={W} y1={H - probs[1] * H} y2={H - probs[1] * H} stroke="var(--svg-ink)" strokeDasharray="4 3" />
              <path d={path} fill="none" stroke="var(--q2)" strokeWidth={2} />
            </svg>
            <div className="mt-1 font-mono text-[11px] text-stone-500">Frequency of 1 after each shot (dashed: 75%)</div>
          </div>
        </div>
      );
    },
    [outcomes, probs, state],
  );
  return (
    <div className="space-y-2">
      <Animator title="Measurement in motion" frameCount={frameCount} render={render} chapters={chapters} fps={8} resetKey={seed} />
      <button type="button" className="text-sm text-leaf-800 underline-offset-2 hover:underline" onClick={() => setSeed((s) => s + 1)}>
        Draw a new random sequence of shots
      </button>
    </div>
  );
}

/** Lesson 9: watch verification shots of the learner's own circuit stream in. */
export function VerificationAnimation({ ops }: { ops: Operation[] }) {
  const state = useMemo(() => runCircuit(ops, 2), [ops]);
  const total = 300;
  const fast = 8;
  const outcomes = useShotStream(state, total, ops.length);
  const frameCount = 21 + Math.ceil((total - 20) / fast);
  const chapters: Chapter[] = [
    { at: 0, label: 'Shot by shot', caption: 'Each shot measures both qubits of your circuit. For a Bell state they must always agree (or always disagree).' },
    { at: 21, label: 'Build the evidence', caption: 'Hundreds of shots: a Bell state shows two outcomes, about 50/50, and never the other two.' },
  ];
  const render = useCallback(
    (f: number) => {
      const k = Math.min(total, shotsAt(f, fast));
      const counts = [0, 0, 0, 0];
      for (let i = 0; i < k; i++) counts[outcomes[i]]++;
      const corr = counts[0] + counts[3];
      const anti = counts[1] + counts[2];
      const last = k ? basisLabel(outcomes[k - 1], 2) : '––';
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
          <div className="text-center">
            <div className="font-mono text-[11px] uppercase tracking-widest text-stone-500">Latest shot</div>
            <div className="mt-1 flex justify-center gap-1">
              {last.split('').map((b, i) => (
                <span key={i} className={`flex h-12 w-10 items-center justify-center rounded-lg font-mono text-2xl font-bold ${b === '1' ? 'bg-orange-400 text-white' : b === '0' ? 'bg-leaf-200 text-leaf-800 border-[1.5px] border-leaf-800' : 'bg-stone-200 text-stone-400'}`}>
                  {b}
                </span>
              ))}
            </div>
            <div className="mt-2 font-mono text-xs text-stone-600">
              agree {corr} · disagree {anti}
            </div>
          </div>
          <Histogram labels={['00', '01', '10', '11']} counts={counts} ideal={probabilities(state)} height={100} />
        </div>
      );
    },
    [outcomes, state],
  );
  return <Animator title="Verification in motion" frameCount={frameCount} render={render} chapters={chapters} fps={8} resetKey={JSON.stringify(ops)} autoPlay={false} />;
}

/* ------------------------------ Lesson 4 ------------------------------ */

export function TensorAnimation() {
  const frames = useMemo(() => twoQubitBuildFrames((2 * Math.PI) / 3, Math.PI / 3, 40), []);
  const first = (p: string) => frames.findIndex((f) => f.phase === p);
  const chapters: Chapter[] = [
    { at: 0, label: 'Rotate q0', caption: 'q0 turns from |0⟩ toward |1⟩. Each grid cell is the product (q0 amplitude) × (q1 amplitude): only the left column fills.' },
    { at: first('q1'), label: 'Rotate q1', caption: 'Now q1 turns too. Every cell is still a product of the two edge amplitudes: a product state.' },
    { at: first('cnot'), label: 'CNOT', caption: 'CNOT acts only on the bottom row (q0 = 1), swapping its cells. The grid stops being a product: entanglement grows.' },
  ];
  const render = useCallback(
    (i: number) => {
      const s = frames[i].state;
      const fac = factorTwoQubit(s, 1e-6);
      const C = concurrence(s);
      const cell = (k: number) => {
        const m = Math.sqrt(abs2(s[k]));
        return (
          <div key={k} className="relative flex h-24 items-center justify-center rounded-xl bg-paper ring-1 ring-stone-200">
            <div className="rounded-full bg-leaf-500/80" style={{ width: `${m * 80}px`, height: `${m * 80}px` }} aria-hidden="true" />
            <div className="absolute bottom-1 left-0 right-0 text-center font-mono text-[11px] text-stone-600">
              |{basisLabel(k, 2)}⟩ {formatComplex(s[k], 2)}
            </div>
          </div>
        );
      };
      return (
        <div className="grid items-start gap-5 sm:grid-cols-[1fr_minmax(0,220px)]">
          <div className="grid grid-cols-[3.5rem_1fr_1fr] gap-2">
            <div />
            {[0, 1].map((b) => (
              <div key={b} className="text-center font-mono text-xs text-stone-500">
                q1 = {b}
                <div className="text-leaf-800">{fac ? formatComplex(fac[1][b], 2) : '?'}</div>
              </div>
            ))}
            {[0, 1].map((a) => (
              <div key={a} className="contents">
                <div className="flex flex-col justify-center font-mono text-xs text-stone-500">
                  q0 = {a}
                  <span className="text-leaf-800">{fac ? formatComplex(fac[0][a], 2) : '?'}</span>
                </div>
                {cell(a * 2)}
                {cell(a * 2 + 1)}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <Readout label="Factors into q0 ⊗ q1?" value={fac ? 'Yes: product state' : 'No: entangled'} />
            <Meter label="Entanglement (concurrence)" value={C} color="var(--q2)" />
          </div>
        </div>
      );
    },
    [frames],
  );
  return <Animator title="Tensor product and CNOT in motion" frameCount={frames.length} render={render} chapters={chapters} />;
}

/* ------------------------------ Lesson 5 ------------------------------ */

export function EntanglementAnimation() {
  const [run, setRun] = useState(0);
  // The measurement outcome is sampled by the engine from the Bell state (50/50).
  const outcome = useMemo(() => {
    const bell = twoQubitBuildFrames(Math.PI / 2, 0, 2).at(-1)!.state;
    return measureQubit(bell, 0, 2).outcome;
  }, [run]);
  const frames = useMemo(() => bellCollapseFrames(outcome, 40, 45), [outcome]);
  const first = (p: string) => frames.findIndex((f) => f.phase === p);
  const chapters: Chapter[] = [
    { at: 0, label: 'H on q0', caption: 'q0 goes into superposition. Both qubits still have their own Bloch vector of length 1.' },
    { at: first('cnot'), label: 'CNOT', caption: 'As CNOT acts, both small arrows shrink toward the centre: the information moves out of the individual qubits and into their correlation.' },
    { at: first('measure'), label: 'Measure q0', caption: `Measuring q0 gives ${outcome}. Instantly q1's arrow jumps to the same pole: the pair is now |${outcome}${outcome}⟩.` },
  ];
  const measuredAt = first('measure') + 15;
  const render = useCallback(
    (i: number) => {
      const s = frames[i].state;
      const b0 = reducedBloch(s, 0, 2);
      const b1 = reducedBloch(s, 1, 2);
      const measured = i >= measuredAt;
      return (
        <div className="grid items-center gap-4 lg:grid-cols-[auto_1fr]">
          <div className="flex justify-center gap-3">
            {[b0, b1].map((b, q) => (
              <div key={q} className="w-[150px] text-center">
                <BlochSphere vector={b} size={150} animated={false} color={q === 1 ? 'var(--q2)' : 'var(--q1)'} />
                <div className="font-mono text-xs text-stone-600">
                  q{q} alone · |r| {num(vectorLength(b), 2)}
                </div>
                {measured && q === 0 && <div className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800">MEASURED {outcome}</div>}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <AmplitudeBars state={s} height={90} />
            <Meter label="Entanglement (concurrence)" value={concurrence(s)} color="var(--q2)" />
          </div>
        </div>
      );
    },
    [frames, measuredAt, outcome],
  );
  return (
    <div className="space-y-2">
      <Animator title="Entanglement in motion" frameCount={frames.length} render={render} chapters={chapters} resetKey={run} />
      <button type="button" className="text-sm text-leaf-800 underline-offset-2 hover:underline" onClick={() => setRun((r) => r + 1)}>
        Run again with a new random measurement
      </button>
    </div>
  );
}

/* --------------------------- Lessons 6 and 7 --------------------------- */

/** Play a circuit gate by gate: the column lights up and the amplitudes update. */
export function CircuitPlayback({ ops, numQubits, title, autoPlay = true }: { ops: Operation[]; numQubits: number; title: string; autoPlay?: boolean }) {
  const states = useMemo(() => runCircuitSteps(ops, numQubits), [ops, numQubits]);
  const chapters: Chapter[] = states.map((_, k) => ({
    at: k,
    label: k === 0 ? 'start' : operationLabel(ops[k - 1]),
    caption: k === 0 ? `All qubits start in |0⟩.` : `Gate ${k}: ${operationLabel(ops[k - 1])}. The bars show the new amplitudes.`,
  }));
  const render = useCallback(
    (i: number) => (
      <div className="space-y-3">
        <CircuitEditor numQubits={numQubits} ops={ops} activeStep={i} />
        <AmplitudeBars state={states[i]} height={100} />
      </div>
    ),
    [ops, numQubits, states],
  );
  return <Animator title={title} frameCount={states.length} render={render} chapters={ops.length <= 8 ? chapters : []} fps={0.8} resetKey={JSON.stringify(ops) + numQubits} autoPlay={autoPlay} />;
}

export function GroverAnimation() {
  const n = 3;
  const marked = 5;
  const iters = 4;
  const frames = useMemo(() => {
    const it = groverIterationStates(n, marked, iters);
    const out: { state: StateVector; label: string }[] = [{ state: it[0], label: 'Uniform superposition' }];
    for (let k = 0; k < iters; k++) {
      out.push({ state: runCircuit(groverOracle(n, marked), n, it[k]), label: `Iteration ${k + 1}: oracle flips the sign of |101⟩` });
      out.push({ state: it[k + 1], label: `Iteration ${k + 1}: diffuser reflects every bar about the mean` });
    }
    return out;
  }, []);
  const chapters: Chapter[] = [
    { at: 0, label: 'Start', caption: 'All 8 items start with the same amplitude (12.5% each). We are searching for 101.' },
    { at: 1, label: 'Round 1', caption: 'The oracle flips 101 below zero, which drags the mean (dashed) down. The diffuser flips every bar around the mean, so 101 shoots up.' },
    { at: 3, label: 'Round 2', caption: 'A second round brings 101 to about 95%. This is the optimum for 8 items.' },
    { at: 5, label: 'Overshoot', caption: 'Keep going and the amplitude rotates past the target: success falls again.' },
  ];
  const render = useCallback(
    (i: number) => (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-stone-600">{frames[i].label}</span>
          <span className="rounded-full bg-leaf-400 px-2.5 py-0.5 font-mono text-xs text-white">P(101) = {pct(probabilities(frames[i].state)[marked])}</span>
        </div>
        <AmplitudeBars state={frames[i].state} mode="signed" showMean highlight={[marked]} height={150} />
      </div>
    ),
    [frames],
  );
  return <Animator title="Grover amplification in motion" frameCount={frames.length} render={render} chapters={chapters} fps={0.7} />;
}

/* ------------------------------ Lesson 8 ------------------------------ */

const NOISE_START: Record<NoiseType, { theta: number; phi: number; label: string }> = {
  depolarizing: { theta: Math.PI / 3, phi: Math.PI / 4, label: 'a general state' },
  dephasing: { theta: Math.PI / 2, phi: 0, label: '|+⟩' },
  'amplitude-damping': { theta: Math.PI, phi: 0, label: '|1⟩' },
};

const NOISE_CAPTION: Record<NoiseType, string> = {
  depolarizing: 'Depolarizing noise shrinks the arrow evenly toward the centre: the qubit drifts toward a fully random state.',
  dephasing: 'Dephasing squeezes the arrow onto the z-axis: the phase is lost, but P(0) and P(1) are untouched.',
  'amplitude-damping': 'Amplitude damping is energy loss: the arrow slides up toward |0⟩, like an excited atom decaying.',
};

export function NoiseAnimation() {
  const [type, setType] = useState<NoiseType>('dephasing');
  const start = NOISE_START[type];
  const frames = useMemo(() => noiseFrames(start.theta, start.phi, type, 0.04, 90), [type, start]);
  const blochs = useMemo(() => frames.map(densityBloch), [frames]);
  const purities = useMemo(() => frames.map(purity), [frames]);
  const chapters: Chapter[] = [{ at: 0, label: NOISE_LABELS[type], caption: `Starting from ${start.label}. ${NOISE_CAPTION[type]}` }];
  const render = useCallback(
    (i: number) => {
      const W = 240;
      const H = 70;
      const path = purities
        .slice(0, i + 1)
        .map((p, k) => `${k ? 'L' : 'M'}${(k / (frames.length - 1)) * W},${H - (p - 0.5) * 2 * H}`)
        .join('');
      const [p0] = densityProbabilities(frames[i]);
      return (
        <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,240px)_1fr]">
          <div className="mx-auto w-full max-w-[240px]">
            <BlochSphere vector={blochs[i]} ghost={blochs[0]} trail={blochs.slice(0, i + 1)} size={240} animated={false} color="var(--q2-dark)" />
          </div>
          <div className="space-y-3">
            <div className="font-mono text-xs uppercase tracking-wider text-stone-500">Time step {i} / {frames.length - 1}</div>
            <Meter label="Bloch vector length |r|" value={vectorLength(blochs[i])} color="var(--q2-dark)" />
            <ProbBar p0={p0} />
            <div>
              <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-xs" role="img" aria-label={`Purity ${num(purities[i], 2)}`}>
                <rect width={W} height={H} fill="var(--chart-bg)" />
                <path d={path} fill="none" stroke="var(--q2-dark)" strokeWidth={2} />
              </svg>
              <div className="font-mono text-[11px] text-stone-500">Purity Tr(ρ²) over time: 1 = pure, 0.5 = fully random</div>
            </div>
          </div>
        </div>
      );
    },
    [frames, blochs, purities],
  );
  return (
    <div className="space-y-3">
      <Segmented label="Noise type" value={type} onChange={setType} options={(Object.keys(NOISE_LABELS) as NoiseType[]).map((t) => ({ value: t, label: NOISE_LABELS[t] }))} />
      <Animator title="Decoherence in motion" frameCount={frames.length} render={render} chapters={chapters} fps={15} resetKey={type} />
    </div>
  );
}
