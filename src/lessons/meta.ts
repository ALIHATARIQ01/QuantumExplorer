/** Lesson metadata, kept separate from lesson components to avoid import cycles. */
export interface LessonMeta {
  id: number;
  title: string;
  summary: string;
  icon: string;
  /** Short concept tags shown as pills (also used by lesson search). */
  tags: string[];
  /** Challenges are graded by the engine and worth extra XP. */
  challenge?: boolean;
}

export const LESSONS: LessonMeta[] = [
  // Basics
  { id: 1, title: 'The Qubit', summary: 'Drag a state around the Bloch sphere and read off α, β and probabilities.', icon: '◉', tags: ['Superposition', 'Bloch sphere', 'Amplitude'] },
  { id: 2, title: 'Single-Qubit Gates', summary: 'X, Y, Z, H, S and T as rotations of the Bloch vector.', icon: '↻', tags: ['Gates', 'Rotations', 'Pauli'] },
  { id: 3, title: 'Phase: Global vs Relative', summary: 'Why e^{iγ} on the whole state is invisible but a phase between |0⟩ and |1⟩ is not.', icon: '◐', tags: ['Phase', 'Global phase', 'Relative phase'] },
  { id: 4, title: 'Superposition & Interference', summary: 'Split, phase-shift and recombine: amplitudes add and cancel like waves.', icon: '≋', tags: ['Interference', 'Mach–Zehnder', 'Hadamard'] },
  { id: 5, title: 'Measurement', summary: 'Sample a qubit many times and watch the Born rule emerge.', icon: '▥', tags: ['Born rule', 'Collapse', 'Shots'] },
  // Multi-qubit
  { id: 6, title: 'Two Qubits', summary: 'Four amplitudes, tensor products and the CNOT gate.', icon: '⊗', tags: ['Tensor product', 'CNOT'] },
  { id: 7, title: 'Entanglement', summary: 'Build a Bell state, measure one qubit and see the other collapse.', icon: '∞', tags: ['Bell state', 'Correlation', 'Partial trace'] },
  { id: 8, title: 'The CHSH Game', summary: 'Win a cooperative game 85% of the time, beating the classical 75% limit.', icon: '♞', tags: ['Bell inequality', 'CHSH', 'Nonlocality'] },
  { id: 9, title: 'Circuit Builder', summary: 'Compose 1–4 qubit circuits with Toffoli and CP gates and step through them.', icon: '⎍', tags: ['Circuits', 'Step-through', 'Toffoli'] },
  // Protocols and algorithms
  { id: 10, title: 'Superdense Coding', summary: 'Send two classical bits by moving one entangled qubit.', icon: '⇉', tags: ['Protocol', 'Bell basis'] },
  { id: 11, title: 'Teleportation', summary: 'Move an unknown qubit state with a Bell pair and two classical bits.', icon: '⇝', tags: ['Protocol', 'Classical bits', 'Corrections'] },
  { id: 12, title: 'BB84 Key Distribution', summary: 'Share a secret key and catch an eavesdropper by her errors.', icon: '🔑', tags: ['Cryptography', 'QKD', 'Eavesdropper'] },
  { id: 13, title: 'Deutsch–Jozsa', summary: 'Decide constant or balanced with a single oracle query.', icon: '⚖', tags: ['Oracle', 'Interference', 'Speed-up'] },
  { id: 14, title: "Grover's Search", summary: 'Amplify the marked item with an oracle and a diffuser.', icon: '⚡', tags: ['Search', 'Amplitude amplification'] },
  { id: 15, title: 'Quantum Fourier Transform', summary: 'Turn a period hidden in amplitudes into sharp peaks.', icon: '∿', tags: ['QFT', 'Period finding', 'Controlled phase'] },
  // Real world
  { id: 16, title: 'Noise & Decoherence', summary: 'Watch noise shrink the Bloch vector and erode multi-qubit circuits.', icon: '≈', tags: ['Density matrix', 'Kraus', 'Fidelity'] },
  { id: 17, title: '3-Qubit Error Correction', summary: 'Spread one qubit over three, measure a syndrome and fix the error.', icon: '⛨', tags: ['Repetition code', 'Syndrome', 'Logical qubit'] },
  { id: 18, title: 'VQE: Finding Ground Energy', summary: 'Tune a 2-qubit circuit so its energy matches the H₂ ground state.', icon: '⛰', tags: ['Variational', 'Expectation value', 'Hamiltonian'] },
  // Challenges
  { id: 19, title: 'Final Challenge: Bell State', summary: 'Make a Bell state with the fewest gates and verify it.', icon: '★', tags: ['Capstone', 'Lab'], challenge: true },
  { id: 20, title: 'Challenge II: GHZ on Four', summary: 'Entangle four qubits into a GHZ state using a limited gate budget.', icon: '✦', tags: ['Capstone', 'GHZ'], challenge: true },
  { id: 21, title: 'Challenge III: SWAP from CNOTs', summary: 'Rebuild SWAP using only CNOT gates, checked on every input.', icon: '✧', tags: ['Capstone', 'Unitary'], challenge: true },
  { id: 22, title: 'Challenge IV: Build the QFT', summary: 'Assemble the 3-qubit QFT from H, CP and SWAP, verified as an 8×8 unitary.', icon: '✪', tags: ['Capstone', 'QFT'], challenge: true },
];

export const lessonById = (id: number): LessonMeta | undefined => LESSONS.find((l) => l.id === id);

/** Course modules, used by the sidebar tree, breadcrumbs and difficulty labels. */
export interface CourseModule {
  index: number;
  title: string;
  lessons: number[];
  /** Folder colour in the course tree. */
  color: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Challenge';
}

export const MODULES: CourseModule[] = [
  { index: 1, title: 'Basics', lessons: [1, 2, 3, 4, 5], color: '#d9a441', level: 'Beginner' },
  { index: 2, title: 'Multi-qubit', lessons: [6, 7, 8, 9], color: '#4f8a2b', level: 'Intermediate' },
  { index: 3, title: 'Protocols & Algorithms', lessons: [10, 11, 12, 13, 14, 15], color: '#7c5cc4', level: 'Advanced' },
  { index: 4, title: 'Real World', lessons: [16, 17, 18], color: '#c2553d', level: 'Advanced' },
  { index: 5, title: 'Challenges', lessons: [19, 20, 21, 22], color: '#2f7fa8', level: 'Challenge' },
];

export const moduleOf = (lessonId: number): CourseModule | undefined => MODULES.find((m) => m.lessons.includes(lessonId));

/**
 * Version 1 of the course had 9 lessons. Their completion carries over to the
 * lessons that now teach the same material (old lesson 7 covered both
 * Deutsch–Jozsa and Grover).
 */
export const V1_LESSON_MAP: Record<number, number[]> = {
  1: [1],
  2: [2],
  3: [5],
  4: [6],
  5: [7],
  6: [9],
  7: [13, 14],
  8: [16],
  9: [19],
};
