import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

const NOON = '2026-06-10T12:00:00+09:00';
const NIGHT = '2026-12-22T22:30:00+09:00';
const KEY = 'jiyu-no-kei';

/** どの試験でも、画面の例外とコンソールのエラーを見逃さない。 */
const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await use(page);
    expect(errors).toEqual([]);
  },
});

const seeded = (o: object = {}) => ({ v: 1, signedAt: 1, place: 'h', mins: 3, severity: 'std', bars: [0, 0, 0, 0, 0, 0], log: [], ...o });
async function open(page: Page, state?: object, at = NOON) {
  await page.clock.install({ time: new Date(at) });
  if (state) await page.addInitScript(([k, s]) => localStorage.getItem(k) ?? localStorage.setItem(k, s), [KEY, JSON.stringify(state)]);
  await page.goto('/');
  await page.waitForSelector('main');
}
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);
/** 指定した命令を、猶予明けとして受けて執行画面まで進む */
async function exec(page: Page, id: string, state: object = {}, at = NOON) {
  await open(page, seeded({ pending: { id, due: 0 }, ...state }), at);
  await page.click('#pending');
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
}
/** 長い時間を早送りする試験では、動きを減らして描画の待ちを省く */
const calm = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' });
const finished = (page: Page) => expect(page.getByText('執行済')).toBeVisible();
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test('初めての人が、出頭から最初の執行まで進める', async ({ page }) => {
  await open(page);
  await page.click('#appear');
  await page.locator('#crime-kan').check({ force: true });
  await expect(page.locator('#next')).toHaveText('1件の罪を認める');
  await page.click('#next');
  await page.click('#next');
  const pad = (await page.locator('.pad svg').boundingBox())!;
  await page.mouse.move(pad.x + 40, pad.y + 40);
  await page.mouse.down();
  await page.mouse.move(pad.x + 160, pad.y + 90, { steps: 8 });
  await page.mouse.up();
  await page.click('#next');
  await page.click('#first');
  await expect(page.locator('main.writ .form')).toBeVisible();
  const s = await saved(page);
  expect(s.crimes).toEqual(['kan']);
  expect(s.sig).toMatch(/^M/);
});

test('拇印は長押しで受諾し、短く触れただけでは進まない', async ({ page }) => {
  await open(page, seeded({ pending: { id: 'e03', due: 0 } }));
  await page.click('#pending');
  const b = (await page.locator('#thumb').boundingBox())!;
  await page.mouse.move(b.x + 50, b.y + 40);
  await page.mouse.down();
  await page.clock.runFor(200);
  await page.mouse.up();
  await expect(page.getByText('もう少し長く押す')).toBeVisible();
  await page.mouse.down();
  await page.clock.runFor(1300);
  await page.mouse.up();
  await expect(page.locator('main.exec')).toBeVisible();
});

test('迷い続けると、二十秒で命令が自動的に確定する', async ({ page }) => {
  await calm(page);
  await open(page, seeded());
  await page.click('#order');
  await page.clock.runFor(19_000);
  await expect(page.locator('main.writ')).toBeVisible();
  await page.clock.runFor(2_000);
  await expect(page.locator('main.exec')).toBeVisible();
});

test('温情では時間切れがなく、厳格では控訴できない', async ({ page }) => {
  await calm(page);
  await open(page, seeded({ severity: 'mild' }));
  await page.click('#order');
  await page.clock.runFor(60_000);
  await expect(page.locator('main.writ')).toBeVisible();
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), severity: 'strict' })), KEY);
  await page.reload();
  await page.click('#order');
  await expect(page.locator('#appeal')).toBeDisabled();
});

test('控訴は二回まで。毎回ちがう命令が出る', async ({ page }) => {
  await open(page, seeded());
  await page.click('#order');
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    seen.add((await page.locator('.sheet-paper .tate p').getAttribute('aria-label'))!);
    if (i < 2) await page.click('#appeal');
  }
  expect(seen.size).toBe(3);
  await expect(page.locator('#appeal')).toBeDisabled();
});

test('従わない・二度と出さない・猶予する、に罰がない', async ({ page }) => {
  await open(page, seeded({ pending: { id: 'e01', due: 0 } }));
  await page.click('#pending');
  await page.click('#refuse');
  await page.getByRole('button', { name: 'この命令は、二度と出さない' }).click();
  expect((await saved(page)).banned).toEqual(['e01']);
  await page.click('#order');
  await page.click('#defer');
  await page.getByRole('button', { name: '1時間後' }).click();
  await expect(page.locator('#pending')).toContainText('あと1時間');
  expect((await saved(page)).log).toEqual([]);
});

