import { expandOperation, operationQubits, type Operation, type SingleGateName } from '../engine';

/**
 * Compact, URL-safe text form of a circuit, used for shareable links:
 *   h0,cx0-1,rx2_1.570796,cp0-2_0.785398,ccx0-1-2,qft0-1-2,iqft0-1
 * Ops are separated by ",", qubits by "-", an angle follows "_".
 */
const SINGLE: Record<string, SingleGateName> = { h: 'H', x: 'X', y: 'Y', z: 'Z', s: 'S', t: 'T', rx: 'Rx', ry: 'Ry', rz: 'Rz', p: 'P' };
const ANGLE_GATES = new Set<SingleGateName>(['Rx', 'Ry', 'Rz', 'P']);

const num = (x: number) => String(Number(x.toFixed(6)));

export function encodeOp(op: Operation): string {
  switch (op.kind) {
    case 'single':
      return `${op.gate.toLowerCase()}${op.target}${op.theta !== undefined && ANGLE_GATES.has(op.gate) ? `_${num(op.theta)}` : ''}`;
    case 'cnot':
      return `cx${op.control}-${op.target}`;
    case 'cz':
      return `cz${op.control}-${op.target}`;
    case 'swap':
      return `sw${op.a}-${op.b}`;
    case 'mcz':
      return `mcz${op.qubits.join('-')}`;
    case 'cp':
      return `cp${op.control}-${op.target}_${num(op.theta)}`;
    case 'ccx':
      return `ccx${op.c1}-${op.c2}-${op.target}`;
    case 'qft':
      return `${op.inverse ? 'iqft' : 'qft'}${op.qubits.join('-')}`;
  }
}

export const encodeCircuit = (ops: Operation[]): string => ops.map(encodeOp).join(',');

/** Parse one token; returns null when it is malformed or uses qubits outside 0..n-1. */
export function decodeOp(token: string, n: number): Operation | null {
  const m = /^([a-z]+)(\d+(?:-\d+)*)(?:_(-?\d+(?:\.\d+)?(?:e-?\d+)?))?$/.exec(token);
  if (!m) return null;
  const [, name, qs, angleText] = m;
  const q = qs.split('-').map(Number);
  const theta = angleText === undefined ? undefined : Number(angleText);
  if (theta !== undefined && !Number.isFinite(theta)) return null;
  let op: Operation | null = null;
  if (name in SINGLE && q.length === 1) {
    const gate = SINGLE[name];
    if (ANGLE_GATES.has(gate) !== (theta !== undefined)) return null;
    op = { kind: 'single', gate, target: q[0], theta };
  } else if (theta === undefined || name === 'cp') {
    if (name === 'cx' && q.length === 2) op = { kind: 'cnot', control: q[0], target: q[1] };
    else if (name === 'cz' && q.length === 2) op = { kind: 'cz', control: q[0], target: q[1] };
    else if (name === 'sw' && q.length === 2) op = { kind: 'swap', a: q[0], b: q[1] };
    else if (name === 'mcz' && q.length >= 2) op = { kind: 'mcz', qubits: q };
    else if (name === 'cp' && q.length === 2 && theta !== undefined) op = { kind: 'cp', control: q[0], target: q[1], theta };
    else if (name === 'ccx' && q.length === 3) op = { kind: 'ccx', c1: q[0], c2: q[1], target: q[2] };
    else if ((name === 'qft' || name === 'iqft') && q.length >= 1) op = { kind: 'qft', qubits: q, inverse: name === 'iqft' };
  }
  if (!op) return null;
  const used = operationQubits(op);
  if (used.some((x) => x < 0 || x >= n) || new Set(used).size !== used.length) return null;
  return op;
}

/** Parse a whole circuit; returns null if any token is invalid (a broken link should not half-load). */
export function decodeCircuit(text: string, n: number): Operation[] | null {
  if (text.trim() === '') return [];
  const ops: Operation[] = [];
  for (const token of text.split(',')) {
    const op = decodeOp(token, n);
    if (!op) return null;
    ops.push(op);
  }
  return ops;
}

export interface SharedCircuit {
  n: number;
  ops: Operation[];
}

/** Hash for a shareable playground link. */
export const playgroundHash = ({ n, ops }: SharedCircuit): string => `#/playground?n=${n}&c=${encodeCircuit(ops)}`;

/** Read a playground query string such as "n=3&c=h0,cx0-1"; null when absent or invalid. */
export function parsePlaygroundQuery(query: string, maxQubits: number): SharedCircuit | null {
  const params = new URLSearchParams(query);
  const n = Number(params.get('n'));
  const c = params.get('c');
  if (!Number.isInteger(n) || n < 1 || n > maxQubits || c === null) return null;
  const ops = decodeCircuit(c, n);
  return ops ? { n, ops } : null;
}

// ---------------------------------------------------------------------------
// Export to OpenQASM 2.0 and Qiskit

