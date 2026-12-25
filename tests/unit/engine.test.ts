import { describe, expect, it } from 'vitest';
import { LAWS, orderById, orders, PARDON } from '../../src/content/orders';
import {
  ago, appealsOf, backAt, canLegislate, dueRemands, remandOrder, settle, complete, customAsOrder, eligible, findOrder, freedomOf, initialState, insight, isDaylight,
  kanji, kanjiDate, lightness, pick, raidTimes, release, weight, type Ctx, type Entry, type State,
} from '../../src/engine';
import { skyAt, sunTimes } from '../../src/sky';
import { revive } from '../../src/store';
import { gravitySign, MotionFilter, StepCounter } from '../../src/platform/sensors';

const noon = new Date(2026, 5, 10, 12);
const ctx = (o: Partial<Ctx> = {}): Ctx => ({ place: 'h', mins: 3, now: noon, loudOk: true, bodyOk: true, ...o });
const rng = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const entry = (n: number, id: string, felt?: 1 | 0 | -1): Entry => ({ n, id, law: orderById.get(id)!.law, at: n, ...(felt === undefined ? {} : { felt }) });

describe('命令を選ぶ', () => {
  it('夜・職場・声なし・体に無理なし、の条件を必ず守る', () => {
    const night = new Date(2026, 11, 22, 23);
    const s = initialState();
    const r = rng(7);
    for (let i = 0; i < 3000; i++) {
      const o = pick(s, ctx({ place: 'w', now: night, loudOk: false, bodyOk: false, mins: 1 }), r);
      expect(o.at).toContain('w');
      expect(o.loud || o.hard || o.day).toBeFalsy();
      expect(o.m).toBe(1);
    }
  });

  it('自宅以外では、許可していても声を出させない', () => {
    for (const place of ['w', 'o', 'r'] as const) expect(eligible(orders, ctx({ place, mins: 10 })).some((o) => o.loud)).toBe(false);
  });

  it('控訴した命令は、その審理では二度と出ない', () => {
    const s = initialState();
    const r = rng(3);
    for (let i = 0; i < 300; i++) {
      const a = pick(s, ctx(), r);
      const b = pick(s, ctx(), r, [a.id]);
      const c = pick(s, ctx(), r, [a.id, b.id]);
      expect(new Set([a.id, b.id, c.id]).size).toBe(3);
    }
  });

  it('従えないと決めた命令は出ない', () => {
    const banned = orders.filter((o) => o.law === 'koe').map((o) => o.id);
    const s = { ...initialState(), banned };
    const r = rng(11);
    for (let i = 0; i < 500; i++) expect(pick(s, ctx(), r).law).not.toBe('koe');
  });

  it('夜は、声を出す命令と、人へ連絡する命令を出さない', () => {
    const at = (h: number) => eligible(orders, ctx({ mins: 10, now: new Date(2026, 5, 10, h) }));
    for (const h of [21, 23, 0, 2, 6]) expect(at(h).filter((o) => o.loud || o.call), `${h}時`).toEqual([]);
    for (const h of [7, 12, 20]) expect(at(h).some((o) => o.loud) && at(h).some((o) => o.call), `${h}時`).toBe(true);
  });

  it('自分で立てた法は、早いうちに一度届く', () => {
    let within5 = 0;
    for (let k = 1; k <= 400; k++) {
      let s: State = { ...initialState(), custom: [{ id: 'my-1', law: 'koe', t: '窓を見よ。', sec: 0 }] };
      const r = rng(k * 7919);
      for (let i = 0; i < 5; i++) {
        const o = pick(s, ctx(), r);
        if (o.id === 'my-1') {
          within5++;
          break;
        }
        s = complete(s, { id: o.id, law: o.law }, noon).state;
      }
    }
    expect(within5 / 400).toBeGreaterThan(0.85);
  });

  it('命令をすべて封じても、行き詰まらない', () => {
    const s = { ...initialState(), banned: orders.map((o) => o.id) };
    expect(pick(s, ctx(), rng(5))).toBeDefined();
  });

  it('直近の命令を繰り返さない', () => {
    let s = initialState();
    const r = rng(21);
    for (let i = 0; i < 60; i++) {
      const o = pick(s, ctx({ mins: 10 }), r);
      if (o.id !== PARDON.id) expect(s.log.slice(-20).some((e) => e.id === o.id)).toBe(false);
      s = complete(s, { id: o.id, law: o.law }, new Date(noon.getTime() + i)).state;
    }
  });

  it('罪状に挙げた自由が、多く出る', () => {
    const tally = (s: State) => {
      const r = rng(99);
      let n = 0;
      for (let i = 0; i < 4000; i++) if (pick(s, ctx(), r).law === 'kan') n++;
      return n;
    };
    expect(tally({ ...initialState(), crimes: ['kan'] })).toBeGreaterThan(tally(initialState()) * 1.3);
  });

  it('軽くなった自由は増え、重くなった自由は減る', () => {
    const o = orderById.get('a01')!;
    const log = (f: 1 | -1) => [1, 2, 3, 4, 5].map((n) => entry(n, 'a03', f));
    const up = weight(o, { ...initialState(), log: log(1) }, []);
    const down = weight(o, { ...initialState(), log: log(-1) }, []);
    expect(up).toBeGreaterThan(down * 1.5);
    expect(down).toBeGreaterThan(0);
  });

  it('勇気の要る命令は、慣れるまで控えめになる', () => {
    const o = orderById.get('e01')!;
    const veteran = { ...initialState(), log: Array.from({ length: 20 }, (_, i) => entry(i + 1, 'a03')) };
    expect(weight(o, veteran, [])).toBeGreaterThan(weight(o, initialState(), []) * 5);
  });

  it('記録がなければ中立', () => expect(lightness([], () => true)).toBe(0.5));

  it('厳しさに応じて控訴の回数が変わる', () => expect([appealsOf('strict'), appealsOf('std')]).toEqual([0, 2]));
});

