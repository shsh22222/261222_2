import { useEffect, useState } from 'preact/hooks';
import { LAWS, lawInfo, type Law } from '../content/orders';
import type { Severity, State } from '../engine';
import { buzz, play, unlockAudio } from '../platform/feel';
import { patch } from '../store';
import { Btn, Choice, Pad, Seal, Stamp, Tate, Toggle } from './bits';
import { Scene } from './Scene';

export const SEVERITIES: { id: Severity; name: string; sub: string }[] = [
  { id: 'mild', name: '温情', sub: '何度でも控訴できる。時間切れなし' },
  { id: 'std', name: '標準', sub: '控訴は2回まで。20秒迷うと自動で確定' },
  { id: 'strict', name: '厳格', sub: '控訴なし。10秒で自動的に確定' },
];

const ZERO = [0, 0, 0, 0, 0, 0];

export function Onboarding({ s, onEnd }: { s: State; onEnd: () => void }) {
  const [step, setStep] = useState(0);
  const [crimes, setCrimes] = useState<Law[]>(s.crimes);
  const [sig, setSig] = useState('');
  const next = () => {
    unlockAudio();
    setStep(step + 1);
    scrollTo(0, 0);
  };
  const flip = (l: Law) => setCrimes(crimes.includes(l) ? crimes.filter((c) => c !== l) : [...crimes, l]);

  useEffect(() => {
    if (step !== 4) return;
    play('gavel');
    const t = setTimeout(() => {
      play('stamp');
      buzz('heavy');
    }, 650);
    return () => clearTimeout(t);
  }, [step]);

  if (step === 0)
    return (
      <main class="writ intro">
        <div class="window hang">
        <Scene bars={ZERO} view={0} />
        <article class="sheet-paper">
          <div class="tategaki">
            <Tate t="人間は、|自由の刑に|処せられている。" />
            <div class="signbox"><p class="sign">
              <span>ジャン＝ポール・サルトル</span>
            </p></div>
          </div>
        </article>
        </div>
        <section class="verdict">
          <h1>自由の刑</h1>
          <p>いま、この場でできる命令が出ます。何をするか考えるのは、裁判所の仕事。あなたは従うだけです。</p>
          <Btn id="appear" onClick={next}>
            出頭する
          </Btn>
        </section>
      </main>
    );

  if (step === 4)
    return (
      <main class="writ">
        <div class="window hang">
        <Scene bars={ZERO} view={0} />
        <article class="sheet-paper">
          <div class="tategaki">
            <Tate t="被告人を、|自由の刑に|処する。" />
            <div class="signbox"><p class="sign">
              <span>
                自由裁判所
                <Seal size={42} />
              </span>
            </p></div>
          </div>
          <div class="ruling">
            <Stamp slam>確定</Stamp>
          </div>
        </article>
        </div>
        <section class="verdict">
          <p>鉄格子は六本。命令に従うたびに曲がり、三度で折れます。</p>
          <Btn
            id="first"
            onClick={() => {
              patch({ signedAt: Date.now(), sig, crimes });
              onEnd();
            }}
          >
            最初の命令を受ける
          </Btn>
        </section>
      </main>
    );

  return (
    <main class="page entry">
      {step === 1 && (
        <>
          <h1>罪状を認めよ</h1>
          <p>あなたから自由を奪っているものは、どれですか。当てはまるものをすべて。ここから先に取り返します。</p>
          <div class="crimes">
            {LAWS.map((l) => (
              <label key={l}>
                <input type="checkbox" id={`crime-${l}`} checked={crimes.includes(l)} onChange={() => flip(l)} />
                <span>
                  <b>{lawInfo[l].crime}</b>
                  <small>{lawInfo[l].crimeSub}</small>
                </span>
              </label>
            ))}
          </div>
          <Btn id="next" onClick={next}>
            {crimes.length ? `${crimes.length}件の罪を認める` : '黙秘する'}
          </Btn>
        </>
      )}
      {step === 2 && (
        <>
          <h1>執行の条件</h1>
          <p>従えない命令を出しても意味がありません。いつでも設定で変えられます。</p>
          <Toggle id="c-loud" label="自宅では声を出してよい" sub="歌う、笑う、叫ぶ命令が加わります" on={s.loudOk} set={(loudOk) => patch({ loudOk })} />
          <Toggle id="c-body" label="体を動かす命令も受ける" sub="けが、妊娠、持病があるときは切ってください" on={s.bodyOk} set={(bodyOk) => patch({ bodyOk })} />
          <h2>厳しさ</h2>
          <Choice name="severity" value={s.severity} set={(severity) => patch({ severity })} items={SEVERITIES} />
          <Btn id="next" onClick={next}>
            条件に同意する
          </Btn>
        </>
      )}
      {step === 3 && (
        <>
          <h1>誓約書</h1>
          <p>私は、自らの意思により、次のとおり誓います。</p>
          <ol class="oath">
            <li>命令には、考える前に従う。</li>
            <li>危険なこと、嫌なことには従わない。</li>
            <li>軽くなったら、自分の手柄とする。</li>
          </ol>
          <h2>署名</h2>
          <Pad h={130} label="指で署名する欄" onChange={setSig} />
          <Btn id="next" onClick={next}>
            {sig ? '署名して、判決を受ける' : '署名を省いて、判決を受ける'}
          </Btn>
          <p class="tip">
            本アプリは医療行為ではありません。続けることで<a href="./legal/terms.html">利用規約</a>と<a href="./legal/privacy.html">プライバシーポリシー</a>に同意したものとします。
          </p>
        </>
      )}
    </main>
  );
}
