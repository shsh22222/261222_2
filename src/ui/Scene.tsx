import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { css, mix, skyAt, type Rgb, type Sky } from '../sky';

export const VIEWS = ['街', '海', '山', '草原', '宇宙'] as const;
export const viewOf = (releases: number) => releases % VIEWS.length;

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 目標値へ、ばねのように追いつく。 */
function useSpring(target: number, stiff = 90, damp = 13): number {
  const [v, setV] = useState(target);
  const s = useRef({ v: target, vel: 0, raf: 0 });
  useEffect(() => {
    const c = s.current;
    if (reduced()) {
      c.v = target;
      setV(target);
      return;
    }
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      c.vel += ((target - c.v) * stiff - c.vel * damp) * dt;
      c.v += c.vel * dt;
      if (Math.abs(target - c.v) < 0.002 && Math.abs(c.vel) < 0.01) {
        c.v = target;
        c.vel = 0;
        setV(target);
        return;
      }
      setV(c.v);
      c.raf = requestAnimationFrame(step);
    };
    c.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(c.raf);
  }, [target]);
  return v;
}

const BEND = [0, 0.4, 0.95, 1.5];
/** 中央ほど大きく開く */
const REACH = [0.35, 0.75, 1.2, 1.2, 0.75, 0.35];

function Bar({ i, stage, spread, w, h }: { i: number; stage: number; spread: number; w: number; h: number }) {
  const gap = w / 6;
  const thick = Math.max(13, Math.min(26, w * 0.046));
  const dir = i < 3 ? -1 : 1;
  const own = useSpring(BEND[stage], 70, 9);
  const open = useSpring(spread, 60, 14);
  const x = gap * (i + 0.5);
  const dx = dir * gap * (own * 0.62 + open * REACH[i]);
  const broken = stage === 3 && own > 1.35;
  const d = broken
    ? [
        `M${x} -10 C${x} ${h * 0.06} ${x + dir * gap * 0.12} ${h * 0.12} ${x + dir * gap * 0.42} ${h * 0.17}`,
        `M${x} ${h + 10} C${x} ${h * 0.95} ${x + dir * gap * 0.1} ${h * 0.9} ${x + dir * gap * 0.34} ${h * 0.86}`,
      ]
    : [`M${x} -10 C${x} ${h * 0.2} ${x + dx} ${h * 0.24} ${x + dx} ${h * 0.5} S${x} ${h * 0.8} ${x} ${h + 10}`];
  return (
    <g fill="none" stroke-linecap="butt">
      {d.map((p) => (
        <g key={p.length}>
          <path d={p} stroke="var(--iron)" stroke-width={thick} />
          <path d={p} stroke="var(--iron-2)" stroke-width={thick * 0.56} transform={`translate(${-thick * 0.13} 0)`} />
          <path d={p} stroke="var(--iron-3)" stroke-width={thick * 0.15} transform={`translate(${-thick * 0.25} 0)`} />
        </g>
      ))}
    </g>
  );
}

/** 位置が毎回変わらない、疑似乱数の並び */
const seeded = (n: number, seed: number) => {
  let s = seed;
  return Array.from({ length: n }, () => (s = (s * 16807) % 2147483647) / 2147483647);
};
const STAR = seeded(180, 77);

const rgb = (s: string): Rgb => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as Rgb;

