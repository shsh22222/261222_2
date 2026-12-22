import { useLayoutEffect, useRef } from 'preact/hooks';
import { Capacitor } from '@capacitor/core';

/** 「戻る」で閉じるものを積む。Androidの戻るボタンとブラウザの戻るの両方で使う。 */
const stack: { fn: () => void }[] = [];
let pushed = false;

const push = () => {
  try {
    history.pushState({ jiyu: 1 }, '');
    pushed = true;
  } catch {
    pushed = false;
  }
};

export function useBack(active: boolean, fn: () => void) {
  const ref = useRef({ fn });
  ref.current.fn = fn;
  // 描画を待つと、遅い端末では履歴を積む前に「戻る」が押され、アプリの外へ抜ける
  useLayoutEffect(() => {
    if (!active) return;
    const item = ref.current;
    stack.push(item);
    if (!Capacitor.isNativePlatform() && !pushed) push();
    return () => {
      stack.splice(stack.lastIndexOf(item), 1);
      // 画面側の操作で空になったら、積んだ履歴を片づける
      setTimeout(() => {
        if (!stack.length && pushed) {
          pushed = false;
          try {
            history.back();
          } catch {
            /* 履歴を触れない環境 */
          }
        }
      });
    };
  }, [active]);
}

export function initBack(onRoot: () => boolean) {
  if (Capacitor.isNativePlatform()) {
    void import('@capacitor/app').then(({ App }) =>
      App.addListener('backButton', () => {
        const top = stack.at(-1);
        if (top) top.fn();
        else if (!onRoot()) void App.exitApp();
      }),
    );
    return;
  }
  addEventListener('popstate', () => {
    if (!pushed) return;
    pushed = false;
    stack.at(-1)?.fn();
    setTimeout(() => stack.length && !pushed && push());
  });
}
