/**
 * Textbook algorithms built only from engine gates:
 *  - Deutsch–Jozsa (1–3 input qubits + 1 ancilla)
 *  - Grover search for 2 and 3 qubits (phase oracle + diffuser)
 *  - Quantum teleportation of one qubit
 */
import { abs2, type Complex } from './complex';
import { blochFromAmplitudes, type Vec3 } from './bloch';
import { cnot, mcz, type Operation, runCircuit, runCircuitSteps, single } from './circuit';
import { X, Z } from './gates';
import { measureQubit } from './measure';
import { defaultRng, type Rng } from './random';
import { applySingleQubitGate, fidelity, type StateVector, tensor, zeroState } from './statevector';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const bit = (x: number, q: number, n: number) => (x >> (n - 1 - q)) & 1;

/* ------------------------------------------------------------------ */
/* Deutsch–Jozsa                                                       */
/* ------------------------------------------------------------------ */

/**
 * Constant oracles return the same value for every input. Balanced oracles
 * here are f(x) = parity(x AND mask) with mask != 0, which is 0 on exactly
 * half the inputs and 1 on the other half.
 */
export type DJOracle = { type: 'constant'; value: 0 | 1 } | { type: 'balanced'; mask: number };

/** Classical truth table of the oracle function f: {0,1}^n -> {0,1}. */
export function djEvaluate(oracle: DJOracle, x: number): 0 | 1 {
  if (oracle.type === 'constant') return oracle.value;
  let v = x & oracle.mask;
  let parity = 0;
  while (v) {
    parity ^= v & 1;
    v >>= 1;
  }
  return parity as 0 | 1;
}

/**
 * Gate-level oracle U_f|x>|y> = |x>|y XOR f(x)> with the ancilla at index nInputs.
 * Constant 1: X on the ancilla. Balanced parity: one CNOT from each masked input.
 */
export function buildDJOracle(oracle: DJOracle, nInputs: number): Operation[] {
  const anc = nInputs;
  if (oracle.type === 'constant') return oracle.value === 1 ? [single('X', anc)] : [];
  if (oracle.mask <= 0 || oracle.mask >= 1 << nInputs) throw new RangeError('Balanced mask must be in 1..2^n-1');
  return range(nInputs)
    .filter((q) => bit(oracle.mask, q, nInputs))
    .map((q) => cnot(q, anc));
}

/** Full DJ circuit: prepare ancilla in |−>, Hadamard inputs, oracle, Hadamard inputs. */
export function djCircuit(oracle: DJOracle, nInputs: number): Operation[] {
  const n = nInputs + 1;
  return [
    single('X', nInputs),
    ...range(n).map((q) => single('H', q)),
    ...buildDJOracle(oracle, nInputs),
    ...range(nInputs).map((q) => single('H', q)),
  ];
}

export interface DJResult {
  state: StateVector;
  /** Probability that the input register is measured as all zeros. */
  probAllZeros: number;
  verdict: 'constant' | 'balanced';
  /** Marginal distribution over the input register only. */
  inputProbabilities: number[];
}

export function runDeutschJozsa(oracle: DJOracle, nInputs: number): DJResult {
  const n = nInputs + 1;
  const state = runCircuit(djCircuit(oracle, nInputs), n);
  // Marginalize out the ancilla (the last, least significant bit).
  const inputProbabilities = range(1 << nInputs).map((x) => abs2(state[x << 1]) + abs2(state[(x << 1) | 1]));
  const probAllZeros = inputProbabilities[0];
  return { state, probAllZeros, verdict: probAllZeros > 0.5 ? 'constant' : 'balanced', inputProbabilities };
}

/* ------------------------------------------------------------------ */
/* Grover                                                              */
/* ------------------------------------------------------------------ */

function assertGrover(n: number, marked: number) {
  if (n !== 2 && n !== 3) throw new RangeError('Grover is implemented for 2 or 3 qubits');
  if (marked < 0 || marked >= 1 << n) throw new RangeError('Marked item out of range');
}

/**
 * Phase oracle: flips the sign of |marked>. Wrap a multi-controlled Z in X
 * gates on every qubit whose bit in `marked` is 0, so that |marked> becomes |11..1>.
 */
export function groverOracle(n: number, marked: number): Operation[] {
  assertGrover(n, marked);
  const flips = range(n)
    .filter((q) => bit(marked, q, n) === 0)
    .map((q) => single('X', q));
  return [...flips, mcz(range(n)), ...flips];
}

/**
 * Diffuser (inversion about the mean) 2|s><s| − I.
 * H^n X^n (multi-controlled Z) X^n H^n equals −(2|s><s| − I). The extra −1 is
 * a global phase with no observable effect, but it would flip the sign of
 * every bar in the signed amplitude chart each iteration, so we cancel it with
 * Z·X·Z·X = (iY)(iY) = −I on qubit 0.
 */
export function groverDiffuser(n: number): Operation[] {
  const all = range(n);
  return [
    ...all.map((q) => single('H', q)),
    ...all.map((q) => single('X', q)),
    mcz(all),
    ...all.map((q) => single('X', q)),
    ...all.map((q) => single('H', q)),
    single('X', 0),
    single('Z', 0),
    single('X', 0),
    single('Z', 0),
  ];
}

