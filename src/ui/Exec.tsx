import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { BackDay, Exec as Ex } from '../content/orders';
import { backAt, canTonight, dayKey, dayLabel } from '../engine';
import { alarm, buzz, keepAwake, play, unlockAudio } from '../platform/feel';
import { askMotion, StepCounter, watchMotion, watchVoice } from '../platform/sensors';
import { saveImage } from '../platform/storage';
import { notifyTimer } from '../platform/notify';
import { Btn, Choice, Pad, Phrases } from './bits';
import { reduced, Scene } from './Scene';

export interface Result {
  note?: string;
  img?: string;
  /** 差し戻す日時 */
  back?: number;
}
interface ModeProps<K extends Ex['k']> {
  x: Extract<Ex, { k: K }>;
  open: (v: number) => void;
  rattle: (v: boolean) => void;
  done: (r?: Result) => void;
}

const clock = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
};

/** 毎フレーム、経過秒を渡す。 */
function useFrame(on: boolean, f: (dt: number) => void) {
  const cb = useRef(f);
  cb.current = f;
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    // 画面が隠れるとフレームは止まるため、間隔タイマーで補う
    const step = () => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      cb.current(dt);
    };
    const t = setInterval(step, 80);
    return () => clearInterval(t);
  }, [on]);
}

