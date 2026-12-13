import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  basisLabel,
  ccx,
  cnot,
  cp,
  cz,
  firstQubitEntropy,
  formatAngle,
  operationLabel,
  operationQubits,
  probabilities,
  qft,
  reducedBloch,
  runCircuitSteps,
  sample,
  seededRng,
  single,
  swap,
  type Operation,
  type SingleGateName,
} from '../engine';
import { AmplitudeBars, BlochSphere, Button, GateGlyph, Histogram, Panes, Readout, Segmented, Slider } from '../components';
import { opInfo } from '../components/CircuitEditor';
import { playgroundHash, parsePlaygroundQuery, toOpenQasm, toQiskit, decodeCircuit, encodeCircuit } from '../lib/circuitCodec';
import { copyText, downloadCanvas, downloadText, drawResultsChart, resultsCsv, type ResultRow } from '../lib/download';
import { useHistory } from '../lib/history';
import { useProgress } from '../lib/progress';
import { useSettings } from '../lib/settings';
import { pct } from '../lib/format';

export const PLAYGROUND_MAX_QUBITS = 5;
export const PLAYGROUND_MAX_GATES = 40;
const SAVE_KEY = 'quantum-explorer:playground';

export type ChipGate = SingleGateName | 'CNOT' | 'CZ' | 'CP' | 'SWAP' | 'CCX' | 'QFT' | 'IQFT';
const CHIPS: { gate: ChipGate; label: string; min: number }[] = [
  { gate: 'H', label: 'H', min: 1 },
  { gate: 'X', label: 'X', min: 1 },
  { gate: 'Y', label: 'Y', min: 1 },
  { gate: 'Z', label: 'Z', min: 1 },
  { gate: 'S', label: 'S', min: 1 },
  { gate: 'T', label: 'T', min: 1 },
  { gate: 'Rx', label: 'Rx', min: 1 },
  { gate: 'Ry', label: 'Ry', min: 1 },
  { gate: 'Rz', label: 'Rz', min: 1 },
  { gate: 'P', label: 'P', min: 1 },
  { gate: 'CNOT', label: 'CNOT', min: 2 },
  { gate: 'CZ', label: 'CZ', min: 2 },
  { gate: 'CP', label: 'CP', min: 2 },
  { gate: 'SWAP', label: 'SWAP', min: 2 },
  { gate: 'CCX', label: 'CCX', min: 3 },
  { gate: 'QFT', label: 'QFT', min: 1 },
  { gate: 'IQFT', label: 'QFT†', min: 1 },
];

/** Others qubits near q, in a fixed order, for placing multi-qubit gates. */
function neighbours(q: number, n: number): number[] {
  return [q + 1, q + 2, q - 1, q - 2, q + 3, q - 3, q + 4, q - 4].filter((x) => x >= 0 && x < n);
}

/** The operation created when a palette gate is dropped on wire q (dropped wire = first control / target). */
export function makeOp(gate: ChipGate, q: number, n: number): Operation | null {
  const [a, b] = neighbours(q, n);
  switch (gate) {
    case 'Rx':
    case 'Ry':
    case 'Rz':
    case 'P':
      return single(gate, q, Math.PI / 2);
    case 'CNOT':
      return a === undefined ? null : cnot(q, a);
    case 'CZ':
      return a === undefined ? null : cz(q, a);
    case 'CP':
      return a === undefined ? null : cp(q, a, Math.PI / 2);
    case 'SWAP':
      return a === undefined ? null : swap(q, a);
    case 'CCX':
      return b === undefined ? null : ccx(q, a, b);
    case 'QFT':
    case 'IQFT':
      return qft(Array.from({ length: n }, (_, i) => i), gate === 'IQFT');
    default:
      return single(gate, q);
  }
}

interface Preset {
  name: string;
  n: number;
  ops: Operation[];
  note: string;
}

