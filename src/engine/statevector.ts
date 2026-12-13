/**
 * State-vector simulation.
 *
 * An n-qubit state is an array of 2^n complex amplitudes. Basis index i is
 * read as a bit string with qubit 0 as the LEFTMOST (most significant) bit,
 * so for n = 2 the order is |q0 q1> = |00>, |01>, |10>, |11>. Qubit q
 * therefore corresponds to bit mask 1 << (n - 1 - q).
 *
 * Gates are applied by looping over pairs of indices that differ only in the
 * target bit, which costs O(2^n) per gate and never builds a 2^n x 2^n matrix.
 */
import { add, c, type Complex, mul, ONE, ZERO, abs2, scale, sub } from './complex';
import type { Matrix2 } from './gates';
import { X, Z } from './gates';

export type StateVector = Complex[];

/** The engine handles up to 8 qubits (256 amplitudes); the UI uses fewer where it needs to stay responsive. */
export const MAX_QUBITS = 8;

function assertQubits(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > MAX_QUBITS) {
    throw new RangeError(`Number of qubits must be between 1 and ${MAX_QUBITS}, got ${n}`);
  }
}

function assertQubit(q: number, n: number): void {
  if (!Number.isInteger(q) || q < 0 || q >= n) {
    throw new RangeError(`Qubit index ${q} out of range for ${n} qubits`);
  }
}

/** Bit mask of qubit q in an n-qubit basis index. */
export const qubitMask = (q: number, n: number): number => 1 << (n - 1 - q);

/** |00...0> */
export function zeroState(n: number): StateVector {
  assertQubits(n);
  const state: StateVector = new Array(1 << n).fill(ZERO);
  state[0] = ONE;
  return state;
}

/** Computational basis state |index>. */
export function basisState(index: number, n: number): StateVector {
  assertQubits(n);
  const state: StateVector = new Array(1 << n).fill(ZERO);
  state[index] = ONE;
  return state;
}

/** Number of qubits represented by a state vector. */
export function numQubits(state: StateVector): number {
  return Math.round(Math.log2(state.length));
}

/** Binary label for a basis index, e.g. basisLabel(2, 2) = "10". */
export function basisLabel(index: number, n: number): string {
  return index.toString(2).padStart(n, '0');
}

export function norm2(state: StateVector): number {
  return state.reduce((acc, a) => acc + abs2(a), 0);
}

export function normalize(state: StateVector): StateVector {
  const n = Math.sqrt(norm2(state));
  if (n === 0) throw new Error('Cannot normalize the zero vector');
  return state.map((a) => scale(a, 1 / n));
}

/**
 * Apply a 2x2 gate to one qubit. For every index i whose target bit is 0,
 * j = i | mask is its partner with target bit 1, and the pair (a_i, a_j) is
 * multiplied by the gate matrix.
 */
export function applySingleQubitGate(state: StateVector, gate: Matrix2, qubit: number, n: number): StateVector {
  assertQubits(n);
  assertQubit(qubit, n);
  const mask = qubitMask(qubit, n);
  const out = state.slice();
  for (let i = 0; i < state.length; i++) {
    if (i & mask) continue;
    const j = i | mask;
    const a = state[i];
    const b = state[j];
    out[i] = add(mul(gate[0][0], a), mul(gate[0][1], b));
    out[j] = add(mul(gate[1][0], a), mul(gate[1][1], b));
  }
  return out;
}

/**
 * Apply `gate` to `target` only on the half of the state where `control`
 * is |1>. CNOT = controlled-X, CZ = controlled-Z.
 */
export function applyControlledGate(
  state: StateVector,
  gate: Matrix2,
  control: number,
  target: number,
  n: number,
): StateVector {
  assertQubits(n);
  assertQubit(control, n);
  assertQubit(target, n);
  if (control === target) throw new Error('Control and target must differ');
  const cMask = qubitMask(control, n);
  const tMask = qubitMask(target, n);
  const out = state.slice();
  for (let i = 0; i < state.length; i++) {
    if (!(i & cMask) || i & tMask) continue;
    const j = i | tMask;
    const a = state[i];
    const b = state[j];
    out[i] = add(mul(gate[0][0], a), mul(gate[0][1], b));
    out[j] = add(mul(gate[1][0], a), mul(gate[1][1], b));
  }
  return out;
}

export const applyCNOT = (state: StateVector, control: number, target: number, n: number) =>
  applyControlledGate(state, X, control, target, n);

export const applyCZ = (state: StateVector, control: number, target: number, n: number) =>
  applyControlledGate(state, Z, control, target, n);

/**
 * Apply `gate` to `target` on the part of the state where every control qubit
 * is |1⟩. With one control this is a controlled gate, with two it is a
 * doubly-controlled gate (Toffoli = CC-X), and so on.
 */
export function applyMultiControlledGate(state: StateVector, gate: Matrix2, controls: number[], target: number, n: number): StateVector {
  assertQubits(n);
  assertQubit(target, n);
  controls.forEach((q) => {
    assertQubit(q, n);
    if (q === target) throw new Error('Control and target must differ');
  });
  if (new Set(controls).size !== controls.length) throw new Error('Control qubits must be distinct');
  const cMask = controls.reduce((m, q) => m | qubitMask(q, n), 0);
  const tMask = qubitMask(target, n);
  const out = state.slice();
  for (let i = 0; i < state.length; i++) {
    if ((i & cMask) !== cMask || i & tMask) continue;
    const j = i | tMask;
    const a = state[i];
    const b = state[j];
    out[i] = add(mul(gate[0][0], a), mul(gate[0][1], b));
    out[j] = add(mul(gate[1][0], a), mul(gate[1][1], b));
  }
  return out;
}

