import { useCallback, useMemo, useState } from 'react';
import { bb84ExpectedQber, bb84Prepare, blochFromState, runBb84, summarizeBb84, type Bb84Row, seededRng } from '../engine';
import { Animator, BlochSphere, Button, LessonLayout, Readout, Segmented, Slider, type Chapter, type QuizQuestion, type TourStep, Panes } from '../components';
import { pct } from '../lib/format';

const THRESHOLD = 0.11;
const sym = (bit: 0 | 1, basis: 'Z' | 'X') => (basis === 'Z' ? (bit ? '|1⟩' : '|0⟩') : bit ? '|−⟩' : '|+⟩');

const quiz: QuizQuestion[] = [
  {
    prompt: 'Why do Alice and Bob throw away about half of the bits?',
    options: ['To make the key shorter', 'Those were measured in different bases, so Bob\'s result was random', 'Eve stole them', 'They were errors'],
    answer: 1,
    explanation: 'If Bob measures in the other basis his result is 50/50 and unrelated to Alice\'s bit. They publicly compare bases (not bits) and keep only matching ones.',
  },
  {
    prompt: 'Eve measures every qubit in a random basis and resends what she saw. What error rate do Alice and Bob find?',
    options: ['0%', 'About 25%', '50%', '100%'],
    answer: 1,
    explanation: 'Half the time Eve picks the wrong basis and disturbs the state; then Bob gets the wrong bit half the time: ½ × ½ = 25%.',
  },
  {
    prompt: 'What protects BB84 against eavesdropping?',
    options: ['Encryption of the qubits', 'Measuring an unknown state in the wrong basis disturbs it, and the state cannot be copied', 'The qubits travel faster than light', 'A secret password'],
    answer: 1,
    explanation: 'Eve cannot copy the qubits (no cloning) and cannot measure without risking disturbance. The disturbance shows up as errors in the sifted key.',
  },
];

function Bb84Animation() {
  const rows = useMemo(() => runBb84(10, 1, seededRng(42)), []);
  const per = 4; // frames per qubit: prepare, Eve, Bob, sift
  const frames = rows.length * per + 1;
  const chapters: Chapter[] = [
    { at: 0, label: 'Prepare', caption: 'Alice picks a random bit and basis and prepares a qubit: |0⟩/|1⟩ in Z, |+⟩/|−⟩ in X.' },
    { at: 1, label: 'Eve', caption: 'Eve measures in her own random basis. When she guesses wrong (red), the qubit she forwards is in the wrong basis.' },
    { at: 2, label: 'Bob', caption: 'Bob measures in his random basis. Rows where Bob and Alice used the same basis are kept; a kept row with a different bit is an error.' },
  ];
  const render = useCallback(
    (f: number) => {
      const k = Math.min(rows.length - 1, Math.floor(Math.max(0, f - 1) / per));
      const phase = f === 0 ? 0 : ((f - 1) % per) + 1;
      const r = rows[k];
      const vec = phase <= 1 ? blochFromState(bb84Prepare(r.aliceBit, r.aliceBasis)) : phase === 2 && r.eve ? blochFromState(bb84Prepare(r.eve.bit, r.eve.basis)) : blochFromState(bb84Prepare(r.bobBit, r.bobBasis));
      const visible = rows.slice(0, f === 0 ? 0 : k + (phase === per ? 1 : 0));
      const s = summarizeBb84(visible);
      return (
        <div className="grid items-start gap-4 sm:grid-cols-[minmax(0,170px)_1fr]">
          <div className="text-center">
            <BlochSphere vector={vec} size={170} animated={false} label={`Qubit ${k + 1}`} />
            <div className="font-mono text-[11px] text-stone-600">qubit {k + 1}: {['prepared', 'prepared by Alice', 'after Eve', 'after Bob', 'sifted'][phase]}</div>
          </div>
          <div>
            <RowsTable rows={visible} compact />
            <div className="mt-1 font-mono text-[11px] text-stone-600">kept {s.kept} · errors {s.errors} · QBER {s.kept ? pct(s.qber, 0) : '—'}</div>
          </div>
        </div>
      );
    },
    [rows],
  );
  return <Animator title="BB84 photon by photon" frameCount={frames} render={render} chapters={chapters} fps={2} />;
}

