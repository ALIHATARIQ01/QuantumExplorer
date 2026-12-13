/**
 * Frame generators for the concept animations. Each frame is a genuine
 * engine state: continuous motion comes from applying gates with a
 * fractional angle (e.g. Ry(t·π)) or from repeating a weak noise channel,
 * never from interpolating pictures.
 */
import { blochFromState, stateFromAngles, type Vec3 } from './bloch';
import { FIXED_GATES, GATE_ROTATIONS, rotation, Ry, singleGateMatrix, xPower, type FixedSingleGate } from './gates';
import { applyOperation, expandCircuit, type Operation } from './circuit';
import { collapse } from './measure';
import { applyNoise, pureDensity, type NoiseType } from './noise';
import type { Density2 } from './bloch';
import { applyControlledGate, applyControlledPhase, applyMultiControlledGate, applySingleQubitGate, qubitMask, type StateVector, zeroState } from './statevector';
import { c, mul } from './complex';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ts = (n: number) => Array.from({ length: n }, (_, i) => (i + 1) / n);

/** Lesson 1: tip |0⟩ down to the equator, circle the equator (phase), then down to |1⟩. */
export function qubitTourFrames(perLeg = 36): { state: StateVector; leg: number }[] {
  const frames: { state: StateVector; leg: number }[] = [{ state: stateFromAngles(0, 0), leg: 0 }];
  for (const t of ts(perLeg)) frames.push({ state: stateFromAngles(lerp(0, Math.PI / 2, t), 0), leg: 0 });
  for (const t of ts(perLeg * 2)) frames.push({ state: stateFromAngles(Math.PI / 2, lerp(0, 2 * Math.PI, t)), leg: 1 });
  for (const t of ts(perLeg)) frames.push({ state: stateFromAngles(lerp(Math.PI / 2, Math.PI, t), 0), leg: 2 });
  return frames;
}

/**
 * Lesson 2: apply a sequence of gates to |0⟩ as continuous Bloch rotations.
 * Frame k inside gate g is R_axis(t·angle) applied to the state before g; the
 * last frame of each gate snaps to the exact gate output (equal up to phase).
 */
export function gateSequenceFrames(seq: FixedSingleGate[], perGate = 30): { state: StateVector; gate: number }[] {
  let state = zeroState(1);
  const frames = [{ state, gate: -1 }];
  seq.forEach((g, gi) => {
    const { axis, angle } = GATE_ROTATIONS[g];
    const start = state;
    for (const t of ts(perGate - 1)) frames.push({ state: applySingleQubitGate(start, rotation(axis, t * angle), 0, 1), gate: gi });
    state = applySingleQubitGate(start, FIXED_GATES[g], 0, 1);
    frames.push({ state, gate: gi });
  });
  return frames;
}

/**
 * Lessons 4 and 5: build a two-qubit state continuously.
 * Phase "q0": Ry(t·θ0) on q0. Phase "q1": Ry(t·θ1) on q1. Phase "cnot":
 * controlled-X^t, which gradually moves amplitude from |1 b⟩ to |1 (1−b)⟩
 * and at t = 1 is exactly CNOT (so |+0⟩ ends at (|00⟩ + |11⟩)/√2).
 */
export function twoQubitBuildFrames(theta0: number, theta1: number, perPhase = 40): { state: StateVector; phase: 'q0' | 'q1' | 'cnot' }[] {
  const n = 2;
  let s = zeroState(2);
  const frames: { state: StateVector; phase: 'q0' | 'q1' | 'cnot' }[] = [{ state: s, phase: 'q0' }];
  const start0 = s;
  for (const t of ts(perPhase)) frames.push({ state: applySingleQubitGate(start0, Ry(t * theta0), 0, n), phase: 'q0' });
  s = frames[frames.length - 1].state;
  if (theta1 !== 0) {
    const start1 = s;
    for (const t of ts(perPhase)) frames.push({ state: applySingleQubitGate(start1, Ry(t * theta1), 1, n), phase: 'q1' });
    s = frames[frames.length - 1].state;
  }
  const start2 = s;
  for (const t of ts(perPhase)) frames.push({ state: applyControlledGate(start2, xPower(t), 0, 1, n), phase: 'cnot' });
  return frames;
}

