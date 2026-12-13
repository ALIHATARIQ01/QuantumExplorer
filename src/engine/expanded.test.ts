import { describe, expect, it } from 'vitest';
import { abs2, c, formatComplex } from './complex';
import { ccx, cnot, cp, cz, expandCircuit, formatAngle, qft, qftOps, runCircuit, single, swap, operationLabel, type Operation } from './circuit';
import { basisState, MAX_QUBITS, norm2, zeroState, applyGlobalPhase, applyControlledPhase } from './statevector';
import { probabilities } from './measure';
import { circuitsEquivalent, circuitUnitary, dft, unitaryOverlap } from './unitary';
import {
  applyNoiseToQubit,
  densityFromState,
  entanglementEntropy,
  fidelityWithPure,
  hermitianEigenvalues,
  noisyProbabilities,
  partialTrace,
  purityOf,
  reducedDensity,
  runNoisyCircuit,
  traceOf,
  vonNeumannEntropy,
  MAX_DENSITY_QUBITS,
  applyOperationToDensity,
} from './density';
import { applyPauliString, estimatePauli, expectationHamiltonian, expectationPauli, expectationPauliDensity, hamiltonianMatrix } from './pauli';
import {
  BELL_PAIR,
  bb84ExpectedQber,
  bestClassicalChsh,
  chshValue,
  chshWinProbability,
  correlation,
  energyLevels,
  exactGroundEnergy,
  ghzOps,
  H2_HAMILTONIAN,
  ISING_HAMILTONIAN,
  logicalErrorRate,
  OPTIMAL_CHSH,
  periodicState,
  playChshRound,
  runBb84,
  runRepetitionCode,
  simulateLogicalErrorRate,
  summarizeBb84,
  superdenseCircuit,
  vqeEnergy,
  vqeEnergyFromShots,
  vqeGradient,
  vqeOptimize,
  decodeSyndrome,
  chshValueDensity,
  wernerState,
  playChshRoundWerner,
  teleportWith,
  deferredTeleportOps,
} from './protocols';
import { circuitFrames, partialGate } from './frames';
import { seededRng } from './random';
import { reducedDensityMatrix } from './bloch';

const close = (a: number, b: number, eps = 1e-9) => expect(Math.abs(a - b)).toBeLessThan(eps);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('8-qubit register', () => {
  it('supports 8 qubits and rejects 9', () => {
    expect(MAX_QUBITS).toBe(8);
    const s = runCircuit(ghzOps(8), 8);
    expect(s).toHaveLength(256);
    close(norm2(s), 1);
    const p = probabilities(s);
    close(p[0], 0.5);
    close(p[255], 0.5);
    expect(() => zeroState(9)).toThrow(RangeError);
  });

  it('runs a 64-gate 8-qubit circuit quickly', () => {
    const ops: Operation[] = [];
    for (let k = 0; k < 8; k++) for (let q = 0; q < 8; q++) ops.push(q % 2 ? cnot(q, (q + 1) % 8) : single('H', q));
    const t0 = performance.now();
    const s = runCircuit(ops, 8);
    expect(performance.now() - t0).toBeLessThan(500);
    close(norm2(s), 1, 1e-9);
  });
});

