import { useCompact } from '../lib/useCompact';
import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { KeyboardEvent } from 'react';
import {
  CNOT_MATRIX,
  cpMatrix,
  CZ_MATRIX,
  formatAngle,
  formatComplex,
  GATE_INFO,
  operationLabel,
  runCircuitSteps,
  singleGateMatrix,
  SWAP_MATRIX,
  type GateName,
  type Operation,
  type SingleGateName,
} from '../engine';
import { stateToKet } from '../lib/format';
import { MatrixView } from './ui';
import { GateGlyph } from './GateGlyph';

export type PaletteGate = Exclude<GateName, 'Rx' | 'Ry' | 'Rz' | 'P' | 'QFT' | 'IQFT'>;

const DEFAULT_GATES: PaletteGate[] = ['H', 'X', 'Y', 'Z', 'S', 'T', 'CNOT', 'CZ', 'SWAP', 'CP', 'CCX'];
const TWO_QUBIT: PaletteGate[] = ['CNOT', 'CZ', 'SWAP', 'CP', 'CCX'];

interface CircuitEditorProps {
  numQubits: number;
  ops: Operation[];
  /** Omit for a read-only diagram. */
  onChange?: (ops: Operation[]) => void;
  gates?: PaletteGate[];
  /** Number of gates already executed; the last executed column is highlighted. */
  activeStep?: number;
  maxOps?: number;
  /** If given, the inspector offers "Jump to this step". */
  onJumpToStep?: (step: number) => void;
  /** Angles offered for CP (default π/2 only). */
  cpAngles?: number[];
}

const COL = 54;
const ROW = 54;
const LEFT = 58;

export function opInfo(op: Operation): string {
  switch (op.kind) {
    case 'single':
      return GATE_INFO[op.gate];
    case 'cnot':
      return GATE_INFO.CNOT;
    case 'cz':
      return GATE_INFO.CZ;
    case 'swap':
      return GATE_INFO.SWAP;
    case 'cp':
      return GATE_INFO.CP;
    case 'ccx':
      return GATE_INFO.CCX;
    case 'qft':
      return op.inverse ? GATE_INFO.IQFT : GATE_INFO.QFT;
    case 'mcz':
      return 'Multi-controlled Z.';
  }
}

/** Make an SVG <g> behave like a button for mouse and keyboard users. */
function buttonProps(label: string, onActivate: () => void, onDelete?: () => void) {
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    onClick: onActivate,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      } else if (onDelete && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        onDelete();
      }
    },
    style: { cursor: 'pointer' },
  } as const;
}

/**
 * Circuit editor: pick a gate from the palette, then click a wire to append it.
 * Two-qubit gates take two clicks (first qubit = control, second = target).
 * Click a placed gate to inspect it: its matrix and the engine's state just
 * before and just after it. Remove it from the inspector or with Delete.
 */
