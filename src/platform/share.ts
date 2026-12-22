import { Capacitor } from '@capacitor/core';

async function toFile(dataUrl: string, name: string) {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type });
}

export function canShareImage(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  try {
    return !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/** 共有シートを開く。閉じられただけなら何もしない。 */
export async function shareData(dataUrl: string, name: string, text?: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const [{ Share }, { Filesystem, Directory }] = await Promise.all([import('@capacitor/share'), import('@capacitor/filesystem')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: dataUrl.split(',')[1], directory: Directory.Cache });
    try {
      await Share.share({ files: [uri], text });
    } catch {
      /* 利用者が閉じた */
    }
    return true;
  }
  const file = await toFile(dataUrl, name);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') return false;
    }
    return true;
  }
  return false;
}

export function download(dataUrl: string, name: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
}
