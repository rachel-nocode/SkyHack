"""The night shift: the people who wait for what is in the box, and their stretcher.

Everyone is sculpted 1.75 metres tall, standing at the origin and facing -Z, with +X on their right. The game puts them in
their places and makes them taller or shorter. A head is a piece of its own, so that it can turn to watch the rider roll
in, and so is the arm that waves.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from functools import lru_cache, partial
from typing import Sequence

import numpy as np
from scipy.interpolate import CubicSpline

from finishes import BRUSHED, Finish
from limbs import creases, limb, ribs, sheet, smooth, swell
from machines import linear, piping
from meshing import Mesh, gradient, merge
from parts import Model
from shapes import Distance, Line, Points, Shape, ball, box, disc, extrude, flat_to, join_all, meet_in, outline, solid, tube

STAFF = Model()
part = partial(STAFF.part, levels=1)
# Everybody stands alone. A head only gets shade from its own body.
APART = True
SCALE = 1.0

# The colours come in the same order in `src/render/places/night-shift.ts`.
WHITE, SCRUBS, NAVY, FAIR, BROWN, DEEP, PALE, DARK = range(8)
COLORS = dict(enumerate(map(linear, ('#f2efe8', '#3b959c', '#303c58', '#dfa381', '#96603f', '#5c3b2c', '#a5dbe6', '#29211e'))))

COAT = Finish(WHITE, 0.78)
PAPER = Finish(PALE, 0.8)
LATEX = Finish(PALE, 0.42)
SHOE = Finish(WHITE, 0.55)
SOLE = Finish(PALE, 0.7)
HAIR = Finish(DARK, 0.58, 0, 0, BRUSHED)
STEEL = Finish(PALE, 0.24, 0.85)
HOSE = Finish(DARK, 0.36)
EYEBALL = Finish(WHITE, 0.12)
IRIS = Finish(DARK, 0.1)
PLASTIC = Finish(WHITE, 0.35)

Spot = tuple[float, float, float]


@dataclass(frozen=True)
class Arm:
    """A right arm. `turn` is how far the open hand is turned from pointing forwards with its palm up."""

    elbow: Spot
    wrist: Spot
    turn: Spot
    curl: float


@dataclass(frozen=True)
class Person:
    skin: int
    cloth: int
    right: Arm
    left: Arm
    coat: bool = False
    gloves: bool = False
    # How far one foot is in front of the other. Nobody stands like a statue.
    stride: float = 0.06


REACH = Arm((0.244, 1.130, -0.045), (0.150, 1.125, -0.300), (12, 14, 16), 0.35)
WAIT = Arm((0.240, 1.108, 0.028), (0.236, 0.862, -0.042), (-90, 72, 4), 0.85)
LIFT = Arm((0.256, 1.135, 0.010), (0.205, 1.000, -0.215), (-28, 10, 60), 0.75)
WAVE = Arm((0.388, 1.478, -0.035), (0.372, 1.730, -0.075), (84, 180, -4), 0.12)

PEOPLE = {
    'doctor': Person(BROWN, SCRUBS, REACH, replace(REACH, elbow=(0.242, 1.122, -0.030), wrist=(0.158, 1.095, -0.285)), coat=True, gloves=True, stride=0.10),
    'surgeon': Person(FAIR, NAVY, WAVE, WAIT, coat=True, stride=-0.07),
    'nurse': Person(DEEP, SCRUBS, LIFT, replace(REACH, wrist=(0.175, 1.060, -0.285)), gloves=True, stride=0.08),
    'porter': Person(FAIR, SCRUBS, WAIT, replace(WAIT, wrist=(0.230, 0.870, -0.070)), stride=-0.05),
}
COATED = {name: person for name, person in PEOPLE.items() if person.coat}
HEADS = {f'{name}.head': person for name, person in PEOPLE.items()}
CAPPED = {name: person for name, person in HEADS.items() if not person.coat}

SHOULDER = (0.166, 1.368, 0.006)


# ---- Tools ---------------------------------------------------------------------------------------

def flip(shape: Shape) -> Shape:
    """The same thing on the left."""
    other = np.array([-1, 1, 1], np.float32)
    return Shape(lambda p: shape.far(p * other), (-shape.high[0], *shape.low[1:]), (-shape.low[0], *shape.high[1:]))


def bent(points: Sequence[Spot], radii: Sequence[float], reach: float = 0.08) -> Shape:
    """A sleeve or a leg: straight between its joints, and round where it bends. The thickness changes evenly from end to end."""
    at = [np.array(point, float) for point in points]
    path = [at[0]]
    for before, here, after in zip(at, at[1:], at[2:]):
        start, end = (here + (to - here) * min(reach / np.linalg.norm(to - here), 0.45) for to in (before, after))
        path += [start * (1 - t) ** 2 + here * 2 * t * (1 - t) + end * t ** 2 for t in np.linspace(0, 1, 9)]
    path = np.array([*path, at[-1]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    dense = np.linspace(0, along[-1], 40)
    spots = np.stack([np.interp(dense, along, path[:, k]) for k in range(3)], 1)
    return tube(spots, np.interp(dense / along[-1], np.linspace(0, 1, len(radii)), radii), bend=False)


def across(arm: Arm) -> Distance:
    """How far along an arm each point is, counted from the elbow, so that folds run straight across the sleeve."""
    way = np.array(arm.wrist) - np.array(SHOULDER)
    way, at = (way / np.linalg.norm(way)).astype(np.float32), np.array(arm.elbow, np.float32)
    return lambda p: (p - at) @ way


def off(spot: Sequence[float]) -> Distance:
    at = np.array(spot, np.float32)
    return lambda p: np.linalg.norm(p - at, axis=1)


def hanging(turns: int, deep: float, seed: float, where: Distance) -> Distance:
    """Upright folds in loose cloth, that wander a little on the way down."""
    def far(p: Points) -> np.ndarray:
        angle = np.arctan2(p[:, 0], p[:, 2])
        wander = 0.6 * np.sin(p[:, 1] * 6.1 + seed) + 0.35 * np.sin(p[:, 1] * 12.7 + seed * 2.3) + 0.7 * np.sin(angle * 2 + seed * 1.7)
        return deep * where(p) * (np.abs(np.sin((angle * turns + wander) / 2)) ** 0.8 - 0.55)
    return far


def total(*amounts: Distance) -> Distance:
    return lambda p: sum(amount(p) for amount in amounts)


def laid_on(form: Shape, points: Sequence[Spot], lift: float) -> np.ndarray:
    """A line through these points that lies on a body, and nowhere goes into it."""
    at = np.array(points, float)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(at, axis=0), axis=1))])
    line = CubicSpline(along, at)(np.linspace(0, along[-1], 60)).astype(np.float32)
    for _ in range(4):
        line += gradient(form, line, 0.004) * np.maximum(lift - form(line), 0)[:, None]
    return line


def in_front(p: Points) -> np.ndarray:
    return p[:, 2] + 0.02


# ---- Scrubs --------------------------------------------------------------------------------------

@lru_cache(1)
def trunk() -> Shape:
    body = limb([
        (0.800, 0.182, 0.182, 0.134, 0.122), (0.900, 0.180, 0.180, 0.134, 0.120), (0.990, 0.168, 0.168, 0.118, 0.116), (1.080, 0.160, 0.160, 0.110, 0.117),
        (1.200, 0.166, 0.166, 0.110, 0.127), (1.300, 0.174, 0.174, 0.112, 0.127), (1.370, 0.166, 0.166, 0.104, 0.112), (1.425, 0.120, 0.120, 0.088, 0.086),
        (1.465, 0.080, 0.080, 0.072, 0.066), (1.505, 0.064, 0.064, 0.066, 0.058),
    ], square=2.25, ends=(0.008, 0.01))
    return body.join(ball(0.060, 0.056, 0.062).move(*SHOULDER).mirrored(), 0.05)


NECKLINE = flat_to(outline([(-0.074, 1.60), (0.074, 1.60), (0.074, 1.478, 0.02), (0.0, 1.335, 0.006), (-0.074, 1.478, 0.02)]), 'z')


def v_neck(p: Points) -> np.ndarray:
    """The opening for the head: straight at the back, and a V in front."""
    return np.minimum(np.maximum(NECKLINE(p), p[:, 2] - 0.015), 1.474 - p[:, 1])


def upper_arm(arm: Arm, share: float, thick: Sequence[float]) -> Shape:
    end = tuple(s + (e - s) * share for s, e in zip(SHOULDER, arm.elbow))
    return bent([SHOULDER, end], thick)


@lru_cache(8)
def top(person: Person) -> Shape:
    """A loose cotton shirt with short sleeves."""
    sleeves = [upper_arm(arm, 0.74, (0.062, 0.067, 0.073)) for arm in (person.right, person.left)]
    shape = trunk().join(sleeves[0], 0.045).join(flip(sleeves[1]), 0.045)
    folds = total(
        lambda p: 0.0022 * smooth(0.016, 0.013, v_neck(p)),
        creases(lambda p: p[:, 1] - np.abs(p[:, 0]) * 0.55, 0.062, 0.011, lambda p: smooth(0.86, 0.98, p[:, 1]) * smooth(1.26, 1.08, p[:, 1])),
        creases(lambda p: p[:, 1] * 0.7 + np.abs(p[:, 0]), 0.052, 0.008, lambda p: smooth(1.20, 1.32, p[:, 1]) * smooth(0.09, 0.17, np.abs(p[:, 0]))),
        hanging(9, 0.012, 1.3, lambda p: smooth(1.0, 0.82, p[:, 1])),
    )
    return swell(shape, folds, 0.012)


@part({name: person for name, person in PEOPLE.items() if not person.coat}, lambda person: Finish(person.cloth, 0.86), faces=1700, voxel=0.0036)
def shirt(person: Person) -> Shape:
    # Hollow below, so that nobody looks filled with clay.
    return Shape(lambda p: meet_in(top(person)(p), -v_neck(p), 0.002), top(person).low, top(person).high)


def coat_mouth(person: Person) -> Shape:
    """All that lies inside the coat, except what shows where it hangs open."""
    inside = coat_form(person)
    return Shape(lambda p: np.maximum(inside(p) + 0.012, 0.016 - opening(p)), inside.low, inside.high)


@part(COATED, lambda person: Finish(person.cloth, 0.86), faces=500, voxel=0.0036, under=coat_mouth)
def shirt_front(person: Person) -> Shape:
    shape = swell(trunk().grow(-0.006), total(lambda p: 0.0022 * smooth(0.016, 0.013, v_neck(p)), creases(lambda p: p[:, 1] + p[:, 0] * 0.3, 0.07, 0.008, lambda p: smooth(1.3, 1.1, p[:, 1]))), 0.01)
    return Shape(lambda p: meet_in(shape(p), -v_neck(p), 0.002), shape.low, shape.high)


@part(PEOPLE, lambda person: Finish(person.skin, 0.56), faces=420, voxel=0.003)
def neck(person: Person) -> Shape:
    chest = trunk().grow(-0.011).clip(solid(lambda p: np.maximum(1.30 - p[:, 1], np.abs(p[:, 0]) - 0.10), (-0.1, 1.30, -0.2), (0.1, 1.5, 0.12)))
    throat = tube([(0, 1.400, -0.010), (0, 1.480, 0.008), (0, 1.580, -0.004)], [0.062, 0.056, 0.055])
    muscles = tube([(0.012, 1.452, -0.052), (0.040, 1.530, -0.020), (0.058, 1.600, 0.016)], [0.010, 0.012, 0.012]).mirrored()
    return chest.join(throat, 0.03).join(muscles, 0.02)


def legs(person: Person) -> list[tuple[Spot, Spot, Spot]]:
    """Hip, knee and ankle: the right leg, then the left one as if it were on the right."""
    out = []
    for ahead in (-person.stride * 0.45, person.stride):
        out.append(((0.088, 0.880, 0.004), (0.100, 0.490, -0.020 - ahead * 0.62), (0.108, 0.070, 0.012 - ahead)))
    return out


@part(PEOPLE, lambda person: Finish(person.cloth, 0.86), faces=1500, voxel=0.0036)
def trousers(person: Person) -> Shape:
    hips = limb([(0.770, 0.150, 0.150, 0.100, 0.095), (0.860, 0.172, 0.172, 0.126, 0.110), (0.960, 0.166, 0.166, 0.116, 0.108), (1.000, 0.160, 0.160, 0.110, 0.108)], square=2.3, ends=(0.03, 0.01))
    right, left = (bent(leg, (0.098, 0.092, 0.080, 0.074, 0.073, 0.076)) for leg in legs(person))
    shape = hips.join(right, 0.04).join(flip(left), 0.04)
    floor = solid(lambda p: 0.050 - p[:, 1], (-0.5, 0.05, -0.5), (0.5, 1.1, 0.5))
    folds = total(
        creases(lambda p: p[:, 1] + p[:, 0] * 0.35 - p[:, 2] * 0.5, 0.074, 0.006, lambda p: smooth(0.30, 0.44, p[:, 1]) * smooth(0.68, 0.52, p[:, 1])),
        creases(lambda p: p[:, 1] + p[:, 0] * 0.25 + p[:, 2] * 0.3, 0.056, 0.007, lambda p: smooth(0.27, 0.10, p[:, 1])),
        creases(lambda p: p[:, 1] * 0.6 + np.abs(p[:, 0]) * 0.9, 0.052, 0.007, lambda p: smooth(0.60, 0.76, p[:, 1]) * smooth(0.96, 0.84, p[:, 1]) * smooth(0.02, -0.04, p[:, 2])),
    )
    return swell(shape, folds, 0.014).clip(floor, 0.004)


def feet(person: Person, shoe: Shape) -> Shape:
    """A right shoe on both feet, with the toes pointing out a little."""
    (_, _, right), (_, _, left) = legs(person)
    return shoe.turn(y=-9).move(right[0], 0, right[2]).join(flip(shoe.turn(y=-13).move(left[0], 0, left[2])))


FOOTPRINT = outline([(0.038, 0.066, 0.035), (0.043, 0.000, 0.05), (0.052, -0.090, 0.05), (0.040, -0.175, 0.045), (-0.012, -0.186, 0.05), (-0.040, -0.120, 0.05), (-0.036, 0.000, 0.05), (-0.034, 0.066, 0.035)])


@part(PEOPLE, SHOE, faces=460, voxel=0.0028)
def shoes(person: Person) -> Shape:
    heel, middle = ball(0.039, 0.050, 0.052).move(0, 0.046, 0.014), ball(0.044, 0.058, 0.085).move(0.002, 0.048, -0.040)
    toes = ball(0.048, 0.036, 0.066).move(0.004, 0.040, -0.112)
    laces = creases(lambda p: p[:, 2], 0.017, 0.003, lambda p: smooth(-0.105, -0.085, p[:, 2]) * smooth(-0.02, -0.04, p[:, 2]) * smooth(0.05, 0.07, p[:, 1]))
    floor = solid(lambda p: 0.020 - p[:, 1], (-0.1, 0.02, -0.2), (0.1, 0.13, 0.1))
    return feet(person, swell(heel.join(middle, 0.03).join(toes, 0.03), laces, 0.003).clip(floor, 0.002))


@part(PEOPLE, SOLE, faces=200, voxel=0.0036)
def soles(person: Person) -> Shape:
    return feet(person, extrude(FOOTPRINT, 0.0, 0.024, 'y', 0.004))


# ---- The coat ------------------------------------------------------------------------------------

OPEN = Line((0.45, 0.150), (0.62, 0.118), (0.86, 0.074), (1.08, 0.050), (1.20, 0.052), (1.34, 0.062), (1.46, 0.064), (1.56, 0.064))


def opening(p: Points) -> np.ndarray:
    """How far it is to the gap down the front."""
    return np.maximum(np.abs(p[:, 0]) - OPEN(p[:, 1]), p[:, 2] + 0.02)


@lru_cache(4)
def coat_form(person: Person) -> Shape:
    body = limb([
        (0.560, 0.244, 0.244, 0.182, 0.168), (0.720, 0.226, 0.226, 0.166, 0.156), (0.900, 0.204, 0.204, 0.150, 0.142), (1.060, 0.184, 0.184, 0.128, 0.134),
        (1.200, 0.182, 0.182, 0.126, 0.142), (1.300, 0.188, 0.188, 0.126, 0.142), (1.375, 0.178, 0.178, 0.117, 0.124), (1.430, 0.132, 0.132, 0.101, 0.099),
        (1.470, 0.094, 0.094, 0.088, 0.080), (1.505, 0.080, 0.080, 0.082, 0.072),
    ], square=2.25, ends=(0.002, 0.004)).join(ball(0.067, 0.062, 0.069).move(*SHOULDER).mirrored(), 0.05)
    folds = total(
        hanging(13, 0.030, 0.4 + person.stride * 9, lambda p: smooth(1.04, 0.60, p[:, 1]) * smooth(-0.02, 0.05, opening(p))),
        creases(lambda p: p[:, 1] - np.abs(p[:, 0]) * 0.7, 0.070, 0.010, lambda p: smooth(0.92, 1.04, p[:, 1]) * smooth(1.28, 1.12, p[:, 1])),
        creases(lambda p: p[:, 1] * 0.6 + np.abs(p[:, 0]), 0.056, 0.009, lambda p: smooth(1.22, 1.33, p[:, 1]) * smooth(0.10, 0.18, np.abs(p[:, 0]))),
    )
    return swell(body, folds, 0.018)


def long_sleeve(arm: Arm, whole: bool = True) -> Shape:
    """From the shoulder to the wrist, bunched up at the elbow and the cuff."""
    if not whole:
        return bent([SHOULDER, arm.elbow], (0.067, 0.064, 0.060))
    shape = bent([SHOULDER, arm.elbow, arm.wrist], (0.066, 0.064, 0.060, 0.055, 0.050))
    folds = total(
        creases(across(arm), 0.036, 0.012, lambda p: smooth(0.19, 0.06, off(arm.elbow)(p))),
        creases(off(arm.wrist), 0.024, 0.006, lambda p: smooth(0.13, 0.04, off(arm.wrist)(p))),
    )
    return swell(shape, folds, 0.012)


@part(COATED, COAT, faces=3600, voxel=0.0030)
def coat(person: Person) -> Shape:
    form = coat_form(person)
    cloth = form.hollow(0.0075)
    shell = Shape(lambda p: meet_in(meet_in(cloth(p), 0.565 - p[:, 1], 0.003), -opening(p), 0.003), form.low, form.high)
    waving = person.right == WAVE
    return shell.join(long_sleeve(person.right, not waving), 0.040).join(flip(long_sleeve(person.left)), 0.040)


@part(COATED, COAT, faces=640, voxel=0.0024)
def lapels(person: Person) -> Shape:
    form = coat_form(person)
    flap = flat_to(outline([(0.050, 1.540), (0.054, 1.130), (0.068, 1.140, 0.01), (0.134, 1.318, 0.004), (0.104, 1.338, 0.002), (0.132, 1.372, 0.004), (0.110, 1.480, 0.02), (0.090, 1.540)]), 'z')
    def around(p: Points) -> np.ndarray:
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        front = np.maximum(flap(q), p[:, 2] + 0.0)
        back = np.maximum(1.448 - p[:, 1], -p[:, 2])
        return np.minimum(front, back)
    lifted = swell(form, lambda p: 0.0085 + 0.004 * smooth(1.44, 1.50, p[:, 1]), 0.014)
    return sheet(lifted, 0.0, around, lambda p: p[:, 1] - 1.512 + 0.10 * np.maximum(-p[:, 2], 0), lambda p: 0.004 - opening(p), edge=0.0016, deep=0.010)


@part(COATED, COAT, faces=300, voxel=0.0028)
def pockets(person: Person) -> Shape:
    form = coat_form(person)
    low = flat_to(outline([(0.098, 0.735, 0.014), (0.196, 0.735, 0.014), (0.192, 0.890, 0.004), (0.100, 0.890, 0.004)]), 'z')
    high = flat_to(outline([(-0.146, 1.170, 0.012), (-0.072, 1.170, 0.012), (-0.070, 1.268, 0.004), (-0.148, 1.268, 0.004)]), 'z')
    def places(p: Points) -> np.ndarray:
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        return np.minimum(low(q), high(p))
    lifted = lambda p: 0.0050 + 0.0022 * np.maximum(smooth(0.868, 0.872, p[:, 1]) * smooth(0.95, 0.93, p[:, 1]), smooth(1.247, 1.251, p[:, 1]))
    return sheet(swell(form, lifted, 0.008), 0.0, places, in_front, edge=0.0014, deep=0.007)


@part(COATED, HOSE, faces=360, voxel=0.0022)
def stethoscope(person: Person) -> Shape:
    line = [(-0.064, 1.190, -0.150), (-0.088, 1.330, -0.140), (-0.094, 1.440, -0.070), (-0.066, 1.496, 0.050), (0, 1.500, 0.092), (0.066, 1.496, 0.050), (0.094, 1.440, -0.070), (0.088, 1.330, -0.140), (0.066, 1.120, -0.150)]
    return tube(laid_on(coat_form(person), line, 0.0165), 0.0058, bend=False)


@part(COATED, STEEL, faces=200, voxel=0.0018)
def stethoscope_ends(person: Person) -> Shape:
    bell = disc(0.021, -0.006, 0.006, 'z', 0.003).join(disc(0.011, 0.004, 0.018, 'z', 0.003), 0.004).move(0.066, 1.104, -0.168)
    prongs = [tube([(-0.064, 1.192, -0.162), (-0.064 + side * 0.016, 1.150, -0.164), (-0.064 + side * 0.020, 1.090, -0.158)], 0.0032) for side in (-1, 1)]
    return join_all([bell, *prongs])


@part(COATED, PLASTIC, faces=60, voxel=0.0024)
def badge(person: Person) -> Shape:
    return box(0.052, 0.076, 0.0045, 0.002).turn(x=-3, y=-10).move(-0.112, 1.150, -0.158)


# ---- Hands ---------------------------------------------------------------------------------------

# Every finger: how far from the middle of the palm, how long, and how thick.
FINGERS = ((-0.0300, 0.80, 0.0078), (-0.0105, 0.96, 0.0086), (0.0095, 1.00, 0.0088), (0.0290, 0.92, 0.0086))


def open_hand(curl: float) -> Shape:
    """A right hand held out with its palm up. The wrist is at the origin and the fingers point forwards."""
    palm = box(0.080, 0.028, 0.092, 0.013).move(0, -0.002, -0.056)
    wrist = tube([(0, 0, 0.045), (0, 0, -0.018)], [0.0285, 0.0270], bend=False)
    heel = ball(0.017, 0.013, 0.030).move(0.024, 0.006, -0.042)
    fingers = []
    for x, long, thick in FINGERS:
        path, at, lean = [(x * 0.96, -0.001, -0.090)], np.array([x, 0.0, -0.100]), 0.0
        for step in (0.044, 0.028, 0.022):
            lean += curl * 38
            way = np.array([x * 1.6, np.sin(np.radians(lean)), -np.cos(np.radians(lean))])
            at = at + way / np.linalg.norm(way) * step * long
            path.append(tuple(at))
        fingers.append(tube(path, [thick * 1.10, thick * 1.05, thick, thick * 0.80]))
    thumb = tube([(0.026, 0.002, -0.026), (0.049, 0.006, -0.052), (0.058, 0.010 + curl * 0.012, -0.080), (0.060, 0.012 + curl * 0.026, -0.100)], [0.0150, 0.0118, 0.0105, 0.0085])
    return palm.join(wrist, 0.018).join(heel, 0.012).join(join_all(fingers, 0.002), 0.007).join(thumb, 0.012)


def hand_of(arm: Arm) -> Shape:
    return open_hand(arm.curl).turn(*arm.turn).move(*arm.wrist)


def hand_finish(person: Person) -> Finish:
    return LATEX if person.gloves else Finish(person.skin, 0.52)


@part(PEOPLE, hand_finish, faces=1300, voxel=0.0017)
def hands(person: Person) -> Shape:
    left = flip(hand_of(person.left))
    return left if person.right == WAVE else hand_of(person.right).join(left)


@part({name: person for name, person in PEOPLE.items() if not person.coat}, lambda person: Finish(person.skin, 0.54), faces=700, voxel=0.0026)
def bare_arms(person: Person) -> Shape:
    def bare(arm: Arm) -> Shape:
        middle = tuple((s + e) / 2 for s, e in zip(SHOULDER, arm.elbow))
        return bent([middle, arm.elbow, arm.wrist], (0.050, 0.046, 0.044, 0.042, 0.034, 0.029), 0.05)
    return bare(person.right).join(flip(bare(person.left)))


WAVER = {f'{name}.arm': person for name, person in PEOPLE.items() if person.right == WAVE}


@part(WAVER, COAT, faces=700, voxel=0.0026)
def waving_sleeve(person: Person) -> Shape:
    arm = person.right
    cuff = tuple(e + (w - e) * 0.94 for e, w in zip(arm.elbow, arm.wrist))
    return swell(bent([arm.elbow, cuff], (0.062, 0.058, 0.054)), creases(off(arm.elbow), 0.034, 0.010, lambda p: smooth(0.16, 0.05, off(arm.elbow)(p))), 0.01)


@part(WAVER, hand_finish, faces=900, voxel=0.0017)
def waving_hand(person: Person) -> Shape:
    return hand_of(person.right)


# ---- Heads ---------------------------------------------------------------------------------------

HEAD = (0, 1.634, -0.014)
EYE = (0.0315, 0.004, -0.0800)


def on_neck(shape: Shape) -> Shape:
    return shape.move(*HEAD)


@lru_cache(1)
def scalp() -> Shape:
    """A head without ears or a nose, in metres from the middle of it. The eyes are at the height of the origin."""
    skull = ball(0.0765, 0.100, 0.098).move(0, 0.020, 0.012)
    front = ball(0.0640, 0.090, 0.060).move(0, -0.022, -0.034)
    jaw = ball(0.0530, 0.034, 0.058).move(0, -0.080, -0.028)
    cheeks = ball(0.022, 0.018, 0.022).move(0.045, -0.022, -0.064).mirrored()
    brow = ball(0.054, 0.012, 0.022).move(0, 0.024, -0.077)
    sockets = ball(0.019, 0.013, 0.016).move(0.032, 0.004, -0.096).mirrored()
    chin = ball(0.018, 0.014, 0.014).move(0, -0.100, -0.072)
    return skull.join(front, 0.03).join(jaw, 0.03).join(cheeks, 0.02).join(chin, 0.02).join(brow, 0.016).cut(sockets, 0.012)


@lru_cache(1)
def face() -> Shape:
    nose = tube([(0, 0.012, -0.091), (0, -0.012, -0.102), (0, -0.033, -0.111)], [0.007, 0.0095, 0.0130])
    ears = ball(0.0085, 0.030, 0.0185).turn(x=-10, y=-20).move(0.080, -0.006, 0.016).mirrored()
    hollow = ball(0.006, 0.017, 0.010).turn(x=-10, y=-20).move(0.0895, -0.004, 0.011).mirrored()
    return scalp().join(nose, 0.010).join(ears, 0.006).cut(hollow, 0.004)


@part(HEADS, lambda person: Finish(person.skin, 0.54), faces=1300, voxel=0.0018)
def bare_head(person: Person) -> Shape:
    closed = ball(0.0142).move(*EYE)
    def slit(p: Points) -> np.ndarray:
        wide = np.clip((np.abs(p[:, 0]) - EYE[0]) / 0.0135, -1, 1)
        return np.maximum(np.abs(p[:, 1] - EYE[1] + 0.0008) - 0.0050 * (1 - wide * wide), p[:, 2] + 0.06)
    lids = Shape(lambda p: meet_in(closed(p), -slit(p), 0.0012), closed.low, closed.high)
    return on_neck(face().join(lids.mirrored(), 0.004))


@part(HEADS, EYEBALL, faces=140, voxel=0.0018)
def eyes(person: Person) -> Shape:
    return on_neck(ball(0.0124).move(*EYE).mirrored())


@part(HEADS, IRIS, faces=90, voxel=0.0012)
def irises(person: Person) -> Shape:
    x, y, z = EYE
    pupil = ball(0.0130).move(*EYE).clip(disc(0.0072, z - 0.02, z, 'z').move(x, y, 0), 0.001)
    return on_neck(pupil.mirrored())


@part(HEADS, HAIR, faces=130, voxel=0.0016)
def eyebrows(person: Person) -> Shape:
    return on_neck(tube([(0.013, 0.0210, -0.0965), (0.031, 0.0275, -0.0945), (0.050, 0.0215, -0.0815)], [0.0032, 0.0040, 0.0020]).mirrored())


@lru_cache(1)
def masked() -> Shape:
    return face().join(ball(0.034, 0.044, 0.034).move(0, -0.050, -0.078), 0.034).grow(0.0028)


@part(HEADS, PAPER, faces=700, voxel=0.0018)
def mask(person: Person) -> Shape:
    """A paper mask from the bridge of the nose to under the chin, with three folds across."""
    shape = [(0.0, 0.0005, 0.02), (0.030, -0.0100, 0.02), (0.0655, -0.0240, 0.008), (0.0670, -0.0640, 0.012), (0.0420, -0.1060, 0.02), (0.0, -0.1170)]
    edge = flat_to(outline([*shape, *[(-x, *more) for x, *more in reversed(shape[1:-1])]]), 'z')
    folds = lambda p: 0.0036 * (np.abs((p[:, 1] + 0.105) / 0.0180 % 1 - 0.5) * 2) * smooth(-0.022, -0.030, p[:, 1]) * smooth(-0.092, -0.084, p[:, 1])
    return on_neck(sheet(swell(masked(), folds, 0.005), 0.0016, edge, lambda p: p[:, 2] + 0.020, edge=0.0010, deep=0.0040))


@part(HEADS, PAPER, faces=220, voxel=0.0016)
def mask_loops(person: Person) -> Shape:
    loop = tube([(0.0645, -0.030, -0.046), (0.0790, -0.004, -0.008), (0.0850, 0.026, 0.014), (0.0860, 0.010, 0.036), (0.0800, -0.034, 0.024), (0.0680, -0.060, -0.034)], 0.0021)
    return on_neck(loop.mirrored())


def around_head(p: Points) -> np.ndarray:
    """0 in the middle of the face, half a turn at the back."""
    return np.arctan2(np.abs(p[:, 0]), -(p[:, 2] - 0.012))


HAIRLINE = Line((0.0, 0.070), (0.55, 0.066), (0.95, 0.050), (1.18, 0.010), (1.36, -0.016), (1.50, 0.026), (1.90, 0.026), (2.15, -0.020), (2.50, -0.052), (3.15, -0.060))


def strands(across: Distance, deep: float) -> Distance:
    """Fine grooves that follow the way the hair is combed."""
    return lambda p: deep * (np.sqrt(np.abs(np.sin(across(p) * 34 + 1.2 * np.sin(across(p) * 9))) + 0.03) - 0.8)


@part({'doctor.head': PEOPLE['doctor']}, HAIR, faces=1300, voxel=0.0018)
def bun(person: Person) -> Shape:
    """Combed back tight, and tied up."""
    knot = np.array([0, 0.062, 0.112], np.float32)
    def comb(p: Points) -> np.ndarray:
        q = p - knot
        return np.arctan2(q[:, 0], q[:, 1] + 1e-6)
    line = lambda p: HAIRLINE(around_head(p)) - p[:, 1]
    shell = sheet(swell(scalp(), total(lambda p: 0.0080 * smooth(-0.002, 0.020, -line(p)) + 0.0012, strands(comb, 0.0022)), 0.012), 0.0, line, edge=0.002, deep=0.008)
    turns = lambda p: np.arctan2(p[:, 0] - knot[0], p[:, 1] - knot[1]) * 0.6 + np.linalg.norm(p - knot, axis=1) * 34
    twist = swell(ball(0.042, 0.040, 0.034).move(*(knot + np.array([0, 0.006, 0.016]))), strands(turns, 0.0050), 0.005)
    tie = tube([(0.026 * np.sin(a), 0.064 + 0.026 * np.cos(a), 0.102 + 0.006 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 13)], 0.0048)
    return on_neck(shell.join(twist, 0.006).join(tie))


@part({'surgeon.head': PEOPLE['surgeon']}, HAIR, faces=1300, voxel=0.0018)
def short_hair(person: Person) -> Shape:
    """Cut short at the sides, and longer on top, brushed to one side."""
    line = lambda p: HAIRLINE(around_head(p)) - p[:, 1] - 0.004 * np.sin(p[:, 0] * 160)
    brushed = lambda p: p[:, 0] * 14 + p[:, 2] * 7
    lift = lambda p: 0.0035 + 0.0170 * smooth(0.040, 0.090, p[:, 1]) * (1 + 0.5 * smooth(0.02, -0.07, p[:, 2])) + 0.004 * np.sin(p[:, 0] * 46 + p[:, 2] * 30 + 1.0) * smooth(0.05, 0.10, p[:, 1])
    return on_neck(sheet(swell(scalp(), total(lift, strands(brushed, 0.0034)), 0.032), 0.0, line, edge=0.003, deep=0.008))


@part(CAPPED, lambda person: Finish(person.cloth, 0.84), faces=900, voxel=0.0022)
def cap(person: Person) -> Shape:
    """A cotton cap, tied behind the head."""
    rim = lambda p: 0.016 - 0.40 * p[:, 2] - p[:, 1]
    puff = scalp().join(ball(0.083, 0.088, 0.100).move(0, 0.042, 0.018), 0.02).grow(0.0030)
    folds = total(
        lambda p: 0.0026 * smooth(-0.022, -0.019, rim(p)),
        creases(lambda p: around_head(p) * 0.075, 0.030, 0.0045, lambda p: smooth(-0.018, -0.030, rim(p)) * smooth(-0.092, -0.060, rim(p))),
    )
    shell = sheet(swell(puff, folds, 0.006), 0.0, rim, edge=0.002, deep=0.007)
    knot = ball(0.013, 0.010, 0.009).move(0, -0.018, 0.122)
    ends = [tube([(0, -0.018, 0.122), (side * 0.014, -0.040, 0.128), (side * 0.020, -0.074, 0.118)], [0.006, 0.0075, 0.0055]) for side in (-1, 1)]
    return on_neck(shell.join(knot, 0.004).join(join_all(ends), 0.004))


@part(CAPPED, HAIR, faces=360, voxel=0.0022)
def nape(person: Person) -> Shape:
    """The hair that shows below a cap."""
    line = lambda p: HAIRLINE(around_head(p)) - p[:, 1]
    return on_neck(sheet(scalp(), 0.0040, line, lambda p: p[:, 1] - 0.05 + 0.40 * p[:, 2], lambda p: 0.75 - around_head(p), edge=0.002, deep=0.006))


# ---- The stretcher -------------------------------------------------------------------------------

HALF, LONG, HIGH = 0.31, 0.96, 0.80
FRAME = Finish(PALE, 0.30, 0.75)
RAIL = Finish(SCRUBS, 0.34, 0.1)
TYRE = Finish(DARK, 0.75)


@part('stretcher', FRAME, voxel=0.0)
def frame() -> list[Mesh]:
    """A bed of steel tubes on crossed legs."""
    bars = [[(-HALF, HIGH, -LONG), (HALF, HIGH, -LONG), (HALF, HIGH, LONG), (-HALF, HIGH, LONG), (-HALF, HIGH, -LONG + 0.02)]]
    for side in (-1, 1):
        x = side * (HALF - 0.035)
        bars += [[(x, HIGH, -0.74), (x, 0.17, 0.70)], [(x, HIGH, 0.74), (x, 0.17, -0.70)], [(x, 0.17, -0.74), (x, 0.17, 0.74)]]
    bars += [[(-HALF + 0.035, 0.17, z), (HALF - 0.035, 0.17, z)] for z in (-0.72, 0.72)]
    pole = [[(HALF + 0.05, 0.46, 0.80), (HALF + 0.05, 1.98, 0.80)], [(HALF - 0.07, 1.98, 0.80), (HALF + 0.17, 1.98, 0.80)]]
    (thick, *_), (thin, *_) = piping(bars, 0.019, 0.06), piping(pole, 0.011, 0.0)
    return [merge([thick, thin])]


@part('stretcher', RAIL, voxel=0.0)
def side_rails() -> list[Mesh]:
    bars = []
    for side in (-1, 1):
        x = side * (HALF + 0.022)
        bars += [[(x, HIGH, -0.52), (x, HIGH + 0.25, -0.46), (x, HIGH + 0.25, 0.36), (x, HIGH, 0.42)], [(x, HIGH + 0.13, -0.48), (x, HIGH + 0.13, 0.38)]]
    return piping(bars, 0.0125, 0.09)[:1]


@part('stretcher', Finish(NAVY, 0.6), faces=300, voxel=0.006)
def mattress() -> Shape:
    return box(HALF * 2 - 0.03, 0.085, LONG * 2 - 0.05, 0.03).move(0, HIGH + 0.052, 0)


@part('stretcher', Finish(WHITE, 0.86), faces=1000, voxel=0.005)
def bed_sheet() -> Shape:
    """A sheet folded open, that hangs down over both sides."""
    top = box(HALF * 2 + 0.016, 0.110, 1.20, 0.034).move(0, HIGH + 0.046, -0.30)
    hem = Line((-0.92, 0.760), (-0.60, 0.735), (-0.30, 0.752), (0.0, 0.728), (0.32, 0.748))
    folds = total(
        lambda p: 0.0050 * np.sin(p[:, 2] * 38 + np.sin(p[:, 1] * 20) * 0.8) * smooth(HIGH + 0.08, HIGH, p[:, 1]),
        creases(lambda p: p[:, 2] + p[:, 0] * 0.4, 0.13, 0.008, lambda p: smooth(HIGH + 0.06, HIGH + 0.10, p[:, 1])),
        lambda p: 0.010 * smooth(0.19, 0.21, p[:, 2]),
    )
    whole = swell(top, folds, 0.016)
    return Shape(lambda p: meet_in(np.maximum(whole(p), -(whole(p) + 0.009)), hem(p[:, 2]) - p[:, 1], 0.002), whole.low, whole.high)


@part('stretcher', Finish(WHITE, 0.84), faces=420, voxel=0.005)
def pillow() -> Shape:
    middle = ball(0.235, 0.070, 0.165).move(0, HIGH + 0.120, 0.72)
    dent = ball(0.13, 0.05, 0.10).move(0, HIGH + 0.205, 0.70)
    corners = join_all([ball(0.05, 0.028, 0.05).move(x, HIGH + 0.115, z) for x in (-0.20, 0.20) for z in (0.60, 0.84)])
    return middle.join(corners, 0.07).cut(dent, 0.05)


@part('stretcher', TYRE, faces=360, voxel=0.004)
def wheels() -> Shape:
    return join_all([disc(0.075, -0.016, 0.016, 'x', 0.008).move(x, 0.075, z) for x in (-HALF + 0.035, HALF - 0.035) for z in (-0.76, 0.76)])


@part('stretcher', FRAME, faces=300, voxel=0.004)
def forks() -> Shape:
    one = join_all([box(0.008, 0.10, 0.034, 0.003).move(side * 0.025, 0.100, 0) for side in (-1, 1)]).join(box(0.060, 0.022, 0.044, 0.006).move(0, 0.158, 0), 0.004)
    return join_all([one.move(x, 0, z) for x in (-HALF + 0.035, HALF - 0.035) for z in (-0.76, 0.76)])


@part('stretcher', Finish(PALE, 0.18, 0, 0.12), faces=200, voxel=0.004)
def drip() -> Shape:
    bag = box(0.105, 0.170, 0.034, 0.016).join(ball(0.020, 0.030, 0.016).move(0, -0.092, 0), 0.02)
    return bag.move(HALF + 0.145, 1.855, 0.80)
