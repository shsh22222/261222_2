import { Capacitor } from '@capacitor/core';
import { orderById, plain, RAID_IDS } from '../content/orders';
import { ago, raidTimes, remandOrder, type State } from '../engine';

/** 通知はネイティブ版だけの機能。すべて端末内で予約し、サーバーは使わない。 */
export const canNotify = Capacitor.isNativePlatform();
const RAID_BASE = 1000;
const REMAND_BASE = 100;
const PENDING_ID = 1;
const TIMER_ID = 2;
/** 既定のままだと、予約のたびにAndroidの設定画面へ飛ばされる。数分のずれは許す */
const loose = { isExactNotification: false };

// プラグイン本体を await すると、.then を持つものとみなされて固まる。必ずモジュールごと受け取る
const plugin = () => import('@capacitor/local-notifications');

export async function askNotify(): Promise<boolean> {
  if (!canNotify) return false;
  const { LocalNotifications: N } = await plugin();
  return (await N.requestPermissions()).display === 'granted';
}

/** 通知の文面そのものが命令。開かなくても、読んだ瞬間に従える。 */
export function raidOrders(s: State, n: number) {
  const left = RAID_IDS.filter((id) => !s.banned.includes(id));
  const list = (left.length ? left : RAID_IDS).map((id) => ({ id, k: Math.random() })).sort((a, b) => a.k - b.k);
  return Array.from({ length: n }, (_, i) => orderById.get(list[i % list.length].id)!);
}

/** 起動のたびに、先一週間分を組み直す。 */
export async function scheduleRaids(s: State) {
  if (!canNotify) return;
  const { LocalNotifications: N } = await plugin();
  const { notifications } = await N.getPending();
  const old = notifications.filter((n) => n.id >= RAID_BASE);
  if (old.length) await N.cancel({ notifications: old.map(({ id }) => ({ id })) });
  if (!s.raid.on) return;
  const times = raidTimes(s.raid, new Date(), 7);
  if (!times.length) return;
  const list = raidOrders(s, times.length);
  await N.schedule({
    notifications: times.map((at, i) => ({
      id: RAID_BASE + i,
      title: '抜き打ち執行',
      body: plain(list[i].t),
      extra: { order: list[i].id },
      schedule: { at, allowWhileIdle: true },
      ...loose,
    })),
  });
}

let queue: Promise<void> = Promise.resolve();
/** 差戻審の知らせ。ロック画面に本人の言葉は出さない。続けて呼ばれても、順に組み直す。 */
export function scheduleRemands(s: State): Promise<void> {
  if (!canNotify) return queue;
  queue = queue.then(async () => {
    const { LocalNotifications: N } = await plugin();
    const old = (await N.getPending()).notifications.filter((n) => n.id >= REMAND_BASE && n.id < RAID_BASE);
    if (old.length) await N.cancel({ notifications: old.map(({ id }) => ({ id })) });
    const list = s.remands
      .filter((r) => r.due > Date.now() && remandOrder(s, r))
      .sort((a, b) => a.due - b.due)
      .slice(0, 30);
    if (!list.length || (await N.checkPermissions()).display !== 'granted') return;
    await N.schedule({
      notifications: list.map((r, i) => ({
        id: REMAND_BASE + i,
        title: '差戻審',
        body: `${ago(r.at, new Date(r.due))}のあなたから、命令が一件。`,
        extra: { remand: r.src },
        schedule: { at: new Date(r.due), allowWhileIdle: true },
        ...loose,
      })),
    });
  }).catch((e) => console.warn('差戻しの通知を予約できませんでした', e));
  return queue;
}

async function one(id: number, at: Date | null, body: string) {
  if (!canNotify) return;
  const { LocalNotifications: N } = await plugin();
  await N.cancel({ notifications: [{ id }] });
  if (!at || (await N.checkPermissions()).display !== 'granted') return;
  await N.schedule({ notifications: [{ id, title: '自由の刑', body, schedule: { at, allowWhileIdle: true }, ...loose }] });
}
export const notifyPending = (at: Date | null) => one(PENDING_ID, at, '執行猶予が終わりました。命令があなたを待っています。');
export const notifyTimer = (at: Date | null) => one(TIMER_ID, at, '時間です。執行が完了しました。');
