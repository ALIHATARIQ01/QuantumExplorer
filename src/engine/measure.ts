/**
 * Measurement in the computational basis, following the Born rule:
 * P(outcome i) = |amplitude_i|^2.
 */
import { abs2, scale, ZERO } from './complex';
import { defaultRng, type Rng } from './random';
import { qubitMask, type StateVector } from './statevector';

export function probabilities(state: StateVector): number[] {
  return state.map(abs2);
}

/** Pick one index from a discrete distribution using a single uniform draw. */
export function sampleIndex(probs: number[], rng: Rng = defaultRng): number {
  const r = rng();
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (r < acc) return i;
  }
  // Floating-point rounding can leave acc slightly below 1: return the last non-zero outcome.
  for (let i = probs.length - 1; i >= 0; i--) if (probs[i] > 0) return i;
  return probs.length - 1;
}

/**
 * Measure the full register `shots` times (each shot on a fresh copy of the
 * state) and return counts per basis index.
 */
export function sample(state: StateVector, shots: number, rng: Rng = defaultRng): number[] {
  return sampleFromProbabilities(probabilities(state), shots, rng);
}

export function sampleFromProbabilities(probs: number[], shots: number, rng: Rng = defaultRng): number[] {
  const counts = new Array(probs.length).fill(0);
  for (let s = 0; s < shots; s++) counts[sampleIndex(probs, rng)]++;
  return counts;
}

/** Probability that measuring `qubit` gives 1. */
export function probabilityOfOne(state: StateVector, qubit: number, n: number): number {
  const mask = qubitMask(qubit, n);
  let p = 0;
  for (let i = 0; i < state.length; i++) if (i & mask) p += abs2(state[i]);
  return p;
}

export interface QubitMeasurement {
  outcome: 0 | 1;
  /** Probability with which this outcome occurred. */
  probability: number;
  /** Post-measurement state, renormalized. */
  state: StateVector;
}

/**
 * Measure a single qubit and collapse the state: amplitudes inconsistent with
 * the outcome are zeroed and the rest are rescaled by 1/sqrt(P(outcome)).
 * Other qubits that were entangled with it change too.
 */
export function measureQubit(state: StateVector, qubit: number, n: number, rng: Rng = defaultRng): QubitMeasurement {
  const p1 = probabilityOfOne(state, qubit, n);
  const outcome: 0 | 1 = rng() < p1 ? 1 : 0;
  return { outcome, probability: outcome ? p1 : 1 - p1, state: collapse(state, qubit, outcome, n) };
}

/** Project onto `qubit = outcome` and renormalize (deterministic). */
export function collapse(state: StateVector, qubit: number, outcome: 0 | 1, n: number): StateVector {
  const mask = qubitMask(qubit, n);
  const p = outcome ? probabilityOfOne(state, qubit, n) : 1 - probabilityOfOne(state, qubit, n);
  if (p <= 1e-15) throw new Error(`Outcome ${outcome} has zero probability`);
  const k = 1 / Math.sqrt(p);
  return state.map((a, i) => (((i & mask) !== 0) === (outcome === 1) ? scale(a, k) : ZERO));
}
