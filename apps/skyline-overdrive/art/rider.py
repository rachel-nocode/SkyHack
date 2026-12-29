"""The rider: race leathers, armour, helmet, gloves and boots, sculpted in the riding position.

The right arm and leg are sculpted in their own frames (see `rig.py`) and mirrored. Panels are drawn on flat
patterns, like the pieces of a real suit: metres around the limb, and metres along it.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Callable

import numpy as np

from limbs import Curve, Wrap, creases, dome, limb, ribs, round_limb, sheet, smooth, swell
from outfit import (
    BAND, BOOT, COLORS, GLASS, GLOVE, GRILLE, HIDE, LIGHT, MATT, PIPING, PLATE, RUBBER, SHELL, STRAP, STRETCH, VENTED, WOVEN,
)
from parts import Model
from rig import CHEST, ELBOW, FORE_ARM, HAND, KNEE, POSE, SHIN, SOLE, THIGH, UPPER_ARM, unit
from shapes import Distance, Line, Points, Shape, ball, box, disc, extrude, join_all, loft, meet_in, outline, soft, solid, tube

RIDER = Model()
part = RIDER.part


# ---- The body inside the suit --------------------------------------------------------------------

@lru_cache(1)
def spine() -> Curve:
    """From the seat to the collar, bowed out like a rider's back."""
    return Curve((0.880, 0.352), (0.967, 0.328), (1.110, 0.250), (1.230, 0.112), (1.322, -0.040), (1.362, -0.082))


@lru_cache(1)
def trunk() -> Shape:
    body = spine().body([
        (0.000, 0.096, 0.060, 0.070), (0.090, 0.160, 0.104, 0.112), (0.170, 0.154, 0.100, 0.112), (0.250, 0.147, 0.096, 0.110), (0.340, 0.158, 0.104, 0.118),
        (0.440, 0.176, 0.110, 0.120), (0.520, 0.176, 0.104, 0.112), (0.565, 0.154, 0.092, 0.096), (0.605, 0.104, 0.078, 0.076), (0.640, 0.072, 0.068, 0.062), (0.668, 0.064, 0.062, 0.058),
    ])
    seat = ball(0.092, 0.088, 0.098).move(0.078, 0.944, 0.372).mirrored()
    blades = ball(0.062, 0.090, 0.030).turn(x=-37).move(0.090, 1.314, 0.146).mirrored()
    return body.join(seat, 0.05).join(blades, 0.05)


@lru_cache(1)
def thigh() -> Shape:
    return THIGH.put(limb([
        (-0.030, 0.086, 0.080, 0.084, 0.092), (0.080, 0.098, 0.088, 0.099, 0.095), (0.180, 0.096, 0.084, 0.098, 0.088), (0.290, 0.085, 0.074, 0.086, 0.074),
        (0.370, 0.073, 0.066, 0.072, 0.062), (0.430, 0.066, 0.062, 0.066, 0.056), (0.470, 0.058, 0.056, 0.058, 0.050),
    ], ends=(0.05, 0.04)))


@lru_cache(1)
def shin() -> Shape:
    return SHIN.put(limb([
        (-0.034, 0.056, 0.054, 0.058, 0.050), (0.020, 0.062, 0.060, 0.062, 0.060), (0.090, 0.061, 0.059, 0.055, 0.074), (0.160, 0.057, 0.056, 0.050, 0.072),
        (0.250, 0.047, 0.047, 0.044, 0.056), (0.330, 0.040, 0.040, 0.040, 0.044), (0.400, 0.038, 0.038, 0.038, 0.040),
    ], ends=(0.04, 0.02)))


@lru_cache(1)
def upper_arm() -> Shape:
    return UPPER_ARM.put(limb([
        (-0.045, 0.054, 0.052, 0.054, 0.054), (0.020, 0.072, 0.066, 0.070, 0.070), (0.080, 0.071, 0.062, 0.068, 0.068), (0.160, 0.060, 0.055, 0.062, 0.060),
        (0.240, 0.052, 0.050, 0.055, 0.050), (0.290, 0.050, 0.048, 0.052, 0.046), (0.320, 0.045, 0.044, 0.044, 0.042),
    ], ends=(0.045, 0.03)))


@lru_cache(1)
def fore_arm() -> Shape:
    return FORE_ARM.put(limb([
        (-0.028, 0.044, 0.044, 0.044, 0.042), (0.030, 0.053, 0.050, 0.052, 0.050), (0.080, 0.054, 0.049, 0.050, 0.051), (0.160, 0.046, 0.043, 0.043, 0.043),
        (0.230, 0.037, 0.036, 0.036, 0.036), (0.270, 0.034, 0.034, 0.034, 0.034),
    ], ends=(0.03, 0.02)))


def fan(joint: str, first: np.ndarray, second: np.ndarray, step: float, deep: float, near: float, far: float, spread: float = 60) -> tuple:
    """Creases that open like a fan from the inside of a bend, between two limbs."""
    at, inside = POSE[joint].astype(np.float32), unit(unit(first) + unit(second))
    across = unit(np.cross(first, second))
    beside = np.cross(across, inside)

    def turn(p: Points) -> np.ndarray:
        q = p - at
        return np.degrees(np.arctan2(q @ beside.astype(np.float32), q @ inside.astype(np.float32)))

    def where(p: Points) -> np.ndarray:
        reach = np.linalg.norm(p - at, axis=1)
        return smooth(near * 0.5, near, reach) * (1 - smooth(far * 0.6, far, reach)) * (1 - smooth(spread * 0.6, spread, np.abs(turn(p))))
    return creases(turn, step, deep, where)


@lru_cache(1)
def leg() -> Shape:
    return thigh().join(shin(), 0.026)


@lru_cache(1)
def arm() -> Shape:
    return upper_arm().join(fore_arm(), 0.020)


@lru_cache(1)
def form() -> Shape:
    """The whole suit in one skin, soft at every joint. Armour sits on this, clear of any folds."""
    return trunk().join(leg().mirrored(), 0.045).join(arm().mirrored(), 0.050)


