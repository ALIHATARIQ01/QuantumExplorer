import { Children, cloneElement, isValidElement, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { GLOSSARY_PHRASES, findGlossary, glossaryAnchor, type GlossaryEntry } from '../lib/glossary';

/** A glossary word with a tooltip on hover, keyboard focus or tap. */
export function Term({ children, term }: { children: ReactNode; term?: string }) {
  const entry = findGlossary(term ?? (typeof children === 'string' ? children : ''));
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();
  const open = pos !== null;
  // Fixed positioning keeps the tooltip visible inside scrolling side panels.
  const setOpen = (next: boolean | ((o: boolean) => boolean)) => {
    const want = typeof next === 'function' ? next(open) : next;
    if (!want || !ref.current) return setPos(null);
    const r = ref.current.getBoundingClientRect();
    const x = Math.min(Math.max(r.left + r.width / 2, 140), window.innerWidth - 140);
    const below = r.top < 150;
    setPos({ x, y: below ? r.bottom + 6 : r.top - 6, below });
  };
  if (!entry) return <>{children}</>;
  return (
    <span className="relative inline" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <span
        ref={ref}
        tabIndex={0}
        role="button"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        className="cursor-help underline decoration-dotted decoration-[1.5px] underline-offset-[3px] outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-leaf-500"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      >
        {children}
      </span>
      {pos && (
        <span
          id={id}
          role="tooltip"
          style={{ position: 'fixed', left: pos.x, top: pos.y, transform: `translate(-50%, ${pos.below ? '0' : '-100%'})` }}
          className="z-[60] block w-64 rounded-lg border-[1.5px] border-ink bg-paper p-2.5 text-left text-[11.5px] font-normal normal-case leading-snug tracking-normal text-ink shadow-lg">
          <span className="mb-0.5 block font-bold">{entry.term}</span>
          {entry.definition}{' '}
          <a href={`#/glossary#${glossaryAnchor(entry.term)}`} className="font-semibold text-leaf-800 underline">Glossary</a>
        </span>
      )}
    </span>
  );
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATTERN = new RegExp(`(?<![\\w|])(${GLOSSARY_PHRASES.map((p) => escape(p.phrase)).join('|')})(?![\\w⟩])`, 'i');

/**
 * Wrap the first mention of each glossary term in a text tree with a <Term>,
 * at most `limit` terms, leaving the rest of the markup untouched.
 */
export function withGlossary(node: ReactNode, limit = 4): ReactNode {
  const used = new Set<GlossaryEntry>();
  let count = 0;
  const walkString = (text: string, keyBase: string): ReactNode => {
    const out: ReactNode[] = [];
    let rest = text;
    let k = 0;
    while (count < limit) {
      const m = PATTERN.exec(rest);
      if (!m) break;
      const entry = findGlossary(m[1])!;
      const before = rest.slice(0, m.index);
      if (used.has(entry)) {
        // Already linked: keep the text and keep scanning after it.
        out.push(before + m[1]);
      } else {
        used.add(entry);
        count++;
        out.push(before, <Term key={`${keyBase}-${k++}`} term={m[1]}>{m[1]}</Term>);
      }
      rest = rest.slice(m.index + m[1].length);
    }
    out.push(rest);
    return out.length === 1 ? out[0] : out;
  };
  const walk = (n: ReactNode, key: string): ReactNode => {
    if (typeof n === 'string') return walkString(n, key);
    if (Array.isArray(n)) return n.map((c, i) => walk(c, `${key}.${i}`));
    if (isValidElement(n)) {
      const el = n as ReactElement<{ children?: ReactNode; className?: string }>;
      if (el.type === Term || el.type === 'a' || el.type === 'code' || el.props.className?.includes('ket')) return el;
      if (el.props.children === undefined) return el;
      return cloneElement(el, undefined, ...Children.toArray(el.props.children).map((c, i) => walk(c, `${key}.${i}`)));
    }
    return n;
  };
  return walk(node, 'g');
}
