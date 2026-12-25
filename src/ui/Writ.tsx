import { useEffect, useRef, useState } from 'preact/hooks';
import { lawInfo, plain, type Order } from '../content/orders';
import { findOrder, appealsOf, autoConfirmOf, caseNo, kanjiDate, roughly, type State } from '../engine';
import { buzz, play } from '../platform/feel';
import { Btn, Seal, Sheet, Tate } from './bits';
import { Scene } from './Scene';

const COURT = ['第一審', '控訴審', '上告審'];

const PRINT = [
  'M30 62 C22 40 34 18 54 18 C76 18 86 38 82 62',
  'M38 72 C28 48 38 28 54 28 C70 28 77 44 73 70',
  'M46 78 C36 54 44 38 54 38 C65 38 69 52 65 78',
  'M54 84 C47 62 50 48 54 48 C59 48 60 62 57 84',
  'M24 52 C22 34 36 9 56 9 C74 9 88 22 91 42',
];

/** 拇印。押し続けると朱が満ちる。 */
export function Thumb({ onDone }: { onDone: () => void }) {
  const [p, setP] = useState(0);
  const [hint, setHint] = useState(false);
  const raf = useRef(0);
  const fired = useRef(false);
  const after = useRef(0);
  const stop = () => {
    cancelAnimationFrame(raf.current);
    if (!fired.current) {
      setP((v) => {
        if (v > 0) setHint(true);
        return 0;
      });
    }
  };
  const finish = () => {
    if (fired.current) return;
    fired.current = true;
    setP(1);
    play('stamp');
    buzz('heavy');
    after.current = window.setTimeout(onDone, 260);
  };
  const start = () => {
    if (fired.current) return;
    const t0 = performance.now();
    buzz('light');
    const loop = (t: number) => {
      const v = Math.min(1, (t - t0) / 800);
      setP(v);
      if (v >= 1) finish();
      else raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(after.current);
    },
    [],
  );
  return (
    <div class="thumb">
      <button
        type="button"
        id="thumb"
        aria-label="拇印を押して命令を受諾する"
        onPointerDown={start}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.detail === 0 && finish()}
      >
        <svg viewBox="0 0 110 96" aria-hidden="true">
          <defs>
            <clipPath id="ink">
              <rect x="0" y={96 - 96 * p} width="110" height="96" />
            </clipPath>
          </defs>
          <g fill="none" stroke-width="5" stroke-linecap="round">
            <g stroke="currentColor" opacity=".28">
              {PRINT.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
            <g stroke="var(--red)" clip-path="url(#ink)">
              {PRINT.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          </g>
        </svg>
      </button>
      <span>{hint ? 'もう少し長く押す' : '拇印を長押しして受諾'}</span>
    </div>
  );
}

export interface WritProps {
  s: State;
  order: Order;
  /** 何度目の審理か（0から） */
  round: number;
  view: number;
  daily?: boolean;
  onAccept: () => void;
  onAppeal: () => void;
  onDefer: (min: number) => void;
  onRefuse: (ban: boolean) => void;
}

export function Writ({ s, order, round, view, daily, onAccept, onAppeal, onDefer, onRefuse }: WritProps) {
  const [sheet, setSheet] = useState<'' | 'defer' | 'refuse'>('');
  const left = daily ? 0 : Math.max(0, appealsOf(s.severity) - round);
  const limit = autoConfirmOf(s.severity);
  const [sec, setSec] = useState(limit);
  const now = useRef(new Date());
  const law = lawInfo[order.law];
  const held = s.pending && s.pending.id !== order.id ? findOrder(s, s.pending.id) : undefined;

  useEffect(() => {
    play('paper');
    const t = setTimeout(() => {
      play('gavel');
      buzz('medium');
    }, 380);
    return () => clearTimeout(t);
  }, [order.id]);

  // 迷っている間に確定する。シートを開いている間と、画面を離れている間は進めない。
  useEffect(() => {
    if (!limit || sheet) return;
    const t = setInterval(() => document.visibilityState === 'visible' && setSec((v) => v - 1), 1000);
    return () => clearInterval(t);
  }, [limit, sheet]);
  useEffect(() => {
    if (limit && sec <= 0) {
      play('stamp');
      buzz('heavy');
      onAccept();
    }
  }, [sec]);

  return (
    <main class="writ">
      <div class="window hang">
      <Scene bars={s.bars} view={view} />
      <article class="sheet-paper" key={order.id}>
        <div class="tategaki">
          <Tate t={order.t} />
          <div class="signbox"><p class="sign">
            <span>{kanjiDate(now.current)}</span>
            <span>
              自由裁判所
              <Seal size={42} />
            </span>
          </p></div>
        </div>
        <dl class="form">
          <div>
            <dt>{daily ? '一斉' : COURT[Math.min(round, 2)]}</dt>
            <dd>{daily ? '本日、全員に同じ命令が出ています。' : caseNo((s.log.at(-1)?.n ?? 0) + 1, now.current)}</dd>
          </div>
          <div>
            <dt>要領</dt>
            <dd>{order.how}</dd>
          </div>
          <div>
            <dt>所要</dt>
            <dd>
              {roughly(order)}／{law.name}
            </dd>
          </div>
        </dl>
      </article>
      </div>
      <section class="verdict">
        <Thumb onDone={onAccept} />
        {limit > 0 && (
          <p class="auto" role="timer" aria-live="off">
            あと<b>{Math.max(0, sec)}</b>秒で、自動的に確定します
          </p>
        )}
        <div class="pair">
          <Btn kind="line" id="appeal" disabled={left === 0} onClick={onAppeal} sub={left === 0 ? 'この命令は確定' : s.severity === 'mild' ? '別の命令にする' : `別の命令に・残り${left}回`}>
            控訴する
          </Btn>
          <Btn kind="line" id="defer" onClick={() => setSheet('defer')} sub="あとでやる">
            執行猶予
          </Btn>
        </div>
        <Btn kind="text" id="refuse" onClick={() => setSheet('refuse')}>
          これは従えない（罰はありません）
        </Btn>
      </section>
      {sheet === 'defer' && (
        <Sheet title="執行猶予" onClose={() => setSheet('')}>
          <p>猶予が明けると、同じ命令がホームに戻ります。</p>
          {held && <p class="tip">猶予できるのは一件までです。いま猶予中の「{plain(held.t)}」は取り消されます。</p>}
          <div class="stack">
            {[
              [10, '10分後'],
              [60, '1時間後'],
              [180, '3時間後'],
            ].map(([m, l]) => (
              <Btn key={m} kind="line" onClick={() => onDefer(m as number)}>
                {l as string}
              </Btn>
            ))}
          </div>
        </Sheet>
      )}
      {sheet === 'refuse' && (
        <Sheet title="人身保護の請求" onClose={() => setSheet('')}>
          <p>体調、安全、その場の事情、ただの「嫌だ」。どれも正当な理由です。従わないことも、あなたの自由です。</p>
          <div class="stack">
            <Btn onClick={() => onRefuse(false)}>今回は従わない</Btn>
            <Btn kind="line" onClick={() => onRefuse(true)}>
              この命令は、二度と出さない
            </Btn>
          </div>
        </Sheet>
      )}
    </main>
  );
}
