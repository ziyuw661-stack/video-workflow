#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd -P)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if command -v brew >/dev/null 2>&1; then
  eval "$(brew shellenv)"
  BREW_PREFIX="$(brew --prefix)"
  export PATH="$BREW_PREFIX/opt/node@22/bin:$BREW_PREFIX/opt/python@3.12/bin:$BREW_PREFIX/bin:$PATH"
fi
NODE="$(command -v node || true)"
[ -n "$NODE" ] || { echo '找不到 Node.js，请重新运行「安装并启动 ORIN.command」。'; exit 1; }
cd "$ROOT"
PORT="$(sed -n 's/^WORKBENCH_PORT=//p' .env 2>/dev/null | head -n 1)"
PORT="${PORT:-3015}"
[[ "$PORT" =~ ^[0-9]{2,5}$ ]] || { echo '本机端口配置无效。'; exit 1; }
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "端口 $PORT 已有程序运行。请先关闭旧窗口，避免打开其他服务。"
  exit 1
fi
"$NODE" server.js &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT INT TERM
for attempt in {1..30}; do
  if ! kill -0 "$server_pid" 2>/dev/null; then
    wait "$server_pid" || true
    echo 'ORIN 启动失败，请查看上方错误。'
    exit 1
  fi
  if curl -fsS --max-time 1 "http://127.0.0.1:$PORT/" >/dev/null 2>&1; then
    open "http://127.0.0.1:$PORT/#home"
    break
  fi
  sleep 1
done
wait "$server_pid"
