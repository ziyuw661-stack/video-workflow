"""Transfer a photographic character's appearance without warping the body."""

import cv2
import numpy as np
from PIL import Image


FACE_POINTS = [0, 2, 5, 7, 8, 9, 10]


class AppearanceTransfer:
    def __init__(self, reference, detector, image_factory):
        with Image.open(reference) as pictured:
            pictured = pictured.convert("RGBA")
            pictured.thumbnail((900, 1500), Image.Resampling.LANCZOS)
            rgba = np.array(pictured)
        h, w = rgba.shape[:2]
        result = detector.detect(image_factory(rgba[:, :, :3].copy()))
        if not result.pose_landmarks:
            raise ValueError("Cannot locate the reference character.")
        points = np.array([(p.x*w, p.y*h, p.visibility) for p in result.pose_landmarks[0]])
        self.reference = points[FACE_POINTS, :2].astype(np.float32)
        nose, ear = points[0, :2], points[8 if points[8, 2] > points[7, 2] else 7, :2]
        radius = max(8, float(np.linalg.norm(nose-ear)))
        center = nose + (ear-nose) * .32
        cx, cy = np.rint(center).astype(int)
        margin = max(2, round(radius*.16))
        self.skin_sample = np.median(rgba[cy-margin:cy+margin+1, cx-margin:cx+margin+1, :3],
                                     axis=(0, 1))[::-1].astype(np.float32)
        mask = np.zeros((h, w), np.float32)
        cv2.ellipse(mask, tuple(np.rint(center).astype(int)),
                    (round(radius*.85), round(radius*1.17)), 0, 0, 360, 1, -1)
        mask = cv2.GaussianBlur(mask, (0, 0), radius*.20) * (rgba[:, :, 3] / 255)
        self.texture = np.dstack((rgba[:, :, :3][:, :, ::-1] * mask[..., None], mask)).astype(np.float32)

    def render(self, frame, background, alpha, pose):
        h, w = frame.shape[:2]
        points = pose[:, :2] * [w, h]
        # The original pixels retain limb geometry, fingers and their occlusions.
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
        hue, sat, value = cv2.split(hsv)
        top = max(0, int(min(points[11, 1], points[12, 1]) - .006*h))
        bottom = min(h, int(max(points[23, 1], points[24, 1])))
        blue, green, red_channel = cv2.split(frame)
        red = ((hue < 10) | (hue > 167)) & (sat > 175)
        red &= (red_channel > green.astype(np.float32)*1.66) & (red_channel > blue.astype(np.float32)*1.36)
        red[:top] = False
        red[bottom:] = False
        garment = cv2.GaussianBlur(red.astype(np.float32), (0, 0), 1.6)
        teal = cv2.cvtColor(cv2.merge((np.full_like(hue, 86), np.minimum(sat, 96),
                                      np.minimum(value.astype(np.float32)*.80+12, 255).astype(np.uint8))),
                            cv2.COLOR_HSV2BGR)
        person = frame * (1-garment[..., None]) + teal * garment[..., None]

        out = person * alpha + background * (1-alpha)
        target = points[FACE_POINTS].astype(np.float32)
        matrix, _ = cv2.estimateAffinePartial2D(self.reference, target, method=cv2.LMEDS)
        if matrix is not None and np.isfinite(matrix).all():
            tx, ty = np.rint(points[0]).astype(int)
            patch = frame[max(0,ty-4):min(h,ty+5), max(0,tx-4):min(w,tx+5)]
            shift = np.zeros(3, np.float32)
            if patch.size:
                shift = (np.median(patch, axis=(0,1)).astype(np.float32) - self.skin_sample) * .52
                shift = np.clip(shift, -60, 32)
            face = cv2.warpAffine(self.texture, matrix, (w, h), flags=cv2.INTER_LINEAR)
            blend = face[:, :, 3:4] * alpha
            out = out * (1-blend) + (face[:, :, :3] + face[:, :, 3:4]*shift) * alpha
        return np.clip(out, 0, 255).astype(np.uint8)