export function CircuitEditor({ numQubits, ops, onChange, gates = DEFAULT_GATES, activeStep, maxOps = 14, onJumpToStep, cpAngles = [Math.PI / 2] }: CircuitEditorProps) {
  const [cpTheta, setCpTheta] = useState(cpAngles[0]);
  const editable = Boolean(onChange);
  const [selected, setSelected] = useState<PaletteGate | null>(editable ? gates[0] : null);
  const [pending, setPending] = useState<number[]>([]);
  const [inspected, setInspected] = useState<number | null>(null);
  const states = useMemo(() => runCircuitSteps(ops, numQubits), [ops, numQubits]);
  const inspectedOp = inspected !== null && inspected < ops.length ? ops[inspected] : null;

  const compact = useCompact();
  const full = ops.length >= maxOps;
  const qubits = Array.from({ length: numQubits }, (_, q) => q);
  const cols = ops.length + (editable && !full ? 1 : 0);
  const width = LEFT + Math.max(cols, 1) * COL + 16;
  const height = numQubits * ROW + 8;
  const yOf = (q: number) => q * ROW + ROW / 2 + 4;
  const scale = (numQubits >= 5 ? 0.8 : 1) * (compact && numQubits >= 3 ? 0.8 : 1);
  const xOf = (col: number) => LEFT + col * COL + COL / 2;

  function choose(g: PaletteGate) {
    setSelected(g);
    setPending([]);
  }

  function clickWire(q: number) {
    if (!onChange || !selected || full) return;
    if (!TWO_QUBIT.includes(selected)) {
      onChange([...ops, { kind: 'single', gate: selected as SingleGateName, target: q }]);
      return;
    }
    if (pending.includes(q)) {
      setPending(pending.filter((x) => x !== q));
      return;
    }
    const picked = [...pending, q];
    const needed = selected === 'CCX' ? 3 : 2;
    if (picked.length < needed) {
      setPending(picked);
      return;
    }
    const [a, b, t] = picked;
    const op: Operation =
      selected === 'CNOT'
        ? { kind: 'cnot', control: a, target: b }
        : selected === 'CZ'
          ? { kind: 'cz', control: a, target: b }
          : selected === 'CP'
            ? { kind: 'cp', control: a, target: b, theta: cpTheta }
            : selected === 'CCX'
              ? { kind: 'ccx', c1: a, c2: b, target: t }
              : { kind: 'swap', a, b };
    onChange([...ops, op]);
    setPending([]);
  }

  function remove(index: number) {
    if (!onChange) return;
    onChange(ops.filter((_, i) => i !== index));
    setInspected(null);
  }

  function inspect(index: number) {
    setInspected((cur) => (cur === index ? null : index));
  }

  const hint = !editable
    ? null
    : full
      ? `Maximum of ${maxOps} gates reached. Remove a gate to add more.`
      : selected && TWO_QUBIT.includes(selected)
        ? pending.length === 0
          ? `${selected}: click the first qubit${selected === 'SWAP' || selected === 'CP' ? '' : ' (control)'}.`
          : selected === 'CCX' && pending.length === 1
            ? `CCX: click the second control (q${pending[0]} selected).`
            : `${selected}: now click the ${selected === 'SWAP' || selected === 'CP' ? 'second qubit' : 'target qubit'} (${pending.map((p) => `q${p}`).join(', ')} selected).`
        : `Click a wire's "+" slot to add ${selected ?? 'a gate'}. Click a placed gate to inspect or remove it.`;

  return (
    <div className="w-full">
      {editable && (
        <div className="mb-3 flex flex-wrap gap-1.5" role="toolbar" aria-label="Gate palette">
          {gates.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => choose(g)}
              aria-pressed={selected === g}
              title={GATE_INFO[g]}
              className={`min-w-[2.6rem] px-2.5 py-1 font-mono text-[13px] font-bold ${
                selected === g ? 'ink-btn leaf-btn' : 'ink-btn text-ink'
              }`}
            >
              {g}
            </button>
          ))}
          {selected === 'CP' && cpAngles.length > 1 && (
            <span className="flex items-center gap-1" role="radiogroup" aria-label="CP angle">
              {cpAngles.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={cpTheta === a} onClick={() => setCpTheta(a)} className={`rounded-md border-[1.5px] px-1.5 py-0.5 font-mono text-[11px] ${cpTheta === a ? 'border-leaf-800 bg-leaf-200 text-leaf-800' : 'border-line text-stone-600'}`}>
                  {formatAngle(a)}
                </button>
              ))}
            </span>
          )}
          {ops.length > 0 && (
            <button type="button" onClick={() => onChange?.([])} className="ml-auto rounded-lg border border-stone-300 bg-paper px-2.5 py-1.5 text-sm text-stone-600 hover:border-red-400 hover:text-red-600">
              Clear
            </button>
          )}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border-[1.5px] border-ink bg-[var(--surface)]">
        <svg width={Math.round(width * scale)} height={Math.round(height * scale)} viewBox={`0 0 ${width} ${height}`} className="block" role="group" aria-label={`Circuit with ${numQubits} qubits and ${ops.length} gates`}>
          {/* Step highlighting: executed columns tinted, the current one stronger. */}
          {activeStep !== undefined &&
            ops.map((_, i) =>
              i < activeStep ? (
                <rect key={i} x={LEFT + i * COL + 2} y={0} width={COL - 4} height={height} rx={6} fill={i === activeStep - 1 ? 'var(--q1-tint-2)' : 'var(--q1-tint)'} />
              ) : null,
            )}
          {qubits.map((q) => (
            <g key={q}>
              <text x={8} y={yOf(q)} dominantBaseline="middle" className="ket" fontSize={13} fill="var(--svg-text)">
                q{q} |0⟩
              </text>
              <line x1={LEFT - 4} x2={width - 8} y1={yOf(q)} y2={yOf(q)} stroke="var(--svg-wire)" strokeWidth={1.5} />
              {editable && !full && (
                <g {...buttonProps(`Add ${selected ?? 'gate'} on qubit ${q}`, () => clickWire(q))}>
                  <rect
                    x={xOf(ops.length) - 18}
                    y={yOf(q) - 18}
                    width={36}
                    height={36}
                    rx={8}
                    fill={pending.includes(q) ? 'var(--q1-tint)' : 'var(--surface)'}
                    stroke={pending.includes(q) ? 'var(--q1)' : 'var(--q1-soft)'}
                    strokeDasharray={pending.includes(q) ? undefined : '4 3'}
                    strokeWidth={1.5}
                  />
                  <text x={xOf(ops.length)} y={yOf(q) + 1} textAnchor="middle" dominantBaseline="middle" fontSize={18} fill="var(--q1)">
                    {pending.includes(q) ? '●' : '+'}
                  </text>
                </g>
              )}
            </g>
          ))}
          {ops.map((op, i) => {
            const label = operationLabel(op);
            const props = buttonProps(`Inspect ${label} (gate ${i + 1})`, () => inspect(i), editable ? () => remove(i) : undefined);
            return (
              <g key={i} {...props}>
                <title>{`${label}: click to inspect`}</title>
                <GateGlyph op={op} x={xOf(i)} yOf={yOf} highlight={inspected === i} />
              </g>
            );
          })}
        </svg>
      </div>
      {hint && (
        <p className="mt-2 text-xs text-stone-500" aria-live="polite">
          {hint}
        </p>
      )}
      <AnimatePresence>
        {inspectedOp && inspected !== null && (
          <motion.div
            key="inspector"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mt-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3"
            role="region"
            aria-label="Gate inspector"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-amber-700">Inspector · gate {inspected + 1}</span>
              <span className="font-mono text-sm font-semibold text-stone-900">{operationLabel(inspectedOp)}</span>
              <div className="ml-auto flex gap-1.5">
                {onJumpToStep && (
                  <button type="button" className="rounded-lg border border-stone-300 bg-paper px-2.5 py-1 text-xs font-medium hover:border-ink" onClick={() => onJumpToStep(inspected + 1)}>
                    Jump to this step
                  </button>
                )}
                {editable && (
                  <button type="button" className="rounded-lg border border-rose-300 bg-paper px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50" onClick={() => remove(inspected)}>
                    Remove gate
                  </button>
                )}
                <button type="button" className="rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-paper" onClick={() => setInspected(null)} aria-label="Close inspector">
                  ✕
                </button>
              </div>
            </div>
            <div className="mt-2 grid gap-3 md:grid-cols-[auto_1fr] md:items-center">
              <div className="overflow-x-auto">
                {(() => {
                  const m =
                    inspectedOp.kind === 'single'
                      ? singleGateMatrix(inspectedOp.gate, inspectedOp.theta ?? 0)
                      : inspectedOp.kind === 'cnot'
                        ? CNOT_MATRIX
                        : inspectedOp.kind === 'cz'
                          ? CZ_MATRIX
                          : inspectedOp.kind === 'swap'
                            ? SWAP_MATRIX
                            : inspectedOp.kind === 'cp'
                              ? cpMatrix(inspectedOp.theta)
                              : null;
                  return m ? <MatrixView rows={m.map((r) => r.map((z) => formatComplex(z, 2)))} /> : <span className="text-sm text-stone-600">{inspectedOp.kind === 'mcz' ? 'Flips the sign of |1…1⟩.' : inspectedOp.kind === 'ccx' ? 'Permutes |110⟩ ↔ |111⟩ of its three qubits.' : 'Block of H, CP and SWAP gates.'}</span>;
                })()}
              </div>
              <div className="space-y-1 text-sm">
                <p className="text-stone-600">
                  {opInfo(inspectedOp)}
                  {['cnot', 'cz', 'swap', 'cp'].includes(inspectedOp.kind) && ' (4×4 matrix in the order |00⟩, |01⟩, |10⟩, |11⟩ of the two qubits it touches.)'}
                </p>
                <p className="font-mono text-xs text-stone-800">
                  <span className="text-stone-500">before </span>
                  {stateToKet(states[inspected])}
                </p>
                <p className="font-mono text-xs text-leaf-800">
                  <span className="text-stone-500">after&nbsp; </span>
                  {stateToKet(states[inspected + 1])}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface StepControlsProps {
  step: number;
  total: number;
  onStep: (step: number) => void;
}

/** Back / Step / Run-all controls for stepping through a circuit's states. */
export function StepControls({ step, total, onStep }: StepControlsProps) {
  const btn = 'ink-btn px-3 py-1 text-[13px] font-semibold text-ink';
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Step through circuit">
      <button type="button" className={btn} onClick={() => onStep(0)} disabled={step === 0}>
        ⏮ Reset
      </button>
      <button type="button" className={btn} onClick={() => onStep(step - 1)} disabled={step === 0}>
        ◀ Back
      </button>
      <button type="button" className={btn} onClick={() => onStep(step + 1)} disabled={step >= total}>
        Step ▶
      </button>
      <button type="button" className={`${btn} leaf-btn`} onClick={() => onStep(total)} disabled={step >= total}>
        Run all ⏭
      </button>
      <span className="text-sm text-stone-500 tabular-nums" aria-live="polite">
        Step {step} / {total}
      </span>
    </div>
  );
}
