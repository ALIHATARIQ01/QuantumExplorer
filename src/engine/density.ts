/**
 * n-qubit density matrices, partial trace and noisy circuits.
 *
 * ρ is a 2^n × 2^n complex matrix (row-major arrays) with the same basis order
 * as state vectors (qubit 0 = most significant bit). A unitary acts as
 * ρ → U ρ U†; we never build U: applying an operation to every column of ρ
 * gives Uρ, and applying it again to every column of (Uρ)† gives U ρ U†.
 * The cost is O(4^n) per gate, so noisy simulation is limited to
 * MAX_DENSITY_QUBITS qubits to keep the UI responsive.
 */
import { add, c, type Complex, conj, mul, ZERO, abs2 } from './complex';
import { applyOperation, operationQubits, type Operation } from './circuit';
import type { Matrix2 } from './gates';
import { krausFor, type NoiseType } from './noise';
import { applySingleQubitGate, qubitMask, type StateVector } from './statevector';

export type DensityMatrix = Complex[][];

export const MAX_DENSITY_QUBITS = 6;

export const dimOf = (rho: DensityMatrix): number => Math.round(Math.log2(rho.length));

/** |ψ⟩⟨ψ| */
export function densityFromState(state: StateVector): DensityMatrix {
  return state.map((a) => state.map((b) => mul(a, conj(b))));
}

const conjTranspose = (m: DensityMatrix): DensityMatrix => m.map((_, i) => m.map((row) => conj(row[i])));
const columns = (m: DensityMatrix): StateVector[] => m.map((_, j) => m.map((row) => row[j]));
const fromColumns = (cols: StateVector[]): DensityMatrix => cols[0].map((_, i) => cols.map((col) => col[i]));

/** Left-multiply ρ by the linear map f (applied to each column). */
function leftApply(rho: DensityMatrix, f: (v: StateVector) => StateVector): DensityMatrix {
  return fromColumns(columns(rho).map(f));
}

/** ρ → A ρ A† for the linear map A given as a vector transform f. */
function sandwich(rho: DensityMatrix, f: (v: StateVector) => StateVector): DensityMatrix {
  return conjTranspose(leftApply(conjTranspose(leftApply(rho, f)), f));
}

export function assertDensityQubits(n: number): void {
  if (n > MAX_DENSITY_QUBITS) throw new RangeError(`Density-matrix simulation supports up to ${MAX_DENSITY_QUBITS} qubits, got ${n}`);
}

/** ρ → U ρ U† for a circuit operation. */
export function applyOperationToDensity(rho: DensityMatrix, op: Operation, n: number): DensityMatrix {
  assertDensityQubits(n);
  return sandwich(rho, (v) => applyOperation(v, op, n));
}

function addM(a: DensityMatrix, b: DensityMatrix): DensityMatrix {
  return a.map((row, i) => row.map((z, j) => add(z, b[i][j])));
}

/** Apply a single-qubit channel with Kraus operators {K} to one qubit: ρ → Σ K ρ K†. */
export function applyKrausToQubit(rho: DensityMatrix, kraus: Matrix2[], qubit: number, n: number): DensityMatrix {
  assertDensityQubits(n);
  return kraus.map((k) => sandwich(rho, (v) => applySingleQubitGate(v, k, qubit, n))).reduce(addM);
}

export const applyNoiseToQubit = (rho: DensityMatrix, type: NoiseType, p: number, qubit: number, n: number): DensityMatrix =>
  p <= 0 ? rho : applyKrausToQubit(rho, krausFor(type, p), qubit, n);

export const traceOf = (rho: DensityMatrix): number => rho.reduce((s, row, i) => s + row[i].re, 0);

/** Diagonal of ρ: measurement probabilities in the computational basis. */
export const densityDiagonal = (rho: DensityMatrix): number[] => rho.map((row, i) => Math.max(0, row[i].re));

/** Tr(ρ²): 1 for a pure state, 1/2^n for the maximally mixed state. */
export function purityOf(rho: DensityMatrix): number {
  // Tr(ρ²) = Σ_ij |ρ_ij|² because ρ is Hermitian.
  let s = 0;
  for (const row of rho) for (const z of row) s += abs2(z);
  return s;
}

/** ⟨ψ|ρ|ψ⟩: how close a (noisy) state is to the ideal pure state ψ. */
export function fidelityWithPure(rho: DensityMatrix, psi: StateVector): number {
  let acc = ZERO;
  for (let i = 0; i < psi.length; i++) {
    let row = ZERO;
    for (let j = 0; j < psi.length; j++) row = add(row, mul(rho[i][j], psi[j]));
    acc = add(acc, mul(conj(psi[i]), row));
  }
  return acc.re;
}

/**
 * Partial trace: keep the listed qubits (in the given order) and sum over the
 * rest. ρ_A[a, a'] = Σ_r ρ[(a, r), (a', r)].
 */