function Land({ view, w, h, sky }: { view: number; w: number; h: number; sky: Sky }) {
  const night = rgb('#0d1430');
  /** 地物の色に、時刻の暗さと遠さの霞を混ぜる */
  const c = (base: string, haze = 0) => css(mix(mix(night, rgb(base), 0.18 + sky.lit * 0.82), sky.low, haze));
  const lamp = sky.lit < 0.6 ? '#ffd98a' : c('#e9f2fa', 0.1);
  const X = (v: number) => v * w;
  const Y = (v: number) => v * h;

  if (view === 1) {
    const y = Y(0.66);
    return (
      <g>
        <rect x="0" y={y} width={w} height={h - y} fill={c('#1d6fae')} />
        <rect x="0" y={y} width={w} height={Y(0.05)} fill={c('#5fb0dc', 0.25)} />
        {[0.04, 0.09, 0.15, 0.22].map((k, i) => (
          <rect key={k} x={X(sky.x * 0.76 + 0.12) - (18 + i * 14)} y={y + Y(k)} width={(18 + i * 14) * 2} height={3 + i} rx="2" fill={css(sky.low)} opacity={0.75 - i * 0.12} />
        ))}
        <path d={`M${X(-0.05)} ${y + 2} Q${X(0.1)} ${y - Y(0.09)} ${X(0.24)} ${y - Y(0.05)} T${X(0.42)} ${y + 2} Z`} fill={c('#3f7a5b', 0.3)} />
        <path d={`M${X(0.1)} ${y + 2} Q${X(0.2)} ${y - Y(0.04)} ${X(0.24)} ${y - Y(0.05)} T${X(0.42)} ${y + 2} Z`} fill={c('#2b5c46', 0.25)} />
        <g transform={`translate(${X(0.17)} ${y - Y(0.07)})`}>
          <path d="M-5 0 L-3.5 -34 L3.5 -34 L5 0 Z" fill={c('#ffffff')} />
          <path d="M1 0 L.8 -34 L3.5 -34 L5 0 Z" fill={c('#c9d6e4')} />
          <rect x="-4.5" y="-43" width="9" height="9" fill={lamp} />
          <path d="M-6 -43 L0 -50 L6 -43 Z" fill={c('#d7301f')} />
        </g>
        <g transform={`translate(${X(0.7)} ${y + Y(0.05)})`}>
          <path d="M2 -2 L2 -56 L34 -8 Z" fill={c('#ffffff')} />
          <path d="M-3 -2 L-3 -44 L-22 -6 Z" fill={c('#dfe8f2')} />
          <path d="M-28 0 L38 0 L26 12 L-18 12 Z" fill={c('#23314f')} />
          <path d="M-22 16 H30" stroke={css(sky.low)} stroke-width="2" opacity=".6" />
        </g>
        <path d={`M0 ${h} V${Y(0.93)} Q${X(0.3)} ${Y(0.87)} ${X(0.62)} ${Y(0.95)} T${w} ${Y(0.92)} V${h} Z`} fill={c('#e6cf9c')} />
      </g>
    );
  }
  if (view === 2) {
    return (
      <g>
        <path d={`M0 ${Y(0.7)} L${X(0.16)} ${Y(0.55)} L${X(0.3)} ${Y(0.64)} L${X(0.44)} ${Y(0.5)} L${X(0.7)} ${Y(0.66)} L${X(0.86)} ${Y(0.54)} L${w} ${Y(0.63)} V${h} H0 Z`} fill={c('#7fa3c4', 0.5)} />
        <path d={`M${X(-0.1)} ${Y(0.82)} Q${X(0.3)} ${Y(0.7)} ${X(0.5)} ${Y(0.33)} L${X(0.6)} ${Y(0.33)} Q${X(0.78)} ${Y(0.7)} ${X(1.15)} ${Y(0.82)} V${h} H${X(-0.1)} Z`} fill={c('#4d74a5', 0.12)} />
        <path d={`M${X(0.55)} ${Y(0.33)} L${X(0.6)} ${Y(0.33)} Q${X(0.78)} ${Y(0.7)} ${X(1.15)} ${Y(0.82)} V${h} H${X(0.66)} Q${X(0.6)} ${Y(0.6)} ${X(0.55)} ${Y(0.33)} Z`} fill={c('#365887', 0.08)} />
        <path d={`M${X(0.5)} ${Y(0.33)} L${X(0.6)} ${Y(0.33)} Q${X(0.645)} ${Y(0.45)} ${X(0.69)} ${Y(0.53)} L${X(0.645)} ${Y(0.5)} L${X(0.62)} ${Y(0.56)} L${X(0.575)} ${Y(0.49)} L${X(0.54)} ${Y(0.57)} L${X(0.49)} ${Y(0.49)} L${X(0.455)} ${Y(0.54)} L${X(0.41)} ${Y(0.53)} Q${X(0.46)} ${Y(0.44)} ${X(0.5)} ${Y(0.33)} Z`} fill={c('#ffffff')} />
        <path d={`M0 ${Y(0.84)} Q${X(0.25)} ${Y(0.74)} ${X(0.5)} ${Y(0.83)} T${w} ${Y(0.8)} V${h} H0 Z`} fill={c('#2f6b55', 0.1)} />
        {[0.03, 0.1, 0.18, 0.27, 0.68, 0.77, 0.85, 0.94].map((p, i) => {
          const s = 26 + ((i * 7) % 5) * 7;
          return <path key={p} d={`M${X(p)} ${Y(0.9) - s * 1.7} l${s * 0.42} ${s * 0.8} h-${s * 0.18} l${s * 0.34} ${s * 0.9} h-${s * 1.16} l${s * 0.34} -${s * 0.9} h-${s * 0.18} Z`} fill={c('#1d4a3c')} />;
        })}
        <rect x="0" y={Y(0.895)} width={w} height={h} fill={c('#173c31')} />
      </g>
    );
  }
  if (view === 3) {
    return (
      <g>
        <path d={`M0 ${Y(0.68)} Q${X(0.3)} ${Y(0.58)} ${X(0.6)} ${Y(0.67)} T${w} ${Y(0.62)} V${h} H0 Z`} fill={c('#9cc77a', 0.4)} />
        <path d={`M0 ${Y(0.76)} Q${X(0.4)} ${Y(0.62)} ${X(0.75)} ${Y(0.72)} T${w} ${Y(0.7)} V${h} H0 Z`} fill={c('#6fb04f', 0.12)} />
        <path d={`M${X(0.52)} ${Y(0.68)} Q${X(0.6)} ${Y(0.76)} ${X(0.44)} ${Y(0.83)} T${X(0.3)} ${h} H${X(0.62)} Q${X(0.52)} ${Y(0.9)} ${X(0.6)} ${Y(0.83)} T${X(0.545)} ${Y(0.68)} Z`} fill={c('#efe3b8')} />
        <g transform={`translate(${X(0.78)} ${Y(0.73)})`}>
          <path d="M-7 6 Q-3 -30 -6 -60 L6 -60 Q4 -30 9 6 Z" fill={c('#5b4030')} />
          <path d="M0 -150 C44 -150 62 -118 54 -92 C70 -70 46 -44 14 -52 C-14 -36 -56 -46 -52 -80 C-66 -112 -40 -150 0 -150 Z" fill={c('#3f8a3f')} />
          <path d="M54 -92 C70 -70 46 -44 14 -52 C-14 -36 -56 -46 -52 -80 C-30 -62 24 -64 54 -92 Z" fill={c('#2a6531')} />
        </g>
        <path d={`M0 ${Y(0.9)} Q${X(0.2)} ${Y(0.8)} ${X(0.44)} ${Y(0.92)} T${w} ${Y(0.88)} V${h} H0 Z`} fill={c('#458f3d')} />
        {STAR.slice(0, 26).map((r, i) => (
          <circle key={i} cx={X(r)} cy={Y(0.925 + STAR[i + 30] * 0.07)} r={2 + STAR[i + 60] * 2} fill={c(i % 3 ? '#ffffff' : '#ffd24a')} />
        ))}
      </g>
    );
  }
  if (view === 4) {
    const r = w * 1.5;
    return (
      <g>
        <circle cx={X(0.62)} cy={Y(0.72) + r} r={r + 14} fill="#4aa3ff" opacity=".28" />
        <circle cx={X(0.62)} cy={Y(0.72) + r} r={r} fill="#1766b8" />
        <path d={`M${X(0.2)} ${Y(0.9)} Q${X(0.34)} ${Y(0.77)} ${X(0.5)} ${Y(0.78)} T${X(0.74)} ${Y(0.86)} T${X(0.6)} ${h} H${X(0.24)} Z`} fill="#3f9a5a" />
        <path d={`M${X(-0.1)} ${Y(0.98)} Q${X(0.3)} ${Y(0.86)} ${X(0.9)} ${Y(0.83)} M${X(0.4)} ${Y(0.95)} Q${X(0.7)} ${Y(0.88)} ${X(1.1)} ${Y(0.9)}`} stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity=".8" />
      </g>
    );
  }
  // 街：屋根と電柱と、遠い丘
  const towers = [0.02, 0.13, 0.22, 0.36, 0.47, 0.6, 0.71, 0.83, 0.93];
  return (
    <g>
      <path d={`M0 ${Y(0.7)} Q${X(0.25)} ${Y(0.58)} ${X(0.5)} ${Y(0.67)} T${w} ${Y(0.6)} V${h} H0 Z`} fill={c('#7f9fc0', 0.5)} />
      {towers.map((p, i) => {
        const tw = X(0.075 + (i % 3) * 0.016);
        const th = Y(0.1 + ((i * 5) % 7) * 0.022);
        const ty = Y(0.82) - th;
        return (
          <g key={p}>
            <rect x={X(p)} y={ty} width={tw} height={th + 40} fill={c('#8ea6c2', 0.25)} />
            <rect x={X(p) + tw * 0.62} y={ty} width={tw * 0.38} height={th + 40} fill={c('#6c86a6', 0.2)} />
            {[0, 1, 2].map((k) => (
              <rect key={k} x={X(p) + 4} y={ty + 7 + k * 13} width={tw * 0.62 - 8} height="5" fill={(i + k) % 3 ? lamp : c('#5f7896', 0.2)} opacity=".9" />
            ))}
          </g>
        );
      })}
      <g>
        <path d={`M${X(-0.06)} ${Y(0.88)} L${X(0.14)} ${Y(0.775)} L${X(0.38)} ${Y(0.88)} Z`} fill={c('#35506e')} />
        <path d={`M${X(0.14)} ${Y(0.775)} L${X(0.38)} ${Y(0.88)} H${X(0.17)} Z`} fill={c('#25394f')} />
        <rect x={X(-0.02)} y={Y(0.88)} width={X(0.36)} height={h} fill={c('#e8ecef')} />
        <rect x={X(0.17)} y={Y(0.88)} width={X(0.17)} height={h} fill={c('#c5ced8')} />
        <rect x={X(0.05)} y={Y(0.91)} width={X(0.08)} height={Y(0.05)} fill={lamp} />
        <path d={`M${X(0.46)} ${Y(0.92)} L${X(0.72)} ${Y(0.8)} L${X(1.06)} ${Y(0.92)} Z`} fill={c('#a8452f')} />
        <path d={`M${X(0.72)} ${Y(0.8)} L${X(1.06)} ${Y(0.92)} H${X(0.76)} Z`} fill={c('#7d2f22')} />
        <rect x={X(0.52)} y={Y(0.92)} width={X(0.5)} height={h} fill={c('#f0e6d6')} />
        <rect x={X(0.6)} y={Y(0.94)} width={X(0.1)} height={Y(0.05)} fill={lamp} />
      </g>
      <g stroke={c('#2a3140')} fill="none">
        <path d={`M${X(0.42)} ${h} V${Y(0.5)}`} stroke-width="6" />
        <path d={`M${X(0.34)} ${Y(0.55)} H${X(0.5)} M${X(0.36)} ${Y(0.595)} H${X(0.48)}`} stroke-width="4" />
        <path d={`M0 ${Y(0.6)} Q${X(0.18)} ${Y(0.62)} ${X(0.35)} ${Y(0.55)} M${X(0.49)} ${Y(0.55)} Q${X(0.75)} ${Y(0.63)} ${w} ${Y(0.54)} M0 ${Y(0.65)} Q${X(0.18)} ${Y(0.66)} ${X(0.37)} ${Y(0.595)} M${X(0.47)} ${Y(0.595)} Q${X(0.75)} ${Y(0.68)} ${w} ${Y(0.59)}`} stroke-width="1.6" />
      </g>
    </g>
  );
}

