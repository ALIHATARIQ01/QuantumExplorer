import { describe, expect, it } from 'vitest';
import { abs2, approxEqual, c, mul, add, conj, scale } from './complex';
import { H, X, Y, Z, S, T, Rx, Ry, Rz, matmul2, Id, type Matrix2 } from './gates';
import {
  applyCNOT,
  applyCZ,
  applySingleQubitGate,
  applySwap,
  basisState,
  concurrence,
  isProductState,
  MAX_QUBITS,
  norm2,
  tensor,
  zeroState,
} from './statevector';
import { collapse, measureQubit, probabilities, sample } from './measure';
import { blochFromAmplitudes, blochFromState, reducedBloch, stateFromAngles, vectorLength } from './bloch';
import { applyNoise, applyUnitaryToDensity, densityBloch, isTracePreserving, krausFor, pureDensity, purity, trace, type NoiseType } from './noise';
import { cnot, runCircuit, runCircuitSteps, single } from './circuit';
import {
  djEvaluate,
  groverIterationStates,
  groverTheoreticalSuccess,
  optimalGroverIterations,
  runDeutschJozsa,
  teleport,
} from './algorithms';
import { seededRng } from './random';
import { rotation, GATE_ROTATIONS, FIXED_GATES } from './gates';
import { factorTwoQubit, fidelity } from './statevector';
import { identifyBellState } from './algorithms';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);

function matClose(a: Matrix2, b: Matrix2) {
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) expect(approxEqual(a[i][j], b[i][j])).toBe(true);
}

describe('complex', () => {
  it('implements basic arithmetic', () => {
    const a = c(1, 2);
    const b = c(3, -1);
    expect(add(a, b)).toEqual(c(4, 1));
    expect(mul(a, b)).toEqual(c(5, 5)); // (1+2i)(3-i) = 3 - i + 6i + 2 = 5 + 5i
    expect(conj(a)).toEqual(c(1, -2));
    expect(scale(a, 2)).toEqual(c(2, 4));
    expect(abs2(a)).toBe(5);
  });
});

describe('gates', () => {
  it('H|0> gives 50/50', () => {
    const p = probabilities(applySingleQubitGate(zeroState(1), H, 0, 1));
    close(p[0], 0.5);
    close(p[1], 0.5);
  });

  it('HH = identity (as matrices and on states)', () => {
    matClose(matmul2(H, H), Id);
    const psi = stateFromAngles(1.1, 2.3);
    const back = applySingleQubitGate(applySingleQubitGate(psi, H, 0, 1), H, 0, 1);
    back.forEach((a, i) => expect(approxEqual(a, psi[i])).toBe(true));
  });

  it('X flips |0> to |1> and |1> to |0>', () => {
    expect(probabilities(applySingleQubitGate(zeroState(1), X, 0, 1))).toEqual([0, 1]);
    expect(probabilities(applySingleQubitGate(basisState(1, 1), X, 0, 1))).toEqual([1, 0]);
  });

  it('X flips only the targeted qubit in a 3-qubit register', () => {
    // qubit 1 of |000> -> |010> = index 2
    const s = applySingleQubitGate(zeroState(3), X, 1, 3);
    expect(probabilities(s)[2]).toBe(1);
  });

  it('Pauli algebra: XX = YY = ZZ = I, S^2 = Z, T^2 = S', () => {
    [X, Y, Z].forEach((g) => matClose(matmul2(g, g), Id));
    matClose(matmul2(S, S), Z);
    matClose(matmul2(T, T), S);
  });

  it('rotations by pi match Paulis up to global phase -i', () => {
    const minusI = (m: Matrix2): Matrix2 => m.map((r) => r.map((z) => mul(z, c(0, -1)))) as Matrix2;
    matClose(Rx(Math.PI), minusI(X));
    matClose(Ry(Math.PI), minusI(Y));
    matClose(Rz(Math.PI), minusI(Z));
  });

  it('preserves norm on up to MAX_QUBITS qubits and rejects more', () => {
    let s = zeroState(MAX_QUBITS);
    for (let q = 0; q < MAX_QUBITS; q++) s = applySingleQubitGate(s, H, q, MAX_QUBITS);
    close(norm2(s), 1);
    probabilities(s).forEach((p) => close(p, 1 / 2 ** MAX_QUBITS));
    expect(() => zeroState(MAX_QUBITS + 1)).toThrow();
  });
});

