import { useEffect, useMemo, useRef, useState } from 'react';
import { LESSONS } from '../lessons/meta';
import { GLOSSARY, glossaryAnchor } from '../lib/glossary';
import { lessonHref } from '../lib/router';

export interface SearchResult {
  kind: 'lesson' | 'term' | 'page';
  title: string;
  detail: string;
  href: string;
}

const PAGES: SearchResult[] = [
  { kind: 'page', title: 'Playground', detail: 'Free circuit builder, up to 5 qubits', href: '#/playground' },
  { kind: 'page', title: 'Progress dashboard', detail: 'XP, badges and quiz scores', href: '#/progress' },
  { kind: 'page', title: 'Glossary', detail: 'All terms', href: '#/glossary' },
  { kind: 'page', title: 'Gate cheatsheet', detail: 'Every gate, matrix and Bloch action', href: '#/cheatsheet' },
];

/** Rank lessons, glossary terms and pages for a query (all words must match somewhere). */
export function searchCourse(query: string, limit = 8): SearchResult[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const score = (title: string, rest: string) => {
    const t = title.toLowerCase();
    const r = rest.toLowerCase();
    let s = 0;
    for (const w of words) {
      if (t.startsWith(w)) s += 5;
      else if (t.includes(w)) s += 3;
      else if (r.includes(w)) s += 1;
      else return 0;
    }
    return s;
  };
  const all: (SearchResult & { s: number })[] = [
    ...LESSONS.map((l) => ({ kind: 'lesson' as const, title: `${l.id}. ${l.title}`, detail: l.summary, href: lessonHref(l.id), s: score(l.title, `${l.summary} ${l.tags.join(' ')}`) + 1 })),
    ...GLOSSARY.map((g) => ({ kind: 'term' as const, title: g.term, detail: g.definition, href: `#/glossary#${glossaryAnchor(g.term)}`, s: score(`${g.term} ${(g.aliases ?? []).join(' ')}`, g.definition) })),
    ...PAGES.map((p) => ({ ...p, s: score(p.title, p.detail) })),
  ];
  return all
    .filter((r) => r.s > (r.kind === 'lesson' ? 1 : 0))
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ s: _s, ...r }) => r);
}

const KIND_LABEL = { lesson: 'Lesson', term: 'Term', page: 'Page' } as const;

/** Header search box. "/" focuses it from anywhere; ↑ ↓ Enter pick a result. */
export function Search() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchCourse(q), [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (e.key === '/' && !el?.closest('input, textarea, select, [contenteditable]')) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (r: SearchResult) => {
    window.location.hash = r.href.slice(1);
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="relative">
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="search-results"
        aria-activedescendant={open && results[active] ? `sr-${active}` : undefined}
        aria-label="Search lessons and glossary"
        placeholder="Search  /"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && results[active]) {
            go(results[active]);
          } else if (e.key === 'Escape') {
            setQ('');
            input.current?.blur();
          }
        }}
        className="w-28 rounded-lg border-[1.5px] border-line bg-paper px-2.5 py-1 text-[12.5px] text-ink placeholder:text-stone-500 focus:w-56 focus:border-ink focus:outline-none sm:w-40"
      />
      {open && q.trim() !== '' && (
        <ul id="search-results" role="listbox" className="absolute right-0 top-full z-50 mt-1 max-h-[60vh] w-[min(22rem,90vw)] overflow-y-auto rounded-xl border-[1.5px] border-ink bg-paper p-1 shadow-xl">
          {results.length === 0 && <li className="px-3 py-2 text-[12.5px] text-stone-600">No matches.</li>}
          {results.map((r, i) => (
            <li
              key={r.href}
              id={`sr-${i}`}
              role="option"
              aria-selected={i === active}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${i === active ? 'bg-leaf-100' : ''}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                go(r);
              }}
            >
              <span className="label mr-1.5">{KIND_LABEL[r.kind]}</span>
              <span className="text-[13px] font-bold text-ink">{r.title}</span>
              <span className="block truncate text-[11.5px] text-stone-600">{r.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
