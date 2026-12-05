#!/bin/bash
# Double-click in Finder after extracting the ORIN Mac ZIP. A private migration
# archive may be passed as the first argument or placed next to this file.
set -euo pipefail

SOURCE_DIR="$(cd "$(dirname "$0")" && pwd -P)"
INSTALL_PARENT="$HOME/Applications"
APP_DIR="$INSTALL_PARENT/ORIN Workbench"
STATE_PARENT="$HOME/Library/Application Support/ORIN Workbench"
DATA_DIR="$STATE_PARENT/data"
VOICE_DIR="$STATE_PARENT/voices"
MIGRATION="${1:-}"
STAGE=""

fail() { printf '\n安装未完成：%s\n' "$*" >&2; exit 1; }
finish() {
  status=$?
  if [ -n "$STAGE" ] && [ -d "$STAGE" ]; then rm -rf -- "$STAGE"; fi
  if [ "$status" -ne 0 ]; then
    printf '\n请保留上方真实错误信息。按回车关闭窗口。\n'
    read -r _ || true
  fi
}
trap finish EXIT

[ "$(uname -s)" = Darwin ] || fail '此安装包仅用于 macOS。'
[ -f "$SOURCE_DIR/server.js" ] || fail '请先完整解压 ZIP，再双击安装文件。'
if [ -z "$MIGRATION" ]; then
  shopt -s nullglob
  archives=("$SOURCE_DIR"/orin-personal-migration-*.tar.gz)
  shopt -u nullglob
  if [ "${#archives[@]}" -eq 1 ]; then MIGRATION="${archives[0]}"; fi
  if [ "${#archives[@]}" -gt 1 ]; then fail '发现多个个人数据包，请只保留一个或将指定文件拖到安装图标上。'; fi
fi
if [ -n "$MIGRATION" ]; then
  [ -f "$MIGRATION" ] || fail "找不到个人数据包：$MIGRATION"
  [ ! -e "$DATA_DIR" ] || fail "当前 Mac 已有数据：$DATA_DIR。为避免覆盖，未导入个人数据包。"
fi

printf '\nORIN Mac 本地安装：%s\n' "$APP_DIR"
printf '个人数据目录：%s\n' "$DATA_DIR"
if [ -n "$MIGRATION" ]; then printf '准备导入个人数据包：%s\n' "$MIGRATION"; fi

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v brew >/dev/null 2>&1; then
  printf '\n首次安装 Homebrew；macOS 可能要求输入本机管理员密码。\n'
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
fi
BREW="$(command -v brew)"
eval "$("$BREW" shellenv)"
printf '\n安装或核对本机工具...\n'
"$BREW" install node@22 python@3.12 ffmpeg yt-dlp
BREW_PREFIX="$("$BREW" --prefix)"
export PATH="$BREW_PREFIX/opt/node@22/bin:$BREW_PREFIX/opt/python@3.12/bin:$BREW_PREFIX/bin:$PATH"
NODE="$BREW_PREFIX/opt/node@22/bin/node"
PYTHON="$BREW_PREFIX/opt/python@3.12/bin/python3.12"
[ -x "$NODE" ] && [ -x "$PYTHON" ] || fail 'Homebrew 未提供所需的 Node.js 或 Python。'
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null && command -v yt-dlp >/dev/null || fail '视频工具安装不完整。'
if [ -f "$SOURCE_DIR/INSTALLER_MANIFEST.json" ]; then
  "$PYTHON" - "$SOURCE_DIR" <<'PY'
import hashlib, json, sys
from pathlib import Path
root = Path(sys.argv[1])
manifest = json.loads((root / 'INSTALLER_MANIFEST.json').read_text(encoding='utf-8'))
for name, expected in manifest['files'].items():
    source = root / name
    if not source.is_file() or hashlib.sha256(source.read_bytes()).hexdigest() != expected:
        raise SystemExit(f'安装包文件缺失或损坏：{name}')
