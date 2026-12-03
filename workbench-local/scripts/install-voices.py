# -*- coding: utf-8 -*-
"""Install Piper voices from the official open-source catalog (rhasspy/piper-voices, MIT).

The workbench only ships two English models. This script downloads any of the voices
listed in create-flow.js / video-automation.js into .video-tools/voices/, after which
they show up as "已安装" and can be used for real video narration.

Usage:
    python scripts/install-voices.py --list                 # show catalog + install status
    python scripts/install-voices.py --lang ko-KR zh-CN     # install voices for given languages
    python scripts/install-voices.py --all                  # install every voice in the catalog
    python scripts/install-voices.py en_US-amy-low ko_KR-kss-medium   # install specific ids

No API key required. Model files are hosted on Hugging Face (MIT / CC0 datasets).
"""
import argparse
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VOICES_DIR = ROOT.parent / ".video-tools" / "voices"
CATALOG_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/voices.json"
FILE_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"

# Keep in sync with FLOW_VOICES in create-flow.js and voiceCatalog in video-automation.js.
VOICES = [
    ("en_US-mike-medium",          "en-US"),
    ("en_US-ljspeech-medium",      "en-US"),
    ("en_US-amy-low",              "en-US"),
    ("en_US-lessac-medium",        "en-US"),
    ("en_US-ryan-high",            "en-US"),
    ("en_GB-alan-medium",          "en-GB"),
    ("en_GB-alba-medium",          "en-GB"),
    ("en_GB-cori-high",            "en-GB"),
    ("ko_KR-kss-medium",           "ko-KR"),
    ("ja_JP-hi_fi_captain-medium", "ja-JP"),
    ("zh_CN-huayan-medium",        "zh-CN"),
    ("zh_CN-chaowen-medium",       "zh-CN"),
    ("es_ES-sharvard-medium",      "es-ES"),
    ("fr_FR-siwis-medium",         "fr-FR"),
    ("de_DE-thorsten-medium",      "de-DE"),
]


def human(size):
    return "%.1f MB" % (size / 1024 / 1024) if size else "-"


def installed(voice_id):
    return (VOICES_DIR / (voice_id + ".onnx")).exists() and (VOICES_DIR / (voice_id + ".onnx.json")).exists()


def fetch_catalog():
    print("Fetching official Piper voice catalog ...", flush=True)
    with urllib.request.urlopen(CATALOG_URL, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def model_files(catalog, voice_id):
    entry = catalog.get(voice_id)
    if not entry:
        return None
    files = entry.get("files", {})
    onnx = next((k for k in files if k.endswith(voice_id + ".onnx")), None)
    config = next((k for k in files if k.endswith(voice_id + ".onnx.json")), None)
    if not onnx or not config:
        return None
    return onnx, config, files[onnx].get("size_bytes", 0) + files[config].get("size_bytes", 0)


def download(remote_path, dest):
    url = FILE_BASE + remote_path
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=180) as response, tmp.open("wb") as out:
        while True:
            chunk = response.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)
    print("  saved %s (%s)" % (dest.name, human(dest.stat().st_size)), flush=True)


def main():
    parser = argparse.ArgumentParser(description="Install open-source Piper TTS voices")
    parser.add_argument("ids", nargs="*", help="voice ids, e.g. ko_KR-kss-medium")
    parser.add_argument("--lang", nargs="+", help="install all voices of these languages, e.g. --lang ko-KR zh-CN")
    parser.add_argument("--all", action="store_true", help="install every catalog voice")
    parser.add_argument("--list", action="store_true", help="list catalog and install status")
    args = parser.parse_args()

    catalog = fetch_catalog()

    if args.list or not (args.ids or args.lang or args.all):
        print("\n%-34s %-8s %-10s %s" % ("VOICE ID", "LANG", "SIZE", "STATUS"))
        for voice_id, lang in VOICES:
            info = model_files(catalog, voice_id)
            print("%-34s %-8s %-10s %s" % (
                voice_id, lang, human(info[2]) if info else "n/a",
                "installed" if installed(voice_id) else "not installed"))
        if not (args.ids or args.lang or args.all):
            print("\nNothing to do. Use --lang, --all, or pass voice ids. See --help.")
        return

    if args.all:
        targets = [v for v, _ in VOICES]
    elif args.lang:
        wanted = {x.lower() for x in args.lang}
        targets = [v for v, lang in VOICES if lang.lower() in wanted]
        unknown = wanted - {lang.lower() for _, lang in VOICES}
        if unknown:
            print("Unknown language tag(s): %s" % ", ".join(sorted(unknown)), file=sys.stderr)
    else:
        targets = list(args.ids)

    if not targets:
        print("No matching voices.", file=sys.stderr)
        return 1

    VOICES_DIR.mkdir(parents=True, exist_ok=True)
    total = 0
    for voice_id in targets:
        if installed(voice_id):
            print("[skip] %s already installed" % voice_id, flush=True)
            continue
        info = model_files(catalog, voice_id)
        if not info:
            print("[warn] %s not found in official catalog" % voice_id, flush=True)
            continue
        onnx, config, size = info
        print("[get ] %s (%s)" % (voice_id, human(size)), flush=True)
        try:
            download(onnx, VOICES_DIR / (voice_id + ".onnx"))
            download(config, VOICES_DIR / (voice_id + ".onnx.json"))
            total += 1
        except Exception as exc:
            print("[fail] %s: %s" % (voice_id, exc), flush=True)
            (VOICES_DIR / (voice_id + ".onnx.part")).unlink(missing_ok=True)
            (VOICES_DIR / (voice_id + ".onnx.json.part")).unlink(missing_ok=True)

    print("\nDone. %d new voice(s) installed into %s" % (total, VOICES_DIR))
    print("Restart the workbench server (or refresh /api/video/setup) to pick them up.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
