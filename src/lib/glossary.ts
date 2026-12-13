/** Glossary used by the glossary page, lesson search and hover tooltips in explanations. */
export interface GlossaryEntry {
  term: string;
  /** Other spellings that should link to the same entry (matched case-insensitively). */
  aliases?: string[];
  definition: string;
  /** Lesson that teaches it best. */
  lesson?: number;
}

export const GLOSSARY: GlossaryEntry[] = [
  { term: 'Qubit', aliases: ['qubits'], definition: 'A two-level quantum system. Its state is α|0⟩ + β|1⟩ with |α|² + |β|² = 1.', lesson: 1 },
  { term: 'Amplitude', aliases: ['amplitudes'], definition: 'A complex number attached to each basis state. Its squared magnitude is the probability of measuring that state.', lesson: 1 },
  { term: 'Superposition', definition: 'A state with non-zero amplitude on more than one basis state, such as (|0⟩ + |1⟩)/√2. It is not "both at once" but a single definite quantum state.', lesson: 4 },
  { term: 'Bloch sphere', definition: 'A sphere on which every single-qubit pure state is a point: |0⟩ at the north pole, |1⟩ at the south pole, phase as longitude.', lesson: 1 },
  { term: 'Gate', aliases: ['gates'], definition: 'A reversible (unitary) operation on one or more qubits. On the Bloch sphere a single-qubit gate is a rotation.', lesson: 2 },
  { term: 'Hadamard', aliases: ['H gate'], definition: 'The gate H that maps |0⟩ to |+⟩ and |1⟩ to |−⟩, creating or undoing an equal superposition.', lesson: 2 },
  { term: 'Pauli', aliases: ['Pauli gates'], definition: 'The X, Y and Z gates: half-turns of the Bloch sphere about the x, y and z axes.', lesson: 2 },
  { term: 'Unitary', definition: 'A matrix U with U†U = I. Every gate is unitary, so it preserves total probability and can be undone.', lesson: 2 },
  { term: 'Global phase', definition: 'A factor e^{iγ} multiplying the whole state. It changes nothing you can ever measure.', lesson: 3 },
  { term: 'Relative phase', definition: 'The phase between amplitudes, such as the φ in |0⟩ + e^{iφ}|1⟩. It is measurable through interference.', lesson: 3 },
  { term: 'Interference', definition: 'Amplitudes from different paths add as complex numbers, so they can reinforce or cancel.', lesson: 4 },
  { term: 'Born rule', definition: 'The probability of an outcome equals the squared magnitude of its amplitude.', lesson: 5 },
  { term: 'Measurement', definition: 'Reading a qubit in a basis. It gives a random outcome by the Born rule and collapses the state to that outcome.', lesson: 5 },
  { term: 'Collapse', definition: 'After a measurement the state becomes the basis state that was observed (renormalised).', lesson: 5 },
  { term: 'Shots', aliases: ['shot'], definition: 'Repeated runs of the same circuit. Counts over many shots estimate the probabilities.', lesson: 5 },
  { term: 'Tensor product', definition: 'How independent systems combine: n qubits live in a 2ⁿ-dimensional space whose basis states are bit strings.', lesson: 6 },
  { term: 'CNOT', definition: 'Controlled-NOT: flips the target qubit when the control is |1⟩. The workhorse two-qubit gate.', lesson: 6 },
  { term: 'Entanglement', aliases: ['entangled'], definition: 'A multi-qubit state that cannot be written as a product of single-qubit states. Its parts are correlated more strongly than any classical system allows.', lesson: 7 },
  { term: 'Bell state', aliases: ['Bell pair', 'Bell states'], definition: 'One of four maximally entangled two-qubit states, such as (|00⟩ + |11⟩)/√2.', lesson: 7 },
  { term: 'Partial trace', definition: 'The operation that gives the state of part of a system, ignoring the rest. For an entangled qubit it yields a mixed state.', lesson: 7 },
  { term: 'Density matrix', definition: 'ρ, a description of a quantum state that also covers mixtures and noise. A pure state |ψ⟩ has ρ = |ψ⟩⟨ψ|.', lesson: 16 },
  { term: 'Mixed state', definition: 'A statistical mixture of pure states, with purity Tr(ρ²) below 1. Noise and partial traces produce them.', lesson: 7 },
  { term: 'CHSH', aliases: ['Bell inequality'], definition: 'A test of local realism: classical strategies win the CHSH game at most 75% of the time, entangled qubits reach about 85%.', lesson: 8 },
  { term: 'Superdense coding', definition: 'Sending two classical bits by transmitting one qubit of a shared Bell pair.', lesson: 10 },
  { term: 'Teleportation', definition: 'Moving an unknown qubit state using a shared Bell pair and two classical bits. No information travels faster than light.', lesson: 11 },
  { term: 'No-cloning', definition: 'No device can copy an unknown quantum state. It is why teleportation destroys the original and why BB84 can catch spies.', lesson: 11 },
  { term: 'BB84', definition: 'A quantum key distribution protocol. An eavesdropper who measures in random bases leaves about 25% errors in the sifted key.', lesson: 12 },
  { term: 'QBER', definition: 'Quantum bit error rate: the fraction of disagreeing bits in the sifted key. Above about 11% the key is abandoned.', lesson: 12 },
  { term: 'Oracle', definition: 'A black-box gate that marks answers, usually by flipping their phase.', lesson: 13 },
  { term: 'Deutsch–Jozsa', aliases: ['Deutsch-Jozsa'], definition: 'An algorithm that tells constant from balanced functions with one query instead of up to 2ⁿ⁻¹ + 1.', lesson: 13 },
  { term: 'Grover', aliases: ["Grover's search"], definition: 'An algorithm that finds a marked item among N in about (π/4)√N oracle calls by amplifying its amplitude.', lesson: 14 },
  { term: 'Amplitude amplification', definition: 'Repeatedly reflecting the state so that the amplitude of good answers grows, the core of Grover.', lesson: 14 },
  { term: 'QFT', aliases: ['Quantum Fourier Transform'], definition: 'The discrete Fourier transform on amplitudes, built from H and controlled-phase gates. Turns periodicity into peaks.', lesson: 15 },
  { term: 'Controlled phase', aliases: ['CP'], definition: 'CP(θ) multiplies |11⟩ by e^{iθ}. Symmetric in its two qubits; CP(π) is CZ.', lesson: 15 },
  { term: 'Toffoli', aliases: ['CCX'], definition: 'A three-qubit gate that flips the target when both controls are |1⟩: a reversible AND.', lesson: 9 },
  { term: 'Decoherence', definition: 'Loss of quantum behaviour as a system leaks information to its environment.', lesson: 16 },
  { term: 'Fidelity', definition: 'How close a state is to the intended one: 1 means identical, lower means errors crept in.', lesson: 16 },
  { term: 'Kraus operators', definition: 'The matrices that describe a noise channel: ρ → Σ Kᵢ ρ Kᵢ†.', lesson: 16 },
  { term: 'Syndrome', definition: 'Parity checks measured on ancilla qubits that locate an error without measuring (and destroying) the encoded data.', lesson: 17 },
  { term: 'Ancilla', aliases: ['ancillas', 'ancilla qubits'], definition: 'A helper qubit used during a computation, for example to record a syndrome.', lesson: 17 },
  { term: 'Logical qubit', definition: 'One qubit of information spread over several physical qubits so errors can be corrected.', lesson: 17 },
  { term: 'Hamiltonian', definition: 'The operator that gives a system its energies. VQE estimates its lowest eigenvalue.', lesson: 18 },
  { term: 'Expectation value', aliases: ['expectation'], definition: '⟨ψ|O|ψ⟩, the average result of measuring observable O many times.', lesson: 18 },
  { term: 'VQE', aliases: ['variational quantum eigensolver'], definition: 'A hybrid algorithm: a classical optimiser tunes circuit angles to minimise a measured energy.', lesson: 18 },
  { term: 'Ansatz', definition: 'The parameterised circuit whose angles VQE adjusts.', lesson: 18 },
  { term: 'GHZ state', aliases: ['GHZ'], definition: '(|00…0⟩ + |11…1⟩)/√2, entanglement across many qubits.', lesson: 20 },
  { term: 'OpenQASM', aliases: ['QASM'], definition: 'A text format for quantum circuits understood by most toolkits. The playground can export it.' },
];

export const glossaryAnchor = (term: string): string => term.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** All matchable phrases, longest first so "Bell state" wins over "Bell". */
export const GLOSSARY_PHRASES: { phrase: string; entry: GlossaryEntry }[] = GLOSSARY.flatMap((e) => [e.term, ...(e.aliases ?? [])].map((phrase) => ({ phrase, entry: e }))).sort((a, b) => b.phrase.length - a.phrase.length);

export function findGlossary(term: string): GlossaryEntry | undefined {
  const t = term.toLowerCase();
  return GLOSSARY_PHRASES.find((p) => p.phrase.toLowerCase() === t)?.entry;
}
