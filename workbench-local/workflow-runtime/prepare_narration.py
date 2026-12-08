"""Turn author-supplied English narration into a local production script."""
import json
import os
import re
import sys
from pathlib import Path

from piper import PiperVoice

ROOT = Path(__file__).resolve().parent
from narration_support import synthesize, spoken_parts


def synthesize_clone(model, reference, transcript, sentences, destination, portrait):
    import numpy as np
    import soundfile as sf
    chunks = []
    cues = []
    cursor = 0.0
    rate = None
    for sentence in sentences:
        results = list(model.generate(text=sentence, ref_audio=reference, ref_text=transcript))
        if not results:
            raise RuntimeError("Voice clone returned no audio")
        signal = np.concatenate([np.asarray(result.audio, dtype=np.float32).reshape(-1) for result in results])
        rate = int(results[0].sample_rate)
        if signal.size < rate // 4:
            raise RuntimeError("Voice clone returned insufficient audio")
        start = cursor
        end = start + signal.size / rate
        display = spoken_parts(sentence, 35 if portrait else 60)
        total = sum(len(line) for line in display)
        passed = 0
        line_start = start
        for line in display:
            passed += len(line)
            stop = start + (end - start) * passed / total
            cues.append([line_start, stop, line])
            line_start = stop
        chunks.append(signal)
        chunks.append(np.zeros(round(rate * .11), dtype=np.float32))
        cursor = end + .11
    if not chunks or rate is None:
        raise RuntimeError("Voice clone has no narration")
    sf.write(destination, np.concatenate(chunks), rate, subtype="PCM_16")
    return cues


def split_sentences(text):
    """Split on Latin and CJK sentence punctuation (Chinese/Japanese have no spaces)."""
    protected = {"mr.", "mrs.", "ms.", "dr.", "prof.", "e.g.", "i.e.", "vs.", "u.s.", "u.k."}
    parts = []
    start = 0
    for match in re.finditer(r"[.!?](?:\s+|$)|[。！？]\s*", text):
        end = match.start() + 1
        candidate = text[start:end].strip()
        if not candidate:
            continue
        if candidate.lower().split()[-1] in protected:
            continue
        parts.append(candidate)
        start = match.end()
    tail = text[start:].strip()
    if tail:
        parts.append(tail)
    return parts


def group_paragraphs(paragraphs, pipeline):
    """Give each module a contiguous slice; never reorder narrated sentences."""
    if len(paragraphs) >= len(pipeline):
        return paragraphs
    sentences = split_sentences(" ".join(paragraphs))
    if len(sentences) < len(pipeline):
        return paragraphs
    count = len(pipeline)
    grouped = []
    start = 0
    for index in range(count):
        size = len(sentences) // count + (index < len(sentences) % count)
        grouped.append(" ".join(sentences[start:start + size]))
        start += size
    return grouped


# ASS 字幕在 ffmpeg 内按字体名匹配系统字体；中日韩必须用对应系统字体，否则烧录成方块。
SUBTITLE_FONTS = {"zh": "Microsoft YaHei", "ja": "Yu Gothic", "ko": "Malgun Gothic"}


def scene_body(text, max_words=12):
    """Short on-screen summary; CJK text has no spaces, so fall back to a character slice."""
    words = text.split()
    return " ".join(words[:max_words]) if len(words) > 3 else text[:36]


def load_piper_voice(voice_name):
    tools = ROOT.parent / ".video-tools"
    # 前端现在传真实模型 id；这里只兼容旧风格快照里保存过的复合音色名。
    voice_model = {
        "en_US-mike-warm": "en_US-mike-medium",
        "en_US-mike-deep": "en_US-mike-medium",
        "en_US-ljspeech-bright": "en_US-ljspeech-medium",
        "en_US-ljspeech-calm": "en_US-ljspeech-medium",
    }.get(voice_name, voice_name)
    if not re.fullmatch(r"[a-z]{2}_[A-Z]{2}-[A-Za-z0-9_-]+", voice_model):
        raise ValueError("Invalid local Piper voice")
    voices_dir = Path(os.environ.get("WORKBENCH_VOICES_DIR") or tools / "voices")
    voice_path = voices_dir / (voice_model + ".onnx")
    if not voice_path.exists():
        raise FileNotFoundError(f"Piper voice model is not installed: {voice_model}")
    espeak = tools / "local-python" / "piper" / "espeak-ng-data"
    return PiperVoice.load(
        voice_path,
        download_dir=voices_dir,
        **({"espeak_data_dir": os.path.relpath(espeak)} if espeak.exists() else {}),
    )


def prepare(request):
    brief = json.loads(request.read_text(encoding="utf-8"))
    voice_name = str(brief.get("voice") or "en_US-mike-medium")
    # 放开语言限制：en_US / en_GB / ko_KR / ja_JP / zh_CN / es_ES / fr_FR / de_DE 等均可。
    clone = brief.get("clone") if voice_name.startswith("clone:") else None
    if clone:
        reference = Path(clone["audio"])
        if not reference.is_file() or not clone.get("transcript"):
            raise ValueError("Personal voice reference is unavailable")
        from mlx_audio.tts.utils import load_model
        model_name = os.environ.get("WORKBENCH_VOICE_CLONE_MODEL", "mlx-community/Qwen3-TTS-12Hz-0.6B-Base-bf16")
        voice = load_model(model_name)
    else:
        voice = load_piper_voice(voice_name)
    width, height = brief["dimensions"]
    paragraphs = [part for part in re.split(r"\n\s*\n", brief["narration"]) if part.strip()]
    pipeline = brief.get("pipeline") or [brief.get("module", "slideshow")]
    paragraphs = group_paragraphs(paragraphs, pipeline)
    scenes = []
    for index, paragraph in enumerate(paragraphs, 1):
        print(f"Voice {index}/{len(paragraphs)}", flush=True)
        narration = " ".join(paragraph.split())
        audio = request.parent / f"voice-{index}.wav"
        if clone:
            cues = synthesize_clone(voice, str(reference), clone["transcript"], split_sentences(narration), audio, portrait=height > width)
        else:
            cues, _ = synthesize(voice, split_sentences(narration), audio, portrait=height > width)
        scene_module = pipeline[(index - 1) % len(pipeline)]
        scenes.append({
            "heading": brief["title"], "body": scene_body(narration, 7 if scene_module == "whiteboard_handwrite" else 12),
            "narration": narration, "audio": audio.name, "cues": cues,
            "action": brief.get("action", "wave"),
            "module": scene_module,
        })
    language = brief.get("language") or "en-US"
    spec = {
        "title": brief["title"], "language": language, "width": width, "height": height,
        "style": brief.get("style") or {"background": "#102039", "foreground": "#ffffff", "accent": "#8ce5de"},
        "subtitle_font": SUBTITLE_FONTS.get(language[:2].lower(), "Arial"), "scenes": scenes,
    }
    spec["module"] = brief.get("module", "slideshow")
    spec["voice"] = voice_name
    spec["pipeline"] = pipeline
    if spec["module"] == "pet_cartoon":
        spec["character"] = brief.get("character", {"species": "cat", "color": "#DE9C5A"})
    if spec["module"] == "media_montage":
        spec["source_video"] = brief["source_video"]
        spec["source_shots"] = brief.get("source_shots", [])
    (request.parent / "production.json").write_text(json.dumps(spec, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    prepare(Path(sys.argv[1]).resolve())
