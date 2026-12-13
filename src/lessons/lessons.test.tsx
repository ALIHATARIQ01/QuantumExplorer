import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentType } from 'react';
import { ProgressProvider } from '../lib/progress';
import { LESSONS } from './meta';
import Lesson1 from './Lesson1Qubit';
import Lesson2 from './Lesson2Gates';
import Lesson3 from './Lesson3Phase';
import Lesson4 from './Lesson4Interference';
import Lesson5 from './Lesson5Measurement';
import Lesson6 from './Lesson6TwoQubits';
import Lesson7 from './Lesson7Entanglement';
import Lesson8 from './Lesson8Chsh';
import Lesson9 from './Lesson9CircuitBuilder';
import Lesson10 from './Lesson10Superdense';
import Lesson11 from './Lesson11Teleportation';
import Lesson12 from './Lesson12Bb84';
import Lesson13 from './Lesson13DeutschJozsa';
import Lesson14 from './Lesson14Grover';
import Lesson15 from './Lesson15Qft';
import Lesson16 from './Lesson16Noise';
import Lesson17 from './Lesson17ErrorCorrection';
import Lesson18 from './Lesson18Vqe';
import Lesson19, { verifyByMeasurement } from './Lesson19Challenge';
import Lesson20, { checkGhz } from './Lesson20Ghz';
import Lesson21, { checkSwap } from './Lesson21Swap';
import Lesson22, { checkQft } from './Lesson22QftBuild';
import { cnot, cp, qftOps, single, swap } from '../engine';

afterEach(cleanup);

const ALL: [number, ComponentType][] = [
  [1, Lesson1],
  [2, Lesson2],
  [3, Lesson3],
  [4, Lesson4],
  [5, Lesson5],
  [6, Lesson6],
  [7, Lesson7],
  [8, Lesson8],
  [9, Lesson9],
  [10, Lesson10],
  [11, Lesson11],
  [12, Lesson12],
  [13, Lesson13],
  [14, Lesson14],
  [15, Lesson15],
  [16, Lesson16],
  [17, Lesson17],
  [18, Lesson18],
  [19, Lesson19],
  [20, Lesson20],
  [21, Lesson21],
  [22, Lesson22],
];