test('時間の執行は、最後まで計って自動で完了する', async ({ page }) => {
  await calm(page);
  await exec(page, 'a01');
  await page.click('#start');
  await page.clock.runFor(31_000);
  await finished(page);
  expect((await saved(page)).bars[2]).toBe(1);
});

test('一時停止すると時計が止まる', async ({ page }) => {
  await calm(page);
  await exec(page, 'a01');
  await page.click('#start');
  await page.clock.runFor(10_000);
  await page.getByRole('button', { name: '一時停止' }).click();
  await page.clock.runFor(60_000);
  await expect(page.locator('.big b')).toHaveText('20');
  await page.click('#start');
  await page.clock.runFor(21_000);
  await finished(page);
});

test('力ませて放す執行を、三回くり返す', async ({ page }) => {
  await calm(page);
  await exec(page, 'k02');
  const b = (await page.locator('#hold').boundingBox())!;
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(b.x + 80, b.y + 50);
    await page.mouse.down();
    await page.clock.runFor(5_300);
    await expect(page.locator('#hold')).toContainText('放せ');
    await page.mouse.up();
    await page.clock.runFor(8_300);
  }
  await finished(page);
});

test('呼吸の執行が、五回で終わる', async ({ page }) => {
  await calm(page);
  await exec(page, 'c01');
  await page.click('#start');
  await page.clock.runFor(5 * 10_300 + 3_000);
  await finished(page);
});

test('歩数を端末の動きから数える', async ({ page }) => {
  await calm(page);
  await exec(page, 'k13');
  await page.click('#start');
  await page.evaluate(() => {
    const t0 = performance.now();
    setInterval(() => {
      const z = 9.8 + Math.max(0, Math.sin(((performance.now() - t0) / 500) * 2 * Math.PI)) ** 3 * 5;
      const e = new Event('devicemotion') as any;
      e.accelerationIncludingGravity = { x: 0, y: 0, z };
      window.dispatchEvent(e);
    }, 16);
  });
  await page.clock.runFor(12_000);
  const mid = Number(await page.locator('.big b').innerText());
  expect(mid).toBeGreaterThan(18);
  expect(mid).toBeLessThan(28);
  await page.clock.runFor(16_000);
  await finished(page);
});

test('伏せている間だけ時計が進み、持ち上げると脱走になる', async ({ page }) => {
  await calm(page);
  await exec(page, 'a02');
  await page.evaluate(() => {
    (window as any).z = 9.8;
    setInterval(() => {
      const e = new Event('devicemotion') as any;
      e.accelerationIncludingGravity = { x: 0, y: 0, z: (window as any).z };
      window.dispatchEvent(e);
    }, 100);
  });
  await page.click('#start');
  await page.clock.runFor(5_000);
  await expect(page.locator('.big b')).toHaveText('3:00');
  await page.evaluate(() => ((window as any).z = -9.8));
  await page.clock.runFor(3_000);
  await page.clock.fastForward(57_000);
  await page.evaluate(() => ((window as any).z = 9.8));
  await page.clock.runFor(3_000);
  await page.clock.fastForward(27_000);
  await expect(page.getByText('脱走 1回')).toBeVisible();
  await expect(page.locator('.big b')).toHaveText(/^2:0\d$|^1:59$/);
  await page.evaluate(() => ((window as any).z = -9.8));
  await page.clock.runFor(3_000);
  await page.clock.fastForward(125_000);
  await finished(page);
});

test('センサーのない端末でも、手動で最後までできる', async ({ page }) => {
  await exec(page, 'k23');
  await page.click('#start');
  await page.clock.runFor(2_000);
  await expect(page.getByText('この端末では歩数を数えられません')).toBeVisible();
  await page.click('#early');
  await finished(page);
});

test('裁断した文章は、どこにも残らない', async ({ page }) => {
  await exec(page, 'c03');
  await page.fill('#note', '誰にも言えない秘密の心配');
  await page.click('#submit');
  await page.clock.runFor(3_000);
  await finished(page);
  const all = await page.evaluate(() => JSON.stringify({ ...localStorage }) + document.body.innerText);
  expect(all).not.toContain('秘密の心配');
});

