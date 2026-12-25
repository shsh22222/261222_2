import { LAWS, PARDON, orderById, orders, type BackDay, type Law, type Order, type Place } from './content/orders';
import { sunTimes } from './sky';
import { phrase } from './tate';

export type Severity = 'mild' | 'std' | 'strict';
export type Felt = 1 | 0 | -1;

export interface Entry {
  /** 事件番号（通し） */
  n: number;
  id: string;
  law: Law;
  at: number;
  /** 自作・特別刑など、命令集に無い文面のとき */
  text?: string;
  note?: string;
  img?: string;
  felt?: Felt;
  /** 差戻審の結末。lapse は時効 */
  end?: 'done' | 'lapse';
  /** 差戻審のとき、もとの約束をした日時 */
  from?: number;
}

/** 差戻審：過去の自分が出した命令。本文は持たず、もとの記録か自作の法から引く（記録を消せば、これも消える）。 */
export interface Remand {
  /** もとの事件番号、または自作の法のid */
  src: number | string;
  at: number;
  due: number;
  /** 一度延ばした */
  ext?: true;
}

export interface CustomLaw {
  id: string;
  law: Law;
  t: string;
  sec: number;
}

export interface Release {
  at: number;
  n: number;
}

export interface State {
  v: 1;
  signedAt: number | null;
  sig: string;
  crimes: Law[];
  severity: Severity;
  loudOk: boolean;
  bodyOk: boolean;
  place: Place;
  mins: 1 | 3 | 10;
  log: Entry[];
  banned: string[];
  custom: CustomLaw[];
  pending: { id: string; due: number } | null;
  /** 受諾して、まだ終えていない命令。途中でアプリが落ちても戻れる。dayは一斉命令の日付 */
  active: { id: string; day?: string } | null;
  /** 一度だけ出す知らせのうち、もう見せたもの */
  told: string[];
  remands: Remand[];
  bars: number[];
  releases: Release[];
  dailyDone: string;
  sound: boolean;
  haptic: boolean;
  raid: { on: boolean; from: number; to: number; per: number };
}

export const BAR_STAGES = 3;
export const LEGISLATE_AT = 10;

export const initialState = (): State => ({
  v: 1,
  signedAt: null,
  sig: '',
  crimes: [],
  severity: 'std',
  loudOk: true,
  bodyOk: true,
  place: 'h',
  mins: 3,
  log: [],
  banned: [],
  custom: [],
  pending: null,
  active: null,
  told: [],
  remands: [],
  bars: LAWS.map(() => 0),
  releases: [],
  dailyDone: '',
  sound: true,
  haptic: true,
  raid: { on: false, from: 9, to: 20, per: 2 },
});

/** 控訴できる回数。温情は実質無制限、厳格は一審制。 */
export const appealsOf = (s: Severity) => ({ mild: 99, std: 2, strict: 0 })[s];
/** 拇印がないとき、命令が自動で確定するまでの秒数。0は自動確定なし。 */
export const autoConfirmOf = (s: Severity) => ({ mild: 0, std: 20, strict: 10 })[s];

export interface Ctx {
  place: Place;
  mins: number;
  now: Date;
  loudOk: boolean;
  bodyOk: boolean;
}

export const isDaylight = (now: Date) => {
  const { rise, set } = sunTimes(now);
  const h = now.getHours() + now.getMinutes() / 60;
  return h >= rise && h <= set;
};

/** 声と、人への連絡を控える時間 */
export const isQuiet = (now: Date) => now.getHours() >= 21 || now.getHours() < 7;

/** いまの状況で安全に、すぐできる命令だけを残す。 */
export function eligible(pool: Order[], c: Ctx, banned: string[] = []): Order[] {
  const light = isDaylight(c.now);
  const quiet = isQuiet(c.now);
  return pool.filter(
    (o) =>
      o.at.includes(c.place) &&
      o.m <= c.mins &&
      (!o.day || light) &&
      (!o.loud || (c.loudOk && c.place === 'h' && !quiet)) &&
      (!o.call || !quiet) &&
      (!o.hard || c.bodyOk) &&
      !banned.includes(o.id),
  );
}