describe('controlled phase, Toffoli and global phase', () => {
  it('CP(θ) only changes the phase of |11⟩ and CP(π) = CZ', () => {
    const plus = runCircuit([single('H', 0), single('H', 1)], 2);
    const out = applyControlledPhase(plus, 0, 1, Math.PI / 3, 2);
    close(out[3].re, 0.5 * Math.cos(Math.PI / 3));
    close(out[3].im, 0.5 * Math.sin(Math.PI / 3));
    close(out[1].re, 0.5);
    expect(circuitsEquivalent([cp(0, 1, Math.PI)], [cz(0, 1)], 2)).toBe(true);
    // CP is symmetric in its two qubits.
    expect(circuitsEquivalent([cp(0, 1, 0.7)], [cp(1, 0, 0.7)], 2)).toBe(true);
  });

  it('Toffoli flips the target only when both controls are 1 (full truth table)', () => {
    for (let x = 0; x < 8; x++) {
      const out = runCircuit([ccx(0, 1, 2)], 3, basisState(x, 3));
      const expected = (x & 0b110) === 0b110 ? x ^ 1 : x;
      close(probabilities(out)[expected], 1);
    }
  });

  it('Toffoli equals its standard decomposition into H, T, T† and CNOT', () => {
    const Tdg = (q: number) => single('Rz', q, -Math.PI / 4);
    const T = (q: number) => single('Rz', q, Math.PI / 4);
    const decomposition: Operation[] = [
      single('H', 2), cnot(1, 2), Tdg(2), cnot(0, 2), T(2), cnot(1, 2), Tdg(2), cnot(0, 2), T(1), T(2), single('H', 2), cnot(0, 1), T(0), Tdg(1), cnot(0, 1),
    ];
    expect(circuitsEquivalent([ccx(0, 1, 2)], decomposition, 3, 1e-9)).toBe(true);
  });

  it('a global phase changes no probability, but is still a different vector', () => {
    const s = runCircuit([single('H', 0), single('T', 0)], 1);
    const g = applyGlobalPhase(s, 1.234);
    expect(probabilities(g)).toEqual(probabilities(s).map((p) => expect.closeTo(p, 12)));
    expect(Math.abs(g[0].im)).toBeGreaterThan(0.1);
  });

  it('formats angles as fractions of π', () => {
    expect(formatAngle(Math.PI / 4)).toBe('π/4');
    expect(formatAngle(-Math.PI / 2)).toBe('−π/2');
    expect(formatAngle((3 * Math.PI) / 4)).toBe('3π/4');
    expect(formatAngle(0.123)).toBe('0.12');
    expect(operationLabel(cp(0, 1, Math.PI / 2))).toBe('CP(π/2) q0,q1');
    expect(operationLabel(qft([0, 1, 2], true))).toBe('QFT† q0…q2');
  });
});

describe('QFT', () => {
  it.each([1, 2, 3, 4, 5])('the %i-qubit QFT circuit equals the discrete Fourier transform on every basis state', (n) => {
    for (let x = 0; x < 1 << n; x++) {
      const out = runCircuit([qft(range(n))], n, basisState(x, n));
      const ref = dft(basisState(x, n));
      out.forEach((a, i) => {
        close(a.re, ref[i].re, 1e-9);
        close(a.im, ref[i].im, 1e-9);
      });
    }
  });

  it('inverse QFT undoes the QFT (unitary overlap 1 with the identity)', () => {
    const n = 4;
    const u = circuitUnitary([qft(range(n)), qft(range(n), true)], n);
    const id = circuitUnitary([], n);
    close(unitaryOverlap(u, id), 1, 1e-9);
  });

  it('uses n(n−1)/2 controlled phases and ⌊n/2⌋ swaps', () => {
    const ops = qftOps(range(5));
    expect(ops.filter((o) => o.kind === 'cp')).toHaveLength(10);
    expect(ops.filter((o) => o.kind === 'swap')).toHaveLength(2);
    expect(expandCircuit([qft([0, 1, 2])])).toHaveLength(6 + 1 + 0);
  });

  it('a state with period r has QFT peaks at multiples of N/r', () => {
    const n = 4;
    const out = runCircuit([qft(range(n))], n, periodicState(n, 4, 1));
    const p = probabilities(out);
    [0, 4, 8, 12].forEach((k) => close(p[k], 0.25, 1e-9));
    close(p.reduce((a, b) => a + b, 0), 1);
  });
});

describe('density matrices and partial trace', () => {
  it('partial trace of a Bell pair is I/2 and of a product state is the factor', () => {
    const rho = densityFromState(BELL_PAIR());
    const r0 = partialTrace(rho, [0], 2);
    close(r0[0][0].re, 0.5);
    close(r0[1][1].re, 0.5);
    close(abs2(r0[0][1]), 0);
    const prod = runCircuit([single('X', 1)], 2);
    const r1 = partialTrace(densityFromState(prod), [1], 2);
    close(r1[1][1].re, 1);
  });

  it('reducedDensity agrees with partialTrace and with the old single-qubit routine', () => {
    const s = runCircuit([single('H', 0), cnot(0, 2), single('Ry', 1, 0.8), cnot(1, 2), single('T', 2)], 3);
    const a = reducedDensity(s, [2, 0], 3);
    const b = partialTrace(densityFromState(s), [2, 0], 3);
    a.forEach((row, i) => row.forEach((z, j) => close(abs2({ re: z.re - b[i][j].re, im: z.im - b[i][j].im }), 0, 1e-20)));
    const one = reducedDensity(s, [1], 3);
    const old = reducedDensityMatrix(s, 1, 3);
    close(one[0][1].re, old[0][1].re);
    close(one[0][1].im, old[0][1].im);
  });

  it('entanglement entropy is 1 bit for a Bell pair, 0 for a product, 1 for any cut of GHZ', () => {
    close(entanglementEntropy(BELL_PAIR(), [0], 2), 1, 1e-9);
    close(entanglementEntropy(runCircuit([single('H', 0)], 2), [0], 2), 0, 1e-9);
    const ghz = runCircuit(ghzOps(4), 4);
    close(entanglementEntropy(ghz, [0, 1], 4), 1, 1e-9);
  });

  it('hermitianEigenvalues handles complex Hermitian matrices', () => {
    // [[2, i], [−i, 2]] has eigenvalues 1 and 3.
    const ev = hermitianEigenvalues([
      [c(2), c(0, 1)],
      [c(0, -1), c(2)],
    ]);
    close(ev[0], 1, 1e-9);
    close(ev[1], 3, 1e-9);
    close(vonNeumannEntropy([[c(0.5), c(0)], [c(0), c(0.5)]]), 1, 1e-9);
  });

  it('unitary evolution of ρ matches the state vector', () => {
    const ops = [single('H', 0), cnot(0, 1), single('S', 1), swap(0, 1)];
    const s = runCircuit(ops, 2);
    let rho = densityFromState(zeroState(2));
    for (const op of ops) rho = applyOperationToDensity(rho, op, 2);
    close(fidelityWithPure(rho, s), 1, 1e-9);
    close(purityOf(rho), 1, 1e-9);
  });
});

