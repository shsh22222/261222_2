import { Capacitor } from '@capacitor/core';

const native = Capacitor.isNativePlatform();
const memory = new Map<string, string>();

/**
 * 文字データ。ネイティブ版ではOSに消されうるlocalStorageを避け、Preferencesに置く。
 */
export async function loadText(key: string): Promise<string | null> {
  if (native) {
    const { Preferences } = await import('@capacitor/preferences');
    return (await Preferences.get({ key })).value;
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return memory.get(key) ?? null;
  }
}

let queue = Promise.resolve();
export function saveText(key: string, value: string): Promise<void> {
  if (native) {
    queue = queue
      .then(() => import('@capacitor/preferences'))
      .then(({ Preferences }) => Preferences.set({ key, value }))
      .catch((e) => console.warn('保存できませんでした', e));
    return queue;
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    memory.set(key, value);
  }
  return Promise.resolve();
}

/** 証拠品（写真と絵）は端末内のIndexedDBに置く。 */
let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, ng) => {
    const r = indexedDB.open('jiyu-no-kei', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('img');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ng(r.error);
  }));

const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await db();
  return new Promise((ok, ng) => {
    const r = f(d.transaction('img', mode).objectStore('img'));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ng(r.error);
  });
};

const images = new Map<string, string>();
export async function saveImage(id: string, dataUrl: string) {
  images.set(id, dataUrl);
  try {
    await run('readwrite', (s) => s.put(dataUrl, id));
  } catch (e) {
    console.warn('証拠品を保存できませんでした', e);
  }
}
export async function loadImage(id: string): Promise<string | null> {
  if (images.has(id)) return images.get(id)!;
  try {
    const v = await run<unknown>('readonly', (s) => s.get(id));
    if (typeof v !== 'string' || !v.startsWith('data:image/')) return null;
    images.set(id, v);
    return v;
  } catch {
    return null;
  }
}
export async function clearImages() {
  images.clear();
  try {
    await run('readwrite', (s) => s.clear());
  } catch {
    /* 保存先が無ければ消すものも無い */
  }
}
