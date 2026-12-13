/**
 * Minimal complex-number arithmetic. All functions are pure and return new
 * objects, so engine states can be treated as immutable values by React.
 */
export interface Complex {
  re: number;
  im: number;
}

export const c = (re: number, im = 0): Complex => ({ re, im });

export const ZERO: Complex = c(0, 0);
export const ONE: Complex = c(1, 0);
export const I: Complex = c(0, 1);

export const add = (a: Complex, b: Complex): Complex => c(a.re + b.re, a.im + b.im);
export const sub = (a: Complex, b: Complex): Complex => c(a.re - b.re, a.im - b.im);

/** (a + bi)(c + di) = (ac - bd) + (ad + bc)i */
export const mul = (a: Complex, b: Complex): Complex =>
  c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);

export const conj = (a: Complex): Complex => c(a.re, -a.im);
export const scale = (a: Complex, k: number): Complex => c(a.re * k, a.im * k);
export const neg = (a: Complex): Complex => c(-a.re, -a.im);

/** Squared magnitude |a|^2. This is the Born-rule probability of an amplitude. */
export const abs2 = (a: Complex): number => a.re * a.re + a.im * a.im;
export const abs = (a: Complex): number => Math.sqrt(abs2(a));

/** Phase angle in (-pi, pi]. */
export const arg = (a: Complex): number => Math.atan2(a.im, a.re);

/** e^{i theta} = cos(theta) + i sin(theta) */
export const expi = (theta: number): Complex => c(Math.cos(theta), Math.sin(theta));

/** Magnitude/phase constructor. */
export const polar = (r: number, theta: number): Complex => scale(expi(theta), r);

export const approxEqual = (a: Complex, b: Complex, eps = 1e-9): boolean =>
  Math.abs(a.re - b.re) < eps && Math.abs(a.im - b.im) < eps;

/** Human-readable formatting, e.g. "0.707", "-0.5i", "0.5+0.5i". */
export function formatComplex(a: Complex, digits = 3): string {
  const clean = (x: number) => (Math.abs(x) < 10 ** -(digits + 1) ? 0 : x);
  const re = clean(a.re);
  const im = clean(a.im);
  const f = (x: number) => Number(x.toFixed(digits)).toString();
  // Write ±1·i as ±i.
  const imag = (x: number) => (f(x) === '1' ? 'i' : f(x) === '-1' ? '-i' : `${f(x)}i`);
  if (im === 0) return f(re);
  if (re === 0) return imag(im);
  return `${f(re)}${im < 0 ? '−' : '+'}${imag(Math.abs(im))}`;
}