@lru_cache(1)
def body() -> Shape:
    """The suit with creases where it bends, and pulled tight from the armpits and hips."""
    elbow = fan('elbow', POSE['shoulder'] - POSE['elbow'], POSE['wrist'] - POSE['elbow'], 24, 0.006, 0.05, 0.13, 74)
    knee = fan('knee', POSE['hip'] - POSE['knee'], POSE['ankle'] - POSE['knee'], 15, 0.006, 0.05, 0.17, 52)
    armpit, groin = np.array([0.150, 1.205, 0.035], np.float32), np.array([0.120, 0.985, 0.205], np.float32)

    def fold(p: Points) -> np.ndarray:
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        s, off = spine().measure(q)
        belly = creases(lambda r: s + r[:, 0] * 0.35, 0.036, 0.006, lambda r: smooth(0.045, -0.03, off) * smooth(0.09, 0.15, s) * (1 - smooth(0.32, 0.42, s)))
        total = belly(q) + elbow(q) + knee(q)
        for middle, first, step, deep, reach in ((armpit, 20, 21, 0.0045, 0.14), (groin, 0, 17, 0.0045, 0.17)):
            r = q - middle
            far = np.linalg.norm(r, axis=1)
            turn = np.degrees(np.arctan2(r[:, 1], r[:, 2])) + first
            total += creases(lambda _: turn, step, deep, lambda _: smooth(0.03, 0.07, far) * (1 - smooth(reach * 0.5, reach, far)) * smooth(0.085, 0.13, q[:, 0]))(q)
        return total
    return swell(form(), fold)


def covers() -> Shape:
    """What the suit disappears into."""
    return join_all([gauntlet_skin().mirrored(), shaft_skin().mirrored()])


# ---- Patterns: flat coordinates for each stretch of the suit -------------------------------------

@lru_cache(1)
def back() -> Wrap:
    """Across: metres from the backbone, following the curve of the ribs. Along: metres up from the seat."""
    return Wrap(lambda p: p[:, 0] + 9.0 * p[:, 0] ** 3, lambda p: spine().measure(p)[0])


def behind(p: Points) -> np.ndarray:
    return -spine().measure(p)[1] - 0.012


def before(p: Points) -> np.ndarray:
    return spine().measure(p)[1] + 0.012


ARM_TURN, FORE_TURN = 48, 48
UP_ARM = round_limb(UPPER_ARM.local, 0.064, ARM_TURN)
DOWN_ARM = round_limb(FORE_ARM.local, 0.050, FORE_TURN, UPPER_ARM.length)
UP_LEG = round_limb(THIGH.local, 0.088, 20)
DOWN_LEG = round_limb(SHIN.local, 0.060, 20)


def on(limb: Callable[[], Shape], reach: float = 0.022) -> Distance:
    """Keeps a pattern on its own limb. Unrolled flat, a sleeve's pattern would also land on a leg."""
    return lambda p: limb()(p) - reach


def both_sides(*points: tuple[float, ...]) -> np.ndarray:
    """A pattern drawn from the top middle, down its right side, to the bottom middle."""
    return outline([*points, *[(-p[0], *p[1:]) for p in reversed(points) if p[0] > 1e-6]])


BACK_PIECE = both_sides((0, 0.600), (0.075, 0.600, 0.02), (0.150, 0.560, 0.03), (0.186, 0.480, 0.04), (0.172, 0.380, 0.08), (0.128, 0.288, 0.03), (0.118, 0.266, 0.01), (0, 0.262))
LOW_RIBS = both_sides((0, 0.257), (0.116, 0.260, 0.008), (0.130, 0.235, 0.02), (0.150, 0.172, 0.02), (0.140, 0.162, 0.008), (0, 0.158))
SEAT_PIECE = both_sides((0, 0.153), (0.140, 0.157, 0.008), (0.185, 0.115, 0.04), (0.180, 0.030, 0.04), (0, 0.010))


# ---- The suit ------------------------------------------------------------------------------------

@part('body', VENTED, faces=7000, voxel=0.0024, under=covers, bone='suit')
def suit() -> Shape:
    return body()


@part('body', HIDE, faces=1500, voxel=0.002, under=body, bone='suit', wrap='back')
def back_panel() -> Shape:
    return sheet(body(), 0.0026, back().cut(BACK_PIECE), behind)


@part('body', STRETCH, faces=1500, voxel=0.0016, under=body, bone='suit')
def back_ribs() -> Shape:
    line = back().along
    ribbed = swell(body(), ribs(line, 0.0118, 0.0034))
    return sheet(ribbed, 0.0026, back().cut(LOW_RIBS), behind)


@part('body', HIDE, faces=900, voxel=0.002, under=body, bone='suit', wrap='back')
def seat_panel() -> Shape:
    return sheet(body(), 0.0026, back().cut(SEAT_PIECE), behind)


@part('body', PIPING, faces=1100, voxel=0.0012, under=body, bone='suit', levels=2)
def back_piping() -> Shape:
    """A bright line sewn around the back panel."""
    edge = back().cut(BACK_PIECE)
    return sheet(body(), 0.0036, lambda p: np.abs(edge(p) - 0.0026) - 0.0024, behind, lambda p: back().along(p) - 0.575, edge=0.0014)


@part('body', HIDE, faces=700, voxel=0.0022, under=body, bone='suit', wrap='chest')
def chest_panel() -> Shape:
    piece = both_sides((0, 0.590), (0.060, 0.592, 0.02), (0.150, 0.540, 0.04), (0.170, 0.450, 0.04), (0.120, 0.330, 0.04), (0.060, 0.240, 0.02), (0, 0.235))
    return sheet(body(), 0.0026, back().cut(piece), before)


@part('body', MATT, faces=260, voxel=0.0016, under=body, bone='suit', levels=2)
def zip_line() -> Shape:
    return sheet(body(), 0.0046, lambda p: np.abs(p[:, 0]) - 0.0055, before, lambda p: spine().measure(p)[0] - 0.60, lambda p: 0.14 - spine().measure(p)[0])


@part('body', STRETCH, faces=420, voxel=0.002, bone='neck')
def collar() -> Shape:
    ring = spine().body([(0.596, 0.092, 0.082, 0.078), (0.625, 0.083, 0.077, 0.071), (0.655, 0.079, 0.074, 0.069)], square=2.1, ends=(0.004, 0.006))
    return ring


@part('body', RUBBER, faces=260, voxel=0.0026, bone='neck', levels=2)
def neck() -> Shape:
    return tube([(0, 1.345, -0.058), (0, 1.385, -0.090), (0, 1.430, -0.115)], [0.064, 0.060, 0.062])


# ---- Sleeves and legs ----------------------------------------------------------------------------

@part('body', HIDE, faces=600, voxel=0.002, both=True, under=body, bone='suit', wrap='sleeve')
def sleeve_panel() -> Shape:
    piece = outline([(-0.062, 0.078, 0.02), (0.070, 0.070, 0.02), (0.062, 0.200, 0.03), (0.040, 0.236, 0.02), (-0.040, 0.232, 0.02), (-0.056, 0.190, 0.03)])
    return sheet(body(), 0.0024, UP_ARM.cut(piece), on(upper_arm))


