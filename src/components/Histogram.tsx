import { useCompact } from '../lib/useCompact';
import { motion } from 'framer-motion';
import { pct } from '../lib/format';

interface HistogramProps {
  labels: string[];
  /** Observed counts per outcome. */
  counts: number[];
  /** Ideal Born-rule probabilities per outcome, drawn as markers. */
  ideal?: number[];
  height?: number;
  title?: string;
  color?: string;
}

/**
 * Measurement histogram: bars show observed frequencies (counts / shots), and a
 * dark tick marks the ideal probability so convergence is visible.
 */
export function Histogram({ labels, counts, ideal, height: heightProp = 150, title, color = 'var(--q1)' }: HistogramProps) {
  const compact = useCompact();
  const height = compact ? Math.round(heightProp * 0.72) : heightProp;
  const shots = counts.reduce((a, b) => a + b, 0);
  return (
    <figure className="w-full">
      {title && <figcaption className="mb-2 text-sm font-medium text-stone-700">{title}</figcaption>}
      <div className="flex items-end gap-1.5 sm:gap-2 overflow-x-auto" role="list" aria-label={title ?? 'Measurement histogram'}>
        {labels.map((l, i) => {
          const freq = shots ? counts[i] / shots : 0;
          const p = ideal?.[i];
          return (
            <div key={l} role="listitem" className="flex min-w-[2.5rem] flex-1 flex-col items-center" aria-label={`|${l}⟩: ${counts[i]} counts (${pct(freq)})${p !== undefined ? `, ideal ${pct(p)}` : ''}`}>
              <div className="text-[11px] text-stone-600 tabular-nums">{counts[i]}</div>
              <div className="relative w-full rounded bg-stone-100" style={{ height }}>
                <motion.div
                  className="absolute bottom-0 left-1/2 w-3/4 -transtone-x-1/2 rounded-t-md"
                  style={{ backgroundColor: color }}
                  initial={false}
                  animate={{ height: freq * height }}
                  transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                />
                {p !== undefined && (
                  <motion.div
                    className="absolute left-0 right-0 border-t-2 border-stone-800"
                    initial={false}
                    animate={{ bottom: p * height }}
                    title={`Ideal ${pct(p)}`}
                  />
                )}
              </div>
              <div className="mt-1 ket text-xs sm:text-sm text-stone-700">|{l}⟩</div>
              <div className="text-[11px] text-stone-500 tabular-nums">{pct(freq)}</div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-stone-500">
        {shots} shot{shots === 1 ? '' : 's'}. Bars: observed frequency{ideal ? '; black line: ideal probability' : ''}.
      </p>
    </figure>
  );
}