test('裁断の途中で中止したら、執行済にならない', async ({ page }) => {
  await exec(page, 'c03');
  await page.fill('#note', '秘密');
  await page.click('#submit');
  await page.click('#quit');
  await page.clock.runFor(5_000);
  await expect(page.locator('main.home')).toBeVisible();
  expect((await saved(page)).log).toEqual([]);
});

test('執行の途中でアプリが落ちても、続きから戻れる', async ({ page }) => {
  await exec(page, 'k22');
  await page.reload();
  await expect(page.locator('#active')).toContainText('噛みしめ');
  await expect(page.locator('#pending')).toHaveCount(0);
  await page.click('#active');
  await page.click('#start');
  await page.click('#early');
  await finished(page);
  await page.click('#home');
  await expect(page.locator('#active')).toHaveCount(0);
  const s = await saved(page);
  expect([s.log.length, s.active, s.pending]).toEqual([1, null, null]);
});

test('自分から中止した命令は、途中扱いで残らない', async ({ page }) => {
  await exec(page, 'k22');
  await page.click('#quit');
  await expect(page.locator('#active')).toHaveCount(0);
  await expect(page.locator('#pending')).toBeVisible();
  await page.click('#pending');
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
  await page.goBack();
  await expect(page.locator('main.home')).toBeVisible();
  await expect(page.locator('#active')).toHaveCount(0);
});

test('十件目をまたいで完了しても、立法権の知らせが一度だけ出る', async ({ page }) => {
  const log = Array.from({ length: 11 }, (_, i) => ({ n: i + 1, id: 'a01', law: 'kan', at: 1 }));
  await exec(page, 'k22', { log });
  await page.click('#start');
  await page.click('#early');
  await expect(page.locator('#to-law')).toBeVisible();
  await expect.poll(async () => (await saved(page)).told).toEqual(['law']);
  await page.click('#to-law');
  await expect(page.locator('#legislate')).toBeInViewport();
});

test('禁止した一斉命令は、ホームからも受けられない', async ({ page }) => {
  await open(page, seeded());
  await page.click('#daily');
  await page.click('#refuse');
  await page.getByRole('button', { name: 'この命令は、二度と出さない' }).click();
  await expect(page.locator('#daily')).toBeDisabled();
  await expect(page.locator('#daily')).toContainText('免除');
});

test('別の命令を猶予すると前の猶予が消えることを、先に知らせる', async ({ page }) => {
  await open(page, seeded({ pending: { id: 'k22', due: 0 } }));
  await page.click('#order');
  await page.click('#defer');
  await expect(page.locator('dialog')).toContainText('奥歯の噛みしめを発見し、直ちに釈放せよ。」は取り消されます');
});

const PROMISE = { log: [{ n: 1, id: 'd12', law: 'kimeru', at: Date.parse('2026-06-07T12:00:00+09:00'), note: 'イヤホン。まだ欲しいか' }] };
const RETURNED = { ...PROMISE, sig: 'M20 60L80 30L140 90L220 40', remands: [{ src: 1, at: Date.parse('2026-06-07T12:00:00+09:00'), due: Date.parse('2026-06-10T09:00:00+09:00') }] };

test('三日の猶予を言い渡すと、三日後に自分の言葉が令状で戻る', async ({ page }) => {
  await exec(page, 'd12');
  await expect(page.locator('.back .tip')).toHaveText('6月13日（土）の朝九時に、あなたの名の令状で届きます。');
  await page.fill('#note', 'イヤホン。まだ欲しいか');
  await page.click('#submit');
  await expect(page.locator('#sentback')).toContainText('6月13日（土）');
  await page.click('#home');
  await expect(page.locator('#remand')).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-06-13T09:05:00+09:00'));
  await page.clock.runFor(21_000);
  await expect(page.locator('#remand')).toContainText('三日前のあなたから');
  await expect(page.locator('#remand')).not.toContainText('イヤホン');
  await page.click('#remand');
  await expect(page.getByRole('heading', { name: 'イヤホン。まだ欲しいか' })).toBeVisible();
  await expect(page.locator('main.remand')).toContainText('この命令を出したのは、あなたである。');
  await page.clock.runFor(60_000);
  await expect(page.locator('main.remand')).toBeVisible();
});

test('裏から戻ると、届いていた差戻審がすぐホームに出る', async ({ page }) => {
  await open(page, seeded({ ...RETURNED, remands: [{ ...RETURNED.remands[0], due: Date.parse('2026-06-10T15:00:00+09:00') }] }));
  await expect(page.locator('#remand')).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-06-10T15:01:00+09:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#remand')).toBeVisible();
});

