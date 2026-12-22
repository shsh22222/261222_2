#!/usr/bin/env bash
# シミュレーターにアプリを入れ、起動して画面を写す。落ちていたら失敗にする。
set -euo pipefail
id=app.jiyunokei
mkdir -p smoke
app=build/ios/Build/Products/Release-iphonesimulator/App.app
dev=$(xcrun simctl list devices available | grep -E '^ +iPhone' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl bootstatus "$dev" -b
xcrun simctl install "$dev" "$app"
xcrun simctl launch "$dev" "$id"
sleep 12
xcrun simctl io "$dev" screenshot smoke/1-launch.png
xcrun simctl spawn "$dev" launchctl list | grep -q "$id"
xcrun simctl terminate "$dev" "$id"
