import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Exec as Ex, Law, Order } from '../content/orders';
import { bodySteps, confessStep, deriveEnd, deriveSteps, partySteps, specials, type SpecialId, type Step } from '../content/special';
import type { TheoryId } from '../content/theories';
import { isDaylight, pick, type Ctx, type State } from '../engine';
import { buzz, play } from '../platform/feel';
import { sunTimes } from '../sky';
import { Btn, Choice } from './bits';
import { Exec, type Result } from './Exec';
import { reduced } from './Scene';

/** 特別刑も、終われば一件の前科として記録する。 */
const RECORD: Record<Exclude<SpecialId, 'triple'>, { law: Law; th: TheoryId; t: string; why: string }> = {
  derive: { law: 'iku', th: 'derive', t: '街中|引き回しの刑', why: '目的地のない道を最後まで歩いた。今日の地図は、あなたの足が描いたものである。' },
  phone: { law: 'kan', th: 'phone', t: 'スマホ|禁錮刑', why: '呼ばれても出なかった。注意は、呼ばれる側ではなく向ける側の持ち物である。' },
  breath: { law: 'kokoro', th: 'sigh', t: '深呼吸の刑', why: '五分間、吐くことを急がなかった。体は、その分だけ休む側へ傾いている。' },
  confess: { law: 'kokoro', th: 'write', t: '自白と裁断の刑', why: '紙は残っていない。書いたという事実だけが、あなたの側に残る。' },
  body: { law: 'karada', th: 'pmr', t: '全身解体の刑', why: '手から足まで、順に武装を解いた。力が入っていたことに、抜けてから気づく。' },
  party: { law: 'koe', th: 'play', t: '共犯の刑', why: '同じばかげたことに一緒に従った者は、共犯者と呼ばれる。友人とも呼ぶ。' },
};

export const recordOrder = (id: Exclude<SpecialId, 'triple'>): Order => ({ id: `sp-${id}`, how: '', x: { k: 'done' }, m: 10, at: 'hwor', c: 1, ...RECORD[id] });