describe('lessons', () => {
  it('the course has 18 lessons in 4 modules plus 4 challenges', () => {
    expect(LESSONS).toHaveLength(22);
    expect(LESSONS.filter((l) => !l.challenge)).toHaveLength(18);
    expect(LESSONS.filter((l) => l.challenge)).toHaveLength(4);
  });

  it.each(ALL)('lesson %i renders its title, explanation, formula, misconception, experiment, two prompts and a 3-question quiz', (id, Lesson) => {
    render(
      <ProgressProvider>
        <Lesson />
      </ProgressProvider>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(LESSONS[id - 1].title);
    // Explore screen: experiment, live readouts, step panel, try-this list.
    expect(screen.getByRole('region', { name: 'Experiment' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Live readouts' }).children.length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("You'll learn")).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Try this', hidden: true }).querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByLabelText('Key formula')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Misconception' }));
    expect(screen.getByLabelText('Common misconception')).toHaveTextContent(/Myth:.*Fact:/);
    const sections = screen.getAllByRole('tab', { name: /Explore|Watch|Quiz|Finish/ }).map((t) => t.textContent);
    if (id !== 19) {
      // Watch screen: the engine-driven concept animation (challenges 20–22 animate the learner's own circuit once one exists).
      expect(sections.some((t) => /Watch/.test(t ?? ''))).toBe(true);
      fireEvent.click(screen.getByRole('tab', { name: /Watch/ }));
      expect(screen.getByText('See it in motion')).toBeVisible();
      if (id < 20) expect(screen.getAllByRole('group', { name: 'Animation controls' }).length).toBeGreaterThan(0);
    }
    // Quiz screen: one question per page, 2-3 questions in total.
    fireEvent.click(screen.getByRole('tab', { name: /Quiz/ }));
    const dots = screen.getAllByRole('tab', { name: /Question \d/ });
    expect(dots).toHaveLength(3);
    // Finish screen.
    fireEvent.click(screen.getByRole('tab', { name: /Finish/ }));
    expect(screen.getByRole('button', { name: 'Complete lesson' })).toBeDisabled();
  });

  it('lesson 5 histogram accumulates measurements', () => {
    render(
      <ProgressProvider>
        <Lesson5 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Measure 100×' }));
    expect(screen.getByText(/100 shots/)).toBeInTheDocument();
  });

  it('lesson 19 is solved by H + CNOT and verification', () => {
    render(
      <ProgressProvider>
        <Lesson19 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add H on qubit 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'CNOT' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add CNOT on qubit 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add CNOT on qubit 1' }));
    expect(screen.getByText(/Bell state Φ\+/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Verify by measurement/ }));
    expect(screen.getByText(/🎉 Challenge solved!/)).toBeInTheDocument();
  });
});

describe('verifyByMeasurement', () => {
  it('accepts correlated 50/50 data and rejects uncorrelated or lopsided data', () => {
    expect(verifyByMeasurement([498, 0, 0, 502]).passed).toBe(true);
    expect(verifyByMeasurement([0, 510, 490, 0]).passed).toBe(true);
    expect(verifyByMeasurement([250, 250, 250, 250]).passed).toBe(false);
    expect(verifyByMeasurement([1000, 0, 0, 0]).passed).toBe(false);
    expect(verifyByMeasurement([497, 1, 0, 502]).passed).toBe(false);
  });
});

describe('guided tours and goals', () => {
  it('lesson 1 tour step 2 drives the engine to |1⟩', async () => {
    render(
      <ProgressProvider>
        <Lesson1 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Step 2/ }));
    expect(screen.getByText('P(1) = |β|²').nextSibling).toHaveTextContent('100.0%');
    expect(screen.getByText('Step 2 / 4')).toBeInTheDocument();
    // "What changed" lists the engine readouts that moved.
    expect(await screen.findByText('What changed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Next: Superposition/ })).toBeInTheDocument();
  });

  it('lesson 6 goal is checked live by the engine and latches', () => {
    render(
      <ProgressProvider>
        <Lesson6 />
      </ProgressProvider>,
    );
    expect(screen.getByText(/Make exactly \|01⟩/)).toHaveTextContent('(not yet)');
    fireEvent.click(screen.getAllByRole('button', { name: 'X' })[1]); // X on q1
    expect(screen.getByText(/Make exactly \|01⟩/)).toHaveTextContent('(achieved)');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText(/Make exactly \|01⟩/)).toHaveTextContent('(achieved)');
  });

  it('lesson 9 shows an execution trace whose rows jump to steps', () => {
    render(
      <ProgressProvider>
        <Lesson9 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Execution trace' }));
    const trace = screen.getByRole('table', { name: 'Execution trace' });
    expect(trace).toHaveTextContent('0.71|00⟩ + 0.71|11⟩');
    fireEvent.click(screen.getByRole('button', { name: 'Go to step 1' }));
    expect(screen.getByText('Step 1 / 2')).toBeInTheDocument();
  });
});

describe('lesson screens', () => {
  it('shows one screen at a time and moves with Next and the arrow keys', () => {
    render(
      <ProgressProvider>
        <Lesson5 />
      </ProgressProvider>,
    );
    const panel = (name: string) => document.querySelector(`[role=tabpanel][aria-label="${name}"]`) as HTMLElement;
    expect(panel('Explore')).toBeVisible();
    expect(panel('Quiz')).not.toBeVisible();
    // Arrow keys first walk the guided tour, then move to the next screen.
    const steps = screen.getAllByRole('tab', { name: /^Step \d/ }).length;
    for (let i = 0; i <= steps; i++) fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(panel('Explore')).not.toBeVisible();
    expect(panel('Watch')).toBeVisible();
    const nav = screen.getByRole('navigation', { name: 'Lesson screens' });
    fireEvent.click(within(nav).getByRole('button', { name: /→/ }));
    expect(panel('Quiz')).toBeVisible();
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(panel('Watch')).toBeVisible();
  });
});

describe('concept animations', () => {
  it('lesson 19 shows playback and verification animations once a circuit exists', () => {
    render(
      <ProgressProvider>
        <Lesson19 />
      </ProgressProvider>,
    );
    expect(screen.queryByRole('region', { name: 'Verification in motion' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add H on qubit 0' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Watch your circuit' }));
    expect(screen.getByRole('region', { name: 'Verification in motion' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your circuit in motion' })).toBeInTheDocument();
  });

  it('step controls move one engine frame at a time', () => {
    render(
      <ProgressProvider>
        <Lesson2 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Watch/ }));
    const region = screen.getByRole('region', { name: 'Gates as rotations' });
    const slider = region.querySelector('input[type=range]') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: 'Replay from start' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Pause|Play|Replay/ }).find((b) => b.getAttribute('aria-pressed') === 'true') ?? screen.getByRole('button', { name: 'Step forward one frame' }));
    fireEvent.change(slider, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Step forward one frame' }));
    expect(slider.value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Step back one frame' }));
    expect(slider.value).toBe('0');
  });
});

describe('new lessons', () => {
  it('lesson 3: the global phase slider never changes the outcome after H', () => {
    render(
      <ProgressProvider>
        <Lesson3 />
      </ProgressProvider>,
    );
    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[1], { target: { value: String(Math.PI) } }); // relative phase π: |−⟩
    const metrics = () => screen.getByRole('list', { name: 'Live readouts' }).textContent;
    expect(metrics()).toMatch(/P\(0\) after H0%/);
    fireEvent.change(sliders[0], { target: { value: '1.3' } }); // any global phase
    expect(metrics()).toMatch(/P\(0\) after H0%/);
    expect(metrics()).toMatch(/Global γ74°/);
    expect(screen.getByText(/Set a non-zero global phase/)).toHaveTextContent('(achieved)');
  });

  it('lesson 4: predict first, then the engine shows the result', () => {
    render(
      <ProgressProvider>
        <Lesson4 />
      </ProgressProvider>,
    );
    const group = screen.getByRole('group', { name: 'Predict first' });
    expect(within(group).getByRole('button', { name: 'Pick a guess first' })).toBeDisabled();
    fireEvent.click(within(group).getByRole('radio', { name: 'Always 0' }));
    fireEvent.click(within(group).getByRole('button', { name: 'Run 200 shots' }));
    expect(within(group).getByRole('status')).toHaveTextContent('Your prediction matched');
    expect(screen.getByText(/^200 shots\./)).toBeInTheDocument();
  });

  it('lesson 10: Alice encoding 11 makes Ψ− and Bob decodes 11', () => {
    render(
      <ProgressProvider>
        <Lesson10 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Send 11' }));
    const metrics = screen.getByRole('list', { name: 'Live readouts' });
    expect(metrics).toHaveTextContent('Ψ−');
    expect(metrics).toHaveTextContent(/Bob decodes11/);
  });

  it('lesson 12: BB84 without Eve has no errors', () => {
    render(
      <ProgressProvider>
        <Lesson12 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send qubits' }));
    expect(screen.getByText('Errors in kept bits').nextSibling).toHaveTextContent('0');
    expect(screen.getAllByText('Key accepted').length).toBeGreaterThan(0);
  });

  it('lesson 17: a single error is corrected with fidelity 1', () => {
    render(
      <ProgressProvider>
        <Lesson17 />
      </ProgressProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run to the end' }));
    expect(screen.getByRole('list', { name: 'Live readouts' })).toHaveTextContent(/Syndrome11/);
    expect(screen.getByRole('list', { name: 'Live readouts' })).toHaveTextContent(/Fidelity1\.000/);
  });

  it('challenge checkers accept correct circuits and reject wrong ones', () => {
    expect(checkGhz([single('H', 0), cnot(0, 1), cnot(1, 2), cnot(2, 3)]).every((c) => c.ok)).toBe(true);
    expect(checkGhz([single('H', 0), cnot(0, 1), cnot(0, 2), cnot(0, 3)]).every((c) => c.ok)).toBe(true);
    expect(checkGhz([single('H', 0), cnot(0, 1), cnot(1, 2)]).every((c) => c.ok)).toBe(false);
    expect(checkSwap([cnot(0, 1), cnot(1, 0), cnot(0, 1)]).every((c) => c.ok)).toBe(true);
    expect(checkSwap([cnot(1, 0), cnot(0, 1), cnot(1, 0)]).every((c) => c.ok)).toBe(true);
    expect(checkSwap([cnot(0, 1), cnot(1, 0)]).every((c) => c.ok)).toBe(false);
    expect(checkSwap([swap(0, 1)])[2].ok).toBe(false);
    expect(checkQft(qftOps([0, 1, 2])).every((c) => c.ok)).toBe(true);
    expect(checkQft(qftOps([0, 1, 2]).slice(0, 6)).every((c) => c.ok)).toBe(false);
    expect(checkQft([single('H', 0), cp(1, 0, Math.PI / 4)])[0].ok).toBe(false);
  });

  it('lesson 21 is solved by placing three CNOTs in the editor', () => {
    render(
      <ProgressProvider>
        <Lesson21 />
      </ProgressProvider>,
    );
    const place = (a: number, b: number) => {
      fireEvent.click(screen.getByRole('button', { name: `Add CNOT on qubit ${a}` }));
      fireEvent.click(screen.getByRole('button', { name: `Add CNOT on qubit ${b}` }));
    };
    place(0, 1);
    place(1, 0);
    place(0, 1);
    expect(screen.getByText(/Challenge solved!/)).toBeInTheDocument();
  });
});