@part('body', HIDE, faces=500, voxel=0.002, both=True, under=body, bone='suit', wrap='forearm')
def forearm_panel() -> Shape:
    piece = outline([(-0.050, 0.342, 0.02), (0.052, 0.346, 0.02), (0.044, 0.460), (-0.044, 0.460)])
    return sheet(body(), 0.0024, DOWN_ARM.cut(piece), on(fore_arm))


@part('body', STRETCH, faces=900, voxel=0.0016, both=True, under=body, bone='suit', levels=2)
def shoulder_ribs() -> Shape:
    """Lets the arms reach forward: a ribbed gusset between the back and each sleeve."""
    piece = outline([(0.196, 0.535, 0.01), (0.262, 0.520, 0.02), (0.262, 0.452, 0.02), (0.194, 0.420, 0.01)])
    ribbed = swell(body(), ribs(back().across, 0.0105, 0.003))
    return sheet(ribbed, 0.0024, back().cut(piece), behind)


@part('body', HIDE, faces=800, voxel=0.002, both=True, under=body, bone='suit', wrap='leg')
def thigh_panel() -> Shape:
    piece = outline([(-0.075, 0.070, 0.03), (0.080, 0.050, 0.04), (0.100, 0.200, 0.05), (0.070, 0.312, 0.02), (-0.062, 0.330, 0.03), (-0.086, 0.200, 0.05)])
    return sheet(body(), 0.0026, UP_LEG.cut(piece), on(thigh))


@part('body', PIPING, faces=600, voxel=0.0013, both=True, under=body, bone='suit', levels=2)
def leg_piping() -> Shape:
    line = lambda p: np.abs(UP_LEG.across(p) + 0.082 - 0.15 * np.abs(UP_LEG.along(p) - 0.2)) - 0.0024
    return sheet(body(), 0.0036, line, lambda p: 0.085 - UP_LEG.along(p), lambda p: UP_LEG.along(p) - 0.325, on(thigh), edge=0.0014)


@part('body', STRETCH, faces=1100, voxel=0.0016, both=True, under=body, bone='suit', levels=2)
def knee_ribs() -> Shape:
    """The bellows above each kneecap."""
    piece = outline([(0.000, 0.336, 0.01), (0.190, 0.320, 0.02), (0.185, 0.392, 0.02), (0.010, 0.396, 0.01)])
    ribbed = swell(body(), ribs(UP_LEG.along, 0.0112, 0.0034))
    return sheet(ribbed, 0.0026, UP_LEG.cut(piece), on(thigh))


@part('body', HIDE, faces=500, voxel=0.002, both=True, under=body, bone='suit', wrap='shin')
def shin_panel() -> Shape:
    piece = outline([(-0.030, 0.085, 0.02), (0.110, 0.078, 0.02), (0.100, 0.215), (-0.040, 0.215)])
    return sheet(body(), 0.0024, DOWN_LEG.cut(piece), on(shin))


@part('body', STRETCH, faces=800, voxel=0.0016, both=True, under=body, bone='suit', levels=2)
def calf_ribs() -> Shape:
    calf = round_limb(SHIN.local, 0.062, -90)
    piece = outline([(-0.060, 0.075, 0.02), (0.060, 0.075, 0.02), (0.056, 0.215), (-0.056, 0.215)])
    ribbed = swell(body(), ribs(calf.along, 0.0118, 0.0034))
    return sheet(ribbed, 0.0024, calf.cut(piece), on(shin))


# ---- Armour --------------------------------------------------------------------------------------

SHOULDER_POLE = np.array([0.60, 0.42, 0.68])
SHOULDER = dome(POSE['shoulder'] + np.array([0.012, -0.006, 0.0]), SHOULDER_POLE, -UPPER_ARM.axes[1], 0.074)


@lru_cache(1)
def deltoid() -> Shape:
    """A smooth ball under the shoulder cup, a little prouder than the leather."""
    return form().join(ball(0.076, 0.080, 0.078).move(*(POSE['shoulder'] + np.array([0.012, -0.010, 0.004]))), 0.03)


def plate(skin: Shape, wrap: Wrap, piece: np.ndarray, thick: float, bevel: float, spine: float = 0.0) -> Shape:
    """Armour with a bevelled rim, and a flat ridge down its middle that is `spine` wide."""
    rim = wrap.cut(piece)
    def rise(p: Points) -> np.ndarray:
        ridge = np.clip((spine - np.abs(wrap.across(p))) / 0.004, 0, 1) * 0.0032 if spine else 0.0
        return thick + ridge - np.maximum(rim(p) + bevel, 0) * 0.75
    return sheet(swell(skin, rise, 0.03), 0.0, rim, edge=0.0015, deep=0.012 + thick)


def pierced(shape: Shape, *holes: Distance, edge: float = 0.0012) -> Shape:
    def far(p: Points) -> np.ndarray:
        d = shape(p)
        for hole in holes:
            d = meet_in(d, -hole(p), edge)
        return d
    return Shape(far, shape.low, shape.high)


@part('body', PLATE, faces=1000, voxel=0.0013, both=True, under=body, bone='upperArmR')
def shoulder_cup() -> Shape:
    """A metal cup with a raised spine and a slot down each side."""
    piece = outline([(-0.034, 0.062, 0.012), (0.034, 0.062, 0.012), (0.060, 0.010, 0.014), (0.036, -0.066, 0.010), (-0.036, -0.066, 0.010), (-0.060, 0.010, 0.014)])
    slots = [SHOULDER.cut(outline([(side * 0.027, 0.036, 0.003), (side * 0.036, 0.030, 0.003), (side * 0.040, 0.004, 0.003), (side * 0.032, -0.034, 0.003), (side * 0.025, -0.036, 0.003), (side * 0.031, 0.004, 0.003)])) for side in (-1, 1)]
    return pierced(plate(deltoid(), SHOULDER, piece, 0.0125, 0.012, spine=0.013), *slots)


@part('body', RUBBER, faces=400, voxel=0.0018, both=True, under=body, bone='upperArmR', levels=2)
def shoulder_base() -> Shape:
    piece = outline([(-0.044, 0.074, 0.02), (0.044, 0.074, 0.02), (0.072, 0.012, 0.03), (0.044, -0.080, 0.02), (-0.044, -0.080, 0.02), (-0.072, 0.012, 0.03)])
    return sheet(deltoid(), 0.0058, SHOULDER.cut(piece), edge=0.003, deep=0.012)


