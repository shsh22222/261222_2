/** 縦書きの組版。画面と共有画像の両方で使う。 */
export const LEAD = 1.42;

/**
 * 文節「|」を保ちながら、一列に per 字まで詰める。
 * 一列に入りきらない長い文節だけは字の途中で折る。句読点は行頭に来させない。
 */
export function columns(t: string, per: number): string[] {
  const out = [''];
  for (const p of t.split('|')) {
    if (out.at(-1) && out.at(-1)!.length + p.length > per) out.push('');
    for (const ch of p) {
      if (out.at(-1)!.length >= per && !'、。」）'.includes(ch)) out.push('');
      out[out.length - 1] += ch;
    }
  }
  return out;
}

/** 幅 w・高さ h に収まる、いちばん大きな字の大きさと列。文節が割れない大きさを優先する。 */
export function fit(t: string, w: number, h: number, max = 54, min = 20): { size: number; cols: string[] } {
  // 句読点は列の終わりにぶら下がるので、半字と数える
  const len = (c: string) => c.length - (/[、。]$/.test(c) ? 0.5 : 0);
  const longest = Math.max(...t.split('|').map((p) => Math.floor(len(p))));
  let split: { size: number; cols: string[] } | null = null;
  for (let size = max; size >= min; size--) {
    // 用紙が縦に長くても、一列は十字前後までにして読みやすさを保つ
    const per = Math.min(Math.floor(h / size), Math.max(10, longest));
    if (per < 1) continue;
    const cols = columns(t, per);
    if (cols.length * size * LEAD > w || cols.some((c) => len(c) * size > h)) continue;
    if (per >= longest) return { size, cols };
    split ??= { size, cols };
  }
  return split ?? { size: min, cols: columns(t, Math.max(1, Math.floor(h / min))) };
}

/** 句読点を、縦書きの折り返し位置にする。 */
export const phrase = (t: string) =>
  t
    .replaceAll('|', '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([、。])(?=.)/g, '$1|');