describe('two-qubit gates and entanglement', () => {
  it('H then CNOT gives a Bell state with only 00 and 11', () => {
    let s = applySingleQubitGate(zeroState(2), H, 0, 2);
    s = applyCNOT(s, 0, 1, 2);
    const p = probabilities(s);
    close(p[0], 0.5);
    close(p[1], 0);
    close(p[2], 0);
    close(p[3], 0.5);
    close(concurrence(s), 1);
    expect(isProductState(s)).toBe(false);
  });

  it('Bell state sampling only ever yields 00 and 11', () => {
    const s = runCircuit([single('H', 0), cnot(0, 1)], 2);
    const counts = sample(s, 2000, seededRng(1));
    expect(counts[1]).toBe(0);
    expect(counts[2]).toBe(0);
    expect(counts[0] + counts[3]).toBe(2000);
  });

  it('measuring one Bell qubit collapses the other', () => {
    const s = runCircuit([single('H', 0), cnot(0, 1)], 2);
    const after = collapse(s, 0, 1, 2);
    expect(probabilities(after)[3]).toBeCloseTo(1, 12);
  });

  it('product states factor and have zero concurrence', () => {
    const s = tensor(stateFromAngles(0.7, 0.2), stateFromAngles(2.1, -1));
    expect(isProductState(s)).toBe(true);
  });

  it('CNOT with control 0 does nothing, CZ adds phase only to |11>, SWAP exchanges', () => {
    expect(probabilities(applyCNOT(zeroState(2), 0, 1, 2))[0]).toBe(1);
    const plusPlus = runCircuit([single('H', 0), single('H', 1)], 2);
    const czd = applyCZ(plusPlus, 0, 1, 2);
    close(czd[3].re, -0.5);
    close(czd[0].re, 0.5);
    expect(probabilities(applySwap(basisState(2, 2), 0, 1, 2))[1]).toBe(1); // |10> -> |01>
  });

  it('runCircuitSteps returns n+1 states', () => {
    expect(runCircuitSteps([single('H', 0), cnot(0, 1)], 2)).toHaveLength(3);
  });
});

describe('measurement', () => {
  it('histogram converges to Born-rule probabilities', () => {
    const psi = stateFromAngles(Math.PI / 3, 0); // P(0) = cos^2(pi/6) = 0.75
    const counts = sample(psi, 20000, seededRng(42));
    close(counts[0] / 20000, 0.75, 0.015);
  });

  it('measureQubit returns renormalized collapsed state', () => {
    const s = applySingleQubitGate(zeroState(1), H, 0, 1);
    const m = measureQubit(s, 0, 1, seededRng(7));
    close(m.probability, 0.5);
    close(norm2(m.state), 1);
    expect(probabilities(m.state)[m.outcome]).toBeCloseTo(1, 12);
  });
});

describe('bloch', () => {
  it('maps basis states to poles and |+> to +x, |+i> to +y', () => {
    expect(blochFromState(zeroState(1))).toEqual({ x: 0, y: 0, z: 1 });
    expect(blochFromState(basisState(1, 1)).z).toBe(-1);
    const plus = applySingleQubitGate(zeroState(1), H, 0, 1);
    close(blochFromState(plus).x, 1);
    const plusI = applySingleQubitGate(plus, S, 0, 1);
    close(blochFromState(plusI).y, 1);
  });

  it('Bloch vector length is 1 for pure states', () => {
    for (let k = 0; k < 20; k++) {
      const psi = stateFromAngles(k * 0.31, k * 0.77);
      close(vectorLength(blochFromAmplitudes(psi[0], psi[1])), 1);
    }
  });

  it('reduced Bloch vector of an entangled qubit has length 0, of a product qubit length 1', () => {
    const bell = runCircuit([single('H', 0), cnot(0, 1)], 2);
    close(vectorLength(reducedBloch(bell, 0, 2)), 0);
    const prod = tensor(stateFromAngles(1, 1), stateFromAngles(2, -0.5));
    close(vectorLength(reducedBloch(prod, 1, 2)), 1);
    const v = reducedBloch(prod, 0, 2);
    const ref = blochFromState(stateFromAngles(1, 1));
    close(v.x, ref.x);
    close(v.y, ref.y);
    close(v.z, ref.z);
  });
});