export function customAsOrder(c: CustomLaw): Order {
  return {
    id: c.id,
    law: c.law,
    t: c.t,
    how: 'あなた自身が制定した法である。',
    x: c.sec > 0 ? { k: 'timer', sec: c.sec } : { k: 'done' },
    m: c.sec > 180 ? 10 : c.sec > 60 ? 3 : 1,
    at: 'hwor',
    th: 'kant',
    why: '自分で立てた法に、自分で従った。哲学はこれを自律と呼び、自由の別名とした。',
    c: 1,
  };
}

export const allOrders = (s: State): Order[] => [...orders, ...s.custom.map(customAsOrder)];

export const findOrder = (s: State, id: string): Order | undefined => {
  if (id === PARDON.id) return PARDON;
  if (id.startsWith('rm-')) {
    const r = s.remands.find((x) => remandId(x) === id);
    return r && remandOrder(s, r);
  }
  const own = s.custom.find((c) => c.id === id);
  return own ? customAsOrder(own) : orderById.get(id);
};

/** ある集合の「軽くなった」割合。記録が少ないうちは中立に寄せる。 */
export function lightness(log: Entry[], match: (e: Entry) => boolean): number {
  let up = 1;
  let total = 2;
  for (const e of log) {
    if (e.felt === undefined || !match(e)) continue;
    total += 1;
    up += e.felt === 1 ? 1 : e.felt === 0 ? 0.4 : 0;
  }
  return up / total;
}

export function weight(o: Order, s: State, recent: Entry[]): number {
  let w = 1;
  // まだ曲がっていない鉄格子を優先し、開いた自由に偏り続けないようにする
  const bar = s.bars[LAWS.indexOf(o.law)];
  w *= bar >= BAR_STAGES ? 0.35 : 1 + (BAR_STAGES - bar) * 0.25;
  // 本人が認めた「罪状」
  if (s.crimes.includes(o.law)) w *= 1.8;
  // 本人に効いた自由・効いた命令を増やす
  w *= 0.4 + 1.2 * lightness(s.log, (e) => e.law === o.law);
  w *= 0.4 + 1.2 * lightness(s.log, (e) => e.id === o.id);
  // 勇気の要る命令は、慣れるにつれて解禁する
  const need = o.c === 3 ? 12 : o.c === 2 ? 3 : 0;
  if (s.log.length < need) w *= o.c === 3 ? 0.08 : 0.3;
  // 直前と同じ自由は続けない
  if (recent[0]?.law === o.law) w *= 0.25;
  if (recent[1]?.law === o.law) w *= 0.6;
  // 未経験の命令は「自由度」を増やす
  if (!s.log.some((e) => e.id === o.id)) w *= 1.5;
  return w;
}

export type Rng = () => number;