const PRESETS: Preset[] = [
  { name: 'Bell pair', n: 2, ops: [single('H', 0), cnot(0, 1)], note: 'H then CNOT: only 00 and 11, each 50%.' },
  { name: 'GHZ (3 qubits)', n: 3, ops: [single('H', 0), cnot(0, 1), cnot(1, 2)], note: 'All three qubits agree: 000 or 111.' },
  { name: 'GHZ (5 qubits)', n: 5, ops: [single('H', 0), cnot(0, 1), cnot(1, 2), cnot(2, 3), cnot(3, 4)], note: 'A five-qubit cat state.' },
  { name: 'Uniform (4 qubits)', n: 4, ops: [0, 1, 2, 3].map((q) => single('H', q)), note: 'Sixteen equal amplitudes.' },
  { name: 'Interference', n: 1, ops: [single('H', 0), single('P', 0, Math.PI), single('H', 0)], note: 'H·P(π)·H = X: the |0⟩ paths cancel.' },
  { name: 'Grover (2 qubits, find 11)', n: 2, ops: [single('H', 0), single('H', 1), cz(0, 1), single('H', 0), single('H', 1), single('X', 0), single('X', 1), cz(0, 1), single('X', 0), single('X', 1), single('H', 0), single('H', 1)], note: 'One oracle + diffuser finds 11 with certainty.' },
  { name: 'Deutsch–Jozsa (balanced)', n: 3, ops: [single('X', 2), single('H', 0), single('H', 1), single('H', 2), cnot(0, 2), single('H', 0), single('H', 1)], note: 'Balanced f(x) = x₀: the inputs never read 00.' },
  { name: 'QFT of |5⟩', n: 3, ops: [single('X', 0), single('X', 2), qft([0, 1, 2])], note: 'Equal magnitudes, phases winding by 5·45°.' },
  { name: 'Toffoli AND', n: 3, ops: [single('X', 0), single('X', 1), ccx(0, 1, 2)], note: 'q2 becomes q0 AND q1 = 1.' },
  { name: 'Teleport (deferred)', n: 3, ops: [single('Ry', 0, 1.2), single('H', 1), cnot(1, 2), cnot(0, 1), single('H', 0), cnot(1, 2), cz(0, 2)], note: 'q0’s state ends up on q2, corrections done with controlled gates.' },
];

interface Circuit {
  n: number;
  ops: Operation[];
}

function loadSaved(): Circuit | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const { n, c } = JSON.parse(raw) as { n: number; c: string };
    if (!Number.isInteger(n) || n < 1 || n > PLAYGROUND_MAX_QUBITS) return null;
    const ops = decodeCircuit(c, n);
    return ops ? { n, ops } : null;
  } catch {
    return null;
  }
}

type DragSource = { type: 'palette'; gate: ChipGate } | { type: 'op'; index: number };
interface DragState {
  source: DragSource;
  x: number;
  y: number;
  over: { col: number; q: number } | null;
}

/** Gate label with its qubit, e.g. "H on q0" or "CNOT q0→q1". */
const opText = (op: Operation) => (op.kind === 'single' ? `${operationLabel(op)} on q${op.target}` : operationLabel(op));

const COL = 52;
const ROW = 50;
const LEFT = 56;

/** Re-index qubits of an op through a mapping function. */
function remap(op: Operation, f: (q: number) => number): Operation {
  switch (op.kind) {
    case 'single':
      return { ...op, target: f(op.target) };
    case 'cnot':
    case 'cz':
    case 'cp':
      return { ...op, control: f(op.control), target: f(op.target) };
    case 'swap':
      return { ...op, a: f(op.a), b: f(op.b) };
    case 'ccx':
      return { ...op, c1: f(op.c1), c2: f(op.c2), target: f(op.target) };
    case 'mcz':
      return { ...op, qubits: op.qubits.map(f) };
    case 'qft':
      return { ...op, qubits: op.qubits.map(f) };
  }
}

