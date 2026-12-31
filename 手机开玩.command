#!/bin/zsh
# 在本机 Wi-Fi 地址上，只分享打包好的单页游戏。
set -eu
cd "${0:A:h}"
wifi_device=$(networksetup -listallhardwareports | awk '/Hardware Port: (Wi-Fi|AirPort)/ {getline; print $2; exit}')
address=$(ipconfig getifaddr "${wifi_device:-en0}" || ipconfig getifaddr en0 || true)
if [[ -z "$address" ]]; then
  echo "请先把电脑和手机连到同一个 Wi-Fi，再双击打开。"
  exit 1
fi
echo "用同一个 Wi-Fi 下的手机打开 http://$address:4179/"
echo "玩的时候请保持此窗口打开。按 Control + C 可停止分享。"
exec python3 -m http.server 4179 --bind "$address" --directory standalone
