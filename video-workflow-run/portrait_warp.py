"""Pose-driven 2D image rig for a consistent photographic character."""

import cv2
import numpy as np
from PIL import Image


def knee_angle(points):
    angles = []
    for hip, knee, ankle in ((23, 25, 27), (24, 26, 28)):
        a, b = points[hip] - points[knee], points[ankle] - points[knee]
        cosine = np.dot(a, b) / max(1e-6, np.linalg.norm(a) * np.linalg.norm(b))
        angles.append(float(np.degrees(np.arccos(np.clip(cosine, -1, 1)))))
    return sum(angles) / 2


class PortraitWarp:
    def __init__(self, path, w, h, pose_detector, image_factory):
        with Image.open(path) as source:
            picture = source.convert("RGBA")
        picture.thumbnail((w, h), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (w, h))
        canvas.paste(picture, ((w-picture.width)//2, (h-picture.height)//2))
        rgba = np.asarray(canvas)
        rgb = rgba[:, :, :3].copy()
        result = pose_detector.detect(image_factory(rgb))
        if not result.pose_landmarks or not result.segmentation_masks:
            raise ValueError("Character image must show one recognizable full-body person.")
        alpha = rgba[:, :, 3].astype(np.float32) / 255
        if float((alpha > .9).mean()) > .70:
            mask = result.segmentation_masks[0].numpy_view()
            alpha = np.clip((cv2.resize(mask, (w, h)) - .15) / .72, 0, 1)
        self.w, self.h = w, h
        positions = np.asarray([(p.x*w, p.y*h) for p in result.pose_landmarks[0]], np.float32)
        self.bend = knee_angle(positions)
        self.ids = []
        anchors = []
        for idx in (0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32):
            q = np.clip(positions[idx], [1, 1], [w-2, h-2])
            if all(np.linalg.norm(q - old) > 3 for old in anchors):
                self.ids.append(idx)
                anchors.append(q)
        self.core = np.asarray(anchors, np.float32)
        ys, xs = np.where(alpha > .35)
        if not len(xs):
            raise ValueError("Character foreground is empty.")
        left, right = max(0, int(xs.min())-5), min(w-1, int(xs.max())+5)
        top, bottom = max(0, int(ys.min())-5), min(h-1, int(ys.max())+5)
        space = [(x, y) for x in np.linspace(left, right, 7) for y in (top, bottom)]
        space.extend((x, y) for y in np.linspace(top, bottom, 12)[1:-1] for x in (left, right))
        outline = np.asarray([q for q in space if np.min(np.linalg.norm(self.core-q, axis=1)) > 4], np.float32)
        if not len(outline):
            raise ValueError("Character foreground is too small for the rig.")
        distance = np.linalg.norm(outline[:, None, :] - self.core[None, :, :], axis=-1)
        nearest = np.argsort(distance, axis=1)[:, :3]
        weights = 1.0 / np.maximum(8, np.take_along_axis(distance, nearest, axis=1))**3
        self.nearest = nearest
        self.weights = weights / weights.sum(axis=1, keepdims=True)
        self.anchors = np.vstack((self.core, outline)).astype(np.float32)
        subdiv = cv2.Subdiv2D((0, 0, w, h))
        for point in self.anchors:
            subdiv.insert(tuple(map(float, point)))
        self.triangles = []
        for triangle in subdiv.getTriangleList().reshape(-1, 3, 2):
            closest = np.linalg.norm(self.anchors[None, :, :] - triangle[:, None, :], axis=-1).argmin(axis=1)
            if len(set(closest)) == 3 and np.max(np.linalg.norm(self.anchors[closest] - triangle, axis=1)) < .1:
                self.triangles.append(closest)
        self.texture = np.dstack((rgb[:, :, ::-1].astype(np.float32) * alpha[:, :, None], alpha))

    def render(self, background, pose):
        motion = (pose[self.ids, :2] * [self.w, self.h] - self.core).astype(np.float32)
        outline = (motion[self.nearest] * self.weights[:, :, None]).sum(axis=1)
        target = (self.anchors + np.vstack((motion, outline))).astype(np.float32)
        mx = np.full((self.h, self.w), -1, np.float32)
        my = mx.copy()
        for ids in self.triangles:
            src, dst = self.anchors[ids], target[ids]
            if abs(cv2.contourArea(dst)) < .5:
                continue
            x, y, w, h = cv2.boundingRect(dst)
            x1, y1 = min(self.w, x+w), min(self.h, y+h)
            x, y = max(0, x), max(0, y)
            if x >= x1 or y >= y1:
                continue
            mask = np.zeros((y1-y, x1-x), np.uint8)
            cv2.fillConvexPoly(mask, np.rint(dst-[x,y]).astype(np.int32), 1)
            row, col = np.where(mask)
            matrix = cv2.getAffineTransform(dst, src)
            gy, gx = row+y, col+x
            mx[gy, gx] = matrix[0, 0]*gx + matrix[0, 1]*gy + matrix[0, 2]
            my[gy, gx] = matrix[1, 0]*gx + matrix[1, 1]*gy + matrix[1, 2]
        warped = cv2.remap(self.texture, mx, my, cv2.INTER_LINEAR)
        return np.clip(warped[:, :, :3] + background * (1-warped[:, :, 3:4]), 0, 255).astype(np.uint8)


class PosePair:
    def __init__(self, standing, lowered):
        self.standing, self.lowered = standing, lowered
        if standing.bend - lowered.bend < 15:
            raise ValueError("Alternate pose must show a noticeably deeper knee bend.")

    def render(self, background, pose):
        size = np.array([self.standing.w, self.standing.h])
        angle = knee_angle(pose[:, :2] * size)
        weight = np.clip((self.standing.bend - angle) / (self.standing.bend - self.lowered.bend), 0, 1)
        shadow = np.ones((*background.shape[:2],), np.float32)
        for idx in (31, 32):
            x, y = (pose[idx, :2] * size).astype(int)
            cv2.ellipse(shadow, (x+6, y+5), (max(5, size[0]//24), max(2, size[1]//145)),
                        0, 0, 360, .62, -1)
        shadow = cv2.GaussianBlur(shadow, (0, 0), 4)
        plate = (background * shadow[..., None]).astype(np.uint8)
        if weight <= .28:
            return self.standing.render(plate, pose)
        if weight >= .72:
            return self.lowered.render(plate, pose)
        weight = float((weight - .28) / .44)
        weight = weight * weight * (3 - 2 * weight)
        return cv2.addWeighted(self.standing.render(plate, pose), 1-weight,
                               self.lowered.render(plate, pose), weight, 0)
