import { useState, type ReactNode } from 'react';
import { LESSONS, MODULES, lessonById } from '../lessons/meta';
import { badgesOf, levelOf, useProgress, XP } from '../lib/progress';
import { lessonHref } from '../lib/router';

/** Progress dashboard: XP and level, badges, quiz scores per lesson, and a guarded reset. */
export function ProgressPage() {
  const { data, xp, completed, reset } = useProgress();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState(false);
  const { level, into, next } = levelOf(xp);
  const badges = badgesOf(data);
  const quizRows = LESSONS.filter((l) => data.quiz[l.id]);
  const goalsDone = Object.values(data.goals).reduce((s, g) => s + g.length, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="label">Your progress</div>
          <h1 className="text-[26px] font-extrabold text-ink">Dashboard</h1>
        </div>
        <p className="text-[12px] text-stone-600">Saved in this browser only. Nothing is sent anywhere.</p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Summary">
        <Stat label="Level" value={String(level)} sub={`${into} / ${next} XP to level ${level + 1}`}>
          <div className="mt-2 h-2 overflow-hidden rounded-full border border-ink bg-paper" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={next} aria-valuenow={into}>
            <div className="h-full bg-leaf-500" style={{ width: `${(into / next) * 100}%` }} />
          </div>
        </Stat>
        <Stat label="Total XP" value={String(xp)} sub={`${XP.lesson} per lesson · ${XP.challenge} per challenge`} />
        <Stat label="Lessons done" value={`${completed.size} / ${LESSONS.length}`} sub={`${goalsDone} challenge goals reached`} />
        <Stat label="Predictions" value={`${data.predictions.correct} / ${data.predictions.made}`} sub="correct guesses before running" />
      </section>

      <section className="paper p-4" aria-labelledby="badges-h">
        <h2 id="badges-h" className="label !text-ink">Badges · {badges.filter((b) => b.earned).length} / {badges.length}</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {badges.map((b) => (
            <li key={b.id} className={`flex items-start gap-2.5 rounded-xl border-[1.5px] p-2.5 ${b.earned ? 'border-ink bg-leaf-100' : 'border-line opacity-60'}`}>
              <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-full border-[1.5px] text-[17px] ${b.earned ? 'border-ink bg-paper' : 'border-dashed border-stone-400 grayscale'}`} aria-hidden="true">{b.icon}</span>
              <span>
                <span className="block text-[13px] font-bold text-ink">{b.name}{b.earned ? '' : ' (locked)'}</span>
                <span className="block text-[11.5px] text-stone-600">{b.description}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="paper p-4" aria-labelledby="modules-h">
          <h2 id="modules-h" className="label !text-ink">Modules</h2>
          <ul className="mt-3 space-y-2.5">
            {MODULES.map((m) => {
              const k = m.lessons.filter((id) => completed.has(id)).length;
              return (
                <li key={m.index}>
                  <div className="flex justify-between text-[12.5px]"><span className="font-semibold text-ink">{m.title}</span><span className="text-stone-600">{k}/{m.lessons.length}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full border border-line bg-paper"><div className="h-full" style={{ width: `${(k / m.lessons.length) * 100}%`, background: m.color }} /></div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 text-[12px] text-stone-600">
            Playground: {data.playground.runs} runs · {data.playground.shares} shares · {data.playground.exports} exports
          </div>
        </section>

        <section className="paper p-4" aria-labelledby="quiz-h">
          <h2 id="quiz-h" className="label !text-ink">Quiz scores (first try)</h2>
          {quizRows.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-stone-600">No quizzes finished yet. Each lesson ends with a three-question quiz.</p>
          ) : (
            <table className="mt-2 w-full text-[12.5px]">
              <thead><tr className="text-left text-stone-600"><th className="py-1 font-semibold">Lesson</th><th className="py-1 text-right font-semibold">Best</th></tr></thead>
              <tbody>
                {quizRows.map((l) => {
                  const q = data.quiz[l.id];
                  return (
                    <tr key={l.id} className="border-t border-line">
                      <td className="py-1"><a className="text-ink hover:underline" href={lessonHref(l.id)}>{l.id}. {lessonById(l.id)?.title}</a></td>
                      <td className={`py-1 text-right font-mono font-bold ${q.best === q.total ? 'text-leaf-800' : 'text-stone-700'}`}>{q.best}/{q.total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="paper border-rose-300 p-4" aria-labelledby="reset-h">
        <h2 id="reset-h" className="label !text-ink">Reset</h2>
        <p className="mt-1 text-[12.5px] text-stone-700">Clears completed lessons, quiz scores, goals, predictions and XP on this device. Your saved playground circuit and theme stay.</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!confirming ? (
            <button type="button" className="ink-btn px-3 py-1.5 text-[12.5px] font-semibold" onClick={() => { setConfirming(true); setDone(false); }}>Reset progress…</button>
          ) : (
            <>
              <span className="text-[12.5px] font-semibold text-rose-700">This cannot be undone.</span>
              <button type="button" className="ink-btn border-rose-700 bg-rose-100 px-3 py-1.5 text-[12.5px] font-semibold text-rose-700" onClick={() => { reset(); setConfirming(false); setDone(true); }}>Yes, reset everything</button>
              <button type="button" className="ink-btn px-3 py-1.5 text-[12.5px]" onClick={() => setConfirming(false)}>Cancel</button>
            </>
          )}
          {done && <span className="text-[12.5px] text-leaf-800" role="status">Progress reset.</span>}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, sub, children }: { label: string; value: string; sub: string; children?: ReactNode }) {
  return (
    <div className="paper p-3.5">
      <div className="label">{label}</div>
      <div className="mt-0.5 text-[24px] font-extrabold text-ink">{value}</div>
      <div className="text-[11.5px] text-stone-600">{sub}</div>
      {children}
    </div>
  );
}