test('差戻審に従うと鉄格子が一撃で折れ、記録に発令日が残る', async ({ page }) => {
  await open(page, seeded(RETURNED));
  await page.click('#remand');
  await expect(page.locator('.mysign')).toBeVisible();
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
  await page.reload();
  await page.click('#active');
  await page.getByRole('button', { name: '執行した' }).click();
  await expect(page.locator('main.done')).toContainText('折れました');
  expect((await saved(page)).bars).toEqual([0, 0, 0, 0, 0, 3]);
  await page.click('#home');
  await expect(page.locator('#remand')).toHaveCount(0);
  await page.click('#tab-record');
  await expect(page.locator('.log')).toContainText(['発令6/7 → 執行6/10']);
});

test('差戻審は一度だけ延ばせて、時効にもできる', async ({ page }) => {
  await open(page, seeded(RETURNED));
  await page.click('#remand');
  await page.click('#extend');
  await page.getByRole('button', { name: '明日' }).click();
  await expect(page.locator('#remand')).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-06-11T09:05:00+09:00'));
  await page.clock.runFor(21_000);
  await page.click('#remand');
  await expect(page.locator('#extend')).toBeDisabled();
  await page.click('#lapse');
  await page.click('#lapse-yes');
  await expect(page.getByRole('heading', { name: '時効成立' })).toBeVisible();
  const s = await saved(page);
  expect([s.remands, s.bars[5], s.log.length]).toEqual([[], 1, 2]);
});

test('差戻しは取り消せて、もとの記録を消しても消える', async ({ page }) => {
  await open(page, seeded(RETURNED));
  await page.click('#tab-record');
  await expect(page.locator('#waiting')).toContainText('届いています');
  await page.getByRole('button', { name: '取り消す' }).click();
  await expect(page.locator('#waiting')).toHaveCount(0);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(seeded(RETURNED))]);
  await page.reload();
  await page.click('#tab-record');
  await page.locator('.log li button').click();
  await page.getByRole('button', { name: 'この記録を消す' }).click();
  expect((await saved(page)).remands).toEqual([]);
});

test('日付を選んで差し戻せる。過ぎた日や、夜の「今夜」は選べない', async ({ page }) => {
  await exec(page, 'd20', {}, NIGHT);
  await page.fill('#note', '温泉');
  await expect(page.locator('.back')).not.toContainText('今夜');
  await page.fill('#back-date', '2026-12-01');
  await expect(page.locator('#submit')).toBeDisabled();
  await page.fill('#back-date', '2027-02-14');
  await expect(page.locator('.back .tip')).toContainText('2月14日（日）の朝九時');
  await page.click('#submit');
  await finished(page);
  expect((await saved(page)).remands).toEqual([{ src: 1, at: expect.any(Number), due: Date.parse('2027-02-14T09:00:00+09:00') }]);
});

test('長い約束も、差戻審で最後まで読める', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  const note = `${'歯医者に電話する。'.repeat(20)}終わり`;
  await open(page, seeded({ ...RETURNED, log: [{ ...PROMISE.log[0], id: 'd11', note }] }));
  await page.click('#remand');
  await expect(page.locator('.words')).toHaveText(note);
  await noSideScroll(page);
  await page.locator('#lapse').scrollIntoViewIfNeeded();
  await expect(page.locator('#lapse')).toBeInViewport();
});

test('書いたものは記録に残り、あとから消せる', async ({ page }) => {
  await exec(page, 'd06');
  await page.fill('#note', '電車に乗ったら<b>窓</b>を見る');
  await page.click('#submit');
  await page.getByRole('button', { name: '軽くなった' }).click();
  await page.click('#home');
  await page.click('#tab-record');
  await expect(page.locator('.log em')).toHaveText('電車に乗ったら<b>窓</b>を見る');
  expect((await saved(page)).log[0].felt).toBe(1);
  await page.locator('.log li button').click();
  await page.getByRole('button', { name: 'この記録を消す' }).click();
  await expect(page.getByText('まだ、罪のない身です')).toBeVisible();
});

