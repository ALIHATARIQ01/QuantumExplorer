import { useEffect, useMemo, useState } from 'react';
import { GLOSSARY, glossaryAnchor } from '../lib/glossary';
import { lessonById } from '../lessons/meta';
import { lessonHref } from '../lib/router';

/** Searchable glossary. "#/glossary#term" scrolls to and highlights an entry. */
export function Glossary({ focus }: { focus?: string }) {
  const [q, setQ] = useState('');
  const entries = useMemo(() => {
    const t = q.trim().toLowerCase();
    const sorted = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
    return t ? sorted.filter((e) => [e.term, ...(e.aliases ?? []), e.definition].some((s) => s.toLowerCase().includes(t))) : sorted;
  }, [q]);

  useEffect(() => {
    if (!focus) return;
    document.getElementById(`g-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label">Reference</div>
          <h1 className="text-[26px] font-extrabold text-ink">Glossary</h1>
        </div>
        <label className="flex items-center gap-2">
          <span className="label">Filter</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. phase" className="w-56 rounded-lg border-[1.5px] border-ink bg-paper px-2.5 py-1.5 text-[13px] text-ink" aria-label="Filter glossary" />
        </label>
      </header>
      <p className="text-[12.5px] text-stone-600">{entries.length} terms. Dotted words in lesson explanations show these definitions on hover or tap.</p>
      <dl className="grid gap-2.5 sm:grid-cols-2">
        {entries.map((e) => {
          const anchor = glossaryAnchor(e.term);
          const lesson = e.lesson ? lessonById(e.lesson) : undefined;
          return (
            <div key={e.term} id={`g-${anchor}`} className={`paper p-3 ${focus === anchor ? 'ring-2 ring-leaf-500' : ''}`}>
              <dt className="text-[14px] font-bold text-ink">{e.term}{e.aliases?.length ? <span className="ml-1.5 text-[11px] font-normal text-stone-500">also {e.aliases.join(', ')}</span> : null}</dt>
              <dd className="mt-1 text-[12.5px] leading-relaxed text-stone-700">{e.definition}</dd>
              {lesson && <dd className="mt-1.5"><a className="text-[12px] font-semibold text-leaf-800 hover:underline" href={lessonHref(lesson.id)}>Lesson {lesson.id}: {lesson.title} →</a></dd>}
            </div>
          );
        })}
      </dl>
    </div>
  );
}
