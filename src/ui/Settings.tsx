import { useRef, useState } from 'preact/hooks';
import { orderById, plain } from '../content/orders';
import { initialState, type State } from '../engine';
import { askNotify, canNotify, scheduleRaids } from '../platform/notify';
import { clearImages, loadImage, saveImage } from '../platform/storage';
import { download, shareData } from '../platform/share';
import { patch, revive, set } from '../store';
import { Btn, Choice, Sheet, Toggle } from './bits';
import { SEVERITIES } from './Onboarding';

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6);
const toB64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(''));

async function backup(s: State) {
  const images: Record<string, string> = {};
  for (const e of s.log) {
    const v = e.img && (await loadImage(e.img));
    if (v) images[e.img!] = v;
  }
  const url = `data:application/json;base64,${toB64(JSON.stringify({ app: 'jiyu-no-kei', state: s, images }))}`;
  const name = 'jiyu-no-kei-backup.json';
  if (!(await shareData(url, name))) download(url, name);
}

export function Settings({ s, onClose }: { s: State; onClose: () => void }) {
  const [msg, setMsg] = useState('');
  const [wipe, setWipe] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const setRaid = async (raid: State['raid']) => {
    if (raid.on && !s.raid.on && !(await askNotify())) {
      setMsg('通知が許可されていません。端末の設定から許可してください。');
      return;
    }
    setMsg('');
    patch({ raid });
    void scheduleRaids({ ...s, raid });
  };

  const restore = async (f?: File) => {
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d?.app !== 'jiyu-no-kei') throw new Error('別のファイル');
      const next = revive(d.state);
      for (const [k, v] of Object.entries(d.images ?? {})) if (typeof v === 'string' && v.startsWith('data:image/')) await saveImage(k, v);
      set(next);
      setMsg(`復元しました。前科${next.log.length}犯。`);
    } catch {
      setMsg('このファイルからは復元できませんでした。');
    }
  };

  return (
    <Sheet title="設定" onClose={onClose}>
      <h3>厳しさ</h3>
      <Choice name="severity" value={s.severity} set={(severity) => patch({ severity })} items={SEVERITIES} />

      <h3>執行の条件</h3>
      <Toggle id="s-loud" label="自宅では声を出してよい" on={s.loudOk} set={(loudOk) => patch({ loudOk })} />
      <Toggle id="s-body" label="体を動かす命令も受ける" sub="けが、妊娠、持病があるときは切ってください" on={s.bodyOk} set={(bodyOk) => patch({ bodyOk })} />

      <h3>抜き打ち執行</h3>
      {canNotify ? (
        <>
          <Toggle id="s-raid" label="予告なく命令を届ける" sub="決めた時間帯の中で、時刻は毎日変わります" on={s.raid.on} set={(on) => setRaid({ ...s.raid, on })} />
          {s.raid.on && (
            <div class="raid">
              <label for="r-from">
                <select id="r-from" value={s.raid.from} onChange={(e) => setRaid({ ...s.raid, from: Math.min(+e.currentTarget.value, s.raid.to - 1) })}>
                  {HOURS.slice(0, -1).map((h) => (
                    <option key={h} value={h}>
                      {h}時
                    </option>
                  ))}
                </select>
                から
              </label>
              <label for="r-to">
                <select id="r-to" value={s.raid.to} onChange={(e) => setRaid({ ...s.raid, to: Math.max(+e.currentTarget.value, s.raid.from + 1) })}>
                  {HOURS.slice(1).map((h) => (
                    <option key={h} value={h}>
                      {h}時
                    </option>
                  ))}
                </select>
                まで
              </label>
              <label for="r-per">
                一日
                <select id="r-per" value={s.raid.per} onChange={(e) => setRaid({ ...s.raid, per: +e.currentTarget.value })}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}回
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </>
      ) : (
        <p class="tip">iPhone・Androidのアプリ版で使えます。</p>
      )}

      <h3>音と振動</h3>
      <Toggle id="s-sound" label="音" on={s.sound} set={(sound) => patch({ sound })} />
      <Toggle id="s-haptic" label="振動" on={s.haptic} set={(haptic) => patch({ haptic })} />

      {s.banned.length > 0 && (
        <>
          <h3>二度と出さない命令</h3>
          <ul class="own">
            {s.banned.map((id) => (
              <li key={id}>
                <span>{plain(orderById.get(id)?.t ?? s.custom.find((c) => c.id === id)?.t ?? id)}</span>
                <button type="button" onClick={() => patch({ banned: s.banned.filter((x) => x !== id) })}>
                  戻す
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>記録</h3>
      <p class="tip">すべてこの端末の中だけにあります。機種を変える前に、控えを保存してください。</p>
      <div class="pair">
        <Btn kind="line" id="backup" onClick={() => void backup(s)}>
          控えを保存
        </Btn>
        <Btn kind="line" onClick={() => file.current!.click()}>
          控えから復元
        </Btn>
      </div>
      <input ref={file} id="restore" type="file" accept="application/json,.json" hidden onChange={(e) => void restore(e.currentTarget.files?.[0])} />
      {msg && (
        <p class="news" role="status">
          {msg}
        </p>
      )}
      {wipe ? (
        <div class="wipe">
          <p>記録、署名、写真をすべて消します。元に戻せません。</p>
          <div class="pair">
            <Btn kind="line" onClick={() => setWipe(false)}>
              やめる
            </Btn>
            <Btn
              id="wipe-yes"
              onClick={async () => {
                await clearImages();
                const fresh = initialState();
                void scheduleRaids(fresh);
                set(fresh);
                onClose();
              }}
            >
              すべて消す
            </Btn>
          </div>
        </div>
      ) : (
        <Btn kind="text" id="wipe" onClick={() => setWipe(true)}>
          すべての記録を消す
        </Btn>
      )}

      <p class="links">
        <a href="./legal/terms.html">利用規約</a>
        <a href="./legal/privacy.html">プライバシー</a>
        <a href="./legal/support.html">お問い合わせ</a>
        <span>版 {__VERSION__}</span>
      </p>
    </Sheet>
  );
}