test('撮った空が、証拠品として端末に残る', async ({ page }) => {
  await exec(page, 'a06');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 2000;
    c.height = 1500;
    const g = c.getContext('2d')!;
    g.fillStyle = '#48f';
    g.fillRect(0, 0, 2000, 1500);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.setInputFiles('#camera', { name: 'sky.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('img.evidence')).toBeVisible();
  await page.click('#submit');
  await finished(page);
  await page.reload();
  await page.click('#tab-record');
  await expect(page.locator('.log img')).toHaveAttribute('src', /^data:image\/jpeg/);
});

test('六本目が折れると出所し、窓の景色が変わる', async ({ page }) => {
  await exec(page, 'e03', { bars: [3, 3, 3, 3, 2, 3], sig: 'M1 1L50 50' });
  await page.click('#submit');
  await page.click('#release');
  await expect(page.getByRole('heading', { name: '満期出所' })).toBeVisible();
  await page.click('#next');
  const s = await saved(page);
  expect(s.bars).toEqual([0, 0, 0, 0, 0, 0]);
  expect(s.releases).toHaveLength(1);
});

test('本日の一斉命令は、一日に一度だけ', async ({ page }) => {
  await open(page, seeded());
  await page.click('#daily');
  await expect(page.locator('#appeal')).toBeDisabled();
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
  for (const id of ['#start', '#all', '#early', '#coin']) if (await page.locator(id).count()) await page.click(id);
  await page.clock.runFor(2_500);
  for (const t of ['書かずに、頭の中で済ませた', 'もう済んだ', '紙に描いた', '執行した', '受け入れた', '撮らずに、よく見た']) {
    const b = page.getByRole('button', { name: t });
    if ((await b.count()) && !(await page.getByText('執行済').count())) await b.first().click();
  }
  await finished(page);
  await page.click('#home');
  await expect(page.locator('#daily')).toBeDisabled();
});

test('立法した法が保存され、命令として届く', async ({ page }) => {
  const log = Array.from({ length: 10 }, (_, i) => ({ n: i + 1, id: 'a01', law: 'kan', at: 1 }));
  await open(page, seeded({ log }));
  await page.click('#tab-laws');
  await page.click('#legislate');
  await page.fill('#law-text', '湯が沸くまで、窓の外を見よ。');
  await page.click('#enact');
  await expect(page.locator('.own')).toContainText('湯が沸くまで、窓の外を見よ。');
  const { custom } = await saved(page);
  expect(custom[0].t).toBe('湯が沸くまで、|窓の外を見よ。');
  // 公布した翌朝、自分の名の令状で必ず届く
  await page.clock.setSystemTime(new Date('2026-06-11T09:05:00+09:00'));
  await page.click('#tab-home');
  await page.click('#remand');
  await expect(page.getByRole('heading', { name: '湯が沸くまで、窓の外を見よ。' })).toBeVisible();
});

test('街歩きの刑は、暗くなると執行しない', async ({ page }) => {
  await open(page, seeded(), NIGHT);
  await page.click('#tab-special');
  await page.click('#sp-derive');
  await expect(page.locator('#go')).toHaveCount(0);
  await expect(page.getByText('日の出から日の入りまで')).toBeVisible();
});

test('全身解体の刑を通しで終えると、前科が一件増える', async ({ page }) => {
  await open(page, seeded(), NIGHT);
  await page.click('#tab-special');
  await page.click('#sp-body');
  for (let i = 0; i < 8; i++) await page.click('#early');
  await finished(page);
  expect((await saved(page)).log).toMatchObject([{ id: 'sp-body', law: 'karada' }]);
});

test('三連執行は、三つの自由を一件ずつ記録する', async ({ page }) => {
  await open(page, seeded({ severity: 'mild' }));
  await page.click('#tab-special');
  await page.click('#sp-triple');
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.progress')).toHaveText(`三連のうち${i + 1}`);
    const end = page.getByRole('button', { name: /^(もう済んだ|全部済んだ|執行した|歩き終えた|ここまでで終える|書かずに、頭の中で済ませた)$/ });
    if (await page.locator('#coin').count()) {
      await page.click('#coin');
      await page.clock.runFor(2_000);
      await page.click('#submit');
    } else {
      if (!(await end.count())) await page.click('#start');
      await end.first().click();
      await page.clock.runFor(600);
    }
  }
  await finished(page);
  expect((await saved(page)).log.map((e: any) => e.law)).toEqual(['karada', 'kokoro', 'kimeru']);
});

test('共犯の刑で、選ばれた人の名前が命令に入る', async ({ page }) => {
  await open(page, seeded());
  await page.click('#tab-special');
  await page.click('#sp-party');
  await page.fill('#name-0', 'ゆい');
  await page.fill('#name-1', 'はる');
  await page.getByRole('button', { name: '一人減らす' }).click();
  await page.click('#go');
  await page.clock.runFor(9_000);
  await expect(page.locator('.roulette h1')).toHaveText(/^(ゆい|はる)$/);
  await page.click('#go');
  await expect(page.locator('main.exec')).toBeVisible();
  expect(await page.locator('main.exec').innerText()).not.toContain('{who}');
});

test('ブラウザの「戻る」で、令状と用紙が閉じる', async ({ page }) => {
  await open(page, seeded());
  // 遅い端末で、開いた直後に「戻る」を押してもアプリの外へ抜けないこと
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 });
  await page.click('#settings');
  await page.goBack();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await expect(page.locator('dialog')).toHaveCount(0);
  await page.click('#order');
  await expect(page.locator('main.writ')).toBeVisible();
  await page.goBack();
  await expect(page.locator('main.home')).toBeVisible();
});

