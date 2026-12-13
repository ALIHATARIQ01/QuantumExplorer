import { useCompact } from '../lib/useCompact';
import { motion } from 'framer-motion';
import { abs, arg, basisLabel, type StateVector } from '../engine';
import { phaseColor, pct, num } from '../lib/format';

interface AmplitudeBarsProps {
  state: StateVector;
  /**
   * 'magnitude': bar height = |amplitude|, colour and dial show the phase.
   * 'signed': for real-valued states, bars extend up or down from zero
   * (used for Grover, where the oracle flips signs).
   */
  mode?: 'magnitude' | 'signed';
  highlight?: number[];
  height?: number;
  /** Draw the mean amplitude line (signed mode), useful for "inversion about the mean". */
  showMean?: boolean;
  caption?: string;
}

/** Small phase dial: a circle with a hand pointing at the amplitude's phase angle. */
function PhaseDial({ phase, visible }: { phase: number; visible: boolean }) {
  const r = 9;
  return (
    <svg width={2 * r + 4} height={2 * r + 4} aria-hidden="true" className={visible ? '' : 'opacity-20'}>
      <circle cx={r + 2} cy={r + 2} r={r} fill="none" stroke="var(--svg-grid)" />
      {visible && (
        <line x1={r + 2} y1={r + 2} x2={r + 2 + r * Math.cos(phase)} y2={r + 2 - r * Math.sin(phase)} stroke={phaseColor(phase)} strokeWidth={2.5} strokeLinecap="round" />
      )}
    </svg>
  );
}

export function AmplitudeBars({ state, mode = 'magnitude', highlight = [], height: heightProp = 160, showMean = false, caption }: AmplitudeBarsProps) {
  const compact = useCompact();
  const height = compact ? Math.round(heightProp * 0.72) : heightProp;
  const n = Math.round(Math.log2(state.length));
  const signed = mode === 'signed';
  const mean = state.reduce((s, a) => s + a.re, 0) / state.length;
  const half = height / 2;

  return (
    <figure className="w-full">
      <div
        className="relative flex items-stretch gap-1.5 sm:gap-2 overflow-x-auto pb-1"
        role="list"
        aria-label={caption ?? 'Amplitudes of each basis state'}
      >
        {signed && (
          <div className="pointer-events-none absolute inset-x-0 border-t border-stone-300" style={{ top: half }} aria-hidden="true" />
        )}
        {signed && showMean && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-amber-500 z-10"
            animate={{ top: half - mean * half }}
            transition={{ type: 'spring', stiffness: 120, damping: 18 }}
            aria-hidden="true"
          >
            <span className="absolute right-0 -top-5 text-[11px] font-medium text-amber-600 bg-paper/80 px-1 rounded">mean {num(mean, 2)}</span>
          </motion.div>
        )}
        {state.map((a, i) => {
          const mag = abs(a);
          const phase = arg(a);
          const isHi = highlight.includes(i);
          const label = basisLabel(i, n);
          const p = mag * mag;
          const color = signed ? (a.re >= 0 ? 'var(--q1)' : 'var(--q2)') : phaseColor(phase);
          return (
            <div key={i} role="listitem" className="flex min-w-[2.5rem] flex-1 flex-col items-center" aria-label={`|${label}⟩: amplitude ${num(a.re, 2)}${a.im ? ` ${a.im >= 0 ? '+' : '−'} ${num(Math.abs(a.im), 2)}i` : ''}, probability ${pct(p)}`}>
              <div className="relative w-full" style={{ height }}>
                {signed ? (
                  <motion.div
                    className="absolute left-1/2 w-3/4 -transtone-x-1/2 rounded-sm"
                    style={{ backgroundColor: color }}
                    animate={{ top: a.re >= 0 ? half - a.re * half : half, height: Math.abs(a.re) * half }}
                    transition={{ type: 'spring', stiffness: 140, damping: 20 }}
                  />
                ) : (
                  <motion.div
                    className="absolute bottom-0 left-1/2 w-3/4 -transtone-x-1/2 rounded-t-md"
                    style={{ backgroundColor: color }}
                    animate={{ height: mag * height }}
                    transition={{ type: 'spring', stiffness: 140, damping: 20 }}
                  />
                )}
              </div>
              <div className={`mt-1 ket text-xs sm:text-sm ${isHi ? 'font-bold text-indigo-700' : 'text-stone-700'}`}>|{label}⟩</div>
              {!signed && <PhaseDial phase={phase} visible={mag > 1e-6} />}
              <div className="text-[11px] text-stone-500 tabular-nums">{signed ? num(a.re, 2) : num(mag, 2)}</div>
              <div className="text-[11px] text-stone-400 tabular-nums">{pct(p, 0)}</div>
            </div>
          );
        })}
      </div>
      <figcaption className="mt-2 text-xs text-stone-500">
        {caption ??
          (signed
            ? 'Bar = real amplitude (indigo positive, orange negative). Bottom: amplitude and probability.'
            : 'Bar height = |amplitude|; colour and dial = phase. Bottom: magnitude and probability.')}
      </figcaption>
    </figure>
  );
}
