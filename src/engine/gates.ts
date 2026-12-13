/**
 * Gate definitions. Single-qubit gates are 2x2 complex matrices stored as
 * [[m00, m01], [m10, m11]]. Two-qubit gates (CNOT, CZ, SWAP) are applied by
 * dedicated routines in statevector.ts; their 4x4 matrices are provided here
 * for display in the lessons.
 */
import { add, c, type Complex, expi, mul, ZERO, ONE } from './complex';

export type Matrix2 = [[Complex, Complex], [Complex, Complex]];
export type Matrix4 = Complex[][];

const s = Math.SQRT1_2;

export const Id: Matrix2 = [
  [ONE, ZERO],
  [ZERO, ONE],
];
/** Pauli-X (bit flip). */
export const X: Matrix2 = [
  [ZERO, ONE],
  [ONE, ZERO],
];
/** Pauli-Y = [[0, -i], [i, 0]]. */
export const Y: Matrix2 = [
  [ZERO, c(0, -1)],
  [c(0, 1), ZERO],
];
/** Pauli-Z (phase flip). */
export const Z: Matrix2 = [
  [ONE, ZERO],
  [ZERO, c(-1)],
];
/** Hadamard: maps |0> -> |+>, |1> -> |->. */
export const H: Matrix2 = [
  [c(s), c(s)],
  [c(s), c(-s)],
];
/** S = sqrt(Z): adds a quarter-turn phase to |1>. */
export const S: Matrix2 = [
  [ONE, ZERO],
  [ZERO, c(0, 1)],
];
/** T = sqrt(S): adds an eighth-turn (pi/4) phase to |1>. */
export const T: Matrix2 = [
  [ONE, ZERO],
  [ZERO, expi(Math.PI / 4)],
];

/** Rx(theta) = exp(-i theta X / 2): rotation about the Bloch x-axis. */
export function Rx(theta: number): Matrix2 {
  const co = Math.cos(theta / 2);
  const si = Math.sin(theta / 2);
  return [
    [c(co), c(0, -si)],
    [c(0, -si), c(co)],
  ];
}

/** Ry(theta) = exp(-i theta Y / 2): rotation about the Bloch y-axis (real matrix). */
export function Ry(theta: number): Matrix2 {
  const co = Math.cos(theta / 2);
  const si = Math.sin(theta / 2);
  return [
    [c(co), c(-si)],
    [c(si), c(co)],
  ];
}

/** Rz(theta) = exp(-i theta Z / 2) = diag(e^{-i theta/2}, e^{i theta/2}). */
export function Rz(theta: number): Matrix2 {
  return [
    [expi(-theta / 2), ZERO],
    [ZERO, expi(theta / 2)],
  ];
}

/** Phase gate P(λ) = diag(1, e^{iλ}): adds phase λ to |1⟩ only. P(π/2) = S, P(π/4) = T. */
export function Phase(lambda: number): Matrix2 {
  return [
    [ONE, ZERO],
    [ZERO, expi(lambda)],
  ];
}

const r = (...xs: number[]): Complex[] => xs.map((x) => c(x));

/** CNOT with control = first (left) qubit, basis order |00>,|01>,|10>,|11>. */
export const CNOT_MATRIX: Matrix4 = [r(1, 0, 0, 0), r(0, 1, 0, 0), r(0, 0, 0, 1), r(0, 0, 1, 0)];
export const CZ_MATRIX: Matrix4 = [r(1, 0, 0, 0), r(0, 1, 0, 0), r(0, 0, 1, 0), r(0, 0, 0, -1)];
export const SWAP_MATRIX: Matrix4 = [r(1, 0, 0, 0), r(0, 0, 1, 0), r(0, 1, 0, 0), r(0, 0, 0, 1)];

/** CP(θ) = diag(1, 1, 1, e^{iθ}). */
export function cpMatrix(theta: number): Matrix4 {
  return [r(1, 0, 0, 0), r(0, 1, 0, 0), r(0, 0, 1, 0), [ZERO, ZERO, ZERO, expi(theta)]];
}

export type FixedSingleGate = 'X' | 'Y' | 'Z' | 'H' | 'S' | 'T';
export type RotationGate = 'Rx' | 'Ry' | 'Rz' | 'P';
export type SingleGateName = FixedSingleGate | RotationGate;
export type TwoQubitGateName = 'CNOT' | 'CZ' | 'SWAP' | 'CP';
export type MultiQubitGateName = 'CCX' | 'QFT' | 'IQFT';
export type GateName = SingleGateName | TwoQubitGateName | MultiQubitGateName;

export const FIXED_GATES: Record<FixedSingleGate, Matrix2> = { X, Y, Z, H, S, T };

