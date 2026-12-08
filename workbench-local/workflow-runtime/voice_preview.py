"""Generate a real personal-voice sample for the ORIN voice selector."""
import json
import os
import sys
from pathlib import Path

from prepare_narration import load_piper_voice, synthesize, synthesize_clone, split_sentences


def main(request_file):
    request = json.loads(Path(request_file).read_text(encoding="utf-8"))
    sentences = split_sentences(request["text"])
    output = Path(request["output"])
    if request.get("voice"):
        synthesize(load_piper_voice(request["voice"]), sentences, output, portrait=False)
        return

    from mlx_audio.tts.utils import load_model

    model = load_model(os.environ.get("WORKBENCH_VOICE_CLONE_MODEL", "mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16"))
    synthesize_clone(model, request["audio"], request["transcript"], sentences, output, portrait=False)


if __name__ == "__main__":
    main(sys.argv[1])
