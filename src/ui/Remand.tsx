import { useEffect, useRef, useState } from 'preact/hooks';
import { lawInfo, type Order } from '../content/orders';
import { ago, backAt, dayLabel, kanjiDate, type Remand, type State } from '../engine';
import { buzz, play } from '../platform/feel';
import { Btn, Seal, Sheet, Tate } from './bits';
import { Scene } from './Scene';
import { Thumb } from './Writ';

/** 縦書きで一目に収まる長さ。超えるときは横書きにして、全部読めるようにする */
const TATE_MAX = 48;

/** 初日に自分で書いた署名を、判の代わりに押す。 */
const Sign = ({ d }: { d: string }) => (
  <svg class="mysign" viewBox="0 0 300 130" role="img" aria-label="初日のあなたの署名">
    <path d={d} fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
);

/** 差戻審の令状。命じる者が、裁判所ではなく過去の自分になる。 */
export function RemandWrit(p: { s: State; r: Remand; order: Order; view: number; onAccept: () => void; onExtend: (days: number) => void; onLapse: () => void }) {
  const { s, r, order } = p;
  const [sheet, setSheet] = useState<'' | 'extend' | 'lapse'>('');
  const now = useRef(new Date());
  useEffect(() => {
    play('paper');
    const t = setTimeout(() => {
      play('gavel');
      buzz('medium');
    }, 380);
    return () => clearTimeout(t);
  }, []);
  const words = typeof r.src === 'number' ? (s.log.find((e) => e.n === r.src)?.note ?? '') : '';
  const long = words.length > TATE_MAX || words.trim().split('\n').length > 2;
  return (
    <main class="writ remand">
      <div class="window hang">
        <Scene bars={s.bars} view={p.view} />
        <article class="sheet-paper">
          <div class="tategaki">
            {long ? <h1 class="words">{words}</h1> : <Tate t={order.t} />}
            <div class={`signbox${s.sig ? ' signed' : ''}`}>
              <p class="sign">
                <span>{kanjiDate(new Date(r.at))}</span>
                <span>あなた{!s.sig && <Seal size={42} text="本人" />}</span>
              </p>
            </div>
            {s.sig && <Sign d={s.sig} />}
          </div>
          <dl class="form">
            <div>
              <dt>差戻審</dt>
              <dd>{ago(r.at, now.current)}のあなたより</dd>
            </div>
            <div>
              <dt>要領</dt>
              <dd>{order.how}</dd>
            </div>
            <div>
              <dt>自由</dt>
              <dd>{lawInfo[order.law].name}</dd>
            </div>
          </dl>
        </article>
      </div>
      <section class="verdict">
        <p class="self">
          <span class="ph">この命令を出したのは、あなたである。</span>
          <span class="ph">取り消せるのも、あなただけである。</span>
        </p>
        <Thumb onDone={p.onAccept} />
        <div class="pair">
          <Btn kind="line" id="extend" disabled={r.ext} onClick={() => setSheet('extend')} sub={r.ext ? '延期は一度だけ' : '一度だけ'}>
            延ばす
          </Btn>
          <Btn kind="line" id="lapse" onClick={() => setSheet('lapse')} sub="手放す">
            時効とする
          </Btn>
        </div>
      </section>
      {sheet === 'extend' && (
        <Sheet title="期日の延期" onClose={() => setSheet('')}>
          <p>延ばせるのは一度だけです。次に届いたら、従うか、時効とするかを決めます。</p>
          <div class="stack">
            {[
              [1, '明日'],
              [3, '三日後'],
              [7, '一週間後'],
            ].map(([d, l]) => (
              <Btn key={d} kind="line" onClick={() => p.onExtend(d as number)} sub={dayLabel(backAt(d as number, now.current).getTime())}>
                {l as string}
              </Btn>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'lapse' && (
        <Sheet title="時効" onClose={() => setSheet('')}>
          <p>もう要らない約束を、終わらせます。破ったことにはなりません。手放すことも、決定です。</p>
          <Btn id="lapse-yes" onClick={p.onLapse}>
            時効を宣言する
          </Btn>
        </Sheet>
      )}
    </main>
  );
}
