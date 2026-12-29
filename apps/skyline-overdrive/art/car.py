"""The crusher: a gang car built to swing sideways into bikes. Steel rams run down both flanks.

It faces -Z. Bodies are drawn as slices along Z, plates as (z, y) from the side and (x, y) from the front.
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from finishes import ALLOY, BLACK, CASE, CHROME, EMBER, FORGED, GAUZE, GLASS, HEADLIGHT, PAINTED, SATIN, SCREEN, TAIL_LIGHT, TRIM, TYRE
from machines import (
    WARPAINT, Axle, Shape, bolts, box, cutout, dish, lamp_glass, lamp_ring, nuts, painted, pipe, rod, slab, spike, stripes, tyre, wheels,
)
from meshing import Mesh
from parts import Model
from shapes import Line, disc, extrude, join_all, loft, solid

__all__ = ['AXLES', 'CAR', 'COLORS', 'SCALE', 'SPOTS', 'STANDS']

# How much bigger than a bike it is, for the photo studio.
SCALE = 2.4
COLORS = painted('#b8321c', '#ffb52e', '#efe2c6')
CAR = Model()
part = CAR.part

AXLES = [Axle(-1.45, 1.00, 0.37, steers=True), Axle(1.42, 1.03, 0.41)]
STANDS = wheels(AXLES)
# The right-hand lamps, and where it smokes once it has taken a beating.
SPOTS = {'head': (0.58, 0.50, -2.42), 'tail': (0.47, 0.78, 2.32), 'hood': (0, 1.05, -1.2)}
FRONT, REAR = [(axle.z, axle.radius) for axle in AXLES]


# ---- Body ----------------------------------------------------------------------------------------

@lru_cache(1)
def hull() -> Shape:
    """Long nose, narrow waist, wide hips. The creases run: middle, bonnet edge, shoulder, waistline, sill, floor."""
    return loft([
        (-2.36, [(0, 0.655), (0.50, 0.650), (0.780, 0.600), (0.800, 0.500), (0.770, 0.330), (0.66, 0.240), (0, 0.230)]),
        (-2.20, [(0, 0.725), (0.58, 0.715), (0.880, 0.660), (0.905, 0.540), (0.880, 0.330), (0.76, 0.200), (0, 0.190)]),
        (-1.85, [(0, 0.785), (0.62, 0.772), (0.935, 0.745), (0.965, 0.600), (0.930, 0.350), (0.84, 0.180), (0, 0.170)]),
        (-1.45, [(0, 0.820), (0.64, 0.805), (0.945, 0.800), (0.985, 0.640), (0.945, 0.370), (0.86, 0.170), (0, 0.170)]),
        (-0.95, [(0, 0.850), (0.65, 0.832), (0.900, 0.790), (0.935, 0.640), (0.905, 0.380), (0.86, 0.170), (0, 0.170)]),
        (-0.45, [(0, 0.875), (0.67, 0.855), (0.865, 0.795), (0.900, 0.655), (0.880, 0.390), (0.86, 0.170), (0, 0.170)]),
        (0.35, [(0, 0.885), (0.69, 0.870), (0.870, 0.820), (0.905, 0.675), (0.885, 0.400), (0.86, 0.170), (0, 0.170)]),
        (0.90, [(0, 0.905), (0.71, 0.895), (0.930, 0.870), (0.965, 0.700), (0.925, 0.410), (0.86, 0.175), (0, 0.175)]),
        (1.42, [(0, 0.935), (0.72, 0.930), (0.965, 0.915), (1.005, 0.730), (0.960, 0.430), (0.86, 0.190), (0, 0.190)]),
        (1.95, [(0, 0.955), (0.71, 0.952), (0.935, 0.920), (0.970, 0.740), (0.925, 0.450), (0.82, 0.240), (0, 0.240)]),
        (2.33, [(0, 0.950), (0.69, 0.948), (0.870, 0.895), (0.900, 0.740), (0.850, 0.480), (0.74, 0.330), (0, 0.330)]),
    ], corner=(0.08, 0.045, 0.03, 0.03, 0.05, 0.05, 0.05), bulge=(0.012, 0.022, 0.012, -0.022, 0.004, 0.0), ends=(0.03, 0.02), step=0.012)


def wells(grow: float = 0.0) -> Shape:
    """The holes the wheels turn in."""
    holes = [disc(y + 0.055 + grow, 0.60 - grow, 1.3, 'x').move(0, y, z) for z, y in (FRONT, REAR)]
    return join_all(holes).mirrored()


def mouth() -> np.ndarray:
    return cutout([(-0.60, 0.590, 0.03), (0.60, 0.590, 0.03), (0.68, 0.500, 0.03), (0.60, 0.330, 0.04), (-0.60, 0.330, 0.04), (-0.68, 0.500, 0.03)])


def tail_recess() -> np.ndarray:
    return cutout([(-0.80, 0.860, 0.03), (0.80, 0.860, 0.03), (0.77, 0.700, 0.03), (-0.77, 0.700, 0.03)])


@part('body', PAINTED, faces=4200, voxel=0.008, lining=(BLACK, lambda: wells(0.006).join(extrude(mouth(), -3, -2.0, 'z').grow(0.004)).join(extrude(tail_recess(), 2.0, 3, 'z').grow(0.004))))
def shell() -> Shape:
    body = hull()
    # Seams around the bonnet, the doors and the boot.
    bonnet = lambda p: np.maximum(np.abs(p[:, 0]) - 0.615 - 0.03 * (p[:, 2] + 1.4), np.abs(p[:, 2] + 1.36) - 0.80)
    body = body.groove(lambda p: np.where(p[:, 1] > 0.74, bonnet(p), 1.0), 0.012, 0.014)
    door = Line((0.10, -0.52), (0.60, -0.47), (0.95, -0.42)), Line((0.10, 0.70), (0.60, 0.76), (0.95, 0.70))
    sides = lambda p: np.where((p[:, 1] < 0.86) & (p[:, 1] > 0.24), np.minimum(np.abs(p[:, 2] - door[0](p[:, 1])), np.abs(p[:, 2] - door[1](p[:, 1]))), 1.0)
    body = body.groove(sides, 0.012, 0.014)
    body = body.groove(lambda p: np.where((p[:, 1] > 0.90) & (np.abs(p[:, 0]) < 0.74), p[:, 2] - 1.78, 1.0), 0.012, 0.014)
    # A scoop behind each door feeds the back brakes.
    gill = slab([(0.86, 0.720, 0.03), (1.02, 0.760, 0.03), (0.98, 0.560, 0.03), (0.84, 0.560, 0.03)], 0.90, 1.2).mirrored()
    body = body.cut(gill.shift(lambda p: np.zeros(len(p)), 0), 0.006)
    body = body.cut(wells(), 0.006)
    body = body.cut(extrude(mouth(), -3, -2.24, 'z'), 0.008)
    return body.cut(extrude(tail_recess(), 2.29, 3, 'z'), 0.006)


@part('body', BLACK, faces=900, both=True, voxel=0.007)
def flares() -> Shape:
    """Bolted-on wheel arches."""
    rings = []
    for (z, y), wide in ((FRONT, 0.985), (REAR, 1.005)):
        ring = disc(y + 0.112, 0.80, wide + 0.035, 'x', 0.02).cut(disc(y + 0.058, 0.5, 1.3, 'x'), 0.006).move(0, y, z)
        rings.append(ring.clip(box(1, 0.60, 1.2).move(0.9, y + 0.21, z)))
    return join_all(rings)


@part('body', FORGED, faces=900, levels=1)
def flare_bolts() -> list[Mesh]:
    places = []
    for side in (-1, 1):
        for (z, y), wide in ((FRONT, 1.020), (REAR, 1.040)):
            places += [((side * wide, y + np.sin(a) * (y + 0.085), z + np.cos(a) * (y + 0.085)), (side, 0, 0)) for a in np.radians([8, 40, 72, 108, 140, 172])]
    return bolts(places, 0.013)


# ---- Cabin ---------------------------------------------------------------------------------------

@lru_cache(1)
def bubble() -> Shape:
    return loft([
        (-0.60, [(0, 0.862), (0.56, 0.858), (0.700, 0.840), (0, 0.78)]),
        (-0.20, [(0, 1.060), (0.55, 1.045), (0.735, 0.860), (0, 0.78)]),
        (0.10, [(0, 1.178), (0.54, 1.160), (0.750, 0.868), (0, 0.78)]),
        (0.45, [(0, 1.220), (0.54, 1.200), (0.758, 0.874), (0, 0.78)]),
        (0.90, [(0, 1.198), (0.53, 1.176), (0.758, 0.888), (0, 0.78)]),
        (1.35, [(0, 1.110), (0.51, 1.090), (0.740, 0.905), (0, 0.78)]),
        (1.86, [(0, 0.965), (0.47, 0.955), (0.680, 0.920), (0, 0.78)]),
    ], corner=(0.10, 0.055, 0.03, 0.02), bulge=(0.012, 0.020, 0), ends=(0.01, 0.01), step=0.012)


def side_window() -> np.ndarray:
    return cutout([(-0.33, 0.915, 0.03), (0.00, 1.095, 0.05), (0.30, 1.140, 0.10), (0.78, 1.140, 0.10), (1.10, 1.075, 0.04), (1.18, 0.950, 0.03)])


@part('body', GLASS, faces=420, voxel=0.010)
def windows() -> Shape:
    return bubble().within((-1, 0.84, -1), (1, 2, 2))


@part('body', PAINTED, faces=2200, voxel=0.007)
def roof() -> Shape:
    skin = bubble().grow(0.014).hollow(0.024)
    skin = skin.cut(extrude(side_window(), -1.2, 1.2), 0.006)
    skin = skin.cut(slab([(-0.60, 0.885, 0.04), (0.60, 0.885, 0.04), (0.45, 1.115, 0.05), (-0.45, 1.115, 0.05)], -1.0, -0.02, 'z', 0), 0.006)
    skin = skin.cut(slab([(-0.42, 1.00, 0.04), (0.42, 1.00, 0.04), (0.50, 1.72, 0.04), (-0.50, 1.72, 0.04)], 0.92, 1.4, 'y', 0), 0.006)
    return skin.within((-1, 0.86, -1), (1, 2, 2))


@part('body', BLACK, faces=900, voxel=0.006)
def louvres() -> Shape:
    """Slats over the back window."""
    line = Line((0.95, 1.186), (1.35, 1.108), (1.80, 0.985))
    slats = [box(1.02 - abs(i - 2.5) * 0.02, 0.012, 0.115, 0.005).turn(x=-4).move(0, float(line(np.array([z]))[0]) + 0.042, z) for i, z in enumerate(np.linspace(1.02, 1.68, 6))]
    rails = [box(0.022, 0.045, 0.80, 0.006).turn(x=16.5).move(x, 1.105, 1.35) for x in (-0.46, 0.46)]
    return join_all([*slats, *rails])


@part('body', ALLOY, faces=620, both=True, voxel=0.006)
def shutters() -> Shape:
    """Armour over the side windows, with two slits to look through."""
    plate = bubble().grow(0.034).hollow(0.014).clip(slab([(-0.27, 0.905, 0.02), (0.02, 1.070, 0.03), (0.30, 1.115, 0.08), (0.78, 1.115, 0.08), (1.06, 1.055, 0.03), (1.12, 0.925, 0.02)], 0.2, 1.2), 0.003)
    for low, start, end in ((0.965, -0.08, 0.98), (1.035, 0.08, 0.92)):
        plate = plate.cut(slab([(start, low, 0.01), (start + 0.03, low + 0.032, 0.01), (end - 0.03, low + 0.032, 0.01), (end, low, 0.01)], 0.2, 1.2), 0.003)
    return plate


@part('body', BLACK, faces=420, voxel=0.006, levels=2)
def lamp_bar() -> Shape:
    beam = box(1.06, 0.055, 0.085, 0.015).move(0, 1.252, 0.20)
    feet = box(0.045, 0.12, 0.07, 0.008).move(0.42, 1.205, 0.20).mirrored()
    return join_all([beam, feet, *[lamp_ring(0.076, (x, 1.272, 0.125), 0.08) for x in (-0.39, -0.13, 0.13, 0.39)]])


@part('body', HEADLIGHT, faces=240, voxel=0.007, levels=3)
def roof_lamps() -> Shape:
    return join_all([lamp_glass(0.076, (x, 1.272, 0.125), 0.08) for x in (-0.39, -0.13, 0.13, 0.39)])


@part('body', TAIL_LIGHT, faces=80, voxel=0.007)
def roof_warning() -> Shape:
    """Faces backwards, so whoever is behind sees it flash."""
    return box(0.96, 0.030, 0.02, 0.006).move(0, 1.256, 0.242)


# ---- Engine --------------------------------------------------------------------------------------

@part('body', CASE, faces=1500, voxel=0.006)
def blower() -> Shape:
    """The part of the engine that never fitted under the bonnet."""
    case = box(0.40, 0.17, 0.56, 0.03).move(0, 0.925, -1.20)
    ribs = [box(0.418, 0.150, 0.016, 0.005).move(0, 0.925, -1.20 + i * 0.066) for i in range(-3, 4)]
    neck = box(0.30, 0.10, 0.40, 0.02).move(0, 1.03, -1.21)
    pulley = disc(0.085, -1.53, -1.49, 'z', 0.008).join(disc(0.035, -1.55, -1.45, 'z', 0.004)).move(0, 0.92, 0)
    return join_all([case, *ribs, neck, pulley], 0.004)


@part('body', TRIM, faces=900, voxel=0.006, lining=(BLACK, lambda: throats(0.004)))
def scoop() -> Shape:
    body = loft([
        (-1.50, [(0, 1.215), (0.185, 1.210), (0.225, 1.150), (0.215, 1.075), (0, 1.070)]),
        (-1.30, [(0, 1.240), (0.190, 1.234), (0.232, 1.160), (0.215, 1.065), (0, 1.060)]),
        (-0.95, [(0, 1.190), (0.165, 1.184), (0.200, 1.130), (0.190, 1.060), (0, 1.055)]),
    ], corner=(0.03, 0.03, 0.03, 0.02, 0.02), bulge=(0.004, 0.004, 0, 0), ends=(0.012, 0.03), step=0.01)
    return body.shift(lambda p: (p[:, 1] - 1.14) * -0.35, 2).cut(throats(), 0.004)


def throats(grow: float = 0.0) -> Shape:
    return join_all([disc(0.052 + grow, -1.7, -1.34, 'z').move(x, 1.145, 0) for x in (-0.128, 0, 0.128)])


@part('body', EMBER, faces=90, voxel=0.007, levels=2)
def throat_glow() -> Shape:
    return join_all([disc(0.050, -1.36, -1.345, 'z').move(x, 1.145, 0) for x in (-0.128, 0, 0.128)])


@part('body', CHROME, faces=1500, both=True, voxel=0.006)
def side_pipes() -> Shape:
    """Three pipes leave the front wing and join into one that runs along the sill."""
    into = [pipe([(0.80, 0.640 - i * 0.035, -0.96 + i * 0.13), (0.945, 0.640 - i * 0.035, -0.94 + i * 0.13), (1.000, 0.585 - i * 0.010, -0.84 + i * 0.13), (0.990, 0.560, -0.62 + i * 0.13)], 0.027) for i in range(3)]
    long = pipe([(0.990, 0.560, -0.60), (0.975, 0.560, 0.0), (0.985, 0.560, 0.62), (1.030, 0.565, 0.86)], [0.030, 0.052, 0.052, 0.046])
    rings = [rod((0.977, 0.560, z), (0.977, 0.560, z + 0.02), 0.058) for z in (-0.30, 0.50)]
    bore = rod((1.012, 0.563, 0.80), (1.06, 0.568, 1.10), 0.036)
    return join_all([*into, long, *rings], 0.012).cut(bore, 0.003)


@part('body', EMBER, faces=40, both=True, voxel=0.007, levels=2)
def pipe_glow() -> Shape:
    return rod((1.016, 0.5635, 0.815), (1.018, 0.5637, 0.823), 0.034)


# ---- Rams ----------------------------------------------------------------------------------------

def ram(grow: float = 0.0) -> Shape:
    """A beam as thick as a kerb, all the way between the wheels."""
    beam = slab([(-0.965, 0.255, 0.02), (-0.915, 0.460, 0.03), (0.860, 0.460, 0.03), (0.905, 0.255, 0.02), (0.800, 0.185, 0.02), (-0.860, 0.185, 0.02)], 0.86, 1.045, 'x', 0.018)
    return beam.grow(grow) if grow else beam


@part('body', SATIN, faces=700, both=True, voxel=0.007)
def rams() -> Shape:
    return ram().cut(slab([(-0.80, 0.405, 0.02), (0.75, 0.405, 0.02), (0.75, 0.245, 0.02), (-0.80, 0.245, 0.02)], 1.030, 1.2), 0.004)


@part('body', TRIM, faces=700, both=True, voxel=0.006)
def ram_stripes() -> Shape:
    panel = slab([(-0.785, 0.392, 0.012), (0.735, 0.392, 0.012), (0.735, 0.258, 0.012), (-0.785, 0.258, 0.012)], 0.98, 1.033)
    return stripes(panel, 2, 1, 0.24, 1.0)


@part('body', FORGED, faces=560, both=True, voxel=0.006, levels=2)
def spikes() -> Shape:
    return join_all([spike(0.095, 0.034).move(1.035, 0.325, z) for z in (-0.62, -0.22, 0.18, 0.58)])


@part('body', FORGED, faces=1300, voxel=0.007)
def bull_bar() -> Shape:
    """What the front of it hits things with."""
    towers = slab([(-2.555, 0.255, 0.03), (-2.590, 0.420, 0.05), (-2.560, 0.640, 0.05), (-2.450, 0.730, 0.03), (-2.330, 0.660, 0.03), (-2.330, 0.255, 0.03)], 0.265, 0.305, 'x', 0.008).mirrored()
    bars = [pipe([(-0.86, y, -2.36), (-0.62, y, -2.50 - reach), (0, y, -2.535 - reach), (0.62, y, -2.50 - reach), (0.86, y, -2.36)], 0.030) for y, reach in ((0.300, 0.0), (0.455, 0.03), (0.610, 0.0))]
    return join_all([towers, *bars], 0.008)


@part('body', GAUZE, faces=80, voxel=0.01)
def grille() -> Shape:
    return extrude(mouth(), -2.262, -2.245, 'z')


@part('body', BLACK, faces=520, both=True, voxel=0.006, levels=2)
def lamp_pods() -> Shape:
    return join_all([lamp_ring(0.080, (x, y, -2.400), 0.17) for x, y in ((0.500, 0.500), (0.650, 0.485))], 0.006)


@part('body', HEADLIGHT, faces=140, both=True, voxel=0.007)
def headlights() -> Shape:
    return join_all([lamp_glass(0.080, (x, y, -2.400), 0.12) for x, y in ((0.500, 0.500), (0.650, 0.485))])


# ---- Back ----------------------------------------------------------------------------------------

@part('body', TAIL_LIGHT, faces=420, voxel=0.006)
def tail_lights() -> Shape:
    """A row of slanted bars across the whole back."""
    bar = [slab([(x - 0.042, 0.735, 0.008), (x + 0.018, 0.735, 0.008), (x + 0.042, 0.825, 0.008), (x - 0.018, 0.825, 0.008)], 2.296, 2.318, 'z', 0.004) for x in np.linspace(0.24, 0.70, 6)]
    return join_all(bar).mirrored()


@part('body', SCREEN, faces=30, voxel=0.01, levels=2)
def plate() -> Shape:
    return box(0.30, 0.080, 0.012, 0.004).move(0, 0.780, 2.302)


@part('body', PAINTED, faces=600, voxel=0.007)
def ducktail() -> Shape:
    """Flicks up from the edge of the boot."""
    side = cutout([(2.02, 0.945, 0.01), (2.24, 0.975, 0.10), (2.44, 1.068, 0.006), (2.448, 1.046, 0.006), (2.33, 0.935, 0.04), (2.20, 0.880, 0.01), (2.02, 0.880, 0.01)])
    plan = cutout([(-0.74, 1.90), (0.74, 1.90), (0.875, 2.24, 0.10), (0.800, 2.50, 0.05), (-0.800, 2.50, 0.05), (-0.875, 2.24, 0.10)])
    return extrude(side, -0.9, 0.9).clip(extrude(plan, 0.8, 1.2, 'y'), 0.02).shift(lambda p: np.square(p[:, 0]) * -0.055, 1)


def twin_stripes(skin: Shape, start: float, end: float) -> Shape:
    """Two hand-painted stripes that follow whatever is under them."""
    bands = extrude(cutout([(0.065, start), (0.065, end), (0.245, end), (0.245, start)]), 0.5, 1.6, 'y').mirrored()
    return skin.grow(0.013).hollow(0.024).clip(bands, 0.002).within((-0.3, 0.5, start - 0.01), (0.3, 1.6, end + 0.01))


@part('body', WARPAINT, faces=420, voxel=0.007)
def bonnet_stripes() -> Shape:
    return twin_stripes(hull(), -2.20, -0.62)


@part('body', WARPAINT, faces=360, voxel=0.007)
def roof_stripes() -> Shape:
    return twin_stripes(bubble().grow(0.014), 0.02, 0.90)


@part('body', WARPAINT, faces=200, voxel=0.007)
def boot_stripes() -> Shape:
    return twin_stripes(hull(), 1.80, 2.06)


@part('body', SATIN, faces=1100, voxel=0.007)
def rear_bumper() -> Shape:
    beam = slab([(-0.84, 0.560, 0.04), (0.84, 0.560, 0.04), (0.80, 0.410, 0.04), (-0.80, 0.410, 0.04)], 2.30, 2.45, 'z', 0.02)
    fins = [slab([(2.05, 0.200, 0.02), (2.44, 0.300, 0.03), (2.44, 0.420, 0.01), (2.05, 0.420, 0.01)], x - 0.012, x + 0.012, 'x', 0.004) for x in (-0.24, 0.0, 0.24)]
    tray = slab([(1.95, 0.200, 0.01), (2.40, 0.300, 0.01), (2.40, 0.330, 0.01), (1.95, 0.240, 0.01)], -0.70, 0.70, 'x', 0.006)
    return join_all([beam, *fins, tray], 0.006)


@part('body', TRIM, faces=360, voxel=0.006)
def bumper_stripes() -> Shape:
    panel = slab([(-0.80, 0.540, 0.02), (0.80, 0.540, 0.02), (0.77, 0.430, 0.02), (-0.77, 0.430, 0.02)], 2.36, 2.449, 'z', 0.004)
    return stripes(panel, 0, 1, 0.24, 1.0)


@part('body', CHROME, faces=600, both=True, voxel=0.006)
def exhausts() -> Shape:
    can = rod((0.47, 0.345, 2.05), (0.47, 0.345, 2.50), 0.085)
    lip = rod((0.47, 0.345, 2.47), (0.47, 0.345, 2.51), 0.094)
    return can.join(lip, 0.004).cut(rod((0.47, 0.345, 2.36), (0.47, 0.345, 2.9), 0.072), 0.004)


@part('body', EMBER, faces=60, both=True, voxel=0.007, levels=2)
def exhaust_glow() -> Shape:
    return disc(0.070, 2.375, 2.385, 'z').move(0.47, 0.345, 0)


@part('body', PAINTED, faces=300, both=True, voxel=0.006, levels=2)
def mirrors() -> Shape:
    cup = slab([(-0.30, 0.955, 0.03), (-0.20, 1.035, 0.04), (-0.13, 1.030, 0.02), (-0.12, 0.945, 0.03)], 0.86, 1.01, 'x', 0.02)
    return cup.join(rod((0.72, 0.915, -0.20), (0.90, 0.985, -0.20), 0.016), 0.012)


# ---- Wheels --------------------------------------------------------------------------------------

HALF, RIM, DEEP = 0.20, 0.335, 0.085


@part('wheel', TYRE)
def wheel_tyre() -> list[Mesh]:
    return tyre(HALF, RIM)


@part('wheel', ALLOY, faces=1900, voxel=0.005)
def wheel_dish() -> Shape:
    holes = join_all([disc(0.030, -1, 1, 'x').move(0, np.cos(a) * 0.235, np.sin(a) * 0.235) for a in np.arange(10) * np.pi / 5])
    return dish(HALF, RIM, DEEP).cut(holes, 0.004)


@part('wheel', TRIM, faces=360, voxel=0.005, levels=2)
def wheel_band() -> Shape:
    return disc(0.150, -DEEP - 0.04, -DEEP + 0.004, 'x', 0.01).cut(disc(0.105, -1, 1, 'x'), 0.004)


@part('wheel', FORGED, levels=1)
def wheel_nuts() -> list[Mesh]:
    return nuts(5, 0.127, -DEEP + 0.004, 0.018)


@part('wheel', FORGED, faces=260, voxel=0.007, levels=2)
def wheel_spike() -> Shape:
    return spike(0.19, 0.055).move(-DEEP - 0.02, 0, 0)
