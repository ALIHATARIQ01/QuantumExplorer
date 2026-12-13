import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';
import { ccx, circuitsEquivalent, cnot, cp, cz, mcz, qft, single, swap, type Operation } from './engine';
import { angleExpr, decodeCircuit, encodeCircuit, parsePlaygroundQuery, playgroundHash, toOpenQasm, toQiskit } from './lib/circuitCodec';
import { historyInit, historyPush, historyRedo, historyUndo } from './lib/history';
import { parseHash } from './lib/router';
import { resolveTheme, THEME_KEY } from './lib/settings';
import { resultsCsv } from './lib/download';
import { searchCourse, withGlossary } from './components';
import { makeOp, Playground } from './pages/Playground';
import { ProgressProvider, STORAGE_KEY_V2 } from './lib/progress';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  window.location.hash = '';
  document.documentElement.classList.remove('dark', 'reduce-motion');
});

const SAMPLE: Operation[] = [single('H', 0), cnot(0, 1), single('Rx', 2, Math.PI / 3), cp(0, 2, -Math.PI / 4), swap(1, 2), ccx(0, 1, 2), cz(2, 0), qft([0, 1, 2]), qft([1, 2], true), single('P', 1, 1.2345), single('T', 2), mcz([0, 1, 2])];

/** Minimal OpenQASM 2 reader for the gates the exporter writes, so exports can be re-simulated. */
function readQasm(text: string): { n: number; ops: Operation[] } {
  let n = 0;
  const ops: Operation[] = [];
  const angle = (e: string) => Function('pi', `return (${e});`)(Math.PI) as number;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('OPENQASM') || line.startsWith('include') || line.startsWith('creg') || line.startsWith('measure')) continue;
    const reg = /^qreg q\[(\d+)\];$/.exec(line);
    if (reg) {
      n = Number(reg[1]);
      continue;
    }
    const m = /^(\w+)(?:\(([^)]*)\))? (.+);$/.exec(line);
    if (!m) throw new Error(`bad line ${line}`);
    const [, g, p, args] = m;
    const q = args.split(',').map((a) => Number(/q\[(\d+)\]/.exec(a)![1]));
    if (['h', 'x', 'y', 'z', 's', 't'].includes(g)) ops.push(single(g.toUpperCase() as 'H', q[0]));
    else if (g === 'rx' || g === 'ry' || g === 'rz') ops.push(single(`R${g[1]}` as 'Rx', q[0], angle(p)));
    else if (g === 'u1') ops.push(single('P', q[0], angle(p)));
    else if (g === 'cx') ops.push(cnot(q[0], q[1]));
    else if (g === 'cz') ops.push(cz(q[0], q[1]));
    else if (g === 'cu1') ops.push(cp(q[0], q[1], angle(p)));
    else if (g === 'swap') ops.push(swap(q[0], q[1]));
    else if (g === 'ccx') ops.push(ccx(q[0], q[1], q[2]));
    else throw new Error(`unknown gate ${g}`);
  }
  return { n, ops };
}

describe('circuit codec and share links', () => {
  it('round-trips every operation kind', () => {
    const text = encodeCircuit(SAMPLE);
    const back = decodeCircuit(text, 3)!;
    expect(back).not.toBeNull();
    expect(circuitsEquivalent(back, SAMPLE, 3)).toBe(true);
    expect(encodeCircuit(back)).toBe(text);
  });

  it('rejects malformed tokens and out-of-range qubits', () => {
    expect(decodeCircuit('h0,cx0-5', 3)).toBeNull();
    expect(decodeCircuit('cx1-1', 3)).toBeNull();
    expect(decodeCircuit('rx0', 3)).toBeNull();
    expect(decodeCircuit('h0_1', 3)).toBeNull();
    expect(decodeCircuit('bogus', 3)).toBeNull();
    expect(decodeCircuit('', 3)).toEqual([]);
  });

  it('builds and parses playground links', () => {
    const hash = playgroundHash({ n: 2, ops: [single('H', 0), cnot(0, 1)] });
    expect(hash).toBe('#/playground?n=2&c=h0,cx0-1');
    expect(parseHash(hash, 22)).toEqual({ name: 'playground', query: 'n=2&c=h0,cx0-1' });
    expect(parsePlaygroundQuery('n=2&c=h0,cx0-1', 5)?.ops).toHaveLength(2);
    expect(parsePlaygroundQuery('n=6&c=h0', 5)).toBeNull();
    expect(parsePlaygroundQuery('n=2&c=h0,cx0-7', 5)).toBeNull();
  });

  it('routes the new pages', () => {
    expect(parseHash('#/progress', 22)).toEqual({ name: 'progress' });
    expect(parseHash('#/glossary', 22)).toEqual({ name: 'glossary' });
    expect(parseHash('#/glossary#bell-state', 22)).toEqual({ name: 'glossary', focus: 'bell-state' });
    expect(parseHash('#/playground', 22)).toEqual({ name: 'playground', query: '' });
  });
});

