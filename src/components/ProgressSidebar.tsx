import { useState } from 'react';
import { LESSONS, MODULES } from '../lessons/meta';
import { useProgress } from '../lib/progress';
import { lessonHref } from '../lib/router';

interface ProgressSidebarProps {
  currentId?: number;
  onNavigate?: () => void;
}

function Folder({ color }: { color: string }) {
  return (
    <svg width="16" height="13" viewBox="0 0 16 13" aria-hidden="true">
      <path d="M1 2.5A1.5 1.5 0 0 1 2.5 1h3.6l1.6 1.8h5.8A1.5 1.5 0 0 1 15 4.3v6.2a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 1 10.5z" fill={color} stroke="var(--svg-ink)" strokeWidth="1" />
    </svg>
  );
}

/**
 * Course tree: modules (coloured folders) with their lessons, the current
 * lesson highlighted, and a progress panel. Progress is stored in
 * localStorage by ProgressProvider.
 */
export function ProgressSidebar({ currentId, onNavigate }: ProgressSidebarProps) {
  const { completed, reset } = useProgress();
  const [open, setOpen] = useState<Record<number, boolean>>(() => Object.fromEntries(MODULES.map((m) => [m.index, true])));
  const done = LESSONS.filter((l) => completed.has(l.id)).length;

  return (
    <nav aria-label="Lessons" className="flex h-full flex-col text-[12.5px]">
      <div className="flex items-baseline justify-between px-2 pb-2">
        <span className="font-bold text-ink">Course</span>
        <span className="text-[10.5px] text-stone-500">{LESSONS.length} lessons</span>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto">
        {MODULES.map((m) => {
          const modDone = m.lessons.filter((id) => completed.has(id)).length;
          return (
            <li key={m.index}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-ink/5"
                aria-expanded={open[m.index]}
                onClick={() => setOpen((o) => ({ ...o, [m.index]: !o[m.index] }))}
              >
                <Folder color={m.color} />
                <span className="flex-1 font-semibold text-ink">
                  {String(m.index).padStart(2, '0')}. {m.title}
                </span>
                <span className="tabular-nums text-[10.5px] text-stone-500">
                  {modDone}/{m.lessons.length}
                </span>
              </button>
              {open[m.index] && (
                <ul className="mb-1 ml-4 space-y-0.5 border-l border-line pl-2">
                  {m.lessons.map((id) => {
                    const l = LESSONS.find((x) => x.id === id)!;
                    const isCurrent = id === currentId;
                    const isDone = completed.has(id);
                    return (
                      <li key={id}>
                        <a
                          href={lessonHref(id)}
                          onClick={onNavigate}
                          aria-current={isCurrent ? 'page' : undefined}
                          className={`flex items-center gap-1.5 rounded-md px-2 py-1 ${
                            isCurrent ? 'border-[1.5px] border-leaf-800 bg-leaf-200 font-semibold text-leaf-800' : 'border-[1.5px] border-transparent text-stone-700 hover:bg-ink/5'
                          }`}
                        >
                          <span className={`flex h-3.5 w-3.5 flex-none items-center justify-center rounded-full border text-[8px] ${isDone ? 'border-leaf-800 bg-leaf-400 text-white' : 'border-stone-400'}`} aria-hidden="true">
                            {isDone ? '✓' : ''}
                          </span>
                          <span className="flex-1">{l.title}</span>
                          {isDone && <span className="sr-only">(completed)</span>}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 border-t border-line px-2 pt-3">
        <div className="flex items-baseline justify-between">
          <span className="label !text-ink">Progress</span>
          <span className="tabular-nums text-[10.5px] text-stone-500">
            {done} / {LESSONS.length}
          </span>
        </div>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full border border-ink bg-paper"
          role="progressbar"
          aria-valuenow={Math.round((done / LESSONS.length) * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Course progress"
        >
          <div className="h-full bg-leaf-400 transition-all duration-500" style={{ width: `${(done / LESSONS.length) * 100}%` }} />
        </div>
        <ul className="mt-2 space-y-0.5 text-[11px] text-stone-600">
          {MODULES.map((m) => (
            <li key={m.index} className="flex justify-between">
              <span>{m.title}</span>
              <span className="tabular-nums">
                {m.lessons.filter((id) => completed.has(id)).length}/{m.lessons.length}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[10.5px] text-stone-500">Saved on this device.</p>
        {done > 0 && (
          <button type="button" onClick={reset} className="mt-1 text-[10.5px] text-stone-400 underline-offset-2 hover:text-rose-600 hover:underline">
            Reset progress
          </button>
        )}
      </div>
    </nav>
  );
}
