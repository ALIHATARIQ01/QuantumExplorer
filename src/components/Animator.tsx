import { useSettings } from '../lib/settings';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface Chapter {
  /** First frame of this chapter. */
  at: number;
  label: string;
  caption: ReactNode;
}

interface AnimatorProps {
  /** Number of precomputed frames. Every frame is an engine output. */
  frameCount: number;
  render: (frame: number) => ReactNode;
  chapters?: Chapter[];
  /** Frames per second at 1× speed. */
  fps?: number;
  /** Start playing once the animation scrolls into view. */
  autoPlay?: boolean;
  title?: string;
  /** Change this to restart from frame 0 (e.g. when the inputs change). */
  resetKey?: string | number;
}

const SPEEDS = [0.5, 1, 2] as const;

/**
 * Animation player for concept animations: Play / Pause, step one frame,
 * replay, a scrubber, speed and chapter markers. The frames themselves are
 * computed by the simulator; this component only decides which one to show.
 */
export function Animator({ frameCount, render, chapters = [], fps = 30, autoPlay = true, title, resetKey }: AnimatorProps) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const last = frameCount - 1;
  // With reduced motion the player never starts by itself; the learner steps or presses play.
  const { reducedMotion } = useSettings();

  // Restart from the beginning whenever the frames change (e.g. a new input).
  useEffect(() => {
    setFrame(0);
  }, [frameCount, resetKey]);

  // Auto-play the first time the player becomes visible.
  useEffect(() => {
    if (!autoPlay || reducedMotion || !ref.current || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !started.current) {
        started.current = true;
        setPlaying(true);
      }
    });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [autoPlay, reducedMotion]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setFrame((f) => {
        if (f >= last) {
          setPlaying(false);
          return f;
        }
        return f + 1;
      });
    }, 1000 / (fps * speed));
    return () => window.clearInterval(id);
  }, [playing, fps, speed, last]);

  const chapterIndex = chapters.reduce((acc, c, i) => (frame >= c.at ? i : acc), 0);
  const chapter = chapters[chapterIndex];

  const toggle = () => {
    if (!playing && frame >= last) setFrame(0);
    setPlaying((p) => !p);
  };
  const btn = 'ink-btn px-2.5 py-1 text-[13px] text-ink';

  return (
    <div
      ref={ref}
      className="iso-grid rounded-xl border border-line p-3 sm:p-4"
      role="region"
      aria-label={title ?? 'Concept animation'}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
    >
      {chapters.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1" role="tablist" aria-label="Animation chapters">
          {chapters.map((c, i) => (
            <button
              key={c.label}
              type="button"
              role="tab"
              aria-selected={i === chapterIndex}
              onClick={() => {
                setPlaying(false);
                setFrame(c.at);
              }}
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                i === chapterIndex ? 'bg-leaf-200 text-leaf-800 border-[1.5px] border-leaf-800' : i < chapterIndex ? 'bg-leaf-100 text-leaf-800' : 'bg-paper text-stone-500 ring-1 ring-stone-200'
              }`}
            >
              {i + 1}. {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-[3rem] text-sm text-stone-700" aria-live="polite">
        {chapter?.caption}
      </div>
      <div className="mt-2">{render(frame)}</div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Animation controls">
        <button type="button" className={btn} onClick={() => { setFrame(0); setPlaying(true); }} aria-label="Replay from start" title="Replay">
          ↺
        </button>
        <button type="button" className={btn} onClick={() => { setPlaying(false); setFrame((f) => Math.max(0, f - 1)); }} disabled={frame === 0} aria-label="Step back one frame" title="Step back">
          ◀❘
        </button>
        <button type="button" onClick={toggle} className="ink-btn leaf-btn min-w-[5.5rem] px-3 py-1 text-[13px] font-semibold" aria-pressed={playing}>
          {playing ? '❚❚ Pause' : frame >= last ? '↺ Replay' : '▶ Play'}
        </button>
        <button type="button" className={btn} onClick={() => { setPlaying(false); setFrame((f) => Math.min(last, f + 1)); }} disabled={frame >= last} aria-label="Step forward one frame" title="Step forward">
          ❘▶
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={frame}
          onChange={(e) => {
            setPlaying(false);
            setFrame(Number(e.target.value));
          }}
          className="mx-1 min-w-[8rem] flex-1"
          aria-label="Animation position"
        />
        <div className="flex gap-0.5 rounded-lg border border-line bg-paper p-0.5" role="radiogroup" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={speed === s} onClick={() => setSpeed(s)} className={`rounded-md px-2 py-0.5 font-mono text-xs ${speed === s ? 'bg-leaf-200 font-bold text-leaf-800' : 'text-stone-500'}`}>
              {s}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