@lru_cache(1)
def elbow_ball() -> Shape:
    return form().join(ball(0.052).move(*(POSE['elbow'] + unit(ELBOW) * 0.004)), 0.03)


ELBOW_CUP = dome(POSE['elbow'], unit(ELBOW) + np.array([0, 0, 0.35]), -FORE_ARM.axes[1], 0.058)


@part('body', PLATE, faces=460, voxel=0.0013, both=True, under=body, bone='foreArmR')
def elbow_cup() -> Shape:
    piece = outline([(-0.024, 0.040, 0.010), (0.024, 0.040, 0.010), (0.044, 0.000, 0.012), (0.036, -0.022, 0.006), (0, -0.030, 0.02), (-0.036, -0.022, 0.006), (-0.044, 0.000, 0.012)])
    return plate(elbow_ball(), ELBOW_CUP, piece, 0.0115, 0.010, spine=0.010)


@part('body', PIPING, faces=360, voxel=0.0013, both=True, under=body, bone='foreArmR')
def elbow_slider() -> Shape:
    """A strip of tough plastic below the cup, for elbows that scrape the road."""
    piece = outline([(0, -0.035, 0.02), (0.034, -0.027, 0.006), (0.026, -0.070, 0.010), (-0.026, -0.070, 0.010), (-0.034, -0.027, 0.006)])
    return plate(elbow_ball(), ELBOW_CUP, piece, 0.0105, 0.007)


@part('body', RUBBER, faces=300, voxel=0.0018, both=True, under=body, bone='foreArmR', levels=2)
def elbow_base() -> Shape:
    piece = outline([(-0.030, 0.050, 0.016), (0.030, 0.050, 0.016), (0.053, 0.000, 0.02), (0.033, -0.076, 0.014), (-0.033, -0.076, 0.014), (-0.053, 0.000, 0.02)])
    return sheet(elbow_ball(), 0.0056, ELBOW_CUP.cut(piece), edge=0.002, deep=0.012)


KNEE_CAP = dome(POSE['knee'] + THIGH.axes[1] * -0.02, unit(KNEE) * 0.7 + THIGH.axes[0] * 0.75, -SHIN.axes[1], 0.072)


@part('body', PIPING, faces=700, voxel=0.0015, both=True, under=body, bone='shinR')
def knee_slider() -> Shape:
    """The puck that touches the road first."""
    piece = outline([(-0.030, 0.034, 0.014), (0.030, 0.038, 0.014), (0.045, -0.004, 0.02), (0.030, -0.052, 0.014), (-0.028, -0.052, 0.014), (-0.043, -0.006, 0.02)])
    edge = KNEE_CAP.cut(piece)
    rise = lambda p: 0.0065 + 0.0155 * smooth(0.002, -0.022, edge(p))
    puck = sheet(swell(form(), rise, 0.03), 0.0, edge, edge=0.003, deep=0.012)
    return puck.groove(lambda p: KNEE_CAP.along(p) + 0.030, 0.003, 0.003).groove(lambda p: KNEE_CAP.along(p) - 0.018, 0.003, 0.003)


@part('body', RUBBER, faces=360, voxel=0.0018, both=True, under=body, bone='shinR', levels=2)
def knee_base() -> Shape:
    piece = outline([(-0.046, 0.052, 0.02), (0.046, 0.056, 0.02), (0.064, -0.004, 0.03), (0.046, -0.076, 0.02), (-0.044, -0.076, 0.02), (-0.060, -0.006, 0.03)])
    return sheet(form(), 0.0060, KNEE_CAP.cut(piece), edge=0.003, deep=0.012)


def lie_on_back(shape: Shape) -> Shape:
    """Takes a shape drawn along Z with its top up, and lays it along the backbone."""
    low, high = (shape.low[0], shape.low[2], -shape.high[1]), (shape.high[0], shape.high[2], -shape.low[1])
    return CHEST.put(Shape(lambda p: shape.far(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)), low, high))


@lru_cache(1)
def hump_skin() -> Shape:
    return lie_on_back(loft([
        (0.170, [(0, 0.118), (0.016, 0.117), (0.034, 0.112), (0.040, 0.094), (0, 0.080)]),
        (0.215, [(0, 0.142), (0.024, 0.140), (0.047, 0.126), (0.057, 0.092), (0, 0.080)]),
        (0.265, [(0, 0.161), (0.029, 0.158), (0.055, 0.139), (0.066, 0.090), (0, 0.075)]),
        (0.310, [(0, 0.168), (0.030, 0.165), (0.057, 0.143), (0.068, 0.085), (0, 0.070)]),
        (0.350, [(0, 0.158), (0.028, 0.155), (0.052, 0.134), (0.062, 0.076), (0, 0.060)]),
        (0.385, [(0, 0.128), (0.022, 0.126), (0.042, 0.110), (0.050, 0.070), (0, 0.050)]),
    ], corner=(0.02, 0.006, 0.008, 0.01, 0.01), bulge=(0.001, -0.002, 0.004, 0), ends=(0.006, 0.012)))


HUMP_AT = lambda p: CHEST.local(p)[:, 1]


@part('body', SHELL, faces=1100, voxel=0.0014, under=form, bone='chest')
def hump() -> Shape:
    """The aero hump that smooths the air behind the helmet."""
    skin = hump_skin()
    lamp = Wrap(lambda p: p[:, 0], HUMP_AT).cut(outline([(-0.006, 0.206, 0.003), (0.006, 0.206, 0.003), (0.006, 0.292, 0.003), (-0.006, 0.292, 0.003)]))
    gill = Wrap(lambda p: np.abs(p[:, 0]), HUMP_AT).cut(outline([(0.036, 0.262, 0.003), (0.056, 0.300, 0.004), (0.056, 0.322, 0.004), (0.034, 0.280, 0.003)]))
    return pierced(skin, lambda p: np.maximum(lamp(p), -(skin(p) + 0.004)), lambda p: np.maximum(gill(p), -(skin(p) + 0.008)))


@part('body', LIGHT, faces=60, voxel=0.0012, bone='chest')
def hump_light() -> Shape:
    lamp = outline([(-0.005, 0.207, 0.002), (0.005, 0.207, 0.002), (0.005, 0.291, 0.002), (-0.005, 0.291, 0.002)])
    return sheet(hump_skin().grow(-0.0025), 0.0, Wrap(lambda p: p[:, 0], HUMP_AT).cut(lamp), deep=0.003)


