import { useEffect, useState } from 'preact/hooks';
import { caseNo, kanji, kanjiDate, type Entry } from '../engine';
import { canShareImage, download, shareData } from '../platform/share';
import { css, skyAt } from '../sky';
import { columns, fit, LEAD } from '../tate';
import { Btn, Sheet } from './bits';

const W = 1080;
const H = 1350;
const MINCHO = '"Mincho", "Hiragino Mincho ProN", serif';
const GOTHIC = '"Gothic", "Hiragino Sans", sans-serif';

const TURN = new Set([...'ー―—（）「」『』…‥〜→']);
const SMALL = new Set([...'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ']);

/** 縦書きを一字ずつ置く。 */
function vertical(g: CanvasRenderingContext2D, cols: string[], x: number, y: number, size: number, lead: number) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${size}px ${MINCHO}`;
  cols.forEach((c, i) => {
    [...c].forEach((ch, j) => {
      const cx = x - i * size * lead;
      const cy = y + j * size * 1.06 + size / 2;
      g.save();
      g.translate(cx, cy);
      if ('、。'.includes(ch)) g.translate(size * 0.6, -size * 0.6);
      else if (TURN.has(ch)) g.rotate(Math.PI / 2);
      else if (SMALL.has(ch)) g.translate(size * 0.1, -size * 0.08);
      g.fillText(ch, 0, 0);
      g.restore();
    });
  });
}

function base(at: Date) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sky = skyAt(at);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, css(sky.top));
  gr.addColorStop(0.6, css(sky.mid));
  gr.addColorStop(1, css(sky.low));
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  return { c, g };
}

function bars(g: CanvasRenderingContext2D) {
  [90, 270, 450, 630, 810, 990].forEach((x, i) => {
    const dx = (i < 3 ? -1 : 1) * [20, 60, 130, 130, 60, 20][i];
    for (const [w, col, o] of [[44, '#23262e', 0], [25, '#3a3f4b', -6], [7, '#737b8c', -11]] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x + o, -20);
      g.bezierCurveTo(x + o, H * 0.2, x + dx + o, H * 0.24, x + dx + o, H * 0.5);
      g.bezierCurveTo(x + dx + o, H * 0.76, x + o, H * 0.8, x + o, H + 20);
      g.stroke();
    }
  });
}

function paper(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = 'rgba(8,12,30,.35)';
  g.fillRect(x + 14, y + 18, w, h);
  g.fillStyle = '#fff';
  g.fillRect(x, y, w, h);
  g.strokeStyle = '#15161b';
  g.lineWidth = 3;
  g.strokeRect(x + 26, y + 26, w - 52, h - 52);
}

function stamp(g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.14);
  g.font = `900 ${size}px ${MINCHO}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = g.measureText(t).width + size * 0.7;
  g.strokeStyle = g.fillStyle = '#d7301f';
  g.lineWidth = size * 0.11;
  g.strokeRect(-w / 2, -size * 0.78, w, size * 1.56);
  g.fillText(t, 0, size * 0.04);
  g.restore();
}

function small(g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left', color = '#15161b') {
  g.font = `700 ${size}px ${GOTHIC}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(t, x, y);
}

/** 窓枠の下端に、アプリの名を刻む。 */
function plate(g: CanvasRenderingContext2D) {
  g.fillStyle = '#1d2027';
  g.fillRect(0, H - 84, W, 84);
  g.fillStyle = '#7a8294';
  g.fillRect(0, H - 84, W, 4);
  g.font = `900 38px ${MINCHO}`;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('自由の刑', W / 2, H - 40);
}

async function fonts() {
  try {
    await Promise.all([document.fonts.load(`900 40px "Mincho"`, '自由の刑'), document.fonts.load(`700 30px "Gothic"`, '自由の刑')]);
  } catch {
    /* 端末の書体で描く */
  }
}

export async function writCard(text: string, e: Entry): Promise<string> {
  await fonts();
  const at = new Date(e.at);
  const { c, g } = base(at);
  bars(g);
  paper(g, 110, 80, W - 220, H - 210);
  g.fillStyle = '#15161b';
  const { size, cols } = fit(text, 740, 810 / 1.06, 116, 40);
  const span = (cols.length - 1) * size * LEAD;
  vertical(g, cols, W / 2 + span / 2, 155, size, LEAD);
  small(g, caseNo(e.n, at), 170, H - 246, 30);
  small(g, `${kanjiDate(at)}　自由裁判所`, 170, H - 196, 30);
  stamp(g, e.end === 'lapse' ? '時効' : '執行済', W - 290, H - 340, 78);
  plate(g);
  return c.toDataURL('image/png');
}

export async function releaseCard(n: number, count: number, sig: string, at: Date): Promise<string> {
  await fonts();
  const { c, g } = base(at);
  paper(g, 110, 80, W - 220, H - 210);
  g.fillStyle = '#15161b';
  vertical(g, ['出所証明書'], W - 270, 200, 104, 1.4);
  vertical(g, columns('右の者は、|六つの自由を|取り戻したことを|証明する。', 11), W - 450, 220, 58, 1.7);
  if (sig) {
    g.save();
    g.translate(180, 700);
    g.scale(1.05, 1.05);
    g.lineWidth = 4;
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#15161b';
    g.stroke(new Path2D(sig));
    g.restore();
  }
  small(g, `第${kanji(n)}回　前科${kanji(count)}犯`, 170, H - 246, 32);
  small(g, `${kanjiDate(at)}　自由裁判所`, 170, H - 196, 30);
  stamp(g, '自由', W - 270, H - 330, 96);
  plate(g);
  return c.toDataURL('image/png');
}

type CardProps = { onClose: () => void } & (
  | { kind: 'writ'; text: string; entry: Entry }
  | { kind: 'release'; n: number; count: number; sig: string; at: number }
);

export function CardSheet(p: CardProps) {
  const [img, setImg] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    void (p.kind === 'writ' ? writCard(p.text, p.entry) : releaseCard(p.n, p.count, p.sig, new Date(p.at))).then(setImg);
  }, []);
  const title = p.kind === 'writ' ? '執行済の令状' : '出所証明書';
  const name = p.kind === 'writ' ? `reijo-${p.entry.n}.png` : `shussho-${p.n}.png`;
  return (
    <Sheet title={title} onClose={p.onClose}>
      <div class="card">{img ? <img src={img} alt={title} width={W} height={H} /> : <p>発行しています</p>}</div>
      {canShareImage() ? (
        <Btn disabled={!img} onClick={async () => !(await shareData(img, name, '#自由の刑')) && setMsg('共有できませんでした。画像を長押しして保存してください。')}>
          共有する
        </Btn>
      ) : (
        <Btn disabled={!img} onClick={() => download(img, name)}>
          画像を保存
        </Btn>
      )}
      <p class="tip">{msg || '書いた内容や写真は、画像に含まれません。長押しでも保存できます。'}</p>
    </Sheet>
  );
}