export function SpecialList({ onStart }: { onStart: (id: SpecialId) => void }) {
  return (
    <main class="page">
      <h1>特別刑</h1>
      <p>長めに自由になりたい日のための刑です。終えると、前科として記録されます。</p>
      <ul class="menu">
        {specials.map((x) => (
          <li key={x.id}>
            <button type="button" id={`sp-${x.id}`} onClick={() => onStart(x.id)}>
              <b>{x.name}</b>
              <em>{x.min}</em>
              <span>{x.about}</span>
              <small>{x.when}</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}

const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

interface RunProps {
  id: SpecialId;
  s: State;
  ctx: Ctx;
  view: number;
  /** 一件を記録する。last が真なら執行済の画面へ進む。 */
  onEntry: (o: Order, r: Result, last: boolean) => void;
  onQuit: () => void;
}

const hm = (h: number) => `${Math.floor(h)}時${String(Math.floor((h % 1) * 60)).padStart(2, '0')}分`;

export function SpecialRun(p: RunProps) {
  if (p.id === 'phone') return <Phone {...p} />;
  if (p.id === 'triple') return <Triple {...p} />;
  if (p.id === 'party') return <Party {...p} />;
  if (p.id === 'derive') return <Derive {...p} />;
  const steps: Step[] =
    p.id === 'body'
      ? bodySteps
      : p.id === 'confess'
        ? [confessStep]
        : [{ t: '二度吸い、|長く吐け。|窓が|開くたびに。', how: '楽な姿勢で。苦しくなったら普通の呼吸に戻る。', x: { k: 'breath', kind: 'sigh', rounds: 28 } }];
  return <Series {...p} steps={steps} />;
}

function Series(p: RunProps & { steps: Step[] }) {
  const [i, setI] = useState(0);
  const st = p.steps[i];
  const end = () => p.onEntry(recordOrder(p.id as Exclude<SpecialId, 'triple'>), {}, true);
  return (
    <Exec
      key={i}
      t={st.t}
      how={st.how}
      x={st.x}
      bars={p.s.bars}
      view={p.view}
      head={p.steps.length > 1 && <p class="progress">{`${p.steps.length}のうち${i + 1}`}</p>}
      onDone={() => (i + 1 < p.steps.length ? setI(i + 1) : end())}
      onQuit={p.onQuit}
    />
  );
}

function Derive(p: RunProps) {
  const [ok, setOk] = useState(false);
  const steps = useMemo(() => [...shuffle(deriveSteps).slice(0, 6), deriveEnd], []);
  const light = isDaylight(p.ctx.now);
  const { rise, set } = sunTimes(p.ctx.now);
  if (ok) return <Series {...p} steps={steps} />;
  return (
    <main class="page entry">
      <h1>街中引き回しの刑</h1>
      {light ? (
        <>
          <p>六つの命令に従って歩き、七つ目の場所が終着地です。どこに着くかは、誰も知りません。</p>
          <ul class="oath">
            <li>明るく、人の気配がある道だけを歩く。</li>
            <li>車道、線路、私有地には入らない。</li>
            <li>画面は立ち止まって見る。</li>
            <li>日の入り（{hm(set)}ごろ）までに終える。</li>
          </ul>
          <Btn id="go" onClick={() => setOk(true)}>
            誓って、外に出る
          </Btn>
        </>
      ) : (
        <p>この刑は、日の出から日の入りまで（{hm(rise)}〜{hm(set)}ごろ）だけ執行します。いまは屋内の刑を選んでください。</p>
      )}
      <Btn kind="line" onClick={p.onQuit}>
        戻る
      </Btn>
    </main>
  );
}

function Phone(p: RunProps) {
  const [min, setMin] = useState(15);
  const [go, setGo] = useState(false);
  if (go) return <Series {...p} steps={[{ t: 'スマホを|伏せよ。', how: '画面を下にして置く。着信や緊急の連絡には、いつでも出てよい。', x: { k: 'face', sec: min * 60 } }]} />;
  return (
    <main class="page entry">
      <h1>スマホ禁錮刑</h1>
      <p>収監されるのは、スマホのほうです。伏せている間だけ時計が進み、持ち上げると止まります。</p>
      <h2>刑期</h2>
      <Choice
        row
        name="term"
        value={min}
        set={setMin}
        items={[5, 15, 25, 50].map((v) => ({ id: v, name: `${v}分` }))}
      />
      <Btn id="go" onClick={() => setGo(true)}>
        この刑期で収監する
      </Btn>
      <Btn kind="line" onClick={p.onQuit}>
        戻る
      </Btn>
    </main>
  );
}

function Triple(p: RunProps) {
  const list = useMemo(() => {
    const out: Order[] = [];
    for (const law of ['karada', 'kokoro', 'kimeru'] as const) {
      const only = { ...p.s, log: p.s.log.slice(-60), banned: [...p.s.banned] };
      const ctx = { ...p.ctx, mins: 3 };
      for (let k = 0; k < 60; k++) {
        const o = pick(only, ctx, Math.random, ['-']);
        if (o.law === law && o.id !== 'x00') {
          out.push(o);
          break;
        }
      }
    }
    return out;
  }, []);
  const [i, setI] = useState(0);
  const st = list[i];
  useEffect(() => {
    if (!list.length) p.onQuit();
  }, []);
  if (!st) return null;
  return (
    <Exec
      key={i}
      t={st.t}
      how={st.how}
      x={st.x}
      bars={p.s.bars}
      view={p.view}
      head={<p class="progress">{`三連のうち${i + 1}`}</p>}
      onDone={(r) => {
        const last = i + 1 >= list.length;
        p.onEntry(st, r, last);
        if (!last) setI(i + 1);
      }}
      onQuit={p.onQuit}
    />
  );
}

function Party(p: RunProps) {
  const [names, setNames] = useState<string[]>(['', '', '']);
  const [deck, setDeck] = useState<Step[]>([]);
  const [i, setI] = useState(-1);
  const [who, setWho] = useState('');
  const [spin, setSpin] = useState(false);
  const [open, setOpen] = useState(false);
  const last = useRef('');
  const list = names.map((n, k) => n.trim() || `${'一二三四五六七八'[k]}番`);

  const draw = (next: number) => {
    setOpen(false);
    setI(next);
    setSpin(true);
    // 同じ人が続けて選ばれないようにする
    const pool = list.filter((n) => n !== last.current);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    last.current = chosen;
    let k = 0;
    const total = reduced() ? 1 : 16;
    const step = () => {
      k += 1;
      if (k >= total) {
        setWho(chosen);
        setSpin(false);
        play('gavel');
        buzz('heavy');
        return;
      }
      setWho(list[k % list.length]);
      play('tap');
      setTimeout(step, 50 + k * k * 1.3);
    };
    step();
  };

  if (i < 0)
    return (
      <main class="page entry">
        <h1>共犯の刑</h1>
        <p>一台を囲んで座ってください。選ばれた者が前に出て、命令に従います。</p>
        <h2>共犯者</h2>
        <div class="names">
          {names.map((n, k) => (
            <input
              key={k}
              id={`name-${k}`}
              value={n}
              maxLength={8}
              placeholder={`${'一二三四五六七八'[k]}番`}
              aria-label={`${k + 1}人目の名前`}
              onInput={(e) => setNames(names.map((v, j) => (j === k ? e.currentTarget.value : v)))}
            />
          ))}
        </div>
        <div class="pair">
          <Btn kind="line" disabled={names.length <= 2} onClick={() => setNames(names.slice(0, -1))}>
            一人減らす
          </Btn>
          <Btn kind="line" disabled={names.length >= 8} onClick={() => setNames([...names, ''])}>
            一人増やす
          </Btn>
        </div>
        <p class="tip">名前は保存されません。嫌なことは断ってよい、が全員の約束です。</p>
        <Btn
          id="go"
          onClick={() => {
            setDeck(shuffle(partySteps));
            draw(0);
          }}
        >
          開廷する
        </Btn>
        <Btn kind="line" onClick={p.onQuit}>
          戻る
        </Btn>
      </main>
    );

  const end = () => p.onEntry(recordOrder('party'), {}, true);
  if (!open)
    return (
      <main class="page entry roulette">
        <p>第{i + 1}号事件</p>
        <h1 class={spin ? 'spin' : ''} aria-live="polite">
          {who}
        </h1>
        <p>{spin ? '抽選中' : '前へ。'}</p>
        <Btn id="go" disabled={spin} onClick={() => setOpen(true)}>
          命令を開く
        </Btn>
        <Btn kind="line" disabled={spin} onClick={() => (i > 0 ? end() : p.onQuit())}>
          閉廷する
        </Btn>
      </main>
    );
  const st = deck[i % deck.length];
  const fill = (t: string) => t.replaceAll('{who}', who);
  return (
    <Exec
      key={i}
      t={fill(st.t)}
      how={fill(st.how)}
      x={st.x as Ex}
      bars={p.s.bars}
      view={p.view}
      head={<p class="progress">第{i + 1}号事件</p>}
      onDone={() => draw(i + 1)}
      onQuit={() => draw(i + 1)}
      quit="この命令は飛ばす"
    />
  );
}
