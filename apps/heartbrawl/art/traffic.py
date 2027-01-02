"""Everyday traffic: a fastback, a delivery van, a lorry and a coach, and the ambulances outside the hospital.

Every vehicle is a piece of its own that stands at the origin and faces -Z. Plates are drawn as (z, y) from the side,
(x, y) from the front and (x, z) from above. Their sizes match `VEHICLE_SHAPES` in `src/sim/traffic.ts`.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Sequence

import numpy as np

from finishes import ALLOY, BLACK, FORGED, GLASS, HEADLIGHT, HEAT, LAMP, PAINTED, SATIN, SCREEN, TAIL, TAIL_LIGHT, TRIM, TYRE, Finish
from machines import WARPAINT, Axle, Shape, blocks, box, cutout, lathe, painted, pipe, piping, rod, slab, tyre, wheels
from meshing import Mesh, facing_out, merge
from parts import Model
from shapes import ball, disc, extrude, flat_to, join_all, loft

__all__ = ['APART', 'COLORS', 'SCALE', 'TRAFFIC']

SCALE = 3.4
# Every piece is a whole vehicle, so none of them can throw shade on another.
APART = True
COLORS = painted('#8d959c', '#ff6a55', '#2fb4b0')
TRAFFIC = Model()
part = TRAFFIC.part

# Lamps that only glow a little, and the ones on the roof of an ambulance.
SOFT_RED = Finish(TAIL, 0.3, 0, 1.6)
SIDE_LAMP = Finish(HEAT, 0.3, 0, 2.2)
BEACON = Finish(HEAT, 0.3, 0, 6)
CABIN_LIGHT = Finish(LAMP, 0.4, 0, 3)
CLEAN = Finish(LAMP, 0.5, 0, 0.25)


def rounded(side: Sequence, front: Sequence, above: Sequence, edges: tuple[float, float] = (0.09, 0.07)) -> Shape:
    """A body cut from three drawings: from the side, from the front, and from above."""
    z, y, x = (cutout(drawing) for drawing in (side, front, above))
    wide, long, high = float(np.abs(y[:, 0]).max()) + 0.1, float(np.abs(z[:, 0]).max()) + 0.1, float(z[:, 1].max()) + 0.1
    return extrude(z, -wide, wide).clip(extrude(y, -long, long, 'z'), edges[0]).clip(extrude(x, 0, high, 'y'), edges[1])


def arches(axles: Sequence[Axle], grow: float = 0.0, room: float = 0.055) -> Shape:
    """The holes the wheels turn in."""
    return join_all([disc(axle.radius + room + grow, axle.outside - 0.36 - grow, 2, 'x').move(0, axle.radius, axle.z) for axle in axles]).mirrored()


def running_gear(axles: Sequence[Axle], half: float, rim: float) -> list[list[Mesh]]:
    """Tyres, then the smooth covers inside them. Traffic goes by too fast for anyone to see spokes, or to miss them."""
    stands = wheels(axles)['wheel']
    cover = [(0.002, -0.012), (rim * 0.16, -0.012), (rim * 0.22, -0.030), (rim * 0.62, -0.062), (rim * 0.86, -0.030), (rim * 0.93, -0.008)]
    lip = [(rim * 0.93, -0.008), (rim * 0.97, 0.002), (rim + 0.012, 0.002)]
    rubber = [tyre(half, rim, sides, 0)[0] for sides in (30, 18, 10)]
    metal = [lathe(sides, cover[skip:], lip) for sides, skip in ((24, 0), (14, 0), (8, 4))]
    return [[merge([stand.put(mesh) for stand in stands]) for mesh in levels] for levels in (rubber, metal)]


def seams(shape: Shape, *lines: tuple, width: float = 0.012, deep: float = 0.014) -> Shape:
    """Gaps around doors and flaps. Each one is a drawing seen across an axis, and the part of the body it belongs to."""
    for points, across, only in lines:
        drawing = flat_to(cutout(points), across)
        shape = shape.groove(lambda p, drawing=drawing, only=only: np.where(only(p), drawing(p), 1.0), width, deep)
    return shape


def heart(size: float, x: float = 0.0, y: float = 0.0) -> np.ndarray:
    """The outline of a heart, `size` metres from side to side."""
    t = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    flat = np.stack([16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)], 1)
    return (flat * size / 32 + np.array([x, y])).astype(np.float32)


# ---- Fastback ------------------------------------------------------------------------------------

COUPE_AXLES = [Axle(-1.38, 0.925, 0.335), Axle(1.40, 0.935, 0.340)]
COUPE_TYRES, COUPE_COVERS = running_gear(COUPE_AXLES, 0.125, 0.345)


@lru_cache(1)
def coupe_hull() -> Shape:
    """Soft shoulders over the wheels, and a waist between them."""
    return loft([
        (-2.25, [(0, 0.585), (0.44, 0.580), (0.690, 0.540), (0.735, 0.450), (0.720, 0.330), (0.62, 0.215), (0, 0.205)]),
        (-2.08, [(0, 0.675), (0.52, 0.668), (0.820, 0.620), (0.868, 0.500), (0.850, 0.340), (0.75, 0.185), (0, 0.175)]),
        (-1.72, [(0, 0.752), (0.57, 0.752), (0.880, 0.748), (0.922, 0.580), (0.900, 0.360), (0.82, 0.175), (0, 0.170)]),
        (-1.38, [(0, 0.788), (0.60, 0.792), (0.905, 0.806), (0.945, 0.630), (0.915, 0.380), (0.84, 0.175), (0, 0.170)]),
        (-0.90, [(0, 0.826), (0.62, 0.822), (0.876, 0.800), (0.920, 0.635), (0.898, 0.400), (0.86, 0.175), (0, 0.170)]),
        (0.05, [(0, 0.860), (0.64, 0.852), (0.862, 0.810), (0.910, 0.650), (0.890, 0.405), (0.86, 0.175), (0, 0.170)]),
        (0.90, [(0, 0.892), (0.66, 0.886), (0.884, 0.838), (0.930, 0.675), (0.905, 0.415), (0.86, 0.180), (0, 0.175)]),
        (1.40, [(0, 0.922), (0.66, 0.918), (0.912, 0.880), (0.952, 0.700), (0.922, 0.430), (0.86, 0.200), (0, 0.195)]),
        (1.92, [(0, 0.945), (0.62, 0.942), (0.868, 0.886), (0.908, 0.715), (0.884, 0.460), (0.78, 0.270), (0, 0.265)]),
        (2.25, [(0, 0.930), (0.56, 0.926), (0.765, 0.858), (0.805, 0.715), (0.785, 0.510), (0.68, 0.365), (0, 0.360)]),
    ], corner=(0.10, 0.07, 0.04, 0.06, 0.06, 0.05, 0.05), bulge=(0.010, 0.018, 0.010, -0.018, 0.004, 0.0), ends=(0.05, 0.035), step=0.012)


@lru_cache(1)
def coupe_bubble() -> Shape:
    return loft([
        (-1.02, [(0, 0.815), (0.52, 0.810), (0.700, 0.795), (0, 0.72)]),
        (-0.50, [(0, 1.060), (0.53, 1.042), (0.752, 0.828), (0, 0.72)]),
        (-0.05, [(0, 1.232), (0.53, 1.208), (0.775, 0.846), (0, 0.72)]),
        (0.42, [(0, 1.300), (0.53, 1.276), (0.780, 0.862), (0, 0.72)]),
        (0.95, [(0, 1.268), (0.52, 1.242), (0.770, 0.878), (0, 0.72)]),
        (1.45, [(0, 1.130), (0.49, 1.108), (0.735, 0.900), (0, 0.72)]),
        (2.02, [(0, 0.950), (0.44, 0.944), (0.620, 0.910), (0, 0.72)]),
    ], corner=(0.12, 0.075, 0.03, 0.02), bulge=(0.014, 0.022, 0), ends=(0.01, 0.01), step=0.012)


def coupe_tail() -> np.ndarray:
    return cutout([(-0.74, 0.845, 0.03), (0.74, 0.845, 0.03), (0.70, 0.735, 0.03), (-0.70, 0.735, 0.03)])


def coupe_mouth() -> np.ndarray:
    return cutout([(-0.56, 0.405, 0.04), (0.56, 0.405, 0.04), (0.48, 0.265, 0.04), (-0.48, 0.265, 0.04)])


@part('coupe', PAINTED, faces=5000, voxel=0.008, lining=(BLACK, lambda: join_all([
    arches(COUPE_AXLES, 0.006), extrude(coupe_mouth(), -3, -2.0, 'z').grow(0.004), extrude(coupe_tail(), 2.0, 3, 'z').grow(0.004)])))
def coupe_shell() -> Shape:
    flank, lid = (lambda p: (p[:, 1] < 0.87) & (np.abs(p[:, 0]) > 0.7)), (lambda p: p[:, 1] > 0.70)
    door = [(-0.72, 0.255, 0.05), (-0.78, 0.700, 0.05), (-0.66, 0.95), (0.62, 0.95), (0.74, 0.640, 0.10), (0.60, 0.255, 0.08)]
    body = seams(coupe_hull(), (door, 'x', flank), ([(-0.80, -0.80), (0.80, -0.80), (0.60, -2.06, 0.20), (-0.60, -2.06, 0.20)], 'y', lid), ([(-0.66, 1.72), (0.66, 1.72), (0.62, 2.60), (-0.62, 2.60)], 'y', lid))
    return body.cut(arches(COUPE_AXLES), 0.012).cut(extrude(coupe_mouth(), -3, -2.14, 'z'), 0.010).cut(extrude(coupe_tail(), 2.205, 3, 'z'), 0.008)


@part('coupe', GLASS, faces=800, voxel=0.010)
def coupe_windows() -> Shape:
    return coupe_bubble().within((-1, 0.80, -1.1), (1, 2, 2.1))


@part('coupe', PAINTED, faces=2000, voxel=0.007)
def coupe_roof() -> Shape:
    skin = coupe_bubble().grow(0.013).hollow(0.024)
    side = cutout([(-0.62, 0.895, 0.03), (-0.10, 1.130, 0.10), (0.30, 1.196, 0.16), (0.82, 1.180, 0.14), (1.34, 1.030, 0.03), (1.30, 0.930, 0.02)])
    skin = skin.cut(extrude(side, -1.2, 1.2), 0.006)
    skin = skin.cut(slab([(-0.66, 0.845, 0.04), (0.66, 0.845, 0.04), (0.48, 1.185, 0.06), (-0.48, 1.185, 0.06)], -1.2, 0.0, 'z', 0), 0.006)
    skin = skin.cut(slab([(-0.46, 0.98, 0.06), (0.46, 0.98, 0.06), (0.54, 1.93, 0.05), (-0.54, 1.93, 0.05)], 0.9, 1.4, 'y', 0), 0.006)
    return skin.within((-1, 0.85, -1.1), (1, 2, 2.0))


@part('coupe', TAIL_LIGHT, faces=260, voxel=0.008)
def coupe_tail_bar() -> Shape:
    """One thin line of light from side to side, with a hook at both ends."""
    line = slab([(-0.68, 0.812, 0.006), (0.68, 0.812, 0.006), (0.68, 0.786, 0.006), (-0.68, 0.786, 0.006)], 2.17, 2.222, 'z', 0.004)
    hook = slab([(0.56, 0.812, 0.006), (0.688, 0.812, 0.006), (0.668, 0.748, 0.010), (0.56, 0.748, 0.010)], 2.17, 2.224, 'z', 0.004)
    return line.join(hook.mirrored())


@part('coupe', HEADLIGHT, faces=200, both=True, voxel=0.007)
def coupe_eyes() -> Shape:
    brow = slab([(0.400, 0.575, 0.008), (0.730, 0.548, 0.010), (0.760, 0.490, 0.010), (0.715, 0.500, 0.008), (0.695, 0.526, 0.008), (0.400, 0.552, 0.008)], -2.6, -1.6, 'z', 0)
    return coupe_hull().grow(0.004).clip(brow, 0.003).within((0.3, 0.4, -2.3), (0.9, 0.7, -1.95))


@part('coupe', BLACK, faces=700, voxel=0.009)
def coupe_trims() -> Shape:
    """The splitter, the sills and the diffuser with its fins."""
    splitter = coupe_hull().grow(0.018).clip(box(3, 0.075, 1.2).move(0, 0.205, -1.95), 0.01)
    sill = slab([(-0.96, 0.165, 0.02), (-0.96, 0.250, 0.03), (0.98, 0.262, 0.03), (0.98, 0.170, 0.02)], 0.70, 0.893, 'x', 0.02).mirrored()
    valance = coupe_hull().grow(0.014).clip(slab([(-0.66, 0.505, 0.05), (0.66, 0.505, 0.05), (0.80, 0.30, 0.05), (-0.80, 0.30, 0.05)], 1.9, 2.5, 'z', 0), 0.012)
    fins = [slab([(1.85, 0.215, 0.02), (2.235, 0.285, 0.03), (2.235, 0.400, 0.01), (1.85, 0.400, 0.01)], x - 0.010, x + 0.010, 'x', 0.004) for x in (-0.36, -0.12, 0.12, 0.36)]
    return join_all([splitter, sill, valance, *fins], 0.006)


@part('coupe', SOFT_RED, faces=60, both=True, voxel=0.008, levels=2)
def coupe_reflectors() -> Shape:
    return slab([(0.54, 0.452, 0.005), (0.70, 0.452, 0.005), (0.69, 0.428, 0.005), (0.54, 0.428, 0.005)], 2.18, 2.262, 'z', 0.004)


@part('coupe', SCREEN, faces=30, voxel=0.01, levels=2)
def coupe_plate() -> Shape:
    return box(0.42, 0.095, 0.012, 0.004).turn(x=-6).move(0, 0.610, 2.252)


@part('coupe', PAINTED, faces=300, both=True, voxel=0.007, levels=2)
def coupe_mirrors() -> Shape:
    return ball(0.088, 0.056, 0.062).move(0.900, 0.930, -0.440).clip(box(1, 1, 1).move(0.9, 0.93, 0.082), 0.01).join(rod((0.74, 0.858, -0.42), (0.88, 0.905, -0.43), 0.018), 0.02)


@part('coupe', TYRE)
def coupe_tyres() -> list[Mesh]:
    return COUPE_TYRES


@part('coupe', ALLOY)
def coupe_covers() -> list[Mesh]:
    return COUPE_COVERS


# ---- Van -----------------------------------------------------------------------------------------

VAN_AXLES = [Axle(-1.68, 1.00, 0.365), Axle(1.62, 1.00, 0.365)]
VAN_TYRES, VAN_COVERS = running_gear(VAN_AXLES, 0.125, 0.315)


@lru_cache(1)
def van_block() -> Shape:
    return rounded(
        [(-2.52, 0.34, 0.05), (-2.61, 0.62, 0.10), (-2.55, 0.94, 0.12), (-2.10, 1.18, 0.40), (-1.66, 1.30, 0.30), (-1.02, 2.06, 0.40), (-0.55, 2.19, 0.60), (2.44, 2.19, 0.14), (2.60, 1.30, 0.80), (2.60, 0.34, 0.05)],
        [(-0.98, 0.30, 0.05), (0.98, 0.30, 0.05), (1.02, 1.00, 0.60), (0.91, 2.20, 0.22), (-0.91, 2.20, 0.22), (-1.02, 1.00, 0.60)],
        [(-1.02, 2.61, 0.08), (1.02, 2.61, 0.08), (1.02, -1.70, 0.90), (0.84, -2.62, 0.28), (-0.84, -2.62, 0.28), (-1.02, -1.70, 0.90)],
    )


def van_openings() -> Shape:
    screen = slab([(-0.88, 1.27, 0.06), (0.88, 1.27, 0.06), (0.76, 2.03, 0.10), (-0.76, 2.03, 0.10)], -3, -0.72, 'z', 0)
    doors = slab([(-1.60, 1.36, 0.05), (-1.03, 1.99, 0.10), (-0.42, 2.02, 0.07), (-0.42, 1.31, 0.05)], 0.7, 1.3, 'x', 0).mirrored()
    back = slab([(0.09, 1.38, 0.05), (0.76, 1.38, 0.05), (0.70, 1.98, 0.07), (0.09, 1.98, 0.05)], 2.3, 2.9, 'z', 0).mirrored()
    return join_all([screen, doors, back])


@part('van', PAINTED, faces=2600, voxel=0.011, lining=(BLACK, lambda: van_openings().join(arches(VAN_AXLES)).grow(0.006)))
def van_shell() -> Shape:
    flank, back = (lambda p: np.abs(p[:, 0]) > 0.75), (lambda p: p[:, 2] > 2.4)
    body = seams(
        van_block(),
        ([(-1.62, 0.44, 0.05), (-1.72, 1.24, 0.06), (-1.06, 2.07, 0.12), (-0.32, 2.08, 0.05), (-0.32, 0.44, 0.05)], 'x', flank),
        ([(-0.26, 0.44, 0.05), (-0.26, 2.06, 0.05), (1.02, 2.06, 0.05), (1.02, 0.44, 0.05)], 'x', lambda p: p[:, 0] > 0.75),
        ([(-0.86, 0.60, 0.04), (0.86, 0.60, 0.04), (0.78, 2.07, 0.08), (-0.78, 2.07, 0.08)], 'z', back), ([(0, 0.60), (0.4, 0.60), (0.4, 2.07), (0, 2.07)], 'z', lambda p: back(p) & (np.abs(p[:, 0]) < 0.06) & (p[:, 1] > 0.6) & (p[:, 1] < 2.07)),
        width=0.016, deep=0.018)
    # Panels pressed into the sides, so that they do not rattle.
    for start, end in ((-0.10, 0.88), (1.16, 2.38)):
        body = body.cut(slab([(start, 1.22, 0.08), (start, 1.98, 0.08), (end, 1.98, 0.08), (end, 1.22, 0.08)], 0.5, 1.3).mirrored().cut(van_block().grow(-0.013)), 0.008)
    return body.cut(arches(VAN_AXLES), 0.016).cut(van_openings(), 0.012)


@part('van', GLASS, faces=420, voxel=0.013)
def van_glass() -> Shape:
    return van_block().grow(-0.030).within((-1.1, 1.22, -2.4), (1.1, 2.08, 2.7))


@part('van', BLACK, faces=1300, voxel=0.011)
def van_trims() -> Shape:
    """Bumpers and rubbing strips in bare plastic, and the rail of the sliding door."""
    skin = van_block().grow(0.020)
    front = skin.clip(box(3, 0.36, 0.72).move(0, 0.50, -2.44), 0.03).cut(slab([(-0.50, 0.60, 0.03), (0.50, 0.60, 0.03), (0.44, 0.42, 0.03), (-0.44, 0.42, 0.03)], -3, -2.52, 'z', 0), 0.01)
    back = skin.grow(0.028).clip(box(3, 0.24, 0.42).move(0, 0.45, 2.52), 0.03)
    strips = [skin.clip(box(0.4, 0.10, end - start, 0).move(1.0, 0.63, (start + end) / 2), 0.012) for start, end in ((-1.14, 1.08), (2.08, 2.40))]
    rail = skin.clip(box(0.4, 0.030, 1.18).move(1.0, 1.16, 1.68), 0.004)
    step = box(0.20, 0.05, 1.10, 0.015).move(0.93, 0.30, -0.98)
    return join_all([front, back, *[strip.mirrored() for strip in strips], rail, step.mirrored()])


@part('van', BLACK, faces=360, both=True, voxel=0.009, levels=2)
def van_mirrors() -> Shape:
    return box(0.15, 0.27, 0.10, 0.035).turn(y=8).move(1.13, 1.50, -1.36).join(rod((0.96, 1.42, -1.33), (1.10, 1.45, -1.35), 0.028), 0.02)


@part('van', TAIL_LIGHT, faces=140, both=True, voxel=0.009)
def van_tail_lights() -> Shape:
    return van_block().grow(0.008).clip(slab([(0.885, 0.92, 0.02), (1.10, 0.92, 0.02), (1.06, 1.62, 0.03), (0.885, 1.62, 0.03)], 2.50, 2.8, 'z', 0), 0.006).within((0.8, 0.8, 2.45), (1.2, 1.8, 2.7))


@part('van', HEADLIGHT, faces=140, both=True, voxel=0.009)
def van_headlights() -> Shape:
    return van_block().grow(0.004).clip(slab([(0.60, 0.72, 0.02), (1.02, 0.80, 0.03), (1.02, 1.00, 0.04), (0.70, 0.90, 0.03)], -3, -2.14, 'z', 0), 0.004).within((0.5, 0.6, -2.7), (1.1, 1.1, -2.1))


@part('van', SATIN, faces=260, voxel=0.011, levels=2)
def van_roof_ribs() -> Shape:
    return join_all([box(0.050, 0.030, 2.70, 0.012).move(x, 2.192, 0.98) for x in (-0.54, -0.18, 0.18, 0.54)])


@part('van', FORGED, faces=240, voxel=0.007, levels=2)
def van_fittings() -> Shape:
    """Hinges and handles on the back doors."""
    hinges = [box(0.10, 0.035, 0.050, 0.008).move(0.885, y, z) for y, z in ((0.76, 2.592), (1.80, 2.505))]
    return join_all(hinges).mirrored().join(box(0.045, 0.24, 0.045, 0.012).move(-0.080, 1.08, 2.616))


@part('van', SCREEN, faces=30, voxel=0.01, levels=2)
def van_plate() -> Shape:
    return box(0.42, 0.095, 0.014, 0.004).move(0.42, 0.84, 2.606)


@part('van', TYRE)
def van_tyres() -> list[Mesh]:
    return VAN_TYRES


@part('van', ALLOY)
def van_covers() -> list[Mesh]:
    return VAN_COVERS


# ---- Lorry ---------------------------------------------------------------------------------------

TRUCK_AXLES = [Axle(-5.12, 1.235, 0.50), Axle(-3.02, 1.235, 0.50), Axle(3.52, 1.235, 0.50), Axle(4.72, 1.235, 0.50)]
TRUCK_TYRES, TRUCK_COVERS = running_gear(TRUCK_AXLES, 0.17, 0.335)


@lru_cache(1)
def truck_cab_block() -> Shape:
    return rounded(
        [(-6.10, 0.50, 0.08), (-6.20, 1.10, 0.30), (-6.14, 1.86, 0.40), (-5.86, 2.96, 0.40), (-5.30, 3.50, 0.70), (-4.10, 3.66, 0.30), (-3.94, 3.40, 0.10), (-3.94, 0.60, 0.05)],
        [(-1.20, 0.45, 0.08), (1.20, 0.45, 0.08), (1.24, 1.60, 0.80), (1.10, 3.70, 0.34), (-1.10, 3.70, 0.34), (-1.24, 1.60, 0.80)],
        [(-1.25, -3.9), (1.25, -3.9), (1.25, -5.70, 0.50), (0.92, -6.21, 0.34), (-0.92, -6.21, 0.34), (-1.25, -5.70, 0.50)],
        edges=(0.14, 0.10))


def truck_openings() -> Shape:
    screen = slab([(-1.06, 1.94, 0.10), (1.06, 1.94, 0.10), (0.96, 2.84, 0.14), (-0.96, 2.84, 0.14)], -7, -5.40, 'z', 0)
    doors = slab([(-5.82, 1.84, 0.06), (-5.62, 2.74, 0.12), (-4.62, 2.76, 0.10), (-4.62, 1.80, 0.06)], 0.8, 1.5, 'x', 0).mirrored()
    return screen.join(doors)


@part('truck', WARPAINT, faces=2600, voxel=0.015, lining=(BLACK, lambda: truck_openings().join(truck_mouth()).join(arches(TRUCK_AXLES[:1])).grow(0.008)))
def truck_cab() -> Shape:
    door = [(-5.90, 0.86, 0.06), (-5.92, 1.80, 0.06), (-5.68, 2.84, 0.14), (-4.52, 2.86, 0.08), (-4.52, 0.86, 0.06)]
    body = seams(truck_cab_block(), (door, 'x', lambda p: np.abs(p[:, 0]) > 0.95), width=0.020, deep=0.024)
    return body.cut(arches(TRUCK_AXLES[:1]), 0.03).cut(truck_openings(), 0.016).cut(truck_mouth(), 0.014)


def truck_mouth() -> Shape:
    return slab([(-0.84, 0.82, 0.08), (0.84, 0.82, 0.08), (0.76, 1.60, 0.10), (-0.76, 1.60, 0.10)], -7, -6.08, 'z', 0)


@part('truck', GLASS, faces=360, voxel=0.018)
def truck_glass() -> Shape:
    return truck_cab_block().grow(-0.040).within((-1.3, 1.74, -6.3), (1.3, 2.90, -4.5))


@part('truck', ALLOY, faces=420, voxel=0.014, levels=2)
def truck_grille() -> Shape:
    return join_all([box(1.60 - i * 0.03, 0.070, 0.05, 0.02).turn(x=20).move(0, 0.94 + i * 0.140, -6.12 + abs(i - 2) * 0.006) for i in range(5)])


@part('truck', SATIN, faces=1100, voxel=0.015)
def truck_front() -> Shape:
    """Bumper, sun visor, steps and mirrors."""
    bumper = truck_cab_block().grow(0.030).clip(box(3, 0.36, 0.9).move(0, 0.56, -5.95), 0.03)
    visor = slab([(-6.08, 2.78, 0.02), (-5.62, 3.10, 0.05), (-5.60, 3.18, 0.03), (-6.12, 2.86, 0.02)], -1.02, 1.02, 'x', 0.02)
    steps = join_all([box(0.10, 0.06, 0.60, 0.02).move(1.20, y, -4.32) for y in (0.60, 0.94)]).mirrored()
    mirror = join_all([box(0.14, 0.52, 0.09, 0.035).move(1.40, 2.26, -5.92), rod((1.14, 2.62, -5.74), (1.40, 2.44, -5.92), 0.022), rod((1.18, 1.94, -5.80), (1.40, 2.06, -5.92), 0.022)], 0.02).mirrored()
    return join_all([bumper, visor, steps, mirror])


@part('truck', HEADLIGHT, faces=140, both=True, voxel=0.012)
def truck_headlights() -> Shape:
    return truck_cab_block().grow(0.006).clip(slab([(0.86, 0.80, 0.03), (1.16, 0.86, 0.03), (1.20, 1.12, 0.04), (0.92, 1.00, 0.03)], -7, -5.7, 'z', 0), 0.005).within((0.8, 0.7, -6.3), (1.3, 1.2, -5.6))


@part('truck', SIDE_LAMP, faces=60, voxel=0.012, levels=2)
def truck_roof_lamps() -> Shape:
    return join_all([box(0.17, 0.045, 0.05, 0.015).move(x, 3.335, -5.560) for x in (-0.72, -0.36, 0, 0.36, 0.72)])


@part('truck', PAINTED)
def truck_trailer() -> list[Mesh]:
    return blocks(((2.44, 2.70, 9.34), (0, 2.33, 1.52)), edge=0.03)


@part('truck', ALLOY)
def truck_frame() -> list[Mesh]:
    """Posts up the sides, rails round the edges, and the locks on the back doors."""
    ribs = [((0.026, 2.52, 0.060), (side * 1.228, 2.33, z)) for side in (-1, 1) for z in np.linspace(-2.92, 5.96, 14)]
    rails = [((0.09, height, 9.38), (side * 1.205, y, 1.52)) for side in (-1, 1) for y, height in ((0.985, 0.13), (3.665, 0.09))]
    back = [((0.10, 2.66, 0.05), (side * 1.18, 2.33, 6.195)) for side in (-1, 1)] + [((2.44, 0.11, 0.05), (0, y, 6.195)) for y in (1.03, 3.63)] + [((0.030, 2.46, 0.03), (0, 2.33, 6.20))]
    near = blocks(*ribs, *rails, *back, edge=0.008)
    bars = piping([[(side * x, 1.10, 6.235), (side * x, 3.58, 6.235)] for side in (-1, 1) for x in (0.32, 0.86)], 0.022, 0)
    grips = blocks(*[((0.26, 0.045, 0.035), (side * (x - 0.10), y, 6.255)) for side in (-1, 1) for x, y in ((0.32, 1.66), (0.86, 1.56))], edge=0.008)
    return [merge(level) for level in zip(near, bars, grips)]


@part('truck', TRIM)
def truck_band() -> list[Mesh]:
    """A broad stripe that climbs towards the back."""
    panel = [(-3.10, 1.60), (-3.10, 2.05), (6.12, 3.30), (6.12, 2.35)]
    out = []
    for side in (-1, 1):
        spots = np.array([(side * 1.2255, y, z) for z, y in panel], np.float32)
        out.append(facing_out(Mesh(spots, np.tile(np.array([side, 0, 0], np.float32), (4, 1)), np.array([(0, 1, 2), (0, 2, 3)], np.int32))))
    return [merge(out)] * 3


@part('truck', SATIN)
def truck_underneath() -> list[Mesh]:
    """Beams, tanks, side guards, mud flaps and the bar that stops cars from sliding under the back."""
    beams = [((0.20, 0.26, 8.90), (side * 0.48, 0.84, 1.45)) for side in (-1, 1)] + [((1.90, 0.22, 3.0), (0, 0.72, -4.0))]
    guards = [((0.05, 0.16, 4.60), (side * 1.17, y, 0.62)) for side in (-1, 1) for y in (0.50, 0.76)] + [((0.05, 0.62, 0.07), (side * 1.13, 0.68, z)) for side in (-1, 1) for z in (-1.4, 0.6, 2.6)]
    back = [((2.32, 0.15, 0.10), (0, 0.50, 6.10)), *[((0.09, 0.46, 0.09), (side * 0.80, 0.74, 6.08)) for side in (-1, 1)]]
    flaps = [((0.46, 0.52, 0.025), (side * 1.00, 0.58, 5.36)) for side in (-1, 1)]
    tanks = [((0.56, 0.56, 1.10), (side * 0.90, 0.72, -1.86)) for side in (-1, 1)]
    neck = [((1.50, 1.70, 0.12), (0, 1.90, -3.62)), ((1.70, 0.60, 0.66), (0, 1.30, -3.62))]
    return blocks(*beams, *guards, *back, *flaps, *tanks, *neck, edge=0.018)


@part('truck', TAIL_LIGHT)
def truck_tail_lights() -> list[Mesh]:
    low = [((0.42, 0.125, 0.05), (side * 0.98, 0.785, 6.17)) for side in (-1, 1)]
    high = [((0.15, 0.050, 0.03), (side * 1.12, 3.640, 6.226)) for side in (-1, 1)]
    return blocks(*low, *high, edge=0.010)


@part('truck', SIDE_LAMP)
def truck_side_lamps() -> list[Mesh]:
    return blocks(*[((0.03, 0.050, 0.13), (side * 1.262, 0.985, z)) for side in (-1, 1) for z in (-2.6, -0.4, 1.8, 4.0)], edge=0.008)


@part('truck', TYRE)
def truck_tyres() -> list[Mesh]:
    return TRUCK_TYRES


@part('truck', ALLOY)
def truck_covers() -> list[Mesh]:
    return TRUCK_COVERS


# ---- Coach ---------------------------------------------------------------------------------------

BUS_AXLES = [Axle(-3.60, 1.225, 0.48), Axle(3.15, 1.225, 0.48)]
BUS_TYRES, BUS_COVERS = running_gear(BUS_AXLES, 0.16, 0.335)
# How far its windows lean in, in degrees.
BUS_LEAN = 2.4


@lru_cache(1)
def bus_block() -> Shape:
    return rounded(
        [(-5.46, 0.34, 0.08), (-5.60, 1.00, 0.40), (-5.50, 2.30, 0.70), (-5.12, 3.06, 0.60), (-4.40, 3.16, 0.60), (5.30, 3.16, 0.26), (5.60, 2.60, 0.60), (5.60, 0.60, 0.30), (5.44, 0.34, 0.06)],
        [(-1.18, 0.32, 0.08), (1.18, 0.32, 0.08), (1.25, 1.20, 0.90), (1.17, 3.17, 0.36), (-1.17, 3.17, 0.36), (-1.25, 1.20, 0.90)],
        [(-1.25, 5.61, 0.28), (1.25, 5.61, 0.28), (1.25, -4.90, 0.60), (0.98, -5.61, 0.40), (-0.98, -5.61, 0.40), (-1.25, -4.90, 0.60)],
        edges=(0.12, 0.10))


def bus_openings() -> Shape:
    sides = slab([(-4.98, 1.42, 0.10), (-4.72, 2.74, 0.12), (5.18, 2.74, 0.16), (5.18, 1.62, 0.12)], 0.8, 1.5, 'x', 0).mirrored()
    screen = slab([(-1.10, 1.12, 0.14), (1.10, 1.12, 0.14), (1.02, 2.92, 0.16), (-1.02, 2.92, 0.16)], -7, -5.00, 'z', 0)
    back = slab([(-0.94, 1.90, 0.14), (0.94, 1.90, 0.14), (0.88, 2.64, 0.14), (-0.88, 2.64, 0.14)], 5.3, 7, 'z', 0)
    return join_all([sides, screen, back])


@part('bus', PAINTED, faces=3200, voxel=0.016, lining=(BLACK, lambda: bus_openings().join(arches(BUS_AXLES)).grow(0.008)))
def bus_shell() -> Shape:
    # Hatches for the bags, the door, and the flap over the engine.
    flank = lambda p: (np.abs(p[:, 0]) > 0.95)
    hatches = [([(start, 0.50, 0.05), (start, 1.24, 0.05), (end, 1.24, 0.05), (end, 0.50, 0.05)], 'x', flank) for start, end in ((-2.86, -1.40), (-1.34, 0.12), (0.18, 1.64))]
    engine = ([(-0.96, 0.66, 0.06), (0.96, 0.66, 0.06), (0.92, 1.74, 0.10), (-0.92, 1.74, 0.10)], 'z', lambda p: p[:, 2] > 5.3)
    body = seams(bus_block(), *hatches, engine, width=0.020, deep=0.022)
    return body.cut(arches(BUS_AXLES), 0.03).cut(bus_openings(), 0.018)


@part('bus', GLASS, faces=620, voxel=0.018)
def bus_glass() -> Shape:
    return bus_block().grow(-0.022).within((-1.3, 1.04, -5.7), (1.3, 3.0, 5.7))


@part('bus', CABIN_LIGHT)
def bus_ceiling() -> list[Mesh]:
    """The lamps over the seats, seen through the glass."""
    return blocks(*[((0.012, 0.040, 1.02), (side * 1.186, 2.585, z), (0, 0, side * BUS_LEAN)) for side in (-1, 1) for z in np.linspace(-3.95, 4.35, 8)], edge=0)


@part('bus', SATIN)
def bus_posts() -> list[Mesh]:
    # The windows get lower towards the front.
    spans = [(z, 1.44 + (z + 4.98) * 0.0195, 2.73) for z in np.linspace(-4.54, 4.94, 9)]
    return blocks(*[((0.024, high - low, 0.075), (side * 1.212, (low + high) / 2, z), (0, 0, side * BUS_LEAN)) for side in (-1, 1) for z, low, high in spans], edge=0.006)


@part('bus', BLACK, faces=900, voxel=0.015)
def bus_trims() -> Shape:
    """Bumpers, the louvres over the engine, and mirrors that hang down like ears."""
    skin = bus_block().grow(0.022)
    bumpers = [skin.clip(box(3, 0.24, 0.80).move(0, 0.46, z), 0.03) for z in (-5.40, 5.42)]
    slats = [box(1.40, 0.055, 0.06, 0.015).turn(x=24).move(0, 0.86 + i * 0.112, 5.600) for i in range(6)]
    mirror = join_all([box(0.17, 0.46, 0.12, 0.05).move(1.30, 2.30, -5.66), pipe([(1.06, 2.86, -5.34), (1.24, 2.90, -5.60), (1.30, 2.70, -5.66), (1.30, 2.50, -5.66)], 0.032)], 0.02).mirrored()
    return join_all([*bumpers, *slats, mirror])


@part('bus', CLEAN, faces=500, voxel=0.018, levels=2)
def bus_roof_units() -> Shape:
    return join_all([box(1.60, 0.20, long, 0.07).move(0, 3.22, z) for long, z in ((2.40, -1.60), (1.70, 2.90))])


@part('bus', TAIL_LIGHT, faces=140, both=True, voxel=0.012)
def bus_tail_lights() -> Shape:
    return bus_block().grow(0.008).clip(slab([(1.00, 0.92, 0.03), (1.30, 0.92, 0.03), (1.30, 1.62, 0.03), (1.04, 1.62, 0.03)], 5.44, 6, 'z', 0), 0.006).within((0.9, 0.8, 5.4), (1.4, 1.8, 5.8))


@part('bus', HEADLIGHT, faces=140, both=True, voxel=0.012)
def bus_headlights() -> Shape:
    return bus_block().grow(0.006).clip(slab([(0.66, 0.70, 0.03), (1.20, 0.80, 0.03), (1.22, 0.98, 0.04), (0.72, 0.86, 0.03)], -7, -4.96, 'z', 0), 0.005).within((0.6, 0.6, -5.8), (1.35, 1.1, -4.9))


@part('bus', SIDE_LAMP)
def bus_displays() -> list[Mesh]:
    """Where it is going, front and back. The letters are too small to read, on purpose."""
    dots = [((width, 0.115, 0.02), (x, 2.775, 5.553)) for x, width in ((-0.46, 0.09), (-0.33, 0.09), (-0.06, 0.12), (0.10, 0.07), (0.22, 0.09), (0.36, 0.12), (0.50, 0.07))]
    return blocks(*dots, ((1.30, 0.16, 0.04), (0, 2.985, -5.205), (24, 0, 0)), edge=0.004)


@part('bus', TRIM)
def bus_band() -> list[Mesh]:
    """A stripe along the waist."""
    return blocks(*[((0.012, 0.085, 9.30), (side * 1.2445, 1.345, 0.30)) for side in (-1, 1)], edge=0.003)


@part('bus', TYRE)
def bus_tyres() -> list[Mesh]:
    return BUS_TYRES


@part('bus', ALLOY)
def bus_covers() -> list[Mesh]:
    return BUS_COVERS


# ---- Ambulance -----------------------------------------------------------------------------------

AMBULANCE_AXLES = [Axle(-2.05, 1.03, 0.385), Axle(1.85, 1.08, 0.385)]
AMBULANCE_TYRES, AMBULANCE_COVERS = running_gear(AMBULANCE_AXLES, 0.135, 0.320)


@lru_cache(1)
def ambulance_cab() -> Shape:
    return rounded(
        [(-3.00, 0.36, 0.05), (-3.10, 0.66, 0.10), (-3.03, 1.00, 0.14), (-2.56, 1.25, 0.40), (-2.10, 1.38, 0.30), (-1.46, 2.14, 0.40), (-1.05, 2.26, 0.30), (-0.90, 2.26), (-0.90, 0.36)],
        [(-0.98, 0.32, 0.05), (0.98, 0.32, 0.05), (1.03, 1.05, 0.60), (0.91, 2.27, 0.22), (-0.91, 2.27, 0.22), (-1.03, 1.05, 0.60)],
        [(-1.03, -0.8), (1.03, -0.8), (1.03, -2.15, 0.90), (0.84, -3.11, 0.28), (-0.84, -3.11, 0.28), (-1.03, -2.15, 0.90)])


@lru_cache(1)
def ambulance_box() -> Shape:
    """Where the patient lies. Its forehead slopes back over the cab."""
    return rounded(
        [(-1.02, 0.52, 0.04), (-1.02, 2.10, 0.04), (-1.30, 2.24, 0.06), (-1.00, 2.72, 0.28), (3.00, 2.72, 0.10), (3.00, 0.52, 0.04)],
        [(-1.10, 0.50, 0.05), (1.10, 0.50, 0.05), (1.10, 2.73, 0.16), (-1.10, 2.73, 0.16)],
        [(-1.10, 3.01, 0.05), (1.10, 3.01, 0.05), (1.10, -1.31, 0.10), (-1.10, -1.31, 0.10)], edges=(0.05, 0.04))


def ambulance_openings() -> Shape:
    screen = slab([(-0.88, 1.35, 0.06), (0.88, 1.35, 0.06), (0.76, 2.10, 0.10), (-0.76, 2.10, 0.10)], -4, -1.22, 'z', 0)
    doors = slab([(-2.04, 1.43, 0.05), (-1.48, 2.06, 0.10), (-1.18, 2.08, 0.05), (-1.18, 1.38, 0.05)], 0.7, 1.3, 'x', 0).mirrored()
    return screen.join(doors)


@lru_cache(1)
def ambulance_room() -> Shape:
    """The room inside, open at the back."""
    return box(1.84, 1.92, 3.70, 0.06).move(0, 1.62, 1.44)


@part('ambulance', PAINTED, faces=2200, voxel=0.011, lining=(BLACK, lambda: ambulance_openings().join(arches(AMBULANCE_AXLES[:1])).grow(0.006)))
def ambulance_front() -> Shape:
    door = [(-2.10, 0.46, 0.05), (-2.16, 1.30, 0.06), (-1.50, 2.14, 0.12), (-1.12, 2.15, 0.05), (-1.12, 0.46, 0.05)]
    body = seams(ambulance_cab(), (door, 'x', lambda p: np.abs(p[:, 0]) > 0.75), width=0.016, deep=0.018)
    return body.cut(arches(AMBULANCE_AXLES[:1]), 0.016).cut(ambulance_openings(), 0.012)


@part('ambulance', PAINTED, faces=1900, voxel=0.013, lining=(BLACK, lambda: arches(AMBULANCE_AXLES[1:]).grow(0.006)))
def ambulance_body() -> Shape:
    # Lockers along the side, and a door for whoever rides with the patient.
    flank = lambda p: np.abs(p[:, 0]) > 1.0
    lockers = [([(start, low, 0.04), (start, high, 0.04), (end, high, 0.04), (end, low, 0.04)], 'x', flank) for start, end, low, high in ((-0.92, -0.10, 0.62, 2.40), (0.00, 1.20, 0.62, 1.30), (2.40, 2.90, 0.62, 2.40))]
    body = seams(ambulance_box(), *lockers, width=0.016, deep=0.016)
    return body.cut(arches(AMBULANCE_AXLES[1:]), 0.016).cut(ambulance_room(), 0.012)


@part('ambulance', CLEAN, faces=500, voxel=0.016, levels=2)
def ambulance_inside() -> Shape:
    """Walls, cupboards, a bench and boxes over the wheels, all in clean white."""
    walls = ambulance_room().grow(0.012).cut(ambulance_room().grow(-0.012)).within((-1.2, 0.6, -0.6), (1.2, 2.7, 2.98))
    cupboards = [box(0.36, 0.74, 2.60, 0.03).move(-0.74, 2.12, 0.98), box(0.42, 0.46, 2.70, 0.04).move(0.70, 0.90, 1.06), box(0.36, 0.86, 1.10, 0.03).move(-0.74, 1.10, 0.10)]
    return join_all([walls, *cupboards, box(0.18, 0.30, 0.98, 0.04).move(0.85, 0.74, 1.85).mirrored()])


@part('ambulance', CABIN_LIGHT)
def ambulance_lights() -> list[Mesh]:
    return blocks(*[((0.12, 0.02, 2.90), (x, 2.555, 1.30)) for x in (-0.34, 0.34)], edge=0.004)


@part('ambulance', GLASS, faces=300, voxel=0.013)
def ambulance_glass() -> Shape:
    return ambulance_cab().grow(-0.030).within((-1.1, 1.30, -2.9), (1.1, 2.16, -1.1))


@part('ambulance', BLACK, faces=1000, voxel=0.012)
def ambulance_trims() -> Shape:
    """Bumpers, steps, mirrors, and the floor at the back."""
    skin = ambulance_cab().grow(0.022)
    front = skin.clip(box(3, 0.36, 0.74).move(0, 0.52, -2.90), 0.03).cut(slab([(-0.50, 0.62, 0.03), (0.50, 0.62, 0.03), (0.44, 0.44, 0.03), (-0.44, 0.44, 0.03)], -4, -3.00, 'z', 0), 0.01)
    step = box(2.10, 0.10, 0.34, 0.03).move(0, 0.44, 3.06)
    sill = box(0.10, 0.12, 2.30, 0.03).move(1.07, 0.50, 0.10).mirrored()
    mirror = box(0.15, 0.30, 0.10, 0.035).turn(y=8).move(1.15, 1.58, -1.80).join(rod((0.97, 1.50, -1.78), (1.12, 1.53, -1.79), 0.028), 0.02).mirrored()
    floor = box(1.80, 0.04, 3.60, 0.01).move(0, 0.675, 1.36)
    return join_all([front, step, sill, mirror, floor])


def on_hinges(leaf: Shape) -> Shape:
    """One of the back doors, standing open."""
    return leaf.turn(y=-32).move(1.10, 0, 3.02)


@part('ambulance', PAINTED, faces=360, both=True, voxel=0.012, levels=2)
def ambulance_doors() -> Shape:
    return on_hinges(box(0.95, 2.02, 0.07, 0.03).move(0.475, 1.62, 0).cut(box(0.52, 0.56, 0.4, 0.06).move(0.48, 2.10, 0), 0.008))


@part('ambulance', GLASS, faces=24, both=True, voxel=0.010, levels=2)
def ambulance_door_glass() -> Shape:
    return on_hinges(box(0.54, 0.58, 0.03).move(0.48, 2.10, 0))


def sticker(body: Shape, pattern: Shape) -> Shape:
    """A pattern laid over the bodywork."""
    return body.grow(0.008).cut(body.grow(-0.012)).clip(pattern, 0.001)


def on_side(pattern: Shape) -> Shape:
    """A pattern on both sides of the box."""
    return sticker(ambulance_box(), pattern).cut(box(1.9, 6, 9)).within((-1.2, 0.4, -1.4), (1.2, 2.8, 3.1))


@part('ambulance', TRIM, faces=420, voxel=0.010)
def ambulance_stripe() -> Shape:
    """A coral band that beats once on its way to the back, like a heart on a screen."""
    pulse = [(-1.4, 1.42), (0.30, 1.42), (0.48, 1.42), (0.62, 1.86), (0.84, 1.10), (1.00, 1.56), (1.10, 1.42), (3.1, 1.42)]
    band = cutout([*[(z, y + 0.065) for z, y in pulse], *[(z, y - 0.065) for z, y in reversed(pulse)]])
    front = sticker(ambulance_cab(), extrude(cutout([(-2.9, 1.20), (-0.9, 1.355), (-0.9, 1.225), (-2.9, 1.10)]), -2, 2))
    return on_side(extrude(band, -2, 2)).join(front.cut(box(1.7, 6, 9)).within((-1.2, 1.0, -2.62), (1.2, 1.5, -1.0)))


@part('ambulance', WARPAINT, faces=260, voxel=0.011)
def ambulance_line() -> Shape:
    """A thin teal line under the roof."""
    return on_side(box(4, 0.09, 9).move(0, 2.34, 0)).cut(box(9, 9, 0.6).move(0, 0, 0.55))


@part('ambulance', TRIM, faces=300, voxel=0.009)
def ambulance_hearts() -> Shape:
    return on_side(extrude(heart(0.62, 0.55, 2.12), -2, 2)).join(sticker(ambulance_cab(), extrude(heart(0.34, 0, 1.03), -4, -2.3, 'z')))


@part('ambulance', TAIL_LIGHT)
def ambulance_tail_lights() -> list[Mesh]:
    return blocks(*[((0.085, height, 0.05), (side * 1.035, y, 3.005)) for side in (-1, 1) for y, height in ((0.98, 0.42), (2.46, 0.20))], edge=0.012)


@part('ambulance', HEADLIGHT, faces=140, both=True, voxel=0.009)
def ambulance_headlights() -> Shape:
    return ambulance_cab().grow(0.004).clip(slab([(0.58, 0.77, 0.02), (1.02, 0.86, 0.03), (1.02, 1.07, 0.04), (0.70, 0.96, 0.03)], -4, -2.5, 'z', 0), 0.004).within((0.5, 0.7, -3.2), (1.1, 1.2, -2.5))


@part('ambulance', BLACK, faces=200, voxel=0.012, levels=2)
def ambulance_beacon_feet() -> Shape:
    return join_all([box(1.70, 0.05, 0.30, 0.015).move(0, 2.735, -0.70), box(0.42, 0.05, 0.22, 0.015).move(0.78, 2.735, 2.80).mirrored()])


@part('ambulance.beacons', BEACON, faces=300, voxel=0.011)
def ambulance_beacons() -> Shape:
    front = [box(0.72, 0.11, 0.24, 0.045).move(side * 0.44, 2.805, -0.70) for side in (-1, 1)]
    back = box(0.36, 0.10, 0.17, 0.04).move(0.78, 2.80, 2.80).mirrored()
    return join_all([*front, back])


@part('ambulance', TYRE)
def ambulance_tyres() -> list[Mesh]:
    return AMBULANCE_TYRES


@part('ambulance', ALLOY)
def ambulance_covers() -> list[Mesh]:
    return AMBULANCE_COVERS