describe('multi-qubit noise', () => {
  it('noise keeps trace 1 and lowers fidelity and purity of a GHZ state', () => {
    const n = 3;
    const ideal = runCircuit(ghzOps(n), n);
    const noisy = runNoisyCircuit(ghzOps(n), n, { type: 'depolarizing', p: 0.05 });
    close(traceOf(noisy), 1, 1e-9);
    const f = fidelityWithPure(noisy, ideal);
    expect(f).toBeLessThan(0.95);
    expect(f).toBeGreaterThan(0.7);
    expect(purityOf(noisy)).toBeLessThan(1);
    close(fidelityWithPure(runNoisyCircuit(ghzOps(n), n, { type: 'depolarizing', p: 0 }), ideal), 1, 1e-9);
  });

  it('dephasing one Bell qubit removes the 00/11 coherence but not the populations', () => {
    const rho = applyNoiseToQubit(densityFromState(BELL_PAIR()), 'dephasing', 1, 0, 2);
    close(rho[0][0].re, 0.5);
    close(rho[3][3].re, 0.5);
    close(abs2(rho[0][3]), 0);
  });

  it('readout error mixes outcomes symmetrically', () => {
    const p = noisyProbabilities(densityFromState(zeroState(1)), 0.1);
    close(p[0], 0.9);
    close(p[1], 0.1);
  });

  it('refuses density simulation above the size limit', () => {
    expect(() => runNoisyCircuit([], MAX_DENSITY_QUBITS + 1, { type: 'dephasing', p: 0.1 })).toThrow(RangeError);
  });
});

describe('expectation values', () => {
  it('Pauli expectations of simple states', () => {
    const plus = runCircuit([single('H', 0)], 1);
    close(expectationPauli(plus, 'X', 1), 1);
    close(expectationPauli(plus, 'Z', 1), 0);
    const bell = BELL_PAIR();
    close(expectationPauli(bell, 'ZZ', 2), 1);
    close(expectationPauli(bell, 'XX', 2), 1);
    close(expectationPauli(bell, 'YY', 2), -1);
    close(expectationPauli(bell, 'ZI', 2), 0);
    expect(() => applyPauliString(bell, 'ZQ', 2)).toThrow();
  });

  it('density-matrix expectation agrees with the state-vector one', () => {
    const s = runCircuit([single('Ry', 0, 0.7), single('Rx', 1, 1.1), cnot(0, 1)], 2);
    for (const p of ['ZZ', 'XY', 'YI', 'IZ']) close(expectationPauliDensity(densityFromState(s), p, 2), expectationPauli(s, p, 2), 1e-9);
  });

  it('shot-based estimates converge to the exact value', () => {
    const s = runCircuit([single('Ry', 0, 1.0), cnot(0, 1)], 2);
    for (const p of ['ZZ', 'XX', 'YY', 'XI']) {
      const est = estimatePauli(s, p, 2, 20000, seededRng(5));
      expect(Math.abs(est - expectationPauli(s, p, 2))).toBeLessThan(0.03);
    }
  });

  it('⟨H⟩ equals ⟨ψ|M|ψ⟩ for the explicit Hamiltonian matrix', () => {
    const s = runCircuit([single('Ry', 0, 0.4), single('Ry', 1, 2.2), cnot(0, 1)], 2);
    const m = hamiltonianMatrix(H2_HAMILTONIAN, 2);
    let e = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) e += s[i].re * m[i][j].re * s[j].re + s[i].im * m[i][j].re * s[j].im;
    close(expectationHamiltonian(s, H2_HAMILTONIAN, 2), e, 1e-9);
  });
});

