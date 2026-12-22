import { Capacitor } from '@capacitor/core';
import { raidTimes, type State } from '../engine';

/** 通知はネイティブ版だけの機能。すべて端末内で予約し、サーバーは使わない。 */
export const canNotify = Capacitor.isNativePlatform();
const RAID_BASE = 1000;
const PENDING_ID = 1;
const TIMER_ID = 2;

// プラグイン本体を非同期関数から返すと、JSが .then を持つものとみなして固まる。必ずモジュールごと返す
const plugin = () => import('@capacitor/local-notifications');

export async function askNotify(): Promise<boolean> {
  if (!canNotify) return false;
  const { LocalNotifications: N } = await plugin();
  return (await N.requestPermissions()).display === 'granted';
}

const raidLines = [
  '抜き打ち執行。いま、この瞬間の命令が出ました。',
  '自由裁判所より。手を止めて、命令を受けてください。',
  '窓の外は、まだあなたのものです。命令が一件。',
  '執行の時刻です。所要、一分。',
];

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
  await N.schedule({
    notifications: times.map((at, i) => ({
      id: RAID_BASE + i,
      title: '自由の刑',
      body: raidLines[Math.floor(Math.random() * raidLines.length)],
      schedule: { at, allowWhileIdle: true },
    })),
  });
}

async function one(id: number, at: Date | null, body: string) {
  if (!canNotify) return;
  const { LocalNotifications: N } = await plugin();
  await N.cancel({ notifications: [{ id }] });
  if (!at || (await N.checkPermissions()).display !== 'granted') return;
  await N.schedule({ notifications: [{ id, title: '自由の刑', body, schedule: { at, allowWhileIdle: true } }] });
}
export const notifyPending = (at: Date | null) => one(PENDING_ID, at, '執行猶予が終わりました。命令があなたを待っています。');
export const notifyTimer = (at: Date | null) => one(TIMER_ID, at, '時間です。執行が完了しました。');
