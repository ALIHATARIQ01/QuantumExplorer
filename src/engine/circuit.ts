/**
 * Circuit representation shared by the circuit editor, the lessons, the
 * playground and the algorithms module. A circuit is an ordered list of
 * operations; running it produces the state after every step so the UI can
 * step through execution.
 */
import { singleGateMatrix, type SingleGateName } from './gates';
import {
  applyCNOT,
  applyControlledPhase,
  applyCZ,
  applyMultiControlledZ,
  applySingleQubitGate,
  applySwap,
  applyToffoli,
  type StateVector,
  zeroState,
} from './statevector';

export type Operation =
  | { kind: 'single'; gate: SingleGateName; target: number; theta?: number }
  | { kind: 'cnot'; control: number; target: number }
  | { kind: 'cz'; control: number; target: number }
  | { kind: 'swap'; a: number; b: number }
  /** Multi-controlled Z on all listed qubits (CZ for 2, CCZ for 3). */
  | { kind: 'mcz'; qubits: number[] }
  /** Controlled phase CP(θ): e^{iθ} on |11⟩ of the two qubits. */
  | { kind: 'cp'; control: number; target: number; theta: number }
  /** Toffoli: X on target when both controls are |1⟩. */
  | { kind: 'ccx'; c1: number; c2: number; target: number }
  /** Quantum Fourier transform (or its inverse) on a block of qubits, first listed = most significant. */
  | { kind: 'qft'; qubits: number[]; inverse?: boolean };

export const single = (gate: SingleGateName, target: number, theta?: number): Operation => ({ kind: 'single', gate, target, theta });
export const cnot = (control: number, target: number): Operation => ({ kind: 'cnot', control, target });
export const cz = (control: number, target: number): Operation => ({ kind: 'cz', control, target });
export const swap = (a: number, b: number): Operation => ({ kind: 'swap', a, b });
export const mcz = (qubits: number[]): Operation => ({ kind: 'mcz', qubits });
export const cp = (control: number, target: number, theta: number): Operation => ({ kind: 'cp', control, target, theta });
export const ccx = (c1: number, c2: number, target: number): Operation => ({ kind: 'ccx', c1, c2, target });
export const qft = (qubits: number[], inverse = false): Operation => ({ kind: 'qft', qubits, inverse });

/**
 * The QFT as elementary gates. For register (q_0 … q_{m−1}) with q_0 the most
 * significant bit: for each j, H on q_j then CP(π/2^{k−j}) from every later
 * q_k; finally reverse the qubit order with SWAPs. The result maps
 * |x⟩ → (1/√N) Σ_y e^{2πi·xy/N} |y⟩. The inverse runs the same gates
 * backwards with negated angles.
 */
export function qftOps(qubits: number[], inverse = false): Operation[] {
  const m = qubits.length;
  const ops: Operation[] = [];
  for (let j = 0; j < m; j++) {
    ops.push(single('H', qubits[j]));
    for (let k = j + 1; k < m; k++) ops.push(cp(qubits[k], qubits[j], Math.PI / 2 ** (k - j)));
  }
  for (let j = 0; j < Math.floor(m / 2); j++) ops.push(swap(qubits[j], qubits[m - 1 - j]));
  if (!inverse) return ops;
  return ops.reverse().map((op) => (op.kind === 'cp' ? { ...op, theta: -op.theta } : op));
}

/** Replace block operations (QFT) by the elementary gates they are made of. */
export function expandOperation(op: Operation): Operation[] {
  return op.kind === 'qft' ? qftOps(op.qubits, op.inverse) : [op];
}

export const expandCircuit = (ops: Operation[]): Operation[] => ops.flatMap(expandOperation);

export function applyOperation(state: StateVector, op: Operation, n: number): StateVector {
  switch (op.kind) {
    case 'single':
      return applySingleQubitGate(state, singleGateMatrix(op.gate, op.theta ?? 0), op.target, n);
    case 'cnot':
      return applyCNOT(state, op.control, op.target, n);
    case 'cz':
      return applyCZ(state, op.control, op.target, n);
    case 'swap':
      return applySwap(state, op.a, op.b, n);
    case 'mcz':
      return applyMultiControlledZ(state, op.qubits, n);
    case 'cp':
      return applyControlledPhase(state, op.control, op.target, op.theta, n);
    case 'ccx':
      return applyToffoli(state, op.c1, op.c2, op.target, n);
    case 'qft':
      return qftOps(op.qubits, op.inverse).reduce((s, o) => applyOperation(s, o, n), state);
  }
}

/** Run all operations and return the final state. */
export function runCircuit(ops: Operation[], n: number, initial?: StateVector): StateVector {
  return ops.reduce((s, op) => applyOperation(s, op, n), initial ?? zeroState(n));
}

/** States before any gate (index 0) and after each gate (index k = after k gates). */
export function runCircuitSteps(ops: Operation[], n: number, initial?: StateVector): StateVector[] {
  const states: StateVector[] = [initial ?? zeroState(n)];
  for (const op of ops) states.push(applyOperation(states[states.length - 1], op, n));
  return states;
}

/** Qubits touched by an operation (for drawing and validation). */
export function operationQubits(op: Operation): number[] {
  switch (op.kind) {
    case 'single':
      return [op.target];
    case 'cnot':
    case 'cz':
    case 'cp':
      return [op.control, op.target];
    case 'swap':
      return [op.a, op.b];
    case 'mcz':
    case 'qft':
      return op.qubits;
    case 'ccx':
      return [op.c1, op.c2, op.target];
  }
}

/** Format an angle as a multiple of π when it is a simple fraction. */
export function formatAngle(theta: number): string {
  const k = theta / Math.PI;
  for (const d of [1, 2, 3, 4, 6, 8, 16, 32]) {
    const num = Math.round(k * d);
    if (Math.abs(k * d - num) < 1e-9) {
      if (num === 0) return '0';
      const sign = num < 0 ? '−' : '';
      const a = Math.abs(num);
      return `${sign}${a === 1 ? '' : a}π${d === 1 ? '' : `/${d}`}`;
    }
  }
  return theta.toFixed(2);
}

export function operationLabel(op: Operation): string {
  switch (op.kind) {
    case 'single':
      return op.theta !== undefined && (op.gate.startsWith('R') || op.gate === 'P') ? `${op.gate}(${formatAngle(op.theta)})` : op.gate;
    case 'cnot':
      return `CNOT q${op.control}→q${op.target}`;
    case 'cz':
      return `CZ q${op.control},q${op.target}`;
    case 'swap':
      return `SWAP q${op.a},q${op.b}`;
    case 'mcz':
      return `${'C'.repeat(op.qubits.length - 1)}Z`;
    case 'cp':
      return `CP(${formatAngle(op.theta)}) q${op.control},q${op.target}`;
    case 'ccx':
      return `Toffoli q${op.c1},q${op.c2}→q${op.target}`;
    case 'qft':
      return `${op.inverse ? 'QFT†' : 'QFT'} q${op.qubits[0]}…q${op.qubits[op.qubits.length - 1]}`;
  }
}

/** Largest qubit index used plus one (0 for an empty circuit). */
export const qubitsUsed = (ops: Operation[]): number => ops.reduce((m, op) => Math.max(m, ...operationQubits(op).map((q) => q + 1)), 0);