const Big = ({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) => (
  <p class="big" role="timer">
    <b>{children}</b>
    {sub && <span>{sub}</span>}
  </p>
);

function Timer({ x, open, done }: ModeProps<'timer'>) {
  const [end, setEnd] = useState(0);
  const [left, setLeft] = useState(x.sec);
  const fired = useRef(false);
  const start = () => {
    setEnd(Date.now() + left * 1000);
    if (left >= 45) void notifyTimer(new Date(Date.now() + left * 1000));
  };
  useFrame(end > 0, () => {
    const l = (end - Date.now()) / 1000;
    setLeft(Math.max(0, l));
    open(1 - Math.max(0, l) / x.sec);
    if (l <= 0 && !fired.current) {
      fired.current = true;
      void notifyTimer(null);
      alarm();
      done();
    }
  });
  useEffect(() => () => void notifyTimer(null), []);
  return (
    <>
      <Big>{clock(left)}</Big>
      {end === 0 ? (
        <Btn id="start" onClick={start}>
          {left === x.sec ? '執行開始' : '再開する'}
        </Btn>
      ) : (
        <div class="pair">
          <Btn
            kind="line"
            onClick={() => {
              setEnd(0);
              void notifyTimer(null);
            }}
          >
            一時停止
          </Btn>
          <Btn kind="line" id="early" onClick={() => done()}>
            もう済んだ
          </Btn>
        </div>
      )}
    </>
  );
}

function Count({ x, open, done }: ModeProps<'count'>) {
  const [n, setN] = useState(0);
  const go = (v: number) => {
    setN(v);
    open(v / x.n);
    if (v >= x.n) setTimeout(() => done(), 420);
  };
  return (
    <>
      <button
        type="button"
        class="tally"
        id="tally"
        disabled={n >= x.n}
        onClick={() => {
          play('stamp');
          buzz('medium');
          go(n + 1);
        }}
      >
        <b>{n}</b>
        <span>
          全{x.n}
          {x.unit}　押して数える
        </span>
      </button>
      <div class="pair">
        <Btn kind="line" disabled={n === 0} onClick={() => go(n - 1)}>
          一つ戻す
        </Btn>
        <Btn kind="line" id="all" onClick={() => go(x.n)}>
          全部済んだ
        </Btn>
      </div>
    </>
  );
}

function Hold({ x, open, rattle, done }: ModeProps<'hold'>) {
  const [round, setRound] = useState(1);
  const [ph, setPh] = useState<'idle' | 'tense' | 'ready' | 'rest'>('idle');
  const [t, setT] = useState(0);
  const [auto, setAuto] = useState(false);
  const press = () => {
    if (ph !== 'idle') return;
    setT(0);
    setPh('tense');
    open(-0.28);
    rattle(true);
    buzz('medium');
  };
  const letGo = () => {
    if (ph === 'tense') {
      setPh('idle');
      open(0);
      rattle(false);
    } else if (ph === 'ready') rest();
  };
  const rest = () => {
    setT(0);
    setPh('rest');
    open(0.9);
    rattle(false);
    play('stamp');
    buzz('heavy');
  };
  useFrame(ph === 'tense' || ph === 'rest', (dt) => {
    const v = t + dt;
    setT(v);
    if (ph === 'tense' && v >= x.tense) {
      if (auto) rest();
      else {
        setPh('ready');
        play('bell');
        buzz('heavy');
      }
    } else if (ph === 'rest' && v >= x.rest) {
      open(0);
      if (round >= x.rounds) {
        play('bell');
        done();
      } else {
        setRound(round + 1);
        setPh('idle');
      }
    }
  });
  const key = (e: KeyboardEvent, down: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    down ? press() : !auto && letGo();
  };
  const label = { idle: auto ? '押すと始まる' : '押し続けている間、力む', tense: `力め　${clock(x.tense - t)}`, ready: '放せ', rest: `ゆるめ　${clock(x.rest - t)}` }[ph];
  return (
    <>
      <button
        type="button"
        id="hold"
        class={`tally hold ${ph}`}
        onPointerDown={press}
        onPointerUp={() => !auto && letGo()}
        onPointerCancel={() => !auto && letGo()}
        onPointerLeave={() => !auto && letGo()}
        onKeyDown={(e) => key(e, true)}
        onKeyUp={(e) => key(e, false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <b aria-live="polite">{label}</b>
        <span>
          {x.rounds}回のうち{round}回目
        </span>
      </button>
      <div class="pair">
        <Btn kind="line" onClick={() => setAuto(!auto)}>
          {auto ? '長押しに戻す' : '一押しで行う'}
        </Btn>
        <Btn kind="line" id="early" onClick={() => done()}>
          もう済んだ
        </Btn>
      </div>
    </>
  );
}

const BREATH = {
  sigh: [['吸え', 2.6, 0.62], ['もう一度、吸え', 1.3, 1], ['口から、長く吐け', 6.4, 0]],
  box: [['吸え', 4, 1], ['止めよ', 4, 1], ['吐け', 4, 0], ['止めよ', 4, 0]],
  long: [['吸え', 3, 1], ['倍の長さで、吐け', 6, 0]],
} as const;

function Breath({ x, open, done }: ModeProps<'breath'>) {
  const steps = BREATH[x.kind];
  const [on, setOn] = useState(false);
  const [st, setSt] = useState({ i: 0, t: 0, round: 1 });
  const cur = steps[st.i];
  useFrame(on, (dt) => {
    const t = st.t + dt;
    const from = steps[(st.i + steps.length - 1) % steps.length][2];
    const p = Math.min(1, t / cur[1]);
    const ease = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
    open(from + (cur[2] - from) * ease);
    if (t < cur[1]) return setSt({ ...st, t });
    buzz('light');
    if (st.i + 1 < steps.length) return setSt({ ...st, i: st.i + 1, t: 0 });
    if (st.round >= x.rounds) {
      setOn(false);
      play('bell');
      return done();
    }
    setSt({ i: 0, t: 0, round: st.round + 1 });
  });
  return (
    <>
      <p class="big word" aria-live="polite">
        <b>{on ? cur[0] : '窓が開いたら吸う、閉じたら吐く'}</b>
        <span>
          {x.rounds}回のうち{st.round}回目
        </span>
      </p>
      {on ? (
        <Btn kind="line" id="early" onClick={() => done()}>
          もう済んだ
        </Btn>
      ) : (
        <Btn id="start" onClick={() => setOn(true)}>
          執行開始
        </Btn>
      )}
    </>
  );
}

function Steps({ x, open, done }: ModeProps<'steps'>) {
  const [on, setOn] = useState(false);
  const [n, setN] = useState(0);
  const [blind, setBlind] = useState(false);
  const c = useRef(new StepCounter());
  const start = async () => {
    const ok = await askMotion();
    setBlind(!ok);
    setOn(true);
  };
  useEffect(() => {
    if (!on || blind) return;
    let fired = false;
    return watchMotion(
      (m, at) => {
        const v = c.current.push(m.shake, at);
        setN(v);
        open(Math.min(1, v / x.n));
        if (v >= x.n && !fired) {
          fired = true;
          alarm();
          done();
        }
      },
      () => setBlind(true),
    );
  }, [on, blind]);
  return (
    <>
      {blind ? <p class="tip">この端末では歩数を数えられません。心の中で{x.n}歩数え、終わったら押してください。</p> : <Big sub={`全${x.n}歩`}>{Math.min(n, x.n)}</Big>}
      {on ? (
        <Btn kind={blind ? 'main' : 'line'} id="early" onClick={() => done()}>
          歩き終えた
        </Btn>
      ) : (
        <Btn id="start" onClick={start} sub="歩数はこの端末の中だけで数えます">
          執行開始
        </Btn>
      )}
    </>
  );
}

function Face({ x, open, done }: ModeProps<'face'>) {
  const [on, setOn] = useState(false);
  const [blind, setBlind] = useState(false);
  const [down, setDown] = useState(false);
  const [left, setLeft] = useState(x.sec);
  const [breaks, setBreaks] = useState(0);
  const was = useRef(false);
  const touch = useRef(0);
  const fired = useRef(false);
  const start = async () => {
    const ok = await askMotion();
    setBlind(!ok);
    setOn(true);
  };
  useEffect(() => {
    if (!on || blind) return;
    return watchMotion(
      (m) => {
        if (m.down === was.current) return;
        if (was.current && !m.down) {
          setBreaks((b) => b + 1);
          buzz('heavy');
          play('stamp');
        } else buzz('medium');
        was.current = m.down;
        setDown(m.down);
      },
      () => setBlind(true),
    );
  }, [on, blind]);
  useEffect(() => {
    if (!on || !blind) return;
    const h = () => (touch.current = Date.now());
    addEventListener('pointerdown', h);
    return () => removeEventListener('pointerdown', h);
  }, [on, blind]);
  const running = on && (blind || down);
  useFrame(running, (dt) => {
    if (blind && Date.now() - touch.current < 2500) return;
    const l = Math.max(0, left - dt);
    setLeft(l);
    open(1 - l / x.sec);
    if (l <= 0 && !fired.current) {
      fired.current = true;
      alarm();
      done();
    }
  });
  return (
    <>
      <Big sub={!on ? '伏せている間だけ、時計が進む' : blind ? '画面に触れると、時計が止まる' : down ? '収監中' : 'スマホを伏せよ。時計は止まっている'}>{clock(left)}</Big>
      {breaks > 0 && <p class="tip">脱走 {breaks}回。戻せば続きから再開します。</p>}
      {on ? (
        <Btn kind="line" id="early" onClick={() => done()}>
          ここまでで終える
        </Btn>
      ) : (
        <Btn id="start" onClick={start}>
          執行開始
        </Btn>
      )}
    </>
  );
}

/** 声と揺れ。強さが続いた時間だけ進む。 */
function Meter({ x, open, rattle, done }: ModeProps<'voice'> | ModeProps<'shake'>) {
  const voice = x.k === 'voice';
  const [on, setOn] = useState(false);
  const [blind, setBlind] = useState(false);
  const [left, setLeft] = useState<number>(x.sec);
  const level = useRef(0);
  const stop = useRef<null | (() => void)>(null);
  const fired = useRef(false);
  const start = async (skip = false) => {
    if (skip) setBlind(true);
    else if (voice) {
      stop.current = await watchVoice((v) => (level.current = v));
      if (!stop.current) setBlind(true);
    } else if (await askMotion()) {
      stop.current = watchMotion(
        (m) => (level.current = Math.min(1, m.shake / 9)),
        () => setBlind(true),
      );
    } else setBlind(true);
    setOn(true);
  };
  useEffect(() => () => stop.current?.(), []);
  useFrame(on, (dt) => {
    const strong = blind || level.current > (voice ? 0.09 : 0.2);
    rattle(strong && !blind);
    if (!strong) return;
    const l = Math.max(0, left - dt);
    setLeft(l);
    open(1 - l / x.sec);
    if (l <= 0 && !fired.current) {
      fired.current = true;
      rattle(false);
      stop.current?.();
      alarm();
      done();
    }
  });
  return (
    <>
      <Big sub={!on ? (voice ? '声が出ている間だけ進む' : '動いている間だけ進む') : blind ? '自分を信じて、続けよ' : voice ? 'もっと声を。鉄格子が揺れるまで' : 'もっと動け。鉄格子が揺れるまで'}>{clock(left)}</Big>
      {on ? (
        <Btn kind="line" id="early" onClick={() => done()}>
          もう済んだ
        </Btn>
      ) : (
        <>
          <Btn id="start" onClick={() => start()} sub={voice ? 'マイクで大きさだけを測ります。録音はしません' : undefined}>
            執行開始
          </Btn>
          {voice && (
            <Btn kind="text" onClick={() => start(true)}>
              マイクを使わずに行う
            </Btn>
          )}
        </>
      )}
    </>
  );
}

/** 書いた約束を、いつ自分へ差し戻すか */
function BackPicker({ d, set, date, setDate }: { d: BackDay; set: (d: BackDay) => void; date: string; setDate: (v: string) => void }) {
  const now = new Date();
  const items: { id: BackDay; name: string }[] = [
    { id: 0, name: 'なし' },
    ...(canTonight(now) ? [{ id: 'night' as const, name: '今夜' }] : []),
    { id: 1, name: '明日' },
    { id: 3, name: '三日後' },
    { id: 'date', name: '日付' },
  ];
  const due = dueOf(d, date);
  return (
    <div class="back">
      <h3 id="back-h">いつ、あなたに差し戻すか</h3>
      <Choice row name="back" value={d} set={set} items={items} />
      {d === 'date' && (
        <input
          type="date"
          id="back-date"
          aria-labelledby="back-h"
          value={date}
          min={dayKey(backAt(1, now))}
          max={dayKey(backAt(730, now))}
          onInput={(e) => setDate(e.currentTarget.value)}
        />
      )}
      <p class="tip" aria-live="polite">
        {d === 0 ? '約束は記録に残るだけで、戻ってきません。' : due ? `${dayLabel(due)}${d === 'night' ? 'の夜八時' : 'の朝九時'}に、あなたの名の令状で届きます。` : '明日から二年先までの日付を選んでください。'}
      </p>
    </div>
  );
}

function dueOf(d: BackDay, date: string): number | undefined {
  const now = new Date();
  if (d === 0) return undefined;
  if (d !== 'date') return backAt(d, now).getTime();
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
  if (!m) return undefined;
  const t = new Date(+m[1], +m[2] - 1, +m[3], 9).getTime();
  return t >= backAt(1, now).getTime() && t <= backAt(730, now).getTime() ? t : undefined;
}

function Write({ x, open, done }: ModeProps<'write'>) {
  // 夜に「今夜」は選べないので、明日にする
  const [d, setD] = useState<BackDay>(() => (x.back ? (x.back.d === 'night' && !canTonight(new Date()) ? 1 : x.back.d) : 0));
  const [date, setDate] = useState(() => dayKey(backAt(7, new Date())));
  const due = dueOf(d, date);
  const [v, setV] = useState('');
  const [cut, setCut] = useState(false);
  const change = (t: string) => {
    setV(t);
    open(Math.min(0.7, t.length / 60));
  };
  const submit = () => {
    if (!x.shred) return done({ note: v.trim(), ...(due ? { back: due } : {}) });
    setCut(true);
    play('shred');
    buzz('heavy');
    open(1);
    setTimeout(
      () => {
        setV('');
        done();
      },
      reduced() ? 300 : 2100,
    );
  };
  if (cut)
    return (
      <div class="shredder" aria-label="裁断中">
        <div class="slot" />
        <div class="strips">
          {Array.from({ length: 14 }, (_, i) => (
            <i key={i} style={{ '--i': i, '--d': `${(i * 7) % 5}` }}>
              <span>{v}</span>
            </i>
          ))}
        </div>
      </div>
    );
  return (
    <>
      <textarea
        id="note"
        rows={x.shred ? 6 : 3}
        maxLength={2000}
        value={v}
        placeholder={x.ph}
        aria-label="記入欄"
        onInput={(e) => change(e.currentTarget.value)}
      />
      {x.back && <BackPicker d={d} set={setD} date={date} setDate={setDate} />}
      <Btn id="submit" disabled={!v.trim() || (d !== 0 && !due)} onClick={submit} sub={x.shred ? '保存されません' : 'この端末の中だけに残ります'}>
        {x.shred ? '裁断する' : '提出する'}
      </Btn>
      <Btn kind="text" onClick={() => done()}>
        書かずに、頭の中で済ませた
      </Btn>
    </>
  );
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Photo({ open, done }: ModeProps<'photo'>) {
  const [img, setImg] = useState('');
  const [err, setErr] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const take = async (f?: File) => {
    if (!f) return;
    try {
      setErr(false);
      setImg(await shrink(f));
      open(0.8);
      play('stamp');
    } catch {
      setErr(true);
    }
  };
  const save = async () => {
    const id = newId();
    await saveImage(id, img);
    done({ img: id });
  };
  return (
    <>
      <input ref={file} id="camera" type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.currentTarget.files?.[0])} />
      {img && <img class="evidence" src={img} alt="撮影した証拠品" />}
      {err && <p class="tip">この画像は読み込めませんでした。別の写真で試してください。</p>}
      {img ? (
        <div class="pair">
          <Btn kind="line" onClick={() => file.current!.click()}>
            撮り直す
          </Btn>
          <Btn id="submit" onClick={save}>
            証拠として提出
          </Btn>
        </div>
      ) : (
        <Btn id="start" onClick={() => file.current!.click()} sub="写真はこの端末の中だけに残ります">
          撮影する
        </Btn>
      )}
      <Btn kind="text" onClick={() => done()}>
        撮らずに、よく見た
      </Btn>
    </>
  );
}

function Draw({ open, done }: ModeProps<'draw'>) {
  const [d, setD] = useState('');
  const save = async () => {
    const id = newId();
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 660;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 900, 660);
    g.scale(3, 3);
    g.lineWidth = 4;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#15161b';
    g.stroke(new Path2D(d));
    await saveImage(id, c.toDataURL('image/png'));
    done({ img: id });
  };
  return (
    <>
      <Pad
        h={220}
        width={4}
        label="絵を描く面"
        onChange={(p) => {
          setD(p);
          open(Math.min(0.9, p.length / 3000));
        }}
      />
      <Btn id="submit" disabled={!d} onClick={save}>
        完成とする
      </Btn>
      <Btn kind="text" onClick={() => done()}>
        紙に描いた
      </Btn>
    </>
  );
}

function Coin({ x, open, done }: ModeProps<'coin'>) {
  const [r, setR] = useState<'' | 'spin' | 'heads' | 'tails'>('');
  const toss = () => {
    setR('spin');
    play('coin');
    buzz('light');
    setTimeout(
      () => {
        setR(Math.random() < 0.5 ? 'heads' : 'tails');
        play('stamp');
        buzz('heavy');
        open(0.8);
      },
      reduced() ? 100 : 1500,
    );
  };
  const fixed = r === 'heads' || r === 'tails';
  return (
    <>
      <button type="button" id="coin" class={`coin ${r}`} disabled={r !== ''} onClick={toss} aria-label="硬貨を投げる">
        <span>{r === 'tails' ? '裏' : '表'}</span>
      </button>
      <p class="big word" aria-live="polite">
        <b>{fixed ? x[r] : r === 'spin' ? '……' : '硬貨に触れて、投げよ'}</b>
        {fixed && <span>{r === 'heads' ? '表' : '裏'}が出ました</span>}
      </p>
      {fixed && (
        <Btn id="submit" onClick={() => done({ note: `${r === 'heads' ? '表' : '裏'}：${x[r]}` })}>
          受け入れた
        </Btn>
      )}
    </>
  );
}

const Done = ({ done }: ModeProps<'done'>) => (
  <Btn id="submit" onClick={() => done()}>
    執行した
  </Btn>
);

function Mode(p: { x: Ex } & Omit<ModeProps<'done'>, 'x'>) {
  const { x, ...r } = p;
  switch (x.k) {
    case 'timer':
      return <Timer x={x} {...r} />;
    case 'count':
      return <Count x={x} {...r} />;
    case 'hold':
      return <Hold x={x} {...r} />;
    case 'breath':
      return <Breath x={x} {...r} />;
    case 'steps':
      return <Steps x={x} {...r} />;
    case 'face':
      return <Face x={x} {...r} />;
    case 'voice':
      return <Meter x={x} {...r} />;
    case 'shake':
      return <Meter x={x} {...r} />;
    case 'write':
      return <Write x={x} {...r} />;
    case 'photo':
      return <Photo x={x} {...r} />;
    case 'draw':
      return <Draw x={x} {...r} />;
    case 'coin':
      return <Coin x={x} {...r} />;
    case 'done':
      return <Done x={x} {...r} />;
  }
}

export function Exec(p: { t: string; how: string; x: Ex; bars: number[]; view: number; head?: ComponentChildren; onDone: (r: Result) => void; onQuit: () => void; quit?: string }) {
  const [spread, setSpread] = useState(0);
  const [rattle, setRattle] = useState(false);
  const fired = useRef(false);
  const done = useCallback((r: Result = {}) => {
    if (fired.current) return;
    fired.current = true;
    p.onDone(r);
  }, []);
  useEffect(() => {
    unlockAudio();
    void keepAwake(true);
    return () => {
      // 中止したあとに、残っていた時計が完了を告げないようにする
      fired.current = true;
      void keepAwake(false);
    };
  }, []);
  return (
    <main class="exec">
      <div class="window">
        <Scene bars={p.bars} view={p.view} spread={spread} rattle={rattle} />
        {p.head}
      </div>
      <div class="sill" />
      <section class="paper">
        <h1 class="yoko">
          <Phrases t={p.t} />
        </h1>
        <p class="how">{p.how}</p>
        <Mode x={p.x} open={setSpread} rattle={setRattle} done={done} />
        <Btn kind="text" id="quit" onClick={p.onQuit}>
          {p.quit ?? '執行を中止する'}
        </Btn>
      </section>
    </main>
  );
}