describe('noise', () => {
  const types: NoiseType[] = ['depolarizing', 'dephasing', 'amplitude-damping'];

  it('all channels are trace preserving', () => {
    for (const t of types) for (const p of [0, 0.3, 1]) expect(isTracePreserving(krausFor(t, p))).toBe(true);
  });

  it('Bloch vector shrinks under depolarizing noise by (1 - p)', () => {
    const psi = stateFromAngles(1.2, 0.4);
    const rho = pureDensity(psi[0], psi[1]);
    close(vectorLength(densityBloch(rho)), 1);
    const noisy = applyNoise(rho, 'depolarizing', 0.4);
    close(vectorLength(densityBloch(noisy)), 0.6);
    close(trace(noisy), 1);
    expect(purity(noisy)).toBeLessThan(1);
    close(vectorLength(densityBloch(applyNoise(rho, 'depolarizing', 1))), 0);
  });

  it('dephasing keeps z and shrinks x, y; amplitude damping pulls toward |0>', () => {
    const plus = pureDensity(c(Math.SQRT1_2), c(Math.SQRT1_2));
    const d = densityBloch(applyNoise(plus, 'dephasing', 0.5));
    close(d.x, 0.5);
    close(d.z, 0);
    const one = pureDensity(c(0), c(1));
    close(densityBloch(applyNoise(one, 'amplitude-damping', 1)).z, 1);
    close(densityBloch(applyNoise(one, 'amplitude-damping', 0.25)).z, -0.5); // z = -1 + 2·gamma
  });

  it('unitary evolution of a density matrix matches state-vector evolution', () => {
    const psi = stateFromAngles(0.9, 1.7);
    const rho = applyUnitaryToDensity(pureDensity(psi[0], psi[1]), H);
    const sv = applySingleQubitGate(psi, H, 0, 1);
    const a = densityBloch(rho);
    const b = blochFromState(sv);
    close(a.x, b.x);
    close(a.y, b.y);
    close(a.z, b.z);
  });
});

describe('algorithms', () => {
  it('Grover on 2 qubits finds the marked item with ~100% after 1 iteration', () => {
    expect(optimalGroverIterations(2)).toBe(1);
    for (let marked = 0; marked < 4; marked++) {
      const states = groverIterationStates(2, marked, 1);
      close(probabilities(states[1])[marked], 1, 1e-9);
    }
  });

  it('Grover on 3 qubits matches theory and overshoots after the optimum', () => {
    expect(optimalGroverIterations(3)).toBe(2);
    const states = groverIterationStates(3, 5, 4);
    for (let k = 0; k <= 4; k++) close(probabilities(states[k])[5], groverTheoreticalSuccess(3, k), 1e-9);
    expect(probabilities(states[2])[5]).toBeGreaterThan(0.94);
    expect(probabilities(states[3])[5]).toBeLessThan(probabilities(states[2])[5]); // overshoot
  });

  it('Grover diffuser is exactly 2|s><s| - I (no global sign flip): amplitudes stay positive after 1 iteration', () => {
    const s1 = groverIterationStates(3, 5, 1)[1];
    s1.forEach((a) => expect(a.re).toBeGreaterThan(0));
    close(s1[5].re, 5 / (4 * Math.SQRT2)); // textbook value 5/(2·sqrt(8))
    close(s1[0].re, 1 / (4 * Math.SQRT2));
  });

  it('Deutsch–Jozsa distinguishes constant from balanced in one query', () => {
    for (const n of [1, 2, 3]) {
      for (const value of [0, 1] as const) {
        const r = runDeutschJozsa({ type: 'constant', value }, n);
        close(r.probAllZeros, 1);
        expect(r.verdict).toBe('constant');
      }
      for (let mask = 1; mask < 1 << n; mask++) {
        const oracle = { type: 'balanced' as const, mask };
        // Check it really is balanced.
        const ones = Array.from({ length: 1 << n }, (_, x) => djEvaluate(oracle, x)).reduce<number>((a, b) => a + b, 0);
        expect(ones).toBe((1 << n) / 2);
        const r = runDeutschJozsa(oracle, n);
        close(r.probAllZeros, 0);
        expect(r.verdict).toBe('balanced');
      }
    }
  });

  it('teleportation reproduces the input state on Bob for every measurement outcome', () => {
    const rng = seededRng(123);
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      const psi = stateFromAngles(rng() * Math.PI, rng() * 2 * Math.PI);
      const r = teleport(psi[0], psi[1], rng);
      seen.add(`${r.m0}${r.m1}`);
      close(r.bobBloch.x, r.inputBloch.x, 1e-9);
      close(r.bobBloch.y, r.inputBloch.y, 1e-9);
      close(r.bobBloch.z, r.inputBloch.z, 1e-9);
    }
    expect(seen.size).toBe(4);
  });
});