@part('body', RUBBER, faces=700, voxel=0.0014, under=form, bone='chest', levels=2)
def hump_base() -> Shape:
    return sheet(form(), 0.0062, hump_skin().grow(0.0075), edge=0.002)



# ---- Helmet: across and along in metres from its middle, which is the head joint -----------------

HEAD = POSE['head'].astype(np.float32)


def on_head(shape: Shape) -> Shape:
    return shape.move(*POSE['head'])


@lru_cache(1)
def shell() -> Shape:
    """A race helmet: round on top, a long chin bar in front, and drawn out behind."""
    skull = ball(0.1225, 0.1310, 0.1500).move(0, 0.010, 0.010)
    jaw = ball(0.100, 0.074, 0.118).move(0, -0.066, -0.052)
    nape = ball(0.100, 0.072, 0.088).move(0, -0.050, 0.050)
    whole = skull.join(jaw, 0.055).join(nape, 0.045)
    floor = solid(lambda p: -(p[:, 1] + 0.112 + p[:, 2] * -0.10), (-0.2, -0.16, -0.3), (0.2, 0.3, 0.3))
    # A crease sweeps back from the visor's hinge and lifts the crown clear of the cheeks.
    line = Line((-0.20, 0.052), (-0.08, 0.050), (0.02, 0.040), (0.09, 0.030), (0.18, 0.026))
    def crown(p: Points) -> np.ndarray:
        return 0.0034 * smooth(-0.003, 0.006, p[:, 1] - line(p[:, 2])) * (1 - smooth(0.02, 0.10, p[:, 2]))
    return on_head(swell(whole.clip(floor, 0.014), crown, 0.005))


def round_head(p: Points) -> np.ndarray:
    """Metres around the helmet from the middle of the face."""
    return np.arctan2(np.abs(p[:, 0]), -(p[:, 2] - HEAD[2] + 0.0)) * 0.13


def up_head(p: Points) -> np.ndarray:
    return p[:, 1] - HEAD[1]


FACE = Wrap(round_head, up_head)
# Seen from above and behind, where the chase camera sits. Its edges meet out of sight, under the chin.
CROWN = dome(POSE['head'], (0, 0.80, 0.60), (0, 0.6, -0.8), 0.135)
SIDE = Wrap(lambda p: p[:, 2] - HEAD[2], up_head)
TOP = Wrap(lambda p: np.abs(p[:, 0]), lambda p: p[:, 2] - HEAD[2])

EYE_PORT = outline([(-0.05, 0.056), (0.100, 0.055, 0.08), (0.196, 0.044, 0.05), (0.236, 0.024, 0.014), (0.232, 0.004, 0.014), (0.190, -0.012, 0.05), (0.100, -0.030, 0.08), (-0.05, -0.036)])


def port(grow: float) -> Distance:
    cut = FACE.cut(EYE_PORT)
    return lambda p: cut(p) - grow


def chin_slots() -> list[Distance]:
    """The mouth vent, and one gill on each cheek."""
    mouth = FACE.cut(outline([(-0.05, -0.062), (0.030, -0.061, 0.004), (0.038, -0.070, 0.004), (0.026, -0.084, 0.006), (-0.05, -0.086)]))
    gill = FACE.cut(outline([(0.056, -0.058, 0.004), (0.112, -0.046, 0.004), (0.104, -0.060, 0.004), (0.064, -0.082, 0.006), (0.052, -0.078, 0.004)]))
    front = lambda p: p[:, 2] - HEAD[2] + 0.02
    return [lambda p: np.maximum(mouth(p), front(p)), lambda p: np.maximum(gill(p), front(p))]


@part('body', SHELL, faces=3200, voxel=0.0016, bone='head', wrap='helmet')
def helmet() -> Shape:
    skin = shell()
    holes = [port(0.0030), *chin_slots()]
    sunk = [lambda p, hole=hole, deep=deep: np.maximum(hole(p), -(skin(p) + deep)) for hole, deep in zip(holes, (0.0075, 0.012, 0.010))]
    # Two small ears of air behind each cheek.
    for z, y in ((0.046, -0.044), (0.070, -0.040)):
        slit = SIDE.cut(outline([(z, y, 0.003), (z + 0.010, y + 0.002, 0.003), (z + 0.026, y - 0.034, 0.003), (z + 0.016, y - 0.036, 0.003)]))
        sunk.append(lambda p, slit=slit: np.maximum(slit(p), -(skin(p) + 0.006)))
    neck_hole = on_head(ball(0.088, 0.080, 0.100).move(0, -0.150, 0.010))
    return pierced(skin, *sunk, neck_hole, edge=0.0018)


@part('body', RUBBER, faces=500, voxel=0.0016, bone='head', levels=2)
def visor_seal() -> Shape:
    return sheet(shell(), -0.0030, port(0.0034), deep=0.0085)


def visor_skin() -> Shape:
    return sheet(shell(), 0.0024, port(-0.0012), edge=0.0018, deep=0.0050)


@part('body', GLASS, faces=900, voxel=0.0016, bone='head')
def visor() -> Shape:
    return visor_skin()


@part('body', GRILLE, faces=300, voxel=0.0016, bone='head', levels=2)
def chin_mesh() -> Shape:
    slots = chin_slots()
    return sheet(shell(), -0.0085, lambda p: np.minimum(slots[0](p), slots[1](p)) - 0.003, deep=0.0125)


@part('body', PLATE, faces=260, voxel=0.0013, both=True, bone='head', levels=2)
def visor_hinge() -> Shape:
    """The plate the visor turns on, with a coin slot."""
    middle = Wrap(lambda p: p[:, 2] - HEAD[2] - 0.006, lambda p: up_head(p) - 0.012)
    rim = lambda p: np.hypot(*middle(p)) - 0.0185
    slot = lambda p: np.maximum(np.abs(middle.across(p) * 0.6 + middle.along(p) * 0.8) - 0.0018, np.hypot(*middle(p)) - 0.013)
    skin = shell()
    right = lambda p: 0.05 - p[:, 0]
    return pierced(sheet(skin, 0.0062, rim, right, edge=0.002, deep=0.003), lambda p: np.maximum(slot(p), -(skin(p) - 0.0035)))


