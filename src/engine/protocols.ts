/**
 * Protocols and algorithms added for the expanded course. Each function only
 * composes engine gates and measurements, so every number the UI shows comes
 * from a simulated quantum state.
 *  - superdense coding        - the CHSH game
 *  - BB84 key distribution    - 3-qubit repetition codes
 *  - QFT period finding       - VQE for a 2-qubit Hamiltonian
 */
import { c, conj, mul, ZERO } from './complex';
import { cnot, qft, runCircuit, runCircuitSteps, single, type Operation } from './circuit';
import { densityFromState, entanglementEntropy, type DensityMatrix } from './density';
import { H, X, Z, Ry } from './gates';
import { collapse, measureQubit, probabilities } from './measure';
import { estimatePauli, expectationHamiltonian, expectationPauliDensity, hamiltonianMatrix, type Hamiltonian } from './pauli';
import { hermitianEigenvalues } from './density';
import { defaultRng, type Rng } from './random';
import { applySingleQubitGate, basisState, tensor, zeroState, type StateVector } from './statevector';
import { blochFromState, reducedBloch, type Vec3 } from './bloch';
import { reducedDensityMatrix } from './bloch';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/* ------------------------------------------------------------------ */
/* Superdense coding                                                   */
/* ------------------------------------------------------------------ */

/**
 * Alice and Bob share (|00⟩ + |11⟩)/√2; Alice holds q0. To send bits b1 b2
 * she applies X if b2 = 1, then Z if b1 = 1, and sends q0. Bob undoes the
 * Bell pair with CNOT q0→q1 and H on q0, and reads b1 b2 with certainty.
 */
export function superdenseEncoding(b1: 0 | 1, b2: 0 | 1): Operation[] {
  return [...(b2 ? [single('X', 0)] : []), ...(b1 ? [single('Z', 0)] : [])];
}

