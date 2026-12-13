/**
 * Bloch-sphere geometry.
 *
 * A pure qubit a|0> + b|1> maps to the unit vector
 *   x = 2 Re(a* b),  y = 2 Im(a* b),  z = |a|^2 − |b|^2.
 * A mixed state (density matrix rho) maps to a vector of length < 1 via
 *   rho = (I + x X + y Y + z Z) / 2.
 */
import { abs2, add, c, type Complex, conj, mul, polar, ZERO } from './complex';
import { qubitMask, type StateVector } from './statevector';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Density2 = [[Complex, Complex], [Complex, Complex]];

export function blochFromAmplitudes(a: Complex, b: Complex): Vec3 {
  const ab = mul(conj(a), b);
  return { x: 2 * ab.re, y: 2 * ab.im, z: abs2(a) - abs2(b) };
}

export function blochFromState(state: StateVector): Vec3 {
  if (state.length !== 2) throw new Error('blochFromState expects a single-qubit state');
  return blochFromAmplitudes(state[0], state[1]);
}

/**
 * Inverse map for pure states using polar angles theta (from +z) and phi
 * (from +x): |psi> = cos(theta/2)|0> + e^{i phi} sin(theta/2)|1>.
 * The global phase is fixed so that alpha is real and non-negative.
 */
export function stateFromAngles(theta: number, phi: number): StateVector {
  return [polar(Math.cos(theta / 2), 0), polar(Math.sin(theta / 2), phi)];
}

export function anglesFromVector(v: Vec3): { theta: number; phi: number } {
  const r = vectorLength(v);
  if (r < 1e-12) return { theta: 0, phi: 0 };
  return { theta: Math.acos(Math.max(-1, Math.min(1, v.z / r))), phi: Math.atan2(v.y, v.x) };
}

export const vectorLength = (v: Vec3): number => Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);

/**
 * Reduced density matrix of one qubit, obtained by tracing out all others:
 * rho_{ab} = sum over the other bits r of psi[a,r] · conj(psi[b,r]).
 */
export function reducedDensityMatrix(state: StateVector, qubit: number, n: number): Density2 {
  const mask = qubitMask(qubit, n);
  let r00 = 0;
  let r11 = 0;
  let r01: Complex = ZERO;
  for (let i = 0; i < state.length; i++) {
    if (i & mask) continue;
    const a0 = state[i];
    const a1 = state[i | mask];
    r00 += abs2(a0);
    r11 += abs2(a1);
    r01 = add(r01, mul(a0, conj(a1)));
  }
  return [
    [c(r00), r01],
    [conj(r01), c(r11)],
  ];
}

/** Bloch vector of a 2x2 density matrix: x = 2Re(rho01), y = −2Im(rho01), z = rho00 − rho11. */
export function blochFromDensity(rho: Density2): Vec3 {
  return { x: 2 * rho[0][1].re, y: -2 * rho[0][1].im, z: rho[0][0].re - rho[1][1].re };
}

/** Reduced Bloch vector for one qubit of a (possibly entangled) n-qubit state. Shorter than 1 if entangled. */
export function reducedBloch(state: StateVector, qubit: number, n: number): Vec3 {
  return blochFromDensity(reducedDensityMatrix(state, qubit, n));
}
