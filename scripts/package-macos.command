#!/bin/bash
set -e

finish() {
  local status=$?
  if [[ $status != 0 ]]; then
    echo '打包失败，请查看上面的错误信息和 docs/desktop.md。' >&2
  fi
  if [[ -t 0 ]]; then
    read -r -p '按回车键关闭此脚本…' || true
  fi
  exit "$status"
}
trap finish EXIT
cd "$(dirname "$0")/.."
if [[ "$OSTYPE" != darwin* ]]; then
  echo '请在 macOS 上运行此脚本。' >&2
  exit 1
fi

# Finder may launch Terminal without the interactive shell's PATH.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
has_node24() {
  node -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)" 2>/dev/null
}
if ! has_node24; then
  for bin in /opt/homebrew/opt/node@24/bin /usr/local/opt/node@24/bin "${NVM_DIR:-$HOME/.nvm}"/versions/node/v24.*/bin; do
    if [[ -x "$bin/node" ]]; then
      export PATH="$bin:$PATH"
      break
    fi
  done
fi
if ! has_node24 || ! command -v npm >/dev/null; then
  echo '请先安装 Node.js 24 和随附的 npm。' >&2
  exit 1
fi

echo '[1/2] 正在安装锁定版本的依赖，请保持网络连接。'
npm ci --include=dev --no-audit --no-fund
echo '[2/2] 正在构建 Apple 芯片和 Intel 两个版本的磁盘映像。'
npm run dist:mac

echo "磁盘映像已生成，目录：$PWD/release"
open release || true
