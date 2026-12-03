"""Turn author-supplied English narration into a local production script."""
import json
import os
import re
import sys
from pathlib import Path

from piper import PiperVoice

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "local"))
from build_episode import synthesize


def split_sentences(text):
    """Split on Latin and CJK sentence punctuation (Chinese/Japanese have no spaces)."""
    return [part for part in re.split(r"(?<=[.!?。！？])\s*", text) if part.strip()]


# ASS 字幕在 ffmpeg 内按字体名匹配系统字体；中日韩必须用对应系统字体，否则烧录成方块。
SUBTITLE_FONTS = {"zh": "Microsoft YaHei", "ja": "Yu Gothic", "ko": "Malgun Gothic"}


def scene_body(text):
    """Short on-screen summary; CJK text has no spaces, so fall back to a character slice."""
    words = text.split()
    return " ".join(words[:12]) if len(words) > 3 else text[:36]


def prepare(request):
    brief = json.loads(request.read_text(encoding="utf-8"))
    tools = ROOT.parent / ".video-tools"
    voice_name = str(brief.get("voice") or "en_US-mike-medium")
    # 前端现在传真实模型 id；这里只兼容旧风格快照里保存过的复合音色名。
    voice_model = {
        "en_US-mike-warm": "en_US-mike-medium",
        "en_US-mike-deep": "en_US-mike-medium",
        "en_US-ljspeech-bright": "en_US-ljspeech-medium",
        "en_US-ljspeech-calm": "en_US-ljspeech-medium",
    }.get(voice_name, voice_name)
    # 放开语言限制：en_US / en_GB / ko_KR / ja_JP / zh_CN / es_ES / fr_FR / de_DE 等均可。
    if not re.fullmatch(r"[a-z]{2}_[A-Z]{2}-[A-Za-z0-9_-]+", voice_model):
        raise ValueError("Invalid local Piper voice")
    voice_path = tools / "voices" / (voice_model + ".onnx")
    if not voice_path.exists():
        raise FileNotFoundError(f"Piper voice model is not installed: {voice_model}")
    voice = PiperVoice.load(
        voice_path,
        espeak_data_dir=os.path.relpath(tools / "local-python" / "piper" / "espeak-ng-data"),
    )
    width, height = brief["dimensions"]
    paragraphs = [part for part in re.split(r"\n\s*\n", brief["narration"]) if part.strip()]
    pipeline = brief.get("pipeline") or [brief.get("module", "slideshow")]
    if len(paragraphs) < len(pipeline):
        sentences = split_sentences(" ".join(paragraphs))
        if len(sentences) >= len(pipeline):
            paragraphs = [" ".join(sentences[i::len(pipeline)]) for i in range(len(pipeline))]
    scenes = []
    for index, paragraph in enumerate(paragraphs, 1):
        print(f"Voice {index}/{len(paragraphs)}", flush=True)
        narration = " ".join(paragraph.split())
        audio = request.parent / f"voice-{index}.wav"
        cues, _ = synthesize(voice, split_sentences(narration), audio, portrait=height > width)
        scenes.append({
            "heading": brief["title"], "body": scene_body(narration),
            "narration": narration, "audio": audio.name, "cues": cues,
            "action": brief.get("action", "wave"),
            "module": pipeline[(index - 1) % len(pipeline)],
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
