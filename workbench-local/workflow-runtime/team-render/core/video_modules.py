"""Common scene rendering, with a portable adaptation of Muse whiteboard reveal."""
from pathlib import Path
import subprocess
import math
import json
from PIL import Image, ImageColor, ImageDraw, ImageChops

ASSETS=Path(__file__).resolve().parents[1]/"assets"

def configure(spec,module):
    if module not in ("slideshow","whiteboard_basic","whiteboard_handwrite","stickman_story","media_montage","pet_cartoon"):
        raise ValueError("Unavailable video module: "+str(module))
    spec["module"]=module
    if module in ("whiteboard_basic", "whiteboard_handwrite"):
        style={"background":"#FFFFFF","foreground":"#20252A","accent":"#156B58"}
        if spec.get("language","").startswith("en") and (ASSETS/"Caveat-Bold.ttf").is_file():
            style.setdefault("font",str(ASSETS/"Caveat-Bold.ttf"))
        spec["style"]={**style, **spec.get("style", {})}
        spec.setdefault("subtitle_mode","separate")
    if spec.get("subtitle_mode","burned") not in ("burned","separate"):
        raise ValueError("Unknown subtitle mode")
    return spec

def render_whiteboard(image,audio,clip,frames,background):
    if frames<1:
        raise ValueError("No video frames")
    with Image.open(image) as source:
        art=source.convert("RGB")
    w,h=art.size
    bg=ImageColor.getrgb(background)
    # Use the original hand asset only if the operator explicitly enables it
    # in a future licensed asset configuration. This reveal uses no hand image.
    bands=[(0,h//5),(h//5,h//2),(h//2,3*h//4),(3*h//4,h)]
    writing=max(1,int(frames*.72))
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo",
         "-pixel_format","rgb24","-video_size",f"{w}x{h}","-framerate","25",
         "-i","pipe:0","-i",str(audio),"-map","0:v","-map","1:a","-af","apad",
         "-t",f"{frames/25:.3f}","-c:v","libx264","-preset","fast","-crf","20",
         "-pix_fmt","yuv420p","-c:a","aac","-ar","48000","-ac","2",str(clip)]
    proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in range(frames):
            if i>=writing:
                frame=art
            else:
                progress=i/writing*len(bands)
                active=min(len(bands)-1,int(progress))
                x=int(w*(progress-active))
                y0,y1=bands[active]
                frame=Image.new("RGB",(w,h),bg)
                if y0:
                    frame.paste(art.crop((0,0,w,y0)),(0,0))
                if x:
                    frame.paste(art.crop((0,y0,x,y1)),(0,y0))
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("FFmpeg whiteboard encoding failed")
    except BaseException:
        proc.kill()
        proc.wait()
        raise


def render_handwriting(image, audio, clip, frames, background, hand_asset):
    """Reveal handwritten lines continuously while the owner's marker hand follows the ink."""
    if frames < 1:
        raise ValueError("No video frames")
    with Image.open(image) as source:
        art = source.convert("RGB")
    w, h = art.size
    bg = Image.new("RGB", (w, h), ImageColor.getrgb(background))
    hand_asset = Path(hand_asset)
    if not hand_asset.is_file():
        raise FileNotFoundError("Whiteboard marker hand asset unavailable")
    with Image.open(hand_asset) as source:
        hand = source.convert("RGBA")
    hand_width = max(160, round(w * .38))
    hand = hand.resize((hand_width, round(hand.height * hand_width / hand.width)), Image.Resampling.LANCZOS)
    tip = (round(hand.width * .225), round(hand.height * .79))
    ink = ImageChops.difference(art, bg).convert("L").point(lambda value: 255 if value > 20 else 0)
    # Keep the title, explanation and underline as separate writing passes.
    regions = [(round(h*.12), round(h*.43)), (round(h*.43), round(h*.64)), (round(h*.64), round(h*.87))]
    strokes = []
    for y0, y1 in regions:
        rows = [y for y in range(y0, y1) if ink.crop((0, y, w, y+1)).getbbox()]
        if not rows:
            continue
        groups = [[rows[0], rows[0]+1]]
        for y in rows[1:]:
            if y-groups[-1][1] <= max(8, h//160):
                groups[-1][1] = y+1
            else:
                groups.append([y, y+1])
        for top, bottom in groups:
            bounds = ink.crop((0, top, w, bottom)).getbbox()
            if bounds:
                strokes.append((bounds[0], top, bounds[2], bottom))
    if not strokes:
        raise ValueError("No handwriting found in the whiteboard scene")
    writing_frames = max(1, round(frames * .78))
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
           "-pixel_format", "rgb24", "-video_size", f"{w}x{h}", "-framerate", "25",
           "-i", "pipe:0", "-i", str(audio), "-map", "0:v", "-map", "1:a", "-af", "apad",
           "-t", f"{frames/25:.3f}", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", str(clip)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for i in range(frames):
            frame = bg.copy()
            if i >= writing_frames:
                frame = art.copy()
            else:
                position = i / writing_frames * len(strokes)
                active = min(len(strokes)-1, int(position))
                for x0, y0, x1, y1 in strokes[:active]:
                    frame.paste(art.crop((x0, y0, x1, y1)), (x0, y0))
                x0, y0, x1, y1 = strokes[active]
                x = x0 + round((x1-x0) * (position-active))
                if x > x0:
                    frame.paste(art.crop((x0, y0, x, y1)), (x0, y0))
                if i > 0:
                    pen_y = y0 + round((y1-y0)*.78)
                    frame.paste(hand, (x-tip[0], pen_y-tip[1]), hand)
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("FFmpeg handwriting encoding failed")
    except BaseException:
        proc.kill()
        proc.wait()
        raise

def render_stickman_story(image, audio, clip, frames, action, foreground, accent):
    """Animate a drawn character on every frame; no still-image pan or fake AI motion."""
    if action not in ("wave", "walk", "jump", "dance"):
        raise ValueError("Unsupported stickman action")
    with Image.open(image) as source:
        art = source.convert("RGB")
    w, h = art.size
    ink = ImageColor.getrgb(foreground)
    highlight = ImageColor.getrgb(accent)
    width = max(4, round(w * .011))
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
           "-pixel_format", "rgb24", "-video_size", f"{w}x{h}", "-framerate", "25",
           "-i", "pipe:0", "-i", str(audio), "-map", "0:v", "-map", "1:a", "-af", "apad",
           "-t", f"{frames/25:.3f}", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", str(clip)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for i in range(frames):
            t = i / 25
            phase = math.sin(t * math.tau * 1.7)
            center_x = w * (.50 + (.16 * (i / max(1, frames - 1) - .5) if action == "walk" else .025 * phase))
            bounce = (abs(phase) * .045 * h if action in ("jump", "dance") else abs(phase) * .009 * h)
            head_y = h * .42 - bounce
            radius = w * .052
            shoulder_y = head_y + radius * 1.55
            hip_y = shoulder_y + h * .155
            arm_span = w * .11
            leg_span = w * .075
            frame = art.copy()
            draw = ImageDraw.Draw(frame)
            draw.ellipse((center_x-radius, head_y-radius, center_x+radius, head_y+radius),
                         outline=ink, width=width)
            draw.ellipse((center_x-radius*.36, head_y-radius*.17, center_x-radius*.25, head_y-radius*.03), fill=ink)
            draw.ellipse((center_x+radius*.25, head_y-radius*.17, center_x+radius*.36, head_y-radius*.03), fill=ink)
            smile = radius * (.20 if action != "dance" else .38)
            draw.arc((center_x-smile, head_y, center_x+smile, head_y+radius*.48), 0, 180, fill=ink, width=max(2,width//2))
            draw.line((center_x, head_y+radius, center_x, hip_y), fill=ink, width=width)
            left_hand_y = shoulder_y + (h*.085 if action == "walk" else h*.04 * phase)
            right_hand_y = shoulder_y - (h*.12 if action in ("wave", "dance") else -h*.04 * phase)
            draw.line((center_x, shoulder_y, center_x-arm_span, left_hand_y), fill=ink, width=width)
            draw.line((center_x, shoulder_y, center_x+arm_span, right_hand_y), fill=ink, width=width)
            draw.ellipse((center_x+arm_span-width, right_hand_y-width, center_x+arm_span+width, right_hand_y+width), fill=highlight)
            foot_y = h*.73 - bounce
            stride = leg_span * phase if action == "walk" else leg_span*.35*phase
            draw.line((center_x, hip_y, center_x-leg_span+stride, foot_y), fill=ink, width=width)
            draw.line((center_x, hip_y, center_x+leg_span+stride, foot_y), fill=ink, width=width)
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("FFmpeg stickman encoding failed")
    except BaseException:
        proc.kill()
        proc.wait()
        raise

def render_media_montage(source, audio, clip, frames, width, height, scene_index, shots=None):
    """Cut and reframe user-authorized moving footage under the generated narration."""
    info = json.loads(subprocess.check_output(["ffprobe","-v","error","-show_format","-of","json",str(source)], text=True))
    total = float(info["format"]["duration"])
    if total <= 0:
        raise ValueError("Source footage has no duration")
    starts = [float(s["start"]) for s in shots or [] if isinstance(s, dict) and 0 <= float(s.get("start",-1)) < total]
    start = starts[scene_index % len(starts)] if starts else (scene_index * (total / 4)) % total
    start = min(start, max(0, total - .25))
    duration = frames / 25
    vf = f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps=25,format=yuv420p"
    cmd = ["ffmpeg","-hide_banner","-loglevel","error","-y","-stream_loop","-1","-ss",f"{start:.3f}",
           "-i",str(source),"-i",str(audio),"-map","0:v:0","-map","1:a:0","-vf",vf,"-af","apad",
           "-t",f"{duration:.3f}","-c:v","libx264","-preset","fast","-crf","20",
           "-c:a","aac","-ar","48000","-ac","2",str(clip)]
    subprocess.run(cmd, check=True, timeout=max(120, duration * 15))
    return round(start, 3)

def render_pet_cartoon(image, audio, clip, frames, character, accent):
    """Draw a consistent two-dimensional pet with per-frame movement."""
    with Image.open(image) as source:
        art = source.convert("RGB")
    w, h = art.size
    fur = ImageColor.getrgb(character.get("color", "#DE9C5A"))
    ink = ImageColor.getrgb(character.get("outline", "#1B263B"))
    highlight = ImageColor.getrgb(accent)
    species = character.get("species", "cat")
    if species not in ("cat", "dog"):
        raise ValueError("Only cat and dog cartoon rigs are available")
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
           "-pixel_format", "rgb24", "-video_size", f"{w}x{h}", "-framerate", "25",
           "-i", "pipe:0", "-i", str(audio), "-map", "0:v", "-map", "1:a", "-af", "apad",
           "-t", f"{frames/25:.3f}", "-c:v", "libx264", "-preset", "fast", "-crf", "20",
           "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", str(clip)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for i in range(frames):
            t = i/25
            beat = math.sin(t*math.tau*1.8)
            sway = w*.03*beat
            bob = h*.027*abs(beat)
            x, y = w*.5+sway, h*.42-bob
            head = w*.13
            body_w, body_h = w*.14, h*.10
            frame = art.copy()
            draw = ImageDraw.Draw(frame)
            tail_x = x+body_w*.75
            draw.arc((tail_x,y+body_h*.32,tail_x+w*.16,y+body_h*1.45),
                     185, 355+20*beat, fill=fur, width=max(8,round(w*.018)))
            draw.ellipse((x-body_w,y+head*.58,x+body_w,y+head*.58+body_h*2),fill=fur,outline=ink,width=max(3,w//180))
            paw_y = y+head*.58+body_h*1.72
            for dx,dy in ((-.75,beat*.12),(.75,-beat*.12)):
                cx=x+dx*body_w
                draw.ellipse((cx-body_w*.24,paw_y+dy*body_h,cx+body_w*.24,paw_y+body_h*.32+dy*body_h),fill=fur,outline=ink,width=max(3,w//200))
            if species == "cat":
                for direction in (-1,1):
                    ear_x=x+direction*head*.68
                    draw.polygon([(ear_x-head*.33,y-head*.60),(ear_x+direction*head*.33,y-head*1.45),
                                  (ear_x+head*.33,y-head*.65)],fill=fur)
            else:
                for direction in (-1,1):
                    ear_x=x+direction*head*.85
                    draw.ellipse((ear_x-head*.32,y-head*.82,ear_x+head*.32,y+head*.26),fill=fur,outline=ink,width=max(3,w//200))
            draw.ellipse((x-head,y-head,x+head,y+head),fill=fur,outline=ink,width=max(4,w//170))
            for direction in (-1,1):
                ex=x+direction*head*.39
                draw.ellipse((ex-head*.12,y-head*.16,ex+head*.12,y+head*.02),fill=ink)
            draw.ellipse((x-head*.10,y+head*.10,x+head*.10,y+head*.23),fill=highlight)
            mouth_open = abs(math.sin(t*math.tau*2.4))
            draw.ellipse((x-head*.16,y+head*.30,x+head*.16,y+head*(.36+.22*mouth_open)),fill=ink)
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError("FFmpeg pet animation encoding failed")
    except BaseException:
        proc.kill()
        proc.wait()
        raise