export function pick(s: State, c: Ctx, rng: Rng = Math.random, exclude: string[] = []): Order {
  // 三件目以降、まれに恩赦
  if (s.log.length >= 3 && exclude.length === 0 && rng() < 0.03) return PARDON;

  const recent = s.log.slice(-24).reverse();
  const recentIds = recent.map((e) => e.id);
  const all = eligible(allOrders(s), c, s.banned);
  // 候補が尽きたら条件を一段ずつゆるめる（安全条件はゆるめない）
  const pools = [
    all.filter((o) => !exclude.includes(o.id) && !recentIds.includes(o.id)),
    all.filter((o) => !exclude.includes(o.id)),
    all,
    eligible(orders, c),
  ];

  // 自分で立てた法は、埋もれさせずに早めに一度届ける
  const mine = pools[0].filter((o) => o.id.startsWith('my-') && !s.log.some((e) => e.id === o.id));
  if (mine.length && rng() < 0.4) return mine[0];

  const pool = pools.find((p) => p.length > 0);
  if (!pool) return PARDON;

  const ws = pool.map((o) => weight(o, s, recent));
  let r = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= ws[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 本日の一斉命令。日付だけで決まるので、通信なしで全員に同じ命令が届く。 */
export function dailyOrder(d: Date): Order {
  const pool = orders.filter((o) => o.at === 'hwor' && !o.loud && !o.hard && !o.day && !o.call && o.c < 3);
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  // 一巡するまで重複しないよう、日ごとに互いに素な歩幅で進む
  const step = [37, 31, 29, 23, 19].find((p) => pool.length % p !== 0)!;
  return pool[(day * step) % pool.length];
}

export const remandId = (r: Remand) => `rm-${r.src}`;

/** 過去の自分の言葉を、そのまま命令にする。もとの記録が消えていれば、命令も消える。 */
export function remandOrder(s: State, r: Remand): Order | undefined {
  const base = { id: remandId(r), m: 1, at: 'hwor', th: 'kant', why: '命じたのも、従ったのも、あなたである。哲学はこれを自律と呼び、自由の別名とした。', c: 1 } as const;
  if (typeof r.src === 'string') {
    const own = s.custom.find((c) => c.id === r.src);
    return own && { ...customAsOrder(own), ...base };
  }
  const e = s.log.find((x) => x.n === r.src);
  const x = e && orderById.get(e.id)?.x;
  if (!e?.note || x?.k !== 'write' || !x.back) return undefined;
  return { ...base, law: e.law, t: phrase(e.note), how: x.back.how, x: x.back.sec ? { k: 'timer', sec: x.back.sec } : { k: 'done' } };
}

/** 期日の来た差戻しを、古い順に。 */
export const dueRemands = (s: State, now: number) =>
  s.remands.filter((r) => r.due <= now && remandOrder(s, r)).sort((a, b) => a.due - b.due);

/** 差し戻す日時。今夜は二十時、ほかの日は朝九時。 */
export function backAt(d: Exclude<BackDay, 0 | 'date'> | number, now: Date): Date {
  if (d === 'night') return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 9);
}
export const canTonight = (now: Date) => now.getHours() < 19;

/** 「三日前」のように、暦の日で数える。 */
export function ago(at: number, now: Date): string {
  const d0 = new Date(at);
  const days = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(d0.getFullYear(), d0.getMonth(), d0.getDate())) / 864e5);
  return days <= 0 ? '今日' : days === 1 ? '昨日' : `${kanji(days)}日前`;
}

