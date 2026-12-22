import { render } from 'preact';
import { Capacitor } from '@capacitor/core';
import { App } from './ui/App';
import { boot } from './store';
import './styles.css';

await boot();
render(<App />, document.getElementById('app')!);

if (Capacitor.isNativePlatform()) {
  void import('@capacitor/splash-screen').then(({ SplashScreen }) => SplashScreen.hide());
  void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark }));
} else if (import.meta.env.PROD && 'serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    /* 組み込み表示など、登録できない場所ではオンラインで動く */
  });
}
