/**
 * Whole-circuit unitaries, used to check challenge solutions exactly: two
 * circuits are equivalent when they agree on every basis input up to one
 * shared global phase.
 */
import { abs2, add, type Complex, conj, mul, ZERO } from './complex';
import { runCircuit, type Operation } from './circuit';
import { basisState, type StateVector } from './statevector';

/** Column j is the circuit's output on basis state |j⟩. */
export function circuitUnitary(ops: Operation[], n: number): StateVector[] {
  return Array.from({ length: 1 << n }, (_, j) => runCircuit(ops, n, basisState(j, n)));
}

/**
 * |Tr(U†V)| / 2^n equals 1 exactly when V = e^{iγ} U. Returns that overlap,
 * in [0, 1], computed from the columns.
 */
export function unitaryOverlap(u: StateVector[], v: StateVector[]): number {
  let tr: Complex = ZERO;
  for (let j = 0; j < u.length; j++) for (let i = 0; i < u.length; i++) tr = add(tr, mul(conj(u[j][i]), v[j][i]));
  return Math.sqrt(abs2(tr)) / u.length;
}

export const circuitsEquivalent = (a: Operation[], b: Operation[], n: number, eps = 1e-9): boolean =>
  unitaryOverlap(circuitUnitary(a, n), circuitUnitary(b, n)) > 1 - eps;

/** Discrete Fourier transform of the amplitude vector, used to check the QFT circuit. */
export function dft(state: StateVector, inverse = false): StateVector {
  const N = state.length;
  const sign = inverse ? -1 : 1;
  return Array.from({ length: N }, (_, y) => {
    let re = 0;
    let im = 0;
    for (let x = 0; x < N; x++) {
      const ang = (sign * 2 * Math.PI * x * y) / N;
      const a = state[x];
      re += a.re * Math.cos(ang) - a.im * Math.sin(ang);
      im += a.re * Math.sin(ang) + a.im * Math.cos(ang);
    }
    return { re: re / Math.sqrt(N), im: im / Math.sqrt(N) };
  });
}
