/**
 * Pauli strings, expectation values and simple Hamiltonians.
 *
 * A Pauli string such as "ZX" has one letter per qubit (qubit 0 first), each
 * of I, X, Y, Z. Its expectation value ⟨ψ|P|ψ⟩ is always real and lies in
 * [−1, 1]. A Hamiltonian is a real-weighted sum of Pauli strings, and its
 * expectation is the energy that VQE minimizes.
 */
import { add, c, type Complex, conj, mul, ZERO } from './complex';
import { H, type Matrix2, X, Y, Z } from './gates';
import type { DensityMatrix } from './density';
import { probabilities, sampleFromProbabilities } from './measure';
import { defaultRng, type Rng } from './random';
import { applySingleQubitGate, type StateVector } from './statevector';

export type PauliLetter = 'I' | 'X' | 'Y' | 'Z';
export type PauliString = string;

const PAULI: Record<Exclude<PauliLetter, 'I'>, Matrix2> = { X, Y, Z };

function check(pauli: PauliString, n: number) {
  if (pauli.length !== n || !/^[IXYZ]+$/.test(pauli)) throw new Error(`Pauli string "${pauli}" must have ${n} letters from I, X, Y, Z`);
}

/** P|ψ⟩ for a Pauli string P. */
export function applyPauliString(state: StateVector, pauli: PauliString, n: number): StateVector {
  check(pauli, n);
  let s = state;
  for (let q = 0; q < n; q++) {
    const l = pauli[q] as PauliLetter;
    if (l !== 'I') s = applySingleQubitGate(s, PAULI[l], q, n);
  }
  return s;
}

function innerProduct(a: StateVector, b: StateVector): Complex {
  let acc = ZERO;
  for (let i = 0; i < a.length; i++) acc = add(acc, mul(conj(a[i]), b[i]));
  return acc;
}

/** ⟨ψ|P|ψ⟩ */
export function expectationPauli(state: StateVector, pauli: PauliString, n: number): number {
  return innerProduct(state, applyPauliString(state, pauli, n)).re;
}

/** Tr(ρ P) */
export function expectationPauliDensity(rho: DensityMatrix, pauli: PauliString, n: number): number {
  let tr = 0;
  for (let j = 0; j < rho.length; j++) {
    const basis = rho.map((_, i) => (i === j ? c(1) : ZERO));
    const col = applyPauliString(basis, pauli, n); // P|j⟩
    // (ρP)_{jj} = Σ_i ρ_{ji} P_{ij}
    let acc = ZERO;
    for (let i = 0; i < rho.length; i++) acc = add(acc, mul(rho[j][i], col[i]));
    tr += acc.re;
  }
  return tr;
}

export interface PauliTerm {
  coef: number;
  pauli: PauliString;
}
export type Hamiltonian = PauliTerm[];

/** ⟨ψ|H|ψ⟩ = Σ c_k ⟨ψ|P_k|ψ⟩ */
export function expectationHamiltonian(state: StateVector, h: Hamiltonian, n: number): number {
  return h.reduce((s, t) => s + t.coef * (/^I+$/.test(t.pauli) ? 1 : expectationPauli(state, t.pauli, n)), 0);
}

/** The full 2^n × 2^n matrix of H (column j = H|j⟩). */
export function hamiltonianMatrix(h: Hamiltonian, n: number): DensityMatrix {
  const dim = 1 << n;
  const cols = Array.from({ length: dim }, (_, j) => {
    const basis = Array.from({ length: dim }, (_, i) => (i === j ? c(1) : ZERO));
    return h.reduce<StateVector>(
      (acc, t) => {
        const v = applyPauliString(basis, t.pauli, n);
        return acc.map((z, i) => add(z, c(v[i].re * t.coef, v[i].im * t.coef)));
      },
      new Array(dim).fill(ZERO),
    );
  });
  return cols[0].map((_, i) => cols.map((col) => col[i]));
}

/**
 * Estimate ⟨P⟩ from measurement shots, as hardware must: rotate each X qubit
 * with H and each Y qubit with S†·H into the Z basis, measure, and average the
 * parity (−1)^(sum of measured bits on the non-identity qubits).
 */
export function estimatePauli(state: StateVector, pauli: PauliString, n: number, shots: number, rng: Rng = defaultRng): number {
  check(pauli, n);
  const Sdg: Matrix2 = [
    [c(1), ZERO],
    [ZERO, c(0, -1)],
  ];
  let s = state;
  for (let q = 0; q < n; q++) {
    if (pauli[q] === 'X') s = applySingleQubitGate(s, H, q, n);
    if (pauli[q] === 'Y') s = applySingleQubitGate(applySingleQubitGate(s, Sdg, q, n), H, q, n);
  }
  const counts = sampleFromProbabilities(probabilities(s), shots, rng);
  let mask = 0;
  for (let q = 0; q < n; q++) if (pauli[q] !== 'I') mask |= 1 << (n - 1 - q);
  let total = 0;
  counts.forEach((k, i) => {
    let v = i & mask;
    let parity = 0;
    while (v) {
      parity ^= v & 1;
      v >>= 1;
    }
    total += parity ? -k : k;
  });
  return total / shots;
}