print('安装包文件校验通过')
PY
fi

mkdir -p "$INSTALL_PARENT" "$STATE_PARENT"
STAGE="$(mktemp -d "$INSTALL_PARENT/.orin-stage.XXXXXX")"
rsync -a --exclude 'voice-models' --exclude 'orin-personal-migration-*.tar.gz' \
  --exclude 'youtube-desktop-client.json' --exclude 'youtube-web-client.json' \
  --exclude '.env' --exclude '.video-private' \
  --exclude 'node_modules' --exclude '.venv' "$SOURCE_DIR/" "$STAGE/"
if [ -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env" "$STAGE/.env"
else
  cat > "$STAGE/.env" <<EOF
WORKBENCH_PORT=3015
WORKBENCH_LOCAL_SIGNUP=1
WORKBENCH_TEAM_DIR=$DATA_DIR
WORKBENCH_VIDEO_PYTHON=$APP_DIR/workflow-runtime/.venv/bin/python
WORKBENCH_FFMPEG=$BREW_PREFIX/bin
WORKBENCH_VOICES_DIR=$VOICE_DIR
EOF
fi
if [ -f "$APP_DIR/.video-private/youtube-desktop-client.json" ]; then
  mkdir -p "$STAGE/.video-private"
  cp "$APP_DIR/.video-private/youtube-desktop-client.json" "$STAGE/.video-private/"
fi
if [ -f "$SOURCE_DIR/youtube-desktop-client.json" ]; then
  mkdir -p "$STAGE/.video-private"
  cp "$SOURCE_DIR/youtube-desktop-client.json" "$STAGE/.video-private/"
fi
if [ -f "$SOURCE_DIR/youtube-web-client.json" ]; then
  mkdir -p "$STAGE/.video-private"
  cp "$SOURCE_DIR/youtube-web-client.json" "$STAGE/.video-private/"
fi

printf '\n安装 ORIN 程序依赖...\n'
(cd "$STAGE" && npm ci --omit=dev)
"$PYTHON" -m venv "$STAGE/workflow-runtime/.venv"
"$STAGE/workflow-runtime/.venv/bin/python" -m pip install -r "$STAGE/workflow-runtime/requirements.txt"

if [ -d "$SOURCE_DIR/voice-models" ]; then
  mkdir -p "$VOICE_DIR"
  rsync -a --ignore-existing "$SOURCE_DIR/voice-models/" "$VOICE_DIR/"
fi
if [ -n "$MIGRATION" ]; then
  "$NODE" "$STAGE/scripts/restore-personal-migration.js" "$MIGRATION" "$DATA_DIR"
fi

BACKUP=""
if [ -d "$APP_DIR" ]; then
  BACKUP="$INSTALL_PARENT/ORIN Workbench.backup.$(date +%Y%m%d-%H%M%S)"
  mv "$APP_DIR" "$BACKUP"
  printf '旧程序已保留：%s\n' "$BACKUP"
fi
if ! mv "$STAGE" "$APP_DIR"; then
  if [ -n "$BACKUP" ]; then mv "$BACKUP" "$APP_DIR"; fi
  fail '程序替换失败；已尝试恢复旧版本。'
fi
STAGE=""

printf '\nORIN 已安装。浏览器授权与个人数据只属于这台电脑。\n'
if [ ! -f "$APP_DIR/.video-private/youtube-desktop-client.json" ]; then
  printf 'YouTube 授权尚需项目方的 youtube-desktop-client.json；程序可先使用。\n'
fi
if [ ! -d "$VOICE_DIR" ] || [ -z "$(find "$VOICE_DIR" -maxdepth 1 -name '*.onnx' -print -quit 2>/dev/null)" ]; then
  printf '尚未安装配音模型；视频配音功能会明确显示不可用。\n'
fi
printf '启动中；关闭这个终端窗口会停止本机 ORIN。\n'
bash "$APP_DIR/启动 ORIN.command"