@part('body', MATT, faces=420, voxel=0.0014, both=True, bone='head', levels=2)
def brow_scoop() -> Shape:
    """Two mouths above the visor that feed air over the scalp."""
    piece = FACE.cut(outline([(0.022, 0.067, 0.004), (0.078, 0.063, 0.004), (0.074, 0.074, 0.006), (0.040, 0.092, 0.008), (0.026, 0.090, 0.006)]))
    front = lambda p: p[:, 2] - HEAD[2]
    skin = shell()
    lift = lambda p: 0.0095 * smooth(0.094, 0.068, up_head(p)) + 0.0005
    scoop = sheet(swell(skin, lift, 0.012), 0.0, piece, front, lambda p: 0.002 - p[:, 0], edge=0.0015, deep=0.014)
    mouth = FACE.cut(outline([(0.027, 0.060), (0.073, 0.057), (0.070, 0.074, 0.003), (0.030, 0.077, 0.003)]))
    return pierced(scoop, lambda p: np.maximum(mouth(p), np.abs(skin(p) - 0.0038) - 0.0026))


# Every helmet has a tail, except the one that is welded shut.
TAILED = 'crest.none crest.antennae crest.spikes crest.tail crest.fins crest.horns'


@lru_cache(1)
def spoiler_skin() -> Shape:
    """A tail that grows out of the crown and is cut off sharply behind."""
    plan = TOP.cut(outline([(-0.05, -0.030), (0.020, -0.034, 0.02), (0.046, 0.010, 0.05), (0.074, 0.080, 0.04), (0.084, 0.200), (-0.05, 0.200)]))
    lift = lambda p: 0.0012 + 0.034 * smooth(-0.04, 0.185, p[:, 2] - HEAD[2]) ** 1.3
    return sheet(swell(shell(), lift, 0.035), 0.0, plan, tail_face, edge=0.0024, deep=0.05)


def tail_face(p: Points) -> np.ndarray:
    """The flat back of the tail, leaning forward towards the neck."""
    return (p[:, 2] - HEAD[2] - 0.174) * 0.90 - (up_head(p) - 0.088) * 0.42


def on_tail(outline_points: list[tuple[float, ...]], deep: float) -> Distance:
    """A shape drawn on the back of the tail: across from the middle, and up from its lower lip."""
    flat = Wrap(lambda p: np.abs(p[:, 0]), lambda p: (up_head(p) - 0.088) * 0.90 + (p[:, 2] - HEAD[2] - 0.174) * 0.42).cut(outline(outline_points))
    return lambda p: np.maximum(flat(p), -(tail_face(p) + deep))


@part(TAILED, BAND, faces=1300, voxel=0.0014, bone='head', under=shell)
def spoiler() -> Shape:
    vent = on_tail([(0.010, -0.036, 0.003), (0.050, -0.030, 0.004), (0.058, -0.015, 0.004), (0.010, -0.017, 0.003)], 0.012)
    lamp = on_tail([(-0.05, -0.010), (0.056, -0.008, 0.002), (0.056, -0.0025, 0.002), (-0.05, -0.0045)], 0.003)
    return pierced(spoiler_skin(), vent, lamp, edge=0.001)


@part(TAILED, GRILLE, faces=60, voxel=0.0016, bone='head', levels=1)
def spoiler_mesh() -> Shape:
    return Shape(lambda p: np.maximum(np.abs(tail_face(p) + 0.0085) - 0.001, on_tail([(0.008, -0.038), (0.060, -0.034), (0.060, -0.012), (0.008, -0.014)], 0.1)(p)), spoiler_skin().low, spoiler_skin().high)


@part(TAILED, LIGHT, faces=60, voxel=0.0012, bone='head')
def spoiler_light() -> Shape:
    """A thin lamp along the lip of the tail, so riders can be told apart at night."""
    lamp = on_tail([(-0.05, -0.0092), (0.055, -0.0072, 0.001), (0.055, -0.0033, 0.001), (-0.05, -0.0053)], 0.1)
    return Shape(lambda p: np.maximum(np.abs(tail_face(p) + 0.0022) - 0.0014, lamp(p)), spoiler_skin().low, spoiler_skin().high)


@part('body', RUBBER, faces=360, voxel=0.002, bone='head', levels=2)
def neck_roll() -> Shape:
    ring = [(0.094 * np.sin(a), -0.108 - 0.010 * np.cos(a), 0.006 - 0.112 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 25)]
    return on_head(tube(ring, 0.012))


# ---- Gloves: x up through the back of the hand, y forward from the wrist, z along the bar to the thumb

HOLD = HAND.length
"""Where the fingers sit along the bar, and how thick each one is."""
FINGERS = ((0.0325, 0.0118), (0.0105, 0.0124), (-0.0115, 0.0118), (-0.0325, 0.0106))


def finger(z: float, thick: float) -> Shape:
    """Curls around the bar from the knuckle, over the front and back underneath."""
    long = thick / 0.0118
    joints = [(0.026, -0.030), (0.0375, -0.004), (0.0235, 0.0350 * long), (-0.0245, 0.0265 * long), (-0.0285, -0.012)]
    path = [(x, y + HOLD, z * (1 - 0.10 * i)) for i, (x, y) in enumerate(joints)]
    return tube(path, [thick * 1.02, thick * 1.12, thick * 1.02, thick * 0.96, thick * 0.80])


@lru_cache(1)
def hand() -> Shape:
    palm = limb([
        (-0.030, 0.027, 0.026, 0.032, 0.032, 0.000, 0), (0.000, 0.026, 0.025, 0.033, 0.033, 0.001, 0), (0.030, 0.024, 0.022, 0.040, 0.039, 0.006, 0),
        (0.060, 0.020, 0.017, 0.0445, 0.0435, 0.014, 0), (0.084, 0.016, 0.012, 0.0445, 0.0430, 0.021, 0),
    ], square=2.6, ends=(0.01, 0.012))
    heel = ball(0.019, 0.030, 0.020).move(-0.007, 0.034, 0.026)
    thumb = tube([(-0.004, 0.030, 0.034), (-0.018, 0.058, 0.0505), (-0.0345, HOLD - 0.006, 0.0400), (-0.0330, HOLD + 0.022, 0.0230)], [0.0165, 0.0148, 0.0130, 0.0108])
    fingers = join_all([finger(*f) for f in FINGERS], 0.003)
    return HAND.put(palm.join(heel, 0.012).join(thumb, 0.010).join(fingers, 0.006))


def sleeve_end() -> Shape:
    """The glove's cuff goes over the sleeve and flares open."""
    return FORE_ARM.put(limb([
        (0.128, 0.0600, 0.0570, 0.0570, 0.0570), (0.160, 0.0560, 0.0530, 0.0530, 0.0530), (0.205, 0.0475, 0.0460, 0.0460, 0.0460),
        (0.240, 0.0405, 0.0395, 0.0400, 0.0400), (0.272, 0.0370, 0.0365, 0.0375, 0.0375),
    ], ends=(0.0015, 0.01)))


