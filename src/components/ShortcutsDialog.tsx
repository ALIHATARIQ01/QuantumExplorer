import { useEffect, useRef } from 'react';

export const SHORTCUTS: [string, string][] = [
  ['/', 'Search lessons and glossary'],
  ['?', 'Show this list'],
  ['T', 'Switch light / dark theme'],
  ['[  ]', 'Previous / next lesson'],
  ['← →', 'Tour steps, then lesson screens'],
  ['R', 'Replay the tour'],
  ['Space', 'Play / pause the tour'],
  ['G then P', 'Open the Playground'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo in the Playground'],
  ['Delete', 'Remove the selected Playground gate'],
  ['Esc', 'Close dialogs, cancel a placement'],
];

/** Modal list of keyboard shortcuts. */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="kbd-h" className="paper w-full max-w-md p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 id="kbd-h" className="text-[17px] font-extrabold text-ink">Keyboard shortcuts</h2>
          <button ref={closeBtn} type="button" className="ink-btn px-2 py-0.5 text-[12px]" onClick={onClose}>Close</button>
        </div>
        <dl className="mt-3 space-y-1.5">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 text-[12.5px]">
              <dt><kbd className="rounded border-[1.5px] border-ink bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] text-ink">{k}</kbd></dt>
              <dd className="text-right text-stone-700">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11.5px] text-stone-600">On touch screens, swipe left or right to move between lesson screens.</p>
      </div>
    </div>
  );
}
