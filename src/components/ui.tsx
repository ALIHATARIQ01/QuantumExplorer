import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

/** Small shared UI primitives so every lesson looks consistent. */

export function Card({ title, children, className = '' }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`paper p-4 sm:p-5 ${className}`}>
      {title && <h3 className="label mb-3">{title}</h3>}
      {children}
    </section>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost';

export function Button({ variant = 'secondary', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: 'ink-btn leaf-btn font-semibold',
    secondary: 'ink-btn text-ink',
    ghost: 'rounded-lg border border-transparent bg-transparent text-stone-600 hover:bg-ink/5',
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[13px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}
      {...rest}
    />
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}

export function Slider({ label, value, min, max, step, onChange, format }: SliderProps) {
  return (
    <label className="block">
      <span className="flex justify-between text-[13px] text-stone-600">
        <span>{label}</span>
        <span className="font-mono font-semibold tabular-nums text-ink">{format ? format(value) : value}</span>
      </span>
      <input type="range" className="mt-1 w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

/** Label/value pair for numeric readouts. */
export function Readout({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-paper px-3 py-2" title={hint}>
      <div className="label !text-[10px] !normal-case">{label}</div>
      <div className="font-mono text-sm font-semibold text-ink tabular-nums">{value}</div>
    </div>
  );
}

/** Segmented control (radio group) for small option sets. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-paper p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1 text-[13px] font-medium transition-colors ${value === o.value ? 'border-[1.5px] border-leaf-800 bg-leaf-200 text-leaf-800' : 'border-[1.5px] border-transparent text-stone-600 hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 2x2 or 4x4 matrix display. */
export function MatrixView({ rows, label }: { rows: string[][]; label?: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      {label && <span className="font-mono text-sm font-semibold text-ink">{label} =</span>}
      <div className="relative px-2">
        <span className="absolute inset-y-0 left-0 w-1.5 rounded-l border-y-2 border-l-2 border-ink" aria-hidden="true" />
        <table className="font-mono text-sm tabular-nums" aria-label={label ? `Matrix ${label}` : 'Matrix'}>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((cell, j) => (
                  <td key={j} className="px-2 py-0.5 text-center">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <span className="absolute inset-y-0 right-0 w-1.5 rounded-r border-y-2 border-r-2 border-ink" aria-hidden="true" />
      </div>
    </div>
  );
}

/**
 * In-stage views: splits a tall experiment into named panes so each fits one
 * screen without scrolling. Every pane stays mounted (state and engine results
 * are kept); only the selected one is shown.
 */
export function Panes({ label, panes, initial = 0 }: { label: string; panes: { label: string; content: ReactNode }[]; initial?: number }) {
  const [active, setActive] = useState(initial);
  const id = useId();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={label}>
        <span className="label mr-1" aria-hidden="true">View</span>
        {panes.map((p, i) => (
          <button
            key={p.label}
            type="button"
            role="tab"
            id={`${id}-t${i}`}
            aria-selected={i === active}
            aria-controls={`${id}-p${i}`}
            onClick={() => setActive(i)}
            className={`rounded-lg border-[1.5px] px-2.5 py-0.5 text-[12px] ${i === active ? 'border-leaf-800 bg-leaf-200 font-bold text-leaf-800' : 'border-line bg-paper text-stone-600 hover:text-ink'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {panes.map((p, i) => (
        <div key={p.label} id={`${id}-p${i}`} role="tabpanel" aria-labelledby={`${id}-t${i}`} hidden={i !== active} className="mt-3">
          {p.content}
        </div>
      ))}
    </div>
  );
}