@lru_cache(1)
def glove_skin() -> Shape:
    return sleeve_end().join(hand(), 0.016)


@part('body', GLOVE, faces=2600, voxel=0.0014, both=True, bone='glove')
def glove() -> Shape:
    wrinkles = creases(lambda p: FORE_ARM.local(p)[:, 1], 0.013, 0.0022, lambda p: smooth(0.215, 0.235, FORE_ARM.local(p)[:, 1]) * smooth(0.035, 0.015, HAND.local(p)[:, 1]))
    whole = swell(glove_skin(), wrinkles, 0.004)
    inside = FORE_ARM.put(limb([(0.10, 0.0560, 0.0530, 0.0530, 0.0530), (0.160, 0.0500, 0.0480, 0.0480, 0.0480), (0.200, 0.03, 0.03, 0.03, 0.03)], ends=(0.001, 0.02)))
    return whole.cut(inside, 0.001)


CUFF = round_limb(FORE_ARM.local, 0.050, 40)


@part('body', STRAP, faces=420, voxel=0.0014, both=True, under=glove_skin, bone='foreArmR')
def cuff_band() -> Shape:
    """A bright band around the mouth of the glove."""
    return sheet(sleeve_end(), 0.0022, lambda p: 0.130 - CUFF.along(p), lambda p: CUFF.along(p) - 0.146 - 0.10 * np.maximum(0.03 - np.abs(CUFF.across(p)), 0), edge=0.001)


@part('body', PLATE, faces=700, voxel=0.0011, both=True, under=glove_skin, bone='foreArmR')
def cuff_guard() -> Shape:
    piece = outline([(-0.022, 0.158, 0.006), (0.022, 0.158, 0.006), (0.027, 0.180, 0.01), (0.018, 0.214, 0.006), (-0.018, 0.214, 0.006), (-0.027, 0.180, 0.01)])
    return plate(sleeve_end(), CUFF, piece, 0.0075, 0.006, spine=0.007)


@part('body', STRAP, faces=300, voxel=0.0014, both=True, under=glove_skin, bone='foreArmR', levels=2)
def wrist_strap() -> Shape:
    return sheet(sleeve_end(), 0.0030, lambda p: 0.2285 - CUFF.along(p) + 0.1 * CUFF.across(p), lambda p: CUFF.along(p) - 0.2435 - 0.1 * CUFF.across(p), edge=0.001)


@part('body', WOVEN, faces=620, voxel=0.0013, both=True, under=glove_skin, bone='handR')
def knuckles() -> Shape:
    """A carbon guard with a bump over each knuckle."""
    bumps = [ball(0.0110, 0.0190, 0.0118).turn(z=-12).move(0.0455, HOLD - 0.010, z) for z, _ in FINGERS]
    bar = box(0.0110, 0.0260, 0.0800, 0.005).turn(z=-10).move(0.0385, HOLD - 0.016, 0)
    return HAND.put(join_all([bar, *bumps], 0.004))


@part('body', PIPING, faces=420, voxel=0.0013, both=True, under=glove_skin, bone='handR', levels=2)
def finger_plates() -> Shape:
    plates = [box(0.0065, 0.0185, thick * 1.45, 0.0028).turn(z=-116 + 90).move(0.0455, 0.0205 * thick / 0.0118 + HOLD, z * 0.9) for z, thick in FINGERS]
    return HAND.put(join_all(plates))


# ---- Boots: y runs forward along the sole, z up the leg, x to the outside ------------------------

GROUND = -0.085


@lru_cache(1)
def foot() -> Shape:
    return SOLE.put(limb([
        (-0.080, 0.022, 0.022, 0.028, 0.026, 0.000, -0.046), (-0.062, 0.035, 0.034, 0.045, 0.034, 0.000, -0.044), (-0.020, 0.039, 0.037, 0.066, 0.034, 0.000, -0.044),
        (0.030, 0.039, 0.036, 0.056, 0.028, 0.000, -0.050), (0.080, 0.044, 0.039, 0.042, 0.024, 0.002, -0.056), (0.130, 0.050, 0.043, 0.036, 0.020, 0.004, -0.060),
        (0.175, 0.047, 0.040, 0.032, 0.018, 0.003, -0.062), (0.210, 0.031, 0.027, 0.021, 0.012, 0.001, -0.064),
    ], square=2.7, ends=(0.012, 0.014)))


@lru_cache(1)
def shaft() -> Shape:
    return SHIN.put(limb([
        (0.176, 0.0660, 0.0630, 0.0620, 0.0790), (0.215, 0.0620, 0.0600, 0.0590, 0.0720), (0.270, 0.0560, 0.0545, 0.0540, 0.0625), (0.330, 0.0500, 0.0480, 0.0500, 0.0540),
        (0.395, 0.0470, 0.0450, 0.0480, 0.0500), (0.420, 0.0440, 0.0420, 0.0440, 0.0460),
    ], ends=(0.002, 0.02)))


@lru_cache(1)
def boot_skin() -> Shape:
    return shaft().join(foot(), 0.028)


BOOT_LEG = round_limb(SHIN.local, 0.058, 0)
BOOT_SIDE = Wrap(lambda p: SOLE.local(p)[:, 1], lambda p: SOLE.local(p)[:, 2])


@part('body', BOOT, faces=2200, voxel=0.0018, both=True, bone='boot')
def boot() -> Shape:
    ankle = creases(lambda p: SOLE.local(p)[:, 2] - SOLE.local(p)[:, 1] * 0.5, 0.017, 0.004, lambda p: smooth(0.005, 0.03, SOLE.local(p)[:, 1]) * smooth(-0.03, 0.0, SOLE.local(p)[:, 2]) * (1 - smooth(0.05, 0.085, SOLE.local(p)[:, 2])))
    inside = SHIN.put(limb([(0.150, 0.0600, 0.0570, 0.0560, 0.0730), (0.205, 0.0560, 0.0540, 0.0530, 0.0660), (0.250, 0.03, 0.03, 0.03, 0.03)], ends=(0.001, 0.02)))
    return swell(boot_skin(), ankle, 0.005).cut(inside, 0.0015)


