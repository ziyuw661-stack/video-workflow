"""Build a code-only Mac ZIP from tracked files, optionally adding local public voice models.

Usage: python build-mac-installer.py OUTPUT.zip [VOICE_DIRECTORY]
The personal migration archive and OAuth credentials are deliberately excluded.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "ORIN-Mac-Installer"
VOICES = ("en_US-mike-medium", "zh_CN-huayan-medium", "zh_CN-chaowen-medium")


def tracked_files():
    output = subprocess.check_output(
        ["git", "-c", f"safe.directory={ROOT.as_posix()}", "ls-files", "-z"], cwd=ROOT
    )
    return sorted(Path(item.decode("utf-8")) for item in output.split(b"\0") if item)


def add_file(archive, source, name, executable=False):
    info = zipfile.ZipInfo(f"{PREFIX}/{name}")
    info.create_system = 3
    info.external_attr = ((0o100755 if executable else 0o100644) << 16)
    info.compress_type = zipfile.ZIP_DEFLATED
    digest = hashlib.sha256()
    with source.open("rb") as stream, archive.open(info, "w", force_zip64=True) as target:
        while chunk := stream.read(1024 * 1024):
            digest.update(chunk)
            target.write(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output")
    parser.add_argument("voice_directory", nargs="?")
    parser.add_argument("--personal-archive")
    parser.add_argument("--web-client")
    args = parser.parse_args()
    output = Path(args.output).resolve()
    if output.exists():
        raise SystemExit(f"Refusing to overwrite: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    files = tracked_files()
    if not any(path.as_posix() == "安装并启动 ORIN.command" for path in files):
        raise SystemExit("Installer entry point must be tracked by Git")
    voice_dir = Path(args.voice_directory).resolve() if args.voice_directory else None
    voices = []
    if voice_dir:
        for voice in VOICES:
            for suffix in (".onnx", ".onnx.json"):
                source = voice_dir / (voice + suffix)
                if not source.is_file():
                    raise SystemExit(f"Missing voice file: {source}")
                voices.append((source, f"voice-models/{source.name}"))
    private_files = []
    if args.personal_archive:
        personal = Path(args.personal_archive).resolve()
        if not personal.is_file() or not personal.name.startswith("orin-personal-migration-") or not personal.name.endswith(".tar.gz"):
            raise SystemExit("Expected an existing orin-personal-migration-*.tar.gz archive")
        private_files.append((personal, personal.name))
    if args.web_client:
        client = Path(args.web_client).resolve()
        if not client.is_file():
            raise SystemExit(f"Missing OAuth client file: {client}")
        config = json.loads(client.read_text(encoding="utf-8"))
        if not config.get("web", {}).get("client_id") or not config["web"].get("client_secret"):
            raise SystemExit("Expected a valid Web OAuth client config")
        private_files.append((client, "youtube-web-client.json"))
    manifest = {"kind": "ORIN Mac local installer", "includesPersonalData": bool(args.personal_archive),
                "includesOAuthCredentials": bool(args.web_client), "files": {}}
    try:
        with zipfile.ZipFile(output, "w", allowZip64=True) as archive:
            for relative in files:
                source = ROOT / relative
                if not source.is_file():
                    continue
                name = relative.as_posix()
                manifest["files"][name] = add_file(archive, source, name, name.endswith(".command"))
            for source, name in voices:
                manifest["files"][name] = add_file(archive, source, name)
            for source, name in private_files:
                manifest["files"][name] = add_file(archive, source, name)
            info = zipfile.ZipInfo(f"{PREFIX}/INSTALLER_MANIFEST.json")
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, json.dumps(manifest, ensure_ascii=False, indent=2))
    except BaseException:
        output.unlink(missing_ok=True)
        raise
    print(json.dumps({"zip": str(output), "bytes": output.stat().st_size,
                      "files": len(manifest["files"]), "voices": len(voices),
                      "personal": bool(args.personal_archive)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