export function groverCircuit(n: number, marked: number, iterations: number): Operation[] {
  const ops: Operation[] = range(n).map((q) => single('H', q));
  for (let k = 0; k < iterations; k++) ops.push(...groverOracle(n, marked), ...groverDiffuser(n));
  return ops;
}

/** State after 0, 1, ..., maxIterations Grover iterations (index = iterations). */
export function groverIterationStates(n: number, marked: number, maxIterations: number): StateVector[] {
  let state = runCircuit(range(n).map((q) => single('H', q)), n);
  const out = [state];
  const iteration = [...groverOracle(n, marked), ...groverDiffuser(n)];
  for (let k = 0; k < maxIterations; k++) {
    state = runCircuit(iteration, n, state);
    out.push(state);
  }
  return out;
}

/** Optimal iteration count floor(pi/4 · sqrt(N)). */
export const optimalGroverIterations = (n: number): number => Math.floor((Math.PI / 4) * Math.sqrt(1 << n));

/** Closed-form success probability sin^2((2k+1)·theta), sin(theta) = 1/sqrt(N). */
export function groverTheoreticalSuccess(n: number, k: number): number {
  const theta = Math.asin(1 / Math.sqrt(1 << n));
  return Math.sin((2 * k + 1) * theta) ** 2;
}

/* ------------------------------------------------------------------ */
/* Teleportation                                                       */
/* ------------------------------------------------------------------ */

/**
 * Qubit 0 holds the state to send, qubits 1 (Alice) and 2 (Bob) share a Bell pair.
 * Circuit before measurement: H q1, CNOT q1→q2, CNOT q0→q1, H q0.
 */
export function teleportationCircuit(): Operation[] {
  return [single('H', 1), cnot(1, 2), cnot(0, 1), single('H', 0)];
}

export interface TeleportResult {
  m0: 0 | 1;
  m1: 0 | 1;
  /** Full 3-qubit state after every step including measurement and correction. */
  steps: { label: string; state: StateVector }[];
  /** Bob's qubit amplitudes after correction. */
  bob: [Complex, Complex];
  bobBloch: Vec3;
  inputBloch: Vec3;
}

export function teleport(alpha: Complex, beta: Complex, rng: Rng = defaultRng): TeleportResult {
  const n = 3;
  const initial = tensor([alpha, beta], zeroState(2));
  const circuitStates = runCircuitSteps(teleportationCircuit(), n, initial);
  const labels = ['Input ⊗ |00⟩', 'H on q1', 'CNOT q1→q2 (Bell pair)', 'CNOT q0→q1', 'H on q0'];
  const steps = circuitStates.map((state, i) => ({ label: labels[i], state }));

  let state = circuitStates[circuitStates.length - 1];
  const r0 = measureQubit(state, 0, n, rng);
  state = r0.state;
  const r1 = measureQubit(state, 1, n, rng);
  state = r1.state;
  steps.push({ label: `Measure q0 = ${r0.outcome}, q1 = ${r1.outcome}`, state });

  // Classical corrections on Bob's qubit: X if m1 = 1, then Z if m0 = 1.
  if (r1.outcome) state = applySingleQubitGate(state, X, 2, n);
  if (r0.outcome) state = applySingleQubitGate(state, Z, 2, n);
  steps.push({ label: 'Bob applies X^m1 Z^m0', state });

  // After measurement q0 and q1 are fixed, so Bob's amplitudes sit at indices (m0 m1 0) and (m0 m1 1).
  const base = (r0.outcome << 2) | (r1.outcome << 1);
  const bob: [Complex, Complex] = [state[base], state[base | 1]];
  return {
    m0: r0.outcome,
    m1: r1.outcome,
    steps,
    bob,
    bobBloch: blochFromAmplitudes(bob[0], bob[1]),
    inputBloch: blochFromAmplitudes(alpha, beta),
  };
}

/* ------------------------------------------------------------------ */
/* Bell states                                                         */
/* ------------------------------------------------------------------ */

const h = Math.SQRT1_2;

/** The four Bell states in basis order |00>, |01>, |10>, |11>. */
export const BELL_STATES: { name: string; ket: string; state: StateVector }[] = [
  { name: 'Φ+', ket: '(|00⟩ + |11⟩)/√2', state: [{ re: h, im: 0 }, { re: 0, im: 0 }, { re: 0, im: 0 }, { re: h, im: 0 }] },
  { name: 'Φ−', ket: '(|00⟩ − |11⟩)/√2', state: [{ re: h, im: 0 }, { re: 0, im: 0 }, { re: 0, im: 0 }, { re: -h, im: 0 }] },
  { name: 'Ψ+', ket: '(|01⟩ + |10⟩)/√2', state: [{ re: 0, im: 0 }, { re: h, im: 0 }, { re: h, im: 0 }, { re: 0, im: 0 }] },
  { name: 'Ψ−', ket: '(|01⟩ − |10⟩)/√2', state: [{ re: 0, im: 0 }, { re: h, im: 0 }, { re: -h, im: 0 }, { re: 0, im: 0 }] },
];

/** Return the Bell state matching `state` up to a global phase (fidelity ≥ 1 − eps), or null. */
export function identifyBellState(state: StateVector, eps = 1e-6): (typeof BELL_STATES)[number] | null {
  if (state.length !== 4) return null;
  return BELL_STATES.find((b) => fidelity(b.state, state) > 1 - eps) ?? null;
}
