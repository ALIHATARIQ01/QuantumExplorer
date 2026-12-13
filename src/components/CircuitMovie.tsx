import { useCallback, useMemo, type ReactNode } from 'react';
import { circuitFrames, operationLabel, type Operation, type StateVector } from '../engine';
import { stateToKet } from '../lib/format';
import { AmplitudeBars } from './AmplitudeBars';
import { Animator, type Chapter } from './Animator';
import { CircuitEditor } from './CircuitEditor';

interface CircuitMovieProps {
  ops: Operation[];
  numQubits: number;
  title: string;
  /** Named phases of the circuit, in expanded-gate indices [from, to). */
  phases?: { label: string; from: number; to: number; caption: ReactNode }[];
  initial?: StateVector;
  perGate?: number;
  /** Extra engine readouts drawn beside the amplitudes for the current frame. */
  side?: (state: StateVector, gate: number) => ReactNode;
  signed?: boolean;
  autoPlay?: boolean;
  barHeight?: number;
}

/**
 * Smooth playback of a circuit. Every frame is a real engine state: gate g
 * is applied as its fractional power t·g (see engine/frames.ts partialGate),
 * so amplitudes flow continuously from one gate's output to the next.
 */
export function CircuitMovie({ ops, numQubits, title, phases, initial, perGate = 14, side, signed = false, autoPlay = true, barHeight = 100 }: CircuitMovieProps) {
  const { frames, ops: flat } = useMemo(() => circuitFrames(ops, numQubits, perGate, initial), [ops, numQubits, perGate, initial]);
  const frameAt = (g: number) => (g <= 0 ? 0 : 1 + g * perGate);
  const chapters: Chapter[] = phases
    ? phases.map((p) => ({ at: frameAt(p.from), label: p.label, caption: p.caption }))
    : flat.length <= 10
      ? [{ at: 0, label: 'start', caption: 'All qubits start in |0⟩.' }, ...flat.map((op, g) => ({ at: frameAt(g), label: operationLabel(op), caption: `Gate ${g + 1}: ${operationLabel(op)}. The amplitudes move continuously as the gate acts.` }))].filter(
          (c, i, a) => i === 0 || c.at !== a[i - 1].at,
        )
      : [];
  const render = useCallback(
    (i: number) => {
      const f = frames[i];
      const done = f.t >= 1 ? f.gate + 1 : f.gate;
      return (
        <div className="space-y-2">
          <CircuitEditor numQubits={numQubits} ops={flat} activeStep={Math.max(0, f.gate + 1)} />
          <div className={side ? 'grid gap-3 lg:grid-cols-[1fr_minmax(0,260px)]' : ''}>
            <AmplitudeBars state={f.state} height={barHeight} mode={signed ? 'signed' : 'magnitude'} />
            {side?.(f.state, done)}
          </div>
          <p className="truncate font-mono text-[11px] text-stone-600" title={stateToKet(f.state)}>
            {stateToKet(f.state)}
          </p>
        </div>
      );
    },
    [frames, flat, numQubits, side, signed, barHeight],
  );
  return <Animator title={title} frameCount={frames.length} render={render} chapters={chapters} fps={24} resetKey={JSON.stringify(ops) + numQubits} autoPlay={autoPlay} />;
}
