import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** 規約などのページに、publisher.json の提供者情報を差し込む。 */
function publisher(): Plugin {
  let out = 'dist';
  return {
    name: 'publisher',
    apply: 'build',
    configResolved: (c) => void (out = c.build.outDir),
    closeBundle() {
      const esc = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
      const p = JSON.parse(readFileSync('publisher.json', 'utf8'));
      const dir = join(out, 'legal');
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.html'))) {
        const text = readFileSync(join(dir, f), 'utf8')
          .replaceAll('{{NAME}}', esc(p.name || '公開準備中'))
          .replaceAll('{{CONTACT}}', esc(p.contact || '窓口は公開準備中です。'))
          .replaceAll('{{UPDATED}}', esc(p.updated));
        writeFileSync(join(dir, f), text);
      }
    },
  };
}

/** ビルド結果の一覧から、全ファイルを先読みするService Workerを作る。 */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => void (out = c.build.outDir),
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
      const files = walk(out).filter((f) => !f.endsWith('sw.js') && !f.endsWith('.map'));
      const hash = createHash('sha256');
      for (const f of files.sort()) hash.update(f).update(readFileSync(f));
      const list = files.map((f) => './' + relative(out, f).replaceAll('\\', '/'));
      writeFileSync(
        join(out, 'sw.js'),
        readFileSync('scripts/sw.template.js', 'utf8').replace('__CACHE__', `jiyu-${hash.digest('hex').slice(0, 12)}`).replace("['__FILES__']", JSON.stringify(['./', ...list])),
      );
    },
  };
}

export default defineConfig({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  plugins: [publisher(), offline()],
});
