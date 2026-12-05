#!/bin/sh
# Run from the ORIN workspace on an Apple Silicon Mac after copying the workbench.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
PYTHON=${PYTHON:-python3.12}
if [ "$(uname -s)" != Darwin ] || [ "$(uname -m)" != arm64 ]; then
  echo '需要 Apple Silicon Mac。' >&2
  exit 1
fi
if ! command -v "$PYTHON" >/dev/null 2>&1; then
  echo '请先安装 Python 3.12，然后重新运行。' >&2
  exit 1
fi
if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  echo '请先安装带 ffprobe 的 FFmpeg。' >&2
  exit 1
fi
ENV_DIR="$ROOT/.video-tools/voice-clone-venv"
"$PYTHON" -m venv "$ENV_DIR"
"$ENV_DIR/bin/python" -m pip install --upgrade pip
"$ENV_DIR/bin/python" -m pip install -r "$ROOT/video-workflow-run/requirements.txt" mlx-audio numpy soundfile
MODEL=${WORKBENCH_VOICE_CLONE_MODEL:-mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16}
WORKBENCH_VOICE_CLONE_MODEL="$MODEL" "$ENV_DIR/bin/python" -c 'import os; from mlx_audio.tts.utils import load_model; from piper import PiperVoice; load_model(os.environ["WORKBENCH_VOICE_CLONE_MODEL"]); print("ORIN 个人声音模型已加载：" + os.environ["WORKBENCH_VOICE_CLONE_MODEL"])'
echo '安装完成。重启 ORIN 后，个人声音可进行真实克隆试听与视频制作。'