export function superdenseCircuit(b1: 0 | 1, b2: 0 | 1): { ops: Operation[]; phases: { label: string; from: number; to: number }[] } {
  const share = [single('H', 0), cnot(0, 1)];
  const enc = superdenseEncoding(b1, b2);
  const dec = [cnot(0, 1), single('H', 0)];
  return {
    ops: [...share, ...enc, ...dec],
    phases: [
      { label: 'Share a Bell pair', from: 0, to: 2 },
      { label: 'Alice encodes', from: 2, to: 2 + enc.length },
      { label: 'Bob decodes', from: 2 + enc.length, to: 4 + enc.length },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* CHSH                                                                */
/* ------------------------------------------------------------------ */

/**
 * Measuring along angle a in the x–z plane means the observable
 * cos(a)·Z + sin(a)·X. Rotating the qubit by Ry(−a) first and then measuring
 * Z is the same measurement.
 */
export function rotateForAngle(state: StateVector, qubit: number, angle: number, n: number): StateVector {
  return applySingleQubitGate(state, Ry(-angle), qubit, n);
}

/** E(a, b) = P(same) − P(different) for Alice (q0) at angle a and Bob (q1) at angle b. */
export function correlation(state: StateVector, a: number, b: number): number {
  const s = rotateForAngle(rotateForAngle(state, 0, a, 2), 1, b, 2);
  const p = probabilities(s);
  return p[0] + p[3] - p[1] - p[2];
}

export interface ChshAngles {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

export const OPTIMAL_CHSH: ChshAngles = { a0: 0, a1: Math.PI / 2, b0: Math.PI / 4, b1: -Math.PI / 4 };

export const BELL_PAIR = (): StateVector => runCircuit([single('H', 0), cnot(0, 1)], 2);

/** S = E(a0,b0) + E(a0,b1) + E(a1,b0) − E(a1,b1). Local hidden variables give |S| ≤ 2; quantum reaches 2√2. */
export function chshValue(state: StateVector, g: ChshAngles): number {
  return correlation(state, g.a0, g.b0) + correlation(state, g.a0, g.b1) + correlation(state, g.a1, g.b0) - correlation(state, g.a1, g.b1);
}

/**
 * In the CHSH game a referee sends random bits x (to Alice) and y (to Bob);
 * they win if a XOR b = x AND y. With the angle strategy the win rate is
 * 1/2 + S/8, which is cos²(π/8) ≈ 85.4% at the optimum, beating the
 * classical limit of 75%.
 */
export const chshWinProbability = (state: StateVector, g: ChshAngles): number => 0.5 + chshValue(state, g) / 8;

export interface ChshRound {
  x: 0 | 1;
  y: 0 | 1;
  a: 0 | 1;
  b: 0 | 1;
  win: boolean;
}

/** Play one round: the engine measures Alice's qubit, the state collapses, then Bob measures. */
export function playChshRound(state: StateVector, g: ChshAngles, rng: Rng = defaultRng): ChshRound {
  const x: 0 | 1 = rng() < 0.5 ? 0 : 1;
  const y: 0 | 1 = rng() < 0.5 ? 0 : 1;
  let s = rotateForAngle(state, 0, x ? g.a1 : g.a0, 2);
  s = rotateForAngle(s, 1, y ? g.b1 : g.b0, 2);
  const ma = measureQubit(s, 0, 2, rng);
  const mb = measureQubit(ma.state, 1, 2, rng);
  const a = ma.outcome;
  const b = mb.outcome;
  return { x, y, a, b, win: (a ^ b) === (x & y) };
}

/** Classical deterministic strategy: Alice answers fa[x], Bob answers fb[y]. Returns the win rate over the 4 question pairs. */
export function classicalChshWinRate(fa: [0 | 1, 0 | 1], fb: [0 | 1, 0 | 1]): number {
  let wins = 0;
  for (const x of [0, 1] as const) for (const y of [0, 1] as const) if ((fa[x] ^ fb[y]) === (x & y)) wins++;
  return wins / 4;
}

/** The best of all 16 deterministic classical strategies (which is 3/4). */
export function bestClassicalChsh(): number {
  let best = 0;
  for (let k = 0; k < 16; k++) {
    const b = (i: number) => ((k >> i) & 1) as 0 | 1;
    best = Math.max(best, classicalChshWinRate([b(0), b(1)], [b(2), b(3)]));
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* BB84                                                                */
/* ------------------------------------------------------------------ */

export type Basis = 'Z' | 'X';

export interface Bb84Row {
  aliceBit: 0 | 1;
  aliceBasis: Basis;
  /** Present when Eve intercepted this qubit. */
  eve?: { basis: Basis; bit: 0 | 1 };
  bobBasis: Basis;
  bobBit: 0 | 1;
  /** Alice and Bob used the same basis, so the bit is kept in the sifted key. */
  kept: boolean;
  /** Kept, but Bob's bit differs from Alice's. */
  error: boolean;
}

/** Prepare |0⟩, |1⟩ (Z basis) or |+⟩, |−⟩ (X basis). */
export function bb84Prepare(bit: 0 | 1, basis: Basis): StateVector {
  let s = zeroState(1);
  if (bit) s = applySingleQubitGate(s, X, 0, 1);
  if (basis === 'X') s = applySingleQubitGate(s, H, 0, 1);
  return s;
}

/** Measure one qubit in the given basis; returns the bit and the collapsed state (in that basis). */
export function measureInBasis(state: StateVector, basis: Basis, rng: Rng = defaultRng): { bit: 0 | 1; state: StateVector } {
  const rotated = basis === 'X' ? applySingleQubitGate(state, H, 0, 1) : state;
  const m = measureQubit(rotated, 0, 1, rng);
  return { bit: m.outcome, state: basis === 'X' ? applySingleQubitGate(m.state, H, 0, 1) : m.state };
}

/**
 * Run BB84 on `count` qubits. Each qubit is a real single-qubit state: Alice
 * prepares it, Eve (with probability `intercept`) measures it in a random basis
 * and forwards the collapsed state, and Bob measures in his own random basis.
 */
export function runBb84(count: number, intercept: number, rng: Rng = defaultRng): Bb84Row[] {
  const pick = (): Basis => (rng() < 0.5 ? 'Z' : 'X');
  return range(count).map(() => {
    const aliceBit: 0 | 1 = rng() < 0.5 ? 0 : 1;
    const aliceBasis = pick();
    let state = bb84Prepare(aliceBit, aliceBasis);
    let eve: Bb84Row['eve'];
    if (intercept > 0 && rng() < intercept) {
      const basis = pick();
      const m = measureInBasis(state, basis, rng);
      eve = { basis, bit: m.bit };
      state = m.state;
    }
    const bobBasis = pick();
    const bobBit = measureInBasis(state, bobBasis, rng).bit;
    const kept = aliceBasis === bobBasis;
    return { aliceBit, aliceBasis, eve, bobBasis, bobBit, kept, error: kept && aliceBit !== bobBit };
  });
}

export interface Bb84Summary {
  sent: number;
  kept: number;
  errors: number;
  /** Quantum bit error rate on the sifted key. */
  qber: number;
}

export function summarizeBb84(rows: Bb84Row[]): Bb84Summary {
  const kept = rows.filter((r) => r.kept).length;
  const errors = rows.filter((r) => r.error).length;
  return { sent: rows.length, kept, errors, qber: kept ? errors / kept : 0 };
}

/** Theory: an intercept-resend attack on a fraction f of the qubits gives QBER = f/4. */
export const bb84ExpectedQber = (intercept: number): number => intercept / 4;

/* ------------------------------------------------------------------ */
/* 3-qubit repetition codes                                            */
/* ------------------------------------------------------------------ */

export type CodeKind = 'bit' | 'phase';

/**
 * Qubits: q0 data, q1 q2 code qubits, q3 q4 syndrome ancillas.
 * Bit-flip code: |ψ⟩|00⟩ → α|000⟩ + β|111⟩ with two CNOTs. The phase-flip
 * code adds H on all three, turning Z errors into X errors in the H basis.
 */
export function encodeOps(kind: CodeKind): Operation[] {
  const base = [cnot(0, 1), cnot(0, 2)];
  return kind === 'bit' ? base : [...base, single('H', 0), single('H', 1), single('H', 2)];
}

/** Syndrome extraction: ancilla q3 = parity(q0, q1), q4 = parity(q1, q2). For the phase code, rotate back with H first. */
export function syndromeOps(kind: CodeKind): Operation[] {
  const pre = kind === 'phase' ? [single('H', 0), single('H', 1), single('H', 2)] : [];
  return [...pre, cnot(0, 3), cnot(1, 3), cnot(1, 4), cnot(2, 4)];
}

/** Which code qubit to fix for syndrome (s1, s2), or null for no error. */
export function decodeSyndrome(s1: 0 | 1, s2: 0 | 1): number | null {
  if (s1 && !s2) return 0;
  if (s1 && s2) return 1;
  if (!s1 && s2) return 2;
  return null;
}

export interface CodeRun {
  steps: { label: string; state: StateVector }[];
  syndrome: [0 | 1, 0 | 1];
  corrected: number | null;
  /** Fidelity of the recovered data qubit with the input state. */
  fidelity: number;
  input: Vec3;
  output: Vec3;
}

/**
 * Encode, inject errors on the listed code qubits, extract and measure the
 * syndrome, correct, decode, and compare the data qubit with the input.
 */
export function runRepetitionCode(alpha: [number, number], beta: [number, number], kind: CodeKind, errors: number[], rng: Rng = defaultRng): CodeRun {
  const n = 5;
  const psi: StateVector = [c(alpha[0], alpha[1]), c(beta[0], beta[1])];
  let state = tensor(psi, zeroState(4));
  const steps: CodeRun['steps'] = [{ label: 'Input |ψ⟩ ⊗ |0000⟩', state }];
  state = runCircuit(encodeOps(kind), n, state);
  steps.push({ label: kind === 'bit' ? 'Encode: α|000⟩ + β|111⟩' : 'Encode: α|+++⟩ + β|−−−⟩', state });
  for (const q of errors) state = applySingleQubitGate(state, kind === 'bit' ? X : Z, q, n);
  steps.push({ label: errors.length ? `Error: ${kind === 'bit' ? 'X' : 'Z'} on ${errors.map((q) => `q${q}`).join(', ')}` : 'No error', state });
  state = runCircuit(syndromeOps(kind), n, state);
  steps.push({ label: 'Copy parities to ancillas q3, q4', state });
  const m1 = measureQubit(state, 3, n, rng);
  const m2 = measureQubit(m1.state, 4, n, rng);
  state = m2.state;
  const syndrome: [0 | 1, 0 | 1] = [m1.outcome, m2.outcome];
  steps.push({ label: `Measure syndrome ${syndrome.join('')}`, state });
  const corrected = decodeSyndrome(...syndrome);
  // After syndrome extraction the phase code is back in the bit-flip frame, so the fix is always X.
  if (corrected !== null) state = applySingleQubitGate(state, X, corrected, n);
  steps.push({ label: corrected === null ? 'No correction needed' : `Correct: X on q${corrected}`, state });
  state = runCircuit([cnot(0, 2), cnot(0, 1)], n, state);
  steps.push({ label: 'Decode back onto q0', state });
  const rho = reducedDensityMatrix(state, 0, n);
  // F = ⟨ψ|ρ|ψ⟩ = Σ_ij conj(ψ_i) ρ_ij ψ_j
  let f = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) f += mul(mul(conj(psi[i]), rho[i][j]), psi[j]).re;
  return { steps, syndrome, corrected, fidelity: f, input: blochFromState(psi), output: reducedBloch(state, 0, n) };
}

/** Theory: with independent flips of probability p, the code fails when 2 or 3 qubits flip: 3p² − 2p³. */
export const logicalErrorRate = (p: number): number => 3 * p * p - 2 * p * p * p;

/** Monte Carlo: run the full engine pipeline `trials` times with random errors; returns the observed failure rate. */
export function simulateLogicalErrorRate(p: number, trials: number, kind: CodeKind = 'bit', rng: Rng = defaultRng): number {
  let fails = 0;
  for (let t = 0; t < trials; t++) {
    const errors = [0, 1, 2].filter(() => rng() < p);
    // The input |1⟩ is flipped to |0⟩ (bit code) or |+⟩-type input (phase code) by a logical error.
    const r = kind === 'bit' ? runRepetitionCode([0, 0], [1, 0], kind, errors, rng) : runRepetitionCode([Math.SQRT1_2, 0], [Math.SQRT1_2, 0], kind, errors, rng);
    if (r.fidelity < 0.5) fails++;
  }
  return fails / trials;
}

/* ------------------------------------------------------------------ */
/* QFT and periodic states                                             */
/* ------------------------------------------------------------------ */

/** Uniform superposition over x = offset, offset + period, … on n qubits. */
export function periodicState(n: number, period: number, offset = 0): StateVector {
  const N = 1 << n;
  const xs = range(N).filter((x) => x >= offset && (x - offset) % period === 0);
  const amp = 1 / Math.sqrt(xs.length);
  return range(N).map((x) => (xs.includes(x) ? c(amp) : ZERO));
}

export const qftCircuitOn = (n: number, inverse = false): Operation[] => [qft(range(n), inverse)];

/* ------------------------------------------------------------------ */
/* VQE                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Two-qubit Hamiltonian of the hydrogen molecule at 0.735 Å in a minimal
 * basis after the usual qubit reduction, as used in many VQE tutorials
 * (electronic energy in hartree, without nuclear repulsion). The engine
 * computes its exact ground energy itself (exactGroundEnergy).
 */
export const H2_HAMILTONIAN: Hamiltonian = [
  { coef: -1.052373245772859, pauli: 'II' },
  { coef: 0.39793742484318045, pauli: 'IZ' },
  { coef: -0.39793742484318045, pauli: 'ZI' },
  { coef: -0.01128010425623538, pauli: 'ZZ' },
  { coef: 0.18093119978423156, pauli: 'XX' },
];

/** A simpler teaching Hamiltonian: two coupled spins in a field. */
export const ISING_HAMILTONIAN: Hamiltonian = [
  { coef: 1, pauli: 'ZZ' },
  { coef: 0.5, pauli: 'XI' },
  { coef: 0.5, pauli: 'IX' },
];

/** Hardware-efficient ansatz: Ry(θ0) on q0, Ry(θ1) on q1, CNOT q0→q1, Ry(θ2) on q0, Ry(θ3) on q1. */
export function vqeAnsatz(theta: number[]): Operation[] {
  return [single('Ry', 0, theta[0]), single('Ry', 1, theta[1]), cnot(0, 1), single('Ry', 0, theta[2] ?? 0), single('Ry', 1, theta[3] ?? 0)];
}

export const vqeState = (theta: number[]): StateVector => runCircuit(vqeAnsatz(theta), 2);

export const vqeEnergy = (theta: number[], h: Hamiltonian): number => expectationHamiltonian(vqeState(theta), h, 2);

/** Energy estimated from `shots` measurements per Pauli term, as on real hardware. */
export function vqeEnergyFromShots(theta: number[], h: Hamiltonian, shots: number, rng: Rng = defaultRng): number {
  const s = vqeState(theta);
  return h.reduce((acc, t) => acc + t.coef * (/^I+$/.test(t.pauli) ? 1 : estimatePauli(s, t.pauli, 2, shots, rng)), 0);
}

/** Parameter-shift rule for Ry gates: ∂E/∂θ_k = [E(θ_k + π/2) − E(θ_k − π/2)] / 2 (exact, not a finite difference). */
export function vqeGradient(theta: number[], h: Hamiltonian): number[] {
  return theta.map((_, k) => {
    const plus = theta.slice();
    const minus = theta.slice();
    plus[k] += Math.PI / 2;
    minus[k] -= Math.PI / 2;
    return (vqeEnergy(plus, h) - vqeEnergy(minus, h)) / 2;
  });
}

export interface VqeStep {
  theta: number[];
  energy: number;
}

/** Plain gradient descent with the parameter-shift gradient. */
export function vqeOptimize(theta0: number[], h: Hamiltonian, steps: number, lr = 0.4): VqeStep[] {
  let theta = theta0.slice();
  const out: VqeStep[] = [{ theta, energy: vqeEnergy(theta, h) }];
  for (let i = 0; i < steps; i++) {
    const g = vqeGradient(theta, h);
    theta = theta.map((t, k) => t - lr * g[k]);
    out.push({ theta, energy: vqeEnergy(theta, h) });
  }
  return out;
}

/** Lowest eigenvalue of H: the exact answer VQE is trying to reach. */
export const exactGroundEnergy = (h: Hamiltonian, n = 2): number => Math.min(...hermitianEigenvalues(hamiltonianMatrix(h, n)));

/** All eigenvalues (the energy levels) of H, sorted. */
export const energyLevels = (h: Hamiltonian, n = 2): number[] => hermitianEigenvalues(hamiltonianMatrix(h, n));

/* ------------------------------------------------------------------ */
/* Misc helpers used by lessons                                        */
/* ------------------------------------------------------------------ */

/** GHZ state preparation on n qubits: H on q0 then a CNOT chain. */
export const ghzOps = (n: number): Operation[] => [single('H', 0), ...range(n - 1).map((q) => cnot(q, q + 1))];

/** Entanglement entropy of qubit 0 vs the rest. */
export const firstQubitEntropy = (state: StateVector, n: number): number => entanglementEntropy(state, [0], n);

/** Run steps of a circuit and report the probability of each basis state at every step. */
export const stepProbabilities = (ops: Operation[], n: number): number[][] => runCircuitSteps(ops, n).map(probabilities);

/* ------------------------------------------------------------------ */
/* CHSH with a noisy source                                            */
/* ------------------------------------------------------------------ */

/**
 * Werner state ρ = v·|Φ⁺⟩⟨Φ⁺| + (1 − v)·I/4: a Bell pair that survived with
 * visibility v, otherwise replaced by complete noise.
 */
export function wernerState(v: number): DensityMatrix {
  const bell = densityFromState(BELL_PAIR());
  return bell.map((row, i) => row.map((z, j) => c(v * z.re + (i === j ? (1 - v) / 4 : 0), v * z.im)));
}

/** E(a, b) = Tr(ρ · A(a) ⊗ B(b)) with A(a) = cos a·Z + sin a·X, expanded into Pauli terms. */
export function correlationDensity(rho: DensityMatrix, a: number, b: number): number {
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  return (
    ca * cb * expectationPauliDensity(rho, 'ZZ', 2) +
    ca * sb * expectationPauliDensity(rho, 'ZX', 2) +
    sa * cb * expectationPauliDensity(rho, 'XZ', 2) +
    sa * sb * expectationPauliDensity(rho, 'XX', 2)
  );
}

export function chshValueDensity(rho: DensityMatrix, g: ChshAngles): number {
  return correlationDensity(rho, g.a0, g.b0) + correlationDensity(rho, g.a0, g.b1) + correlationDensity(rho, g.a1, g.b0) - correlationDensity(rho, g.a1, g.b1);
}

/**
 * One round with a Werner source: with probability v the pair is a Bell pair,
 * otherwise it is the maximally mixed state, sampled as a uniformly random
 * basis state |ij⟩ (an exact decomposition of I/4). The engine measures either way.
 */
export function playChshRoundWerner(v: number, g: ChshAngles, rng: Rng = defaultRng): ChshRound {
  if (rng() < v) return playChshRound(BELL_PAIR(), g, rng);
  const k = Math.floor(rng() * 4);
  return playChshRound(basisState(k, 2), g, rng);
}

/* ------------------------------------------------------------------ */
/* Teleportation, step by step                                         */
/* ------------------------------------------------------------------ */

export interface TeleportStep {
  label: string;
  state: StateVector;
}

/**
 * Teleport ψ = α|0⟩ + β|1⟩ from q0 to q2. Measurement outcomes can be forced
 * (to explore each branch) or sampled. With `correct` false Bob skips his
 * X/Z fix-up, which shows why the two classical bits are needed.
 */
export function teleportWith(psi: StateVector, opts: { outcomes?: [0 | 1, 0 | 1]; correct?: boolean; rng?: Rng } = {}): {
  steps: TeleportStep[];
  m: [0 | 1, 0 | 1];
  bob: Vec3;
  fidelity: number;
} {
  const n = 3;
  const rng = opts.rng ?? defaultRng;
  const correct = opts.correct ?? true;
  let state = tensor(psi, zeroState(2));
  const steps: TeleportStep[] = [{ label: 'Alice holds ψ on q0', state }];
  const labels = ['H on q1', 'CNOT q1→q2: Alice and Bob share a Bell pair', 'CNOT q0→q1', 'H on q0'];
  [single('H', 1), cnot(1, 2), cnot(0, 1), single('H', 0)].forEach((op, i) => {
    state = runCircuit([op], n, state);
    steps.push({ label: labels[i], state });
  });
  const pick = (q: number, forced?: 0 | 1): 0 | 1 => {
    if (forced !== undefined) {
      const p1 = probabilities(state).reduce((s, p, i) => (i & (1 << (n - 1 - q)) ? s + p : s), 0);
      // Every branch of teleportation has probability 1/4, so a forced outcome is always possible.
      if ((forced === 1 ? p1 : 1 - p1) > 1e-12) {
        state = collapse(state, q, forced, n);
        return forced;
      }
    }
    const m = measureQubit(state, q, n, rng);
    state = m.state;
    return m.outcome;
  };
  const m0 = pick(0, opts.outcomes?.[0]);
  const m1 = pick(1, opts.outcomes?.[1]);
  steps.push({ label: `Alice measures q0 = ${m0}, q1 = ${m1} and phones Bob the two bits`, state });
  if (correct) {
    if (m1) state = applySingleQubitGate(state, X, 2, n);
    if (m0) state = applySingleQubitGate(state, Z, 2, n);
    steps.push({ label: `Bob applies ${m1 ? 'X' : ''}${m1 && m0 ? ' then ' : ''}${m0 ? 'Z' : ''}${!m0 && !m1 ? 'nothing (bits 00)' : ''}`, state });
  } else {
    steps.push({ label: 'Bob ignores the bits and applies nothing', state });
  }
  const bob = reducedBloch(state, 2, n);
  const rho = reducedDensityMatrix(state, 2, n);
  let f = 0;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) f += mul(mul(conj(psi[i]), rho[i][j]), psi[j]).re;
  return { steps, m: [m0, m1], bob, fidelity: f };
}

/** Teleportation with the measurements deferred: Bob's fix-ups become CNOT q1→q2 and CZ q0→q2. */
export const deferredTeleportOps = (): Operation[] => [single('H', 1), cnot(1, 2), cnot(0, 1), single('H', 0), cnot(1, 2), { kind: 'cz', control: 0, target: 2 }];