describe('protocols', () => {
  it('superdense coding delivers both bits with certainty', () => {
    for (const b1 of [0, 1] as const)
      for (const b2 of [0, 1] as const) {
        const { ops } = superdenseCircuit(b1, b2);
        close(probabilities(runCircuit(ops, 2))[(b1 << 1) | b2], 1);
      }
  });

  it('CHSH: E(a,b) = cos(a − b) for a Bell pair, S = 2√2, win rate cos²(π/8)', () => {
    const bell = BELL_PAIR();
    close(correlation(bell, 0.3, 1.1), Math.cos(0.3 - 1.1));
    close(chshValue(bell, OPTIMAL_CHSH), 2 * Math.SQRT2);
    close(chshWinProbability(bell, OPTIMAL_CHSH), Math.cos(Math.PI / 8) ** 2);
    expect(bestClassicalChsh()).toBe(0.75);
    // A product state cannot beat the classical bound.
    const prod = runCircuit([single('H', 0)], 2);
    expect(Math.abs(chshValue(prod, OPTIMAL_CHSH))).toBeLessThanOrEqual(2 + 1e-9);
  });

  it('CHSH rounds sampled by the engine win about 85% of the time', () => {
    const rng = seededRng(11);
    const bell = BELL_PAIR();
    let wins = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) if (playChshRound(bell, OPTIMAL_CHSH, rng).win) wins++;
    expect(Math.abs(wins / N - 0.8536)).toBeLessThan(0.02);
  });

  it('BB84 without Eve has zero errors; full intercept-resend gives ~25% QBER', () => {
    const clean = summarizeBb84(runBb84(2000, 0, seededRng(1)));
    expect(clean.errors).toBe(0);
    expect(Math.abs(clean.kept / clean.sent - 0.5)).toBeLessThan(0.05);
    const tapped = summarizeBb84(runBb84(4000, 1, seededRng(2)));
    expect(Math.abs(tapped.qber - bb84ExpectedQber(1))).toBeLessThan(0.03);
  });

  it('the bit-flip code fixes any single X error and the phase-flip code any single Z error', () => {
    const a: [number, number] = [0.6, 0];
    const b: [number, number] = [0, 0.8];
    for (const kind of ['bit', 'phase'] as const)
      for (const err of [[], [0], [1], [2]]) {
        const r = runRepetitionCode(a, b, kind, err, seededRng(3));
        close(r.fidelity, 1, 1e-9);
      }
    // Two errors defeat the code.
    expect(runRepetitionCode([0, 0], [1, 0], 'bit', [0, 1], seededRng(4)).fidelity).toBeLessThan(0.5);
    expect(decodeSyndrome(1, 1)).toBe(1);
  });

  it('simulated logical error rate matches 3p² − 2p³', () => {
    const p = 0.2;
    const sim = simulateLogicalErrorRate(p, 1500, 'bit', seededRng(9));
    expect(Math.abs(sim - logicalErrorRate(p))).toBeLessThan(0.03);
    expect(logicalErrorRate(0.1)).toBeLessThan(0.1);
  });
});

describe('VQE', () => {
  it('exact ground energy of the H₂ Hamiltonian is about −1.857 Ha', () => {
    close(exactGroundEnergy(H2_HAMILTONIAN), -1.857275, 1e-5);
    expect(energyLevels(ISING_HAMILTONIAN)).toHaveLength(4);
  });

  it('parameter-shift gradient matches a finite difference', () => {
    const th = [0.3, 1.2, -0.4, 0.9];
    const g = vqeGradient(th, H2_HAMILTONIAN);
    th.forEach((_, k) => {
      const e = 1e-5;
      const p = th.slice();
      const m = th.slice();
      p[k] += e;
      m[k] -= e;
      close(g[k], (vqeEnergy(p, H2_HAMILTONIAN) - vqeEnergy(m, H2_HAMILTONIAN)) / (2 * e), 1e-6);
    });
  });

  it('gradient descent reaches the exact ground energy (variational principle holds on the way)', () => {
    const exact = exactGroundEnergy(H2_HAMILTONIAN);
    const traj = vqeOptimize([0.5, 2.5, 0.1, 0.2], H2_HAMILTONIAN, 200, 0.5);
    traj.forEach((s) => expect(s.energy).toBeGreaterThanOrEqual(exact - 1e-9));
    close(traj.at(-1)!.energy, exact, 1e-4);
    const ising = vqeOptimize([0.5, 2.5, 0.1, 0.2], ISING_HAMILTONIAN, 300, 0.3);
    close(ising.at(-1)!.energy, exactGroundEnergy(ISING_HAMILTONIAN), 1e-3);
  });

  it('shot-based energy is close to the exact expectation', () => {
    const th = [0.3, 3.0, 0, 0];
    expect(Math.abs(vqeEnergyFromShots(th, H2_HAMILTONIAN, 20000, seededRng(8)) - vqeEnergy(th, H2_HAMILTONIAN))).toBeLessThan(0.02);
  });
});

