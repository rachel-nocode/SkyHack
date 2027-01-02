"""Ties every spot on the rider to its bones, and finds its place on the painted canvas."""

from __future__ import annotations

from typing import Callable

import numpy as np

from limbs import Wrap, smooth
from parts import Item
from rider import CROWN, DOWN_ARM, DOWN_LEG, UP_ARM, UP_LEG, back, foot, fore_arm, shaft, shin, spine, thigh, trunk, upper_arm
from rig import BONES, FORE_ARM, OTHER_SIDE
from shapes import Points

# ---- Bones ---------------------------------------------------------------------------------------

BONE = {name: i for i, name in enumerate(BONES)}


def mirrored(p: Points) -> Points:
    return p * np.array([-1, 1, 1], np.float32)


def nearest(distances: dict[str, np.ndarray], soft: float) -> dict[str, np.ndarray]:
    """Shares each spot out between the limbs closest to it."""
    closest = np.min(list(distances.values()), axis=0)
    return {name: np.exp((closest - far) / soft) for name, far in distances.items()}


def suit(p: Points) -> dict[str, np.ndarray]:
    limbs = {'upperArm': upper_arm, 'foreArm': fore_arm, 'thigh': thigh, 'shin': shin}
    far = {name + side: limb()(q) for name, limb in limbs.items() for side, q in (('R', p), ('L', mirrored(p)))}
    pull = nearest({'trunk': trunk()(p), **far}, 0.017)
    middle = pull.pop('trunk')
    upper = smooth(0.165, 0.325, spine().measure(p)[0])
    return {'pelvis': middle * (1 - upper), 'chest': middle * upper, **pull}


def neck(p: Points) -> dict[str, np.ndarray]:
    head = smooth(1.330, 1.430, p[:, 1])
    return {'chest': 1 - head, 'head': head}


def glove(p: Points) -> dict[str, np.ndarray]:
    hand = smooth(FORE_ARM.length - 0.022, FORE_ARM.length + 0.024, FORE_ARM.local(p)[:, 1])
    return {'foreArmR': 1 - hand, 'handR': hand}


def boot(p: Points) -> dict[str, np.ndarray]:
    return nearest({'shinR': shaft()(p), 'footR': foot()(p)}, 0.014)


RULES: dict[str, Callable[[Points], dict[str, np.ndarray]]] = {'suit': suit, 'neck': neck, 'glove': glove, 'boot': boot}


def carry(item: Item) -> np.ndarray:
    """For each corner: its first bone, its second bone, and how far out of 255 it follows the second."""
    points = mirrored(item.mesh.points) if item.left else item.mesh.points
    rule = item.part.bone
    if rule in RULES:
        pulls = np.zeros((len(points), len(BONES)), np.float64)
        for name, pull in RULES[rule](points).items():
            pulls[:, BONE[name]] = pull
        order = np.argsort(-pulls, axis=1)[:, :3]
        first, second, third = np.take_along_axis(pulls, order, 1).T
        # Taking the third bone's pull off both means nothing jumps where two bones swap places.
        share = (second - third) / np.maximum(first + second - 2 * third, 1e-9)
        bones = order[:, :2]
    else:
        bones, share = np.full((len(points), 2), BONE[rule]), np.zeros(len(points))
    if item.left:
        bones = OTHER_SIDE[bones]
    return np.column_stack([bones, np.round(share * 255)]).astype(np.uint8)


# ---- The canvas ----------------------------------------------------------------------------------

# Where each panel is painted: its place on the canvas (left, top, width, height, from 0 to 1), then the metres it
# covers (left, bottom, right, top) the way someone looking at it sees them.
CANVAS = {
    'back': ((0.000, 0.000, 0.400, 0.640), (-0.192, 0.000, 0.192, 0.614)),
    'helmet': ((0.400, 0.000, 0.420, 0.420), (-0.350, -0.350, 0.350, 0.350)),
    'sleeve': ((0.820, 0.000, 0.167, 0.448), (-0.080, -0.480, 0.080, -0.051)),
    'legR': ((0.400, 0.448, 0.333, 0.219), (0.030, -0.100, 0.350, 0.110)),
    'legL': ((0.400, 0.667, 0.333, 0.219), (-0.350, -0.100, -0.030, 0.110)),
    'shin': ((0.733, 0.448, 0.198, 0.323), (-0.060, -0.370, 0.130, -0.060)),
    'chest': ((0.000, 0.640, 0.250, 0.260), (-0.183, 0.220, 0.183, 0.600)),
}


def looked_at(wrap: str, left: bool, p: Points) -> tuple[str, np.ndarray, np.ndarray]:
    """The panel a pattern is painted on, with metres to the right and up for someone looking straight at it."""
    turn = -1 if left else 1
    pattern: Wrap = {'back': back(), 'chest': back(), 'helmet': CROWN, 'sleeve': UP_ARM, 'forearm': DOWN_ARM, 'leg': UP_LEG, 'shin': DOWN_LEG}[wrap]
    across, along = pattern(p)
    if wrap in ('back', 'helmet'):
        return wrap, across, along
    if wrap == 'chest':
        return wrap, -across, along
    if wrap in ('sleeve', 'forearm'):
        return 'sleeve', across * -turn, -along
    if wrap == 'leg':
        return ('legL' if left else 'legR'), along * turn, across
    return wrap, across * turn, -along


def dress(item: Item) -> np.ndarray:
    """Where each corner lies on the canvas, out of 65535. The second number counts up from the bottom."""
    points = item.mesh.points
    if not item.part.wrap:
        return np.zeros((len(points), 2), np.uint16)
    panel, right, up = looked_at(item.part.wrap, item.left, mirrored(points) if item.left else points)
    (x, y, width, height), (low_x, low_y, high_x, high_y) = CANVAS[panel]
    # A hair inside the edges, so no neighbour's paint can bleed in.
    at_x = np.clip((right - low_x) / (high_x - low_x), 0.004, 0.996)
    at_y = np.clip((up - low_y) / (high_y - low_y), 0.004, 0.996)
    spots = np.stack([x + at_x * width, 1 - y - (1 - at_y) * height], 1)
    return np.round(spots * 65535).astype(np.uint16)
