import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Quiz } from './Quiz';
import { CircuitEditor } from './CircuitEditor';
import { AmplitudeBars } from './AmplitudeBars';
import { Histogram } from './Histogram';
import { project, unproject } from './BlochSphere';
import { badgesOf, emptyProgress, loadProgress, migrateV1, ProgressProvider, saveProgress, STORAGE_KEY, STORAGE_KEY_V2, xpOf } from '../lib/progress';
import { parseHash } from '../lib/router';
import { interpolateBloch } from '../lib/useAnimatedVector';
import { type Operation, runCircuit, probabilities } from '../engine';

afterEach(cleanup);

describe('BlochSphere projection', () => {
  it('unproject inverts project on the front hemisphere', () => {
    const v = { x: 0.6, y: 0.48, z: 0.64 };
    const p = project(v);
    expect(p.depth).toBeGreaterThan(0);
    const back = unproject(p.sx, p.sy);
    expect(back.x).toBeCloseTo(v.x, 9);
    expect(back.y).toBeCloseTo(v.y, 9);
    expect(back.z).toBeCloseTo(v.z, 9);
  });

  it('slerp interpolation stays on the unit sphere, including antipodal points', () => {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const v = interpolateBloch({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }, t);
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1, 9);
    }
  });
});

describe('Quiz', () => {
  it('gives instant feedback and passes when all answers are correct', () => {
    const onPassed = vi.fn();
    render(
      <Quiz
        onPassed={onPassed}
        questions={[{ prompt: 'Q?', options: ['wrong', 'right'], answer: 1, explanation: 'Because.' }]}
      />,
    );
    fireEvent.click(screen.getByText('wrong'));
    expect(screen.getByRole('status')).toHaveTextContent('Not quite');
    expect(onPassed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('right'));
    expect(screen.getByText('Correct.')).toBeInTheDocument();
    expect(onPassed).toHaveBeenCalled();
  });
});

describe('CircuitEditor', () => {
  function Harness({ onOps }: { onOps: (ops: Operation[]) => void }) {
    const [ops, setOps] = useState<Operation[]>([]);
    return (
      <CircuitEditor
        numQubits={2}
        ops={ops}
        onChange={(o) => {
          setOps(o);
          onOps(o);
        }}
      />
    );
  }

  it('adds H and CNOT by clicking and removes a gate', () => {
    let latest: Operation[] = [];
    render(<Harness onOps={(o) => (latest = o)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add H on qubit 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'CNOT' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add CNOT on qubit 0' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add CNOT on qubit 1' }));
    expect(latest).toEqual([
      { kind: 'single', gate: 'H', target: 0 },
      { kind: 'cnot', control: 0, target: 1 },
    ]);
    const p = probabilities(runCircuit(latest, 2));
    expect(p[0]).toBeCloseTo(0.5);
    expect(p[3]).toBeCloseTo(0.5);
    fireEvent.click(screen.getByRole('button', { name: /Inspect CNOT/ }));
    const inspector = screen.getByRole('region', { name: 'Gate inspector' });
    expect(inspector).toHaveTextContent('before 0.71|00⟩ + 0.71|10⟩');
    expect(inspector).toHaveTextContent(/after\s*0\.71\|00⟩ \+ 0\.71\|11⟩/);
    fireEvent.click(screen.getByRole('button', { name: /Inspect H/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove gate' }));
    expect(latest).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole('button', { name: /Inspect CNOT/ }), { key: 'Delete' });
    expect(latest).toHaveLength(0);
  });
});

describe('visual components render engine data', () => {
  it('AmplitudeBars labels each basis state with its probability', () => {
    render(<AmplitudeBars state={runCircuit([{ kind: 'single', gate: 'H', target: 0 }], 1)} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByLabelText(/\|0⟩: amplitude 0.71, probability 50.0%/)).toBeInTheDocument();
  });

  it('Histogram shows counts and ideal probabilities', () => {
    render(<Histogram labels={['0', '1']} counts={[30, 70]} ideal={[0.25, 0.75]} />);
    expect(screen.getByLabelText('|1⟩: 70 counts (70.0%), ideal 75.0%')).toBeInTheDocument();
  });
});

describe('progress storage', () => {
  afterEach(() => window.localStorage.clear());

  it('round-trips v2 data and survives corrupted or unavailable storage', () => {
    saveProgress({ ...emptyProgress(), completed: [1, 3] });
    expect(loadProgress().completed).toEqual([1, 3]);
    window.localStorage.setItem(STORAGE_KEY_V2, '{not json');
    expect(loadProgress().completed).toEqual([]);
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadProgress().completed).toEqual([]);
    spy.mockRestore();
    const spy2 = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => saveProgress(emptyProgress())).not.toThrow();
    spy2.mockRestore();
  });

  it('migrates v1 progress (9-lesson numbering) without touching the v1 record', () => {
    const v1 = JSON.stringify({ completed: [1, 3, 5, 7, 9] });
    window.localStorage.setItem(STORAGE_KEY, v1);
    // Old 3 = Measurement (now 5), old 5 = Entanglement (now 7), old 7 = Algorithms (now 13 and 14), old 9 = Final challenge (now 19).
    expect(loadProgress().completed).toEqual([1, 5, 7, 13, 14, 19]);
    expect(migrateV1([2, 4, 6, 8, 99])).toEqual([2, 6, 9, 16]);
    render(
      <ProgressProvider>
        <span>mounted</span>
      </ProgressProvider>,
    );
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY_V2)!).completed).toEqual([1, 5, 7, 13, 14, 19]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(v1);
  });

  it('computes XP and badges from progress', () => {
    const d = { ...emptyProgress(), completed: [1, 2, 3, 4, 5, 19], quiz: { 1: { best: 3, total: 3 } }, goals: { 1: [0, 1] } };
    expect(xpOf(d)).toBe(5 * 100 + 150 + 30 + 30);
    const badges = badgesOf(d);
    expect(badges.find((b) => b.id === 'basics')!.earned).toBe(true);
    expect(badges.find((b) => b.id === 'challenger')!.earned).toBe(false);
  });
});

describe('router', () => {
  it('parses hash routes', () => {
    expect(parseHash('', 9)).toEqual({ name: 'home' });
    expect(parseHash('#/', 9)).toEqual({ name: 'home' });
    expect(parseHash('#/lesson/3', 9)).toEqual({ name: 'lesson', id: 3 });
    expect(parseHash('#/lesson/10', 9).name).toBe('notFound');
    expect(parseHash('#/lesson/22', 22)).toEqual({ name: 'lesson', id: 22 });
    expect(parseHash('#/nope', 9).name).toBe('notFound');
  });
});
