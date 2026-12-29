"""The hauler: a flat-nosed old truck that lets burning barrels roll down a ramp at its back.

It faces -Z. Plates are drawn as (z, y) from the side, (x, y) from the front and (x, z) from above.
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from finishes import ALLOY, BLACK, CHROME, EMBER, FORGED, GAUZE, GLASS, HEADLIGHT, PAINTED, SATIN, TAIL_LIGHT, TRIM, TYRE
from machines import (
    HOT, WARPAINT, Axle, Shape, bolts, box, copies, cutout, decals, dish, lamp_glass, lamp_ring, lathe, nuts, painted, pipe, piping, rod, slab, spike, tyre, wheels,
)
from meshing import Mesh, merge, swept
from parts import Model
from shapes import disc, extrude, join_all

__all__ = ['AXLES', 'COLORS', 'HAULER', 'SCALE', 'SPOTS', 'STANDS']

SCALE = 4.9
COLORS = painted('#2f6f78', '#ffb52e', '#d8452a')
HAULER = Model()
part = HAULER.part

AXLES = [Axle(-4.02, 1.28, 0.52, steers=True), Axle(1.32, 1.30, 0.52), Axle(2.46, 1.30, 0.52)]
STANDS = wheels(AXLES)
SPOTS = {'head': (0.98, 1.12, -5.12), 'tail': (1.17, 1.05, 3.9), 'hood': (0, 2.9, -3.4)}


# ---- Cab -----------------------------------------------------------------------------------------

@lru_cache(1)
def cab_block() -> Shape:
    side = cutout([(-5.02, 0.62, 0.06), (-5.09, 1.48, 0.12), (-4.98, 1.74, 0.10), (-4.66, 2.64, 0.14), (-4.44, 2.80, 0.16), (-3.18, 2.86, 0.12), (-3.05, 2.72, 0.10), (-3.05, 0.62, 0.05)])
    front = cutout([(-1.24, 0.55, 0.05), (1.24, 0.55, 0.05), (1.27, 1.62, 0.40), (1.14, 2.90, 0.16), (-1.14, 2.90, 0.16), (-1.27, 1.62, 0.40)])
    above = cutout([(-1.30, -2.9), (1.30, -2.9), (1.30, -4.74, 0.24), (1.10, -5.12, 0.16), (-1.10, -5.12, 0.16), (-1.30, -4.74, 0.24)])
    return extrude(side, -1.3, 1.3).clip(extrude(front, -5.2, -2.95, 'z'), 0.09).clip(extrude(above, 0.5, 3.0, 'y'), 0.07)


def screen() -> Shape:
    return slab([(-1.00, 1.82, 0.06), (1.00, 1.82, 0.06), (0.92, 2.54, 0.10), (-0.92, 2.54, 0.10)], -5.4, -4.2, 'z', 0)


def side_windows() -> Shape:
    return slab([(-4.70, 1.82, 0.05), (-4.46, 2.48, 0.09), (-3.52, 2.52, 0.09), (-3.46, 1.82, 0.05)], 0.9, 1.5, 'x', 0).mirrored()


def grille_hole() -> Shape:
    return slab([(-0.74, 0.94, 0.05), (0.74, 0.94, 0.05), (0.68, 1.52, 0.06), (-0.68, 1.52, 0.06)], -5.4, -4.98, 'z', 0)


@part('body', PAINTED, faces=2600, voxel=0.012, lining=(BLACK, lambda: join_all([screen(), side_windows(), grille_hole()]).grow(0.006)))
def cab() -> Shape:
    body = cab_block()
    seams = lambda p: np.where((p[:, 1] > 0.80) & (p[:, 1] < 2.66), np.minimum(np.abs(p[:, 2] + 3.36), np.abs(p[:, 2] + 4.80 - np.maximum(p[:, 1] - 1.74, 0) * 0.35)), 1.0)
    body = body.groove(seams, 0.018, 0.02)
    arch = disc(0.68, 0.7, 1.5, 'x').move(0, 0.52, -4.02).mirrored()
    return body.cut(arch, 0.02).cut(screen(), 0.012).cut(side_windows(), 0.012).cut(grille_hole(), 0.012)


@part('body', GLASS, faces=260, voxel=0.014)
def cab_glass() -> Shape:
    return cab_block().grow(-0.045).within((-1.3, 1.76, -5.2), (1.3, 2.58, -3.4))


@part('body', TRIM, faces=500, voxel=0.010)
def belt() -> Shape:
    """A stripe all the way round the cab, just under the windows."""
    ring = cab_block().grow(0.012).hollow(0.03).within((-1.4, 1.60, -5.2), (1.4, 1.74, -3.0))
    return ring.clip(box(3, 0.10, 3).move(0, 1.67, -4.1)).cut(grille_hole())


@part('body', ALLOY, faces=560, voxel=0.010, levels=2)
def grille() -> Shape:
    return join_all([box(1.40 - i * 0.02, 0.030, 0.05, 0.010).turn(x=24).move(0, 1.00 + i * 0.092, -5.045) for i in range(6)])


@part('body', GAUZE, faces=40, voxel=0.02)
def grille_back() -> Shape:
    return box(1.6, 0.66, 0.02).move(0, 1.23, -5.0)


@part('body', BLACK, faces=700, both=True, voxel=0.010)
def cab_steps() -> Shape:
    arch = disc(0.74, 1.10, 1.335, 'x', 0.03).cut(disc(0.655, 0.9, 1.5, 'x'), 0.01).move(0, 0.52, -4.02).clip(box(1, 0.9, 1.7).move(1.2, 0.86, -4.02))
    steps = [box(0.16, 0.05, 0.34, 0.012).move(1.20, y, -3.24) for y in (0.42, 0.72)]
    return join_all([arch, *steps, box(0.05, 0.52, 0.05, 0.01).move(1.18, 0.62, -3.08)])


@part('body', PAINTED, faces=420, voxel=0.012)
def visor() -> Shape:
    """Shades the windscreen, so nobody can see who is driving."""
    return slab([(-5.16, 2.40, 0.02), (-4.62, 2.70, 0.05), (-4.60, 2.77, 0.03), (-5.20, 2.47, 0.02)], -1.04, 1.04, 'x', 0.02)


@part('body', SATIN, faces=560, both=True, voxel=0.010, levels=2)
def window_armour() -> Shape:
    """Plates welded over the side windows, with a slit to look out of."""
    plate = slab([(-4.70, 1.76, 0.06), (-4.45, 2.56, 0.08), (-3.42, 2.60, 0.08), (-3.38, 1.76, 0.06)], 1.10, 1.32, 'x', 0.010)
    skin = plate.clip(cab_block().grow(0.040)).cut(cab_block().grow(0.004))
    return skin.cut(slab([(-4.52, 2.17, 0.03), (-4.46, 2.36, 0.03), (-3.56, 2.38, 0.03), (-3.54, 2.17, 0.03)], 1.0, 1.4, 'x', 0), 0.006)


@part('body', SATIN)
def screen_bars() -> list[Mesh]:
    """A cage in front of the windscreen."""
    upright = [[(x, 1.72, -5.12), (x * 0.94, 2.50, -4.96)] for x in np.linspace(-0.84, 0.84, 7)]
    return piping([*upright, [(-1.02, 1.74, -5.12), (1.02, 1.74, -5.12)], [(-0.96, 2.12, -5.05), (0.96, 2.12, -5.05)]], 0.020)


@part('body', SATIN)
def bull_bar() -> list[Mesh]:
    """Bent tube that clears the road in front."""
    hoops = [[(side * 0.98, 0.44, -5.10), (side * 0.98, 0.44, -5.42), (side * 0.90, 1.36, -5.40), (side * 0.30, 1.46, -5.40), (0, 1.46, -5.40)] for side in (-1, 1)]
    bars = [[(-1.24, y, -5.14), (-1.12, y, -5.42), (1.12, y, -5.42), (1.24, y, -5.14)] for y in (0.56, 0.90)]
    return piping([*hoops, *bars, *[[(x, 0.56, -5.42), (x * 0.92, 1.44, -5.40)] for x in (-0.36, 0.36)]], 0.048)


SPIKES = [(x, 0.56, -5.44) for x in (-0.95, -0.63, 0.0, 0.63, 0.95)] + [(x, 0.90, -5.44) for x in (-0.80, 0.0, 0.80)]


@part('body', FORGED, faces=700, voxel=0.007, levels=2)
def spikes() -> Shape:
    return join_all([spike(0.26, 0.036).turn(y=90).move(*at) for at in SPIKES])


@part('body', BLACK, faces=700, voxel=0.010, levels=2)
def lamp_bar() -> Shape:
    beam = box(1.90, 0.07, 0.11, 0.02).move(0, 2.93, -4.20)
    return join_all([beam, *[lamp_ring(0.10, (x, 2.99, -4.32), 0.12) for x in LAMPS]])


LAMPS = (-0.80, -0.40, 0.0, 0.40, 0.80)


@part('body', HEADLIGHT, faces=260, voxel=0.012)
def roof_lamps() -> Shape:
    return join_all([lamp_glass(0.10, (x, 2.99, -4.32), 0.12) for x in LAMPS])


@part('body', BLACK, faces=520, both=True, voxel=0.010, levels=2)
def headlight_pods() -> Shape:
    pod = slab([(0.80, 0.90, 0.05), (1.16, 0.90, 0.05), (1.16, 1.42, 0.05), (0.80, 1.42, 0.05)], -5.14, -4.9, 'z', 0.02)
    return pod.cut(join_all([disc(0.115, -5.3, -5.11, 'z').move(0.98, y, 0) for y in (1.03, 1.29)]), 0.008)


@part('body', HEADLIGHT, faces=160, both=True, voxel=0.012)
def headlights() -> Shape:
    return join_all([disc(0.110, -5.13, -5.10, 'z', 0.01).move(0.98, y, 0) for y in (1.03, 1.29)])


@part('body', SATIN, faces=500, voxel=0.012)
def front_bumper() -> Shape:
    return slab([(-1.28, 0.36, 0.06), (1.28, 0.36, 0.06), (1.28, 0.78, 0.06), (-1.28, 0.78, 0.06)], -5.20, -4.86, 'z', 0.05).clip(
        slab([(-1.28, -4.8), (1.28, -4.8), (1.28, -4.98, 0.05), (0.96, -5.20, 0.05), (-0.96, -5.20, 0.05), (-1.28, -4.98, 0.05)], 0.3, 0.9, 'y', 0), 0.02)


@part('body', TRIM)
def front_stripes() -> list[Mesh]:
    return decals(([(-0.92, 0.41), (0.92, 0.41), (0.92, 0.73), (-0.92, 0.73)], 'z', -5.212, -1), pitch=0.40)


@part('body', BLACK, faces=520, both=True, voxel=0.010, levels=2)
def mirrors() -> Shape:
    arm = pipe([(1.16, 2.50, -4.66), (1.34, 2.44, -4.86), (1.34, 1.94, -4.94), (1.20, 1.86, -4.82)], 0.018)
    return arm.join(box(0.12, 0.42, 0.05, 0.02).move(1.34, 2.18, -4.90))


@part('body', CHROME, faces=900, both=True, voxel=0.010)
def stacks() -> Shape:
    """Exhausts that stand up behind the cab."""
    pipe_up = rod((1.06, 0.80, -2.90), (1.06, 3.22, -2.90), 0.070)
    lean = pipe([(1.06, 3.10, -2.90), (1.06, 3.20, -2.89), (1.06, 3.30, -2.80)], 0.070)
    shield = rod((1.06, 1.35, -2.90), (1.06, 2.60, -2.90), 0.098)
    bore = pipe([(1.06, 3.18, -2.89), (1.06, 3.30, -2.80), (1.06, 3.44, -2.66)], 0.055)
    return join_all([pipe_up, lean, shield], 0.01).cut(bore, 0.004)


@part('body', HOT, both=True)
def stack_glow() -> list[Mesh]:
    return [swept(np.array([(1.06, 3.20, -2.89), (1.06, 3.275, -2.822)]), 0.058, sides) for sides in (10, 6)]


@part('body', BLACK, faces=520, voxel=0.012)
def bulkhead() -> Shape:
    """Keeps the barrels out of the cab."""
    frame = slab([(-1.20, 1.10, 0.04), (1.20, 1.10, 0.04), (1.12, 2.92, 0.10), (-1.12, 2.92, 0.10)], -2.80, -2.70, 'z', 0.015)
    return frame.cut(join_all([box(1.7, 0.12, 0.4, 0.02).move(0, 1.42 + i * 0.27, -2.75) for i in range(5)]), 0.008)


# ---- Bed -----------------------------------------------------------------------------------------

@part('body', BLACK, faces=700, voxel=0.014)
def chassis() -> Shape:
    rails = slab([(-4.70, 0.62, 0.04), (-4.70, 0.84, 0.04), (3.70, 0.98, 0.04), (3.70, 0.70, 0.04)], 0.36, 0.48, 'x', 0.02).mirrored()
    ribs = [box(2.30, 0.10, 0.10, 0.015).move(0, 1.03, z) for z in np.linspace(-2.6, 3.4, 9)]
    axles = [rod((-1.1, axle.radius, axle.z), (1.1, axle.radius, axle.z), 0.085).join(disc(0.17, -0.18, 0.18, 'x', 0.05).move(0, axle.radius, axle.z), 0.05) for axle in AXLES]
    return join_all([rails, *ribs, *axles])


@part('body', PAINTED, faces=700, voxel=0.012)
def bed() -> Shape:
    floor = box(2.52, 0.08, 6.36, 0.01).move(0, 1.13, 0.40)
    sides = box(0.09, 0.30, 6.40, 0.02).move(1.285, 1.10, 0.40).mirrored()
    return floor.join(sides)


@part('body', TRIM, both=True)
def bed_stripes() -> list[Mesh]:
    return decals(([(-2.76, 0.99), (3.56, 0.99), (3.56, 1.21), (-2.76, 1.21)], 'x', 1.342, 1), pitch=0.44)


HOOPS = (-2.55, -1.32, -0.09, 1.14, 2.37, 3.60)


@part('body', SATIN)
def cage() -> list[Mesh]:
    """Hoops over the bed. They are the only thing that holds the barrels in."""
    hoops = [[(-1.25, 1.14, z), (-1.25, 2.70, z), (-1.02, 2.88, z), (1.02, 2.88, z), (1.25, 2.70, z), (1.25, 1.14, z)] for z in HOOPS]
    rails = [[(side * 1.25, y, HOOPS[0]), (side * 1.25, y, HOOPS[-1])] for side in (-1, 1) for y in (1.72, 2.30)]
    braces = [[(side * 1.25, 1.20, HOOPS[-2]), (side * 1.25, 2.60, HOOPS[-1])] for side in (-1, 1)]
    thick, thin = piping(hoops, 0.042, 0.16), piping([*rails, *braces, [(0, 2.88, -2.75), (0, 2.88, HOOPS[-1])]], 0.026)
    return [merge(level) for level in zip(thick, thin)]


# Two side by side, seven rows on the floor and six more lying in the dips between them.
BARREL, HALF_BARREL = 0.42, 0.56
ROWS = [(1.17 + BARREL, z) for z in np.arange(7) * 0.86 - 2.24] + [(1.17 + BARREL + 0.735, z) for z in np.arange(6) * 0.86 - 1.81]
STACK = [(side * 0.60, y, float(z)) for y, z in ROWS for side in (-1, 1)]


def drum(sides: int, close: bool) -> Mesh:
    """A steel drum lying on its side. The end that faces out has a rolled rim, the other one is never seen."""
    hoop = [(0.402, 0.235), (0.421, 0.215), (0.421, 0.185), (0.402, 0.165)]
    wall = [(0.402, 0.500), (0.402, 0.235)], hoop, [(0.402, 0.165), (0.402, -0.165)], [(r, -x) for r, x in reversed(hoop)], [(0.402, -0.235), (0.402, -0.55)]
    rim = [(0.002, 0.515), (0.372, 0.515)], [(0.372, 0.515), (0.380, 0.555)], [(0.380, 0.555), (0.400, 0.562), (0.418, 0.550), (0.418, 0.510), (0.402, 0.500)]
    return lathe(sides, *(rim if close else rim[:1]), *(wall if close else ([(0.41, 0.515), (0.41, -0.55)],)), [(0.402, -0.55), (0.002, -0.55)])


# Half a turn, so the good end faces out on the other side too.
TURNED = np.array([-1, 1, -1], np.float32)


def both_sides(levels: list[Mesh], places: list[tuple[float, float, float]]) -> list[Mesh]:
    left = [Mesh(mesh.points * TURNED, mesh.normals * TURNED, mesh.faces) for mesh in levels]
    sides = copies(levels, [spot for spot in places if spot[0] > 0]), copies(left, [spot for spot in places if spot[0] < 0])
    return [merge(pair) for pair in zip(*sides)]


@part('body', WARPAINT)
def barrels() -> list[Mesh]:
    return both_sides([drum(18, True), drum(11, False), drum(6, False)], STACK)


@part('body', HOT)
def barrel_ends() -> list[Mesh]:
    """The fuel glows through a round window at the outside end."""
    window = [(0.215, 0.516), (0.205, 0.534), (0.002, 0.536)]
    return both_sides([lathe(sides, window[1:], window[:2]) for sides in (14, 8, 6)], STACK)


@part('body', BLACK)
def barrel_bars() -> list[Mesh]:
    """A cross of steel over the window."""
    bars = [swept(np.array([(0.548, y, z), (0.548, -y, -z)], np.float32), 0.020, 4) for y, z in ((0.255, 0.255), (0.255, -0.255))]
    return both_sides([merge(bars)] * 2, STACK)


@part('body', HOT)
def barrel_bands() -> list[Mesh]:
    # The last rows show their sides to whoever is behind.
    seen = [spot for spot in STACK if spot[2] > 2.0]
    return [merge(copies([lathe(sides, [(0.4235, x - 0.016), (0.4235, x + 0.016)]) for x in (-0.20, 0.20)], seen)) for sides in (18, 11, 6)]


# ---- Ramp ----------------------------------------------------------------------------------------

@part('body', ALLOY, faces=300, voxel=0.012)
def ramp() -> Shape:
    return slab([(3.52, 1.17), (3.74, 1.16, 0.10), (5.10, 0.27, 0.10), (5.20, 0.20, 0.01), (5.16, 0.15, 0.01), (3.70, 1.06, 0.10), (3.52, 1.07)], -1.00, 1.00, 'x', 0.006)


@part('body', CHROME)
def rollers() -> list[Mesh]:
    return piping([[(-0.98, 1.172 - i * 0.150, 3.80 + i * 0.229), (0.98, 1.172 - i * 0.150, 3.80 + i * 0.229)] for i in range(6)], 0.040)


@part('body', SATIN, faces=420, both=True, voxel=0.012)
def ramp_sides() -> Shape:
    return slab([(3.50, 1.00, 0.03), (3.50, 1.44, 0.05), (3.76, 1.44, 0.10), (5.16, 0.52, 0.06), (5.20, 0.16, 0.02), (5.10, 0.14, 0.02), (3.72, 1.00, 0.05)], 1.00, 1.06, 'x', 0.012)


@part('body', TRIM, both=True)
def ramp_stripes() -> list[Mesh]:
    level, slope = [(3.56, 1.05), (3.56, 1.40), (3.76, 1.40), (3.76, 1.05)], [(3.76, 1.05), (3.76, 1.40), (5.11, 0.51), (5.14, 0.20)]
    return decals(*[(panel, 'x', at, facing) for panel in (level, slope) for at, facing in ((1.072, 1), (0.988, -1))], pitch=0.36, lean=-1.0)


@part('body', BLACK, faces=520, both=True, voxel=0.010)
def tail_posts() -> Shape:
    post = slab([(1.08, 0.62, 0.03), (1.30, 0.62, 0.03), (1.30, 1.98, 0.05), (1.08, 1.98, 0.05)], 3.62, 3.86, 'z', 0.02)
    return post.cut(join_all([disc(0.092, 3.83, 4.0, 'z').move(1.19, y, 0) for y in TAIL_HEIGHTS]), 0.006)


TAIL_HEIGHTS = (0.78, 1.02, 1.26)


@part('body', TAIL_LIGHT, faces=240, both=True, voxel=0.010)
def tail_lights() -> Shape:
    return join_all([disc(0.086, 3.80, 3.848, 'z', 0.012).move(1.19, y, 0) for y in TAIL_HEIGHTS])


@part('body', HOT, faces=200, both=True, voxel=0.010)
def beacons() -> Shape:
    """Amber lamps that flash before the next barrel drops."""
    dome = join_all([disc(0.085, 2.92, 3.02, 'y', 0.03).move(1.02, 0, 3.60), disc(0.075, 3.85, 3.88, 'z', 0.012).move(1.19, 1.68, 0)])
    return dome


@part('body', BLACK, faces=160, both=True, voxel=0.010, levels=2)
def beacon_feet() -> Shape:
    return disc(0.10, 2.86, 2.93, 'y', 0.01).move(1.02, 0, 3.60)


@part('body', CHROME, faces=160, both=True, voxel=0.010, levels=2)
def ramp_arms() -> Shape:
    return rod((1.14, 1.90, 3.74), (1.09, 0.86, 4.55), 0.028).join(rod((1.14, 1.90, 3.74), (1.115, 1.38, 4.145), 0.045))


@part('body', BLACK, faces=260, both=True, voxel=0.012)
def mud_flaps() -> Shape:
    flap = box(0.50, 0.60, 0.03, 0.008).turn(x=-6).move(1.02, 0.66, 3.10)
    return flap.join(box(0.50, 0.60, 0.03, 0.008).move(1.02, 0.66, 0.70))


# ---- Underneath ----------------------------------------------------------------------------------

@part('body', CHROME, faces=420, both=True, voxel=0.012)
def fuel_tank() -> Shape:
    return disc(0.31, -2.62, -1.16, 'z', 0.05).move(0.92, 0.62, 0)


@part('body', BLACK, faces=260, both=True, voxel=0.012, levels=2)
def tank_straps() -> Shape:
    return join_all([disc(0.322, z, z + 0.07, 'z', 0.006).move(0.92, 0.62, 0) for z in (-2.36, -1.50)])


@part('body', PAINTED, faces=260, both=True, voxel=0.012)
def tool_box() -> Shape:
    return box(0.52, 0.52, 1.30, 0.03).move(0.96, 0.66, -0.26).groove(lambda p: np.where(p[:, 0] > 0.9, np.abs(p[:, 2] + 0.26), 1.0), 0.02, 0.02)


@part('body', FORGED, levels=1)
def bed_bolts() -> list[Mesh]:
    return bolts([((side * 1.292, y, z), (side, 0, 0)) for side in (-1, 1) for z in HOOPS for y in (1.32, 1.44)], 0.022)


# ---- Wheels --------------------------------------------------------------------------------------

HALF, RIM, DEEP = 0.155, 0.300, 0.10


@part('wheel', TYRE)
def wheel_tyre() -> list[Mesh]:
    return tyre(HALF, RIM, 38, 3)


@part('wheel', ALLOY, faces=1000, voxel=0.005)
def wheel_dish() -> Shape:
    holes = join_all([disc(0.034, -1, 1, 'x').move(0, np.cos(a) * 0.205, np.sin(a) * 0.205) for a in np.arange(8) * np.pi / 4])
    hub = disc(0.075, -DEEP - 0.05, -0.01, 'x', 0.012)
    return dish(HALF, RIM, DEEP).cut(holes, 0.004).join(hub, 0.01)


@part('wheel', TRIM, faces=90, voxel=0.006, levels=2)
def wheel_cap() -> Shape:
    return disc(0.060, -0.02, 0.006, 'x', 0.01)


@part('wheel', FORGED, levels=1)
def wheel_nuts() -> list[Mesh]:
    return nuts(8, 0.125, -DEEP - 0.028, 0.014)
