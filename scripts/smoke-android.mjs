// Androidの仮想端末（または開発者モードの実機）で、APKを最初から操作して確かめる。
// 使い方: 端末を adb につなぎ、node scripts/smoke-android.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { _android as android, expect } from '@playwright/test';

const ID = 'app.jiyunokei';
const APK = 'android/app/build/outputs/apk/debug/app-debug.apk';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 60_000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync('smoke', { recursive: true });

// 仮想端末のホーム画面などが固まったときの警告が、上にかぶさって操作を奪わないようにする
adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS');
adb('install', '-r', APK);
for (const p of ['POST_NOTIFICATIONS', 'RECORD_AUDIO']) adb('shell', 'pm', 'grant', ID, `android.permission.${p}`);
adb('logcat', '-c');

/** 止まったときに、どこで止まったかを名指しする */
const within = (sec, what, p) => Promise.race([p, sleep(sec * 1000).then(() => Promise.reject(new Error(`${what}が${sec}秒たっても返らない`)))]);
let device;
let page;
const attach = async () => {
  // 前の起動でつないだ相手を引きずらないよう、毎回つなぎ直す
  if (device) await within(10, '切断', device.close()).catch(() => {});
  [device] = await within(20, '端末への接続', android.devices({ omitDriverInstall: true }));
  const view = await within(30, 'WebViewの検出', device.webView({ pkg: ID }));
  page = await within(20, 'WebViewへの接続', view.page());
  await page.waitForSelector('main', { timeout: 20_000 });
};
const launch = async () => {
  const r = adb('shell', 'am', 'start', '-W', '-n', `${ID}/.MainActivity`);
  if (!/Status: ok/.test(r)) console.log('  起動の返事', r.replace(/\s+/g, ' '));
  await sleep(5000); // 最初の空ページにつながると、本物の画面が見えないままになる
  for (let i = 1; ; i++) {
    try {
      return await attach();
    } catch (e) {
      if (i === 3) throw e;
      if (!front().includes(ID)) {
        // WebViewは起動時に Google Play 開発者サービスから書体を読む。その最中にあちらが再起動すると、OSがアプリごと閉じる。
        // アプリ側では防げないので、開き直して続け、記録が残っていることは後の手順で確かめる
        if (!swept()) throw e;
        adb('shell', 'am', 'start', '-W', '-n', `${ID}/.MainActivity`);
        await sleep(5000);
        continue;
      }
      // アプリが前面で動いているのに検査側だけがつながらないときは、つなぎ直す
      console.log(`  つなぎ直し ${i}：${String(e.message).split('\n')[0]}`);
    }
  }
};
let sweeps = 0;
/** 前に見たときより後に、巻き添えで閉じられたか */
const swept = () => {
  const n = adb('logcat', '-d').split('\n').filter((l) => l.includes(`:${ID}/`) && /Killing .*depends on provider com\.google\.android\.gms/.test(l)).length;
  const more = n > sweeps;
  sweeps = n;
  if (more) console.log('  Google Play開発者サービスの再起動に巻き込まれて閉じた。開き直す');
  return more;
};
const front = () => adb('shell', 'dumpsys', 'activity', 'activities').match(/ResumedActivity.*/)?.[0] ?? '';
const shot = (n) => writeFileSync(`smoke/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 60_000 }));
const back = () => adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
const reserved = () => within(15, '予約の一覧', page.evaluate(async () => (await globalThis.Capacitor.Plugins.LocalNotifications.getPending()).notifications.map((n) => n.id)));
/** 予約したときに、端末の設定画面などへ飛ばされていないこと */
const stays = async () => {
  await sleep(1500);
  if (!front().includes(ID)) throw new Error(`アプリの外へ出た：${front()}`);
};
const step = async (name, f) => {
  try {
    await f();
    console.log('✓', name);
  } catch (e) {
    console.log('✘', name, String(e.message ?? e).slice(0, 600));
    try {
      shot('failed');
      const log = adb('logcat', '-d');
      writeFileSync('smoke/logcat.txt', log);
      const near = log.split('\n').filter((l) => /AndroidRuntime|FATAL|ANR in|has died|Force stopping|lowmemorykiller|START u0|Displayed/.test(l) || (l.includes(ID) && /ActivityManager|ActivityTaskManager/.test(l)));
      console.log(near.slice(-40).join('\n'));
    } catch {
      console.log('  端末との接続が切れました');
    }
    throw e;
  }
};

await step('起動して、出頭の画面が出る', async () => {
  await launch();
  await sleep(2500);
  shot('1-launch');
  const top = await page.evaluate(() => {
    const e = document.createElement('i');
    e.style.cssText = 'position:fixed;height:var(--top)';
    document.body.append(e);
    const h = e.offsetHeight;
    e.remove();
    return { h, ua: navigator.userAgent.match(/Chrome\/\d+/)?.[0], w: innerWidth, ih: innerHeight };
  });
  console.log('  表示領域', JSON.stringify(top));
});
await step('罪状、供述、署名を経て、最初の令状が届く', async () => {
  await page.click('#appear');
  await sleep(800);
  shot('2-crimes');
  await page.click('#crime-kan', { force: true });
  await page.click('#next');
  await page.click('#next');
  await page.evaluate(() => {
    const pad = document.querySelector('.pad svg');
    const r = pad.getBoundingClientRect();
    const ev = (t, x, y) => pad.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, isPrimary: true, clientX: r.x + x, clientY: r.y + y, buttons: 1 }));
    ev('pointerdown', 30, 30);
    for (let i = 1; i < 10; i++) ev('pointermove', 30 + i * 14, 30 + i * 6);
    ev('pointerup', 170, 90);
  });
  await page.click('#next');
  await page.click('#first');
  await expect(page.locator('main.writ')).toBeVisible();
  await sleep(1200);
  shot('3-writ');
});
await step('執行猶予にすると、端末に通知が一件予約される', async () => {
  await page.click('#defer');
  await page.locator('dialog button', { hasText: '分' }).first().click();
  await expect(page.locator('main.home')).toBeVisible();
  await expect.poll(reserved).toContain(1);
  await stays();
  shot('4-home');
});
await step('初めての完了画面で抜き打ちを許すと、命令そのものが一週間分予約される', async () => {
  await page.click('#daily');
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
  // 日替わりなので、どの執行方法でも終えられるようにする
  for (const id of ['#start', '#all', '#early', '#coin']) if (await page.locator(id).count()) await page.click(id);
  await sleep(2500);
  for (const t of ['書かずに、頭の中で済ませた', 'もう済んだ', '紙に描いた', '執行した', '受け入れた', '撮らずに、よく見た', '全部済んだ']) {
    const b = page.getByRole('button', { name: t });
    if (!(await page.locator('main.done').count()) && (await b.count())) await b.first().click();
  }
  await expect(page.locator('main.done')).toBeVisible();
  await page.click('#allow-raid');
  await expect.poll(async () => (await reserved()).filter((n) => n >= 1000).length).toBeGreaterThan(3);
  await stays();
  shot('5-raid');
  const body = await page.evaluate(async () => (await globalThis.Capacitor.Plugins.LocalNotifications.getPending()).notifications.find((n) => n.id >= 1000).body);
  console.log('  通知の文面', body);
  expect(body).toMatch(/[ぁ-ん].*。$/);
  await page.click('#home');
  await page.click('#settings');
  await expect(page.locator('#s-raid')).toBeChecked();
});
await step('端末の戻るボタンで、アプリを終えずに設定が閉じる', async () => {
  back();
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('main.home')).toBeVisible();
});
await step('強制終了と再起動を五回くり返しても、猶予と設定が残っている', async () => {
  for (let i = 1; i <= 5; i++) {
    await sleep(800);
    adb('shell', 'am', 'force-stop', ID);
    await sleep(1500);
    const kept = async () => {
      await launch();
      await expect(page.locator('#pending')).toBeVisible();
      expect((await reserved()).filter((n) => n >= 1000).length).toBeGreaterThan(3);
    };
    await kept().catch(async (e) => {
      if (!swept()) throw e;
      await kept();
    });
    console.log(`  ${i}回目 問題なし`);
  }
});
await step('猶予していた命令を受けて、執行の画面に進む', async () => {
  await page.click('#pending');
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main.exec')).toBeVisible();
  await sleep(600);
  shot('6-exec');
});

/** 保存データを書き換えて、読み込み直す */
const edit = async (f, arg) => {
  await page.evaluate(
    async ([src, a]) => {
      const P = globalThis.Capacitor.Plugins.Preferences;
      const s = JSON.parse((await P.get({ key: 'jiyu-no-kei' })).value);
      new Function('s', 'a', src)(s, a);
      await P.set({ key: 'jiyu-no-kei', value: JSON.stringify(s) });
    },
    [f, arg],
  );
  await page.reload();
  await page.waitForSelector('main');
};
const notices = () => page.evaluate(async () => (await globalThis.Capacitor.Plugins.LocalNotifications.getPending()).notifications.filter((n) => n.id >= 100 && n.id < 1000).map((n) => [n.id, n.title, n.body]));
await step('約束を書くと、三日後に差戻審の通知が予約される', async () => {
  await edit("s.active = null; s.pending = { id: 'd12', due: 0 };");
  await page.click('#pending');
  await page.locator('#thumb').focus();
  await page.keyboard.press('Enter');
  await page.fill('#note', 'イヤホン。まだ欲しいか');
  await page.click('#submit');
  await expect(page.locator('#sentback')).toBeVisible();
  await expect.poll(notices).toEqual([[100, '差戻審', '三日前のあなたから、命令が一件。']]);
  shot('7-sentback');
});
await step('期日に通知が実際に届き、触れると差戻審が開く', async () => {
  await edit('s.remands[0].due = Date.now() + a;', 45_000);
  await expect.poll(notices).toHaveLength(1);
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  const t0 = Date.now();
  // 正確な時刻は求めていないので、数分の遅れは許す
  while (!/差戻審/.test(adb('shell', 'dumpsys', 'notification', '--noredact'))) {
    if (Date.now() - t0 > 240_000) throw new Error('四分待っても通知が届かない');
    await sleep(5000);
  }
  console.log(`  届くまで ${Math.round((Date.now() - t0) / 1000)}秒（予約は45秒後）`);
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  await sleep(2500);
  shot('8-notice');
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  const ui = adb('shell', 'cat', '/sdcard/ui.xml');
  const at = ui.match(/text="[^"]*のあなたから、命令が一件。"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (!at) throw new Error('通知の一覧に見つからない');
  const [x1, y1, x2, y2] = at.slice(1).map(Number);
  adb('shell', 'input', 'tap', String((x1 + x2) >> 1), String((y1 + y2) >> 1));
  await expect(page.locator('main.remand')).toContainText('この命令を出したのは、あなたである。', { timeout: 20_000 });
  await sleep(8000); // 裏から戻った直後は、仮想端末の描画が追いつかない
  await expect(page.locator('main.remand')).toBeVisible();
  shot('9-remand');
});

const log = adb('logcat', '-d');
writeFileSync('smoke/logcat.txt', log);
// 画面ができる前にCapacitorが余白を書き込もうとして出す記録。自分で捕まえていて害はない
const harmless = /Error injecting safe area CSS/;
const rows = log.split('\n');
const bad = rows.filter((l) => /E Capacitor\/Console|E Capacitor:/.test(l) && !harmless.test(l));
// 落ちたのがどのアプリかを「Process:」の行で見分ける。端末に入っている別のアプリなら、名前だけ残す
rows.forEach((l, i) => {
  if (!/FATAL EXCEPTION/.test(l)) return;
  const pid = l.trim().split(/\s+/)[2];
  const part = rows.slice(i, i + 60).filter((x) => x.trim().split(/\s+/)[2] === pid && /AndroidRuntime/.test(x));
  const who = part.join('\n').match(/Process: ([^,\s]+)/)?.[1] ?? '不明';
  if (who === '不明' || who.startsWith(ID)) bad.push(...part.slice(0, 20));
  else console.log(`  別のアプリが落ちた：${who}（${l.split('FATAL EXCEPTION:')[1]?.trim()}）`);
});
if (bad.length) {
  console.log(bad.slice(0, 40).join('\n'));
  throw new Error('端末の記録にエラーがあります');
}
console.log('端末の記録にエラーなし');
process.exit(0);
