import { useEffect, useState } from 'preact/hooks';
import { lawInfo, type Order } from '../content/orders';
import { GRADE_LABEL, theory } from '../content/theories';
import { LEGISLATE_AT, type Entry, type Felt, type State } from '../engine';
import { buzz, play } from '../platform/feel';
import { get, set } from '../store';
import { Btn, Stamp } from './bits';
import { CardSheet } from './Card';
import { Scene } from './Scene';

const FEEL: { v: Felt; l: string; r: string }[] = [
  { v: 1, l: '軽くなった', r: '記録しました。この種の命令を増やします。' },
  { v: 0, l: '変わらない', r: '記録しました。効かない日もあります。' },
  { v: -1, l: '重くなった', r: '記録しました。この種の命令を減らします。' },
];

export function rate(n: number, felt: Felt) {
  set((s) => ({ ...s, log: s.log.map((e) => (e.n === n ? { ...e, felt } : e)) }));
}

export function DoneView(p: { order: Order; entry: Entry; before: number[]; s: State; bent: number; released: boolean; view: number; onMore: () => void; onHome: () => void; onRelease: () => void }) {
  const [after, setAfter] = useState(false);
  const [felt, setFelt] = useState<Felt | null>(null);
  const [card, setCard] = useState(false);
  const th = theory(p.order.th);
  useEffect(() => {
    play('stamp');
    buzz('heavy');
    const t = setTimeout(() => {
      setAfter(true);
      if (p.bent >= 0) {
        play('bend');
        buzz('medium');
      }
    }, 750);
    return () => clearTimeout(t);
  }, []);
  const count = p.entry.n;
  return (
    <main class="done">
      <div class="window">
        <Scene bars={after ? p.s.bars : p.before} view={p.view} />
      </div>
      <div class="sill" />
      <section class="paper">
        <header>
          <div>
            <h1>前科{count}犯</h1>
            <p>
              {p.bent >= 0
                ? p.s.bars[p.bent] >= 3
                  ? `「${lawInfo[p.order.law].name}」の鉄格子が、折れました。`
                  : `「${lawInfo[p.order.law].name}」の鉄格子が、曲がりました。`
                : '記録に加えました。'}
            </p>
          </div>
          <Stamp slam>執行済</Stamp>
        </header>
        <h2>執行の理由</h2>
        <p class="why">{p.order.why}</p>
        <details>
          <summary>
            {th.name}
            <small>{GRADE_LABEL[th.grade]}</small>
          </summary>
          <p>{th.sum}</p>
          <p class="ref">{th.ref}</p>
        </details>
        <h2 id="feel">執行前と比べて</h2>
        <div class="feel" role="group" aria-labelledby="feel">
          {FEEL.map((f) => (
            <button
              type="button"
              key={f.v}
              aria-pressed={felt === f.v}
              onClick={() => {
                setFelt(f.v);
                rate(count, f.v);
                buzz('light');
                play('tap');
              }}
            >
              {f.l}
            </button>
          ))}
        </div>
        <p class="tip" aria-live="polite">
          {felt === null ? '答えると、あなたに効く命令が増えていきます。' : FEEL.find((f) => f.v === felt)!.r}
        </p>
        {count === LEGISLATE_AT && <p class="news">十の命令を果たした者には、立法権が認められます。「六法」の頁で、自分の法をつくれます。</p>}
        {p.released ? (
          <Btn id="release" onClick={p.onRelease}>
            出所する
          </Btn>
        ) : (
          <Btn id="more" onClick={p.onMore}>
            次の命令を受ける
          </Btn>
        )}
        <div class="pair">
          <Btn kind="line" onClick={() => setCard(true)}>
            令状を見せる
          </Btn>
          <Btn kind="line" id="home" onClick={p.onHome}>
            窓に戻る
          </Btn>
        </div>
      </section>
      {card && <CardSheet kind="writ" text={p.order.t} entry={get().log.find((e) => e.n === count) ?? p.entry} onClose={() => setCard(false)} />}
    </main>
  );
}

export function ReleaseView({ s, view, onNext }: { s: State; view: number; onNext: () => void }) {
  const [card, setCard] = useState(false);
  useEffect(() => {
    play('free');
    buzz('heavy');
  }, []);
  const n = s.releases.length + 1;
  return (
    <main class="release">
      <div class="window">
        <Scene view={view} />
      </div>
      <section class="paper">
        <h1>満期出所</h1>
        <p>六つの自由の鉄格子が、すべて折れました。{s.log.length}の命令に従って、この景色はあなたのものになりました。</p>
        <p class="tip">外に出ても、自由の刑は続きます。次の窓には、別の景色が用意されています。</p>
        <Btn id="next" onClick={onNext}>
          次の窓へ
        </Btn>
        <Btn kind="line" onClick={() => setCard(true)}>
          出所証明書を見せる
        </Btn>
      </section>
      {card && <CardSheet kind="release" n={n} count={s.log.length} sig={s.sig} at={Date.now()} onClose={() => setCard(false)} />}
    </main>
  );
}

