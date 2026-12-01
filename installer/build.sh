#!/usr/bin/env bash
# 把 dist 嵌进各平台单文件启动器。先在本目录上一级执行 npm run build。
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -f ../dist/index.html ]; then
  echo "缺少 ../dist，请先在项目根目录执行 npm run build"
  exit 1
fi
rm -rf app out
cp -R ../dist app
mkdir -p out
build() {
  local goos="$1" goarch="$2" name="$3"
  echo "building $name ($goos/$goarch)"
  CGO_ENABLED=0 GOOS="$goos" GOARCH="$goarch" go build -trimpath -ldflags="-s -w" -o "out/$name" .
}
build windows amd64 "83摊盈助手-Windows-x64.exe"
build darwin arm64 "83摊盈助手-Mac-Apple芯片"
build darwin amd64 "83摊盈助手-Mac-Intel"
build linux amd64 "83摊盈助手-Linux-x64"
rm -rf app
echo "完成：installer/out"
