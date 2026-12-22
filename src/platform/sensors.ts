/**
 * 端末のセンサー。値はその場で使い捨て、保存も送信もしない。
 * どのセンサーも「使えない」ことがあり、呼び出し側は必ず手動の道を用意する。
 */
type Stop = () => void;

type MotionEventCtor = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iOSでは利用者の操作の直後に呼ぶ必要がある。 */
export async function askMotion(): Promise<boolean> {
  const M = (globalThis as any).DeviceMotionEvent as MotionEventCtor | undefined;
  if (!M) return false;
  if (typeof M.requestPermission !== 'function') return true;
  try {
    return (await M.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export interface Motion {
  /** 重力を除いた揺れの強さ (m/s²) */
  shake: number;
  /** 画面が下を向いているか */
  down: boolean;
}

/** 重力をならして取り除く。純粋な計算なので単体で試験できる。 */
export class MotionFilter {
  private g: [number, number, number] | null = null;
  push(x: number, y: number, z: number): Motion {
    this.g ??= [x, y, z];
    const k = 0.9;
    this.g = [this.g[0] * k + x * (1 - k), this.g[1] * k + y * (1 - k), this.g[2] * k + z * (1 - k)];
    const [gx, gy, gz] = this.g;
    return { shake: Math.hypot(x - gx, y - gy, z - gz), down: gz < -7.5 };
  }
}

/** 揺れの山を一歩と数える。速すぎる連続は一歩とみなさない。 */
export class StepCounter {
  steps = 0;
  private last = -1e9;
  private high = false;
  push(shake: number, at: number): number {
    if (!this.high && shake > 1.5) {
      this.high = true;
      if (at - this.last > 260) {
        this.steps += 1;
        this.last = at;
      }
    } else if (this.high && shake < 0.8) this.high = false;
    return this.steps;
  }
}

/** iOSとAndroidで重力の符号が逆になる差を吸収する。 */
export const gravitySign = (ua: string, touchMac = false) => (/iPhone|iPad|iPod/.test(ua) || touchMac ? -1 : 1);

export function watchMotion(cb: (m: Motion, at: number) => void, onSilent: () => void): Stop {
  const f = new MotionFilter();
  const sign = gravitySign(navigator.userAgent, /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let heard = false;
  const h = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    heard = true;
    cb(f.push(a.x * sign, a.y * sign, a.z * sign), performance.now());
  };
  window.addEventListener('devicemotion', h);
  const t = setTimeout(() => !heard && onSilent(), 1500);
  return () => {
    clearTimeout(t);
    window.removeEventListener('devicemotion', h);
  };
}

/** 声の大きさ 0〜1。録音はしない。 */
export async function watchVoice(cb: (level: number) => void): Promise<Stop | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ac = new AudioContext();
    if (ac.state === 'suspended') await ac.resume();
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    ac.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    let raf = 0;
    const loop = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      cb(Math.min(1, Math.sqrt(sum / buf.length) * 6));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      void ac.close();
    };
  } catch {
    return null;
  }
}
