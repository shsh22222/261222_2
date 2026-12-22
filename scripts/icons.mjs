// アイコンと起動画面を書き出す。使い方: node scripts/icons.mjs
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1024, height: 1024 } });
await p.goto(pathToFileURL('scripts/icon.html').href);

/** part: all=全体 fg=前景だけ bg=背景だけ。inset は余白の割合 */
async function icon(path, size, { part = 'all', inset = 0, round = false } = {}) {
  await p.setViewportSize({ width: size, height: size });
  await p.evaluate(
    ([size, part, inset, round]) => {
      const s = document.getElementById('s');
      const pad = 1024 * inset;
      s.setAttribute('viewBox', `${-pad} ${-pad} ${1024 + pad * 2} ${1024 + pad * 2}`);
      s.setAttribute('width', size);
      s.setAttribute('height', size);
      s.style.borderRadius = round ? '50%' : '0';
      document.getElementById('bg').style.display = part === 'fg' ? 'none' : '';
      document.getElementById('fg').style.display = part === 'bg' ? 'none' : '';
    },
    [size, part, inset, round],
  );
  await p.screenshot({ path, omitBackground: part !== 'all' || round });
}

mkdirSync('public/icons', { recursive: true });
mkdirSync('store', { recursive: true });
for (const n of [180, 192, 512]) await icon(`public/icons/icon-${n}.png`, n);
await icon('public/icons/maskable-512.png', 512, { inset: 0.12 });
await icon('store/icon-1024.png', 1024);

const res = 'android/app/src/main/res';
if (existsSync(res)) {
  for (const [d, legacy, layer] of [['mdpi', 48, 108], ['hdpi', 72, 162], ['xhdpi', 96, 216], ['xxhdpi', 144, 324], ['xxxhdpi', 192, 432]]) {
    await icon(`${res}/mipmap-${d}/ic_launcher.png`, legacy);
    await icon(`${res}/mipmap-${d}/ic_launcher_round.png`, legacy, { round: true });
    // アダプティブアイコンは全面を一枚の背景に描き、切り抜きに任せる
    await icon(`${res}/mipmap-${d}/ic_launcher_background.png`, layer, { inset: 0.22 });
  }
}
const ios = 'ios/App/App/Assets.xcassets';
if (existsSync(ios)) await icon(`${ios}/AppIcon.appiconset/AppIcon-512@2x.png`, 1024);

/** 起動画面は無地の鉄色に、赤い丸だけを置く */
async function splash(path, w, h) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<body style="margin:0;background:#1d2027;display:grid;place-items:center;height:100vh"><i style="width:${Math.min(w, h) * 0.16}px;aspect-ratio:1;border-radius:50%;background:#d7301f"></i>`);
  await p.screenshot({ path });
}
if (existsSync(ios)) for (const f of readdirSync(`${ios}/Splash.imageset`).filter((f) => f.endsWith('.png'))) await splash(`${ios}/Splash.imageset/${f}`, 2732, 2732);
if (existsSync(res))
  for (const d of readdirSync(res).filter((d) => d.startsWith('drawable') && existsSync(`${res}/${d}/splash.png`))) {
    const [w, h] = d.includes('land') ? [960, 540] : d.includes('port') ? [540, 960] : [540, 540];
    await splash(`${res}/${d}/splash.png`, w, h);
  }
await b.close();
