import {
  applySingleQubitGate,
  blochFromState,
  CNOT_MATRIX,
  CZ_MATRIX,
  FIXED_GATES,
  type FixedSingleGate,
  formatComplex,
  GATE_INFO,
  GATE_ROTATIONS,
  runCircuit,
  single,
  stateFromAngles,
  SWAP_MATRIX,
  zeroState,
  type Operation,
  type Matrix4,
} from '../engine';
import { BlochSphere, MatrixView } from '../components';
import { stateToKet } from '../lib/format';

const ONE_QUBIT: FixedSingleGate[] = ['X', 'Y', 'Z', 'H', 'S', 'T'];
// A reference state off every axis, so each gate's rotation is visible.
const REF = stateFromAngles(Math.PI / 3, Math.PI / 4);

const TWO_QUBIT: { name: 'CNOT' | 'CZ' | 'SWAP'; m: Matrix4; ops: Operation[] }[] = [
  { name: 'CNOT', m: CNOT_MATRIX, ops: [single('H', 0), { kind: 'cnot', control: 0, target: 1 }] },
  { name: 'CZ', m: CZ_MATRIX, ops: [single('H', 0), single('H', 1), { kind: 'cz', control: 0, target: 1 }] },
  { name: 'SWAP', m: SWAP_MATRIX, ops: [single('X', 0), { kind: 'swap', a: 0, b: 1 }] },
];

/** Gate reference card. Every matrix, ket and sphere is produced by the engine. */
export function Cheatsheet() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <p className="text-[12px] text-stone-600">Reference</p>
        <h1 className="text-3xl font-extrabold text-ink">Gate cheatsheet</h1>
        <p className="mt-1 text-[13px] text-stone-600">Every gate in the course: its matrix, what it does to |0⟩, and how it moves a sample state (dashed) on the Bloch sphere.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ONE_QUBIT.map((g) => {
          const after = applySingleQubitGate(REF, FIXED_GATES[g], 0, 1);
          const r = GATE_ROTATIONS[g];
          return (
            <section key={g} className="paper p-4" aria-label={`${g} gate`}>
              <div className="flex items-center justify-between">
                <span className="ink-btn px-2.5 py-0.5 text-lg font-extrabold">{g}</span>
                <span className="pill">
                  {((r.angle * 180) / Math.PI).toFixed(0)}° about {r.axisLabel}
                </span>
              </div>
              <p className="mt-2 text-[12.5px] text-stone-700">{GATE_INFO[g]}</p>
              <div className="mt-2 flex items-center gap-3">
                <MatrixView rows={FIXED_GATES[g].map((row) => row.map((z) => formatComplex(z, 2)))} />
                <div className="w-[150px] flex-none">
                  <BlochSphere vector={blochFromState(after)} ghost={blochFromState(REF)} size={150} animated={false} label={`${g} applied to a sample state`} />
                </div>
              </div>
              <p className="mt-2 font-mono text-[12px] text-stone-700">
                {g}|0⟩ = {stateToKet(applySingleQubitGate(zeroState(1), FIXED_GATES[g], 0, 1))}
              </p>
            </section>
          );
        })}
      </div>
      <h2 className="label !text-ink !text-[12px]">Two-qubit gates</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {TWO_QUBIT.map(({ name, m, ops }) => (
          <section key={name} className="paper p-4" aria-label={`${name} gate`}>
            <span className="ink-btn px-2.5 py-0.5 text-lg font-extrabold">{name}</span>
            <p className="mt-2 text-[12.5px] text-stone-700">{GATE_INFO[name]}</p>
            <div className="mt-2">
              <MatrixView rows={m.map((row) => row.map((z) => formatComplex(z, 0)))} />
            </div>
            <p className="mt-2 font-mono text-[12px] text-stone-700">
              Example: {stateToKet(runCircuit(ops.slice(0, -1), 2))} → {stateToKet(runCircuit(ops, 2))}
            </p>
          </section>
        ))}
      </div>
    </div>
  );
}
