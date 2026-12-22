/**
 * 窓の外の空。端末の時計から、日の出・日の入りと色を求める。
 * 位置情報は使わず、本州付近（北緯35度）の太陽の動きで近似する。
 */
const LAT = (35 * Math.PI) / 180;
const NOON = 11.75;

export function sunTimes(d: Date): { rise: number; set: number } {
  const start = Date.UTC(d.getFullYear(), 0, 0);
  const doy = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 864e5;
  const decl = ((-23.44 * Math.PI) / 180) * Math.cos((2 * Math.PI * (doy + 10)) / 365);
  const half = (Math.acos(-Math.tan(LAT) * Math.tan(decl)) * 12) / Math.PI;
  return { rise: NOON - half, set: NOON + half };
}

export type Rgb = [number, number, number];
const hex = (s: string): Rgb => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as Rgb;
export const css = (c: Rgb) => `rgb(${c.map(Math.round).join(' ')})`;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t) as Rgb;

interface Tone {
  top: Rgb;
  mid: Rgb;
  low: Rgb;
  /** 地上の明るさ 0〜1 */
  lit: number;
}
const tone = (top: string, mid: string, low: string, lit: number): Tone => ({ top: hex(top), mid: hex(mid), low: hex(low), lit });

const NIGHT = tone('#0a1236', '#1a2a63', '#35488a', 0.12);
const DAWN = tone('#3b5bb0', '#f0a08c', '#ffd9a3', 0.55);
const DAY = tone('#1f78d8', '#62b2f2', '#cfecff', 1);
const DUSK = tone('#3f3f96', '#ea6a55', '#ffc26e', 0.45);

export interface Sky extends Tone {
  /** 太陽の高さ -1〜1（0が地平線） */
  sun: number;
  /** 太陽（夜は月）の横位置 0〜1 */
  x: number;
  night: number;
}

export function skyAt(d: Date): Sky {
  const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  const { rise, set } = sunTimes(d);
  const keys: [number, Tone][] = [
    [rise - 1.4, NIGHT],
    [rise + 0.1, DAWN],
    [rise + 1.8, DAY],
    [set - 1.6, DAY],
    [set - 0.05, DUSK],
    [set + 1.3, NIGHT],
  ];
  let t: Tone = NIGHT;
  for (let i = 0; i < keys.length - 1; i++) {
    const [h0, a] = keys[i];
    const [h1, b] = keys[i + 1];
    if (h >= h0 && h <= h1) {
      const p = (h - h0) / (h1 - h0);
      t = { top: mix(a.top, b.top, p), mid: mix(a.mid, b.mid, p), low: mix(a.low, b.low, p), lit: a.lit + (b.lit - a.lit) * p };
    }
  }
  const up = h >= rise && h <= set;
  const p = up ? (h - rise) / (set - rise) : ((h - set + 24) % 24) / (24 - (set - rise));
  return { ...t, sun: up ? Math.sin(p * Math.PI) : -Math.sin(p * Math.PI), x: p, night: Math.max(0, 1 - t.lit * 2.2) };
}
