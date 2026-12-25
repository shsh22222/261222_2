import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Law, Order } from '../content/orders';
import type { SpecialId } from '../content/special';
import { BAR_STAGES, backAt, complete, dailyOrder, dayKey, dueRemands, findOrder, pick, release, remandId, remandOrder, settle, type Ctx, type Entry, type Remand, type State } from '../engine';
import { unlockAudio } from '../platform/feel';
import { askNotify, canNotify, notifyPending, scheduleRaids, scheduleRemands } from '../platform/notify';
import { skyAt } from '../sky';
import { get, patch, set, useStore } from '../store';
import { initBack, useBack } from './back';
import { DoneView, ReleaseView } from './Done';
import { Exec, type Result } from './Exec';
import { Home } from './Home';
import { Laws } from './Laws';
import { Onboarding } from './Onboarding';
import { Record } from './Record';
import { RemandWrit } from './Remand';
import { viewOf } from './Scene';
import { Settings } from './Settings';
import { SpecialList, SpecialRun } from './Special';
import { Writ } from './Writ';

type Tab = 'home' | 'special' | 'record' | 'laws';
type Flow =
  | null
  | { at: 'writ'; order: Order; seen: string[]; daily?: boolean }
  | { at: 'exec'; order: Order; daily?: boolean }
  | { at: 'remand'; r: Remand }
  | { at: 'special'; id: SpecialId }
  | { at: 'done'; order: Order; entry: Entry; before: number[]; bent: number; released: boolean }
  | { at: 'release' };

const TABS: { id: Tab; mark: string; name: string }[] = [
  { id: 'home', mark: '窓', name: 'いま' },
  { id: 'special', mark: '刑', name: '特別刑' },
  { id: 'record', mark: '録', name: '前科' },
  { id: 'laws', mark: '法', name: '六法' },
];

const ctxOf = (s: State): Ctx => ({ place: s.place, mins: s.mins, now: new Date(), loudOk: s.loudOk, bodyOk: s.bodyOk });

