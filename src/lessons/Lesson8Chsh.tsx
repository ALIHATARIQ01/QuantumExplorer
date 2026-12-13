import { useCallback, useMemo, useState } from 'react';
import {
  BELL_PAIR,
  bestClassicalChsh,
  type ChshAngles,
  chshValueDensity,
  classicalChshWinRate,
  correlation,
  correlationDensity,
  OPTIMAL_CHSH,
  playChshRoundWerner,
  wernerState,
} from '../engine';
import { Animator, Button, LessonLayout, Readout, Segmented, Slider, type Chapter, type QuizQuestion, type TourStep, Panes } from '../components';
import { num, pct } from '../lib/format';

const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;
const rad = (d: number) => (d * Math.PI) / 180;

const PRESETS: { name: string; g: ChshAngles }[] = [
  { name: 'Optimal (0°, 90°, 45°, −45°)', g: OPTIMAL_CHSH },
  { name: 'All aligned (0°)', g: { a0: 0, a1: 0, b0: 0, b1: 0 } },
  { name: 'Alice 0°/90°, Bob 0°/90°', g: { a0: 0, a1: Math.PI / 2, b0: 0, b1: Math.PI / 2 } },
];

const quiz: QuizQuestion[] = [
  {
    prompt: 'What is the best win rate any classical strategy (even with shared randomness) can reach in the CHSH game?',
    options: ['50%', '75%', '85.4%', '100%'],
    answer: 1,
    explanation: 'Every deterministic strategy loses at least one of the four question pairs, so the best is 3/4. Shared randomness only mixes deterministic strategies, which cannot beat the best one.',
  },
  {
    prompt: 'Alice measures at angle a and Bob at angle b on the Bell pair (|00⟩ + |11⟩)/√2. What is their correlation E(a, b)?',
    options: ['Always 1', 'cos(a − b)', 'sin(a + b)', '0'],
    answer: 1,
    explanation: 'For this Bell pair E = cos(a − b): the closer their measurement directions, the more often they agree. The CHSH angles exploit this cosine.',
  },
  {
    prompt: 'Why does winning 85% not let Alice signal to Bob?',
    options: ['It does let her signal', 'Bob\'s own outcomes are 50/50 whatever Alice measures; only their joint results are correlated', 'The game is too slow', 'Bob never measures'],
    answer: 1,
    explanation: 'Each player alone sees fair coin flips. The advantage only appears when the referee compares both answers.',
  },
];

