import { useCallback } from 'react';
import { circuitUnitary, formatComplex, type Operation, qft, unitaryOverlap } from '../engine';
import { MatrixView, type QuizQuestion } from '../components';
import { num } from '../lib/format';
import { ChallengeLab, type Check } from './ChallengeLab';

const N = 3;
const BUDGET = 7;
const TARGET = circuitUnitary([qft([0, 1, 2])], N);

export function checkQft(ops: Operation[]): Check[] {
  const u = circuitUnitary(ops, N);
  const ov = unitaryOverlap(u, TARGET);
  const allowed = ops.every((o) => (o.kind === 'single' && o.gate === 'H') || o.kind === 'cp' || o.kind === 'swap');
  return [
    { ok: ops.length > 0 && ov > 1 - 1e-9, text: `Equals the 3-qubit QFT as a unitary (overlap ${num(ov, 4)})` },
    { ok: ops.length > 0 && allowed, text: 'Uses only H, CP and SWAP' },
    { ok: ops.length > 0 && ops.length <= BUDGET, text: `At most ${BUDGET} gates (you used ${ops.length})` },
  ];
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'In the 3-qubit QFT, which controlled phases act on q0 (the first qubit)?',
    options: ['None', 'CP(π/2) from q1 and CP(π/4) from q2', 'CP(π) from both', 'CP(π/8) from q2'],
    answer: 1,
    explanation: 'q0 collects the finest phases: π/2 from the next qubit and π/4 from the one after. Each step down halves the angle.',
  },
  {
    prompt: 'Why is there a SWAP at the end?',
    options: ['To undo the H gates', 'The H/CP part produces the output bits in reverse order; SWAP q0, q2 fixes the order', 'For error correction', 'It is optional decoration'],
    answer: 1,
    explanation: 'Without it you get the QFT with the output qubits reversed. Some algorithms skip it and simply read the bits backwards.',
  },
  {
    prompt: 'How many gates does the n-qubit QFT need?',
    options: ['2ⁿ', 'About n²/2 (n H gates, n(n−1)/2 CPs, n/2 SWAPs)', 'n', 'n·2ⁿ'],
    answer: 1,
    explanation: 'That polynomial gate count, versus N·log N = n·2ⁿ steps for the classical FFT on 2ⁿ numbers, is where quantum speed-ups like Shor\'s come from.',
  },
];

export default function Lesson22() {
  const check = useCallback((ops: Operation[]) => checkQft(ops), []);
  return (
    <ChallengeLab
      id={22}
      n={N}
      gates={['H', 'CP', 'SWAP']}
      cpAngles={[Math.PI / 2, Math.PI / 4, Math.PI / 8, -Math.PI / 2]}
      budget={BUDGET}
      check={check}
      learn={['The QFT gate pattern', 'Halving phase angles', 'Bit reversal at the end', 'Verifying an 8×8 unitary']}
      explanation={
        <p>
          The hardest challenge: assemble the 3-qubit quantum Fourier transform from H, controlled-phase and SWAP gates, in at most {BUDGET} gates. Pick
          the CP angle in the palette before placing it. The engine builds your circuit's full 8×8 unitary and compares it with the QFT up to a global
          phase.
        </p>
      }
      formula={{ expr: 'QFT₃ = SWAP₀₂ · H₂ · CP₁₂(π/2) · H₁ · CP₀₂(π/4) · CP₀₁(π/2) · H₀', caption: 'Read right to left: H on a qubit, then phases from every qubit below it, halving each time.' }}
      misconception={{ myth: 'The QFT needs one gate per amplitude, so it is exponentially large.', fact: 'Its structure factorises into one H per qubit plus pairwise phases: 7 gates for 3 qubits, about 50 for 10 qubits.' }}
      tryThis={['Start with H on q0 and then add the two controlled phases that touch q0.', 'Leave out the final SWAP and look at the overlap: close, but not equal.']}
      quiz={quiz}
      hints={['Work qubit by qubit from q0: H, then a CP from each qubit below it.', 'Angles: q1 talks to q0 with π/2, q2 talks to q0 with π/4, q2 talks to q1 with π/2. Finish with SWAP q0, q2.']}
      extra={(ops) => ({
        label: 'Unitary',
        content: (
          <div className="overflow-x-auto">
            <div className="label mb-1">Your circuit (first 4 columns)</div>
            <MatrixView rows={circuitUnitary(ops, N).map((_, i) => circuitUnitary(ops, N).slice(0, 4).map((col) => formatComplex(col[i], 2)))} />
          </div>
        ),
      })}
    />
  );
}
