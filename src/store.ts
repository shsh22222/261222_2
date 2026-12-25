import { useEffect, useState } from 'preact/hooks';
import { initialState, type State } from './engine';
import { LAWS } from './content/orders';
import { loadText, saveText } from './platform/storage';

const KEY = 'jiyu-no-kei';
let state: State = initialState();
const subs = new Set<() => void>();

/** 保存データは外から来るもの（古い版・手で編集された控え）として、形を確かめてから使う。 */
export function revive(raw: unknown): State {
  const base = initialState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<State>;
  const arr = <T>(v: unknown, ok: (x: any) => boolean): T[] => (Array.isArray(v) ? v.filter(ok) : []);
  const isLaw = (v: unknown) => LAWS.includes(v as never);
  const oneOf = <T>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
  const hour = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 24 ? (v as number) : d);
  return {
    v: 1,
    signedAt: typeof r.signedAt === 'number' ? r.signedAt : null,
    sig: typeof r.sig === 'string' && /^[MLQ0-9 .,-]*$/.test(r.sig) ? r.sig : '',
    crimes: arr(r.crimes, isLaw),
    severity: oneOf(r.severity, ['mild', 'std', 'strict'] as const, base.severity),
    loudOk: typeof r.loudOk === 'boolean' ? r.loudOk : base.loudOk,
    bodyOk: typeof r.bodyOk === 'boolean' ? r.bodyOk : base.bodyOk,
    place: oneOf(r.place, ['h', 'w', 'o', 'r'] as const, base.place),
    mins: oneOf(r.mins, [1, 3, 10] as const, base.mins),
    log: arr(r.log, (e) => e && typeof e.id === 'string' && isLaw(e.law) && typeof e.at === 'number' && typeof e.n === 'number'),
    banned: arr(r.banned, (x) => typeof x === 'string'),
    custom: arr(r.custom, (c) => c && typeof c.id === 'string' && isLaw(c.law) && typeof c.t === 'string' && typeof c.sec === 'number'),
    pending: r.pending && typeof r.pending.id === 'string' && typeof r.pending.due === 'number' ? r.pending : null,
    active: r.active && typeof r.active.id === 'string' ? { id: r.active.id, ...(typeof r.active.day === 'string' ? { day: r.active.day } : {}) } : null,
    told: arr(r.told, (x) => typeof x === 'string'),
    remands: arr(r.remands, (x) => x && (typeof x.src === 'number' || typeof x.src === 'string') && typeof x.at === 'number' && typeof x.due === 'number'),
    bars: LAWS.map((_, i) => {
      const b = Array.isArray(r.bars) ? r.bars[i] : 0;
      return Number.isInteger(b) && b >= 0 && b <= 3 ? b : 0;
    }),
    releases: arr(r.releases, (x) => x && typeof x.at === 'number' && typeof x.n === 'number'),
    dailyDone: typeof r.dailyDone === 'string' ? r.dailyDone : '',
    sound: typeof r.sound === 'boolean' ? r.sound : true,
    haptic: typeof r.haptic === 'boolean' ? r.haptic : true,
    raid: {
      on: r.raid?.on === true,
      from: hour(r.raid?.from, base.raid.from),
      to: hour(r.raid?.to, base.raid.to),
      per: oneOf(r.raid?.per, [1, 2, 3, 4], base.raid.per),
    },
  };
}

export async function boot() {
  try {
    const text = await loadText(KEY);
    if (text) state = revive(JSON.parse(text));
  } catch (e) {
    console.warn('保存データを読めませんでした', e);
  }
}

export const get = () => state;

export function set(next: State | ((s: State) => State)) {
  state = typeof next === 'function' ? next(state) : next;
  void saveText(KEY, JSON.stringify(state));
  subs.forEach((f) => f());
}

export const patch = (p: Partial<State>) => set((s) => ({ ...s, ...p }));

export function useStore(): State {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return state;
}