describe('記録', () => {
  it('同じ自由に三度従うと折れ、四度目は曲がらない', () => {
    let s = initialState();
    const bents: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = complete(s, { id: 'k01', law: 'karada' }, noon);
      bents.push(r.bent);
      s = r.state;
    }
    expect(bents).toEqual([0, 0, 0, -1]);
    expect(s.bars[0]).toBe(3);
    expect(freedomOf(s)).toBe(1);
  });

  it('六本すべて折れた瞬間に出所となり、窓が新しくなる', () => {
    let s = initialState();
    let out = false;
    for (const law of LAWS) for (let i = 0; i < 3; i++) ({ state: s, released: out } = complete(s, { id: 'k01', law }, noon));
    expect(out).toBe(true);
    const next = release(s, noon);
    expect(next.bars).toEqual([0, 0, 0, 0, 0, 0]);
    expect(next.releases).toHaveLength(1);
    expect(next.log).toHaveLength(18);
  });

  it('猶予中の命令に従うと、猶予が消える', () => {
    const s = { ...initialState(), pending: { id: 'k01', due: 0 } };
    expect(complete(s, { id: 'k02', law: 'karada' }, noon).state.pending).not.toBeNull();
    expect(complete(s, { id: 'k01', law: 'karada' }, noon).state.pending).toBeNull();
  });

  it('記録を途中で消しても、事件番号は重ならない', () => {
    let s = initialState();
    for (let i = 0; i < 3; i++) s = complete(s, { id: 'k01', law: 'karada' }, noon).state;
    s = { ...s, log: s.log.filter((e) => e.n !== 2) };
    s = complete(s, { id: 'k01', law: 'karada' }, noon).state;
    expect(s.log.map((e) => e.n)).toEqual([1, 3, 4]);
  });

  it('傾向は、三回以上の回答があるまで語らない', () => {
    const s = initialState();
    s.log = [entry(1, 'a01', 1), entry(2, 'a02', 1)];
    expect(insight(s)).toBeNull();
    s.log.push(entry(3, 'a03', 0));
    expect(insight(s)).toEqual({ law: 'kan', up: 2, total: 3 });
  });

  it('十の命令で立法権を得て、自作の法が命令になる', () => {
    const s = initialState();
    expect(canLegislate(s)).toBe(false);
    s.log = Array.from({ length: 10 }, (_, i) => entry(i + 1, 'a01'));
    expect(canLegislate(s)).toBe(true);
    s.custom = [{ id: 'my-1', law: 'koe', t: '歌え。', sec: 60 }];
    expect(findOrder(s, 'my-1')).toEqual(customAsOrder(s.custom[0]));
  });
});