/** Angle as a readable expression in terms of pi when it is a simple fraction, else a decimal. */
export function angleExpr(theta: number): string {
  if (Math.abs(theta) < 1e-12) return '0';
  for (const d of [1, 2, 3, 4, 6, 8, 16, 32, 64]) {
    const k = (theta / Math.PI) * d;
    const r = Math.round(k);
    if (Math.abs(k - r) < 1e-9 && r !== 0) {
      const sign = r < 0 ? '-' : '';
      const a = Math.abs(r);
      const top = a === 1 ? 'pi' : `${a}*pi`;
      return d === 1 ? `${sign}${top}` : `${sign}${top}/${d}`;
    }
  }
  return num(theta);
}

/** Elementary gates the exporters understand: QFT blocks are expanded, CCZ is rewritten with H·CCX·H. */
function exportOps(ops: Operation[]): Operation[] {
  return ops.flatMap((op) => {
    if (op.kind === 'qft') return op.qubits.length > 0 ? expandOperation(op) : [];
    if (op.kind === 'mcz' && op.qubits.length === 3) {
      const [a, b, t] = op.qubits;
      return [{ kind: 'single', gate: 'H', target: t } as Operation, { kind: 'ccx', c1: a, c2: b, target: t } as Operation, { kind: 'single', gate: 'H', target: t } as Operation];
    }
    if (op.kind === 'mcz' && op.qubits.length === 2) return [{ kind: 'cz', control: op.qubits[0], target: op.qubits[1] } as Operation];
    if (op.kind === 'mcz') throw new Error('Export supports multi-controlled Z on at most 3 qubits.');
    return [op];
  });
}

const ORDER_NOTE = 'Qubit 0 here is the LEFTMOST bit in Quantum Explorer. Qiskit prints bitstrings with qubit 0 on the RIGHT, so read its keys reversed.';

export function toOpenQasm(ops: Operation[], n: number, measure = true): string {
  const q = (i: number) => `q[${i}]`;
  const lines = ['OPENQASM 2.0;', 'include "qelib1.inc";', `// Exported from Quantum Explorer. ${ORDER_NOTE}`, `qreg q[${n}];`, `creg c[${n}];`];
  for (const op of exportOps(ops)) {
    switch (op.kind) {
      case 'single':
        if (op.gate === 'P') lines.push(`u1(${angleExpr(op.theta ?? 0)}) ${q(op.target)};`);
        else if (op.gate.startsWith('R')) lines.push(`${op.gate.toLowerCase()}(${angleExpr(op.theta ?? 0)}) ${q(op.target)};`);
        else lines.push(`${op.gate.toLowerCase()} ${q(op.target)};`);
        break;
      case 'cnot':
        lines.push(`cx ${q(op.control)},${q(op.target)};`);
        break;
      case 'cz':
        lines.push(`cz ${q(op.control)},${q(op.target)};`);
        break;
      case 'swap':
        lines.push(`swap ${q(op.a)},${q(op.b)};`);
        break;
      case 'cp':
        lines.push(`cu1(${angleExpr(op.theta)}) ${q(op.control)},${q(op.target)};`);
        break;
      case 'ccx':
        lines.push(`ccx ${q(op.c1)},${q(op.c2)},${q(op.target)};`);
        break;
      default:
        break;
    }
  }
  if (measure) lines.push('measure q -> c;');
  return lines.join('\n') + '\n';
}

export function toQiskit(ops: Operation[], n: number, measure = true): string {
  const a = (t: number) => angleExpr(t).replace(/pi/g, 'pi');
  const lines = [
    '# Exported from Quantum Explorer.',
    `# ${ORDER_NOTE}`,
    'from math import pi',
    'from qiskit import QuantumCircuit',
    '',
    `qc = QuantumCircuit(${n}, ${n})`,
  ];
  for (const op of exportOps(ops)) {
    switch (op.kind) {
      case 'single':
        if (op.gate === 'P') lines.push(`qc.p(${a(op.theta ?? 0)}, ${op.target})`);
        else if (op.gate.startsWith('R')) lines.push(`qc.${op.gate.toLowerCase()}(${a(op.theta ?? 0)}, ${op.target})`);
        else lines.push(`qc.${op.gate.toLowerCase()}(${op.target})`);
        break;
      case 'cnot':
        lines.push(`qc.cx(${op.control}, ${op.target})`);
        break;
      case 'cz':
        lines.push(`qc.cz(${op.control}, ${op.target})`);
        break;
      case 'swap':
        lines.push(`qc.swap(${op.a}, ${op.b})`);
        break;
      case 'cp':
        lines.push(`qc.cp(${a(op.theta)}, ${op.control}, ${op.target})`);
        break;
      case 'ccx':
        lines.push(`qc.ccx(${op.c1}, ${op.c2}, ${op.target})`);
        break;
      default:
        break;
    }
  }
  if (measure) lines.push(`qc.measure(range(${n}), range(${n}))`);
  lines.push('', 'print(qc.draw())', '', '# To simulate locally: pip install qiskit qiskit-aer', '# from qiskit_aer import AerSimulator', '# print(AerSimulator().run(qc, shots=1000).result().get_counts())');
  return lines.join('\n') + '\n';
}