@part('body', RUBBER, faces=1100, voxel=0.0016, both=True, bone='footR')
def sole() -> Shape:
    """A thin sole with a proper heel, grooved across for grip on the peg."""
    plan = outline([
        (0.000, -0.084, 0.03), (0.034, -0.074, 0.03), (0.036, -0.020, 0.05), (0.034, 0.030, 0.08), (0.046, 0.100, 0.06), (0.050, 0.150, 0.05), (0.034, 0.200, 0.03),
        (0.002, 0.212, 0.03), (-0.026, 0.200, 0.03), (-0.042, 0.150, 0.05), (-0.040, 0.100, 0.06), (-0.030, 0.030, 0.08), (-0.034, -0.020, 0.05), (-0.032, -0.074, 0.03),
    ])
    slab = extrude(plan, GROUND - 0.001, GROUND + 0.013, 'z', 0.003)
    heel = extrude(outline([(0.036, -0.080, 0.03), (0.037, -0.018, 0.006), (-0.034, -0.018, 0.006), (-0.034, -0.080, 0.03)]), GROUND - 0.010, GROUND + 0.012, 'z', 0.002)
    tread = lambda p: np.maximum(np.abs((p[:, 1] + 0.004) % 0.030 - 0.015) - 0.0032, np.maximum(p[:, 2] - GROUND - 0.0030, 0.060 - p[:, 1]))
    return SOLE.put(pierced(slab.join(heel, 0.003), tread, edge=0.0005))


@part('body', SHELL, faces=700, voxel=0.0015, both=True, under=boot_skin, bone='shinR', wrap='shin')
def shin_guard() -> Shape:
    """A painted plate down the front of the boot."""
    piece = outline([(0.050, 0.196, 0.012), (0.128, 0.196, 0.012), (0.122, 0.280, 0.03), (0.110, 0.352, 0.014), (0.066, 0.352, 0.014), (0.056, 0.280, 0.03)])
    front = Wrap(lambda p: BOOT_LEG.across(p) - 0.0911, BOOT_LEG.along)
    return plate(shaft(), front, piece - np.array([0.0891, 0], np.float32), 0.0080, 0.007, spine=0.010)


@part('body', STRETCH, faces=700, voxel=0.0016, both=True, under=boot_skin, bone='shinR', levels=2)
def boot_bellows() -> Shape:
    calf = round_limb(SHIN.local, 0.060, -90)
    piece = outline([(-0.050, 0.205, 0.01), (0.050, 0.205, 0.01), (0.042, 0.330, 0.01), (-0.042, 0.330, 0.01)])
    return sheet(swell(shaft(), ribs(calf.along, 0.0122, 0.0034)), 0.0034, calf.cut(piece))


@part('body', RUBBER, faces=300, voxel=0.0018, both=True, bone='shinR', levels=2)
def boot_rim() -> Shape:
    ring = SHIN.put(limb([(0.170, 0.0690, 0.0660, 0.0650, 0.0820), (0.188, 0.0680, 0.0650, 0.0640, 0.0800)], ends=(0.004, 0.004)))
    inside = SHIN.put(limb([(0.150, 0.0600, 0.0570, 0.0560, 0.0730), (0.205, 0.0560, 0.0540, 0.0530, 0.0660)], ends=(0.001, 0.001)))
    return ring.cut(inside, 0.002)


@part('body', PLATE, faces=560, voxel=0.0014, both=True, under=boot_skin, bone='shinR')
def ankle_brace() -> Shape:
    """A hinge on the ankle bone, with an arm that runs up the outside of the leg."""
    skin = boot_skin()
    outside = lambda p: 0.006 - SHIN.local(p)[:, 0]
    seen = Wrap(lambda p: SHIN.local(p)[:, 2] + 0.004, lambda p: SHIN.local(p)[:, 1])
    arm = seen.cut(outline([(-0.009, 0.255, 0.005), (0.009, 0.255, 0.005), (0.012, 0.400), (-0.012, 0.400)]))
    turn = lambda p: np.hypot(seen.across(p), seen.along(p) - SHIN.length + 0.004)
    disc_cut = lambda p: turn(p) - 0.0245
    both = lambda p: np.minimum(arm(p), disc_cut(p))
    raised = swell(skin, lambda p: 0.0070 + 0.0035 * smooth(0.0225, 0.0195, turn(p)) - 0.0035 * smooth(0.0105, 0.0085, turn(p)), 0.02)
    return sheet(raised, 0.0, both, outside, edge=0.0015, deep=0.012)


@part('body', BAND, faces=420, voxel=0.0015, both=True, under=boot_skin, bone='footR')
def heel_cup() -> Shape:
    piece = BOOT_SIDE.cut(outline([(-0.120, -0.074), (-0.012, -0.072, 0.006), (-0.026, -0.030, 0.02), (-0.060, -0.004, 0.01), (-0.120, 0.004)]))
    skin = boot_skin()
    rise = lambda p: 0.0055 - np.maximum(piece(p) + 0.006, 0) * 0.6
    return sheet(swell(skin, rise, 0.01), 0.0, piece, edge=0.0015, deep=0.010)


@part('body', BAND, faces=420, voxel=0.0015, both=True, under=boot_skin, bone='footR')
def toe_slider() -> Shape:
    """A strip along the outside of the toes, for boots that drag in a bend."""
    piece = BOOT_SIDE.cut(outline([(0.092, -0.070, 0.004), (0.196, -0.072, 0.004), (0.186, -0.050, 0.010), (0.110, -0.044, 0.008)]))
    outside = lambda p: 0.012 - SOLE.local(p)[:, 0]
    rise = lambda p: 0.0065 - np.maximum(piece(p) + 0.005, 0) * 0.6
    return sheet(swell(foot(), rise, 0.01), 0.0, piece, outside, edge=0.0015, deep=0.010)


@part('body', STRAP, faces=320, voxel=0.0014, both=True, under=boot_skin, bone='footR', levels=2)
def instep_strap() -> Shape:
    """Buckled across the top of the foot."""
    line = lambda p: SOLE.local(p)[:, 1] - 0.052 - 0.35 * SOLE.local(p)[:, 2]
    return sheet(foot(), 0.0036, lambda p: np.abs(line(p)) - 0.0105, lambda p: GROUND + 0.012 - SOLE.local(p)[:, 2], edge=0.001)


# ---- Bones ---------------------------------------------------------------------------------------

def gauntlet_skin() -> Shape:
    return FORE_ARM.put(limb([(0.150, 0.049, 0.047, 0.047, 0.047), (0.200, 0.044, 0.043, 0.043, 0.043), (0.300, 0.036, 0.036, 0.036, 0.036)], ends=(0.002, 0.002)))


def shaft_skin() -> Shape:
    return SHIN.put(limb([(0.200, 0.055, 0.055, 0.050, 0.068), (0.300, 0.046, 0.046, 0.044, 0.050), (0.420, 0.042, 0.042, 0.042, 0.044)], ends=(0.002, 0.002)))