export function partialTrace(rho: DensityMatrix, keep: number[], n: number): DensityMatrix {
  const k = keep.length;
  const dimK = 1 << k;
  const traced = Array.from({ length: n }, (_, q) => q).filter((q) => !keep.includes(q));
  const out: DensityMatrix = Array.from({ length: dimK }, () => new Array(dimK).fill(ZERO));
  // Map (kept bits a, traced bits r) to a full basis index.
  const index = (a: number, r: number): number => {
    let i = 0;
    keep.forEach((q, b) => {
      if ((a >> (k - 1 - b)) & 1) i |= qubitMask(q, n);
    });
    traced.forEach((q, b) => {
      if ((r >> (traced.length - 1 - b)) & 1) i |= qubitMask(q, n);
    });
    return i;
  };
  for (let a = 0; a < dimK; a++)
    for (let a2 = 0; a2 < dimK; a2++) {
      let acc = ZERO;
      for (let r = 0; r < 1 << traced.length; r++) acc = add(acc, rho[index(a, r)][index(a2, r)]);
      out[a][a2] = acc;
    }
  return out;
}

/** Partial trace straight from a pure state (no need to build the full ρ). */
export function reducedDensity(state: StateVector, keep: number[], n: number): DensityMatrix {
  const k = keep.length;
  const dimK = 1 << k;
  const traced = Array.from({ length: n }, (_, q) => q).filter((q) => !keep.includes(q));
  const out: DensityMatrix = Array.from({ length: dimK }, () => new Array(dimK).fill(ZERO));
  const index = (a: number, r: number): number => {
    let i = 0;
    keep.forEach((q, b) => {
      if ((a >> (k - 1 - b)) & 1) i |= qubitMask(q, n);
    });
    traced.forEach((q, b) => {
      if ((r >> (traced.length - 1 - b)) & 1) i |= qubitMask(q, n);
    });
    return i;
  };
  for (let r = 0; r < 1 << traced.length; r++)
    for (let a = 0; a < dimK; a++) {
      const x = state[index(a, r)];
      if (x.re === 0 && x.im === 0) continue;
      for (let a2 = 0; a2 < dimK; a2++) out[a][a2] = add(out[a][a2], mul(x, conj(state[index(a2, r)])));
    }
  return out;
}

/**
 * Eigenvalues of a Hermitian matrix. H = A + iB is embedded in the real
 * symmetric matrix [[A, −B], [B, A]], whose eigenvalues are those of H, each
 * twice; the real matrix is diagonalized with cyclic Jacobi rotations.
 */
export function hermitianEigenvalues(m: DensityMatrix): number[] {
  const d = m.length;
  const N = 2 * d;
  const a: number[][] = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (_, j) => {
      const z = m[i % d][j % d];
      if (i < d && j < d) return z.re;
      if (i >= d && j >= d) return z.re;
      if (i < d && j >= d) return -z.im;
      return z.im;
    }),
  );
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < N; p++) for (let q = p + 1; q < N; q++) off += a[p][q] ** 2;
    if (off < 1e-22) break;
    for (let p = 0; p < N; p++)
      for (let q = p + 1; q < N; q++) {
        if (Math.abs(a[p][q]) < 1e-15) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const cs = 1 / Math.sqrt(t * t + 1);
        const sn = t * cs;
        for (let k = 0; k < N; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = cs * akp - sn * akq;
          a[k][q] = sn * akp + cs * akq;
        }
        for (let k = 0; k < N; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = cs * apk - sn * aqk;
          a[q][k] = sn * apk + cs * aqk;
        }
      }
  }
  const all = a.map((row, i) => row[i]).sort((x, y) => x - y);
  // Every eigenvalue appears twice: take every other one.
  return all.filter((_, i) => i % 2 === 0);
}

/** Von Neumann entropy S(ρ) = −Σ λ log₂ λ, in bits. 0 for pure states; 1 for a maximally mixed qubit. */
export function vonNeumannEntropy(rho: DensityMatrix): number {
  return hermitianEigenvalues(rho).reduce((s, l) => (l > 1e-12 ? s - l * Math.log2(l) : s), 0);
}

/** Entanglement entropy of a subsystem of a pure state, in bits. */
export const entanglementEntropy = (state: StateVector, keep: number[], n: number): number => vonNeumannEntropy(reducedDensity(state, keep, n));

export interface NoiseModel {
  type: NoiseType;
  /** Error probability applied to every qubit an operation touches, after the operation. */
  p: number;
  /** Probability that a measured bit is reported flipped. */
  readout?: number;
}

/** Run a circuit with noise after every gate. Returns ρ after each step (index 0 = initial). */
export function runNoisyCircuitSteps(ops: Operation[], n: number, noise: NoiseModel, initial?: StateVector): DensityMatrix[] {
  assertDensityQubits(n);
  const start = initial ?? Array.from({ length: 1 << n }, (_, i) => (i === 0 ? c(1) : ZERO));
  const out = [densityFromState(start)];
  for (const op of ops) {
    let rho = applyOperationToDensity(out[out.length - 1], op, n);
    for (const q of operationQubits(op)) rho = applyNoiseToQubit(rho, noise.type, noise.p, q, n);
    out.push(rho);
  }
  return out;
}

export const runNoisyCircuit = (ops: Operation[], n: number, noise: NoiseModel, initial?: StateVector): DensityMatrix =>
  runNoisyCircuitSteps(ops, n, noise, initial).at(-1)!;

/** Measurement probabilities including symmetric readout error on every bit. */
export function noisyProbabilities(rho: DensityMatrix, readout = 0): number[] {
  let probs = densityDiagonal(rho);
  if (readout <= 0) return probs;
  const n = dimOf(rho);
  for (let q = 0; q < n; q++) {
    const mask = qubitMask(q, n);
    probs = probs.map((p, i) => (1 - readout) * p + readout * probs[i ^ mask]);
  }
  return probs;
}
