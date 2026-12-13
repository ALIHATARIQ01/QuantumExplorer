# Quantum Explorer

An interactive course that teaches quantum computing through live visualizations: **18 lessons in 4 modules, 4 engine-checked challenges, a free circuit Playground**, a progress dashboard and a glossary. Every sphere, bar chart, histogram and animation frame is computed by a hand-written quantum simulator that runs in the browser. There is no backend and no API key: the site is fully static and deploys for free on Vercel.

## Course

| Module | Lessons |
|---|---|
| **1. Basics** (Beginner) | 1 The Qubit · 2 Single-Qubit Gates · 3 Phase: Global vs Relative · 4 Superposition & Interference · 5 Measurement |
| **2. Multi-qubit** (Intermediate) | 6 Two Qubits · 7 Entanglement · 8 The CHSH Game · 9 Circuit Builder |
| **3. Protocols & Algorithms** (Advanced) | 10 Superdense Coding · 11 Teleportation · 12 BB84 Key Distribution (eavesdropper toggle) · 13 Deutsch–Jozsa · 14 Grover's Search · 15 Quantum Fourier Transform |
| **4. Real World** (Advanced) | 16 Noise & Decoherence · 17 3-Qubit Error Correction · 18 VQE: Finding Ground Energy |
| **Challenges** | 19 Final Challenge: Bell State · 20 GHZ on Four (gate budget 4) · 21 SWAP from CNOTs (CNOT only, budget 3) · 22 Build the 3-qubit QFT (H/CP/SWAP, budget 7) |

Every lesson has a plain-language explanation (glossary words show a tooltip on hover, focus or tap), a **key formula**, one interactive experiment, two **Try this** prompts, a three-question quiz, a **Common misconception** box, a guided tour, two live goals and an engine-driven concept animation. Challenges are graded by the engine (state fidelity or full unitary equivalence), never by matching a fixed answer.

## Features

- **Engine** (`src/engine/`, no quantum libraries): complex arithmetic; state vectors up to **8 qubits**; X, Y, Z, H, S, T, Rx, Ry, Rz, P(λ), CNOT, CZ, **controlled-phase CP(θ)**, SWAP, multi-controlled Z, **Toffoli**, **QFT and inverse QFT**; Born-rule sampling and collapse; reduced Bloch vectors; **density matrices** (up to 6 qubits) with **partial trace**, purity, von Neumann entropy and **noise on multi-qubit circuits** (depolarizing, dephasing, amplitude damping after every gate, plus readout error); **Pauli-string expectation values** and shot-based estimates; Hamiltonians and exact ground energies; full circuit unitaries and equivalence checks; CHSH, BB84, superdense coding, teleportation, repetition codes and VQE (parameter-shift gradients).
- **Lesson player**: course tree, stage with live readouts, step panel (STEP n / N, What changed, Back / Next), guided tours that set real inputs, live goals that only the learner can complete, a gate inspector and a trace. Each lesson fills the window and is split into **Explore / Watch / Quiz / Finish** screens (tabs, Back / Next bar, arrow keys, swipe on touch). Tall experiments use in-stage View tabs.
- **Predict first**: in lessons 4, 10, 13, 14 and 15 the learner commits to a guess before the engine runs; correct predictions earn XP.
- **Playground** (`#/playground`): 1–5 qubits, 40 gates, **drag and drop** (mouse, pen and touch) or tap-to-place, drag a placed gate to move it, a gate inspector to change qubits and angles, **undo / redo** (buttons, Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y), 10 presets, **step-through**, amplitudes, 1000-shot histograms and per-qubit Bloch spheres. The circuit is saved locally.
- **Shareable links**: the Playground URL always encodes the circuit, e.g. `#/playground?n=2&c=h0,cx0-1`; **Share link** copies it. A broken link is rejected whole and the last circuit is kept.
- **Export**: **OpenQASM 2.0** (qelib1) and **Qiskit** Python, copy or download; results as **CSV** (probabilities, amplitudes, counts) and a **PNG** chart.
- **Progress dashboard** (`#/progress`): XP and levels, 12 badges, module bars, first-try quiz scores, prediction and Playground stats, and a two-step **reset** button.
- **Search** in the header (press `/`) across lessons, glossary terms and pages; **glossary** page (`#/glossary`) with filter and deep links (`#/glossary#bell-state`).
- **Dark / light mode**: follows the system by default, toggle in the header (or press `T`), choice saved; every SVG and chart uses theme variables.
- **Keyboard shortcuts** (`?` shows them all): `/` search, `T` theme, `[` `]` previous / next lesson, `← →` tour steps then screens, `R` replay, `Space` play / pause, `G` then `P` Playground.
- **Reduced motion**: honours the OS setting, with a header toggle (auto / off / on). With reduced motion, transitions jump to their end state and concept animations do not autoplay.
- **Saved progress** in `localStorage` under `quantum-explorer:progress:v2`. Progress saved by earlier versions (`…:v1`) is migrated automatically and never deleted.
- **Lazy loading**: each lesson and the Playground, Progress and Glossary pages are separate chunks; React and Framer Motion are a separate vendor chunk.

