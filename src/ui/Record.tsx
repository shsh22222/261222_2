import { useEffect, useState } from 'preact/hooks';
import { lawInfo, plain } from '../content/orders';
import { dayLabel, findOrder, freedomOf, insight, remandOrder, type Entry, type State } from '../engine';
import { loadImage } from '../platform/storage';
import { set } from '../store';
import { Btn, Sheet, Stamp } from './bits';
import { CardSheet } from './Card';
import { rate } from './Done';

const FELT = { 1: '軽くなった', 0: '変わらない', [-1]: '重くなった' } as const;

function Evidence({ id, alt }: { id: string; alt: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => void loadImage(id).then(setSrc), [id]);
  return src ? <img src={src} alt={alt} loading="lazy" /> : null;
}

const short = (t: number) => `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`;
const time = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function Record({ s, onOrder }: { s: State; onOrder: () => void }) {
  const [show, setShow] = useState(60);
  const [open, setOpen] = useState<Entry | null>(null);
  const [card, setCard] = useState<Entry | null>(null);
  const [cert, setCert] = useState<number | null>(null);
  const textOf = (e: Entry) => e.text ?? findOrder(s, e.id)?.t ?? '';
  const list = [...s.log].reverse();
  const waiting = s.remands.filter((r) => remandOrder(s, r)).sort((a, b) => a.due - b.due);
  const best = insight(s);
  const groups: { d: string; rows: Entry[] }[] = [];
  for (const e of list.slice(0, show)) {
    const d = dayLabel(e.at);
    if (groups.at(-1)?.d === d) groups.at(-1)!.rows.push(e);
    else groups.push({ d, rows: [e] });
  }
  const cur = open && s.log.find((e) => e.n === open.n);

  if (!list.length)
    return (
      <main class="page empty">
        <h1>前科調書</h1>
        <p>まだ、罪のない身です。最初の命令に従うと、ここに記録されます。</p>
        <Btn onClick={onOrder}>命令を受ける</Btn>
      </main>
    );

  return (
    <main class="page">
      <h1>前科調書</h1>
      <dl class="figures">
        <div>
          <dt>前科</dt>
          <dd>
            {s.log.length}
            <small>犯</small>
          </dd>
        </div>
        <div>
          <dt>自由度</dt>
          <dd>{freedomOf(s)}</dd>
        </div>
        <div>
          <dt>出所</dt>
          <dd>
            {s.releases.length}
            <small>回</small>
          </dd>
        </div>
      </dl>
      <p class="tip">自由度は、これまでに実際にやってみせた、互いに異なる行動の数です。休んだ日があっても減りません。</p>
      {best && (
        <p class="news">
          いまのところ、あなたに最も効いているのは「{lawInfo[best.law].name}」。{best.total}回のうち{best.up}回、軽くなりました。
        </p>
      )}
      {s.releases.length > 0 && (
        <div class="certs">
          {s.releases.map((r, i) => (
            <button type="button" key={r.at} onClick={() => setCert(i)}>
              <Stamp>{`第${i + 1}回出所`}</Stamp>
              <small>{dayLabel(r.at)}</small>
            </button>
          ))}
        </div>
      )}
      {waiting.length > 0 && (
        <section id="waiting">
          <h2>差戻し待ち</h2>
          <ul class="own">
            {waiting.map((r) => (
              <li key={r.src}>
                <span>
                  {plain(remandOrder(s, r)!.t)}
                  <small>
                    {dayLabel(r.due)}
                    {r.due <= Date.now() ? '・届いています' : 'に届く'}
                  </small>
                </span>
                <button type="button" onClick={() => set((x) => ({ ...x, remands: x.remands.filter((y) => y.src !== r.src) }))}>
                  取り消す
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {groups.map((g) => (
        <section class="log" key={g.d}>
          <h2>{g.d}</h2>
          <ul>
            {g.rows.map((e) => (
              <li key={e.n}>
                <button type="button" onClick={() => setOpen(e)}>
                  <i aria-label={lawInfo[e.law].name}>{lawInfo[e.law].mark}</i>
                  <span>
                    <b>{plain(textOf(e))}</b>
                    {e.note && <em>{e.note}</em>}
                    <small>
                      第{e.n}号　{time(e.at)}
                      {e.from !== undefined && `　発令${short(e.from)} → ${e.end === 'lapse' ? '時効' : '執行'}${short(e.at)}`}
                      {e.felt !== undefined && `　${FELT[e.felt]}`}
                    </small>
                  </span>
                  {e.img && <Evidence id={e.img} alt="" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {list.length > show && (
        <Btn kind="line" onClick={() => setShow(show + 60)}>
          さらに前の記録
        </Btn>
      )}
      {cur && !card && (
        <Sheet title={`第${cur.n}号`} onClose={() => setOpen(null)}>
          <p class="quote">{plain(textOf(cur))}</p>
          {cur.note && <p class="note">{cur.note}</p>}
          {cur.img && (
            <div class="evidence">
              <Evidence id={cur.img} alt="この命令の証拠品" />
            </div>
          )}
          <h3>執行前と比べて</h3>
          <div class="feel">
            {([1, 0, -1] as const).map((v) => (
              <button type="button" key={v} aria-pressed={cur.felt === v} onClick={() => rate(cur.n, v)}>
                {FELT[v]}
              </button>
            ))}
          </div>
          <Btn onClick={() => setCard(cur)}>令状を見せる</Btn>
          <Btn
            kind="text"
            onClick={() => {
              set((x) => ({ ...x, log: x.log.filter((e) => e.n !== cur.n), remands: x.remands.filter((r) => r.src !== cur.n) }));
              setOpen(null);
            }}
          >
            この記録を消す
          </Btn>
        </Sheet>
      )}
      {card && <CardSheet kind="writ" text={textOf(card)} entry={card} onClose={() => setCard(null)} />}
      {cert !== null && <CardSheet kind="release" n={cert + 1} count={s.releases[cert].n} sig={s.sig} at={s.releases[cert].at} onClose={() => setCert(null)} />}
    </main>
  );
}
