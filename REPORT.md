# Quantum Explorer: Project Report (v5)

## 1. Problem statement

Quantum computing is usually taught with linear algebra on a whiteboard. Learners meet amplitudes, phases, entanglement and interference as symbols long before they build any intuition for them. Interactive explainers such as Protocol Explorer and Designed to Scale show that short, sequential lessons with one live experiment each build that intuition far better.

Quantum Explorer is such a course: a free, static web app where every visualization is driven by a real simulator, not scripted animation, so what the learner sees is exactly what the mathematics predicts. Version 5 expands the original nine-lesson app into a full course (18 lessons, 4 challenges) with a free Playground, exports and a progress system, without rebuilding it.

## 2. What changed in v5

| Area | v4 | v5 |
|---|---|---|
| Lessons | 9 | 18 lessons in 4 modules + 4 challenges (22 routes) |
| Engine | ≤ 5 qubits, 1-qubit noise | ≤ 8 qubits; CP, Toffoli, QFT/QFT†; partial trace, entropy; multi-qubit noise (≤ 6 qubits); Pauli expectation values; unitaries; protocols; VQE |
| Lesson content | explanation, experiment, try-this, 2–3 quiz questions | + key formula, common misconception, exactly 3 quiz questions, glossary tooltips |
| Free building | Sandbox lesson (≤ 3 qubits, click to place) | Playground: ≤ 5 qubits, drag and drop incl. touch, undo/redo, presets, step-through, share links, OpenQASM/Qiskit/CSV/PNG export |
| Progress | completed lessons (v1 key) | v2 key with quiz scores, goals, predictions, XP, levels, 12 badges, dashboard and reset; v1 migrated, never deleted |
| UI | cream light theme | light + dark (system default, saved), reduced-motion toggle, search, glossary, shortcuts, swipe |
| Tests | 68 | 158 |

## 3. The course

| # | Lesson | Experiment (all values from the engine) |
|---|---|---|
| 1 | The Qubit | Drag the Bloch point; α, β, P(0), P(1) |
| 2 | Single-Qubit Gates | Gates as continuous rotations; matrices |
| 3 | Phase: Global vs Relative | γ and φ sliders; probabilities ignore γ, interference reveals φ |
| 4 | Superposition & Interference | Mach–Zehnder H·P(φ)·H, which-path toggle via full dephasing, phasor diagram, predict-first shots |
| 5 | Measurement | Shots converging to the Born rule |
| 6 | Two Qubits | Tensor products, CNOT, factorisation test |
| 7 | Entanglement | Bell state, collapse, factoring test, **partial trace** pane (reduced ρ, purity, entropy) |
| 8 | The CHSH Game | Measurement angles, Werner visibility, played rounds vs classical 75% bound |
| 9 | Circuit Builder | 1–4 qubits, Toffoli and GHZ presets, trace, per-qubit spheres |
| 10 | Superdense Coding | Choose 2 bits, watch Alice's gate move the pair between Bell states |
| 11 | Teleportation | Any state, forced or random outcomes, corrections on/off, deferred-measurement movie with Bob's sphere |
| 12 | BB84 | 16–256 qubits, Eve on/off, sifting table, QBER vs 11% alarm |
| 13 | Deutsch–Jozsa | Mystery oracles, predict first, circuit movie |
| 14 | Grover's Search | Signed amplitudes, mean line, success curve, predict first |
| 15 | Quantum Fourier Transform | Basis or periodic input, inverse toggle, per-qubit phases, predict the peak count |
| 16 | Noise & Decoherence | 1-qubit channels plus **multi-qubit GHZ under per-gate noise** and readout error |
| 17 | 3-Qubit Error Correction | Bit/phase codes, error injection, syndrome, Toffoli-based correction, Monte Carlo logical error rate vs 3p² − 2p³ |
| 18 | VQE | H₂ and Ising Hamiltonians, energy landscape, sliders, gradient-descent optimizer, shot estimates |
| 19–22 | Challenges | Bell state; GHZ on four (≤ 4 gates); SWAP from CNOTs (≤ 3); 3-qubit QFT from H/CP/SWAP (≤ 7), graded by fidelity or unitary overlap |

Old links keep working: `#/lesson/N` now points to the new numbering, and saved v1 progress is mapped (old 3→5, 4→6, 5→7, 6→9, 7→13+14, 8→16, 9→19).

