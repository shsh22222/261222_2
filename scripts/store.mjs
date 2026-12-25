// ストアに出す画像を書き出す。使い方: npm run build && node scripts/store.mjs
// iPhone 6.9インチ: 1320×2868 ／ Google Play: 1080×1920、フィーチャー画像 1024×500
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'error' });
const base = 'http://localhost:4180/';
const DAY = 864e5;
const NOON = '2026-06-10T12:20:00+09:00';
const EVE = '2026-06-10T18:35:00+09:00';
const LAWS = ['karada', 'kokoro', 'kan', 'iku', 'koe', 'kimeru'];
const USED = { karada: ['k02', 'k09'], kokoro: ['c01', 'c07'], kan: ['a03', 'a06'], iku: ['i04', 'i12'], koe: ['e03', 'e11'], kimeru: ['d06', 'd01'] };
const log = (n, at) => Array.from({ length: n }, (_, i) => ({ n: i + 1, id: USED[LAWS[i % 6]][Math.floor(i / 6) % 2], law: LAWS[i % 6], at: Date.parse(at) - (n - i) * DAY * 0.4, felt: 1 }));
const state = (at, n, o = {}) => ({ v: 1, signedAt: Date.parse(at) - 30 * DAY, place: 'h', mins: 3, severity: 'std', bars: [0, 0, 0, 0, 0, 0], log: log(n, at), ...o });
/** 見本の署名（実在の名前ではない） */
const SIG = `M${Array.from({ length: 90 }, (_, k) => { const t = k / 89; return `${(30 + t * 235 + 14 * Math.sin(t * 31)).toFixed(1)} ${(68 - 30 * Math.sin(t * 23) * (1 - 0.4 * t) - 8 * Math.sin(t * 9)).toFixed(1)}`; }).join('L')}`;
const accept = async (p) => {
  await p.click('#pending');
  await p.waitForTimeout(300);
  await p.locator('#thumb').focus();
  await p.keyboard.press('Enter');
  await p.waitForSelector('main.exec');
};

const shots = [
  { cap: ['人間は、自由の刑に', '処せられている。'], at: NOON, s: (t) => state(t, 0), go: async () => {} },
  { cap: ['いまできる命令が、', '一つ下る。'], at: NOON, s: (t) => state(t, 7, { bars: [1, 1, 1, 2, 1, 1], pending: { id: 'i12', due: 0 } }), go: (p) => p.click('#pending') },
  { cap: ['従うたび、', '鉄格子が曲がる。'], at: NOON, s: (t) => state(t, 9, { bars: [2, 1, 2, 2, 1, 2], pending: { id: 'e03', due: 0 } }), go: async (p) => { await accept(p); await p.click('#submit'); await p.clock.runFor(1500); } },
  { cap: ['三日前の自分から、', '令状が届く。'], at: NOON, s: (t) => { const at = Date.parse(t) - 3 * DAY; const l = log(9, t).slice(0, 2); return state(t, 2, { sig: SIG, bars: [2, 1, 2, 2, 1, 1], log: [...l, { n: 3, id: 'd12', law: 'kimeru', at, note: 'イヤホン。まだ欲しいか' }], remands: [{ src: 3, at, due: Date.parse(t) - 1e7 }] }); }, go: (p) => p.click('#remand') },
  { cap: ['六本とも折れば、', '満期出所。'], at: EVE, s: (t) => state(t, 17, { bars: [3, 3, 3, 3, 2, 3], pending: { id: 'e03', due: 0 } }), go: async (p) => { await accept(p); await p.click('#submit'); await p.clock.runFor(1200); await p.click('#release'); await p.clock.runFor(1500); } },
  { cap: ['時間のある日は、', '特別刑。'], at: NOON, s: (t) => state(t, 9), go: (p) => p.click('#tab-special') },
  { cap: ['十回従えば、', '法を書く側へ。'], at: NOON, s: (t) => state(t, 12), go: async (p) => { await p.click('#tab-laws'); await p.click('#legislate'); await p.fill('#law-text', '湯が沸くまで、窓の外を見よ。'); await p.locator('#law-text').blur(); } },
];

const browser = await chromium.launch();
const font = `data:font/woff2;base64,${readFileSync('src/fonts/mincho-base.woff2').toString('base64')}`;
/** 端末ごとの大きさ。w,h=書き出し寸法、vw=アプリの表示幅（高さは下端まで届くように決める） */
const kinds = [
  { dir: 'store/ios-6.9', w: 1320, h: 2868, vw: 402, cap: 112, pad: 120 },
  { dir: 'store/android', w: 1080, h: 1920, vw: 392, cap: 92, pad: 88 },
];
const EDGE = 14;
const listed = new Set(readFileSync('src/fonts/chars.txt', 'utf8'));