export function Playground({ query = '' }: { query?: string }) {
  const { recordPlayground } = useProgress();
  const { resolvedTheme } = useSettings();
  const shared = useMemo(() => parsePlaygroundQuery(query, PLAYGROUND_MAX_QUBITS), [query]);
  const history = useHistory<Circuit>(() => shared ?? loadSaved() ?? { n: 2, ops: PRESETS[0].ops });
  const { n, ops } = history.value;
  const [notice, setNotice] = useState<string | null>(shared ? 'Loaded a shared circuit.' : query && !shared ? 'That link did not contain a valid circuit, so your last circuit is shown.' : null);
  const [selected, setSelected] = useState<number | null>(null);
  const [armed, setArmed] = useState<ChipGate | null>(null);
  const [step, setStep] = useState(ops.length);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [counts, setCounts] = useState<number[] | null>(null);
  const [seed, setSeed] = useState(1);
  const [exportKind, setExportKind] = useState<'qasm' | 'qiskit'>('qasm');
  const [copied, setCopied] = useState<string | null>(null);
  const lastQuery = useRef(query);
  /** The query this page last wrote to the URL itself, which must not reload the circuit. */
  const ownQuery = useRef<string | null>(null);

  // A new shared link opened while on this page replaces the circuit.
  useEffect(() => {
    if (query === lastQuery.current) return;
    lastQuery.current = query;
    if (shared && query !== ownQuery.current) {
      history.reset(shared);
      setNotice('Loaded a shared circuit.');
    }
  }, [query, shared, history]);

  // Keep the URL and local save in step with the circuit (no extra history entries).
  useEffect(() => {
    const hash = playgroundHash({ n, ops });
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    ownQuery.current = hash.slice(hash.indexOf('?') + 1);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ n, c: encodeCircuit(ops) }));
    } catch {
      /* storage blocked */
    }
  }, [n, ops]);

  // New circuit: show the end state, clear stale shots and an out-of-range selection.
  useEffect(() => {
    setStep(ops.length);
    setCounts(null);
    setSelected((s) => (s !== null && s < ops.length ? s : null));
  }, [ops, n]);

  const states = useMemo(() => runCircuitSteps(ops, n), [ops, n]);
  const shownStep = Math.min(step, ops.length);
  const state = states[shownStep];
  const finalState = states[states.length - 1];
  const probs = probabilities(state);
  const top = probs.reduce((best, p, i) => (p > probs[best] + 1e-9 ? i : best), 0);
  const entropy = n >= 2 ? firstQubitEntropy(state, n) : 0;
  const full = ops.length >= PLAYGROUND_MAX_GATES;

  const setCircuit = useCallback((next: Circuit) => history.set(next), [history]);
  const insertAt = (col: number, op: Operation) => {
    if (full) return;
    const next = [...ops];
    next.splice(Math.min(col, ops.length), 0, op);
    setCircuit({ n, ops: next });
    setSelected(Math.min(col, ops.length));
  };
  const moveOp = (from: number, toCol: number, q: number | null) => {
    const op = ops[from];
    let moved = op;
    if (q !== null) {
      // Shift the gate so its first qubit lands on the wire it was dropped on.
      const first = operationQubits(op)[0];
      const delta = q - first;
      const qs = operationQubits(op).map((x) => x + delta);
      if (qs.every((x) => x >= 0 && x < n)) moved = remap(op, (x) => x + delta);
    }
    const rest = ops.filter((_, i) => i !== from);
    const at = toCol > from ? toCol - 1 : toCol;
    rest.splice(Math.min(at, rest.length), 0, moved);
    setCircuit({ n, ops: rest });
    setSelected(Math.min(at, rest.length - 1));
  };
  const replaceOp = (i: number, op: Operation) => setCircuit({ n, ops: ops.map((o, j) => (j === i ? op : o)) });
  const deleteOp = (i: number) => {
    setCircuit({ n, ops: ops.filter((_, j) => j !== i) });
    setSelected(null);
  };
  const changeQubits = (m: number) => {
    // Gates that would fall off the smaller register are dropped.
    const kept = ops.filter((op) => operationQubits(op).every((q) => q < m));
    setCircuit({ n: m, ops: kept });
    if (kept.length < ops.length) setNotice(`${ops.length - kept.length} gate(s) used removed qubits and were dropped. Undo brings them back.`);
  };

  // Keyboard: undo/redo, delete selected, escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select')) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        history.undo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        history.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) {
        e.preventDefault();
        deleteOp(selected);
      } else if (e.key === 'Escape') {
        setArmed(null);
        setSelected(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---------------- Pointer drag and drop (mouse, pen and touch) ----------------
  const startDrag = (source: DragSource, e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const hit = (x: number, y: number) => {
      const el = document.elementFromPoint?.(x, y)?.closest('[data-slot]');
      if (!el) return null;
      return { col: Number(el.getAttribute('data-col')), q: Number(el.getAttribute('data-q')) };
    };
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true;
      setDrag({ source, x: ev.clientX, y: ev.clientY, over: hit(ev.clientX, ev.clientY) });
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      setDrag(null);
      if (!moved) {
        // A tap: arm a palette gate, or select a placed gate.
        if (source.type === 'palette') setArmed((a) => (a === source.gate ? null : source.gate));
        else setSelected((s) => (s === source.index ? null : source.index));
        return;
      }
      const target = hit(ev.clientX, ev.clientY);
      if (!target) return;
      if (source.type === 'palette') {
        const op = makeOp(source.gate, target.q, n);
        if (op) insertAt(target.col, op);
      } else moveOp(source.index, target.col, target.q);
    };
    const onCancel = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const placeArmed = (col: number, q: number) => {
    if (!armed) return;
    const op = makeOp(armed, q, n);
    if (op) insertAt(col, op);
  };

  // ---------------- Results and exports ----------------
  const rows: ResultRow[] = finalState.map((a, i) => ({ label: basisLabel(i, n), probability: probabilities(finalState)[i], re: a.re, im: a.im, counts: counts?.[i] }));
  const runShots = () => {
    const outcomes = sample(finalState, 1000, seededRng(seed));
    const c = new Array(finalState.length).fill(0);
    outcomes.forEach((o) => c[o]++);
    setCounts(c);
    setSeed((s) => s + 1);
    recordPlayground('runs');
  };
  const flash = (msg: string) => {
    setCopied(msg);
    window.setTimeout(() => setCopied(null), 1800);
  };
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}${playgroundHash({ n, ops })}`;
    const ok = await copyText(url);
    recordPlayground('shares');
    flash(ok ? 'Link copied' : 'Copy failed: the link is in the address bar');
  };
  let code = '';
  let codeError: string | null = null;
  try {
    code = exportKind === 'qasm' ? toOpenQasm(ops, n) : toQiskit(ops, n);
  } catch (err) {
    codeError = (err as Error).message;
  }
  const exportCode = async (how: 'copy' | 'download') => {
    if (!code) return;
    if (how === 'copy') flash((await copyText(code)) ? 'Code copied' : 'Copy failed');
    else downloadText(code, exportKind === 'qasm' ? 'circuit.qasm' : 'circuit.py');
    recordPlayground('exports');
  };
  const downloadCsv = () => {
    downloadText(resultsCsv(rows, counts ? 1000 : undefined), 'results.csv', 'text/csv');
    recordPlayground('exports');
  };
  const downloadPng = () => {
    const canvas = drawResultsChart(rows, `Quantum Explorer · ${n} qubit${n > 1 ? 's' : ''} · ${ops.length} gates`, resolvedTheme === 'dark', counts ? 1000 : undefined);
    if (canvas) downloadCanvas(canvas, 'results.png');
    recordPlayground('exports');
  };

  // ---------------- Circuit drawing ----------------
  const cols = ops.length + (full ? 0 : 1);
  const width = LEFT + Math.max(cols, 1) * COL + 12;
  const height = n * ROW + 8;
  const yOf = (q: number) => q * ROW + ROW / 2 + 4;
  const xOf = (col: number) => LEFT + col * COL + COL / 2;
  const sel = selected !== null ? ops[selected] : null;
  const dragging = drag !== null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto lg:overflow-hidden">
      <div className="flex flex-none flex-wrap items-center gap-2">
        <h1 className="mr-2 text-[22px] font-extrabold text-ink sm:text-[26px]">Playground</h1>
        <Segmented label="Number of qubits" value={n} onChange={changeQubits} options={[1, 2, 3, 4, 5].map((k) => ({ value: k, label: `${k}q` }))} />
        <Button className="!py-1 text-xs" onClick={history.undo} disabled={!history.canUndo} aria-keyshortcuts="Control+Z" title="Undo (Ctrl+Z)">↶ Undo</Button>
        <Button className="!py-1 text-xs" onClick={history.redo} disabled={!history.canRedo} aria-keyshortcuts="Control+Shift+Z" title="Redo (Ctrl+Shift+Z)">↷ Redo</Button>
        <Button className="!py-1 text-xs" onClick={() => setCircuit({ n, ops: [] })} disabled={ops.length === 0}>Clear</Button>
        <Button variant="primary" className="!py-1 text-xs" onClick={share}>🔗 Share link</Button>
        <span className="text-[12px] font-semibold text-leaf-800" role="status" aria-live="polite">{copied}</span>
      </div>
      {notice && (
        <div className="flex flex-none items-center justify-between gap-2 rounded-lg border-[1.5px] border-leaf-600 bg-leaf-100 px-3 py-1.5 text-[12px] text-leaf-800" role="status">
          {notice}
          <button type="button" className="font-bold" onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="paper flex flex-col overflow-hidden lg:min-h-0" aria-label="Circuit">
          <div className="flex flex-none flex-wrap gap-2 border-b border-line p-2.5">
            <Readout label="Qubits" value={n} />
            <Readout label="Gates" value={`${ops.length}/${PLAYGROUND_MAX_GATES}`} />
            <Readout label="Step" value={`${shownStep} / ${ops.length}`} />
            <Readout label="Top outcome" value={`${basisLabel(top, n)} · ${pct(probs[top])}`} />
            {n >= 2 && <Readout label="Entanglement q0" value={`${entropy.toFixed(2)} bit`} hint="Entropy of qubit 0's reduced state: 0 = not entangled with the rest, 1 = maximally." />}
          </div>
          <div className="iso-grid flex flex-col gap-2.5 p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <div className="flex flex-none flex-wrap items-center gap-1.5" role="toolbar" aria-label="Gate palette">
              <span className="label mr-1">Drag or tap</span>
              {CHIPS.map((c) => {
                const disabled = n < c.min || full;
                return (
                  <button
                    key={c.gate}
                    type="button"
                    disabled={disabled}
                    aria-pressed={armed === c.gate}
                    title={disabled ? `Needs ${c.min} qubits` : `Drag ${c.label} onto a wire, or tap it and then tap a wire`}
                    className={`ink-btn touch-none select-none px-2 py-1 font-mono text-[12px] font-bold ${armed === c.gate ? 'leaf-btn' : ''}`}
                    onPointerDown={(e) => !disabled && startDrag({ type: 'palette', gate: c.gate }, e)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setArmed((a) => (a === c.gate ? null : c.gate));
                      }
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
            <p className="flex-none text-[11.5px] text-stone-600" aria-live="polite">
              {armed ? `Tap a wire slot to place ${armed}. Esc cancels.` : dragging ? 'Drop on a wire: before a gate inserts there, on the dashed column appends.' : 'Drag gates onto the wires. Drag a placed gate to move it; tap it to edit. Ctrl+Z undoes.'}
            </p>
            <div className="flex-none overflow-x-auto rounded-xl border-[1.5px] border-ink bg-[var(--surface)]" data-no-swipe>
              <svg width={width} height={height} className="block touch-none" role="group" aria-label={`Playground circuit with ${n} qubits and ${ops.length} gates`}>
                {shownStep > 0 && <rect x={LEFT + (shownStep - 1) * COL + 2} y={0} width={COL - 4} height={height} rx={6} fill="var(--q1-tint-2)" />}
                {Array.from({ length: n }, (_, q) => (
                  <g key={q}>
                    <text x={8} y={yOf(q)} dominantBaseline="middle" fontSize={12} fill="var(--svg-ink)" className="ket">q{q} |0⟩</text>
                    <line x1={LEFT - 8} x2={width - 6} y1={yOf(q)} y2={yOf(q)} stroke="var(--svg-ink)" strokeWidth={1.3} />
                  </g>
                ))}
                {ops.map((op, i) => (
                  <g
                    key={i}
                    role="button"
                    tabIndex={0}
                    aria-label={`Gate ${i + 1}: ${opText(op)}${selected === i ? ', selected' : ''}`}
                    aria-pressed={selected === i}
                    className="cursor-grab outline-none"
                    style={{ opacity: drag?.source.type === 'op' && drag.source.index === i ? 0.35 : 1 }}
                    onPointerDown={(e) => startDrag({ type: 'op', index: i }, e)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected((s) => (s === i ? null : i));
                      }
                    }}
                  >
                    <rect x={LEFT + i * COL} y={0} width={COL} height={height} fill="transparent" />
                    <GateGlyph op={op} x={xOf(i)} yOf={yOf} highlight={selected === i} />
                  </g>
                ))}
                {/* Drop / tap slots: one per wire per column. */}
                {Array.from({ length: cols }, (_, col) =>
                  Array.from({ length: n }, (_, q) => {
                    const isEnd = col === ops.length;
                    const over = drag?.over?.col === col && drag.over.q === q;
                    const active = dragging || armed !== null;
                    return (
                      <g key={`${col}-${q}`}>
                        <rect
                          data-slot
                          data-col={col}
                          data-q={q}
                          x={LEFT + col * COL + (isEnd ? 4 : -4)}
                          y={yOf(q) - ROW / 2 + 2}
                          width={isEnd ? COL - 8 : 12}
                          height={ROW - 4}
                          rx={6}
                          fill={over ? 'var(--q1-tint-2)' : 'transparent'}
                          stroke={isEnd || over ? 'var(--q1-mid)' : 'none'}
                          strokeDasharray={isEnd ? '4 3' : undefined}
                          style={{ pointerEvents: active || isEnd ? 'all' : 'none', cursor: armed ? 'copy' : undefined }}
                          role={armed ? 'button' : undefined}
                          tabIndex={armed ? 0 : -1}
                          aria-label={armed ? `Place ${armed} on q${q} ${isEnd ? 'at the end' : `before gate ${col + 1}`}` : undefined}
                          onClick={() => placeArmed(col, q)}
                          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), placeArmed(col, q))}
                        />
                        {over && !isEnd && <line x1={LEFT + col * COL} x2={LEFT + col * COL} y1={2} y2={height - 2} stroke="var(--warn)" strokeWidth={3} />}
                        {isEnd && (
                          <text x={xOf(col)} y={yOf(q) + 1} textAnchor="middle" dominantBaseline="middle" fontSize={16} fill="var(--q1-mid)" pointerEvents="none">+</text>
                        )}
                      </g>
                    );
                  }),
                )}
              </svg>
            </div>
            <div className="flex flex-none flex-wrap items-center gap-2">
              <Button className="!py-1 text-xs" onClick={() => setStep(0)} disabled={shownStep === 0} aria-label="Go to the start">⏮</Button>
              <Button className="!py-1 text-xs" onClick={() => setStep(Math.max(0, shownStep - 1))} disabled={shownStep === 0}>◀ Back</Button>
              <Button variant="primary" className="!py-1 text-xs" onClick={() => setStep(Math.min(ops.length, shownStep + 1))} disabled={shownStep >= ops.length}>Step ▶</Button>
              <Button className="!py-1 text-xs" onClick={() => setStep(ops.length)} disabled={shownStep >= ops.length} aria-label="Go to the end">⏭</Button>
              <span className="text-[12px] text-stone-700" aria-live="polite">
                {shownStep === 0 ? 'Start: every qubit |0⟩.' : `After gate ${shownStep}: ${opText(ops[shownStep - 1])}`}
              </span>
            </div>
            <Panes
              label="Results"
              panes={[
                { label: 'Amplitudes', content: <AmplitudeBars state={state} height={n >= 4 ? 70 : 90} /> },
                {
                  label: 'Shots',
                  content: (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="primary" className="!py-1 text-xs" onClick={runShots}>Run 1000 shots</Button>
                        <span className="text-[12px] text-stone-600">Samples the final state with the engine’s measurement routine.</span>
                      </div>
                      {counts ? <Histogram labels={rows.map((r) => r.label)} counts={counts} ideal={probabilities(finalState)} height={90} title="1000 shots" /> : <p className="text-[12px] text-stone-600">No shots yet.</p>}
                    </div>
                  ),
                },
                {
                  label: 'Each qubit',
                  content: (
                    <div className="flex flex-wrap gap-3">
                      {Array.from({ length: n }, (_, q) => (
                        <div key={q} className="text-center">
                          <BlochSphere vector={reducedBloch(state, q, n)} size={104} animated={false} label={`Qubit ${q}`} />
                          <div className="font-mono text-[10.5px] text-stone-600">q{q}</div>
                        </div>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </section>

        <aside className="flex flex-col lg:min-h-0" aria-label="Playground tools">
          <div className="paper flex flex-col p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <Panes
              label="Tools"
              panes={[
                {
                  label: 'Gate',
                  content: sel && selected !== null ? (
                    <Inspector key={selected} op={sel} n={n} index={selected} count={ops.length} onChange={(op) => replaceOp(selected, op)} onDelete={() => deleteOp(selected)} onMove={(d) => moveOp(selected, d < 0 ? selected - 1 : selected + 2, null)} />
                  ) : (
                    <p className="pt-2 text-[12.5px] leading-relaxed text-stone-700">Tap a placed gate to edit its qubits or angle, move it, or delete it. Selected gates also delete with the Delete key.</p>
                  ),
                },
                {
                  label: 'Presets',
                  content: (
                    <ul className="space-y-1.5 pt-1">
                      {PRESETS.map((p) => (
                        <li key={p.name}>
                          <button type="button" className="w-full rounded-lg border-[1.5px] border-line px-2.5 py-1.5 text-left hover:border-ink" onClick={() => { setCircuit({ n: p.n, ops: p.ops }); setNotice(null); }}>
                            <span className="block text-[12.5px] font-bold text-ink">{p.name}</span>
                            <span className="block text-[11.5px] text-stone-600">{p.note}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ),
                },
                {
                  label: 'Export',
                  content: (
                    <div className="space-y-2 pt-1">
                      <Segmented label="Export format" value={exportKind} onChange={setExportKind} options={[{ value: 'qasm', label: 'OpenQASM 2' }, { value: 'qiskit', label: 'Qiskit' }]} />
                      {codeError ? (
                        <p className="text-[12px] text-rose-700">{codeError}</p>
                      ) : (
                        <pre className="max-h-52 overflow-auto rounded-lg border border-line bg-[var(--surface)] p-2 text-[10.5px] leading-snug text-ink" aria-label={exportKind === 'qasm' ? 'OpenQASM code' : 'Qiskit code'}>{code}</pre>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        <Button className="!py-1 text-xs" onClick={() => exportCode('copy')} disabled={!code}>Copy</Button>
                        <Button className="!py-1 text-xs" onClick={() => exportCode('download')} disabled={!code}>Download {exportKind === 'qasm' ? '.qasm' : '.py'}</Button>
                      </div>
                      <div className="label pt-1">Results of the final state</div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button className="!py-1 text-xs" onClick={downloadCsv}>CSV</Button>
                        <Button className="!py-1 text-xs" onClick={downloadPng}>PNG chart</Button>
                      </div>
                      <p className="text-[11px] text-stone-600">Run shots first to include measured counts. Everything is generated in your browser.</p>
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </aside>
      </div>

      {drag && (
        <div className="pointer-events-none fixed z-50 rounded-lg border-[1.5px] border-ink bg-[var(--gate)] px-2 py-1 font-mono text-[12px] font-bold text-[var(--gate-text)] shadow-lg" style={{ left: drag.x, top: drag.y, transform: 'translate(-50%, -130%)' }} aria-hidden="true">
          {drag.source.type === 'palette' ? drag.source.gate : operationLabel(ops[drag.source.index] ?? ops[0])}
        </div>
      )}
    </div>
  );
}

function QubitSelect({ label, value, n, onChange }: { label: string; value: number; n: number; onChange: (q: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-2 text-[12px] text-stone-700">
      <span className="label">{label}</span>
      <select className="rounded-md border-[1.5px] border-ink bg-paper px-1.5 py-0.5 font-mono text-[12px] text-ink" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: n }, (_, q) => (
          <option key={q} value={q}>q{q}</option>
        ))}
      </select>
    </label>
  );
}

/** Edit one placed gate. Picking a qubit that another role already uses swaps the two roles. */
function Inspector({ op, n, index, count, onChange, onDelete, onMove }: { op: Operation; n: number; index: number; count: number; onChange: (op: Operation) => void; onDelete: () => void; onMove: (dir: -1 | 1) => void }) {
  const roleSelect = (labels: string[], qs: number[], build: (qs: number[]) => Operation) =>
    labels.map((l, i) => (
      <QubitSelect
        key={l}
        label={l}
        value={qs[i]}
        n={n}
        onChange={(q) => {
          const next = [...qs];
          const clash = next.indexOf(q);
          if (clash >= 0) next[clash] = next[i];
          next[i] = q;
          onChange(build(next));
        }}
      />
    ));
  let fields: ReactNode = null;
  switch (op.kind) {
    case 'single':
      fields = (
        <>
          <QubitSelect label="Qubit" value={op.target} n={n} onChange={(q) => onChange({ ...op, target: q })} />
          {op.theta !== undefined && (
            <Slider label={`Angle ${op.gate === 'P' ? 'λ' : 'θ'}`} value={op.theta} min={-Math.PI} max={Math.PI} step={Math.PI / 24} format={formatAngle} onChange={(t) => onChange({ ...op, theta: t })} />
          )}
        </>
      );
      break;
    case 'cnot':
    case 'cz':
      fields = roleSelect(['Control', 'Target'], [op.control, op.target], ([c, t]) => ({ ...op, control: c, target: t }));
      break;
    case 'cp':
      fields = (
        <>
          {roleSelect(['Control', 'Target'], [op.control, op.target], ([c, t]) => ({ ...op, control: c, target: t }))}
          <Slider label="Phase θ" value={op.theta} min={-Math.PI} max={Math.PI} step={Math.PI / 24} format={formatAngle} onChange={(t) => onChange({ ...op, theta: t })} />
        </>
      );
      break;
    case 'swap':
      fields = roleSelect(['Qubit A', 'Qubit B'], [op.a, op.b], ([a, b]) => ({ ...op, a, b }));
      break;
    case 'ccx':
      fields = roleSelect(['Control 1', 'Control 2', 'Target'], [op.c1, op.c2, op.target], ([c1, c2, t]) => ({ ...op, c1, c2, target: t }));
      break;
    case 'qft': {
      const lo = Math.min(...op.qubits);
      const hi = Math.max(...op.qubits);
      const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
      fields = (
        <>
          <QubitSelect label="From" value={lo} n={n} onChange={(q) => onChange({ ...op, qubits: range(Math.min(q, hi), Math.max(q, hi)) })} />
          <QubitSelect label="To" value={hi} n={n} onChange={(q) => onChange({ ...op, qubits: range(Math.min(lo, q), Math.max(lo, q)) })} />
          <Segmented label="Direction" value={op.inverse ? 'inv' : 'fwd'} onChange={(v) => onChange({ ...op, inverse: v === 'inv' })} options={[{ value: 'fwd', label: 'QFT' }, { value: 'inv', label: 'QFT†' }]} />
        </>
      );
      break;
    }
    case 'mcz':
      fields = null;
      break;
  }
  return (
    <div className="space-y-2.5 pt-1">
      <div>
        <div className="label">Gate {index + 1} of {count}</div>
        <div className="font-mono text-[14px] font-bold text-ink">{opText(op)}</div>
        <p className="mt-1 text-[12px] leading-relaxed text-stone-700">{opInfo(op)}</p>
      </div>
      <div className="space-y-1.5">{fields}</div>
      <div className="flex flex-wrap gap-1.5">
        <Button className="!py-1 text-xs" onClick={() => onMove(-1)} disabled={index === 0}>◀ Move</Button>
        <Button className="!py-1 text-xs" onClick={() => onMove(1)} disabled={index === count - 1}>Move ▶</Button>
        <Button className="!py-1 text-xs !text-rose-700" onClick={onDelete}>Delete</Button>
      </div>
    </div>
  );
}