## 4. Technical design

**State vectors** (`statevector.ts`). `Complex[2^n]`, qubit 0 = leftmost bit (mask `1 << (n−1−q)`). Single-qubit gates loop over index pairs (O(2ⁿ) per gate). `applyMultiControlledGate` generalises controlled gates to any list of controls (Toffoli = two controls on X); `applyControlledPhase` multiplies amplitudes with both bits set by e^{iθ}. `MAX_QUBITS = 8` (256 amplitudes); 64 gates on 8 qubits run well under 500 ms in tests.

**Circuits** (`circuit.ts`). The `Operation` union adds `cp`, `ccx` and `qft` (with `inverse`). `qftOps` expands QFT into H, CP(π/2^k) and the final swaps (first listed qubit is most significant); the inverse reverses the list and negates angles. Tests check the expansion equals the DFT matrix for n = 1…5.

**Density matrices** (`density.ts`). ρ is a 2ⁿ×2ⁿ complex matrix (n ≤ 6). Unitaries are applied as U ρ U† by running the state-vector routine over columns, conjugate-transposing, and repeating, so every gate the engine knows works on ρ without extra code. Kraus channels act on any qubit; `runNoisyCircuit` applies the chosen channel to every qubit a gate touched, and readout error mixes outcome probabilities. `partialTrace` sums over traced-out indices; eigenvalues of Hermitian matrices use a real-symmetric embedding [[A, −B], [B, A]] with Jacobi rotations, giving von Neumann entropy and entanglement entropy.

**Observables** (`pauli.ts`). Pauli strings are applied directly to the state, ⟨P⟩ = ⟨ψ|P|ψ⟩; Hamiltonians are weighted sums. `estimatePauli` simulates real hardware: rotate each qubit into the right basis (H for X, S†H for Y), sample shots and average parities.

**Protocols** (`protocols.ts`). CHSH correlations and win probability (cos²(π/8) ≈ 85.4% at optimal angles, 2√2 Bell value), Werner states (CHSH violation only above v = 1/√2); BB84 with intercept-resend (expected QBER = f/4); superdense coding; teleportation with forced or random outcomes and optional corrections; repetition codes with syndrome decoding; VQE ansatz (Ry–CNOT–Ry) with parameter-shift gradients, exact ground energy by diagonalisation (H₂: −1.857275 Ha).

**Unitaries** (`unitary.ts`). `circuitUnitary` runs the circuit on every basis state; `unitaryOverlap = |Tr(U†V)|/2ⁿ` ignores global phase and grades challenges 21 and 22.

**Animations** (`frames.ts`). `partialGate(op, t)` gives a fractional version of any gate (Rx(tθ), CP(tθ), controlled-X^t, SWAP^t = CNOT·CNOT^t·CNOT); `circuitFrames` turns a whole circuit into smooth engine frames for `CircuitMovie`.

**App** (`lib/`). `circuitCodec` encodes circuits as `h0,cx0-1,rx2_1.570796` and writes OpenQASM 2 / Qiskit; `history` is a generic undo/redo stack; `settings` stores theme and motion choices and sets `html.dark` / `html.reduce-motion` (an inline script in `index.html` applies the theme before first paint); `glossary` drives tooltips (`withGlossary` links the first mention of up to 4 terms per explanation), search and the glossary page.

**Theming.** All colours are Tailwind v4 theme variables plus SVG variables (`--svg-ink`, `--q1`, `--gate`, `--chart-bg`, …) redefined under `:root.dark`, so every chart and sphere switches without per-component code.

## 5. Testing

`npm run test` runs **158 Vitest tests** in 6 files:

