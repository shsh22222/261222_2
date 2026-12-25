import { useEffect, useState } from 'preact/hooks';
import { lawInfo, type Order } from '../content/orders';
import { GRADE_LABEL, theory } from '../content/theories';
import { dayLabel, LEGISLATE_AT, type Entry, type Felt, type State } from '../engine';
import { buzz, play } from '../platform/feel';
import { askNotify, canNotify, scheduleRaids } from '../platform/notify';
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

export function DoneView(p: { order: Order; entry: Entry; before: number[]; s: State; bent: number; released: boolean; view: number; onMore: () => void; onHome: () => void; onLegislate: () => void; onRelease: () => void }) {
  const [after, setAfter] = useState(false);
  const [felt, setFelt] = useState<Felt | null>(null);
  const [card, setCard] = useState(false);
  // 三連執行などで十件目をまたいでも、知らせを取りこぼさない
  const [news] = useState(() => p.entry.n >= LEGISLATE_AT && !p.s.custom.length && !p.s.told.includes('law'));
  const [raid, setRaid] = useState<'' | 'ask' | 'on' | 'no'>(() => (canNotify && !news && !p.s.raid.on && !p.s.told.includes('raid') ? 'ask' : ''));
  useEffect(() => {
    const now = [news && 'law', raid === 'ask' && 'raid'].filter((x) => typeof x === 'string');
    if (now.length) set((s) => ({ ...s, told: [...s.told, ...now] }));
  }, []);
  const allow = async () => {
    const ok = await askNotify();
    setRaid(ok ? 'on' : 'no');
    if (!ok) return;
    set((s) => ({ ...s, raid: { ...s.raid, on: true } }));
    void scheduleRaids(get());
  };
  const lapse = p.entry.end === 'lapse';
  const back = p.s.remands.find((r) => r.src === p.entry.n);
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
            <h1>{lapse ? '時効成立' : `前科${count}犯`}</h1>
            <p>
              {p.bent >= 0
                ? p.s.bars[p.bent] >= 3
                  ? `「${lawInfo[p.order.law].name}」の鉄格子が、折れました。`
                  : `「${lawInfo[p.order.law].name}」の鉄格子が、曲がりました。`
                : '記録に加えました。'}
            </p>
          </div>
          <Stamp slam>{lapse ? '時効' : '執行済'}</Stamp>
        </header>
        <h2>執行の理由</h2>
        <p class="why">{p.order.why}</p>
        <details>
          <summary>
            {th.name}
            <small>この理論の裏づけ：{GRADE_LABEL[th.grade]}</small>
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
        {back && <p class="news" id="sentback">この約束は、{dayLabel(back.due)}に、あなたの名の令状で戻ってきます。</p>}
        {news && (
          <div class="news">
            <p>十の命令を果たした者には、立法権が認められます。</p>
            <Btn kind="line" id="to-law" onClick={p.onLegislate}>
              自分の法をつくりに行く
            </Btn>
          </div>
        )}
        {raid && (
          <div class="news" aria-live="polite">
            <p>
              {raid === 'on'
                ? `許可を受理しました。${p.s.raid.from}時から${p.s.raid.to}時の間、一日${p.s.raid.per}回、予告なく届きます。設定でいつでも止められます。`
                : raid === 'no'
                  ? '通知が許可されていません。端末の設定から許可すると使えます。'
                  : '命令は、待っていても下りません。予告なく命令が届く「抜き打ち執行」を、裁判所に許しますか。'}
            </p>
            {raid === 'ask' && (
              <Btn kind="line" id="allow-raid" onClick={allow} sub={`一日${p.s.raid.per}回、${p.s.raid.from}時から${p.s.raid.to}時の間`}>
                抜き打ちを許す
              </Btn>
            )}
          </div>
        )}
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