export function App() {
  const s = useStore();
  const [tab, setTab] = useState<Tab>('home');
  const [flow, setFlow] = useState<Flow>(null);
  const [focus, setFocus] = useState<Law | 'rippo' | null>(null);
  const [settings, setSettings] = useState(false);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const view = viewOf(s.releases.length);

  const order = useCallback((seen: string[] = []) => {
    const cur = get();
    const o = pick(cur, ctxOf(cur), Math.random, seen);
    setFlow({ at: 'writ', order: o, seen: [...seen, o.id] });
  }, []);

  useBack(flow !== null, () => {
    if (flow?.at === 'exec') patch({ active: null });
    setFlow(null);
  });

  const signed = s.signedAt !== null;
  const remands = JSON.stringify(s.remands);
  useEffect(() => void (signed && scheduleRemands(get())), [signed, remands]);

  // 夜は用紙も暗くする
  useEffect(() => {
    const f = () => document.documentElement.toggleAttribute('data-night', skyAt(new Date()).night > 0.45);
    f();
    const t = setInterval(f, 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const u = () => unlockAudio();
    addEventListener('pointerdown', u, { capture: true });
    initBack(() => {
      if (tabRef.current === 'home') return false;
      setTab('home');
      return true;
    });
    void scheduleRaids(get());
    if (canNotify)
      void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
        LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
          const cur = get();
          if (!cur.signedAt) return;
          const held = notification.id === 1 && cur.pending ? findOrder(cur, cur.pending.id) : undefined;
          const back = cur.remands.find((r) => r.src === notification.extra?.remand);
          if (held) setFlow({ at: 'writ', order: held, seen: [held.id] });
          else if (back && remandOrder(cur, back)) setFlow({ at: 'remand', r: back });
          else if (notification.id >= 1000) {
            // 通知で命じたものと、開いた先の令状を食い違わせない
            const o = findOrder(cur, String(notification.extra?.order));
            if (o) setFlow({ at: 'writ', order: o, seen: [o.id] });
            else order();
          }
        }),
      );
    return () => removeEventListener('pointerdown', u, { capture: true });
  }, []);

  useEffect(() => scrollTo(0, 0), [tab, flow?.at]);

  if (!s.signedAt) return <Onboarding s={s} onEnd={() => order()} />;

  const home = () => {
    setFlow(null);
    setTab('home');
  };
  const close = (r: Remand, end: 'done' | 'lapse') => {
    const cur = get();
    const o = remandOrder(cur, r);
    if (!o) return home();
    const out = settle(cur, r, end, new Date());
    set(out.state);
    const told = end === 'done' ? o : ({ ...o, th: 'letgo', why: '手放すことも、決定である。約束を抱え続けるかどうかまで、あなたが決めてよい。' } as const);
    setFlow({ at: 'done', order: { ...told, t: out.entry.text ?? o.t }, entry: out.entry, before: cur.bars, bent: out.bent, released: out.released });
  };
  const finish = (o: Order, r: Result, last = true, daily = false) => {
    const cur = get();
    const back = cur.remands.find((x) => remandId(x) === o.id);
    if (back) return close(back, 'done');
    const known = findOrder(cur, o.id);
    const custom = o.id.startsWith('my-') || !known;
    const out = complete(cur, { id: o.id, law: o.law, text: custom ? o.t : undefined, note: r.note, img: r.img, daily }, new Date());
    const { note, back: due } = r;
    set(note && due ? { ...out.state, remands: [...out.state.remands, { src: out.entry.n, at: out.entry.at, due }] } : out.state);
    if (note && due) void askNotify().then(() => scheduleRemands(get()));
    if (last) setFlow({ at: 'done', order: o, entry: out.entry, before: cur.bars, bent: out.bent, released: out.released });
  };

  if (flow?.at === 'writ') {
    const { order: o, seen, daily } = flow;
    return (
      <Writ
        key={o.id}
        s={s}
        order={o}
        round={seen.length - 1}
        view={view}
        daily={daily}
        onAccept={() => {
          patch({ active: { id: o.id, ...(daily ? { day: dayKey(new Date()) } : {}) } });
          setFlow({ at: 'exec', order: o, daily });
        }}
        onAppeal={() => order(seen)}
        onDefer={(min) => {
          const due = Date.now() + min * 60_000;
          patch({ pending: { id: o.id, due } });
          void notifyPending(new Date(due));
          home();
        }}
        onRefuse={(ban) => {
          set((x) => ({ ...x, banned: ban ? [...x.banned, o.id] : x.banned, pending: x.pending?.id === o.id ? null : x.pending }));
          home();
        }}
      />
    );
  }
  if (flow?.at === 'remand') {
    const { r } = flow;
    const o = remandOrder(s, r);
    if (o)
      return (
        <RemandWrit
          s={s}
          r={r}
          order={o}
          view={view}
          onAccept={() => {
            patch({ active: { id: o.id } });
            setFlow({ at: 'exec', order: o });
          }}
          onExtend={(d) => {
            set((x) => ({ ...x, remands: x.remands.map((y) => (y.src === r.src ? { ...y, due: backAt(d, new Date()).getTime(), ext: true } : y)) }));
            home();
          }}
          onLapse={() => close(r, 'lapse')}
        />
      );
  }
  if (flow?.at === 'exec') {
    const { order: o, daily } = flow;
    return <Exec t={o.t} how={o.how} x={o.x} bars={s.bars} view={view} onDone={(r) => finish(o, r, true, daily)} onQuit={() => {
      patch({ active: null });
      home();
    }} />;
  }
  if (flow?.at === 'special') return <SpecialRun id={flow.id} s={s} ctx={ctxOf(s)} view={view} onEntry={finish} onQuit={() => setFlow(null)} />;
  if (flow?.at === 'done')
    return (
      <DoneView
        order={flow.order}
        entry={flow.entry}
        before={flow.before}
        bent={flow.bent}
        released={flow.released}
        s={s}
        view={view}
        onMore={() => order()}
        onHome={home}
        onLegislate={() => {
          setFlow(null);
          setFocus('rippo');
          setTab('laws');
        }}
        onRelease={() => setFlow({ at: 'release' })}
      />
    );
  if (flow?.at === 'release')
    return (
      <ReleaseView
        s={s}
        view={view}
        onNext={() => {
          if (get().bars.every((b) => b >= BAR_STAGES)) set((x) => release(x, new Date()));
          home();
        }}
      />
    );

  return (
    <div class="shell">
      {tab === 'home' && (
        <Home
          s={s}
          view={view}
          onOrder={() => order()}
          onDaily={() => {
            const o = dailyOrder(new Date());
            setFlow({ at: 'writ', order: o, seen: [o.id], daily: true });
          }}
          onRemand={() => {
            const [r] = dueRemands(get(), Date.now());
            if (r) setFlow({ at: 'remand', r });
          }}
          onActive={() => {
            const o = s.active && findOrder(s, s.active.id);
            if (o) setFlow({ at: 'exec', order: o, daily: s.active?.day === dayKey(new Date()) });
          }}
          onPending={() => {
            const o = s.pending && findOrder(s, s.pending.id);
            if (o) setFlow({ at: 'writ', order: o, seen: [o.id] });
          }}
          onRelease={() => setFlow({ at: 'release' })}
          onLaw={(l) => {
            setFocus(l);
            setTab('laws');
          }}
          onSettings={() => setSettings(true)}
        />
      )}
      {tab === 'special' && <SpecialList onStart={(id) => setFlow({ at: 'special', id })} />}
      {tab === 'record' && <Record s={s} onOrder={() => order()} />}
      {tab === 'laws' && <Laws s={s} focus={focus} />}
      <nav aria-label="主な画面">
        {TABS.map((t) => (
          <button
            type="button"
            key={t.id}
            id={`tab-${t.id}`}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => {
              setFocus(null);
              setTab(t.id);
            }}
          >
            <b aria-hidden="true">{t.mark}</b>
            <span>{t.name}</span>
          </button>
        ))}
      </nav>
      {settings && <Settings s={s} onClose={() => setSettings(false)} />}
    </div>
  );
}
