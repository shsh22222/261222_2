#!/usr/bin/env bash
# 仮想端末にAPKを入れ、起動して画面を写す。落ちていたら失敗にする。
set -euo pipefail
id=app.jiyunokei
mkdir -p smoke
trap 'adb logcat -d > smoke/logcat.txt || true' EXIT
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell am start -W -n "$id/.MainActivity"
sleep 12
adb exec-out screencap -p > smoke/1-launch.png
adb shell pidof "$id"
# 「出頭する」を押して、次の画面へ進む
read -r w h < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr x ' ')
adb shell input tap $((w / 2)) $((h * 88 / 100))
sleep 3
adb exec-out screencap -p > smoke/2-next.png
adb shell pidof "$id"
! adb logcat -d | grep -E "FATAL EXCEPTION|Capacitor/Console.*(E |Uncaught)"
