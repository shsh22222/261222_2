// 店頭に並べる前に、空欄のまま公開しないための関所。
import { existsSync, readFileSync } from 'node:fs';

const p = JSON.parse(readFileSync('publisher.json', 'utf8'));
const v = JSON.parse(readFileSync('package.json', 'utf8')).version;
const gradle = existsSync('android/app/build.gradle') ? readFileSync('android/app/build.gradle', 'utf8') : '';
const pbx = existsSync('ios/App/App.xcodeproj/project.pbxproj') ? readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8') : '';
const checks = [
  [p.name.trim() !== '', 'publisher.json の name（提供者名）が空です'],
  [p.contact.trim() !== '', 'publisher.json の contact（問い合わせ先）が空です'],
  [gradle.includes(`versionName "${v}"`), `Androidの versionName が ${v} と一致しません`],
  [pbx.includes(`MARKETING_VERSION = ${v};`), `iOSの MARKETING_VERSION が ${v} と一致しません`],
  [existsSync('dist/index.html'), 'dist がありません。npm run build を先に実行してください'],
];
const bad = checks.filter(([ok]) => !ok);
bad.forEach(([, m]) => console.error('未完了：' + m));
if (bad.length) process.exit(1);
console.log(`公開前チェック完了（版 ${v}）`);
