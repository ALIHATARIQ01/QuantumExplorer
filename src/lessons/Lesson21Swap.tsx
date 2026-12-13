import { useCallback } from 'react';
import { basisLabel, basisState, circuitsEquivalent, circuitUnitary, type Operation, probabilities, runCircuit, single, swap, unitaryOverlap } from '../engine';
import { type QuizQuestion } from '../components';
import { num, stateToKet } from '../lib/format';
import { ChallengeLab, type Check } from './ChallengeLab';

const BUDGET = 3;

export function checkSwap(ops: Operation[]): Check[] {
  const only = ops.every((o) => o.kind === 'cnot');
  const ov = unitaryOverlap(circuitUnitary(ops, 2), circuitUnitary([swap(0, 1)], 2));
  const basisOk = [0, 1, 2, 3].every((x) => probabilities(runCircuit(ops, 2, basisState(x, 2)))[((x & 1) << 1) | (x >> 1)] > 1 - 1e-9);
  return [
    { ok: ops.length > 0 && basisOk, text: 'Swaps every basis input: |01⟩ ↔ |10⟩, |00⟩ and |11⟩ stay' },
    { ok: ops.length > 0 && ov > 1 - 1e-9, text: `Equals SWAP as a unitary, including superpositions and phases (overlap ${num(ov, 4)})` },
    { ok: ops.length > 0 && only, text: 'Uses only CNOT gates' },
    { ok: ops.length > 0 && ops.length <= BUDGET, text: `At most ${BUDGET} gates (you used ${ops.length})` },
  ];
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'Why is checking only |00⟩, |01⟩, |10⟩, |11⟩ not always enough to prove two circuits are equal?',
    options: ['It is always enough', 'Circuits can agree on basis states but differ in relative phases, which show up on superpositions', 'Because of measurement noise', 'Because CNOT is random'],
    answer: 1,
    explanation: 'For example CZ and the identity agree on every basis state up to a sign on |11⟩, but differ on (|0⟩ + |1⟩)(|0⟩ + |1⟩). The engine compares full unitaries.',
  },
  {
    prompt: 'Which sequence implements SWAP?',
    options: ['CNOT q0→q1 three times', 'CNOT q0→q1, CNOT q1→q0, CNOT q0→q1', 'CNOT q0→q1 then CNOT q1→q0', 'H on both, then CNOT'],
    answer: 1,
    explanation: 'Like the XOR-swap trick for integers: a ^= b, b ^= a, a ^= b. Three alternating CNOTs exchange the qubits.',
  },
  {
    prompt: 'Why does this matter on real chips?',
    options: ['It does not', 'Many chips only connect neighbouring qubits, and the compiler inserts SWAPs, each costing 3 CNOTs', 'SWAP is free in hardware', 'CNOTs are slower than SWAPs'],
    answer: 1,
    explanation: 'Moving qubit states around a chip with SWAPs is a major source of extra two-qubit gates, and so of extra noise.',
  },
];

export default function Lesson21() {
  const check = useCallback((ops: Operation[]) => checkSwap(ops), []);
  return (
    <ChallengeLab
      id={21}
      n={2}
      gates={['CNOT']}
      budget={BUDGET}
      check={check}
      learn={['Circuit identities', 'Checking whole unitaries', 'The XOR-swap trick', 'Why compilers care about SWAPs']}
      explanation={
        <p>
          Your hardware has no SWAP gate, only CNOT. Build a circuit that exchanges two qubits exactly, for every possible input. The engine runs your
          circuit on all four basis states to build its full unitary matrix and compares it with SWAP, so phase mistakes are caught too.
        </p>
      }
      formula={{ expr: 'SWAP = CNOT₀₁ · CNOT₁₀ · CNOT₀₁', caption: 'Check: |Tr(U†·SWAP)| / 4 = 1 means equal up to a global phase.' }}
      misconception={{ myth: 'If a circuit gives the right answer on 0s and 1s, it is correct.', fact: 'Quantum circuits must also be right on superpositions. Two circuits can match on every basis input and still differ by relative phases.' }}
      tryThis={['Try two CNOTs first and look at the truth table: what is still wrong?', 'Find the solution, then reverse the direction of every CNOT. Does it still work?']}
      quiz={quiz}
      hints={['Think of CNOT as b ← b XOR a. How do you swap two integers with XOR?', 'Alternate the direction: control q0, then control q1, then control q0 again.']}
      extra={(ops) => ({
        label: 'Truth table',
        content: (
          <div className="space-y-2">
            <table className="w-full max-w-md text-left font-mono text-[12px]" aria-label="Truth table">
              <thead className="text-stone-500">
                <tr>
                  <th>input</th>
                  <th>your output</th>
                  <th>SWAP</th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3].map((x) => (
                  <tr key={x}>
                    <td>|{basisLabel(x, 2)}⟩</td>
                    <td>{stateToKet(runCircuit(ops, 2, basisState(x, 2)))}</td>
                    <td>|{basisLabel(((x & 1) << 1) | (x >> 1), 2)}⟩</td>
                  </tr>
                ))}
                <tr>
                  <td>|+1⟩</td>
                  <td>{stateToKet(runCircuit(ops, 2, runCircuit([single('H', 0), single('X', 1)], 2)))}</td>
                  <td>{stateToKet(runCircuit([swap(0, 1)], 2, runCircuit([single('H', 0), single('X', 1)], 2)))}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-[11px] text-stone-500">Equivalent to SWAP: {circuitsEquivalent(ops, [swap(0, 1)], 2) ? 'yes' : 'not yet'}.</p>
          </div>
        ),
      })}
    />
  );
}
