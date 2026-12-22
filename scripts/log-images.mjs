// smoke/ の画面写真を小さくして、実行記録に文字として残す。成果物を取り出せない場所からでも見た目を確かめるため。
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 260, height: 580 } });
for (const f of readdirSync('smoke').filter((f) => f.endsWith('.png')).sort()) {
  await p.setContent(`<body style="margin:0;background:#888"><img style="width:260px;display:block" src="data:image/png;base64,${readFileSync(`smoke/${f}`).toString('base64')}">`);
  await p.evaluate(() => document.querySelector('img').decode());
  console.log(`IMG ${f} ${(await p.screenshot({ type: 'jpeg', quality: 55 })).toString('base64')}`);
}
await b.close();
