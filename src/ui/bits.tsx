import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { play, buzz } from '../platform/feel';
import { fit } from '../tate';
import { useBack } from './back';

/** 文節の途中で折り返さない命令文。 */
export const Phrases = ({ t }: { t: string }) => (
  <>
    {t.split('|').map((p, i) => (
      <span class="ph" key={i}>
        {p}
      </span>
    ))}
  </>
);

/** 縦書きの命令文。置かれた枠に収まる最大の字で組む。 */
export function Tate({ t }: { t: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [[w, h], size] = useState([250, 330]);
  useLayoutEffect(() => {
    const el = box.current!;
    const m = () => el.clientHeight > 0 && size([el.clientWidth, el.clientHeight]);
    m();
    const ro = new ResizeObserver(m);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const f = fit(t, w, h);
  return (
    <div class="tate" ref={box}>
      <p role="heading" aria-level={1} style={{ fontSize: `${f.size}px` }} aria-label={t.replaceAll('|', '')}>
        {f.cols.map((c, i) => (
          <span key={i} aria-hidden="true">
            {c}
          </span>
        ))}
      </p>
    </div>
  );
}

/** 角印 */
export function Seal({ size = 64, text = '自由裁判所之印' }: { size?: number; text?: string }) {
  const cols = [text.slice(0, 3), text.slice(3, 6), text.slice(6)].filter(Boolean);
  return (
    <svg class="seal" width={size} height={size} viewBox="0 0 90 90" role="img" aria-label={text}>
      <rect x="4" y="4" width="82" height="82" rx="5" fill="none" stroke="currentColor" stroke-width="5" />
      {cols.map((c, i) =>
        [...c].map((ch, j) => (
          <text key={`${i}${j}`} x={45 + (cols.length - 1) * 13 - i * 26} y={(c.length === 1 ? 53 : c.length === 2 ? 41 : 30) + j * 25} text-anchor="middle" font-size="24">
            {ch}
          </text>
        )),
      )}
    </svg>
  );
}

export const Stamp = ({ children, slam }: { children: string; slam?: boolean }) => (
  <span class={`stamp${slam ? ' slam' : ''}`}>{children}</span>
);

export function Btn(p: {
  children: ComponentChildren;
  onClick: () => void;
  kind?: 'main' | 'line' | 'text';
  sub?: ComponentChildren;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <button
      type="button"
      id={p.id}
      class={`btn ${p.kind ?? 'main'}`}
      disabled={p.disabled}
      onClick={() => {
        play('tap');
        buzz('light');
        p.onClick();
      }}
    >
      <span>{p.children}</span>
      {p.sub && <small>{p.sub}</small>}
    </button>
  );
}

/** 下から出る用紙 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useBack(true, onClose);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      class="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div class="sheet-in">
        <header>
          <h2>{title}</h2>
          <button type="button" class="x" aria-label="閉じる" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            </svg>
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export const Toggle = ({ id, label, sub, on, set }: { id: string; label: string; sub?: string; on: boolean; set: (v: boolean) => void }) => (
  <label class="toggle" for={id}>
    <span>
      {label}
      {sub && <small>{sub}</small>}
    </span>
    <input id={id} type="checkbox" role="switch" checked={on} onChange={(e) => set(e.currentTarget.checked)} />
  </label>
);

export function Choice<T extends string | number>(p: {
  name: string;
  value: T;
  set: (v: T) => void;
  items: { id: T; name: string; sub?: string }[];
  row?: boolean;
}) {
  return (
    <div class={`choice${p.row ? ' row' : ''}`} role="radiogroup" aria-label={p.name}>
      {p.items.map((i) => (
        <label key={i.id}>
          <input type="radio" name={p.name} checked={p.value === i.id} onChange={() => p.set(i.id)} />
          <span>
            <b>{i.name}</b>
            {i.sub && <small>{i.sub}</small>}
          </span>
        </label>
      ))}
    </div>
  );
}

/** 指やペンで描く面。線は 300×h の座標で渡される。 */
export function Pad({ h, onChange, label, width = 3 }: { h: number; onChange: (path: string) => void; label: string; width?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const line = useRef<SVGPathElement>(null);
  const d = useRef('');
  const on = useRef(false);
  const at = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const k = 300 / r.width;
    return `${((e.clientX - r.left) * k).toFixed(1)} ${((e.clientY - r.top) * k).toFixed(1)}`;
  };
  const draw = (s: string) => {
    d.current += s;
    line.current!.setAttribute('d', d.current);
  };
  return (
    <div class="pad">
      <svg
        ref={svg}
        viewBox={`0 0 300 ${h}`}
        role="img"
        aria-label={label}
        onPointerDown={(e) => {
          e.preventDefault();
          on.current = true;
          svg.current!.setPointerCapture(e.pointerId);
          const p = at(e);
          draw(`M${p}L${p}`);
        }}
        onPointerMove={(e) => on.current && draw(`L${at(e)}`)}
        onPointerUp={() => {
          on.current = false;
          onChange(d.current);
        }}
        onPointerCancel={() => {
          on.current = false;
          onChange(d.current);
        }}
      >
        <path ref={line} fill="none" stroke="currentColor" stroke-width={width} stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <button
        type="button"
        class="btn text"
        onClick={() => {
          d.current = '';
          line.current!.setAttribute('d', '');
          onChange('');
        }}
      >
        書き直す
      </button>
    </div>
  );
}