function ChshAnimation() {
  const N = 80;
  const bell = useMemo(() => BELL_PAIR(), []);
  const frames = useMemo(
    () =>
      Array.from({ length: N + 1 }, (_, k) => {
        const t = (k / N) * 2; // scale the optimal angle pattern from 0 to twice optimal
        const g = { a0: 0, a1: (t * Math.PI) / 2, b0: (t * Math.PI) / 4, b1: (-t * Math.PI) / 4 };
        const E = [correlation(bell, g.a0, g.b0), correlation(bell, g.a0, g.b1), correlation(bell, g.a1, g.b0), correlation(bell, g.a1, g.b1)];
        return { t, g, E, S: E[0] + E[1] + E[2] - E[3] };
      }),
    [bell],
  );
  const chapters: Chapter[] = [
    { at: 0, label: 'All aligned', caption: 'With every angle at 0°, the pair always agrees: S = 1 + 1 + 1 − 1 = 2, exactly the classical limit.' },
    { at: N / 2, label: 'Optimal spread', caption: 'Spread the angles to 0°/90° for Alice and ±45° for Bob: S reaches 2√2 ≈ 2.83, beyond any classical model.' },
    { at: N / 2 + 10, label: 'Too far', caption: 'Spread them further and S falls again. Only the cosine correlations of entanglement can pass 2.' },
  ];
  const W = 280;
  const H = 110;
  const y = (s: number) => H / 2 - (s / 3) * (H / 2 - 6);
  const render = useCallback(
    (i: number) => {
      const f = frames[i];
      const path = frames.slice(0, i + 1).map((g, k) => `${k ? 'L' : 'M'}${(g.t / 2) * W},${y(g.S)}`).join('');
      return (
        <div className="grid gap-4 sm:grid-cols-[1fr_minmax(0,220px)]">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`CHSH value S = ${num(f.S, 2)}`}>
            <rect width={W} height={H} fill="var(--chart-bg)" />
            <rect x={0} y={y(2)} width={W} height={y(-2) - y(2)} fill="var(--color-stone-200)" opacity={0.5} />
            <line x1={0} x2={W} y1={y(2 * Math.SQRT2)} y2={y(2 * Math.SQRT2)} stroke="var(--q1)" strokeDasharray="4 3" />
            <text x={4} y={y(2) - 3} fontSize={9} fill="var(--svg-muted)">classical limit 2</text>
            <text x={4} y={y(2 * Math.SQRT2) - 3} fontSize={9} fill="var(--q1)">2√2</text>
            <path d={path} fill="none" stroke="var(--q2)" strokeWidth={2.5} />
          </svg>
          <div className="space-y-1 font-mono text-[12px]">
            <div>a₁ = {deg(f.g.a1)}, b₀ = {deg(f.g.b0)}, b₁ = {deg(f.g.b1)}</div>
            {['E(a₀,b₀)', 'E(a₀,b₁)', 'E(a₁,b₀)', '−E(a₁,b₁)'].map((l, k) => (
              <div key={l}>
                {l} = {num(k === 3 ? -f.E[3] : f.E[k], 2)}
              </div>
            ))}
            <div className={`font-bold ${f.S > 2 + 1e-9 ? 'text-emerald-800' : 'text-stone-700'}`}>S = {num(f.S, 3)}</div>
          </div>
        </div>
      );
    },
    [frames],
  );
  return <Animator title="Bell inequality in motion" frameCount={frames.length} render={render} chapters={chapters} fps={16} />;
}

