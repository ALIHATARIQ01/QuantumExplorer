import { formatAngle, operationQubits, type Operation } from '../engine';

/**
 * Draws one circuit operation centred at x (SVG). Shared by the lesson
 * circuit editor and the playground so both look the same in either theme.
 */
export function GateGlyph({ op, x, yOf, highlight = false }: { op: Operation; x: number; yOf: (q: number) => number; highlight?: boolean }) {
  const qs = operationQubits(op);
  const top = Math.min(...qs);
  const bottom = Math.max(...qs);
  const stroke = 'var(--gate)';
  const ring = highlight ? (
    <rect x={x - 22} y={yOf(top) - 22} width={44} height={yOf(bottom) - yOf(top) + 44} rx={9} fill="none" stroke="var(--warn)" strokeWidth={2.5} />
  ) : null;

  if (op.kind === 'single') {
    const hasAngle = op.theta !== undefined && (op.gate.startsWith('R') || op.gate === 'P');
    return (
      <g>
        {ring}
        <rect x={x - 18} y={yOf(op.target) - 18} width={36} height={36} rx={7} fill="var(--gate)" />
        <text x={x} y={yOf(op.target) + (hasAngle ? -4 : 1)} textAnchor="middle" dominantBaseline="middle" fill="var(--gate-text)" fontSize={hasAngle ? 12 : 14} fontWeight={700} className="ket">
          {op.gate}
        </text>
        {hasAngle && (
          <text x={x} y={yOf(op.target) + 9} textAnchor="middle" dominantBaseline="middle" fill="var(--gate-text)" fontSize={8.5} className="ket">
            {formatAngle(op.theta!)}
          </text>
        )}
      </g>
    );
  }

  if (op.kind === 'qft') {
    return (
      <g>
        {ring}
        <rect x={x - 19} y={yOf(top) - 19} width={38} height={yOf(bottom) - yOf(top) + 38} rx={8} fill="var(--gate-block)" stroke={stroke} strokeWidth={1.5} />
        <text x={x} y={(yOf(top) + yOf(bottom)) / 2} textAnchor="middle" dominantBaseline="middle" fill="var(--gate-text)" fontSize={11} fontWeight={800} className="ket" transform={`rotate(-90 ${x} ${(yOf(top) + yOf(bottom)) / 2})`}>
          {op.inverse ? 'QFT†' : 'QFT'}
        </text>
      </g>
    );
  }

  const dot = (q: number) => <circle key={`d${q}`} cx={x} cy={yOf(q)} r={6} fill={stroke} />;
  const target = (q: number) => (
    <g key={`t${q}`}>
      <circle cx={x} cy={yOf(q)} r={13} fill="var(--surface)" stroke={stroke} strokeWidth={2} />
      <line x1={x - 13} x2={x + 13} y1={yOf(q)} y2={yOf(q)} stroke={stroke} strokeWidth={2} />
      <line x1={x} x2={x} y1={yOf(q) - 13} y2={yOf(q) + 13} stroke={stroke} strokeWidth={2} />
    </g>
  );
  return (
    <g>
      {ring}
      <rect x={x - 20} y={yOf(top) - 20} width={40} height={yOf(bottom) - yOf(top) + 40} rx={9} fill="transparent" />
      <line x1={x} x2={x} y1={yOf(top)} y2={yOf(bottom)} stroke={stroke} strokeWidth={2} />
      {op.kind === 'cnot' && (
        <>
          {dot(op.control)}
          {target(op.target)}
        </>
      )}
      {op.kind === 'ccx' && (
        <>
          {dot(op.c1)}
          {dot(op.c2)}
          {target(op.target)}
        </>
      )}
      {(op.kind === 'cz' || op.kind === 'mcz') && qs.map(dot)}
      {op.kind === 'cp' && (
        <>
          {qs.map(dot)}
          <rect x={x + 6} y={(yOf(op.control) + yOf(op.target)) / 2 - 8} width={34} height={16} rx={4} fill="var(--surface)" stroke={stroke} strokeWidth={1} />
          <text x={x + 23} y={(yOf(op.control) + yOf(op.target)) / 2 + 0.5} textAnchor="middle" dominantBaseline="middle" fontSize={8.5} fill="var(--svg-text)" className="ket">
            {formatAngle(op.theta)}
          </text>
        </>
      )}
      {op.kind === 'swap' &&
        qs.map((q) => (
          <g key={q} stroke={stroke} strokeWidth={2.5}>
            <line x1={x - 8} x2={x + 8} y1={yOf(q) - 8} y2={yOf(q) + 8} />
            <line x1={x - 8} x2={x + 8} y1={yOf(q) + 8} y2={yOf(q) - 8} />
          </g>
        ))}
    </g>
  );
}
