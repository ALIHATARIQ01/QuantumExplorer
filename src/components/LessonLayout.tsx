import { withGlossary } from './Term';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, TouchEvent as ReactTouchEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Goals, type Goal } from './Goals';
import { Quiz, type QuizQuestion } from './Quiz';
import { LESSONS, lessonById, moduleOf } from '../lessons/meta';
import { useProgress } from '../lib/progress';
import { lessonHref } from '../lib/router';

export type StepTag = 'intro' | 'concept' | 'try' | 'insight' | 'problem' | 'recap';

export interface TourStep {
  title: string;
  body: ReactNode;
  /** Puts the experiment into this step's configuration (calls the lesson's own state setters). */
  run: () => void;
  /** Short label under the timeline dot; defaults to the start of the title. */
  short?: string;
  tag?: StepTag;
  /** Optional "good to know" callout. */
  note?: ReactNode;
}

/** A live readout shown in the metrics bar; values come from the engine. */
export interface Metric {
  label: string;
  value: string;
  /** Highlight (e.g. a total or a result). */
  accent?: boolean;
}

interface LessonLayoutProps {
  id: number;
  /** 3–4 sentence plain-language explanation. */
  explanation: ReactNode;
  tryThis: ReactNode[];
  quiz: QuizQuestion[];
  /** The interactive experiment, shown on the stage. */
  children: ReactNode;
  /** Extra condition for completion (used by the final challenge). */
  requirement?: { met: boolean; text: string };
  /** Narrated steps that drive the experiment. */
  tour?: TourStep[];
  /** Live, engine-checked challenges. */
  goals?: Goal[];
  /** Concept animation shown below the stage. */
  animation?: ReactNode;
  /** Live readouts for the metrics bar. */
  metrics?: Metric[];
  /** Learning outcomes; they tick off as the learner moves through the steps. */
  learn?: string[];
  /** The key formula of the lesson, shown in the overview. */
  formula?: { expr: ReactNode; caption?: ReactNode };
  /** A common misconception and the correction. */
  misconception?: { myth: ReactNode; fact: ReactNode };
}

const TAG_STYLE: Record<StepTag, string> = {
  intro: 'bg-stone-100 text-stone-700 border-stone-500',
  concept: 'bg-sky-100 text-sky-800 border-sky-700',
  try: 'bg-leaf-100 text-leaf-800 border-leaf-800',
  insight: 'bg-violet-100 text-violet-800 border-violet-700',
  problem: 'bg-rose-100 text-rose-800 border-rose-700',
  recap: 'bg-ink text-paper border-ink',
};