async function shoot(k, i) {
  const s = shots[i];
  const missing = [...s.cap.join('')].filter((c) => !listed.has(c));
  if (missing.length) throw new Error(`書体にない字：${missing.join('')}`);
  const head = Math.round(k.cap * 4.4);
  const sw = k.w - k.pad * 2;
  const vh = Math.ceil(((k.h - head - EDGE) * k.vw) / (sw - EDGE * 2));
  const c = await browser.newContext({ viewport: { width: k.vw, height: vh }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'ja-JP', timezoneId: 'Asia/Tokyo' });
  const p = await c.newPage();
  await p.clock.install({ time: new Date(s.at) });
  await p.addInitScript((v) => localStorage.setItem('jiyu-no-kei', v), JSON.stringify(s.s(s.at)));
  await p.goto(base);
  await p.waitForSelector('main');
  await p.evaluate(() => document.fonts.ready);
  await s.go(p);
  await p.waitForTimeout(900);
  const img = (await p.screenshot()).toString('base64');
  await c.close();

  const f = await browser.newPage({ viewport: { width: k.w, height: k.h } });
  await f.setContent(`<style>@font-face{font-family:M;src:url(${font})}*{margin:0}body{width:${k.w}px;height:${k.h}px;overflow:hidden;background:#d7301f;color:#fff;font:900 ${k.cap}px/1.28 M}
    h1{font:inherit;height:${head}px;box-sizing:border-box;padding:${k.cap * 1.05}px ${k.pad}px 0;white-space:pre}img{display:block;width:${sw}px;margin-left:${k.pad}px;border:${EDGE}px solid #14161c;border-bottom:0;border-radius:64px 64px 0 0;box-sizing:border-box}</style><h1></h1><img src="data:image/png;base64,${img}">`);
  await f.evaluate((t) => { document.querySelector('h1').textContent = t; return Promise.all([document.fonts.ready, document.querySelector('img').decode()]); }, s.cap.join('\n'));
  await f.screenshot({ path: `${k.dir}/${i + 1}.jpg`, type: 'jpeg', quality: 92 });
  const over = await f.evaluate(() => document.querySelector('h1').scrollWidth - innerWidth);
  if (over > 0) throw new Error(`${k.dir}/${i + 1}: 見出しがはみ出している`);
  await f.close();
}

async function feature() {
  const c = await browser.newContext({ viewport: { width: 1024, height: 500 } });
  const f = await c.newPage();
  await f.setContent(`<style>@font-face{font-family:M;src:url(${font})}*{margin:0}body{width:1024px;height:500px;overflow:hidden;position:relative;background:#1b6fd2}
    svg{position:absolute;inset:0}h1{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);writing-mode:vertical-rl;white-space:nowrap;font:900 88px/1 M;letter-spacing:.04em;background:#fff;color:#14161c;padding:34px 40px}</style>
    <svg viewBox="0 0 1024 500"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#1b6fd2"/><stop offset="1" stop-color="#63aef2"/></linearGradient></defs><rect width="1024" height="500" fill="url(#g)"/>
    <path d="M0 395Q260 320 540 385T1024 350V500H0Z" fill="#8fbf6e"/><path d="M0 445Q300 380 620 435T1024 415V500H0Z" fill="#5a9d45"/><circle cx="350" cy="130" r="44" fill="#d7301f"/>
    ${[70, 190, 310, 714, 834, 954].map((x, i) => { const d = (i < 3 ? -1 : 1) * [0, 16, 56, 56, 16, 0][i]; const p = `M${x} -10C${x} 110 ${x + d} 120 ${x + d} 250S${x} 390 ${x} 510`; return `<path d="${p}" stroke="#1d2027" stroke-width="34" fill="none"/><path d="${p}" transform="translate(-4)" stroke="#3a3f4d" stroke-width="18" fill="none"/><path d="${p}" transform="translate(-9)" stroke="#7d8494" stroke-width="4" fill="none"/>`; }).join('')}</svg><h1>自由の刑</h1>`);
  await f.evaluate(() => document.fonts.ready);
  await f.screenshot({ path: 'store/feature-1024x500.png' });
  await c.close();
}

for (const k of kinds) mkdirSync(k.dir, { recursive: true });
const jobs = kinds.flatMap((k) => shots.map((_, i) => () => shoot(k, i)));
await feature();
while (jobs.length) await Promise.all(jobs.splice(0, 4).map((j) => j()));
await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log('ストア用の画像を store/ に書き出しました');
process.exit(0);
