import { useMemo, useState } from 'react';
import { identifyBellState, reducedDensity, runCircuit, runCircuitSteps, sample, superdenseCircuit, vonNeumannEntropy, basisLabel, probabilities } from '../engine';
import { AmplitudeBars, Button, CircuitEditor, CircuitMovie, Histogram, LessonLayout, PredictFirst, Readout, Segmented, type QuizQuestion, type TourStep } from '../components';
import { num } from '../lib/format';

type Bits = '00' | '01' | '10' | '11';
const MSGS: Bits[] = ['00', '01', '10', '11'];
const parse = (m: Bits): [0 | 1, 0 | 1] => [Number(m[0]) as 0 | 1, Number(m[1]) as 0 | 1];
const OP_NAME: Record<Bits, string> = { '00': 'I (nothing)', '01': 'X', '10': 'Z', '11': 'X then Z' };

const quiz: QuizQuestion[] = [
  {
    prompt: 'How many qubits does Alice physically send to Bob in superdense coding?',
    options: ['None', 'One', 'Two', 'Four'],
    answer: 1,
    explanation: 'She sends only her half of the Bell pair. Because Bob already holds the other half, that one qubit carries two classical bits.',
  },
  {
    prompt: 'Alice applies Z to her qubit of (|00⟩ + |11⟩)/√2. Which state do they now share?',
    options: ['(|00⟩ + |11⟩)/√2', '(|00⟩ − |11⟩)/√2', '(|01⟩ + |10⟩)/√2', '|00⟩'],
    answer: 1,
    explanation: 'Z puts a minus sign on the |1⟩ of Alice\'s qubit: |11⟩ → −|11⟩. That is the Bell state Φ−, which Bob decodes as 10.',
  },
  {
    prompt: 'An eavesdropper grabs Alice\'s qubit on the way. What can she learn from it alone?',
    options: ['Both bits', 'One bit', 'Nothing: her qubit alone is always 50/50 noise', 'The first bit only'],
    answer: 2,
    explanation: 'For every message, the qubit in transit has reduced state I/2 (entropy 1 bit, no information). The bits live only in the correlation with Bob\'s qubit.',
  },
];

