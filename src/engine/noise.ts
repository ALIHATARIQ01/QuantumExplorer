/**
 * Single-qubit density-matrix simulation with noise channels.
 *
 * A channel is a set of Kraus operators {K_k} with sum_k K_k† K_k = I, and
 * acts as rho -> sum_k K_k rho K_k†. Pure states have a Bloch vector of length
 * 1; noise produces mixed states whose Bloch vector lies inside the sphere.
 */
import { add, c, type Complex, conj, mul, ZERO } from './complex';
import { blochFromDensity, type Density2, type Vec3 } from './bloch';
import { Id, type Matrix2, X, Y, Z } from './gates';

export type NoiseType = 'depolarizing' | 'dephasing' | 'amplitude-damping';

export const NOISE_LABELS: Record<NoiseType, string> = {
  depolarizing: 'Depolarizing',
  dephasing: 'Dephasing',
  'amplitude-damping': 'Amplitude damping',
};

const scaleM = (m: Matrix2, k: number): Matrix2 =>
  m.map((row) => row.map((z) => c(z.re * k, z.im * k))) as Matrix2;

function dagger(m: Matrix2): Matrix2 {
  return [
    [conj(m[0][0]), conj(m[1][0])],
    [conj(m[0][1]), conj(m[1][1])],
  ];
}

function mm(a: Matrix2, b: Matrix2): Matrix2 {
  const e = (i: number, j: number) => add(mul(a[i][0], b[0][j]), mul(a[i][1], b[1][j]));
  return [
    [e(0, 0), e(0, 1)],
    [e(1, 0), e(1, 1)],
  ];
}

function madd(a: Matrix2, b: Matrix2): Matrix2 {
  return [
    [add(a[0][0], b[0][0]), add(a[0][1], b[0][1])],
    [add(a[1][0], b[1][0]), add(a[1][1], b[1][1])],
  ];
}

/** |psi><psi| for psi = a|0> + b|1>. */
export function pureDensity(a: Complex, b: Complex): Density2 {
  return [
    [mul(a, conj(a)), mul(a, conj(b))],
    [mul(b, conj(a)), mul(b, conj(b))],
  ];
}

/** rho -> U rho U† */
export function applyUnitaryToDensity(rho: Density2, u: Matrix2): Density2 {
  return mm(mm(u, rho), dagger(u));
}

/** rho -> sum_k K_k rho K_k† */
export function applyKraus(rho: Density2, kraus: Matrix2[]): Density2 {
  const zero: Matrix2 = [
    [ZERO, ZERO],
    [ZERO, ZERO],
  ];
  return kraus.reduce((acc, k) => madd(acc, mm(mm(k, rho), dagger(k))), zero);
}

/**
 * Depolarizing channel with probability p: rho -> (1 − p) rho + p I/2.
 * Kraus: sqrt(1 − 3p/4) I, sqrt(p/4) X, sqrt(p/4) Y, sqrt(p/4) Z.
 * Shrinks the Bloch vector uniformly by (1 − p).
 */
export function depolarizingKraus(p: number): Matrix2[] {
  return [scaleM(Id, Math.sqrt(1 - (3 * p) / 4)), scaleM(X, Math.sqrt(p / 4)), scaleM(Y, Math.sqrt(p / 4)), scaleM(Z, Math.sqrt(p / 4))];
}

/**
 * Dephasing (phase-flip) channel: Kraus sqrt(1 − p/2) I, sqrt(p/2) Z.
 * Off-diagonal coherences are multiplied by (1 − p); populations are kept,
 * so the Bloch vector shrinks toward the z-axis.
 */
export function dephasingKraus(p: number): Matrix2[] {
  return [scaleM(Id, Math.sqrt(1 - p / 2)), scaleM(Z, Math.sqrt(p / 2))];
}

/**
 * Amplitude damping with decay probability gamma (energy loss |1> -> |0>):
 * K0 = [[1, 0], [0, sqrt(1 − gamma)]], K1 = [[0, sqrt(gamma)], [0, 0]].
 * The Bloch vector is pulled toward the north pole |0>.
 */
export function amplitudeDampingKraus(gamma: number): Matrix2[] {
  return [
    [
      [c(1), ZERO],
      [ZERO, c(Math.sqrt(1 - gamma))],
    ],
    [
      [ZERO, c(Math.sqrt(gamma))],
      [ZERO, ZERO],
    ],
  ];
}

export function krausFor(type: NoiseType, strength: number): Matrix2[] {
  const p = Math.max(0, Math.min(1, strength));
  switch (type) {
    case 'depolarizing':
      return depolarizingKraus(p);
    case 'dephasing':
      return dephasingKraus(p);
    case 'amplitude-damping':
      return amplitudeDampingKraus(p);
  }
}

export function applyNoise(rho: Density2, type: NoiseType, strength: number): Density2 {
  return applyKraus(rho, krausFor(type, strength));
}

/** Check sum_k K_k† K_k = I (completeness), within eps. */
export function isTracePreserving(kraus: Matrix2[], eps = 1e-9): boolean {
  const zero: Matrix2 = [
    [ZERO, ZERO],
    [ZERO, ZERO],
  ];
  const s = kraus.reduce((acc, k) => madd(acc, mm(dagger(k), k)), zero);
  return (
    Math.abs(s[0][0].re - 1) < eps &&
    Math.abs(s[1][1].re - 1) < eps &&
    Math.abs(s[0][1].re) < eps &&
    Math.abs(s[0][1].im) < eps &&
    Math.abs(s[0][0].im) < eps &&
    Math.abs(s[1][1].im) < eps
  );
}

export const trace = (rho: Density2): number => rho[0][0].re + rho[1][1].re;

/** Measurement probabilities [P(0), P(1)] are the diagonal of rho. */
export const densityProbabilities = (rho: Density2): [number, number] => [rho[0][0].re, rho[1][1].re];

/** Purity Tr(rho^2) = (1 + |r|^2) / 2: 1 for pure states, 1/2 for maximally mixed. */
export function purity(rho: Density2): number {
  const sq = mm(rho, rho);
  return sq[0][0].re + sq[1][1].re;
}

export const densityBloch = (rho: Density2): Vec3 => blochFromDensity(rho);
