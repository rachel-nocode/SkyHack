"""The Tollkeeper: the boss's own truck. A bank vault on ten wheels, pushed by an engine that runs on four glass tanks of fuel.

It faces -Z. Plates are drawn as (z, y) from the side, (x, y) from the front and (x, z) from above.
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from finishes import ALLOY, BLACK, CASE, CHROME, FORGED, HEADLIGHT, HEAT, PAINTED, SATIN, TAIL_LIGHT, TRIM, TYRE, Finish
from machines import (
    HOT, WARPAINT, Axle, Shape, blocks, bolts, box, cutout, decals, dish, lathe, nuts, painted, piping, placed, plates, slab, spikes, tyre, wheels,
)
from meshing import Mesh, merge
from parts import Model, Stand
from shapes import disc, extrude, join_all, tube

__all__ = ['AXLES', 'COLORS', 'SCALE', 'SPOTS', 'STANDS', 'TOLLKEEPER']

SCALE = 6.2
COLORS = painted('#5a1424', '#ffb02e', '#e9d6a8')
TOLLKEEPER = Model()
part = TOLLKEEPER.part

AXLES = [Axle(z, 1.66, 0.60, steers=z < -5) for z in (-5.55, -0.62, 0.68, 5.10, 6.36)]
# The rules know these four spots too. The tanks are pieces of their own, so that they can burst one by one.
TANKS = [(side * 1.45, 1.0, z) for z in (-2.6, 3.2) for side in (1, -1)]
STANDS = wheels(AXLES) | {'tank': [Stand(at) for at in TANKS]}
STACKS = [(1.12, z) for z in (-2.02, -1.70)]
SPOTS = {'head': (1.06, 1.62, -6.4), 'tail': (1.36, 2.3, 7.1), 'hood': (0, 2.5, -5.2), 'stacks': [(x, 4.05, z) for x, z in STACKS]}

# The furnace behind the grille and the light inside the cab: hot, but not as bright as the tanks.
EMBERS = Finish(HEAT, 0.6, 0, 1.3)


# ---- Plough --------------------------------------------------------------------------------------

TIP, SWEEP = (0, 0, -7.24), (0, -21.9, 0)


@part('body', SATIN, faces=420, both=True, voxel=0.010)
def plough() -> Shape:
    """Throws whatever is in the way to both sides."""
    blade = slab([(0.0, 0.14), (0.17, 0.48), (0.17, 0.92), (0.02, 1.30), (0.06, 1.34), (0.24, 0.94), (0.24, 0.46), (0.05, 0.12)], -0.05, 1.87, 'x', 0.008)
    return blade.turn(*SWEEP).move(*TIP).clip(box(2, 3, 4).move(1.0, 1, -6.5))


@part('body', TRIM, both=True)
def plough_stripes() -> list[Mesh]:
    flat = decals(([(0.09, 0.50), (1.84, 0.50), (1.84, 0.90), (0.09, 0.90)], 'z', 0.158, -1), pitch=0.42)
    return [placed(mesh, TIP, SWEEP) for mesh in flat]


@part('body', FORGED)
def plough_teeth() -> list[Mesh]:
    along, turn = np.linspace(0.16, 1.72, 6), np.radians(-SWEEP[1])
    places = [((side * x * np.cos(turn), 0.17, TIP[2] + x * np.sin(turn) + 0.04), (side * -0.36, -0.10, -0.92)) for x in along for side in (-1, 1)]
    return spikes(places, 0.30, 0.055)


@part('body', FORGED)
def prow() -> list[Mesh]:
    """A steel wedge where the two blades meet."""
    return blocks(((0.17, 1.36, 0.17), (0, 0.78, -7.17), (0, 45, 0)), edge=0.02)


@part('body', BLACK)
def plough_arms() -> list[Mesh]:
    return blocks(*[((0.12, 0.16, 0.86), (side * 0.55, y, -6.40)) for side in (-1, 1) for y in (0.55, 0.95)])


# ---- Nose ----------------------------------------------------------------------------------------

MOUTH = [(-0.58, 1.14, 0.03), (0.58, 1.14, 0.03), (0.62, 2.04, 0.12), (0.38, 2.26, 0.14), (-0.38, 2.26, 0.14), (-0.62, 2.04, 0.12)]


@part('body', CHROME, faces=560, voxel=0.010)
def radiator() -> Shape:
    shell = slab([(-0.72, 1.02, 0.05), (0.72, 1.02, 0.05), (0.76, 2.10, 0.16), (0.46, 2.40, 0.18), (-0.46, 2.40, 0.18), (-0.76, 2.10, 0.16)], -6.52, -6.24, 'z', 0.03)
    return shell.cut(slab(MOUTH, -6.7, -6.1, 'z', 0), 0.015)


@part('body', BLACK)
def grille() -> list[Mesh]:
    return piping([[(x, 1.10, -6.46), (x, 2.26 - max(abs(x) - 0.36, 0) * 0.9, -6.46)] for x in np.linspace(-0.51, 0.51, 9)], 0.026)


@part('body', EMBERS, faces=30, voxel=0.02)
def furnace() -> Shape:
    return slab(MOUTH, -6.36, -6.30, 'z', 0)


@lru_cache(1)
def hood_block() -> Shape:
    side = cutout([(-6.30, 1.02), (-6.30, 2.24, 0.08), (-4.10, 2.44), (-4.10, 1.02)])
    front = cutout([(-0.84, 1.0), (0.84, 1.0), (0.86, 2.02, 0.06), (0.52, 2.46, 0.10), (-0.52, 2.46, 0.10), (-0.86, 2.02, 0.06)])
    above = cutout([(-0.68, -6.4), (0.68, -6.4), (0.86, -4.0), (-0.86, -4.0)])
    return extrude(side, -0.9, 0.9).clip(extrude(front, -6.4, -4.0, 'z'), 0.02).clip(extrude(above, 0.9, 2.6, 'y'), 0.02)


LOUVRES = [(-5.95 + i * 0.22) for i in range(7)]


@part('body', PAINTED, faces=1500, voxel=0.012)
def hood() -> Shape:
    slits = join_all([slab([(z, 1.52, 0.02), (z + 0.09, 1.52, 0.02), (z + 0.21, 2.0, 0.02), (z + 0.12, 2.0, 0.02)], 0.66, 1.0, 'x', 0) for z in LOUVRES]).mirrored()
    return hood_block().cut(slits, 0.008).groove(lambda p: np.abs(p[:, 2] + 4.30), 0.02, 0.02)


@part('body', EMBERS)
def engine_fire() -> list[Mesh]:
    """What shows through the slits in the hood."""
    return blocks(((1.32, 0.60, 1.74), (0, 1.76, -5.18)), edge=0)


@part('body', CHROME)
def hood_spear() -> list[Mesh]:
    return blocks(((0.05, 0.06, 2.10), (0, 2.355, -5.24), (5.2, 0, 0)))


@part('body', WARPAINT, faces=520, both=True, voxel=0.010)
def horns() -> Shape:
    """Longhorns. He likes to be seen coming."""
    return tube([(0.06, 2.46, -6.26), (0.50, 2.50, -6.28), (0.96, 2.60, -6.42), (1.30, 2.84, -6.68), (1.44, 3.18, -6.92)], [0.095, 0.092, 0.076, 0.050, 0.010], step=0.03)


@part('body', CHROME, both=True)
def horn_bands() -> list[Mesh]:
    band = [(0.092, -0.07), (0.108, -0.05), (0.108, 0.05), (0.092, 0.07)]
    return [placed(lathe(sides, band), (0.34, 2.482, -6.268), (0, 2, 3)) for sides in (14, 8)]


# ---- Fenders and lamps ---------------------------------------------------------------------------

ARCH = [(-6.44, 0.74), (-6.34, 1.20), (-5.86, 1.44), (-5.24, 1.44), (-4.74, 1.10), (-4.34, 0.70)]


@part('body', PAINTED, faces=760, both=True, voxel=0.012)
def fenders() -> Shape:
    outer = [(z, y, 0.30) for z, y in ARCH[1:-1]]
    inner = [(-4.80, 1.02, 0.28), (-5.26, 1.35, 0.28), (-5.84, 1.35, 0.28), (-6.25, 1.14, 0.28)]
    return slab([ARCH[0], *outer, ARCH[-1], (-4.38, 0.62), *inner, (-6.35, 0.74)], 0.70, 1.74, 'x', 0.03)


@part('body', WARPAINT, both=True)
def fender_trim() -> list[Mesh]:
    return piping([[(1.735, y - 0.03, z) for z, y in ARCH]], 0.030, 0.26)


@part('body', BLACK, both=True)
def cab_steps() -> list[Mesh]:
    return blocks(((0.62, 0.06, 0.52), (1.40, 0.66, -4.06)), ((0.50, 0.05, 0.40), (1.34, 1.10, -4.02)), ((0.06, 0.62, 0.46), (1.06, 0.92, -4.04)))


LAMP = (1.06, 1.64, -6.16)


@part('body', CHROME, both=True)
def lamp_bowls() -> list[Mesh]:
    bowl = [(0.01, 0.34), (0.10, 0.28), (0.175, 0.12), (0.195, -0.04)], [(0.195, -0.04), (0.198, -0.08), (0.170, -0.08)]
    return [lathe(sides, *bowl, at=LAMP, axis='z') for sides in (18, 10, 6)]


@part('body', HEADLIGHT, both=True)
def lamps() -> list[Mesh]:
    return [lathe(sides, [(0.170, -0.07), (0.10, -0.095), (0.001, -0.10)], at=LAMP, axis='z') for sides in (18, 10, 6)]


@part('body', BLACK, both=True)
def lamp_guards() -> list[Mesh]:
    x, y, z = LAMP
    guard = piping([[(x + d, y - 0.19, z - 0.06), (x + d, y - 0.16, z - 0.15), (x + d, y + 0.16, z - 0.15), (x + d, y + 0.19, z - 0.06)] for d in (-0.07, 0.07)], 0.013, 0.05)
    return [merge([a, b]) for a, b in zip(guard, blocks(((0.12, 0.30, 0.12), (x, 1.38, -6.06))))]


# ---- Cab -----------------------------------------------------------------------------------------

@lru_cache(1)
def cab_block() -> Shape:
    side = cutout([(-4.28, 1.0, 0.05), (-4.24, 2.36, 0.04), (-3.88, 3.08, 0.10), (-2.42, 3.14, 0.10), (-2.24, 3.02, 0.08), (-2.24, 1.0, 0.05)])
    front = cutout([(-1.16, 1.0, 0.03), (1.16, 1.0, 0.03), (1.16, 2.32, 0.05), (0.98, 3.20, 0.14), (-0.98, 3.20, 0.14), (-1.16, 2.32, 0.05)])
    return extrude(side, -1.2, 1.2).clip(extrude(front, -4.4, -2.1, 'z'), 0.05)


@lru_cache(1)
def cab_slits() -> Shape:
    panes = slab([(0.07, 2.47, 0.04), (0.86, 2.47, 0.04), (0.82, 2.80, 0.04), (0.07, 2.80, 0.04)], -4.7, -3.3, 'z', 0)
    doors = slab([(-3.82, 2.47, 0.04), (-3.68, 2.82, 0.04), (-2.80, 2.82, 0.04), (-2.80, 2.47, 0.04)], 0.6, 1.4, 'x', 0)
    return panes.join(doors).mirrored()


@part('body', PAINTED, faces=1500, voxel=0.012, lining=(BLACK, lambda: cab_slits().grow(0.006)))
def cab() -> Shape:
    seams = lambda p: np.where((p[:, 1] > 1.12) & (p[:, 1] < 2.92) & (np.abs(p[:, 0]) > 0.9), np.minimum(np.abs(p[:, 2] + 3.96), np.abs(p[:, 2] + 2.66)), 1.0)
    return cab_block().cut(cab_slits(), 0.012).groove(seams, 0.02, 0.02)


LEAN = 26.6


@part('body', EMBERS)
def cab_light() -> list[Mesh]:
    """Tinted glass with a light behind it."""
    return blocks(((1.80, 0.52, 0.02), (0, 2.62, -4.045), (LEAN, 0, 0)), *[((0.02, 0.46, 1.16), (side * 1.02, 2.64, -3.32)) for side in (-1, 1)], edge=0)


@part('body', BLACK, faces=150, voxel=0.006, levels=2)
def driver() -> Shape:
    """All anyone ever sees of him: a big hat."""
    front = [(-0.30, -0.24), (0.30, -0.24), (0.24, -0.11, 0.04), (0.08, -0.06), (0.09, 0.02), (0.24, 0.045, 0.01), (0.25, 0.075, 0.01), (0.11, 0.07), (0.09, 0.19, 0.03), (-0.09, 0.19, 0.03), (-0.11, 0.07), (-0.25, 0.075, 0.01), (-0.24, 0.045, 0.01), (-0.09, 0.02), (-0.08, -0.06), (-0.24, -0.11, 0.04)]
    ahead = slab(front, -0.012, 0.012, 'z', 0).turn(x=LEAN).move(-0.46, 2.64, -4.085)
    beside = slab([(z * 0.8, y) for z, y, *_ in front], -0.012, 0.012, 'x', 0).move(0, 2.64, -3.42)
    return join_all([ahead, beside.move(-1.045), beside.move(1.045)])


@part('body', SATIN)
def cab_armour() -> list[Mesh]:
    """Plates bolted over the doors and the windscreen."""
    return blocks(
        *[((0.035, 0.98, 1.12), (side * 1.175, 1.78, -3.31)) for side in (-1, 1)],
        ((2.02, 0.11, 0.05), (0, 2.88, -4.03), (LEAN, 0, 0)), ((2.16, 0.10, 0.05), (0, 2.40, -4.27), (LEAN, 0, 0)), ((0.12, 0.42, 0.05), (0, 2.64, -4.14), (LEAN, 0, 0)))


@part('body', FORGED, levels=1)
def cab_bolts() -> list[Mesh]:
    doors = [((side * 1.19, y, z), (side, 0, 0)) for side in (-1, 1) for z in (-3.80, -3.31, -2.82) for y in (1.36, 2.20)]
    brow = [((x, 2.89, -4.055), (0, 0.45, -0.89)) for x in (-0.9, -0.45, 0, 0.45, 0.9)]
    return bolts(doors + brow, 0.030)


@part('body', PAINTED, faces=300, voxel=0.012)
def visor() -> Shape:
    return slab([(-4.56, 2.80, 0.02), (-3.86, 3.10, 0.05), (-3.84, 3.18, 0.03), (-4.60, 2.88, 0.02)], -1.00, 1.00, 'x', 0.02)


MARKERS = (-0.76, -0.38, 0.0, 0.38, 0.76)


@part('body', HOT)
def roof_markers() -> list[Mesh]:
    dome = [(0.062, 0.0), (0.056, 0.05), (0.030, 0.085), (0.001, 0.092)]
    return [merge([lathe(sides, dome, at=(x, 3.15, -3.66), axis='y') for x in MARKERS]) for sides in (10, 6, 4)]


@part('body', CHROME, both=True)
def air_horns() -> list[Mesh]:
    trumpet = [(0.075, -0.50), (0.115, -0.52), (0.060, -0.42), (0.030, -0.20), (0.024, 0.34), (0.045, 0.36), (0.045, 0.48), (0.001, 0.49)]
    return [merge([lathe(sides, trumpet, at=(x, 3.28, z), axis='z') for x, z in ((0.30, -3.02), (0.58, -2.92))]) for sides in (12, 7)]


# ---- Stacks --------------------------------------------------------------------------------------

@part('body', CHROME, both=True)
def stacks() -> list[Mesh]:
    tall = [(0.098, 1.46), (0.098, 3.70)], [(0.098, 3.70), (0.112, 3.86), (0.150, 4.05)], [(0.150, 4.05), (0.138, 4.05), (0.096, 3.84), (0.090, 3.70)]
    return [merge([lathe(sides, *tall, at=(x, 0, z), axis='y') for x, z in STACKS]) for sides in (16, 9, 6)]


@part('body', SATIN, both=True)
def stack_shields() -> list[Mesh]:
    shield = [(0.10, 1.95), (0.134, 1.97)], [(0.134, 1.97), (0.134, 3.24)], [(0.134, 3.24), (0.10, 3.26)]
    bands = [run for y in (2.2, 2.6, 3.0) for run in ([(0.134, y - 0.03), (0.147, y - 0.02), (0.147, y + 0.02), (0.134, y + 0.03)],)]
    return [merge([lathe(sides, *shield, *(bands if sides > 9 else []), at=(x, 0, z), axis='y') for x, z in STACKS]) for sides in (14, 8, 5)]


@part('body', HOT, both=True)
def stack_fire() -> list[Mesh]:
    return [merge([lathe(sides, [(0.100, 3.88), (0.001, 3.90)], at=(x, 0, z), axis='y') for x, z in STACKS]) for sides in (12, 7, 5)]


# ---- Frame ---------------------------------------------------------------------------------------

@part('body', BLACK)
def frame() -> list[Mesh]:
    rails = [((0.14, 0.30, 13.0), (side * 0.50, 0.86, 0.35)) for side in (-1, 1)]
    across = [((1.0, 0.16, 0.14), (0, 0.86, z)) for z in (-6.0, -3.9, -1.4, 1.8, 4.4, 6.8)]
    sill = ((3.10, 0.20, 8.36), (0, 1.41, 2.80))
    return blocks(*rails, *across, sill, ((1.60, 1.70, 0.94), (0, 1.86, -1.84)), ((1.30, 0.44, 2.2), (0, 0.98, -5.1)))


@part('body', CASE)
def axles() -> list[Mesh]:
    beam = [(0.10, -1.4), (0.10, -0.24), (0.21, -0.12), (0.21, 0.12), (0.10, 0.24), (0.10, 1.4)]
    return [merge([lathe(sides, beam, at=(0, axle.radius, axle.z)) for axle in AXLES]) for sides in (10, 6, 4)]


@part('body', FORGED)
def cradles() -> list[Mesh]:
    """What holds the tanks. They stay behind, empty, when a tank has burst."""
    hoops, rails, feet = [], [], []
    for x, y, z in TANKS:
        side = np.sign(x)
        turn = np.radians(np.linspace(140, 385, 9))
        for at in (-0.86, 0.0, 0.86):
            hoops.append([(x + side * np.cos(a) * 0.50, y + np.sin(a) * 0.50, z + at) for a in turn])
            feet.append(((0.60, 0.10, 0.12), (side * 0.78, 1.24, z + at)))
        rails += [[(x, y - 0.50, z - 1.06), (x, y - 0.50, z + 1.06)], [(x + side * 0.47, y + 0.20, z - 1.06), (x + side * 0.47, y + 0.20, z + 1.06)]]
    return [merge(level) for level in zip(piping(hoops, 0.034, 0), piping(rails, 0.030), blocks(*feet))]


# ---- Vault ---------------------------------------------------------------------------------------

FRONT, BACK = -1.36, 7.0
SECTION = [(-1.62, 1.50), (1.62, 1.50), (1.62, 3.26), (1.28, 3.78), (-1.28, 3.78), (-1.62, 3.26)]
RIBS = np.linspace(FRONT + 0.12, BACK - 0.12, 7)
PANELS = (RIBS[:-1] + RIBS[1:]) / 2


@part('body', PAINTED)
def vault() -> list[Mesh]:
    return plates((SECTION, FRONT, BACK, 'z'), edge=0.03)


@part('body', SATIN)
def ribs() -> list[Mesh]:
    around = [(x * 1.034, 1.46 if y < 2 else y + 0.055 * (y > 3.5)) for x, y in SECTION]
    return plates(*[(around, z - 0.08, z + 0.08, 'z') for z in map(float, RIBS)], edge=0.02)


@part('body', FORGED, levels=1)
def rib_bolts() -> list[Mesh]:
    return bolts([((side * 1.675, y, z), (side, 0, 0)) for side in (-1, 1) for z in RIBS for y in (2.02, 2.44, 2.86, 3.20)], 0.032)


@part('body', PAINTED, both=True)
def panels() -> list[Mesh]:
    """A second skin between the ribs."""
    return blocks(*[((0.05, 1.16, float(RIBS[1] - RIBS[0]) - 0.32), (1.63, 2.58, z)) for z in map(float, PANELS)], edge=0.018)


@part('body', SATIN, both=True)
def slot_frames() -> list[Mesh]:
    """Every panel has a slot in the middle, like the one you drop a coin into."""
    return blocks(*[((0.04, 0.84, 0.26), (1.655, 2.58, z)) for z in map(float, PANELS)], edge=0.014)


@part('body', HOT, both=True)
def coin_slots() -> list[Mesh]:
    return blocks(*[((0.02, 0.62, 0.08), (1.670, 2.58, z)) for z in map(float, PANELS)], edge=0)


@part('body', BLACK, both=True)
def barrier_arm() -> list[Mesh]:
    """The arm of a toll gate, torn off and bolted on as a trophy."""
    pivot = [(0.001, 0.11), (0.15, 0.11)], [(0.15, 0.11), (0.19, 0.08)], [(0.19, 0.08), (0.19, -0.02)]
    arm = blocks(((0.09, 0.24, 8.00), (1.70, 1.72, 2.86)))
    return [merge([a, lathe(sides, *pivot, at=(1.64, 1.72, -1.10))]) for a, sides in zip(arm, (18, 10, 6))]


@part('body', TRIM, both=True)
def barrier_stripes() -> list[Mesh]:
    return decals(([(-1.08, 1.615), (6.84, 1.615), (6.84, 1.825), (-1.08, 1.825)], 'x', 1.756, 1), pitch=0.62)


@part('body', TAIL_LIGHT, both=True)
def barrier_lamps() -> list[Mesh]:
    lamp = [(0.050, 0.0), (0.044, 0.022), (0.001, 0.030)]
    return [merge([lathe(sides, lamp, at=(1.755, 1.72, z)) for z in (0.16, 1.71, 3.26, 4.81, 6.36)]) for sides in (10, 6, 4)]


@part('body', BLACK)
def roof_rack() -> list[Mesh]:
    vents = [((1.50, 0.17, 0.46), (0, 3.84, z)) for z in map(float, PANELS)]
    feet = [((0.24, 0.07, 0.24), (side * 1.12, 3.80, z)) for side in (-1, 1) for z in (FRONT + 0.34, BACK - 0.34)]
    return blocks(((0.60, 0.10, 7.7), (0, 3.80, 2.86)), *vents, *feet)


@part('body', HOT)
def beacons() -> list[Mesh]:
    """They flash before he swings."""
    dome = [(0.088, 0.0), (0.086, 0.09), (0.060, 0.145), (0.001, 0.160)]
    return [merge([lathe(sides, dome, at=(side * 1.12, 3.83, z), axis='y') for side in (-1, 1) for z in (FRONT + 0.34, BACK - 0.34)]) for sides in (14, 8, 5)]


# ---- Back ----------------------------------------------------------------------------------------

DOOR = (0.0, 2.62, BACK)
ROUND = (40, 22, 12)


@part('body', ALLOY)
def door_ring() -> list[Mesh]:
    ring = [(1.02, 0.0), (1.02, 0.075)], [(1.02, 0.075), (0.99, 0.105), (0.87, 0.105), (0.84, 0.075)], [(0.84, 0.075), (0.84, 0.01)]
    return [lathe(sides, *ring, at=DOOR, axis='z') for sides in ROUND]


@part('body', CHROME)
def vault_door() -> list[Mesh]:
    plug = [(0.825, 0.0), (0.825, 0.15)], [(0.825, 0.15), (0.79, 0.185), (0.66, 0.185)], [(0.66, 0.185), (0.64, 0.150)], [(0.64, 0.150), (0.36, 0.150)], [(0.36, 0.150), (0.33, 0.205)], [(0.33, 0.205), (0.15, 0.205)]
    return [lathe(sides, *plug, at=DOOR, axis='z') for sides in ROUND]


@part('body', WARPAINT)
def door_inlay() -> list[Mesh]:
    return [lathe(sides, [(0.625, 0.156), (0.375, 0.156)], at=DOOR, axis='z') for sides in ROUND]


@part('body', FORGED)
def door_bolts() -> list[Mesh]:
    """Ten steel bars that lock into the wall, and the big studs round the frame."""
    x, y, z = DOOR
    out = [np.array([np.cos(a), np.sin(a)]) for a in np.arange(10) * np.pi / 5 + np.pi / 10]
    bars = piping([[(x + float(c) * 0.30, y + float(s) * 0.30, z + 0.200), (x + float(c) * 0.80, y + float(s) * 0.80, z + 0.200)] for c, s in out], 0.036)
    heads = bolts([((x + float(np.cos(a)) * 0.93, y + float(np.sin(a)) * 0.93, z + 0.10), (0, 0, 1)) for a in np.arange(20) * np.pi / 10], 0.034)[0]
    return [merge([bars[0], heads]), bars[1], bars[2]]


@part('body', TRIM)
def door_wheel() -> list[Mesh]:
    out = []
    for sides, thick in ((26, 8), (14, 5), (9, 4)):
        turn = np.arange(thick + 1) / thick * 2 * np.pi
        rim = [(0.40 + 0.030 * float(np.cos(a)), 0.36 + 0.030 * float(np.sin(a))) for a in turn]
        hub = [(0.10, 0.20), (0.10, 0.37)], [(0.10, 0.37), (0.075, 0.40), (0.001, 0.41)]
        out.append(lathe(sides, rim, *hub, at=DOOR, axis='z'))
    x, y, z = DOOR
    spokes = piping([[(x, y, z + 0.34), (x + float(np.cos(a)) * 0.40, y + float(np.sin(a)) * 0.40, z + 0.36)] for a in np.arange(5) * np.pi * 0.4 + np.pi / 2], 0.024)
    return [merge(level) for level in zip(out, spokes)]


@part('body', BLACK)
def back_frame() -> list[Mesh]:
    hinges = [((0.36, 0.13, 0.13), (1.02, y, 7.08)) for y in (2.20, 3.04)]
    pods = [((0.30, 1.02, 0.12), (side * 1.38, 2.24, 7.05)) for side in (-1, 1)]
    return blocks(*hinges, *pods, ((3.30, 0.30, 0.24), (0, 0.88, 7.13)), ((3.20, 0.24, 0.08), (0, 1.60, 7.03)), *[((0.16, 0.34, 0.5), (side * 0.7, 0.98, 6.95)) for side in (-1, 1)])


@part('body', TRIM)
def back_stripes() -> list[Mesh]:
    return decals(
        ([(-1.60, 0.76), (1.60, 0.76), (1.60, 1.00), (-1.60, 1.00)], 'z', 7.262, 1), ([(-1.56, 1.51), (1.56, 1.51), (1.56, 1.69), (-1.56, 1.69)], 'z', 7.082, 1), pitch=0.44)


@part('body', TAIL_LIGHT)
def tail_lights() -> list[Mesh]:
    lamp = [(0.115, 0.0), (0.108, 0.03), (0.060, 0.050), (0.001, 0.055)]
    small = [(0.050, 0.0), (0.040, 0.03), (0.001, 0.036)]
    spots = [(side * 1.38, y, 7.11) for side in (-1, 1) for y in (1.92, 2.24, 2.56)]
    top = [(x, 3.66, 7.0) for x in (-0.8, -0.4, 0.0, 0.4, 0.8)]
    return [merge([lathe(sides, lamp, at=at, axis='z') for at in spots] + [lathe(max(sides // 2, 4), small, at=at, axis='z') for at in top]) for sides in (16, 9, 6)]


@part('body', BLACK, both=True)
def mud_flaps() -> list[Mesh]:
    return blocks(((0.62, 0.66, 0.03), (1.36, 0.50, 7.08)), ((0.62, 0.60, 0.03), (1.36, 0.62, 1.42)), edge=0.006)


@part('body', WARPAINT, both=True)
def flap_coins() -> list[Mesh]:
    return [lathe(sides, [(0.17, 0.0), (0.17, 0.012), (0.001, 0.012)], at=(1.36, 0.50, 7.094), axis='z') for sides in (18, 10)]


@part('body', FORGED)
def tow_hooks() -> list[Mesh]:
    return piping([[(side * 1.0, 0.86, 7.22), (side * 1.0, 0.70, 7.30), (side * 1.0, 0.58, 7.24), (side * 1.0, 0.64, 7.14)] for side in (-1, 1)], 0.030, 0.07)


# ---- Fuel tanks ----------------------------------------------------------------------------------

@part('tank', HOT)
def fuel() -> list[Mesh]:
    return [lathe(sides, [(0.345, -0.84), (0.345, 0.84)], axis='z') for sides in (20, 12, 8)]


@part('tank', CHROME)
def tank_ends() -> list[Mesh]:
    end = [(0.34, 0.80), (0.415, 0.80)], [(0.415, 0.80), (0.415, 0.96)], [(0.415, 0.96), (0.37, 1.05), (0.20, 1.10), (0.001, 1.11)]
    runs = [*end, *[[(r, -z) for r, z in reversed(run)] for run in end]]
    return [lathe(sides, *runs, axis='z') for sides in (20, 12, 8)]


@part('tank', TRIM)
def tank_rings() -> list[Mesh]:
    return [lathe(sides, *[[(0.421, z - 0.035), (0.421, z + 0.035)] for z in (-0.88, 0.88)], axis='z') for sides in (20, 12, 8)]


@part('tank', SATIN)
def tank_cage() -> list[Mesh]:
    """Steel bars round the glass."""
    hoops = [[(0.35, z - 0.04), (0.40, z - 0.03), (0.40, z + 0.03), (0.35, z + 0.04)] for z in (-0.28, 0.28)]
    turn = np.arange(6) * np.pi / 3 + np.pi / 6
    bars = piping([[(float(np.cos(a)) * 0.385, float(np.sin(a)) * 0.385, -0.84), (float(np.cos(a)) * 0.385, float(np.sin(a)) * 0.385, 0.84)] for a in turn], 0.022)
    return [merge([lathe(sides, *hoops, axis='z'), bar]) for sides, bar in zip((20, 12, 8), bars)]


@part('tank', TAIL_LIGHT, levels=2)
def tank_valve() -> list[Mesh]:
    return [lathe(sides, [(0.07, 0.42), (0.07, 0.45), (0.001, 0.46)], axis='y', at=(0, 0, 0.88)) for sides in (10, 6)]


# ---- Wheels --------------------------------------------------------------------------------------

HALF, RIM, DEEP = 0.165, 0.310, 0.10


@part('wheel', TYRE)
def wheel_tyre() -> list[Mesh]:
    return tyre(HALF, RIM, 36, 3)


@part('wheel', CASE, faces=760, voxel=0.005)
def wheel_dish() -> Shape:
    holes = join_all([disc(0.036, -1, 1, 'x').move(0, float(np.cos(a)) * 0.21, float(np.sin(a)) * 0.21) for a in np.arange(6) * np.pi / 3])
    return dish(HALF, RIM, DEEP).cut(holes, 0.004)


@part('wheel', WARPAINT)
def wheel_ring() -> list[Mesh]:
    return [lathe(sides, [(RIM + 0.012, 0.004), (RIM + 0.004, 0.012), (RIM - 0.022, 0.012), (RIM - 0.032, 0.0)]) for sides in (36, 20, 10)]


@part('wheel', FORGED)
def wheel_hub() -> list[Mesh]:
    """A steel point sticks out of every hub."""
    hub = [(0.098, -DEEP - 0.05), (0.098, -0.035)], [(0.098, -0.035), (0.070, -0.010)], [(0.070, -0.010), (0.045, 0.015), (0.002, 0.075)]
    return [lathe(sides, *hub) for sides in (14, 8, 5)]


@part('wheel', CHROME, levels=1)
def wheel_nuts() -> list[Mesh]:
    return nuts(10, 0.142, -DEEP - 0.028, 0.016)