const CLOUD = 'M0 0 C-4 -20 22 -30 34 -18 C42 -42 82 -40 86 -16 C104 -26 126 -14 120 0 Z';

export interface SceneProps {
  bars?: number[];
  /** その場の開き具合 -0.3〜1 */
  spread?: number;
  view: number;
  rattle?: boolean;
  now?: Date;
}

export function Scene({ bars, spread = 0, view, rattle, now }: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState<[number, number]>([390, 420]);
  const [clock, tick] = useState(() => now ?? new Date());
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0) size([width, height]);
    });
    ro.observe(box.current!);
    const t = setInterval(() => now ?? tick(new Date()), 30_000);
    return () => {
      ro.disconnect();
      clearInterval(t);
    };
  }, []);

  // 背景は分単位でしか変わらない。鉄格子が動くたびに描き直さないよう、まとめて控えておく。
  const back = useMemo(() => {
    let sky = skyAt(clock);
    if (view === 4) sky = { ...sky, top: rgb('#04061a'), mid: rgb('#0a1138'), low: rgb('#1c2f74'), lit: 1, night: 1, sun: -0.6, x: 0.25 };
    const hz = h * 0.66;
    const sx = w * (0.12 + sky.x * 0.76);
    const sy = hz - Math.abs(sky.sun) * hz * 0.72;
    const day = sky.sun > 0;
    const cloud = css(mix(sky.low, [255, 255, 255], 0.2 + sky.lit * 0.6));
    return (
      <>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color={css(sky.top)} />
            <stop offset=".52" stop-color={css(sky.mid)} />
            <stop offset=".78" stop-color={css(sky.low)} />
          </linearGradient>
          <radialGradient id="halo">
            <stop offset="0" stop-color="#fff" stop-opacity=".55" />
            <stop offset="1" stop-color="#fff" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect width={w} height={h} fill="url(#sky)" />
        {sky.night > 0 && (
          <g fill="#fff" opacity={sky.night}>
            {STAR.slice(0, 60).map((r, i) => (
              <circle key={i} cx={r * w} cy={STAR[i + 60] * hz} r={0.6 + STAR[i + 120] * 1.3} />
            ))}
          </g>
        )}
        <circle cx={sx} cy={sy} r={day ? 92 : 58} fill="url(#halo)" />
        {day ? <circle cx={sx} cy={sy} r="25" fill="#fffbe8" /> : <path transform={`translate(${sx} ${sy}) rotate(-24)`} d="M5 -17.3A18 18 0 1 0 5 17.3A19 19 0 0 1 5 -17.3Z" fill="#f4f0dc" />}
        {view !== 4 && (
          <g fill={cloud}>
            <path class="drift a" d={CLOUD} style={{ '--y': `${h * 0.24}px`, '--s': 1.15 }} />
            <path class="drift b" d={CLOUD} style={{ '--y': `${h * 0.42}px`, '--s': 0.7 }} opacity=".85" />
            <path class="drift c" d={CLOUD} style={{ '--y': `${h * 0.13}px`, '--s': 0.85 }} opacity=".7" />
          </g>
        )}
        <Land view={view} w={w} h={h} sky={sky} />
        {view !== 4 && sky.lit > 0.4 && (
          <g class="birds" fill="none" stroke="#1c2536" stroke-width="2" stroke-linecap="round" style={{ '--y': `${h * 0.33}px` }}>
            <path d="M0 0 q6 -7 11 0 q6 -7 11 0" />
            <path d="M26 12 q5 -6 9 0 q5 -6 9 0" />
            <path d="M-14 15 q5 -6 9 0 q5 -6 9 0" />
          </g>
        )}
      </>
    );
  }, [w, h, view, clock]);

  return (
    <div class="scene" ref={box} aria-hidden="true">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
        {back}
        {bars && (
          <g class={rattle ? 'rattle' : ''}>
            {bars.map((stage, i) => (
              <Bar key={i} i={i} stage={stage} spread={spread} w={w} h={h} />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}