test('控えを保存し、消してから復元できる', async ({ page }) => {
  await open(page, seeded({ log: [{ n: 1, id: 'k01', law: 'karada', at: 1 }], bars: [1, 0, 0, 0, 0, 0] }));
  await page.click('#settings');
  const dl = page.waitForEvent('download');
  await page.click('#backup');
  const path = await (await dl).path();
  await page.click('#wipe');
  await page.click('#wipe-yes');
  await expect(page.locator('#appear')).toBeVisible();
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ v: 1, signedAt: 1 })), KEY);
  await page.reload();
  await page.click('#settings');
  await page.setInputFiles('#restore', path);
  await expect(page.getByText('復元しました。前科1犯。')).toBeVisible();
  expect((await saved(page)).bars[0]).toBe(1);
});

test('一度開けば、圏外でも起動する', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#appear')).toBeVisible();
  await page.goto('/legal/privacy.html');
  await expect(page.getByRole('heading', { name: 'プライバシーポリシー' })).toBeVisible();
});

for (const [name, at] of [['昼', NOON], ['夜', NIGHT]] as const)
  test(`読みやすさと操作のしやすさに、重大な違反がない（${name}）`, async ({ page }) => {
    const log = Array.from({ length: 12 }, (_, i) => ({ n: i + 1, id: 'a01', law: 'kan', at: 1.75e12 + i * 1e7, felt: 1 }));
    await open(page, seeded({ log: [...log, { n: 13, id: 'd12', law: 'kimeru', at: Date.parse(at) - 3 * 864e5, note: 'イヤホン。三日待つ' }], sig: RETURNED.sig, remands: [{ src: 13, at: Date.parse(at) - 3 * 864e5, due: Date.parse(at) - 1e6 }], releases: [{ at: 1.75e12, n: 9 }], pending: { id: 'd03', due: 0 }, severity: 'mild' }), at);
    const check = async (label: string) => {
      await page.waitForTimeout(500);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(r.violations.map((v) => `${label} ${v.id}: ${v.nodes.map((n) => n.target).join(' / ')}`)).toEqual([]);
      await noSideScroll(page);
    };
    await check('home');
    for (const t of ['special', 'record', 'laws']) {
      await page.click(`#tab-${t}`);
      await check(t);
    }
    await page.click('#tab-home');
    await page.click('#remand');
    await check('remand');
    await page.goBack();
    await page.click('#settings');
    await check('settings');
    await page.getByRole('button', { name: '閉じる' }).click();
    await page.click('#pending');
    await check('writ');
    await page.locator('#thumb').focus();
    await page.keyboard.press('Enter');
    await check('exec');
    await page.click('#coin');
    await page.clock.runFor(2_000);
    await page.click('#submit');
    await page.clock.runFor(1_200);
    await check('done');
  });

for (const width of [320, 360, 430, 1280])
  test(`幅${width}でも横にはみ出さない`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 400 ? 600 : 900 });
    await open(page, seeded({ pending: { id: 'c12', due: 0 }, severity: 'mild' }));
    await noSideScroll(page);
    for (const t of ['special', 'record', 'laws', 'home']) {
      await page.click(`#tab-${t}`);
      await noSideScroll(page);
    }
    await page.click('#pending');
    await noSideScroll(page);
    await expect(page.locator('#refuse')).toBeVisible();
    await page.locator('#thumb').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.back')).toBeVisible();
    await page.locator('.back label', { hasText: '日付' }).click();
    await noSideScroll(page);
  });
