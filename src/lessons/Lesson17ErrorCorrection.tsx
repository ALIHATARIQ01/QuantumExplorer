import { useMemo, useState } from 'react';
import {
  blochFromState,
  ccx,
  cnot,
  type CodeKind,
  encodeOps,
  logicalErrorRate,
  type Operation,
  probabilityOfOne,
  runRepetitionCode,
  simulateLogicalErrorRate,
  single,
  stateFromAngles,
  syndromeOps,
  tensor,
  zeroState,
} from '../engine';
import { BlochSphere, Button, CircuitEditor, CircuitMovie, LessonLayout, Readout, Segmented, Slider, type QuizQuestion, type TourStep, Panes } from '../components';
import { num, pct, stateToKet } from '../lib/format';

const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;
type ErrorChoice = 'none' | 'q0' | 'q1' | 'q2' | 'q0+q1';
const ERRORS: Record<ErrorChoice, number[]> = { none: [], q0: [0], q1: [1], q2: [2], 'q0+q1': [0, 1] };

/**
 * The whole code as one unitary circuit, for the animation: encode, error,
 * syndrome to ancillas, then Toffoli-based correction controlled by the
 * ancillas (measurement deferred), then decode.
 */
function fullCodeOps(kind: CodeKind, err: number[]): Operation[] {
  const e = err.map((q) => single(kind === 'bit' ? 'X' : 'Z', q));
  const fix: Operation[] = [single('X', 4), ccx(3, 4, 0), single('X', 4), ccx(3, 4, 1), single('X', 3), ccx(3, 4, 2), single('X', 3)];
  return [...encodeOps(kind), ...e, ...syndromeOps(kind), ...fix, cnot(0, 2), cnot(0, 1)];
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'The syndrome measurement reads 11. Which qubit had the bit flip?',
    options: ['q0', 'q1', 'q2', 'None'],
    answer: 1,
    explanation: 'Ancilla q3 checks q0 ⊕ q1 and q4 checks q1 ⊕ q2. Both parities are odd only if the shared qubit q1 flipped.',
  },
  {
    prompt: 'Why does measuring the syndrome not destroy the encoded superposition α|000⟩ + β|111⟩?',
    options: ['It does destroy it', 'It only measures parities, which are the same for both branches, so it reveals the error but nothing about α and β', 'Because the ancillas are classical', 'It is measured very gently'],
    answer: 1,
    explanation: 'Both |000⟩ and |111⟩ (and their single-flip versions) share the same parities, so the measurement cannot tell α from β and leaves the superposition intact.',
  },
  {
    prompt: 'Each qubit flips with probability p = 0.1. What is the logical error rate of the 3-qubit code?',
    options: ['0.1', 'About 0.028', '0.3', '0'],
    answer: 1,
    explanation: 'The code fails only if 2 or 3 qubits flip: 3p² − 2p³ = 0.03 − 0.002 = 0.028, much better than 0.1.',
  },
];

