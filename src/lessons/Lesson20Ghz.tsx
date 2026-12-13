import { useCallback } from 'react';
import { entanglementEntropy, fidelity, ghzOps, type Operation, runCircuit } from '../engine';
import { type QuizQuestion } from '../components';
import { num } from '../lib/format';
import { ChallengeLab, type Check } from './ChallengeLab';

const N = 4;
const BUDGET = 4;
const target = runCircuit(ghzOps(N), N);

export function checkGhz(ops: Operation[]): Check[] {
  const s = runCircuit(ops, N);
  const f = fidelity(s, target);
  const ent = [1, 2, 3].map((k) => entanglementEntropy(s, Array.from({ length: k }, (_, i) => i), N));
  return [
    { ok: f > 1 - 1e-9, text: `State is (|0000⟩ + |1111⟩)/√2 (fidelity ${num(f, 4)})` },
    { ok: ent.every((e) => Math.abs(e - 1) < 1e-6), text: `Every cut q0… | …q3 carries exactly 1 bit of entanglement (${ent.map((e) => num(e, 2)).join(', ')})` },
    { ok: ops.length > 0 && ops.length <= BUDGET, text: `Uses at most ${BUDGET} gates (you used ${ops.length})` },
  ];
}

const quiz: QuizQuestion[] = [
  {
    prompt: 'You measure one qubit of a 4-qubit GHZ state and get 1. What happens to the other three?',
    options: ['Nothing', 'They all become 1', 'They become random', 'They become 0'],
    answer: 1,
    explanation: 'Only |0000⟩ and |1111⟩ have amplitude, so one result fixes all four qubits.',
  },
  {
    prompt: 'Why can you not make a 4-qubit GHZ state with fewer than 4 gates here?',
    options: ['Gates are slow', 'One H creates the superposition, and each of the 3 other qubits needs a two-qubit gate to join in', 'GHZ needs Toffolis', 'You can, with 2'],
    answer: 1,
    explanation: 'Each two-qubit gate can link at most one new qubit to the entangled group, so 3 links plus the H makes 4.',
  },
  {
    prompt: 'Does the CNOT chain have to be q0→q1→q2→q3?',
    options: ['Yes, only that order works', 'No: any tree, like q0→q1, q0→q2, q0→q3, also works', 'It must go backwards', 'Only with SWAPs'],
    answer: 1,
    explanation: 'Every qubit just needs to copy a qubit that already holds the superposition. A star from q0 works as well as a chain.',
  },
];

export default function Lesson20() {
  const check = useCallback((ops: Operation[]) => checkGhz(ops), []);
  return (
    <ChallengeLab
      id={20}
      n={N}
      gates={['H', 'X', 'Z', 'CNOT', 'CZ', 'SWAP']}
      budget={BUDGET}
      check={check}
      learn={['Spreading entanglement', 'Gate budgets', 'Entanglement across every cut', 'Chains vs stars']}
      explanation={
        <p>
          Build the four-qubit GHZ state (|0000⟩ + |1111⟩)/√2 starting from |0000⟩, using at most {BUDGET} gates. The engine checks the final state
          exactly and also computes the entanglement entropy across every cut: a true GHZ state has exactly one bit of entanglement no matter where you
          split it.
        </p>
      }
      formula={{ expr: '|GHZ₄⟩ = (|0000⟩ + |1111⟩)/√2', caption: 'Entropy of any group of qubits = 1 bit: S(ρ_A) = −Tr ρ_A log₂ ρ_A.' }}
      misconception={{ myth: 'A GHZ state is just four Bell pairs.', fact: 'Bell pairs link qubits two at a time. In GHZ all four share one correlation, so tracing out any qubit leaves the rest classically correlated, not entangled.' }}
      tryThis={['Start with an H, then add CNOTs one at a time and watch the entropy checks.', 'Find a second solution that is a star (every CNOT controlled by q0) instead of a chain.']}
      quiz={quiz}
      hints={['You need one gate to create superposition. Which qubit?', 'After H on q0, one CNOT gives a Bell pair. Each further CNOT brings one more qubit into the same correlation.']}
    />
  );
}