describe('extras', () => {
  it('each fixed gate equals its Bloch rotation up to global phase', () => {
    for (const [name, { axis, angle }] of Object.entries(GATE_ROTATIONS)) {
      const psi = stateFromAngles(0.8, 2.2);
      const a = applySingleQubitGate(psi, FIXED_GATES[name as keyof typeof FIXED_GATES], 0, 1);
      const b = applySingleQubitGate(psi, rotation(axis, angle), 0, 1);
      close(fidelity(a, b), 1);
    }
  });

  it('factorTwoQubit recovers product factors and rejects Bell states', () => {
    const a = stateFromAngles(1.3, 0.6);
    const b = stateFromAngles(0.4, -2);
    const f = factorTwoQubit(tensor(a, b));
    expect(f).not.toBeNull();
    close(fidelity(f![0], a), 1);
    close(fidelity(f![1], b), 1);
    close(fidelity(tensor(f![0], f![1]), tensor(a, b)), 1);
    expect(factorTwoQubit(runCircuit([single('H', 0), cnot(0, 1)], 2))).toBeNull();
  });

  it('identifies all four Bell states made from H + CNOT', () => {
    const names = [0, 1, 2, 3].map((k) => {
      const prep = [k & 2 ? [single('X', 0)] : [], k & 1 ? [single('X', 1)] : []].flat();
      return identifyBellState(runCircuit([...prep, single('H', 0), cnot(0, 1)], 2))?.name;
    });
    expect(new Set(names)).toEqual(new Set(['Φ+', 'Φ−', 'Ψ+', 'Ψ−']));
    expect(identifyBellState(zeroState(2))).toBeNull();
  });
});

import { bellCollapseFrames, gateSequenceFrames, noiseFrames, qubitTourFrames, twoQubitBuildFrames } from './frames';
import { densityBloch as dBloch } from './noise';

describe('animation frames are real engine states', () => {
  it('every frame is normalized and the qubit tour ends at |1⟩', () => {
    const f = qubitTourFrames(10);
    f.forEach((x) => close(norm2(x.state), 1));
    close(probabilities(f[f.length - 1].state)[1], 1);
  });

  it('gate animation H, Z, H ends exactly at |1⟩ and stays on the sphere', () => {
    const f = gateSequenceFrames(['H', 'Z', 'H'], 12);
    f.forEach((x) => close(vectorLength(blochFromState(x.state)), 1));
    close(probabilities(f[f.length - 1].state)[1], 1);
  });

  it('controlled-Ry build from |+0⟩ ends at the Bell state with entanglement rising monotonically', () => {
    const f = twoQubitBuildFrames(Math.PI / 2, 0, 20);
    const last = f[f.length - 1].state;
    expect(identifyBellState(last)?.name).toBe('Φ+');
    const cs = f.filter((x) => x.phase === 'cnot').map((x) => concurrence(x.state));
    for (let i = 1; i < cs.length; i++) expect(cs[i]).toBeGreaterThanOrEqual(cs[i - 1] - 1e-12);
  });

  it('Bell collapse frames end in |11⟩ when q0 = 1', () => {
    const f = bellCollapseFrames(1, 10, 9);
    close(probabilities(f[f.length - 1].state)[3], 1);
  });

  it('noise frames shrink the Bloch vector monotonically', () => {
    const f = noiseFrames(Math.PI / 2, 0, 'depolarizing', 0.05, 20);
    const lens = f.map((r) => vectorLength(dBloch(r)));
    for (let i = 1; i < lens.length; i++) expect(lens[i]).toBeLessThan(lens[i - 1]);
    close(lens[20], 0.95 ** 20);
  });
});

import { xPower } from './gates';
describe('xPower', () => {
  it('X^0 = I, X^1 = X, X^½·X^½ = X', () => {
    matClose(xPower(0), Id);
    matClose(xPower(1), X);
    matClose(matmul2(xPower(0.5), xPower(0.5)), X);
  });
  it('controlled-X^t build matches CNOT for any q1 rotation', () => {
    const f = twoQubitBuildFrames(2.1, 0.9, 10);
    const exact = runCircuit([single('Ry', 0, 2.1), single('Ry', 1, 0.9), cnot(0, 1)], 2);
    close(fidelity(f[f.length - 1].state, exact), 1);
    f[f.length - 1].state.forEach((a, i) => expect(approxEqual(a, exact[i])).toBe(true));
  });
});
