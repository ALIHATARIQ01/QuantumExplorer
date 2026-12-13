import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { LESSONS } from '../lessons/meta';
import { useProgress } from '../lib/progress';
import { lessonHref } from '../lib/router';
import { BlochSphere } from '../components';
import { anglesFromVector, blochFromState, formatComplex, probabilities, stateFromAngles } from '../engine';
import { pct } from '../lib/format';

const OUTCOMES = [
  { title: 'Basics', text: 'Qubits on the Bloch sphere, gates as rotations, global vs relative phase, interference and measurement.' },
  { title: 'Multi-qubit', text: 'Tensor products, entanglement, the CHSH game that beats classical physics, and your own circuits.' },
  { title: 'Protocols & algorithms', text: 'Superdense coding, teleportation, BB84 with an eavesdropper, Deutsch–Jozsa, Grover and the QFT.' },
  { title: 'Real world', text: 'Noise on whole circuits, 3-qubit error correction, and VQE finding the ground energy of H₂.' },
];

const HOW = [
  { n: '01', title: 'Watch', text: 'Press Play and a guided tour drives the experiment step by step.' },
  { n: '02', title: 'Play', text: 'Take over the controls. Every change is re-simulated instantly.' },
  { n: '03', title: 'Prove it', text: 'Hit live goals checked by the simulator, then pass the quiz.' },
];

const pad = (n: number) => String(n).padStart(2, '0');

/** Hero: a live, draggable qubit with its amplitudes and odds, straight from the engine. */
function HeroQubit() {
  const [angles, setAngles] = useState({ theta: Math.PI / 3, phi: Math.PI / 4 });
  const state = useMemo(() => stateFromAngles(angles.theta, angles.phi), [angles]);
  const [p0, p1] = probabilities(state);
  return (
    <div className="mx-auto w-full max-w-[340px] rounded-3xl border border-line bg-paper p-4 shadow-sm">
      <div className="flex items-center justify-between font-mono text-[11px] font-semibold uppercase tracking-widest text-stone-500">
        <span>Live qubit</span>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Drag me</span>
      </div>
      <BlochSphere vector={blochFromState(state)} size={300} onDrag={(v) => setAngles(anglesFromVector(v))} label="Draggable example qubit" />
      <div className="text-center font-mono text-sm text-leaf-800">
        ({formatComplex(state[0], 2)})|0⟩ + ({formatComplex(state[1], 2)})|1⟩
      </div>
      <div className="mt-2 flex h-3 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-leaf-400 transition-all" style={{ width: `${p0 * 100}%` }} />
        <div className="bg-orange-400 transition-all" style={{ width: `${p1 * 100}%` }} />
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-stone-500" aria-live="polite">
        <span>P(0) {pct(p0, 0)}</span>
        <span>P(1) {pct(p1, 0)}</span>
      </div>
    </div>
  );
}

export function Landing() {
  const { completed } = useProgress();
  const nextLesson = LESSONS.find((l) => !completed.has(l.id)) ?? LESSONS[0];
  const started = completed.size > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-16">
      <section className="grid items-center gap-10 md:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-leaf-600">Interactive course · 18 lessons · 4 challenges · free</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-stone-900 sm:text-5xl">Learn quantum computing by playing with it.</h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-stone-600">
            Short lessons, each built around one live experiment you can drive. Every sphere, bar and histogram is computed by a real
            quantum simulator running in your browser. Try the qubit on the right: drag it.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={lessonHref(nextLesson.id)} className="rounded-xl bg-leaf-400 px-5 py-3 font-semibold text-white shadow-sm ">
              {started ? `Continue: ${nextLesson.title}` : 'Start lesson 1'} →
            </a>
            <a href="#lessons" onClick={(e) => { e.preventDefault(); document.getElementById('lessons')?.scrollIntoView({ behavior: 'smooth' }); }} className="rounded-xl border border-stone-300 bg-paper px-5 py-3 font-semibold text-stone-700 hover:border-ink">
              Browse lessons
            </a>
            <a href="#/playground" className="rounded-xl border border-stone-300 bg-paper px-5 py-3 font-semibold text-stone-700 hover:border-ink">
              Open the Playground
            </a>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-stone-200">
              <div className="h-full bg-leaf-400 transition-all" style={{ width: `${(completed.size / LESSONS.length) * 100}%` }} />
            </div>
            <span className="font-mono text-xs uppercase tracking-widest text-stone-500">
              {completed.size}/{LESSONS.length} · saved on this device
            </span>
          </div>
        </div>
        <HeroQubit />
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className="font-mono text-xs font-semibold uppercase tracking-widest text-stone-500">
          How every lesson works
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {HOW.map((h, i) => (
            <motion.div key={h.n} initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="rounded-2xl border border-line bg-paper p-5">
              <div className="font-mono text-sm font-semibold text-leaf-600">{h.n}</div>
              <h3 className="mt-1 text-lg font-semibold text-stone-900">{h.title}</h3>
              <p className="mt-1 text-sm text-stone-600">{h.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section aria-labelledby="learn-heading">
        <h2 id="learn-heading" className="text-2xl font-bold text-stone-900">
          What you will learn
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {OUTCOMES.map((o) => (
            <div key={o.title} className="rounded-2xl border border-line bg-paper p-5">
              <h3 className="font-semibold text-stone-900">{o.title}</h3>
              <p className="mt-2 text-sm text-stone-600">{o.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="lessons" aria-labelledby="lessons-heading" className="scroll-mt-20">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="lessons-heading" className="text-2xl font-bold text-stone-900">
            Lessons
          </h2>
          <span className="font-mono text-xs uppercase tracking-widest text-stone-500">No sign-in · progress saved on this device</span>
        </div>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {LESSONS.map((l, i) => {
            const done = completed.has(l.id);
            const isNext = l.id === nextLesson.id && !done;
            return (
              <motion.li key={l.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: (i % 3) * 0.06 }}>
                <a
                  href={lessonHref(l.id)}
                  className={`group flex h-full flex-col rounded-2xl border bg-paper p-5 transition-all hover:-transtone-y-1 hover:shadow-md ${
                    done ? 'border-emerald-300' : isNext ? 'border-line ring-2 ring-leaf-200' : 'border-line hover:border-ink'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-2xl font-semibold text-stone-300 group-hover:text-leaf-600">{pad(l.id)}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest ${
                        done ? 'bg-emerald-100 text-emerald-800' : isNext ? 'bg-leaf-200 text-leaf-800 border-[1.5px] border-leaf-800' : 'bg-stone-100 text-stone-500'
                      }`}
                    >
                      {done ? '✓ Done' : isNext ? 'Up next' : 'Lesson'}
                    </span>
                  </div>
                  <h3 className="mt-3 flex items-center gap-2 font-semibold text-stone-900 group-hover:text-leaf-800">
                    <span className="text-leaf-600" aria-hidden="true">{l.icon}</span>
                    {l.title}
                  </h3>
                  <p className="mt-1 flex-1 text-sm text-stone-600">{l.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {l.tags.map((t) => (
                      <span key={t} className="rounded-full border border-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-stone-500">
                        {t}
                      </span>
                    ))}
                  </div>
                </a>
              </motion.li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