export default function Lesson8() {
  const [g, setG] = useState<ChshAngles>(OPTIMAL_CHSH);
  const [v, setV] = useState(1);
  const [rounds, setRounds] = useState({ played: 0, won: 0, last: [] as { x: number; y: number; a: number; b: number; win: boolean }[] });
  const [fa, setFa] = useState<[0 | 1, 0 | 1]>([0, 0]);
  const [fb, setFb] = useState<[0 | 1, 0 | 1]>([0, 0]);
  const [own, setOwn] = useState(false);

  const rho = useMemo(() => wernerState(v), [v]);
  const E = [correlationDensity(rho, g.a0, g.b0), correlationDensity(rho, g.a0, g.b1), correlationDensity(rho, g.a1, g.b0), correlationDensity(rho, g.a1, g.b1)];
  const S = chshValueDensity(rho, g);
  const winP = 0.5 + S / 8;
  const classical = classicalChshWinRate(fa, fb);

  function play(k: number) {
    let won = 0;
    const last: typeof rounds.last = [];
    for (let i = 0; i < k; i++) {
      const r = playChshRoundWerner(v, g);
      if (r.win) won++;
      if (i < 8) last.push(r);
    }
    setRounds((p) => ({ played: p.played + k, won: p.won + won, last }));
  }
  const config = (ng: ChshAngles, nv: number) => {
    setOwn(false);
    setG(ng);
    setV(nv);
    setRounds({ played: 0, won: 0, last: [] });
  };
  const tour: TourStep[] = [
    { title: 'The game', body: 'A referee sends Alice a random bit x and Bob a random bit y. They answer a and b without talking. They win if a ⊕ b = x·y: answers must match, except when both got 1.', run: () => config(PRESETS[1].g, 1) },
    { title: 'Aligned angles: 75%', body: 'If both always measure at 0°, they always agree, so they win 3 of the 4 question pairs: S = 2, the same as the best classical plan.', run: () => config(PRESETS[1].g, 1) },
    { title: 'Optimal angles: 85%', body: 'Alice uses 0° or 90°, Bob 45° or −45°. Each correlation is cos(45°) ≈ 0.71 in the right direction: S = 2√2 and they win cos²(22.5°) ≈ 85.4%.', run: () => config(OPTIMAL_CHSH, 1) },
    { title: 'Noise kills the advantage', tag: 'problem' as const, note: 'Real Bell tests need very clean entanglement: visibility above 70.7%.', body: 'Mix the Bell pair with noise (visibility 0.65). S drops below 2 and the quantum strategy is no better than a classical one.', run: () => config(OPTIMAL_CHSH, 0.65) },
  ];
  const goals = [
    { text: 'Choose your own angles (not the preset) that give S > 2.6.', done: own && S > 2.6 && JSON.stringify(g) !== JSON.stringify(OPTIMAL_CHSH) },
    { text: 'Play at least 500 rounds with a win rate above 80%.', done: own && rounds.played >= 500 && rounds.won / rounds.played > 0.8 },
    { text: 'Find a classical strategy (right panel) that wins 75%.', done: classical === 0.75 && (fa[0] + fa[1] + fb[0] + fb[1] > 0 || own) },
  ];
  const setAngle = (k: keyof ChshAngles) => (d: number) => {
    setOwn(true);
    setG((p) => ({ ...p, [k]: rad(d) }));
  };
  return (
    <LessonLayout
      id={8}
      formula={{ expr: 'S = E(a₀,b₀) + E(a₀,b₁) + E(a₁,b₀) − E(a₁,b₁),  |S| ≤ 2 classically', caption: 'Quantum: S up to 2√2 ≈ 2.83. Win rate = ½ + S/8: 75% classical, 85.4% quantum.' }}
      misconception={{ myth: 'Entangled particles just carry hidden instructions decided when they were created.', fact: 'Any such hidden-instruction model obeys |S| ≤ 2. Real experiments measure S ≈ 2.8, so no local hidden instructions can explain entanglement.' }}
      metrics={[
        { label: 'Visibility', value: num(v, 2) },
        { label: 'S', value: num(S, 3), accent: true },
        { label: 'Classical limit', value: '2' },
        { label: 'Win (theory)', value: pct(winP, 1) },
        { label: 'Win (played)', value: rounds.played ? pct(rounds.won / rounds.played, 1) : '—' },
      ]}
      learn={['The CHSH game rules', 'Why classical play caps at 75%', 'Measuring at angles: E = cos(a − b)', 'Noise and the 1/√2 threshold']}
      explanation={
        <p>
          Alice and Bob each get a random question bit and must answer without communicating. They win if their answers agree, except when both
          questions are 1, when they must disagree. No classical plan wins more than 75% of the time. If they share an entangled pair and measure it at
          cleverly chosen angles, the engine's correlations are cosines of the angle differences, and they win about 85%. This is a Bell inequality
          violation.
        </p>
      }
      tryThis={[
        'Start from "All aligned" and slowly move Bob\'s b₀ toward 45° and b₁ toward −45° while Alice uses 0° and 90°. Watch S cross 2.',
        'Lower the visibility until S drops to 2. The threshold is 1/√2 ≈ 0.707.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<ChshAnimation />}
    >
      <Panes
        label="Experiment views"
        panes={[
          {
            label: 'Angles & S',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS.map((p) => (
                    <Button key={p.name} className="!py-1 text-xs" onClick={() => { setOwn(false); setG(p.g); }}>
                      {p.name}
                    </Button>
                  ))}
                </div>
                <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                  <Slider label="Alice a₀ (x = 0)" value={Math.round((g.a0 * 180) / Math.PI)} min={-180} max={180} step={1} onChange={setAngle('a0')} format={(d) => `${d}°`} />
                  <Slider label="Bob b₀ (y = 0)" value={Math.round((g.b0 * 180) / Math.PI)} min={-180} max={180} step={1} onChange={setAngle('b0')} format={(d) => `${d}°`} />
                  <Slider label="Alice a₁ (x = 1)" value={Math.round((g.a1 * 180) / Math.PI)} min={-180} max={180} step={1} onChange={setAngle('a1')} format={(d) => `${d}°`} />
                  <Slider label="Bob b₁ (y = 1)" value={Math.round((g.b1 * 180) / Math.PI)} min={-180} max={180} step={1} onChange={setAngle('b1')} format={(d) => `${d}°`} />
                </div>
                <Slider label="Source visibility v (1 = perfect Bell pair, 0 = pure noise)" value={v} min={0} max={1} step={0.01} onChange={(x) => { setOwn(true); setV(x); }} format={(x) => x.toFixed(2)} />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {['E(a₀,b₀)', 'E(a₀,b₁)', 'E(a₁,b₀)', 'E(a₁,b₁)'].map((l, k) => (
                    <Readout key={l} label={l} value={num(E[k], 3)} />
                  ))}
                  <Readout label="S" value={`${num(S, 3)} ${S > 2 + 1e-9 ? '> 2 ✓' : '≤ 2'}`} />
                </div>
              </div>
            ),
          },
          {
            label: 'Play rounds',
            content: (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => { setOwn(true); play(10); }}>Play 10 rounds</Button>
                  <Button variant="primary" onClick={() => { setOwn(true); play(500); }}>Play 500 rounds</Button>
                  <Button variant="ghost" onClick={() => setRounds({ played: 0, won: 0, last: [] })}>Reset score</Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Readout label="Rounds" value={String(rounds.played)} />
                  <Readout label="Won" value={rounds.played ? `${rounds.won} (${pct(rounds.won / rounds.played, 1)})` : '—'} />
                  <Readout label="Expected" value={pct(winP, 1)} />
                </div>
                <table className="w-full max-w-md text-center font-mono text-[12px]" aria-label="Last rounds">
                  <thead className="text-stone-500">
                    <tr>
                      <th>x</th>
                      <th>y</th>
                      <th>a</th>
                      <th>b</th>
                      <th>a⊕b = x·y?</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rounds.last.map((r, i) => (
                      <tr key={i} className={r.win ? 'text-emerald-800' : 'text-rose-700'}>
                        <td>{r.x}</td>
                        <td>{r.y}</td>
                        <td>{r.a}</td>
                        <td>{r.b}</td>
                        <td>{r.win ? 'win' : 'lose'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-[11px] text-stone-500">Each round the engine rotates both qubits to the chosen angles, measures Alice's qubit (the pair collapses), then Bob's.</p>
              </div>
            ),
          },
          {
            label: 'Classical strategy',
            content: (
              <div className="space-y-3">
                <p className="text-sm text-stone-600">Pick fixed answers for each question. Every one of the 16 strategies loses at least one of the 4 question pairs.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['Alice', 'Bob'] as const).map((who) => {
                    const f = who === 'Alice' ? fa : fb;
                    const setF = who === 'Alice' ? setFa : setFb;
                    return (
                      <div key={who} className="space-y-1">
                        {[0, 1].map((q) => (
                          <div key={q} className="flex items-center gap-2 text-sm">
                            <span className="w-28">{who} gets {q} →</span>
                            <Segmented label={`${who} answer to ${q}`} value={f[q]} onChange={(val) => setF((p) => (q === 0 ? [val, p[1]] : [p[0], val]) as [0 | 1, 0 | 1])} options={[{ value: 0 as 0 | 1, label: '0' }, { value: 1 as 0 | 1, label: '1' }]} />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Readout label="This strategy wins" value={pct(classical, 0)} />
                  <Readout label="Best of all 16" value={pct(bestClassicalChsh(), 0)} />
                </div>
              </div>
            ),
          },
        ]}
      />
    </LessonLayout>
  );
}
