import { useEffect, useState } from 'preact/hooks';
import { LAWS, lawInfo, PLACES, plain, type Law } from '../content/orders';
import { ago, dueRemands, remandId, BAR_STAGES, dailyOrder, dayKey, findOrder, freedomOf, type State } from '../engine';
import { patch } from '../store';
import { Btn, Choice, Sheet } from './bits';
import { Scene } from './Scene';

const MINS = [
  { id: 1, name: '1分' },
  { id: 3, name: '3分' },
  { id: 10, name: '10分' },
] as const;

function waits(due: number, now: number) {
  const m = Math.ceil((due - now) / 60000);
  return m <= 0 ? '猶予が明けました' : m < 60 ? `あと${m}分` : `あと${Math.floor(m / 60)}時間${m % 60 ? `${m % 60}分` : ''}`;
}

export function Home(p: { s: State; view: number; onOrder: () => void; onDaily: () => void; onPending: () => void; onActive: () => void; onRemand: () => void; onRelease: () => void; onLaw: (l: Law) => void; onSettings: () => void }) {
  const { s } = p;
  const [sheet, setSheet] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const f = () => setNow(new Date());
    const t = setInterval(f, 20_000);
    // 裏から戻ったとき、届いた差戻審や猶予明けをすぐ見せる
    document.addEventListener('visibilitychange', f);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', f);
    };
  }, []);
  const free = s.bars.every((b) => b >= BAR_STAGES);
  const daily = dailyOrder(now);
  const dailyDone = s.dailyDone === dayKey(now);
  const banned = s.banned.includes(daily.id);
  const due = dueRemands(s, now.getTime()).filter((r) => remandId(r) !== s.active?.id);
  const active = s.active && findOrder(s, s.active.id);
  const pending = s.pending && s.pending.id !== s.active?.id && findOrder(s, s.pending.id);
  const place = PLACES.find((x) => x.id === s.place)!;
  return (
    <main class="home">
      <div class="window">
        <Scene bars={s.bars} view={p.view} />
        <button type="button" class="gear" id="settings" aria-label="設定" onClick={p.onSettings}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <path d="M4 7h9M19 7h1M4 17h2M12 17h8" />
            <circle cx="16" cy="7" r="2.6" />
            <circle cx="9" cy="17" r="2.6" />
          </svg>
        </button>
      </div>
      <ul class="sill marks">
        {LAWS.map((l, i) => (
          <li key={l}>
            <button type="button" onClick={() => p.onLaw(l)} aria-label={`${lawInfo[l].name}　${BAR_STAGES}段階のうち${s.bars[i]}`}>
              <b>{lawInfo[l].mark}</b>
              <span>
                {[0, 1, 2].map((k) => (
                  <i key={k} class={k < s.bars[i] ? 'on' : ''} />
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <section class="paper">
        <div class="now">
          <button type="button" class="chip" id="place" onClick={() => setSheet(true)}>
            <small>いま</small>
            {place.name}・{s.mins}分まで
            <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true">
              <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" stroke-width="2" />
            </svg>
          </button>
          <p>
            前科<b>{s.log.length}</b>犯　自由度<b>{freedomOf(s)}</b>
          </p>
        </div>
        {free ? (
          <button type="button" class="summon" id="order" onClick={p.onRelease}>
            出所する
          </button>
        ) : (
          <button type="button" class="summon" id="order" onClick={p.onOrder}>
            命令を受ける
          </button>
        )}
        <div class="rows">
          {due.length > 0 && (
            <button type="button" class="line" id="remand" onClick={p.onRemand}>
              <small class="hot">差戻審{due.length > 1 && `・${due.length}件`}</small>
              <span>{ago(due[0].at, now)}のあなたから、命令が届いています。</span>
            </button>
          )}
          {active && (
            <button type="button" class="line" id="active" onClick={p.onActive}>
              <small class="hot">執行の途中です・続きから</small>
              <span>{plain(active.t)}</span>
            </button>
          )}
          {pending && s.pending && (
            <button type="button" class="line" id="pending" onClick={p.onPending}>
              <small class={s.pending.due <= now.getTime() ? 'hot' : ''}>執行猶予・{waits(s.pending.due, now.getTime())}</small>
              <span>{plain(pending.t)}</span>
            </button>
          )}
          <button type="button" class="line" id="daily" disabled={dailyDone || banned} onClick={p.onDaily}>
            <small>本日の全国一斉命令{dailyDone ? '・執行済' : banned && '・免除'}</small>
            <span>{plain(daily.t)}</span>
          </button>
        </div>
      </section>
      {sheet && (
        <Sheet title="いまの状況" onClose={() => setSheet(false)}>
          <h3>どこにいる</h3>
          <Choice name="place" value={s.place} set={(v) => patch({ place: v })} items={PLACES} />
          <h3>使える時間</h3>
          <Choice row name="mins" value={s.mins} set={(v) => patch({ mins: v })} items={[...MINS]} />
          <p class="tip">運転中、歩行中の操作はしないでください。</p>
          <Btn id="ok" onClick={() => setSheet(false)}>
            この状況にする
          </Btn>
        </Sheet>
      )}
    </main>
  );
}
