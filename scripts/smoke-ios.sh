#!/usr/bin/env bash
# シミュレーターにアプリを入れ、起動して画面を写す。落ちたり、JSのエラーが出たりしたら失敗にする。
set -euo pipefail
id=app.jiyunokei
mkdir -p smoke
app=build/ios/Build/Products/Debug-iphonesimulator/App.app
dev=$(xcrun simctl list devices available | grep -E '^ +iPhone' | head -1 | grep -oE '[0-9A-F]{8}-[0-9A-F-]{27}')
xcrun simctl list devices available | grep "$dev"
xcrun simctl bootstatus "$dev" -b
xcrun simctl install "$dev" "$app"
xcrun simctl launch --terminate-running-process --console-pty "$dev" "$id" > smoke/console.txt 2>&1 &
# 起動直後のシミュレーターは遅い。画面の部品が動き出した記録が出るまで、最長三分待つ
for _ in $(seq 1 90); do
  grep -q 'LocalNotifications getPending' smoke/console.txt && break
  sleep 2
done
sleep 10
xcrun simctl io "$dev" screenshot smoke/1-launch.png
alive=0
xcrun simctl spawn "$dev" launchctl list | grep "$id" && alive=1
xcrun simctl terminate "$dev" "$id" || true
wait || true
grep -vE '^\s*$' smoke/console.txt | cut -c1-240 | tail -60
if [ "$alive" = 0 ]; then
  echo 'アプリが動いていません'
  exit 1
fi
if grep -E 'not implemented|Uncaught|Unhandled|JS Eval error|\[error\]|Fatal' smoke/console.txt; then
  echo '起動中にエラーが出ました'
  exit 1
fi