describe('animation frames for whole circuits', () => {
  it('partial gates end exactly on the gate and stay normalized', () => {
    const ops: Operation[] = [single('H', 0), cnot(0, 1), cz(0, 1), swap(0, 2), ccx(0, 1, 2), cp(1, 2, 0.6), single('Ry', 2, 1.3), { kind: 'mcz', qubits: [0, 1, 2] }];
    let s = zeroState(3);
    for (const op of ops) {
      for (const t of [0.25, 0.5, 0.75]) close(norm2(partialGate(s, op, 3, t)), 1, 1e-9);
      const next = runCircuit([op], 3, s);
      const end = partialGate(s, op, 3, 1);
      end.forEach((a, i) => close(abs2({ re: a.re - next[i].re, im: a.im - next[i].im }), 0, 1e-20));
      s = next;
    }
  });

  it('SWAP^t moves amplitude continuously from |10⟩ to |01⟩', () => {
    const s = basisState(2, 2);
    const half = partialGate(s, swap(0, 1), 2, 0.5);
    close(probabilities(half)[2], 0.5, 1e-9);
    close(probabilities(half)[1], 0.5, 1e-9);
  });

  it('circuitFrames expands QFT blocks and finishes on the circuit output', () => {
    const ops = [single('X', 2), qft([0, 1, 2])];
    const { frames, ops: flat } = circuitFrames(ops, 3, 4);
    expect(flat.length).toBe(1 + 7);
    const last = frames.at(-1)!.state;
    const exact = runCircuit(ops, 3);
    last.forEach((a, i) => expect(formatComplex(a, 6)).toBe(formatComplex(exact[i], 6)));
  });
});

describe('noisy CHSH and step-by-step teleportation', () => {
  it('a Werner state violates CHSH only above visibility 1/√2', () => {
    close(chshValueDensity(wernerState(1), OPTIMAL_CHSH), 2 * Math.SQRT2, 1e-9);
    close(chshValueDensity(wernerState(0.5), OPTIMAL_CHSH), Math.SQRT2, 1e-9);
    expect(chshValueDensity(wernerState(0.72), OPTIMAL_CHSH)).toBeGreaterThan(2);
    expect(chshValueDensity(wernerState(0.7), OPTIMAL_CHSH)).toBeLessThan(2);
    const rng = seededRng(21);
    let w = 0;
    for (let i = 0; i < 4000; i++) if (playChshRoundWerner(0, OPTIMAL_CHSH, rng).win) w++;
    expect(Math.abs(w / 4000 - 0.5)).toBeLessThan(0.03);
  });

  it('teleportWith restores ψ on every forced branch, and fails without corrections', () => {
    const psi = [c(0.6), c(0, 0.8)];
    for (const m0 of [0, 1] as const)
      for (const m1 of [0, 1] as const) {
        close(teleportWith(psi, { outcomes: [m0, m1] }).fidelity, 1, 1e-9);
      }
    expect(teleportWith(psi, { outcomes: [1, 1], correct: false }).fidelity).toBeLessThan(0.99);
  });

  it('deferred-measurement teleportation leaves q2 in the input state', () => {
    const psi = [c(Math.cos(0.4)), c(Math.sin(0.4) * Math.cos(1), Math.sin(0.4) * Math.sin(1))];
    const out = runCircuit(deferredTeleportOps(), 3, [...psi.flatMap((a) => [a, c(0), c(0), c(0)])].slice(0, 8).map((_, i) => (i % 4 === 0 ? psi[i >> 2] : c(0))));
    const rho = reducedDensity(out, [2], 3);
    const f = abs2(psi[0]) * rho[0][0].re + abs2(psi[1]) * rho[1][1].re + 2 * (psi[0].re * (rho[0][1].re * psi[1].re - rho[0][1].im * psi[1].im) + psi[0].im * (rho[0][1].im * psi[1].re + rho[0][1].re * psi[1].im));
    close(f, 1, 1e-9);
  });
});
