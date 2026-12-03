"""Local single-person video editing with MediaPipe and FFmpeg."""

import argparse
import json
import subprocess as sp
import tempfile
import time
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np


def run(*args):
    return sp.check_output([str(arg) for arg in args])


def office(w, h):
    image = np.zeros((h, w, 3), np.uint8)
    image[:, :] = (65, 42, 28)
    floor = int(.73 * h)
    image[floor:] = (51, 29, 25)
    for x in range(0, w, max(1, w // 10)):
        cv2.line(image, (w // 2, floor), (x, h), (75, 47, 45), 1)
    for y in (.77, .84, .94):
        cv2.line(image, (0, int(y*h)), (w, int(y*h)), (75, 47, 45), 1)
    for x in (.07, .68):
        x0, x1 = int(x*w), int((x+.25)*w)
        cv2.rectangle(image, (x0, int(h*.15)), (x1, int(h*.57)), (140, 99, 63), -1)
        for u in (0, .5, 1):
            px = round(x0+(x1-x0)*u)
            cv2.line(image, (px, int(h*.15)), (px, int(h*.57)), (106, 67, 41), 3)
    return image


def robot(bg, points):
    """Retarget visible human joints to an original 2D robot."""
    image = bg.copy()
    h, w = image.shape[:2]
    p = np.round(points[:, :2] * [w, h]).astype(np.int32)
    shoulder = (p[11] + p[12]) / 2
    hips = (p[23] + p[24]) / 2
    size = max(9, round(np.linalg.norm(shoulder - hips) * .24))
    ink, metal, glow, joint = (36, 25, 19), (207, 190, 99), (147, 244, 119), (228, 181, 78)
    for chain in ((11, 13, 15), (12, 14, 16), (23, 25, 27, 31), (24, 26, 28, 32)):
        for a, b in zip(chain, chain[1:]):
            if min(points[a, 2], points[b, 2]) < .42:
                continue
            cv2.line(image, tuple(p[a]), tuple(p[b]), ink, size + 5, cv2.LINE_AA)
            cv2.line(image, tuple(p[a]), tuple(p[b]), metal, size, cv2.LINE_AA)
            cv2.circle(image, tuple(p[b]), max(3, size // 3), joint, -1, cv2.LINE_AA)
    chest = p[[11, 12, 24, 23]]
    cv2.fillConvexPoly(image, chest, metal, cv2.LINE_AA)
    cv2.polylines(image, [chest], True, ink, 3, cv2.LINE_AA)
    center = tuple(np.round((shoulder + hips)/2).astype(int))
    cv2.circle(image, center, max(3, size//3), glow, -1, cv2.LINE_AA)
    cx, cy = p[0]
    cv2.rectangle(image, (cx-size, cy-size), (cx+size, cy+size), ink, -1)
    cv2.rectangle(image, (cx-size+3, cy-size+3), (cx+size-3, cy+size-3), metal, -1)
    cv2.line(image, (cx-size//2, cy), (cx+size//2, cy), glow, max(2, size//4), cv2.LINE_AA)
    return image


def edit(args):
    started = time.perf_counter()
    if args.seconds <= 0 or not 1 <= args.fps <= 120 or args.max_side < 64 or args.start < 0:
        raise ValueError("Check clip start, duration, FPS, and maximum side.")
    if args.lowered_pose_image and not args.character_image:
        raise ValueError("An alternate pose needs a primary character image.")
    if args.preserve_body and not args.character_image:
        raise ValueError("Appearance transfer needs a character image.")
    media = json.loads(run("ffprobe", "-v", "error", "-show_streams", "-of", "json", args.input))
    has_audio = any(x["codec_type"] == "audio" for x in media["streams"])
    args.output.mkdir(parents=True, exist_ok=True)
    if any(args.output.iterdir()):
        raise ValueError("Use an empty output directory.")
    with tempfile.TemporaryDirectory(dir=args.output) as tmp:
        tmp = Path(tmp)
        source = tmp / "input.mp4"
        run("ffmpeg", "-v", "error", "-ss", args.start, "-i", args.input, "-t", args.seconds,
            "-vf", f"scale='min({args.max_side},iw)':'min({args.max_side},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps={args.fps}",
            "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", source)
        cap = cv2.VideoCapture(str(source))
        if not cap.isOpened():
            raise ValueError("Cannot decode normalized source.")
        w, h = (int(cap.get(key)) for key in (cv2.CAP_PROP_FRAME_WIDTH, cv2.CAP_PROP_FRAME_HEIGHT))
        if args.background:
            bgr = cv2.imdecode(np.fromfile(args.background, np.uint8), cv2.IMREAD_COLOR)
            if bgr is None:
                raise ValueError("Cannot read background image.")
            bh, bw = bgr.shape[:2]
            scale = max(w / bw, h / bh)
            bg = cv2.resize(bgr, (max(w, round(bw*scale)), max(h, round(bh*scale))))
            y, x = (bg.shape[0] - h)//2, (bg.shape[1] - w)//2
            bg = bg[y:y+h, x:x+w].copy()
        else:
            bg = office(w, h)
        tasks = mp.tasks.vision
        def mp_image(rgb):
            return mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

        model = mp.tasks.BaseOptions(model_asset_buffer=args.model.read_bytes())
        options = tasks.PoseLandmarkerOptions(
            base_options=model,
            running_mode=tasks.RunningMode.VIDEO, output_segmentation_masks=True,
        )
        portrait = None
        appearance = None
        if args.character_image:
            from portrait_warp import PortraitWarp, PosePair
            image_options = tasks.PoseLandmarkerOptions(base_options=model, output_segmentation_masks=True)
            with tasks.PoseLandmarker.create_from_options(image_options) as ref_detector:
                if args.preserve_body:
                    from appearance_transfer import AppearanceTransfer
                    appearance = AppearanceTransfer(args.character_image, ref_detector, mp_image)
                else:
                    portrait = PortraitWarp(args.character_image, w, h, ref_detector, mp_image)
                    if args.lowered_pose_image:
                        lowered = PortraitWarp(args.lowered_pose_image, w, h, ref_detector, mp_image)
                        portrait = PosePair(portrait, lowered)
        names = ("background", "character") if args.mode == "both" else (args.mode,)
        writers = {}
        count = detected = 0
        misses = longest_miss = 0
        points = None
        try:
            for name in names:
                writers[name] = sp.Popen(["ffmpeg", "-v", "error", "-f", "rawvideo", "-pixel_format", "bgr24",
                    "-video_size", f"{w}x{h}", "-framerate", str(args.fps), "-i", "-", "-an", "-c:v", "libx264",
                    "-preset", "fast", "-pix_fmt", "yuv420p", str(tmp / f"{name}.mp4")], stdin=sp.PIPE)
            with tasks.PoseLandmarker.create_from_options(options) as tracker:
                while True:
                    ok, frame = cap.read()
                    if not ok:
                        break
                    result = tracker.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB,
                        data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)), round(count * 1000 / args.fps))
                    count += 1
                    if result.pose_landmarks and result.segmentation_masks:
                        raw = np.array([(p.x, p.y, p.visibility) for p in result.pose_landmarks[0]])
                        if points is not None:
                            raw[:, :2] = .70 * raw[:, :2] + .30 * points[:, :2]
                        points = raw
                        alpha = result.segmentation_masks[0].numpy_view()
                        alpha = np.clip((cv2.resize(alpha, (w, h)) - .14) / .77, 0, 1)[..., None]
                        replaced = np.rint(frame * alpha + bg * (1 - alpha)).astype(np.uint8)
                        detected += 1
                        misses = 0
                    else:
                        misses += 1
                        longest_miss = max(longest_miss, misses)
                        replaced = frame
                    if "background" in writers:
                        writers["background"].stdin.write(replaced.tobytes())
                    if "character" in writers:
                        avatar = bg
                        if points is not None and misses <= 2:
                            if appearance and not misses:
                                avatar = appearance.render(frame, bg, alpha, points)
                            elif not appearance:
                                avatar = portrait.render(bg, points) if portrait else robot(bg, points)
                        writers["character"].stdin.write(avatar.tobytes())
        finally:
            cap.release()
            for writer in writers.values():
                writer.stdin.close()
            bad = [writer.wait() for writer in writers.values()]
        if any(bad) or not count or longest_miss or detected != count:
            raise RuntimeError(f"Output not released: encoder or pose check failed ({detected}/{count}; gap {longest_miss}). Split to a continuous, clearly visible single-person shot.")
        for name in names:
            stage = tmp / f"{name}-checked.mp4"
            silent = tmp / f"{name}.mp4"
            if has_audio:
                run("ffmpeg", "-v", "error", "-i", silent, "-ss", args.start, "-i", args.input,
                    "-map", "0:v:0", "-map", "1:a:0", "-t", count / args.fps, "-c:v", "copy",
                    "-c:a", "aac", "-movflags", "+faststart", stage)
            else:
                silent.rename(stage)
            run("ffmpeg", "-v", "error", "-xerror", "-i", stage, "-f", "null", "-")
        for name in names:
            (tmp / f"{name}-checked.mp4").rename(args.output / f"{name}.mp4")
    report = {"engine": "MediaPipe Pose Landmarker Lite (CPU)", "source": args.input.name,
              "start_seconds": args.start, "frames": count, "pose_frames": detected, "fps": args.fps,
              "duration_seconds": count/args.fps, "dimensions": [w, h], "source_has_audio": has_audio,
              "elapsed_seconds": round(time.perf_counter()-started, 2), "outputs": [f"{n}.mp4" for n in names],
              "character_image": args.character_image.name if args.character_image else None,
              "preserve_body": args.preserve_body,
              "lowered_pose_image": args.lowered_pose_image.name if args.lowered_pose_image else None,
              "background_image": args.background.name if args.background else None}
    (args.output / "qc.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--background", type=Path)
    parser.add_argument("--character-image", type=Path, help="A matching full-body reference image for a 2D photo rig")
    parser.add_argument("--preserve-body", action="store_true", help="Keep the source body geometry and transfer face and garment appearance")
    parser.add_argument("--lowered-pose-image", type=Path, help="Optional same-character deep-squat reference")
    parser.add_argument("--mode", choices=("background", "character", "both"), default="both")
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--seconds", type=float, default=8)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--max-side", type=int, default=640)
    edit(parser.parse_args())