- **Engine (38 + 44)**: the original physics suite, plus 8-qubit GHZ and the 9-qubit limit, performance, CP/CZ equivalence and symmetry, Toffoli truth table and decomposition, QFT = DFT (n = 1…5), inverse QFT, periodic-state peaks, partial trace and entropies, Hermitian eigenvalues, density evolution vs state vector, multi-qubit noise (GHZ fidelity), dephasing and readout error, Pauli expectations and shot estimates, Hamiltonian matrices, superdense coding, CHSH values and win rates, BB84 QBER, repetition codes and logical error rate, VQE ground state/gradient/optimizer, fractional gates and SWAP^t, Werner threshold, teleportation branches and the deferred circuit.
- **Components (10)**: projection and slerp, quiz, circuit editor (add, inspect, delete), bars and histogram labels, progress v2 round trip, **v1 → v2 migration without touching the v1 record**, XP and badges, routing.
- **Lessons (39)**: every one of the 22 routes renders its formula, misconception, two Try-this prompts, exactly three quiz questions, Watch screen (lessons) and Finish screen; screen navigation; tours drive the engine; goals latch and are not completed by tours; lesson-specific checks (phase, interference, superdense, BB84, error correction, challenge checkers, lesson 21 solved via the editor, lesson 19 end to end).
- **Features (23)**: codec round trip for every operation kind and rejection of bad links; share-link parsing; **OpenQASM export re-parsed and re-simulated to the same unitary**; Qiskit method names; angle formatting; CSV; undo/redo; theme toggle and persistence; `T` and `?` shortcuts; motion toggle; search ranking and Enter navigation; glossary linking and tooltip; glossary filter; Playground gate placement, tap-to-place, undo/redo, URL sync, step-through, inspector edits, Delete key, presets, export panel, shots recorded for XP; dashboard and two-step reset.
- **App (4)**: landing, 404, navigation, titles.

Layout was checked with headless Chrome on the production build for every lesson: no page scroll at 1366×768, 1440×900 and 375×812 (light theme; dark mode was spot-checked with screenshots of lessons 7, 11, 14, 18, the Playground and the dashboard, since theming changes colours only). At 1440×900 every stage fits; at 1366×768 a few long experiments (lessons 9, 11, 17 after running) scroll by up to ~130 px inside their own stage.

## 6. Screenshots to capture

1. Landing page (light) and the same in dark mode.
2. Lesson 4: interference with the phasor diagram and a predict-first result.
3. Lesson 7: Partial trace pane showing the mixed reduced state.
4. Lesson 8: CHSH win rate above the 75% line.
5. Lesson 12: BB84 with Eve on and the QBER alarm.
6. Lesson 15: QFT of a periodic input with peaks.
7. Lesson 17: syndrome pointing at the flipped qubit.
8. Lesson 18: VQE landscape and optimizer path reaching the ground energy.
9. Playground: dragging a gate (touch or mouse), then the Export tab with OpenQASM.
10. Progress dashboard with a few badges.
11. Mobile (375 px) lesson and Playground.

## 7. Future work

- Phase estimation and Shor's period finding built on the QFT.
- Noise in the Playground (density mode for ≤ 5 qubits) and measurement in arbitrary bases.
- Importing OpenQASM into the Playground.
- Translations.

## 8. Three-minute demo script

**0:00–0:20 · Landing.** "Quantum Explorer is a free course: 18 lessons, 4 challenges and a Playground. Every picture is computed by a simulator I wrote, with no quantum libraries and no server." Press `T` to show dark mode, press again.

**0:20–0:45 · Lesson 4, Interference.** Predict the outcome, run 200 shots. Slide φ: "Two paths add like waves; at φ = π the |0⟩ paths cancel." Toggle which-path: "Knowing the path kills the interference."

**0:45–1:10 · Lesson 7 → 8.** Build the Bell pair, open Partial trace: "Each qubit alone is maximally mixed, entropy one bit." In CHSH, play rounds: "Classical strategies cap at 75%; entanglement wins about 85%."

**1:10–1:35 · Lesson 12, BB84.** Send 256 qubits without Eve (QBER 0), then with Eve: "Her measurements leave about 25% errors, above the 11% alarm, so the key is thrown away."

**1:35–1:55 · Lesson 17.** Inject an X error on q1, step: "The syndrome 11 points at q1 without measuring the data; the Toffoli fixes it." Two errors: "The code fails, exactly the 3p² rate in the chart."

**1:55–2:15 · Lesson 18, VQE.** Run the optimizer: "The engine measures each Pauli term, gradients come from the parameter-shift rule, and we reach −1.857 Ha, the exact H₂ ground energy."

**2:15–2:45 · Playground.** Drag H and CNOT onto the wires, add a QFT, step through, run 1000 shots. Undo, redo. Click Share link: "The whole circuit is in the URL." Open Export: "Here it is as OpenQASM and Qiskit, ready to run on real hardware."

**2:45–3:00 · Progress.** Open the dashboard: XP, badges, quiz scores. "158 automated tests cover the physics and the app; it's a static site, so it deploys to Vercel for free."