export default function Lesson10() {
  const [msg, setMsg] = useState<Bits>('10');
  const [stage, setStage] = useState(4);
  const [counts, setCounts] = useState<number[] | null>(null);
  const [sent, setSent] = useState<Bits[]>([]);
  const [own, setOwn] = useState(false);
  const { ops, phases } = useMemo(() => superdenseCircuit(...parse(msg)), [msg]);
  const states = useMemo(() => runCircuitSteps(ops, 2), [ops]);
  const encEnd = phases[1].to;
  const stageEnds = [0, 2, encEnd, ops.length];
  const step = stageEnds[Math.min(stage, 3)];
  const shown = states[step];
  const afterEncoding = states[encEnd];
  const bell = identifyBellState(afterEncoding);
  const inTransit = reducedDensity(afterEncoding, [0], 2);
  const finalP = probabilities(states[ops.length]);
  const decoded = basisLabel(finalP.indexOf(Math.max(...finalP)), 2);

  function send() {
    setCounts(sample(runCircuit(ops, 2), 100));
    setStage(3);
    if (own) setSent((s) => (s.includes(msg) ? s : [...s, msg]));
  }
  const config = (m: Bits, st: number) => {
    setOwn(false);
    setMsg(m);
    setStage(st);
    setCounts(null);
  };
  const tour: TourStep[] = [
    { title: 'Share a Bell pair', body: 'Before any message exists, Alice (q0) and Bob (q1) share (|00⟩ + |11⟩)/√2. Bob keeps q1.', run: () => config('00', 1) },
    { title: 'Alice encodes 10', body: 'To send 10, Alice applies Z to her qubit only. The shared state becomes Φ− = (|00⟩ − |11⟩)/√2.', run: () => config('10', 2) },
    { title: 'Bob decodes', body: 'Bob receives q0 and runs CNOT then H: the four Bell states turn into |00⟩, |01⟩, |10⟩, |11⟩. He reads 10 with certainty.', run: () => config('10', 3) },
    { title: 'One qubit, two bits', tag: 'insight' as const, note: 'Two bits per qubit is the maximum (Holevo bound) and needs the pre-shared entanglement.', body: 'Each of the four operations I, X, Z, XZ makes a different Bell state, so one transmitted qubit carries two bits.', run: () => config('11', 3) },
  ];
  const goals = [
    { text: 'Send all four messages yourself and check Bob decodes each one.', done: MSGS.every((m) => sent.includes(m)) },
    { text: 'Find the message that turns the pair into Ψ− = (|01⟩ − |10⟩)/√2.', done: own && bell?.name === 'Ψ−' },
  ];
  return (
    <LessonLayout
      id={10}
      formula={{ expr: '(Z^{b₁} X^{b₂} ⊗ I) |Φ⁺⟩  →  CNOT, H  →  |b₁ b₂⟩', caption: 'I, X, Z and ZX map Φ⁺ to the four orthogonal Bell states, which Bob can tell apart perfectly.' }}
      misconception={{ myth: 'Superdense coding beats physics: two bits travel in one qubit for free.', fact: 'Bob\'s half of the Bell pair had to be delivered beforehand. Counting that qubit too, it is two qubits for two bits; the gain is that the entanglement can be shared in advance.' }}
      metrics={[
        { label: 'Message', value: msg },
        { label: 'Alice applies', value: OP_NAME[msg] },
        { label: 'Shared state', value: bell ? bell.name : '—' },
        { label: 'Info in q0 alone', value: `${num(1 - vonNeumannEntropy(inTransit), 2)} bit` },
        { label: 'Bob decodes', value: decoded, accent: true },
      ]}
      learn={['Bell pairs as a resource', 'Local operations select a Bell state', 'Bell measurement = CNOT + H', 'Two bits in one transmitted qubit']}
      explanation={
        <p>
          Alice wants to send Bob two classical bits but may send only one qubit. If they already share a Bell pair, she applies one of four operations (I,
          X, Z or both) to her half and sends it. The four results are the four Bell states, which are perfectly distinguishable, so Bob undoes the
          entanglement with CNOT and H and reads both bits. The qubit in transit, on its own, reveals nothing.
        </p>
      }
      tryThis={[
        'Predict which Bell state each message creates, then send it and check the decoded bits.',
        'Look at "Info in q0 alone": it stays 0 bits for every message. An eavesdropper on the channel learns nothing.',
      ]}
      quiz={quiz}
      tour={tour}
      goals={goals}
      animation={<CircuitMovie ops={ops} numQubits={2} title="Superdense coding in motion" phases={phases.map((p, i) => ({ ...p, caption: ['A Bell pair is shared: Alice holds q0, Bob q1.', `Alice applies ${OP_NAME[msg]} to q0 only.`, 'Bob runs CNOT and H and the message appears as a basis state.'][i] }))} />}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Message bits" value={msg} onChange={(m) => { setOwn(true); setMsg(m); setCounts(null); }} options={MSGS.map((m) => ({ value: m, label: `Send ${m}` }))} />
          <Segmented label="Show stage" value={stage} onChange={(s) => setStage(s)} options={[{ value: 1, label: 'Shared' }, { value: 2, label: 'Encoded' }, { value: 3, label: 'Decoded' }]} />
        </div>
        <CircuitEditor numQubits={2} ops={ops} activeStep={step} />
        <PredictFirst
          key={msg}
          question={`Which Bell state will Alice's ${OP_NAME[msg]} create?`}
          options={['Φ+', 'Φ−', 'Ψ+', 'Ψ−']}
          answer={['Φ+', 'Φ−', 'Ψ+', 'Ψ−'].indexOf(bell?.name ?? '')}
          onRun={() => { setOwn(true); setStage(2); }}
          runLabel="Show the encoded state"
        />
        <div className="grid gap-4 md:grid-cols-2">
          <AmplitudeBars state={shown} height={90} caption={['', 'Shared Bell pair.', `After Alice's ${OP_NAME[msg]}: ${bell?.name ?? ''} ${bell?.ket ?? ''}`, 'After Bob\'s CNOT and H.'][Math.min(stage, 3)]} />
          <div className="space-y-2">
            <Button variant="primary" onClick={send}>Send and decode (100 shots)</Button>
            {counts && <Histogram labels={['00', '01', '10', '11']} counts={counts} height={70} title="Bob's measurements" />}
            <div className="grid grid-cols-2 gap-2">
              <Readout label="Entropy of q0 in transit" value={`${num(vonNeumannEntropy(inTransit), 3)} bit`} />
              <Readout label="Sent so far" value={sent.length ? sent.join(', ') : '—'} />
            </div>
          </div>
        </div>
      </div>
    </LessonLayout>
  );
}