/** Lesson 5: Bell pair formation followed by a measurement of q0 and the collapse it causes. */
export function bellCollapseFrames(outcome: 0 | 1, perPhase = 40, hold = 30): { state: StateVector; phase: 'h' | 'cnot' | 'measure' }[] {
  const build = twoQubitBuildFrames(Math.PI / 2, 0, perPhase).map((f) => ({ state: f.state, phase: (f.phase === 'q0' ? 'h' : 'cnot') as 'h' | 'cnot' }));
  const bell = build[build.length - 1].state;
  const collapsed = collapse(bell, 0, outcome, 2);
  const frames: { state: StateVector; phase: 'h' | 'cnot' | 'measure' }[] = [...build];
  for (let i = 0; i < hold; i++) frames.push({ state: i < hold / 3 ? bell : collapsed, phase: 'measure' });
  return frames;
}

/** Lesson 8: a qubit sitting in a noisy environment, one weak channel application per frame. */
export function noiseFrames(theta: number, phi: number, type: NoiseType, perStep: number, steps = 90): Density2[] {
  const psi = stateFromAngles(theta, phi);
  let rho = pureDensity(psi[0], psi[1]);
  const frames = [rho];
  for (let i = 0; i < steps; i++) {
    rho = applyNoise(rho, type, perStep);
    frames.push(rho);
  }
  return frames;
}

/** Bloch vectors of a list of single-qubit states (for trails). */
export const blochPath = (states: StateVector[]): Vec3[] => states.map(blochFromState);

/**
 * The state part-way through one gate, for t in [0, 1]. Each gate is
 * replaced by its fractional power, which is a genuine unitary that the
 * engine applies: rotations by t·angle, controlled-X^t for CNOT and Toffoli,
 * CP(t·θ) for phase gates, and SWAP^t = CNOT_ab · (CNOT_ba)^t · CNOT_ab. At
 * t = 1 every case returns exactly the gate's output.
 */
export function partialGate(start: StateVector, op: Operation, n: number, t: number): StateVector {
  if (t >= 1) return applyOperation(start, op, n);
  if (t <= 0) return start;
  switch (op.kind) {
    case 'single': {
      if (op.gate === 'Rx' || op.gate === 'Ry' || op.gate === 'Rz' || op.gate === 'P') return applySingleQubitGate(start, singleGateMatrix(op.gate, t * (op.theta ?? 0)), op.target, n);
      const { axis, angle } = GATE_ROTATIONS[op.gate];
      return applySingleQubitGate(start, rotation(axis, t * angle), op.target, n);
    }
    case 'cnot':
      return applyControlledGate(start, xPower(t), op.control, op.target, n);
    case 'cz':
      return applyControlledPhase(start, op.control, op.target, t * Math.PI, n);
    case 'cp':
      return applyControlledPhase(start, op.control, op.target, t * op.theta, n);
    case 'ccx':
      return applyMultiControlledGate(start, xPower(t), [op.c1, op.c2], op.target, n);
    case 'swap': {
      const s1 = applyOperation(start, { kind: 'cnot', control: op.a, target: op.b }, n);
      const s2 = applyControlledGate(s1, xPower(t), op.b, op.a, n);
      return applyOperation(s2, { kind: 'cnot', control: op.a, target: op.b }, n);
    }
    case 'mcz': {
      const mask = op.qubits.reduce((m, q) => m | qubitMask(q, n), 0);
      const ph = c(Math.cos(t * Math.PI), Math.sin(t * Math.PI));
      return start.map((a, i) => ((i & mask) === mask ? mul(a, ph) : a));
    }
    case 'qft':
      // Blocks are expanded before animating (see circuitFrames).
      return applyOperation(start, op, n);
  }
}

export interface CircuitFrame {
  state: StateVector;
  /** Index of the (expanded) gate being applied; −1 before the first gate. */
  gate: number;
  /** Progress through that gate, 0..1. */
  t: number;
}

/** Frames for a whole circuit: `perGate` frames per gate, blocks expanded into elementary gates. */
export function circuitFrames(ops: Operation[], n: number, perGate = 16, initial?: StateVector): { frames: CircuitFrame[]; ops: Operation[] } {
  const flat = expandCircuit(ops);
  let state = initial ?? zeroState(n);
  const frames: CircuitFrame[] = [{ state, gate: -1, t: 1 }];
  flat.forEach((op, g) => {
    const start = state;
    for (const t of ts(perGate)) frames.push({ state: partialGate(start, op, n, t), gate: g, t });
    state = frames[frames.length - 1].state;
  });
  return { frames, ops: flat };
}