describe('保存データの復元', () => {
  it('往復しても変わらない', () => {
    const s: State = { ...initialState(), signedAt: 1, sig: 'M1 2L3.5 4', crimes: ['kan'], log: [entry(1, 'k01', 1)], bars: [1, 0, 3, 0, 0, 2], custom: [{ id: 'my-1', law: 'koe', t: '歌え。', sec: 0 }] };
    expect(revive(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('壊れた値・悪意ある値を捨てる', () => {
    const s = revive({ sig: '<img onerror=1>', bars: [9, -1, 'x'], log: [null, { id: 1 }, { id: 'k01', law: 'zzz', at: 1, n: 1 }], mins: 7, severity: 'x', raid: { from: 99 }, crimes: ['nope'] });
    expect(s).toEqual(initialState());
  });
  it('何でもない値でも起動できる', () => {
    for (const v of [null, 1, 'x', []]) expect(revive(v)).toEqual(initialState());
  });
});

describe('日付と空', () => {
  it.each([[0, '〇'], [1, '一'], [10, '十'], [12, '十二'], [20, '二十'], [105, '百五'], [340, '三百四十'], [1111, '千百十一']])('%i は %s', (n, t) => expect(kanji(n)).toBe(t));
  it('和暦', () => expect(kanjiDate(new Date(2026, 11, 22))).toBe('令和八年十二月二十二日'));

  it('東京の日の出・日の入りと、二十分以内で合う', () => {
    // 国立天文台の暦：冬至 6:47/16:32、夏至 4:25/19:00
    const w = sunTimes(new Date(2026, 11, 22));
    const j = sunTimes(new Date(2026, 5, 21));
    for (const [a, b] of [[w.rise, 6.78], [w.set, 16.53], [j.rise, 4.42], [j.set, 19.0]]) expect(Math.abs(a - b)).toBeLessThan(0.34);
  });
  it('冬の夕方は、もう外へ出さない', () => {
    expect(isDaylight(new Date(2026, 11, 22, 17, 0))).toBe(false);
    expect(isDaylight(new Date(2026, 5, 21, 17, 0))).toBe(true);
  });
  it('一日のどの時刻でも、空の色が決まる', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const k = skyAt(new Date(2026, 2, 20, Math.floor(h), (h % 1) * 60));
      for (const c of [k.top, k.mid, k.low].flat()) expect(c).toBeGreaterThanOrEqual(0);
      expect(k.lit).toBeLessThanOrEqual(1);
    }
  });
});

describe('抜き打ち執行', () => {
  it('許した時間帯の中だけ、一日あたりの回数を守る', () => {
    const t = raidTimes({ on: true, from: 9, to: 20, per: 3 }, new Date(2026, 5, 1, 0, 0), 7, rng(4));
    expect(t).toHaveLength(21);
    for (const d of t) expect(d.getHours() >= 9 && d.getHours() < 20).toBe(true);
  });
  it('過ぎた時刻は予約しない', () => {
    const now = new Date(2026, 5, 1, 15, 0);
    for (const d of raidTimes({ on: true, from: 9, to: 20, per: 4 }, now, 2, rng(4))) expect(d.getTime()).toBeGreaterThan(now.getTime());
  });
  it('切ってあれば何もしない', () => expect(raidTimes({ on: false, from: 9, to: 20, per: 2 }, noon, 7)).toEqual([]));
});

describe('センサー', () => {
  it('一秒に二歩の揺れを、五十歩と数える', () => {
    const f = new MotionFilter();
    const c = new StepCounter();
    for (let ms = 0; ms < 25_000; ms += 16) {
      const bump = Math.max(0, Math.sin((ms / 500) * 2 * Math.PI)) ** 3 * 5;
      c.push(f.push(0, 0, 9.8 + bump).shake, ms);
    }
    expect(Math.abs(c.steps - 50)).toBeLessThanOrEqual(2);
  });
  it('机に置いただけでは一歩も数えない', () => {
    const f = new MotionFilter();
    const c = new StepCounter();
    for (let ms = 0; ms < 10_000; ms += 16) c.push(f.push(0.02, 0.01, 9.8 + Math.sin(ms) * 0.05).shake, ms);
    expect(c.steps).toBe(0);
  });
  it('伏せたことを、向きの符号が逆の端末でも見分ける', () => {
    const settle = (z: number, sign: number) => {
      const f = new MotionFilter();
      let m = f.push(0, 0, 9.8 * 1);
      for (let i = 0; i < 60; i++) m = f.push(0, 0, z * sign);
      return m.down;
    };
    // Android：表 +9.8／伏せ -9.8、iOSはその逆
    expect(settle(-9.8, gravitySign('Android'))).toBe(true);
    expect(settle(9.8, gravitySign('Android'))).toBe(false);
    expect(settle(9.8, gravitySign('iPhone'))).toBe(true);
    expect(settle(-9.8, gravitySign('iPhone'))).toBe(false);
  });
});

describe('差戻審', () => {
  const d0 = new Date(2026, 11, 22, 21, 30);
  const d3 = new Date(2026, 11, 25, 9, 1);
  const base = (): State => ({
    ...initialState(),
    log: [{ n: 4, id: 'd12', law: 'kimeru', at: d0.getTime(), note: 'イヤホン。\n三日|待つ' }],
    remands: [{ src: 4, at: d0.getTime(), due: backAt(3, d0).getTime() }],
  });

  it('書いた言葉が、期日の朝九時に、そのまま命令になる', () => {
    const s = base();
    expect(new Date(s.remands[0].due)).toEqual(new Date(2026, 11, 25, 9));
    expect(dueRemands(s, d3.getTime() - 120_000)).toEqual([]);
    const [r] = dueRemands(s, d3.getTime());
    expect(remandOrder(s, r)!.t).toBe('イヤホン。| 三日待つ');
    expect(findOrder(s, 'rm-4')!.law).toBe('kimeru');
  });

  it('従えば鉄格子が一撃で折れ、時効なら一段だけ曲がる。どちらも一度きり', () => {
    const s = base();
    const a = settle(s, s.remands[0], 'done', d3);
    const b = settle(s, s.remands[0], 'lapse', d3);
    expect([a.state.bars[5], b.state.bars[5]]).toEqual([3, 1]);
    expect([a.state.remands, b.state.remands]).toEqual([[], []]);
    expect([freedomOf(a.state), freedomOf(b.state)]).toEqual([2, 1]);
    expect(a.entry).toMatchObject({ n: 5, end: 'done', from: d0.getTime(), note: 'イヤホン。\n三日|待つ' });
  });

  it('共有画像に載る文面に、本人の言葉を入れない', () => {
    const s = base();
    for (const end of ['done', 'lapse'] as const) {
      const { text } = settle(s, s.remands[0], end, d3).entry;
      expect(text).toMatch(/^三日前の/);
      expect(text).not.toContain('イヤホン');
    }
  });

  it('もとの記録や法が消えれば、差戻しも届かない', () => {
    expect(dueRemands({ ...base(), log: [] }, d3.getTime())).toEqual([]);
    const own: State = { ...initialState(), remands: [{ src: 'my-1', at: 1, due: 2 }] };
    expect(dueRemands(own, 3)).toEqual([]);
    expect(dueRemands({ ...own, custom: [{ id: 'my-1', law: 'koe', t: '歌え。', sec: 0 }] }, 3)).toHaveLength(1);
  });

  it('自分で立てた法は、先に命令として果たせば、差戻しが消える', () => {
    const s: State = { ...initialState(), custom: [{ id: 'my-1', law: 'koe', t: '歌え。', sec: 0 }], remands: [{ src: 'my-1', at: 1, due: 2 }] };
    expect(complete(s, { id: 'my-1', law: 'koe' }, d0).state.remands).toEqual([]);
  });

  it('経った日を、時刻ではなく暦で数える', () => {
    expect(ago(d0.getTime(), new Date(2026, 11, 22, 23))).toBe('今日');
    expect(ago(d0.getTime(), new Date(2026, 11, 23, 0, 5))).toBe('昨日');
    expect(ago(d0.getTime(), new Date(2027, 0, 1, 9))).toBe('十日前');
  });

  it('壊れた控えの差戻しは捨て、正しいものは残す', () => {
    const ok = { src: 4, at: 1, due: 2 };
    expect(revive({ ...base(), remands: [ok, { src: {}, at: 1, due: 2 }, null, { src: 1 }] }).remands).toEqual([ok]);
  });
});