/** Timeline label: the part of the title before a colon, cut at a word boundary. */
function shortOf(s: TourStep): string {
  if (s.short) return s.short;
  const head = s.title.split(':')[0].trim();
  if (head.length <= 20) return head;
  const cut = head.slice(0, 20);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 8 ? cut.lastIndexOf(' ') : 20)}…`;
}

/** Burst of dots shown when a lesson is completed. */
function Celebration({ done, total, xp }: { done: number; total: number; xp: number }) {
  const dots = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * 2 * Math.PI;
    return { x: Math.cos(a) * (90 + (i % 3) * 30), y: Math.sin(a) * (60 + (i % 4) * 22), c: ['#4f8a2b', '#f59e0b', '#4f46e5', '#ec4899'][i % 4] };
  });
  return (
    <motion.div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="status">
      <div className="relative">
        {dots.map((d, i) => (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: d.c }}
            initial={{ x: 0, y: 0, scale: 0 }}
            animate={{ x: d.x * 1.6, y: d.y * 1.6, scale: [0, 1.3, 0] }}
            transition={{ duration: 1.3, ease: 'easeOut' }}
          />
        ))}
        <motion.div className="paper px-6 py-4 text-center shadow-xl" initial={{ scale: 0.7, y: 10 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
          <div className="text-2xl">🎉</div>
          <div className="font-bold text-ink">Lesson complete!</div>
          <div className="label mt-1">
            {done} / {total} done · {xp} XP · saved on this device
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

type Screen = 'explore' | 'watch' | 'quiz' | 'finish';
const SCREEN_LABEL: Record<Screen, string> = { explore: 'Explore', watch: 'Watch', quiz: 'Quiz', finish: 'Finish' };

/**
 * A lesson is a set of full-height screens, like an interactive explainer,
 * so nothing on desktop needs page scrolling:
 *  1. Explore: the stage (live readouts, the experiment on an isometric grid,
 *     a step timeline) and the step panel (narration, "What changed",
 *     challenges and try-this ideas);
 *  2. Watch: the concept animation;
 *  3. Quiz: one question at a time;
 *  4. Finish: what was covered, and Complete / Next lesson.
 * ← and → walk through the tour steps and then on to the next screen.
 * All screens stay mounted, so quiz answers and experiment state survive
 * switching between them. Steps only set inputs; the engine draws everything.
 */
export function LessonLayout({ id, explanation, tryThis, quiz, children, requirement, tour = [], goals, animation, metrics = [], learn = [], formula, misconception }: LessonLayoutProps) {
  const linkedExplanation = useMemo(() => withGlossary(explanation), [explanation]);
  const meta = lessonById(id);
  const mod = moduleOf(id);
  const { completed, markComplete, recordQuiz, recordGoal, xp } = useProgress();
  const onScore = useCallback((best: number, total: number) => recordQuiz(id, best, total), [recordQuiz, id]);
  const onAchieved = useCallback((i: number) => recordGoal(id, i), [recordGoal, id]);
  const [quizPassed, setQuizPassed] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const onPassed = useCallback(() => setQuizPassed(true), []);

  const screens: Screen[] = animation ? ['explore', 'watch', 'quiz', 'finish'] : ['explore', 'quiz', 'finish'];
  const [screen, setScreen] = useState<Screen>('explore');
  const screenIdx = screens.indexOf(screen);
  const [sideTab, setSideTab] = useState<'challenges' | 'try' | 'myth'>(goals ? 'challenges' : 'try');

  // Step 0 is the overview; steps 1..N are the tour steps.
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [changes, setChanges] = useState<{ label: string; from: string; to: string }[]>([]);
  const tourRef = useRef(tour);
  tourRef.current = tour;
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;
  const snapshot = useRef<Metric[] | null>(null);
  const N = tour.length;

  const go = useCallback((target: number) => {
    const t = Math.max(0, Math.min(tourRef.current.length, target));
    setStep(t);
    setMaxStep((m) => Math.max(m, t));
    snapshot.current = metricsRef.current;
    if (t > 0) tourRef.current[t - 1].run();
    else setChanges([]);
  }, []);

  // After a step has run and the engine has re-rendered, diff the metrics.
  useEffect(() => {
    if (!snapshot.current) return;
    const before = snapshot.current;
    snapshot.current = null;
    setChanges(
      metrics
        .map((m) => ({ label: m.label, from: before.find((b) => b.label === m.label)?.value ?? '—', to: m.value }))
        .filter((c) => c.from !== c.to),
    );
  });

  // Autoplay through the steps.
  useEffect(() => {
    if (!playing) return;
    if (step >= N) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => go(step + 1), step === 0 ? 300 : 4500);
    return () => window.clearTimeout(t);
  }, [playing, step, N, go]);

  const showScreen = useCallback((sc: Screen) => {
    setPlaying(false);
    setScreen(sc);
  }, []);

  // Keyboard: ← → step (then move between screens), R replay, Space play/pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      // Leave keys alone where they already mean something (text fields, sliders, tab lists, radios).
      if (el?.closest('input, textarea, select, [role="tab"], [role="radio"], [role="slider"]')) return;
      // Space and R would also activate a focused button, so skip those there.
      if ((e.key === ' ' || e.key.toLowerCase() === 'r') && el?.closest('button, a, [role="button"]')) return;
      if (e.key === 'ArrowRight') {
        if (screen === 'explore' && step < N) {
          setPlaying(false);
          go(step + 1);
        } else if (screenIdx < screens.length - 1) showScreen(screens[screenIdx + 1]);
      } else if (e.key === 'ArrowLeft') {
        if (screen === 'explore' && step > 0) {
          setPlaying(false);
          go(step - 1);
        } else if (screenIdx > 0) showScreen(screens[screenIdx - 1]);
      } else if ((e.key === 'r' || e.key === 'R') && screen === 'explore') {
        go(1);
        setPlaying(true);
      } else if (e.key === ' ' && N > 0 && screen === 'explore') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, N, go, screen, screenIdx, screens, showScreen]);

  const isDone = completed.has(id);
  const canComplete = quizPassed && (requirement?.met ?? true);
  const next = LESSONS.find((l) => l.id === id + 1);
  const current = step > 0 ? tour[step - 1] : null;
  const tag: StepTag = current ? (current.tag ?? (step === N ? 'insight' : 'concept')) : 'intro';
  const learnedCount = learn.length && N ? Math.min(learn.length, Math.floor((maxStep / N) * learn.length + 1e-9)) : 0;
  const minutes = 6 + Math.round(N * 1.2);

  const learnList = (all = false) => (
    <ul className="mt-1.5 space-y-1">
      {learn.map((l, i) => {
        const ok = all || i < learnedCount;
        return (
          <li key={i} className={`flex gap-2 text-[12.5px] ${ok ? 'text-ink' : 'text-stone-500'}`}>
            <span className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded border-[1.5px] text-[10px] ${ok ? 'border-leaf-800 bg-leaf-400 text-white' : 'border-stone-400 bg-paper'}`} aria-hidden="true">
              {ok ? '✓' : ''}
            </span>
            <span>
              {l}
              <span className="sr-only">{ok ? ' (covered)' : ''}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );

  const screenClass = (sc: Screen) => (screen === sc ? 'screen-in h-full min-h-0' : 'hidden');

  // Touch: a clear horizontal swipe moves between screens (not when it starts on a slider, chart or circuit).
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: ReactTouchEvent) => {
    const el = e.target instanceof Element ? e.target : null;
    swipe.current = e.touches.length === 1 && !el?.closest('input, svg, canvas, [data-no-swipe], .overflow-x-auto') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
  };
  const onTouchEnd = (e: ReactTouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - start.t > 700) return;
    if (dx < 0 && screenIdx < screens.length - 1) showScreen(screens[screenIdx + 1]);
    if (dx > 0 && screenIdx > 0) showScreen(screens[screenIdx - 1]);
  };

  return (
    <article className="flex h-full min-h-0 flex-col gap-3" aria-labelledby="lesson-title" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {/* ---------------- Header: title + screen tabs ---------------- */}
      <header className="flex flex-none flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[11.5px] text-stone-600 [@media(max-height:800px)]:hidden">
            {mod ? `${String(mod.index).padStart(2, '0')}. ${mod.title}` : ''} / Lesson {id} of {LESSONS.length}
            <span className="ml-2 hidden gap-1.5 sm:inline-flex">
              <span className="pill !py-0 !text-[10px] !border-amber-700 !bg-amber-50 text-amber-800">◷ {minutes} min</span>
              <span className="pill !py-0 !text-[10px] !border-leaf-800 !bg-leaf-100 text-leaf-800">{mod?.level ?? 'Lesson'}</span>
              {N > 0 && <span className="pill !py-0 !text-[10px] !border-violet-700 !bg-violet-50 text-violet-800">{N} steps</span>}
            </span>
          </p>
          <h1 id="lesson-title" className="truncate text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
            {meta?.title}
          </h1>
        </div>
        <div className="flex gap-1 rounded-xl border border-line bg-paper p-1" role="tablist" aria-label="Lesson sections">
          {screens.map((sc, i) => (
            <button
              key={sc}
              type="button"
              role="tab"
              aria-selected={screen === sc}
              onClick={() => showScreen(sc)}
              className={`flex items-center gap-1.5 rounded-lg border-[1.5px] px-2.5 py-1 text-[12.5px] ${screen === sc ? 'border-leaf-800 bg-leaf-200 font-bold text-leaf-800' : 'border-transparent text-stone-600 hover:text-ink'}`}
            >
              <span className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] ${i < screenIdx ? 'text-leaf-600' : ''}`}>{i < screenIdx ? '✓' : i + 1}</span>
              {SCREEN_LABEL[sc]}
            </button>
          ))}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto xl:overflow-hidden">
        {/* ---------------- Screen 1: Explore ---------------- */}
        <div className={screenClass('explore')} hidden={screen !== 'explore'} role="tabpanel" aria-label="Explore">
          <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] gap-3 xl:h-full xl:grid-cols-[minmax(0,1fr)_320px] xl:grid-rows-1">
            <section className="paper flex flex-col overflow-hidden xl:min-h-[420px]" aria-label="Experiment">
              <div className="flex flex-none flex-wrap items-start justify-between gap-2 border-b border-line p-2.5">
                <div className="flex flex-wrap gap-1.5" role="list" aria-label="Live readouts">
                  {metrics.map((m) => (
                    <motion.div
                      key={m.label}
                      role="listitem"
                      layout
                      className={`min-w-[5rem] rounded-lg border bg-paper px-2 py-1 ${m.accent ? 'border-leaf-600 shadow-[inset_3px_0_0_var(--color-leaf-600)]' : 'border-line'} ${changes.some((c) => c.label === m.label) ? 'ring-2 ring-leaf-200' : ''}`}
                    >
                      <div className="label !text-[9.5px] !normal-case">{m.label}</div>
                      <div className="text-[13px] font-bold tabular-nums text-ink">{m.value}</div>
                    </motion.div>
                  ))}
                </div>
                {N > 0 && (
                  <div className="flex gap-1.5">
                    <button type="button" className="ink-btn px-2.5 py-1 text-[12px] font-semibold" onClick={() => { go(1); setPlaying(true); }}>
                      ↻ Replay
                    </button>
                    <button type="button" className="ink-btn px-2.5 py-1 text-[12px] font-semibold" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
                      {playing ? '❚❚ Pause' : '▶ Play'}
                    </button>
                  </div>
                )}
              </div>
              <div className="iso-grid p-3 sm:p-4 [@media(max-height:800px)]:sm:p-3 xl:min-h-0 xl:flex-1 xl:overflow-auto">
                <h2 className="sr-only">Experiment</h2>
                {children}
              </div>
              {N > 0 && (
                <div className="flex flex-none items-center gap-3 border-t border-line px-3 py-1.5">
                  <div className="hidden flex-none sm:block">
                    <div className="label">In this lesson</div>
                    <div className="text-[11px] text-stone-500">
                      Step {step} of {N}
                    </div>
                  </div>
                  <div className="relative min-w-0 flex-1 overflow-x-auto">
                    <div className="flex min-w-max items-start" role="tablist" aria-label="Lesson steps">
                      {tour.map((s, i) => {
                        const k = i + 1;
                        const state = k === step ? 'now' : k <= maxStep ? 'seen' : 'todo';
                        return (
                          <div key={k} className="flex items-start">
                            {i > 0 && <div className={`mt-[12px] h-[2px] w-6 sm:w-12 ${k <= maxStep ? 'bg-leaf-600' : 'bg-line'}`} aria-hidden="true" />}
                            <button
                              type="button"
                              role="tab"
                              aria-selected={state === 'now'}
                              aria-label={`Step ${k}: ${s.title}`}
                              onClick={() => {
                                setPlaying(false);
                                go(k);
                              }}
                              className="group flex w-16 flex-col items-center sm:w-20"
                            >
                              <span
                                className={`flex h-6 w-6 items-center justify-center rounded-full border-[1.5px] text-[11px] font-bold transition-colors ${
                                  state === 'now' ? 'border-leaf-800 bg-leaf-400 text-white ring-4 ring-leaf-100' : state === 'seen' ? 'border-leaf-800 bg-leaf-100 text-leaf-800' : 'border-stone-400 bg-paper text-stone-500 group-hover:border-ink'
                                }`}
                              >
                                {k}
                              </span>
                              <span className={`mt-0.5 line-clamp-1 text-center text-[10px] leading-tight ${state === 'now' ? 'font-bold text-ink' : 'text-stone-500'}`}>{shortOf(s)}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Step panel */}
            <aside className="flex min-h-0 flex-col gap-3 xl:overflow-hidden">
              <div className="paper flex flex-none flex-col p-4 xl:min-h-0 xl:flex-[3]">
                <div className="flex items-center justify-between">
                  <span className="label !text-ink">{current ? `Step ${step} / ${N}` : 'Overview'}</span>
                  <span className={`rounded-full border-[1.5px] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${TAG_STYLE[tag]}`}>{tag}</span>
                </div>
                <AnimatePresence mode="wait">
                  <motion.div key={step} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="mt-2 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-1" aria-live="polite">
                    <h2 className="text-[17px] font-extrabold leading-snug text-ink">{current ? current.title : `What is ${meta?.title.toLowerCase()}?`}</h2>
                    <div className="mt-1.5 space-y-2 text-[12.5px] leading-relaxed text-stone-700">{current ? current.body : linkedExplanation}</div>
                    {!current && formula && (
                      <div className="mt-2.5 rounded-xl border-[1.5px] border-ink bg-[var(--surface)] p-2.5" aria-label="Key formula">
                        <div className="label">Key formula</div>
                        <div className="mt-1 overflow-x-auto whitespace-nowrap text-center font-mono text-[14px] font-bold text-ink">{formula.expr}</div>
                        {formula.caption && <div className="mt-1 text-[11.5px] text-stone-600">{formula.caption}</div>}
                      </div>
                    )}
                    {current?.note && (
                      <div className="mt-2.5 flex gap-2 rounded-xl border border-leaf-400 bg-leaf-50 p-2.5 text-[12px] text-leaf-800">
                        <span aria-hidden="true">💡</span>
                        <div>
                          <div className="label !text-leaf-800">Good to know</div>
                          {current.note}
                        </div>
                      </div>
                    )}
                    {current && changes.length > 0 && (
                      <div className="mt-2.5">
                        <div className="label">What changed</div>
                        <ul className="mt-1 space-y-0.5 text-[12px] text-stone-700">
                          {changes.map((c) => (
                            <li key={c.label} className="flex gap-1.5">
                              <span className="text-leaf-600" aria-hidden="true">◆</span>
                              <span>
                                {c.label}: {c.from} → <strong>{c.to}</strong>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {(!current || step === N) && learn.length > 0 && (
                      <div className="mt-2.5">
                        <div className="label !text-ink">You'll learn</div>
                        {learnList()}
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
                {N > 0 && (
                  <>
                    <div className="mt-3 flex flex-none gap-2">
                      <button type="button" className="ink-btn whitespace-nowrap px-3 py-1.5 text-[13px] font-semibold" onClick={() => { setPlaying(false); go(step - 1); }} disabled={step === 0}>
                        ← Back
                      </button>
                      <button
                        type="button"
                        className="ink-btn leaf-btn flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-1.5 text-[13px] font-semibold"
                        onClick={() => {
                          setPlaying(false);
                          if (step < N) go(step + 1);
                          else showScreen(screens[1]);
                        }}
                      >
                        <span className="truncate">{step === 0 ? 'Start the tour' : step < N ? `Next: ${shortOf(tour[step])}` : `Next: ${SCREEN_LABEL[screens[1]]}`}</span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </div>
                    <p className="mt-1.5 text-center text-[10px] text-stone-500">
                      <kbd className="rounded border border-stone-300 px-1">←</kbd> <kbd className="rounded border border-stone-300 px-1">→</kbd> step · <kbd className="rounded border border-stone-300 px-1">R</kbd> replay · <kbd className="rounded border border-stone-300 px-1">Space</kbd> pause
                    </p>
                  </>
                )}
              </div>
              <div className="paper flex-none p-3 xl:min-h-[6rem] xl:flex-[2] xl:overflow-y-auto">
                <div className="flex gap-1" role="radiogroup" aria-label="Side panel">
                  {goals && (
                    <button type="button" role="radio" aria-checked={sideTab === 'challenges'} onClick={() => setSideTab('challenges')} className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${sideTab === 'challenges' ? 'bg-leaf-200 text-leaf-800' : 'text-stone-500'}`}>
                      Challenges
                    </button>
                  )}
                  <button type="button" role="radio" aria-checked={sideTab === 'try'} onClick={() => setSideTab('try')} className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${sideTab === 'try' ? 'bg-leaf-200 text-leaf-800' : 'text-stone-500'}`}>
                    Try this
                  </button>
                  {misconception && (
                    <button type="button" role="radio" aria-checked={sideTab === 'myth'} onClick={() => setSideTab('myth')} className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${sideTab === 'myth' ? 'bg-leaf-200 text-leaf-800' : 'text-stone-500'}`}>
                      Misconception
                    </button>
                  )}
                </div>
                <div className="mt-2">
                  <div className={sideTab === 'challenges' && goals ? '' : 'hidden'} hidden={!(sideTab === 'challenges' && goals)}>{goals && <Goals goals={goals} bare onAchieved={onAchieved} />}</div>
                  {misconception && (
                    <div className={sideTab === 'myth' ? 'space-y-1.5 text-[12.5px]' : 'hidden'} hidden={sideTab !== 'myth'} aria-label="Common misconception">
                      <p className="rounded-lg border border-rose-300 bg-rose-50 p-2 text-rose-900">
                        <strong>Myth: </strong>
                        {misconception.myth}
                      </p>
                      <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-2 text-emerald-900">
                        <strong>Fact: </strong>
                        {misconception.fact}
                      </p>
                    </div>
                  )}
                  <ul className={sideTab === 'try' || (!goals && sideTab !== 'myth') ? 'space-y-2' : 'hidden'} aria-label="Try this">
                    {tryThis.map((t, i) => (
                      <li key={i} className="flex gap-2 text-[12.5px] text-stone-700">
                        <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border-[1.5px] border-leaf-800 bg-leaf-100 text-[10px] font-bold text-leaf-800">{i + 1}</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        </div>

        {/* ---------------- Screen 2: Watch ---------------- */}
        {animation && (
          <div className={screenClass('watch')} hidden={screen !== 'watch'} role="tabpanel" aria-label="Watch">
            <section className="paper flex h-full min-h-0 flex-col p-4">
              <h2 className="label flex-none">See it in motion</h2>
              <div className="mt-2 min-h-0 flex-1 overflow-auto">{animation}</div>
            </section>
          </div>
        )}

        {/* ---------------- Screen 3: Quiz ---------------- */}
        <div className={screenClass('quiz')} hidden={screen !== 'quiz'} role="tabpanel" aria-label="Quiz">
          <section className="paper mx-auto flex h-full min-h-0 max-w-3xl flex-col p-5">
            <h2 className="label flex-none">Check your understanding</h2>
            <div className="mt-3 min-h-0 flex-1 overflow-auto">
              <Quiz questions={quiz} onPassed={onPassed} onScore={onScore} paged />
            </div>
          </section>
        </div>

        {/* ---------------- Screen 4: Finish ---------------- */}
        <div className={screenClass('finish')} hidden={screen !== 'finish'} role="tabpanel" aria-label="Finish">
          <section className="paper mx-auto flex h-full min-h-0 max-w-3xl flex-col items-center justify-center gap-4 p-6 text-center">
            <div className="text-4xl" aria-hidden="true">{isDone ? '🏁' : canComplete ? '🎯' : '📝'}</div>
            <h2 className="text-2xl font-extrabold text-ink">{isDone ? 'Lesson complete' : canComplete ? 'Ready to complete' : 'Almost there'}</h2>
            {learn.length > 0 && (
              <div className="w-full max-w-md text-left">
                <div className="label !text-ink">In this lesson you learned</div>
                {learnList(true)}
              </div>
            )}
            <ul className="w-full max-w-md space-y-1 text-left text-[12.5px]">
              <li className={quizPassed ? 'text-leaf-800' : 'text-stone-600'}>{quizPassed ? '✓ Quiz passed' : '○ Quiz: answer every question correctly'}</li>
              {requirement && <li className={requirement.met ? 'text-leaf-800' : 'text-stone-600'}>{requirement.met ? '✓ Challenge solved' : `○ ${requirement.text}`}</li>}
            </ul>
            <div className="flex flex-wrap justify-center gap-3">
              {!canComplete && !isDone && (
                <button type="button" className="ink-btn px-4 py-2 text-[13px] font-semibold" onClick={() => showScreen(quizPassed ? 'explore' : 'quiz')}>
                  {quizPassed ? '← Back to the experiment' : '← Go to the quiz'}
                </button>
              )}
              <button
                type="button"
                disabled={isDone || !canComplete}
                onClick={() => {
                  markComplete(id);
                  setCelebrate(true);
                  window.setTimeout(() => setCelebrate(false), 2200);
                }}
                className={`ink-btn px-4 py-2 text-[13px] font-semibold ${isDone ? '!bg-leaf-100 text-leaf-800' : 'leaf-btn'}`}
              >
                {isDone ? '✓ Completed' : 'Complete lesson'}
              </button>
              <a href={next ? lessonHref(next.id) : '#/'} className="ink-btn px-4 py-2 text-[13px] font-semibold text-ink">
                {next ? `Next lesson: ${next.title} →` : 'Back to course map'}
              </a>
            </div>
          </section>
        </div>
      </div>

      {/* ---------------- Bottom bar: move between screens ---------------- */}
      <nav className="flex flex-none items-center justify-between gap-3 border-t border-line pt-2" aria-label="Lesson screens">
        <button type="button" className="ink-btn px-3 py-1.5 text-[12.5px] font-semibold" disabled={screenIdx === 0} onClick={() => showScreen(screens[screenIdx - 1])}>
          ← {screenIdx > 0 ? SCREEN_LABEL[screens[screenIdx - 1]] : 'Back'}
        </button>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {screens.map((sc) => (
            <span key={sc} className={`h-2 rounded-full transition-all ${sc === screen ? 'w-6 bg-leaf-600' : 'w-2 bg-stone-300'}`} />
          ))}
        </div>
        {screenIdx < screens.length - 1 ? (
          <button type="button" className="ink-btn leaf-btn px-3 py-1.5 text-[12.5px] font-semibold" onClick={() => showScreen(screens[screenIdx + 1])}>
            {SCREEN_LABEL[screens[screenIdx + 1]]} →
          </button>
        ) : (
          <a href={next ? lessonHref(next.id) : '#/'} className="ink-btn leaf-btn px-3 py-1.5 text-[12.5px] font-semibold">
            {next ? 'Next lesson →' : 'Course map →'}
          </a>
        )}
      </nav>
      <AnimatePresence>{celebrate && <Celebration done={completed.size} total={LESSONS.length} xp={xp} />}</AnimatePresence>
    </article>
  );
}
