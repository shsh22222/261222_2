import { Capacitor } from '@capacitor/core';
import { get } from '../store';

/** 音は録音素材を使わず、その場で合成する。 */
let ctx: AudioContext | null = null;
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to = freq) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len + 0.05);
}

function noise(at: number, len: number, vol: number, cut: number, kind: BiquadFilterType = 'lowpass') {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = kind;
  f.frequency.value = cut;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t);
}

const sounds = {
  tap: () => noise(0, 0.03, 0.12, 2400),
  gavel: () => {
    for (const at of [0, 0.22]) {
      noise(at, 0.09, 0.5, 900);
      tone(210, at, 0.14, 0.35, 'triangle', 110);
    }
  },
  paper: () => noise(0, 0.22, 0.16, 3200, 'highpass'),
  stamp: () => {
    noise(0, 0.12, 0.7, 500);
    tone(120, 0, 0.18, 0.5, 'sine', 50);
  },
  bend: () => {
    tone(180, 0, 0.7, 0.12, 'sawtooth', 70);
    tone(1240, 0.55, 1.1, 0.1, 'sine', 1200);
    tone(1873, 0.55, 0.8, 0.05, 'sine', 1840);
  },
  bell: () => {
    for (const [f, v] of [[660, 0.22], [1320, 0.09], [1984, 0.05]] as const) tone(f, 0, 2.2, v);
  },
  free: () => {
    [392, 494, 587, 784, 988].forEach((f, i) => {
      tone(f, i * 0.13, 2.4 - i * 0.2, 0.14);
      tone(f * 2, i * 0.13, 1.4, 0.04);
    });
  },
  shred: () => {
    for (let i = 0; i < 14; i++) noise(i * 0.1, 0.12, 0.16, 1400 + (i % 3) * 500, 'bandpass');
  },
  coin: () => {
    tone(2100, 0, 0.5, 0.1);
    tone(3150, 0.02, 0.4, 0.06);
  },
};
export type Sound = keyof typeof sounds;

const patterns = { light: 12, medium: 28, heavy: 55 } as const;
export function buzz(kind: keyof typeof patterns = 'light') {
  if (!get().haptic) return;
  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/haptics').then(({ Haptics, ImpactStyle }) =>
      Haptics.impact({ style: { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy }[kind] }),
    );
    return;
  }
  try {
    navigator.vibrate?.(patterns[kind]);
  } catch {
    /* 振動しない端末 */
  }
}

/** 終了の合図。画面を見ていない人にも届くよう、長めに震わせる。 */
export function alarm() {
  play('bell');
  if (!get().haptic) return;
  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/haptics').then(async ({ Haptics }) => {
      for (let i = 0; i < 3; i++) {
        await Haptics.vibrate({ duration: 300 });
        await new Promise((r) => setTimeout(r, 480));
      }
    });
  } else {
    try {
      navigator.vibrate?.([300, 180, 300, 180, 300]);
    } catch {
      /* 振動しない端末 */
    }
  }
}

export function play(s: Sound) {
  if (get().sound && ctx) sounds[s]();
}

let lock: { release(): Promise<void> } | null = null;
let wanted = false;
async function acquire() {
  try {
    lock = (await (navigator as any).wakeLock?.request('screen')) ?? null;
  } catch {
    lock = null;
  }
}
/** 執行中は画面を消灯させない。 */
export async function keepAwake(on: boolean) {
  wanted = on;
  if (Capacitor.isNativePlatform()) {
    const { KeepAwake } = await import('@capacitor-community/keep-awake');
    await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
    return;
  }
  if (on) await acquire();
  else {
    await lock?.release().catch(() => {});
    lock = null;
  }
}
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (wanted && document.visibilityState === 'visible' && !Capacitor.isNativePlatform()) void acquire();
  });