describe('exports', () => {
  it('writes angles as fractions of pi where possible', () => {
    expect(angleExpr(Math.PI / 2)).toBe('pi/2');
    expect(angleExpr(-Math.PI / 4)).toBe('-pi/4');
    expect(angleExpr((3 * Math.PI) / 4)).toBe('3*pi/4');
    expect(angleExpr(Math.PI)).toBe('pi');
    expect(angleExpr(1.2345)).toBe('1.2345');
  });

  it('OpenQASM export re-simulates to the same unitary', () => {
    const qasm = toOpenQasm(SAMPLE, 3);
    expect(qasm).toMatch(/^OPENQASM 2\.0;\ninclude "qelib1\.inc";/);
    expect(qasm).toContain('qreg q[3];');
    expect(qasm).toContain('measure q -> c;');
    const back = readQasm(qasm);
    expect(back.n).toBe(3);
    expect(circuitsEquivalent(back.ops, SAMPLE, 3)).toBe(true);
  });

  it('Qiskit export uses the matching method names', () => {
    const py = toQiskit([single('H', 0), cnot(0, 1), cp(0, 1, Math.PI / 2), single('Ry', 1, 0.5)], 2);
    expect(py).toContain('qc = QuantumCircuit(2, 2)');
    expect(py).toContain('qc.h(0)');
    expect(py).toContain('qc.cx(0, 1)');
    expect(py).toContain('qc.cp(pi/2, 0, 1)');
    expect(py).toContain('qc.ry(0.5, 1)');
    expect(py).toContain('qc.measure(range(2), range(2))');
  });

  it('CSV has one row per basis state', () => {
    const csv = resultsCsv([{ label: '0', probability: 0.5, re: 0.7071, im: 0, counts: 498 }, { label: '1', probability: 0.5, re: 0.7071, im: 0, counts: 502 }], 1000);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('outcome,probability,amplitude_re,amplitude_im,counts_1000_shots');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('"|1>",0.500000,0.707100,0.000000,502');
  });
});

describe('undo/redo history', () => {
  it('undoes and redoes, and a new edit clears the redo stack', () => {
    let h = historyInit(1);
    h = historyPush(h, 2);
    h = historyPush(h, 3);
    h = historyUndo(h);
    expect(h.present).toBe(2);
    h = historyRedo(h);
    expect(h.present).toBe(3);
    h = historyUndo(historyUndo(h));
    expect(h.present).toBe(1);
    expect(historyUndo(h)).toBe(h);
    h = historyPush(h, 9);
    expect(h.future).toEqual([]);
    expect(historyRedo(h)).toBe(h);
  });
});

describe('settings', () => {
  it('resolves system theme', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('theme toggle applies the dark class and remembers the choice', async () => {
    render(<App />);
    const btn = screen.getByRole('button', { name: 'Switch to dark theme' });
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });

  it('keyboard: T toggles theme and ? opens the shortcut list', () => {
    render(<App />);
    fireEvent.keyDown(window, { key: 't' });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('motion toggle forces reduced motion', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /^Motion:/ }));
    expect(document.documentElement.classList.contains('reduce-motion')).toBe(true);
  });
});

describe('search and glossary', () => {
  it('finds lessons and terms', () => {
    const r = searchCourse('grover');
    expect(r[0].title).toMatch(/Grover/);
    expect(r.some((x) => x.kind === 'lesson')).toBe(true);
    expect(searchCourse('bell state').some((x) => x.kind === 'term' && x.title === 'Bell state')).toBe(true);
    expect(searchCourse('zzzzqq')).toEqual([]);
  });

  it('links the first mention of each glossary term once', () => {
    render(<p>{withGlossary('A qubit can be entangled. Another qubit is just a qubit.')}</p>);
    const terms = screen.getAllByRole('button');
    expect(terms.map((t) => t.textContent)).toEqual(['qubit', 'entangled']);
    fireEvent.focus(terms[0]);
    expect(screen.getByRole('tooltip')).toHaveTextContent(/two-level quantum system/);
  });

  it('the glossary page filters', async () => {
    window.location.hash = '#/glossary';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Glossary' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter glossary' }), { target: { value: 'ansatz' } });
    expect(screen.getByText(/1 terms\./)).toBeInTheDocument();
  });

  it('header search navigates on Enter', async () => {
    render(<App />);
    const box = screen.getByRole('combobox', { name: 'Search lessons and glossary' });
    fireEvent.change(box, { target: { value: 'teleport' } });
    expect(screen.getByRole('listbox')).toHaveTextContent(/Teleportation/);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(window.location.hash).toBe('#/lesson/11');
  });
});