/** Look up the 2x2 matrix of any single-qubit gate (rotations need an angle). */
export function singleGateMatrix(name: SingleGateName, theta = 0): Matrix2 {
  switch (name) {
    case 'Rx':
      return Rx(theta);
    case 'Ry':
      return Ry(theta);
    case 'Rz':
      return Rz(theta);
    case 'P':
      return Phase(theta);
    default:
      return FIXED_GATES[name];
  }
}

/** Matrix product a·b of two 2x2 matrices (apply b first, then a). */
export function matmul2(a: Matrix2, b: Matrix2): Matrix2 {
  const m = (i: number, j: number): Complex => add(mul(a[i][0], b[0][j]), mul(a[i][1], b[1][j]));
  return [
    [m(0, 0), m(0, 1)],
    [m(1, 0), m(1, 1)],
  ];
}

/** Short descriptions used by the UI. */
export const GATE_INFO: Record<GateName, string> = {
  X: 'Bit flip: swaps |0⟩ and |1⟩ (180° about x).',
  Y: 'Bit and phase flip (180° about y).',
  Z: 'Phase flip: |1⟩ → −|1⟩ (180° about z).',
  H: 'Hadamard: creates superposition (180° about the x+z diagonal).',
  S: 'Phase gate: |1⟩ → i|1⟩ (90° about z).',
  T: 'π/8 gate: |1⟩ → e^{iπ/4}|1⟩ (45° about z).',
  Rx: 'Rotation by θ about the x-axis.',
  Ry: 'Rotation by θ about the y-axis.',
  Rz: 'Rotation by θ about the z-axis.',
  P: 'Phase gate P(λ): |1⟩ → e^{iλ}|1⟩, |0⟩ unchanged.',
  CNOT: 'Flips the target if the control is |1⟩.',
  CZ: 'Adds a −1 phase when both qubits are |1⟩.',
  SWAP: 'Exchanges the states of two qubits.',
  CP: 'Controlled phase: adds e^{iθ} when both qubits are |1⟩. CP(π) = CZ.',
  CCX: 'Toffoli: flips the target only if both controls are |1⟩.',
  QFT: 'Quantum Fourier transform on a block of qubits (H, CP and SWAP gates).',
  IQFT: 'Inverse quantum Fourier transform: undoes the QFT.',
};

/**
 * Rotation by `angle` about a unit axis (nx, ny, nz) on the Bloch sphere:
 * R_n(angle) = cos(angle/2) I − i sin(angle/2) (nx X + ny Y + nz Z).
 * Used to animate a gate as a continuous rotation.
 */
export function rotation(axis: { x: number; y: number; z: number }, angle: number): Matrix2 {
  const len = Math.hypot(axis.x, axis.y, axis.z);
  const nx = axis.x / len;
  const ny = axis.y / len;
  const nz = axis.z / len;
  const co = Math.cos(angle / 2);
  const si = Math.sin(angle / 2);
  // −i si (nx X + ny Y + nz Z) expanded entry by entry.
  return [
    [c(co, -si * nz), c(-si * ny, -si * nx)],
    [c(si * ny, -si * nx), c(co, si * nz)],
  ];
}

/**
 * Every fixed single-qubit gate equals, up to a global phase, a rotation of the
 * Bloch sphere. H is a half-turn about the axis halfway between x and z.
 */
export const GATE_ROTATIONS: Record<FixedSingleGate, { axis: { x: number; y: number; z: number }; angle: number; axisLabel: string }> = {
  X: { axis: { x: 1, y: 0, z: 0 }, angle: Math.PI, axisLabel: 'x' },
  Y: { axis: { x: 0, y: 1, z: 0 }, angle: Math.PI, axisLabel: 'y' },
  Z: { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI, axisLabel: 'z' },
  H: { axis: { x: Math.SQRT1_2, y: 0, z: Math.SQRT1_2 }, angle: Math.PI, axisLabel: '(x+z)/√2' },
  S: { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 2, axisLabel: 'z' },
  T: { axis: { x: 0, y: 0, z: 1 }, angle: Math.PI / 4, axisLabel: 'z' },
};

/**
 * Fractional NOT gate X^t = ((1 + e^{iπt}) I + (1 − e^{iπt}) X) / 2.
 * X^0 = I, X^{1/2} = √NOT, X^1 = X exactly. Controlled-X^t lets the
 * animations show a CNOT happening continuously and still end on CNOT.
 */
export function xPower(t: number): Matrix2 {
  const e = expi(Math.PI * t);
  const p = c((1 + e.re) / 2, e.im / 2);
  const m = c((1 - e.re) / 2, -e.im / 2);
  return [
    [p, m],
    [m, p],
  ];
}
