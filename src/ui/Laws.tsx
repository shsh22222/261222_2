import { useEffect, useState } from 'preact/hooks';
import { LAWS, lawInfo, orders, plain, type Law } from '../content/orders';
import { GRADE_LABEL, theories, theory, type Grade, type TheoryId } from '../content/theories';
import { backAt, canLegislate, LEGISLATE_AT, type State } from '../engine';
import { askNotify, scheduleRemands } from '../platform/notify';
import { phrase } from '../tate';
import { buzz, play } from '../platform/feel';
import { get, patch } from '../store';
import { Btn, Choice, Sheet, Tate } from './bits';

const ofLaw = (l: Law): TheoryId[] => [...new Set(orders.filter((o) => o.law === l).map((o) => o.th))];

const Theory = ({ id }: { id: TheoryId }) => {
  const t = theory(id);
  return (
    <details>
      <summary>
        {t.name}
        <small>{t.who}</small>
      </summary>
      <p>{t.sum}</p>
      <p class="ref">
        {t.ref}
        <br />
        裏づけ：{GRADE_LABEL[t.grade]}
      </p>
    </details>
  );
};

const SECS = [
  { id: 0, name: 'なし' },
  { id: 30, name: '30秒' },
  { id: 60, name: '1分' },
  { id: 180, name: '3分' },
];

function Legislate({ s, onClose }: { s: State; onClose: () => void }) {
  const [t, setT] = useState('');
  const [law, setLaw] = useState<Law>('kimeru');
  const [sec, setSec] = useState(0);
  const text = phrase(t);
  return (
    <Sheet title="立法" onClose={onClose}>
      <label class="field" for="law-text">
        条文
        <textarea id="law-text" rows={2} maxLength={40} value={t} placeholder="例：湯が沸くまで、窓の外を見よ。" onInput={(e) => setT(e.currentTarget.value)} />
      </label>
      {text && (
        <div class="preview">
          <Tate t={text} />
        </div>
      )}
      <h3>守る自由</h3>
      <Choice row name="law" value={law} set={setLaw} items={LAWS.map((l) => ({ id: l, name: lawInfo[l].mark }))} />
      <h3>時間を計る</h3>
      <Choice row name="sec" value={sec} set={setSec} items={SECS} />
      <Btn
        id="enact"
        disabled={!text}
        onClick={() => {
          const now = new Date();
          const id = `my-${now.getTime().toString(36)}`;
          patch({
            custom: [...s.custom, { id, law, t: text, sec }],
            remands: [...s.remands, { src: id, at: now.getTime(), due: backAt(1, now).getTime() }],
          });
          void askNotify().then(() => scheduleRemands(get()));
          play('stamp');
          buzz('heavy');
          onClose();
        }}
      >
        公布する
      </Btn>
      <p class="tip">公布した法は、明日、あなたの名の令状で届きます。そのあとは、裁判所の命令に混ざります。</p>
    </Sheet>
  );
}

export function Laws({ s, focus }: { s: State; focus: Law | 'rippo' | null }) {
  const [sheet, setSheet] = useState(false);
  const left = LEGISLATE_AT - s.log.length;
  useEffect(() => {
    if (focus) document.getElementById(`law-${focus}`)?.scrollIntoView({ block: 'start' });
    else scrollTo(0, 0);
  }, [focus]);
  const done = new Set(s.log.map((e) => e.id));
  const grades: Grade[] = ['A', 'B', 'C', 'D'];
  return (
    <main class="page laws">
      <h1>自由六法</h1>
      <p>命令は{orders.length}種。どれも六つの自由のどれかを取り戻すために、根拠を添えて定めています。</p>
      {LAWS.map((l) => {
        const all = orders.filter((o) => o.law === l);
        return (
          <section key={l} id={`law-${l}`}>
            <h2>
              <i>{lawInfo[l].mark}</i>
              {lawInfo[l].name}
              <small>
                {all.filter((o) => done.has(o.id)).length}／{all.length}
              </small>
            </h2>
            <p>{lawInfo[l].about}</p>
            {ofLaw(l).map((id) => (
              <Theory key={id} id={id} />
            ))}
          </section>
        );
      })}

      <section id="law-rippo">
        <h2>
          <i>立</i>立法権
        </h2>
        <p>自由とは、命令がないことではなく、自分で立てた法に自分で従うこと。カントはそれを自律と呼びました。</p>
        {canLegislate(s) ? (
          <Btn id="legislate" onClick={() => setSheet(true)}>
            自分の法をつくる
          </Btn>
        ) : (
          <p class="news">あと{left}件の命令に従うと、立法権が認められます。</p>
        )}
        {s.custom.length > 0 && (
          <ul class="own">
            {s.custom.map((c) => (
              <li key={c.id}>
                <i>{lawInfo[c.law].mark}</i>
                <span>{plain(c.t)}</span>
                <button type="button" onClick={() => patch({ custom: s.custom.filter((x) => x.id !== c.id), remands: s.remands.filter((r) => r.src !== c.id) })}>
                  廃止
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>
          <i>哲</i>この刑の思想
        </h2>
        {(['sartre', 'sdt', 'sen', 'kant'] as const).map((id) => (
          <Theory key={id} id={id} />
        ))}
      </section>

      <section>
        <h2>
          <i>証</i>裏づけの示し方
        </h2>
        <p>根拠には強弱があります。強く見せず、そのまま示します。</p>
        <ul class="grades">
          {grades.map((g) => (
            <li key={g}>
              <b>{GRADE_LABEL[g]}</b>
              <span>{Object.values(theories).filter((t) => t.grade === g).length}件</span>
            </li>
          ))}
        </ul>
        <p class="tip">研究は集団の平均についての話で、あなたへの効き目を保証しません。だから毎回「軽くなったか」を尋ね、答えに合わせて命令を変えています。</p>
      </section>

      <section id="help">
        <h2>
          <i>護</i>つらさが重いとき
        </h2>
        <p>このアプリは医療の代わりにはなりません。眠れない、食べられない、消えたいと感じる日が続くなら、人に話してください。</p>
        <ul class="lines">
          <li>
            <a href="tel:0120279338">よりそいホットライン　0120-279-338</a>
            <small>24時間・無料。岩手・宮城・福島からは 0120-279-226</small>
          </li>
          <li>
            <a href="tel:0120061338">#いのちSOS　0120-061-338</a>
            <small>24時間・無料</small>
          </li>
          <li>
            <a href="tel:0570064556">こころの健康相談統一ダイヤル　0570-064-556</a>
            <small>受付時間は都道府県により異なります</small>
          </li>
          <li>
            <a href="https://www.mhlw.go.jp/mamorouyokokoro/" target="_blank" rel="noreferrer">
              まもろうよ こころ（厚生労働省）
            </a>
            <small>電話とSNSの相談窓口一覧</small>
          </li>
        </ul>
      </section>
      {sheet && <Legislate s={s} onClose={() => setSheet(false)} />}
    </main>
  );
}