function RowsTable({ rows, compact = false }: { rows: Bb84Row[]; compact?: boolean }) {
  return (
    <div className={compact ? '' : 'max-h-[26vh] overflow-y-auto rounded-lg border border-line'}>
      <table className="w-full text-center font-mono text-[11px]" aria-label="BB84 qubits">
        <thead className="sticky top-0 bg-paper text-stone-500">
          <tr>
            <th className="px-1">#</th>
            <th className="px-1">Alice</th>
            <th className="px-1">Eve</th>
            <th className="px-1">Bob basis</th>
            <th className="px-1">Bob bit</th>
            <th className="px-1">Keep?</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.error ? 'bg-rose-50 text-rose-800' : r.kept ? 'text-emerald-800' : 'text-stone-400'}>
              <td>{i + 1}</td>
              <td>
                {r.aliceBit} {sym(r.aliceBit, r.aliceBasis)}
              </td>
              <td className={r.eve && r.eve.basis !== r.aliceBasis ? 'text-rose-700' : ''}>{r.eve ? `${r.eve.basis}→${r.eve.bit}` : '—'}</td>
              <td>{r.bobBasis}</td>
              <td>{r.bobBit}</td>
              <td>{r.kept ? (r.error ? '✗ error' : '✓') : 'drop'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Lesson12() {
  const [count, setCount] = useState(64);
  const [eve, setEve] = useState(false);
  const [intercept, setIntercept] = useState(1);
  const [rows, setRows] = useState<Bb84Row[]>([]);
  const [runs, setRuns] = useState<{ eve: boolean; n: number; qber: number }[]>([]);
  const s = summarizeBb84(rows);
  const verdict = rows.length === 0 ? '—' : s.qber > THRESHOLD ? 'ABORT: eavesdropper' : 'Key accepted';
  const key = rows.filter((r) => r.kept && !r.error).map((r) => r.aliceBit).join('');

  const run = (n: number, e: boolean, f: number, own = true) => {
    const r = runBb84(n, e ? f : 0);
    setRows(r);
    if (own) setRuns((p) => [...p, { eve: e, n, qber: summarizeBb84(r).qber }]);
  };
  const config = (n: number, e: boolean, f: number) => {
    setCount(n);
    setEve(e);
    setIntercept(f);
    run(n, e, f, false);
  };
  const tour: TourStep[] = [
    { title: 'Alice sends 16 qubits', body: 'Each qubit encodes a random bit in a random basis. Bob measures each in his own random basis.', run: () => config(16, false, 1) },
    { title: 'Sifting', body: 'They compare bases in public (never bits) and keep the rows that match (green). About half survive, with zero errors.', run: () => config(64, false, 1) },
    { title: 'Eve listens in', tag: 'problem' as const, body: 'Eve measures every qubit and resends it. Wherever she guessed the wrong basis she disturbed it: about 25% of the kept bits are now wrong.', run: () => config(256, true, 1) },
    { title: 'Catching her', tag: 'insight' as const, note: 'Real systems sacrifice a sample of the key to estimate the error rate, then shorten the rest with privacy amplification.', body: 'Alice and Bob reveal a sample of their kept bits. An error rate above about 11% means they abort and try again.', run: () => config(256, true, 1) },
  ];
  const goals = [
    { text: 'Run 64+ qubits without Eve and get a key with 0 errors.', done: runs.some((r) => !r.eve && r.n >= 64 && r.qber === 0) },
    { text: 'Turn Eve on (full intercept) with 256 qubits and catch her: QBER above 11%.', done: runs.some((r) => r.eve && r.n >= 256 && r.qber > THRESHOLD) },
  ];
  return (
    <LessonLayout
      id={12}
      formula={{ expr: 'QBER = errors / kept,   intercept–resend on a fraction f:  QBER ≈ f/4', caption: 'Wrong-basis measurement gives a 50/50 result: P(error) = ½ (Eve wrong basis) × ½ (Bob flips) = ¼.' }}
      misconception={{ myth: 'Quantum key distribution makes the message itself quantum and unbreakable.', fact: 'BB84 only creates a shared random key and detects tampering. The message is then encrypted classically (for example with a one-time pad) using that key.' }}
      metrics={[
        { label: 'Qubits sent', value: String(s.sent || count) },
        { label: 'Kept (sifted)', value: rows.length ? String(s.kept) : '—' },
        { label: 'QBER', value: rows.length ? pct(s.qber, 1) : '—', accent: true },
        { label: 'Theory', value: pct(bb84ExpectedQber(eve ? intercept : 0), 1) },
        { label: 'Verdict', value: verdict },
      ]}
      learn={['Encoding bits in two bases', 'Sifting keeps matching bases', 'Why Eve causes errors', 'The error threshold for aborting']}
      explanation={
        <p>
          BB84 lets Alice and Bob grow a shared secret key. Alice encodes random bits in randomly chosen bases (0/1 or +/−). Bob measures in random
          bases too. Afterwards they publicly compare only the bases and keep bits where they matched. An eavesdropper must measure to learn anything,
          and in the wrong basis she disturbs the qubit, so she leaves errors that Alice and Bob detect by comparing a sample of their key.
        </p>
      }
      tryThis={[
        'Run 64 qubits without Eve: about half are kept and none disagree.',
        'Turn Eve on and lower her intercept fraction. How small can it be before the 11% alarm stops ringing?',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<Bb84Animation />}
    >
      <Panes
        label="Experiment views"
        panes={[
          {
            label: 'Run the protocol',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Segmented label="Qubits" value={count} onChange={setCount} options={[16, 64, 256].map((n) => ({ value: n, label: `${n} qubits` }))} />
                  <Segmented label="Eavesdropper" value={eve ? 'on' : 'off'} onChange={(v) => setEve(v === 'on')} options={[{ value: 'off', label: 'No Eve' }, { value: 'on', label: '🕵 Eve listening' }]} />
                  <Button variant="primary" onClick={() => run(count, eve, intercept)}>Send qubits</Button>
                </div>
                {eve && <Slider label="Fraction of qubits Eve intercepts" value={intercept} min={0} max={1} step={0.05} onChange={setIntercept} format={(v) => pct(v, 0)} />}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Readout label="Kept" value={rows.length ? `${s.kept} of ${s.sent}` : '—'} />
                  <Readout label="Errors in kept bits" value={rows.length ? String(s.errors) : '—'} />
                  <Readout label="QBER (alarm > 11%)" value={rows.length ? pct(s.qber, 1) : '—'} />
                  <Readout label="Verdict" value={verdict} />
                </div>
                {rows.length > 0 && <RowsTable rows={rows} />}
              </div>
            ),
          },
          {
            label: 'Key & history',
            content: (
              <div className="space-y-3">
                <div>
                  <div className="label">Shared key (kept, error-free bits)</div>
                  <p className="break-all rounded-lg bg-[var(--chart-bg)] p-2 font-mono text-[12px] text-ink">{key || 'Run the protocol first.'}</p>
                </div>
                <table className="w-full max-w-md text-left text-[12px]" aria-label="Your runs">
                  <thead className="text-stone-500">
                    <tr>
                      <th>Run</th>
                      <th>Eve</th>
                      <th>Qubits</th>
                      <th>QBER</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.slice(-8).map((r, i) => (
                      <tr key={i}>
                        <td>{runs.length - Math.min(8, runs.length) + i + 1}</td>
                        <td>{r.eve ? 'yes' : 'no'}</td>
                        <td>{r.n}</td>
                        <td className={r.qber > THRESHOLD ? 'text-rose-700' : 'text-emerald-800'}>{pct(r.qber, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          },
        ]}
      />
    </LessonLayout>
  );
}