/** Toffoli (CCX): flips the target when both controls are |1⟩. */
export const applyToffoli = (state: StateVector, c1: number, c2: number, target: number, n: number) =>
  applyMultiControlledGate(state, X, [c1, c2], target, n);

/**
 * Controlled phase CP(θ): multiplies the amplitude of every basis state where
 * both qubits are 1 by e^{iθ}. It is symmetric in the two qubits. CP(π) = CZ.
 */
export function applyControlledPhase(state: StateVector, a: number, b: number, theta: number, n: number): StateVector {
  assertQubits(n);
  assertQubit(a, n);
  assertQubit(b, n);
  if (a === b) throw new Error('Controlled phase needs two different qubits');
  const mask = qubitMask(a, n) | qubitMask(b, n);
  const ph = c(Math.cos(theta), Math.sin(theta));
  return state.map((amp, i) => ((i & mask) === mask ? mul(amp, ph) : amp));
}

/** Multiply every amplitude by e^{iγ}. Changes nothing that can be measured. */
export function applyGlobalPhase(state: StateVector, gamma: number): StateVector {
  const ph = c(Math.cos(gamma), Math.sin(gamma));
  return state.map((a) => mul(a, ph));
}

/** SWAP two qubits by exchanging amplitudes whose bits a and b differ. */
export function applySwap(state: StateVector, a: number, b: number, n: number): StateVector {
  assertQubits(n);
  assertQubit(a, n);
  assertQubit(b, n);
  if (a === b) return state.slice();
  const ma = qubitMask(a, n);
  const mb = qubitMask(b, n);
  const out = state.slice();
  for (let i = 0; i < state.length; i++) {
    // Visit each pair once: the index with bit a = 1 and bit b = 0.
    if (i & ma && !(i & mb)) {
      const j = (i & ~ma) | mb;
      out[i] = state[j];
      out[j] = state[i];
    }
  }
  return out;
}

/**
 * Multi-controlled Z: flips the sign of every amplitude whose bits for all
 * listed qubits are 1. With two qubits this is CZ; with three it is CCZ.
 * Used by Grover's oracle and diffuser.
 */
export function applyMultiControlledZ(state: StateVector, qubits: number[], n: number): StateVector {
  assertQubits(n);
  qubits.forEach((q) => assertQubit(q, n));
  const mask = qubits.reduce((m, q) => m | qubitMask(q, n), 0);
  return state.map((a, i) => ((i & mask) === mask ? scale(a, -1) : a));
}

/** Tensor (Kronecker) product |a> ⊗ |b>; a's qubits come first (leftmost). */
export function tensor(a: StateVector, b: StateVector): StateVector {
  const out: StateVector = [];
  for (const x of a) for (const y of b) out.push(mul(x, y));
  return out;
}

/** Inner product <a|b>. */
export function inner(a: StateVector, b: StateVector): Complex {
  let acc = ZERO;
  for (let i = 0; i < a.length; i++) acc = add(acc, mul(c(a[i].re, -a[i].im), b[i]));
  return acc;
}

/** Fidelity |<a|b>|^2 between two pure states (1 means identical up to global phase). */
export const fidelity = (a: StateVector, b: StateVector): number => abs2(inner(a, b));

/**
 * For two qubits with amplitudes (a00, a01, a10, a11), the state factors as
 * (alpha|0> + beta|1>) ⊗ (gamma|0> + delta|1>) iff a00·a11 − a01·a10 = 0.
 * Concurrence C = 2|a00·a11 − a01·a10| measures how far from factorable it is:
 * 0 for product states, 1 for Bell states.
 */
export function concurrence(state: StateVector): number {
  if (state.length !== 4) throw new Error('Concurrence is defined here for 2-qubit states');
  const det = sub(mul(state[0], state[3]), mul(state[1], state[2]));
  return 2 * Math.sqrt(abs2(det));
}

export const isProductState = (state: StateVector, eps = 1e-6): boolean => concurrence(state) < eps;

/**
 * Split a 2-qubit product state into its single-qubit factors, or return null
 * if it is entangled. Pick the largest amplitude at index (b0 b1); then
 * qubit 0's factor is proportional to the column (a_{0 b1}, a_{1 b1}) and
 * qubit 1's to the row (a_{b0 0}, a_{b0 1}). Each factor is normalized and its
 * global phase chosen so the first non-zero entry is real and positive.
 */
export function factorTwoQubit(state: StateVector, eps = 1e-6): [StateVector, StateVector] | null {
  if (state.length !== 4 || !isProductState(state, eps)) return null;
  let k = 0;
  for (let i = 1; i < 4; i++) if (abs2(state[i]) > abs2(state[k])) k = i;
  const b0 = k >> 1;
  const b1 = k & 1;
  const fixPhase = (v: StateVector): StateVector => {
    const nv = normalize(v);
    const lead = abs2(nv[0]) > eps ? nv[0] : nv[1];
    const r = Math.sqrt(abs2(lead));
    const unit = c(lead.re / r, -lead.im / r); // multiply by conj(lead)/|lead| to make lead real positive
    return nv.map((a) => mul(a, unit));
  };
  const q0 = fixPhase([state[(0 << 1) | b1], state[(1 << 1) | b1]]);
  const q1 = fixPhase([state[(b0 << 1) | 0], state[(b0 << 1) | 1]]);
  return [q0, q1];
}