export const dayLabel = (t: number) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）`;
};

/** 差戻審を終える。従えば鉄格子は一撃で折れ、時効なら一段だけ曲がる。 */
export function settle(s: State, r: Remand, end: 'done' | 'lapse', now: Date): Outcome {
  const o = remandOrder(s, r)!;
  const own = typeof r.src === 'string';
  const when = ago(r.at, now);
  const out = complete(
    { ...s, active: null },
    {
      id: own ? (r.src as string) : o.id,
      law: o.law,
      // 本人の言葉は note に入れる。共有画像には note を載せない
      text: own ? o.t : end === 'done' ? `${when}の|自分の命令に、|従った。` : `${when}の|自分の命令を、|手放した。`,
      note: own ? undefined : s.log.find((e) => e.n === r.src)!.note,
      end,
      from: r.at,
    },
    now,
    end === 'done' ? BAR_STAGES : 1,
  );
  return { ...out, state: { ...out.state, remands: out.state.remands.filter((x) => x.src !== r.src) } };
}

export interface Outcome {
  state: State;
  entry: Entry;
  /** 今回曲がった鉄格子の番号。曲がらなければ -1 */
  bent: number;
  released: boolean;
}

export function complete(
  s: State,
  done: { id: string; law: Law; text?: string; note?: string; img?: string; daily?: boolean; end?: Entry['end']; from?: number },
  now: Date,
  /** 鉄格子を何段階進めるか */
  force = 1,
): Outcome {
  const { daily, ...rest } = done;
  const entry: Entry = { n: (s.log.at(-1)?.n ?? 0) + 1, at: now.getTime(), ...rest };
  for (const k of ['text', 'note', 'img'] as const) if (entry[k] === undefined || entry[k] === '') delete entry[k];
  const i = LAWS.indexOf(done.law);
  const bars = [...s.bars];
  const bent = bars[i] < BAR_STAGES ? i : -1;
  if (bent >= 0) bars[i] = Math.min(BAR_STAGES, bars[i] + force);
  const released = bars.every((b) => b >= BAR_STAGES);
  return {
    entry,
    bent,
    released,
    state: {
      ...s,
      log: [...s.log, entry],
      bars,
      pending: s.pending?.id === done.id ? null : s.pending,
      active: s.active?.id === done.id ? null : s.active,
      remands: s.remands.filter((r) => r.src !== done.id),
      dailyDone: daily ? dayKey(now) : s.dailyDone,
    },
  };
}

/** 出所。窓の景色が変わり、新しい鉄格子が入る。 */
export const release = (s: State, now: Date): State => ({
  ...s,
  bars: LAWS.map(() => 0),
  releases: [...s.releases, { at: now.getTime(), n: s.log.length }],
});

/** 自由度＝実際にやってみせた、互いに異なる行動の数。 */
export const freedomOf = (s: State) => new Set(s.log.filter((e) => e.end !== 'lapse').map((e) => e.id)).size;

export const canLegislate = (s: State) => s.log.length >= LEGISLATE_AT;

/** 記録から言えることを、言えるときだけ一文にする。 */
export function insight(s: State): { law: Law; up: number; total: number } | null {
  const rows = LAWS.map((law) => {
    const rated = s.log.filter((e) => e.law === law && e.felt !== undefined);
    return { law, up: rated.filter((e) => e.felt === 1).length, total: rated.length };
  }).filter((r) => r.total >= 3 && r.up > 0);
  rows.sort((a, b) => b.up / b.total - a.up / a.total || b.total - a.total);
  return rows[0] ?? null;
}

const DIGIT = '〇一二三四五六七八九';
export function kanji(n: number): string {
  if (n === 0) return '〇';
  if (n >= 10000) return String(n);
  const units = ['', '十', '百', '千'];
  return String(n)
    .split('')
    .map((d, i, a) => {
      const u = units[a.length - 1 - i];
      if (d === '0') return '';
      return (d === '1' && u ? '' : DIGIT[+d]) + u;
    })
    .join('');
}

export const reiwa = (d: Date) => {
  const y = d.getFullYear() - 2018;
  return y === 1 ? '元' : kanji(y);
};
export const kanjiDate = (d: Date) => `令和${reiwa(d)}年${kanji(d.getMonth() + 1)}月${kanji(d.getDate())}日`;
export const caseNo = (n: number, d: Date) => `令和${reiwa(d)}年（自）第${kanji(n)}号`;

/** 秒数を「約一分」のような目安にする。 */
export const roughly = (o: Pick<Order, 'm'>) => (o.m === 1 ? '一分以内' : o.m === 3 ? '三分ほど' : '十分ほど');

/** 抜き打ち執行の時刻を、許された時間帯の中でばらけさせて決める。 */
export function raidTimes(raid: State['raid'], from: Date, days: number, rng: Rng = Math.random): Date[] {
  if (!raid.on || raid.to <= raid.from) return [];
  const out: Date[] = [];
  const slot = ((raid.to - raid.from) * 60) / raid.per;
  for (let d = 0; d < days; d++) {
    for (let i = 0; i < raid.per; i++) {
      const min = raid.from * 60 + slot * i + rng() * slot;
      const t = new Date(from.getFullYear(), from.getMonth(), from.getDate() + d, 0, Math.floor(min));
      if (t.getTime() > from.getTime() + 60_000) out.push(t);
    }
  }
  return out;
}
