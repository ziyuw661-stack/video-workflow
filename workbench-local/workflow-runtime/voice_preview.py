"""Generate a real personal-voice sample for the ORIN voice selector."""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load_model


def main(request_file):
    request = json.loads(Path(request_file).read_text(encoding="utf-8"))
    model = load_model(os.environ.get("WORKBENCH_VOICE_CLONE_MODEL", "mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16"))
    results = list(model.generate(text=request["text"], ref_audio=request["audio"], ref_text=request["transcript"]))
    if not results:
        raise RuntimeError("Voice clone returned no preview")
    result = results[-1]
    sf.write(request["output"], np.asarray(result.audio, dtype=np.float32), int(result.sample_rate), subtype="PCM_16")


if __name__ == "__main__":
    main(sys.argv[1])