describe('playground', () => {
  const renderPg = (query = '') =>
    render(
      <ProgressProvider>
        <Playground query={query} />
      </ProgressProvider>,
    );

  it('places multi-qubit gates next to the dropped wire', () => {
    expect(makeOp('CNOT', 0, 3)).toEqual(cnot(0, 1));
    expect(makeOp('CNOT', 2, 3)).toEqual(cnot(2, 1));
    expect(makeOp('CCX', 2, 3)).toEqual(ccx(2, 1, 0));
    expect(makeOp('CNOT', 0, 1)).toBeNull();
    expect(makeOp('QFT', 1, 3)).toEqual(qft([0, 1, 2], false));
  });

  it('loads a shared link, places a gate by tap, and undoes/redoes', () => {
    renderPg('n=2&c=h0,cx0-1');
    expect(screen.getByText('Loaded a shared circuit.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /2 qubits and 2 gates/ })).toBeInTheDocument();
    // Tap X in the palette (keyboard activation), then the end slot of q1.
    const palette = screen.getByRole('toolbar', { name: 'Gate palette' });
    fireEvent.keyDown(within(palette).getByRole('button', { name: 'X' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Place X on q1 at the end' }));
    expect(screen.getByRole('group', { name: /2 qubits and 3 gates/ })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/playground?n=2&c=h0,cx0-1,x1');
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
    expect(screen.getByRole('group', { name: /2 gates/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Redo/ }));
    expect(screen.getByRole('group', { name: /3 gates/ })).toBeInTheDocument();
  });

  it('steps through the circuit and edits a selected gate', () => {
    renderPg('n=2&c=h0,cx0-1');
    fireEvent.click(screen.getByRole('button', { name: 'Go to the start' }));
    expect(screen.getByText('Start: every qubit |0⟩.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Step ▶' }));
    expect(screen.getByText(/After gate 1: H on q0/)).toBeInTheDocument();
    // Select the CNOT and swap its roles.
    fireEvent.keyDown(screen.getByRole('button', { name: /^Gate 2: CNOT/ }), { key: 'Enter' });
    fireEvent.change(screen.getByRole('combobox', { name: /Control/ }), { target: { value: '1' } });
    expect(window.location.hash).toBe('#/playground?n=2&c=h0,cx1-0');
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(window.location.hash).toBe('#/playground?n=2&c=h0');
  });

  it('loads a preset and exports OpenQASM', () => {
    renderPg();
    fireEvent.click(screen.getByRole('tab', { name: 'Presets' }));
    fireEvent.click(screen.getByRole('button', { name: /GHZ \(3 qubits\)/ }));
    fireEvent.click(screen.getByRole('tab', { name: 'Export' }));
    expect(screen.getByLabelText('OpenQASM code')).toHaveTextContent('cx q[1],q[2];');
    fireEvent.click(screen.getByRole('radio', { name: 'Qiskit' }));
    expect(screen.getByLabelText('Qiskit code')).toHaveTextContent('qc.cx(1, 2)');
  });

  it('runs shots and records them for XP', () => {
    renderPg('n=1&c=h0');
    fireEvent.click(screen.getByRole('tab', { name: 'Shots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Run 1000 shots' }));
    expect(screen.getByText('1000 shots')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_V2)!).playground.runs).toBe(1);
  });
});

describe('progress dashboard', () => {
  it('shows XP and resets only after confirmation', async () => {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify({ completed: [1, 2], quiz: { 1: { best: 3, total: 3 } }, goals: {}, predictions: { made: 2, correct: 1 }, playground: { runs: 0, shares: 0, exports: 0 } }));
    window.location.hash = '#/progress';
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('2 / 22')).toBeInTheDocument();
    expect(screen.getByText('First qubit')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reset progress…' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_V2)!).completed).toEqual([1, 2]);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Yes, reset everything' })));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY_V2)!).completed).toEqual([]);
    expect(screen.getByText('Progress reset.')).toBeInTheDocument();
  });
});
