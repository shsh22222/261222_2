import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAWS, orders, PLACES, plain, RAID_IDS, type Exec } from '../../src/content/orders';
import { bodySteps, confessStep, deriveEnd, deriveSteps, partySteps, specials } from '../../src/content/special';
import { theories } from '../../src/content/theories';
import { dailyOrder, eligible, type Ctx } from '../../src/engine';
import { columns, fit } from '../../src/tate';

const day = new Date(2026, 5, 10, 12);
const night = new Date(2026, 11, 22, 23);
const ctx = (o: Partial<Ctx>): Ctx => ({ place: 'h', mins: 3, now: day, loudOk: true, bodyOk: true, ...o });
const steps = [...deriveSteps, deriveEnd, ...bodySteps, ...partySteps, confessStep];

describe('命令集', () => {
  it('idと文面に重複がない', () => {
    expect(new Set(orders.map((o) => o.id)).size).toBe(orders.length);
    expect(new Set(orders.map((o) => plain(o.t))).size).toBe(orders.length);
  });

  it('どの命令にも、要領・理由・実在する根拠がある', () => {
    for (const o of orders) {
      expect(o.how.length, o.id).toBeGreaterThan(3);
      expect(o.why.length, o.id).toBeGreaterThan(10);
      expect(theories[o.th], o.id).toBeDefined();
      expect(o.at, o.id).toMatch(/^[hwor]+$/);
    }
  });

  it('登録した根拠は、すべてどこかで使われている', () => {
    const used = new Set<string>([...orders.map((o) => o.th), 'sartre', 'sen', 'kant', 'sdt']);
    expect(Object.keys(theories).filter((k) => !used.has(k))).toEqual([]);
  });

  it('命令文は句点で終わる', () => {
    for (const s of [...orders, ...steps]) expect(s.t, s.t).toMatch(/[。」]$/);
  });

  it('所要の目安が、実際の計測時間と食い違わない', () => {
    const sec = (x: Exec) => ('sec' in x ? x.sec : x.k === 'hold' ? x.rounds * (x.tense + x.rest) : 0);
    for (const o of orders) expect(sec(o.x), o.id).toBeLessThanOrEqual(o.m * 60);
  });

  it('目を閉じる命令は、立ったままや移動中の事故を招かない', () => {
    for (const o of orders.filter((o) => o.t.includes('目を閉じ'))) expect(o.at, o.id).not.toContain('o');
  });

  it('外を歩き回る命令は、明るいうちに限る', () => {
    for (const o of orders.filter((o) => o.at === 'o' && o.m === 10)) expect(o.day, o.id).toBe(true);
  });

  it('抜き打ち執行の命令は、どこでも、すぐ、読むだけで従える', () => {
    for (const id of RAID_IDS) {
      const o = orders.find((x) => x.id === id)!;
      expect(o, id).toBeDefined();
      expect([o.at, o.m, o.c], id).toEqual(['hwor', 1, 1]);
      expect(o.loud || o.hard || o.day || o.call, id).toBeFalsy();
      expect(['done', 'timer', 'hold'], id).toContain(o.x.k);
      expect(o.t, id).not.toContain('目を閉じ');
    }
  });

  it('控訴できない場面があるので、要領で控訴を勧めない', () => {
    for (const o of orders) expect(o.how, o.id).not.toContain('控訴');
  });

  it('声を出す執行には、声の印が付いている', () => {
    for (const o of orders.filter((o) => o.x.k === 'voice')) expect(o.loud, o.id).toBe(true);
  });

  it('揺れや歩数を求める執行は、体の負担として除ける', () => {
    const free = orders.filter((o) => (o.x.k === 'shake' || o.x.k === 'steps') && !o.hard).map((o) => o.id);
    expect(free).toEqual([]);
  });

  it('最も厳しい条件でも、どこにいても六つの自由すべてに命令がある', () => {
    for (const p of PLACES)
      for (const law of LAWS) {
        const n = eligible(orders, ctx({ place: p.id, mins: 1, now: night, loudOk: false, bodyOk: false })).filter((o) => o.law === law).length;
        expect(n, `${p.name}・${law}`).toBeGreaterThanOrEqual(2);
      }
  });

  it('本日の一斉命令は、一年間つねに成立し、連日で重ならない', () => {
    let prev = '';
    const seen = new Set<string>();
    for (let i = 0; i < 365; i++) {
      const o = dailyOrder(new Date(2027, 0, 1 + i));
      expect(o).toBeDefined();
      expect(o.id).not.toBe(prev);
      prev = o.id;
      seen.add(o.id);
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it('特別刑は、街歩きに六手以上、共犯に十手以上ある', () => {
    expect(specials.length).toBe(7);
    expect(deriveSteps.length).toBeGreaterThanOrEqual(6);
    expect(partySteps.length).toBeGreaterThanOrEqual(10);
  });
});

describe('縦書き', () => {
  const all = [...orders.map((o) => o.t), ...steps.map((s) => s.t)];

  it('組んでも文字は失われない', () => {
    for (const t of all) for (const per of [5, 8, 12]) expect(columns(t, per).join('')).toBe(plain(t));
  });

  it('標準的な画面で、すべての命令が文節を割らずに収まる', () => {
    for (const t of orders.map((o) => o.t)) {
      const f = fit(t, 236, 300);
      const size = f.size;
      expect(f.cols.length * size * 1.42, t).toBeLessThanOrEqual(236);
      const words = t.split('|');
      expect(words.every((w) => f.cols.some((c) => c.includes(w))), `${t} ${size}`).toBe(true);
      expect(size, t).toBeGreaterThanOrEqual(22);
    }
  });

  it('句読点が行頭に来ない', () => {
    for (const t of all) for (const per of [4, 6, 9]) for (const c of columns(t, per)) expect(c[0]).not.toMatch(/[、。」）]/);
  });
});

describe('書体', () => {
  it('画面に出る字が、同梱した書体にすべて入っている', () => {
    // コメントは画面に出ないので除く
    const has = new Set(readFileSync('src/fonts/chars.txt', 'utf8'));
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(`${d}/${f.name}`) : /\.tsx?$/.test(f.name) ? [`${d}/${f.name}`] : []));
    const miss = new Set(walk('src').flatMap((f) => [...readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')]).filter((c) => c.trim() && !has.has(c)));
    expect([...miss].join(''), '足りなければ scripts/fonts.py を実行し直す').toBe('');
  });
});
