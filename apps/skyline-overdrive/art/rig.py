"""The pose the rider is sculpted in, and which bones carry each spot on the body.

Riders are sculpted sitting on the bike, because that is how they are seen: every crease is already in the right
place, and the bones only bend the suit a little. `rider-pose.json` lists the joints on the right side. The left
side is its mirror image. The bones match `src/render/skeleton.ts`.
"""

from __future__ import annotations

import json
from copy import copy
from pathlib import Path

import numpy as np

from shapes import Points, Shape

POSE = {name: np.array(at, float) for name, at in json.loads((Path(__file__).parent / 'rider-pose.json').read_text()).items()}
BONES = ['pelvis', 'chest', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
OTHER_SIDE = np.array([BONES.index(name[:-1] + {'L': 'R', 'R': 'L'}[name[-1]]) if name[-1] in 'LR' else i for i, name in enumerate(BONES)], np.uint8)


def unit(way: np.ndarray) -> np.ndarray:
    return way / np.linalg.norm(way)


class Frame:
    """A place to sculpt one limb: y runs along the bone, z faces its front, and x points away from the bike."""

    def __init__(self, start: str, end: str, front: np.ndarray, outwards: np.ndarray) -> None:
        self.at = POSE[start]
        along = POSE[end] - self.at
        self.length = float(np.linalg.norm(along))
        y = along / self.length
        z = unit(front - y * (front @ y))
        x = np.cross(y, z)
        self.axes = np.stack([x if x @ outwards > 0 else -x, y, z])

    def tilted(self, degrees: float) -> Frame:
        """The same place, with y turned towards z."""
        other = copy(self)
        cos, sin = np.cos(np.radians(degrees)), np.sin(np.radians(degrees))
        x, y, z = self.axes
        other.axes = np.stack([x, y * cos + z * sin, z * cos - y * sin])
        return other

    def local(self, p: Points) -> Points:
        return ((p - self.at.astype(np.float32)) @ self.axes.T.astype(np.float32))

    def world(self, *spot: float) -> tuple[float, float, float]:
        return tuple(float(v) for v in self.at + np.array(spot) @ self.axes)

    def way(self, *direction: float) -> tuple[float, float, float]:
        return tuple(float(v) for v in np.array(direction) @ self.axes)

    def put(self, shape: Shape) -> Shape:
        """Moves a shape sculpted in this frame onto the rider."""
        corners = np.array([[a, b, c] for a in (shape.low[0], shape.high[0]) for b in (shape.low[1], shape.high[1]) for c in (shape.low[2], shape.high[2])])
        placed = corners @ self.axes + self.at
        return Shape(lambda p: shape.far(self.local(p)), tuple(placed.min(0)), tuple(placed.max(0)))


def _bend(root: str, joint: str, end: str) -> np.ndarray:
    """The way a knee or elbow points."""
    return POSE[joint] - (POSE[root] + POSE[end]) / 2


OUT = np.array([1.0, 0, 0])
KNEE, ELBOW = _bend('hip', 'knee', 'ankle'), _bend('shoulder', 'elbow', 'wrist')
THIGH = Frame('hip', 'knee', KNEE, OUT)
SHIN = Frame('knee', 'ankle', KNEE, OUT)
FOOT = Frame('ankle', 'toe', POSE['knee'] - POSE['ankle'], OUT)
# Boots: y runs along the flat of the sole.
SOLE = FOOT.tilted(16.6)
# Arms: z faces the way the elbow points.
UPPER_ARM = Frame('shoulder', 'elbow', ELBOW, np.array([0, 1.0, 0]))
FORE_ARM = Frame('elbow', 'wrist', ELBOW, np.array([0, 1.0, 0]))
# Hands: y runs forward from the wrist, z along the bar towards the thumb, x up through the back of the hand.
HAND = Frame('wrist', 'hand', POSE['fist'], np.array([0, 1.0, 0]))
SPINE = unit(POSE['neck'] - POSE['waist'])
CHEST = Frame('waist', 'neck', np.array([0, -SPINE[2], SPINE[1]]) * -1, OUT)