## Architecture

```
                 ┌───────────────────────────────── Browser ─────────────────────────────────┐
  #/…  ────────► │ App shell (App.tsx)                                                       │
                 │  ├─ SettingsProvider (theme, motion) ◄──► localStorage                    │
                 │  ├─ ProgressProvider (v2, migrates v1) ◄──► localStorage                  │
                 │  ├─ useHashRoute ─► Landing | Lesson N | Playground | Progress |           │
                 │  │                  Glossary | Cheatsheet | NotFound   (lazy chunks)      │
                 │  └─ Header: tabs · Search · theme · motion · shortcuts                    │
                 │                                                                           │
                 │ Lessons (src/lessons/)  ── LessonLayout (screens, tours, goals, quiz)     │
                 │ Pages (src/pages/)      ── Playground, ProgressPage, Glossary, …          │
                 │        │  React state = inputs only (angles, gate lists, noise settings)  │
                 │        ▼                                                                  │
                 │ Components (src/components/)                                              │
                 │   BlochSphere · AmplitudeBars · Histogram · CircuitEditor · GateGlyph ·   │
                 │   CircuitMovie · Animator · PredictFirst · Term · Search · Quiz · Goals   │
                 │        ▲  props are engine outputs                                        │
                 │ Engine (src/engine/, pure TypeScript)                                     │
                 │   complex → gates → statevector → circuit (CP, CCX, QFT) → measure/bloch  │
                 │   density (partial trace, entropy, multi-qubit noise) · pauli · unitary   │
                 │   protocols (CHSH, BB84, superdense, teleport, codes, VQE) · frames       │
                 │ lib/: circuitCodec (share + QASM/Qiskit), download (CSV/PNG), history,    │
                 │       glossary, settings, progress, router                                │
                 └───────────────────────────────────────────────────────────────────────────┘
```

Data flows one way: a lesson or the Playground holds inputs, asks the engine for the resulting state, and hands that state to components to draw. Animations interpolate by applying gates with fractional parameters in the engine (e.g. Ry(t·θ), CP(t·θ), controlled-X^t), never by tweening pictures.

### Project layout

```
src/
  engine/      complex, gates, statevector, circuit, measure, bloch, noise, density, pauli,
               unitary, algorithms, protocols, frames + engine.test.ts, expanded.test.ts
  components/  Bloch sphere, bars, histogram, circuit editor, GateGlyph, CircuitMovie, Animator,
               PredictFirst, Term (glossary tooltips), Search, ShortcutsDialog, LessonLayout, …
  lessons/     Lesson1Qubit … Lesson18Vqe, Lesson19Challenge … Lesson22QftBuild, ChallengeLab,
               animations.tsx, meta.ts (lessons, modules, v1 → v2 map), lazy registry + tests
  pages/       Landing, Playground, ProgressPage, Glossary, Cheatsheet, NotFound
  lib/         progress, settings, router, circuitCodec, download, history, glossary, format,
               useCompact, useAnimatedVector
  App.tsx      Shell: header, sidebar, routes, shortcuts, page titles
  features.test.tsx  Codec, exports, history, theme, search, glossary, playground, dashboard
```

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

## Test

```bash
npm run test       # 158 Vitest tests in 6 files
npm run test:watch
```

## Build

```bash
npm run build      # type-checks (tsc -b) and builds to dist/
npm run preview    # serve the production build locally
```

## Deploy to Vercel

1. Push this folder to a GitHub, GitLab or Bitbucket repository.
2. At [vercel.com](https://vercel.com) choose **Add New… → Project** and import the repository. Vercel detects **Vite**.
3. Build Command `npm run build`, Output Directory `dist`, Install Command `npm install`. No environment variables.
4. Click **Deploy**. Hash routing means no rewrite rules are needed, and shared Playground links work on any static host.

Or from the command line: `npm i -g vercel`, then `vercel` and `vercel --prod` in this folder.

## Using exports in Qiskit

Quantum Explorer draws **qubit 0 as the leftmost bit** of every label. Qiskit prints bitstrings with qubit 0 on the right, so a Qiskit count key `"001"` corresponds to `|100⟩` here. The exported code carries this note as a comment. Rotations and phases are exported as `rx/ry/rz`, `u1` (OpenQASM) / `p` (Qiskit) and `cu1` / `cp`; QFT blocks are expanded into H, controlled-phase and SWAP gates.

## Limitations

- The state-vector engine is ideal; noise uses density matrices, which are limited to 6 qubits (4,096 entries) to stay responsive.
- The Playground is limited to 5 qubits and 40 gates; lessons use up to 5.
- Measurement is in the computational basis (other bases via explicit rotation gates).
- The VQE H₂ Hamiltonian uses published two-qubit coefficients at bond length 0.735 Å; the engine computes everything else.
- Progress and the Playground circuit are stored per browser; there are no accounts.