export default function Lesson17() {
  const [kind, setKind] = useState<CodeKind>('bit');
  const [err, setErr] = useState<ErrorChoice>('q1');
  const [theta, setTheta] = useState(Math.PI / 3);
  const [phi, setPhi] = useState(Math.PI / 4);
  const [step, setStep] = useState(6);
  const [p, setP] = useState(0.1);
  const [mc, setMc] = useState<{ p: number; sim: number }[]>([]);
  const [own, setOwn] = useState(false);
  const [seen, setSeen] = useState<{ single: boolean; double: boolean }>({ single: false, double: false });

  const psi = useMemo(() => stateFromAngles(theta, phi), [theta, phi]);
  const result = useMemo(() => runRepetitionCode([psi[0].re, psi[0].im], [psi[1].re, psi[1].im], kind, ERRORS[err]), [psi, kind, err]);
  const shownStep = Math.min(step, result.steps.length - 1);
  const state = result.steps[shownStep].state;
  const done = shownStep === result.steps.length - 1;
  const circuit: Operation[] = useMemo(() => [...encodeOps(kind), ...ERRORS[err].map((q) => single(kind === 'bit' ? 'X' : 'Z', q)), ...syndromeOps(kind)], [kind, err]);

  const finish = () => {
    setOwn(true);
    setStep(result.steps.length - 1);
    if (ERRORS[err].length === 1 && result.fidelity > 0.999) setSeen((s) => ({ ...s, single: true }));
    if (ERRORS[err].length === 2 && result.fidelity < 0.5) setSeen((s) => ({ ...s, double: true }));
  };
  const config = (k: CodeKind, e: ErrorChoice, s: number) => {
    setOwn(false);
    setKind(k);
    setErr(e);
    setStep(s);
  };
  const tour: TourStep[] = [
    { title: 'Spread one qubit over three', body: 'Two CNOTs turn α|0⟩ + β|1⟩ into α|000⟩ + β|111⟩. This is not copying: the three qubits are entangled.', run: () => config('bit', 'none', 1) },
    { title: 'An error strikes q1', body: 'An X on q1 makes α|010⟩ + β|101⟩. The state is now outside the "code space".', run: () => config('bit', 'q1', 2) },
    { title: 'Measure the parities', body: 'Ancillas copy the parities q0⊕q1 and q1⊕q2. Measuring them gives 11: q1 flipped. Nothing about α or β is revealed.', run: () => config('bit', 'q1', 4) },
    { title: 'Fix and decode', body: 'An X on q1 undoes the error and decoding returns ψ to q0 with fidelity 1.', run: () => config('bit', 'q1', 6) },
    { title: 'Two errors beat the code', tag: 'problem' as const, note: 'Larger codes (like the surface code) tolerate more errors by using many more qubits.', body: 'With flips on q0 and q1 the syndrome points at q2, the "fix" makes things worse, and the logical qubit is flipped.', run: () => config('bit', 'q0+q1', 6) },
  ];
  const goals = [
    { text: 'Pick your own state and a single error, run the code to the end, and recover fidelity 1.', done: seen.single },
    { text: 'Show the code failing: inject two errors and run it to the end.', done: seen.double },
    { text: 'Switch to the phase-flip code and recover from a Z error.', done: own && kind === 'phase' && ERRORS[err].length === 1 && done && result.fidelity > 0.999 },
  ];
  const curve = Array.from({ length: 51 }, (_, i) => i / 100);
  const W = 260;
  const H = 120;
  return (
    <LessonLayout
      id={17}
      formula={{ expr: 'α|0⟩ + β|1⟩ → α|000⟩ + β|111⟩,   p_L = 3p² − 2p³', caption: 'Syndrome (q0⊕q1, q1⊕q2): 10 → fix q0, 11 → fix q1, 01 → fix q2. The code helps whenever p < ½.' }}
      misconception={{ myth: 'Error correction copies the qubit three times so a majority vote can be taken.', fact: 'Qubits cannot be copied. The code entangles three qubits and measures only parities, which reveal the error without ever looking at α and β.' }}
      metrics={[
        { label: 'Code', value: kind === 'bit' ? 'Bit-flip' : 'Phase-flip' },
        { label: 'Error', value: err },
        { label: 'Syndrome', value: shownStep >= 4 ? result.syndrome.join('') : '—' },
        { label: 'Fix', value: shownStep >= 5 ? (result.corrected === null ? 'none' : `X on q${result.corrected}`) : '—' },
        { label: 'Fidelity', value: done ? num(result.fidelity, 3) : '—', accent: true },
      ]}
      learn={['Redundancy without copying', 'Parity checks find the error', 'Correction without measuring the data', 'When the code fails: two errors']}
      explanation={
        <p>
          Noise flips qubits, so we protect one "logical" qubit by spreading it over three. Two CNOTs entangle it into α|000⟩ + β|111⟩. To find an error
          we never measure the data; extra ancilla qubits record two parities, and measuring them (the syndrome) points to the flipped qubit, which we
          flip back. One error is always fixed; two errors fool the code. Wrapping the code in H gates protects against phase flips instead.
        </p>
      }
      tryThis={[
        'Choose an error on q0, q1 or q2 and step through: the syndrome points to the right qubit each time.',
        'In the "Error rates" view, move p: below 50% the protected qubit (3p² − 2p³) beats a bare qubit (p).',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={
        <CircuitMovie
          ops={fullCodeOps(kind, ERRORS[err])}
          numQubits={5}
          initial={tensor(psi, zeroState(4))}
          title="Error correction in motion (corrections by Toffoli gates)"
          perGate={8}
          barHeight={70}
          side={(s) => (
            <div className="text-center">
              <BlochSphere vector={blochFromState(psi)} size={110} animated={false} label="Input state" />
              <div className="font-mono text-[11px] text-stone-600">
                ancillas: P(q3=1) {pct(probabilityOfOne(s, 3, 5), 0)}, P(q4=1) {pct(probabilityOfOne(s, 4, 5), 0)}
              </div>
            </div>
          )}
        />
      }
    >
      <Panes
        label="Experiment views"
        panes={[
          {
            label: 'Run the code',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented label="Code" value={kind} onChange={(k) => { setOwn(true); setKind(k); }} options={[{ value: 'bit', label: 'Bit-flip (X errors)' }, { value: 'phase', label: 'Phase-flip (Z errors)' }]} />
                  <Segmented label="Error" value={err} onChange={(e) => { setOwn(true); setErr(e); }} options={(Object.keys(ERRORS) as ErrorChoice[]).map((e) => ({ value: e, label: e }))} />
                </div>
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Slider label="Data state θ" value={theta} min={0} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setTheta(v); }} format={deg} />
                  <Slider label="φ" value={phi} min={-Math.PI} max={Math.PI} step={0.01} onChange={(v) => { setOwn(true); setPhi(v); }} format={deg} />
                </div>
                <CircuitEditor numQubits={5} ops={circuit} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button className="!py-1 text-xs" onClick={() => setStep(Math.max(0, shownStep - 1))} disabled={shownStep === 0}>◀ Back</Button>
                  <Button className="!py-1 text-xs" onClick={() => { setOwn(true); setStep(shownStep + 1); }} disabled={done}>Step ▶</Button>
                  <Button variant="primary" className="!py-1 text-xs" onClick={finish}>Run to the end</Button>
                  <span className="text-[12.5px] text-stone-700" aria-live="polite">{result.steps[shownStep].label}</span>
                </div>
                <p className="truncate font-mono text-[11.5px] text-leaf-800" title={stateToKet(state)}>{stateToKet(state)}</p>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-[110px] text-center">
                    <BlochSphere vector={result.input} size={110} animated={false} label="Input" />
                    <div className="text-[11px] text-stone-500">input ψ</div>
                  </div>
                  <div className="w-[110px] text-center">
                    <BlochSphere vector={done ? result.output : { x: 0, y: 0, z: 0 }} ghost={result.input} size={110} animated={false} color="var(--q2)" label="Recovered" />
                    <div className="text-[11px] text-stone-500">{done ? 'recovered on q0' : 'run to the end'}</div>
                  </div>
                  <Readout label="Fidelity" value={done ? num(result.fidelity, 4) : '—'} />
                </div>
              </div>
            ),
          },
          {
            label: 'Error rates',
            content: (
              <div className="space-y-3">
                <Slider label="Physical error probability p (per qubit)" value={p} min={0} max={0.5} step={0.01} onChange={setP} format={(v) => v.toFixed(2)} />
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" onClick={() => { setOwn(true); setMc((m) => [...m, { p, sim: simulateLogicalErrorRate(p, 400, kind) }]); }}>
                    Simulate 400 runs at p = {p.toFixed(2)}
                  </Button>
                  <Button variant="ghost" onClick={() => setMc([])}>Clear</Button>
                </div>
                <div className="grid gap-4 md:grid-cols-[1fr_minmax(0,220px)]">
                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Logical versus physical error rate">
                    <rect width={W} height={H} fill="var(--chart-bg)" />
                    <path d={curve.map((x, i) => `${i ? 'L' : 'M'}${(x / 0.5) * W},${H - (x / 0.5) * H}`).join('')} stroke="var(--svg-muted)" strokeDasharray="4 3" fill="none" />
                    <path d={curve.map((x, i) => `${i ? 'L' : 'M'}${(x / 0.5) * W},${H - (logicalErrorRate(x) / 0.5) * H}`).join('')} stroke="var(--q1)" strokeWidth={2} fill="none" />
                    {mc.map((m, i) => (
                      <circle key={i} cx={(m.p / 0.5) * W} cy={H - (m.sim / 0.5) * H} r={4} fill="var(--q2)" />
                    ))}
                    <line x1={(p / 0.5) * W} x2={(p / 0.5) * W} y1={0} y2={H} stroke="var(--warn)" />
                  </svg>
                  <div className="space-y-2">
                    <Readout label="Bare qubit fails" value={pct(p, 1)} />
                    <Readout label="Code fails (theory)" value={pct(logicalErrorRate(p), 1)} />
                    <Readout label="Code fails (simulated)" value={mc.length ? pct(mc[mc.length - 1].sim, 1) : '—'} />
                  </div>
                </div>
                <p className="text-[11px] text-stone-500">Dashed: unprotected qubit (p). Blue: 3p² − 2p³. Orange dots: full engine runs with random errors on every qubit.</p>
              </div>
            ),
          },
        ]}
      />
    </LessonLayout>
  );
}
