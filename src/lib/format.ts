import { abs2, basisLabel, formatComplex, type StateVector } from '../engine';

/** Shared display helpers. */
export const pct = (p: number, digits = 1): string => `${(p * 100).toFixed(digits)}%`;

export const num = (x: number, digits = 3): string => {
  const v = Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x;
  return v.toFixed(digits);
};

/** Map a phase in radians to an HSL colour (phase wheel): 0 -> indigo, pi -> orange. */
export function phaseColor(phase: number): string {
  const deg = ((phase * 180) / Math.PI + 360) % 360;
  return `hsl(${(240 + deg) % 360} 70% 55%)`;
}

export const ket = (label: string): string => `|${label}⟩`;


/** Write a state as a sum of kets, skipping zero amplitudes, e.g. "0.707|00⟩ + 0.707|11⟩". */
export function stateToKet(state: StateVector, digits = 2): string {
  const n = Math.round(Math.log2(state.length));
  const terms = state
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => abs2(a) > 1e-9)
    .map(({ a, i }) => {
      const coef = formatComplex(a, digits);
      const wrapped = a.re !== 0 && Math.abs(a.im) > 10 ** -(digits + 1) && Math.abs(a.re) > 10 ** -(digits + 1) ? `(${coef})` : coef;
      return `${wrapped}|${basisLabel(i, n)}⟩`;
    });
  return terms.join(' + ').replace(/\+ −/g, '− ').replace(/\+ -/g, '− ') || '0';
}
