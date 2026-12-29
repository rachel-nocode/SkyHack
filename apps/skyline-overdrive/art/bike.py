"""The race bike: a superbike built around the same hand, foot and wheel positions the game animates.

Side views are drawn as (z, y) with the front wheel on the left, front views as (x, y), top views as (x, z).
"""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from finishes import (
    ALLOY, ANODISED, BLACK, BRONZE, CASE, CHROME, COLORS, DAYLIGHT, EMBER, FORGED, GAUZE, GLASS, GRIP, HEADLIGHT, HIDE,
    PAINTED, SATIN, SCREEN, TAIL_LIGHT, TRIM, TYRE, WOVEN,
)
from meshing import Mesh, merge, mirror, studs, turned
from parts import Model, Stand
from shapes import Line, Shape, box, disc, extrude, join_all, loft, meet_in, outline, solid, spun, tube

BIKE = Model()
part = BIKE.part

FRONT_AXLE = (0.0, 0.3, -0.71)
REAR_AXLE = (0.0, 0.318, 0.7)
FRONT_RADIUS, FRONT_HALF = 0.3, 0.06
REAR_RADIUS, REAR_HALF = 0.318, 0.095
STANDS = {'front': [Stand((0, 0.3, -0.71))], 'rear': [Stand((0, 0.318, 0.7))]}
RAKE = 25.8
WALL = 0.005


# ---- Shared surfaces -----------------------------------------------------------------------------

@lru_cache(1)
def hull() -> Shape:
    """The skin of the whole front half: nose, sides and belly. Panels are cut out of it."""
    return loft([
        (-0.872, [(0, 0.812), (0.034, 0.807), (0.074, 0.789), (0.069, 0.773), (0.060, 0.762), (0.040, 0.755), (0, 0.752)]),
        (-0.835, [(0, 0.843), (0.056, 0.835), (0.120, 0.803), (0.113, 0.772), (0.098, 0.744), (0.060, 0.727), (0, 0.722)]),
        (-0.780, [(0, 0.881), (0.080, 0.870), (0.170, 0.820), (0.162, 0.770), (0.142, 0.724), (0.090, 0.697), (0, 0.690)]),
        (-0.700, [(0, 0.926), (0.104, 0.912), (0.213, 0.842), (0.204, 0.774), (0.184, 0.700), (0.120, 0.655), (0, 0.640)]),
        (-0.600, [(0, 0.972), (0.124, 0.953), (0.241, 0.856), (0.233, 0.768), (0.208, 0.660), (0.150, 0.580), (0, 0.560)]),
        (-0.500, [(0, 0.997), (0.134, 0.972), (0.252, 0.848), (0.246, 0.746), (0.214, 0.600), (0.165, 0.460), (0, 0.440)]),
        (-0.400, [(0, 0.998), (0.135, 0.962), (0.254, 0.822), (0.250, 0.716), (0.216, 0.530), (0.165, 0.310), (0, 0.290)]),
        (-0.300, [(0, 0.980), (0.135, 0.935), (0.252, 0.782), (0.249, 0.682), (0.214, 0.480), (0.156, 0.218), (0, 0.197)]),
        (-0.150, [(0, 0.950), (0.130, 0.895), (0.241, 0.716), (0.242, 0.628), (0.208, 0.430), (0.146, 0.177), (0, 0.157)]),
        (0.000, [(0, 0.900), (0.130, 0.838), (0.224, 0.640), (0.227, 0.562), (0.196, 0.385), (0.138, 0.166), (0, 0.150)]),
        (0.150, [(0, 0.850), (0.120, 0.780), (0.205, 0.560), (0.210, 0.494), (0.182, 0.345), (0.125, 0.173), (0, 0.158)]),
        (0.340, [(0, 0.800), (0.110, 0.720), (0.183, 0.470), (0.188, 0.418), (0.166, 0.314), (0.098, 0.208), (0, 0.197)]),
    ], corner=(0.03, 0.012, 0.007, 0.012, 0.010, 0.028, 0.02), bulge=(0.004, 0.009, 0.001, -0.009, 0.007, 0.003))


@lru_cache(1)
def tank() -> Shape:
    return loft([
        (-0.375, [(0, 0.890), (0.050, 0.887), (0.100, 0.868), (0.106, 0.848), (0.106, 0.830), (0, 0.820)]),
        (-0.330, [(0, 0.948), (0.074, 0.942), (0.150, 0.902), (0.155, 0.866), (0.150, 0.825), (0, 0.800)]),
        (-0.250, [(0, 1.002), (0.090, 0.994), (0.187, 0.934), (0.181, 0.870), (0.163, 0.798), (0, 0.780)]),
        (-0.150, [(0, 1.022), (0.090, 1.013), (0.187, 0.944), (0.168, 0.864), (0.156, 0.776), (0, 0.756)]),
        (-0.050, [(0, 0.998), (0.078, 0.990), (0.158, 0.923), (0.131, 0.844), (0.139, 0.760), (0, 0.742)]),
        (0.050, [(0, 0.932), (0.062, 0.926), (0.121, 0.877), (0.106, 0.823), (0.117, 0.755), (0, 0.742)]),
        (0.150, [(0, 0.856), (0.046, 0.853), (0.094, 0.832), (0.090, 0.800), (0.096, 0.760), (0, 0.750)]),
    ], corner=(0.02, 0.012, 0.007, 0.03, 0.01, 0.01), bulge=(0.005, 0.006, 0, 0, 0), ends=(0.012, 0.01))


@lru_cache(1)
def tail() -> Shape:
    """A split tail: a slim hump with a wing on each side and daylight between them."""
    body = loft([
        (0.385, [(0, 0.872), (0.058, 0.870), (0.116, 0.842), (0.108, 0.800), (0, 0.792)]),
        (0.460, [(0, 0.922), (0.062, 0.917), (0.140, 0.866), (0.128, 0.812), (0, 0.803)]),
        (0.550, [(0, 0.954), (0.060, 0.946), (0.151, 0.888), (0.134, 0.832), (0, 0.822)]),
        (0.700, [(0, 0.976), (0.054, 0.966), (0.147, 0.916), (0.122, 0.868), (0, 0.860)]),
        (0.850, [(0, 0.992), (0.046, 0.983), (0.130, 0.948), (0.100, 0.912), (0, 0.906)]),
        (0.985, [(0, 1.004), (0.036, 0.997), (0.106, 0.975), (0.080, 0.950), (0, 0.946)]),
    ], corner=(0.016, 0.010, 0.006, 0.010, 0.02), bulge=(0.002, -0.006, 0.003, 0.002), ends=(0.01, 0.004))
    # The end is cut on a slant, and swept forward at the sides.
    return body.clip(extrude(outline([(0.3, 0.7), (0.3, 1.1), (0.99, 1.1), (0.975, 0.985), (0.905, 0.90), (0.8, 0.7)]), -0.3, 0.3, 'x'), 0.004)


NOSE_SEAM = [(-0.560, 1.1), (-0.612, 0.930), (-0.682, 0.805), (-0.702, 0.660), (-0.690, 0.5)]


def panel(skin: Shape, shape: np.ndarray, wall: float = WALL) -> Shape:
    """A thin sheet of bodywork with rounded edges, cut from a bigger skin."""
    return skin.hollow(wall).clip(extrude(shape, -0.5, 0.5), wall * 0.45)


def eye() -> np.ndarray:
    """One headlight, seen from the front."""
    return outline([(0.050, 0.771, 0.004), (0.066, 0.797, 0.004), (0.124, 0.828, 0.02), (0.198, 0.853, 0.003), (0.184, 0.818, 0.01), (0.118, 0.787, 0.02)])


# ---- Nose ----------------------------------------------------------------------------------------

@part('body', PAINTED, faces=3400, voxel=0.0016, lining=(BLACK, lambda: hull().grow(-WALL * 0.6)))
def nose_cowl() -> Shape:
    front = outline([(-1.0, 0.5), (-1.0, 1.1), *NOSE_SEAM])
    cowl = hull().hollow(WALL).clip(extrude(front, -0.5, 0.5), 0.002)
    # Open above the dash, where the screen sits.
    cockpit = outline([(-0.094, -0.688, 0.03), (0.094, -0.688, 0.03), (0.128, -0.40), (-0.128, -0.40)])
    cowl = cowl.cut(extrude(cockpit, 0.895, 1.2, 'y'), 0.002)
    mouth = outline([(-0.036, 0.804, 0.006), (0.036, 0.804, 0.006), (0.046, 0.778, 0.006), (0.034, 0.758, 0.006), (-0.034, 0.758, 0.006), (-0.046, 0.778, 0.006)])
    holes = extrude(mouth, -1, -0.62, 'z').join(extrude(eye(), -1, -0.62, 'z').mirrored())
    return cowl.cut(holes, 0.0025)


@part('body', GAUZE, faces=160)
def ram_air_mesh() -> Shape:
    return box(0.12, 0.09, 0.006, 0.002).turn(x=-22).move(0, 0.782, -0.822)


@part('body', BLACK, faces=260, both=True)
def headlight_housing() -> Shape:
    return hull().grow(-0.012).hollow(0.006).clip(extrude(eye(), -1, -0.62, 'z').grow(0.004))


@part('body', GLASS, faces=260, both=True)
def headlight_glass() -> Shape:
    return hull().grow(-0.0035).hollow(0.004).clip(extrude(eye(), -1, -0.62, 'z').grow(-0.0012))


@part('body', HEADLIGHT, faces=220, voxel=0.0012, both=True)
def headlight_bar() -> Shape:
    bar = outline([(0.0675, 0.7915), (0.126, 0.8215, 0.02), (0.190, 0.8465), (0.1885, 0.8395), (0.127, 0.8135, 0.02), (0.0665, 0.7835)])
    return hull().grow(-0.0022).hollow(0.006).clip(extrude(bar, -1, -0.62, 'z'))


@part('body', HEADLIGHT, faces=120, voxel=0.0012, both=True, levels=2)
def headlight_projectors() -> Shape:
    spots = [extrude(outline([(x - r, y - r * 0.7, r * 0.6), (x - r * 0.7, y + r * 0.7, r * 0.6), (x + r, y + r, r * 0.6), (x + r * 0.7, y - r * 0.4, r * 0.6)]), -1, -0.62, 'z')
             for x, y, r in ((0.082, 0.7835, 0.0075), (0.116, 0.7985, 0.0085))]
    return hull().grow(-0.0026).hollow(0.006).clip(join_all(spots))


@part('body', DAYLIGHT, faces=140, voxel=0.0012, both=True, levels=2)
def chin_light() -> Shape:
    line = outline([(0.052, 0.7605), (0.108, 0.768), (0.146, 0.781), (0.1465, 0.7765), (0.108, 0.763), (0.052, 0.7555)])
    return hull().grow(0.0012).hollow(0.004).clip(extrude(line, -1, -0.7, 'z'))


@part('body', GLASS, faces=700)
def screen() -> Shape:
    bubble = loft([
        (-0.742, [(0, 0.915), (0.048, 0.911), (0.092, 0.897), (0, 0.86)]),
        (-0.665, [(0, 0.984), (0.062, 0.977), (0.114, 0.932), (0, 0.88)]),
        (-0.585, [(0, 1.044), (0.070, 1.034), (0.130, 0.960), (0, 0.90)]),
        (-0.505, [(0, 1.092), (0.072, 1.080), (0.139, 0.984), (0, 0.92)]),
        (-0.415, [(0, 1.128), (0.070, 1.114), (0.143, 1.002), (0, 0.94)]),
    ], corner=(0.03, 0.04, 0.012, 0.01), bulge=(0.004, 0.008, 0))
    side = outline([(-0.80, 0.888), (-0.60, 0.946), (-0.462, 0.978), (-0.436, 1.03, 0.05), (-0.432, 1.2), (-0.80, 1.2)])
    return bubble.hollow(0.006).clip(extrude(side, -0.3, 0.3), 0.0025)


@part('body', WOVEN, faces=560, voxel=0.0015, both=True)
def winglets() -> Shape:
    """One short wing a side that curls down into its own end plate."""
    wing = extrude(outline([(-0.055, 0.0, 0.002), (-0.010, 0.0085, 0.05), (0.050, 0.004, 0.002), (-0.010, -0.0025, 0.08)]), 0.150, 0.268, 'x', 0.001)
    curl = extrude(outline([(-0.050, 0.006, 0.004), (0.054, 0.010, 0.006), (0.062, -0.046, 0.012), (0.000, -0.050, 0.02)]), 0.2635, 0.2685, 'x', 0.002)
    return wing.join(curl, 0.006).turn(x=7).move(0, 0.742, -0.735).shift(lambda p: (p[:, 0] - 0.2) * -0.12, 1)


# ---- Sides ---------------------------------------------------------------------------------------

@part('body', PAINTED, faces=1900, both=True, lining=(BLACK, lambda: hull().grow(0.003 - WALL * 0.6)))
def upper_fairing() -> Shape:
    cut = outline([
        *[(z + 0.004, y) for z, y in NOSE_SEAM[1:4]], (-0.600, 0.692, 0.03), (-0.420, 0.632, 0.05), (-0.220, 0.566, 0.05), (-0.040, 0.508, 0.03),
        (0.150, 0.470, 0.012), (0.060, 0.548, 0.05), (-0.120, 0.668, 0.08), (-0.300, 0.792, 0.06), (-0.385, 0.905, 0.05), (-0.430, 0.985, 0.02), (-0.556, 0.975),
    ])
    return panel(hull().grow(0.003), cut).clip(solid(lambda p: 0.06 - p[:, 0], hull().low, hull().high))


@part('body', PAINTED, faces=2600, both=True, voxel=0.0017, lining=(BLACK, lambda: hull().grow(-0.009 - WALL * 0.6)))
def lower_fairing() -> Shape:
    cut = outline([
        (-0.560, 0.638, 0.012), (-0.400, 0.578, 0.05), (-0.200, 0.516, 0.05), (-0.020, 0.462, 0.04), (0.135, 0.408, 0.03), (0.262, 0.318, 0.05),
        (0.338, 0.236, 0.008), (0.240, 0.10), (-0.300, 0.10), (-0.352, 0.262, 0.05), (-0.398, 0.420, 0.08), (-0.470, 0.530, 0.05),
    ])
    gills = [outline([(z, y, 0.007), (z + 0.030, y - 0.006, 0.007), (z + 0.066, y + 0.090, 0.007), (z + 0.044, y + 0.097, 0.007)])
             for z, y in ((-0.318, 0.378), (-0.262, 0.361), (-0.206, 0.344))]
    sheet = panel(hull().grow(-0.009), cut)
    for gill in gills:
        sheet = sheet.cut(extrude(gill, 0.1, 0.4), 0.002)
    sheet = sheet.cut(disc(0.097, 0.05, 0.4, 'x').move(0, 0.420, 0.040), 0.002)
    # The right half only. The left one is its mirror image, and they meet under the belly.
    return sheet.clip(solid(lambda p: -p[:, 0], (0, 0, -1), (0.4, 1, 1))).within((-0.002, 0, -1), (0.4, 1, 1))


@part('body', BLACK, faces=700, both=True, voxel=0.0022)
def duct() -> Shape:
    """The dark skin behind the gaps, with slanted fins that catch a little light."""
    skin = hull().grow(-0.030).hollow(0.004)
    region = outline([(-0.500, 0.660), (-0.300, 0.610), (-0.020, 0.520), (0.060, 0.440), (-0.060, 0.320), (-0.330, 0.330), (-0.400, 0.470)])
    fins = [extrude(outline([(z, y), (z + 0.020, y + 0.003), (z + 0.030, y + 0.085), (z + 0.010, y + 0.085)]), 0.12, 0.3).clip(hull().grow(-0.016)).cut(hull().grow(-0.034))
            for z, y in ((-0.302, 0.385), (-0.246, 0.368), (-0.190, 0.351))]
    return join_all([skin.clip(extrude(region, 0.05, 0.4)), *fins])


# ---- Tank and seat -------------------------------------------------------------------------------

@part('body', PAINTED, faces=2600, voxel=0.0018)
def fuel_tank() -> Shape:
    seam = Line((-0.4, 0.846), (-0.28, 0.872), (-0.14, 0.876), (0.0, 0.850), (0.16, 0.812))
    split = tank().groove(lambda p: p[:, 1] - seam(p[:, 2]), 0.004, 0.008)
    # A shallow channel runs down each side of the ridge.
    rail = tube([(0.044, 1.022, -0.330), (0.050, 1.034, -0.200), (0.046, 1.030, -0.100), (0.038, 0.980, 0.0), (0.030, 0.905, 0.095)], [0.006, 0.013, 0.013, 0.011, 0.005])
    cap = disc(0.047, 0.990, 1.1, 'y', 0.002).move(0, 0, -0.165)
    return split.cut(rail.mirrored(), 0.004).cut(cap, 0.002)


@part('body', FORGED, faces=420, voxel=0.0012, levels=2)
def fuel_cap() -> Shape:
    ring = disc(0.044, 0.985, 1.0175, 'y', 0.003).cut(disc(0.030, 1.0125, 1.1, 'y'), 0.0015)
    flap = disc(0.027, 1.0, 1.0155, 'y', 0.002).cut(box(0.012, 0.02, 0.03, 0.004).move(0, 1.0175, 0), 0.001)
    return ring.join(flap).turn(x=1).move(0, 0.0, -0.1475)


@part('body', BLACK, faces=260, both=True)
def knee_pads() -> Shape:
    pad = outline([(-0.150, 0.846, 0.02), (0.020, 0.834, 0.03), (0.098, 0.806, 0.015), (0.080, 0.778, 0.02), (-0.120, 0.784, 0.02)])
    return tank().grow(0.0022).hollow(0.006).clip(extrude(pad, 0.04, 0.3), 0.0015)


@part('body', HIDE, faces=1100, voxel=0.0018)
def seat() -> Shape:
    cushion = loft([
        (0.100, [(0, 0.862), (0.046, 0.859), (0.088, 0.836), (0.092, 0.800), (0, 0.780)]),
        (0.180, [(0, 0.846), (0.072, 0.844), (0.128, 0.820), (0.128, 0.786), (0, 0.775)]),
        (0.280, [(0, 0.844), (0.088, 0.843), (0.151, 0.822), (0.147, 0.786), (0, 0.775)]),
        (0.370, [(0, 0.856), (0.080, 0.855), (0.142, 0.834), (0.136, 0.796), (0, 0.785)]),
        (0.430, [(0, 0.894), (0.066, 0.892), (0.120, 0.862), (0.112, 0.806), (0, 0.795)]),
    ], corner=(0.03, 0.02, 0.012, 0.01, 0.01), bulge=(0.002, 0.004, 0, 0), ends=(0.01, 0.01))
    stitched = cushion.groove(lambda p: np.abs(p[:, 0]) - 0.062 - 0.10 * np.maximum(p[:, 2] - 0.1, 0) + 0.28 * np.maximum(p[:, 2] - 0.28, 0), 0.004, 0.004)
    return stitched.groove(lambda p: p[:, 2] - 0.345 - 0.8 * p[:, 0] ** 2, 0.004, 0.005)


# ---- Tail ----------------------------------------------------------------------------------------

def light_band(half: float, start: float) -> Shape:
    """The strip where the tail light sits: along both sides and across the back."""
    line = Line((0.70, 0.9240), (0.80, 0.9405), (0.90, 0.9585), (0.99, 0.9700))
    return solid(lambda p: np.maximum(np.abs(p[:, 1] - line(p[:, 2])) - half, start - p[:, 2]), tail().low, tail().high)


def tunnels() -> Shape:
    """Daylight between the hump and the wings."""
    gap = outline([(0.070, 0.548, 0.010), (0.108, 0.600, 0.04), (0.110, 0.740, 0.05), (0.098, 0.868, 0.010), (0.062, 0.876, 0.010), (0.060, 0.700, 0.06)])
    return extrude(gap, 0.7, 1.1, 'y').mirrored()


@part('body', PAINTED, faces=3600, voxel=0.0016, lining=(BLACK, lambda: tail().grow(-0.0035)))
def tail_cowl() -> Shape:
    body = tail().cut(tunnels(), 0.004)
    seam = tail().groove(lambda p: p[:, 2] - 0.475 - (0.93 - p[:, 1]) * 0.5, 0.003, 0.006)
    channel = light_band(0.0075, 0.745).cut(tail().grow(-0.0055))
    return body.clip(seam).cut(channel, 0.0012)


@part('body', TAIL_LIGHT, faces=1100, voxel=0.0010)
def tail_light() -> Shape:
    return tail().grow(-0.0012).hollow(0.007).clip(light_band(0.0042, 0.757), 0.001)


@part('body', WOVEN, faces=1500, voxel=0.0018)
def undertray() -> Shape:
    """Carbon under the tail, ending in a diffuser with fins."""
    tray = loft([
        (0.350, [(0, 0.805), (0.098, 0.805), (0.094, 0.768), (0.060, 0.742), (0, 0.737)]),
        (0.500, [(0, 0.832), (0.120, 0.832), (0.109, 0.787), (0.072, 0.758), (0, 0.751)]),
        (0.700, [(0, 0.876), (0.114, 0.876), (0.101, 0.842), (0.066, 0.822), (0, 0.815)]),
        (0.880, [(0, 0.920), (0.090, 0.920), (0.080, 0.892), (0.054, 0.880), (0, 0.875)]),
        (0.940, [(0, 0.938), (0.074, 0.938), (0.066, 0.912), (0.046, 0.902), (0, 0.898)]),
    ], corner=(0.01, 0.006, 0.006, 0.02, 0.02), bulge=(0, 0, 0.002, 0.002), ends=(0.004, 0.003))
    fins = [box(0.005, 0.070, 0.180, 0.002).turn(x=-13).move(x, 0.856, 0.850) for x in (-0.052, -0.018, 0.018, 0.052)]
    return join_all([tray, *fins], 0.002)


@part('body', FORGED, faces=420, voxel=0.0016, both=True)
def subframe() -> Shape:
    top = tube([(0.128, 0.640, 0.020), (0.112, 0.722, 0.170), (0.100, 0.778, 0.380), (0.090, 0.800, 0.520)], 0.0115)
    strut = tube([(0.140, 0.500, 0.150), (0.122, 0.640, 0.290), (0.098, 0.780, 0.470)], 0.0105)
    return top.join(strut, 0.004)


@part('body', SATIN, faces=700, both=True, voxel=0.0018)
def side_cover() -> Shape:
    """Fills the space under the seat, between the tank and the subframe."""
    cover = outline([(-0.040, 0.765, 0.02), (0.120, 0.768, 0.03), (0.330, 0.790, 0.02), (0.300, 0.735, 0.03), (0.190, 0.640, 0.04), (0.110, 0.572, 0.02), (0.050, 0.640, 0.04)])
    vent = [extrude(outline([(z, 0.665 + z * 0.2, 0.005), (z + 0.016, 0.665 + z * 0.2, 0.005), (z + 0.040, 0.735 + z * 0.2, 0.005), (z + 0.024, 0.735 + z * 0.2, 0.005)]), 0.100, 0.2) for z in (0.078, 0.110, 0.142)]
    lean = Line((-0.05, 0.020), (0.10, 0.010), (0.35, -0.004))
    sheet = extrude(cover, 0.090, 0.104, 'x', 0.005)
    for slot in vent:
        sheet = sheet.cut(slot, 0.002)
    return sheet.shift(lambda p: lean(p[:, 2]))


# ---- Exhaust -------------------------------------------------------------------------------------

TIP_HEIGHT = 0.8


@part('body', FORGED, faces=760, both=True, voxel=0.0016)
def silencer() -> Shape:
    can = tube([(0.090, 0.706, 0.540), (0.0885, 0.736, 0.640), (0.0865, 0.770, 0.780), (0.085, 0.7935, 0.945)], [0.027, 0.040, 0.0465, 0.0445])
    band = tube([(0.0855, 0.7855, 0.888), (0.0853, 0.7872, 0.900)], 0.0475, bend=False)
    collar = tube([(0.0888, 0.7300, 0.620), (0.0886, 0.7330, 0.630)], 0.0410, bend=False)
    return join_all([can, band, collar], 0.0008)


@part('body', WOVEN, faces=620, both=True, voxel=0.0014)
def exhaust_tip() -> Shape:
    sleeve = tube([(0.085, 0.7910, 0.925), (0.085, 0.7965, 0.975), (0.085, TIP_HEIGHT, 1.034)], [0.0488, 0.0492, 0.0440])
    bore = tube([(0.085, 0.7945, 0.950), (0.085, 0.8010, 1.10)], [0.0340, 0.0372], bend=False)
    slant = extrude(outline([(0.90, 0.5), (0.90, 0.9), (1.034, 0.9), (1.008, 0.5)]), -0.3, 0.3)
    return sleeve.cut(bore, 0.002).clip(slant, 0.002)


@part('body', EMBER, faces=60, both=True)
def exhaust_glow() -> Shape:
    return disc(0.030, 0.950, 0.957, 'z').move(0.085, 0.7955, 0)


@part('body', CHROME, faces=320, both=True, voxel=0.0013, levels=2)
def exhaust_pipe() -> Shape:
    return spun(outline([(0.0225, 0.952), (0.0245, 1.004), (0.0275, 1.004), (0.0250, 0.952)]), 'z').move(0.085, TIP_HEIGHT - 0.0025, 0)


@part('body', BRONZE, faces=560, both=True, voxel=0.0018)
def link_pipe() -> Shape:
    pipe = tube([(0.110, 0.270, 0.060), (0.126, 0.330, 0.190), (0.129, 0.440, 0.290), (0.118, 0.606, 0.400), (0.092, 0.700, 0.525)], [0.021, 0.022, 0.023, 0.025, 0.0275])
    ring = tube([(0.1235, 0.549, 0.366), (0.1225, 0.559, 0.372)], 0.0275, bend=False)
    return pipe.join(ring, 0.001)


@part('body', BRONZE, faces=1300, voxel=0.0018)
def headers() -> Shape:
    pipes = [tube([(x, 0.565, -0.300), (x * 1.06, 0.500, -0.372), (x * 1.0, 0.370, -0.372), (x * 0.86, 0.262, -0.285), (x * 0.62, 0.232, -0.160), (x * 0.42, 0.232, -0.040)], 0.0185) for x in (0.034, 0.104)]
    collector = tube([(0.036, 0.232, -0.070), (0.066, 0.236, 0.0), (0.108, 0.268, 0.062)], [0.030, 0.028, 0.0225])
    return join_all([*pipes, collector], 0.004).mirrored()


# ---- Frame, engine and rear end ------------------------------------------------------------------

@part('body', ALLOY, faces=1500, both=True, voxel=0.0018)
def frame_spar() -> Shape:
    beam = outline([
        (-0.445, 0.920, 0.02), (-0.340, 0.905, 0.05), (-0.180, 0.795, 0.1), (0.000, 0.668, 0.08), (0.130, 0.548, 0.06), (0.182, 0.440, 0.05), (0.186, 0.330, 0.02),
        (0.110, 0.318, 0.02), (0.084, 0.430, 0.06), (0.010, 0.530, 0.08), (-0.150, 0.640, 0.1), (-0.310, 0.748, 0.05), (-0.445, 0.800, 0.02),
    ])
    pocket = outline([(-0.290, 0.838, 0.012), (-0.160, 0.752, 0.03), (0.000, 0.636, 0.03), (0.080, 0.558, 0.012), (0.050, 0.548, 0.012), (-0.060, 0.622, 0.03), (-0.200, 0.712, 0.03), (-0.300, 0.780, 0.012)])
    lean = Line((-0.45, 0.052), (-0.36, 0.090), (-0.24, 0.128), (-0.05, 0.140), (0.20, 0.140))
    spar = extrude(beam, -0.017, 0.022, 'x', 0.006).cut(extrude(pocket, 0.0165, 0.06), 0.003)
    boss = disc(0.030, -0.018, 0.029, 'x', 0.003).cut(disc(0.017, 0.024, 0.06, 'x'), 0.001).move(0, 0.400, 0.140)
    return spar.join(boss, 0.006).shift(lambda p: lean(p[:, 2]))


@part('body', CASE, faces=2600, voxel=0.0022)
def engine_block() -> Shape:
    crank = box(0.300, 0.230, 0.340, 0.035).move(0, 0.395, -0.040)
    sump = box(0.200, 0.080, 0.260, 0.02).move(0, 0.265, -0.040)
    bank = box(0.290, 0.250, 0.170, 0.012).turn(x=-24).move(0, 0.590, -0.190)
    fins = [box(0.306, 0.007, 0.186, 0.002).turn(x=-24).move(0, 0.545 + i * 0.0165, -0.170 - i * 0.0073) for i in range(6)]
    cover = box(0.300, 0.050, 0.150, 0.016).turn(x=-24).move(0, 0.715, -0.246)
    clutch = disc(0.084, 0.10, 0.176, 'x', 0.010).join(disc(0.060, 0.12, 0.188, 'x', 0.006), 0.004).move(0, 0.420, 0.040)
    pump = disc(0.046, 0.10, 0.170, 'x', 0.008).move(0, 0.350, -0.135)
    starter = disc(0.074, 0.10, 0.180, 'x', 0.012).join(disc(0.030, 0.12, 0.188, 'x', 0.004), 0.004).move(0, 0.415, -0.120).turn(y=180).move(0, 0, -0.240)
    chain_cover = extrude(outline([(0.040, 0.300, 0.03), (0.050, 0.420, 0.03), (0.150, 0.410, 0.03), (0.150, 0.310, 0.03)]), -0.146, -0.10, 'x', 0.008)
    cases = join_all([crank, sump, bank, clutch, pump, starter, chain_cover], 0.010)
    return join_all([cases, *fins, cover], 0.002)


@part('body', BRONZE, faces=320, voxel=0.0016, levels=2)
def engine_badges() -> Shape:
    right = disc(0.043, 0.186, 0.1915, 'x', 0.0015).cut(disc(0.030, 0.190, 0.2, 'x'), 0.001).move(0, 0.420, 0.040)
    left = disc(0.022, 0.186, 0.1915, 'x', 0.0015).turn(y=180).move(0, 0.415, -0.120)
    return right.join(left)


@part('body', FORGED, faces=2400, levels=1)
def body_bolts() -> list[Mesh]:
    ring = [((0.1770, 0.420 + np.sin(a) * 0.073, 0.040 + np.cos(a) * 0.073), (1, 0, 0)) for a in np.linspace(0, 2 * np.pi, 8, endpoint=False)]
    cover = [((-0.1810, 0.415 + np.sin(a) * 0.064, -0.120 + np.cos(a) * 0.064), (-1, 0, 0)) for a in np.linspace(0.3, 2 * np.pi + 0.3, 6, endpoint=False)]
    cap = [((np.sin(a) * 0.0372, 1.0188, -0.165 + np.cos(a) * 0.0372), (0, 1, 0.03)) for a in np.linspace(0, 2 * np.pi, 6, endpoint=False)]
    heels = [((side * 0.1640, y, z), (side, 0, 0)) for side in (-1, 1) for y, z in ((0.505, 0.262), (0.532, 0.318), (0.405, 0.372))]
    return [merge([studs(ring + cover + heels, 0.0052, 0.004), studs(cap, 0.0032, 0.0018)])]


@part('body', GAUZE, faces=500)
def radiator() -> Shape:
    core = box(0.300, 0.330, 0.030, 0.004).turn(x=9).move(0, 0.540, -0.408)
    oil = box(0.190, 0.090, 0.024, 0.004).turn(x=26).move(0, 0.322, -0.352)
    return core.join(oil).shift(lambda p: -0.9 * p[:, 0] ** 2, 2)


@part('body', SATIN, faces=700, voxel=0.0018, levels=2)
def radiator_frame() -> Shape:
    tanks = box(0.024, 0.340, 0.042, 0.008).turn(x=9).move(0.156, 0.540, -0.425).mirrored()
    cap = box(0.330, 0.020, 0.040, 0.006).turn(x=9).move(0, 0.712, -0.398)
    base = box(0.330, 0.018, 0.040, 0.006).turn(x=9).move(0, 0.370, -0.436)
    hose = tube([(0.150, 0.690, -0.400), (0.158, 0.700, -0.340), (0.150, 0.660, -0.290)], 0.015).mirrored()
    return join_all([tanks, cap, base, hose], 0.003)


@part('body', ALLOY, faces=3000, voxel=0.0018)
def swingarm() -> Shape:
    arm = outline([
        (0.092, 0.452, 0.03), (0.220, 0.505, 0.06), (0.400, 0.484, 0.08), (0.590, 0.386, 0.08), (0.790, 0.360, 0.03),
        (0.812, 0.292, 0.03), (0.620, 0.268, 0.08), (0.420, 0.322, 0.1), (0.220, 0.336, 0.05), (0.092, 0.330, 0.03),
    ])
    window = outline([(0.262, 0.462, 0.016), (0.392, 0.448, 0.03), (0.540, 0.372, 0.02), (0.430, 0.352, 0.03), (0.270, 0.372, 0.016)])
    beam = extrude(arm, 0.108, 0.146, 'x', 0.008).cut(extrude(window, 0.138, 0.2), 0.004)
    rib = extrude(outline([(0.330, 0.470), (0.352, 0.462), (0.412, 0.345), (0.390, 0.340)]), 0.110, 0.1435, 'x', 0.002)
    slot = extrude(outline([(0.640, 0.336, 0.010), (0.768, 0.336, 0.010), (0.768, 0.300, 0.010), (0.640, 0.300, 0.010)]), 0.139, 0.2)
    side = beam.join(rib, 0.004).cut(slot, 0.002)
    bridge = extrude(outline([(0.110, 0.440, 0.02), (0.300, 0.468, 0.03), (0.322, 0.420, 0.02), (0.260, 0.352, 0.03), (0.110, 0.345, 0.02)]), -0.12, 0.12)
    return side.mirrored().join(bridge, 0.012)


@part('body', FORGED, faces=300, both=True, voxel=0.0014, levels=2)
def axle_blocks() -> Shape:
    block = box(0.012, 0.040, 0.044, 0.003).move(0.146, 0.318, 0.7)
    nut = extrude(outline([(np.cos(a) * 0.019 + 0.7, np.sin(a) * 0.019 + 0.318) for a in np.arange(6) * np.pi / 3]), 0.150, 0.163, 'x', 0.0015)
    screw = tube([(0.143, 0.318, 0.722), (0.143, 0.318, 0.800)], 0.005, bend=False)
    return join_all([block, nut.cut(disc(0.009, 0.155, 0.2, 'x').move(0, 0.318, 0.7), 0.001), screw])


@part('body', WOVEN, faces=800, voxel=0.0018)
def hugger() -> Shape:
    shell = spun(outline([(0.300, -0.101), (0.336, -0.096, 0.02), (0.349, -0.050, 0.06), (0.349, 0.050, 0.06), (0.336, 0.096, 0.02), (0.300, 0.101),
                          (0.300, 0.105), (0.3385, 0.100, 0.022), (0.353, 0.052, 0.06), (0.353, -0.052, 0.06), (0.3385, -0.100, 0.022), (0.300, -0.105)])).move(0, 0.318, 0.7)
    side = outline([(0.352, 0.430, 0.01), (0.338, 0.560, 0.06), (0.450, 0.700), (0.780, 0.720), (0.740, 0.655, 0.02), (0.600, 0.618, 0.08), (0.460, 0.520, 0.08), (0.402, 0.428, 0.01)])
    return shell.clip(extrude(side, -0.2, 0.2), 0.0015)


@part('body', TRIM, faces=900, voxel=0.0014, levels=2)
def shock_spring() -> Shape:
    turns = np.linspace(0, 7 * 2 * np.pi, 150)
    rise = np.linspace(0, 1, 150)
    return tube(np.stack([np.cos(turns) * 0.030, 0.455 + rise * 0.190, 0.235 - rise * 0.055 + np.sin(turns) * 0.030], 1), 0.0062, bend=False)


@part('body', SATIN, faces=300, levels=2)
def shock_body() -> Shape:
    body = tube([(0, 0.440, 0.240), (0, 0.660, 0.176)], 0.017, bend=False)
    can = tube([(-0.050, 0.600, 0.210), (-0.050, 0.700, 0.190)], 0.018, bend=False)
    return body.join(can).join(tube([(0, 0.450, 0.237), (0, 0.456, 0.235)], 0.036, bend=False))


@part('body', GRIP, faces=400, voxel=0.0016, levels=2)
def chain_runs() -> Shape:
    top = tube([(-0.112, 0.394, 0.100), (-0.112, 0.4180, 0.700)], 0.0085, bend=False)
    base = tube([(-0.112, 0.316, 0.100), (-0.112, 0.2180, 0.700)], 0.0085, bend=False)
    return top.join(base)


@part('body', FORGED, faces=640, both=True, voxel=0.0015)
def rear_sets() -> Shape:
    plate = outline([(0.225, 0.535, 0.014), (0.330, 0.560, 0.02), (0.350, 0.500, 0.03), (0.395, 0.415, 0.014), (0.350, 0.375, 0.014), (0.290, 0.420, 0.03), (0.240, 0.480, 0.03)])
    hole = outline([(0.268, 0.508, 0.010), (0.310, 0.520, 0.010), (0.330, 0.455, 0.010), (0.310, 0.445, 0.010)])
    body = extrude(plate, 0.152, 0.164, 'x', 0.003).cut(extrude(hole, 0.1, 0.3), 0.0015)
    lever = tube([(0.176, 0.400, 0.340), (0.186, 0.392, 0.270), (0.205, 0.388, 0.205)], 0.0062)
    toe = tube([(0.198, 0.388, 0.205), (0.232, 0.388, 0.203)], 0.0085, bend=False)
    return join_all([body, tube([(0.155, 0.400, 0.340), (0.180, 0.400, 0.340)], 0.012, bend=False), lever, toe], 0.003)


@part('body', GRIP, faces=160, both=True, voxel=0.0015, levels=2)
def foot_pegs() -> Shape:
    return tube([(0.178, 0.400, 0.340), (0.262, 0.400, 0.340)], 0.0115, bend=False)


@part('body', WOVEN, faces=260, both=True, levels=2)
def heel_guards() -> Shape:
    guard = outline([(0.250, 0.590, 0.02), (0.352, 0.606, 0.02), (0.420, 0.520, 0.03), (0.434, 0.420, 0.02), (0.392, 0.440, 0.03), (0.340, 0.540, 0.03)])
    return extrude(guard, 0.166, 0.1705, 'x', 0.0015)


@part('body', BLACK, faces=420, voxel=0.0018, levels=2)
def dash() -> Shape:
    screen_box = box(0.150, 0.092, 0.018, 0.006).turn(x=-52).move(0, 0.985, -0.520)
    stay = tube([(0.050, 0.965, -0.540), (0.070, 0.930, -0.600), (0.060, 0.880, -0.660)], 0.006).mirrored()
    return screen_box.join(stay, 0.004)


@part('body', SCREEN, faces=24, levels=1)
def dash_picture() -> Shape:
    return box(0.132, 0.074, 0.004, 0.001).turn(x=-52).move(0, 0.9922, -0.5143)


@part('body', PAINTED, faces=360, levels=2)
def tank_ridge() -> Shape:
    """The raised spine down the middle of the tank."""
    spine = outline([(-0.018, -0.330, 0.01), (0.018, -0.330, 0.01), (0.020, -0.235, 0.02), (0.012, -0.224, 0.005), (-0.012, -0.224, 0.005), (-0.020, -0.235, 0.02)])
    return tank().grow(0.0035).hollow(0.008).clip(extrude(spine, 0.9, 1.1, 'y'), 0.002)


# ---- Everything that turns with the bars ---------------------------------------------------------

def on_fork(along: float, x: float = 0.1) -> tuple[float, float, float]:
    """A spot on the fork leg: 0 at the axle, 1 at the top clamp."""
    return x, 0.3 + 0.64 * along, -0.71 + 0.31 * along


@part('steering', BRONZE, faces=620, both=True, voxel=0.0014)
def fork_tubes() -> Shape:
    leg = tube([on_fork(0.34), on_fork(1.0)], 0.0265, bend=False)
    lip = tube([on_fork(0.335), on_fork(0.365)], 0.0292, bend=False)
    step = tube([on_fork(0.60), on_fork(0.90)], 0.0280, bend=False)
    return join_all([leg, lip, step], 0.0015)


@part('steering', CHROME, faces=160, both=True)
def fork_sliders() -> Shape:
    return tube([on_fork(0.06), on_fork(0.36)], 0.0205, bend=False)


@part('steering', TRIM, faces=140, both=True, voxel=0.0014, levels=2)
def fork_caps() -> Shape:
    return tube([on_fork(1.0), on_fork(1.018)], 0.0215, bend=False).join(tube([on_fork(1.0), on_fork(1.036)], 0.0105, bend=False), 0.002)


@part('steering', ALLOY, faces=700, both=True, voxel=0.0014)
def fork_feet() -> Shape:
    clamp = tube([on_fork(0.0), on_fork(0.12)], [0.027, 0.0245], bend=False)
    eye_ring = disc(0.031, 0.076, 0.124, 'x', 0.004).move(0, 0.3, -0.71)
    lug = extrude(outline([(-0.690, 0.330, 0.01), (-0.660, 0.410, 0.01), (-0.622, 0.430, 0.01), (-0.612, 0.405, 0.01), (-0.640, 0.330, 0.01)]), 0.086, 0.104, 'x', 0.003)
    bore = disc(0.0135, 0.112, 0.2, 'x').move(0, 0.3, -0.71)
    return join_all([clamp, eye_ring, lug], 0.006).cut(bore, 0.0015)


@part('steering', BRONZE, faces=700, both=True, voxel=0.0013)
def brake_calipers() -> Shape:
    body = box(0.056, 0.124, 0.050, 0.011)
    body = body.cut(box(0.0135, 0.2, 0.034).move(0, 0, -0.012), 0.002)
    for y in (-0.030, 0.030):
        body = body.join(disc(0.0185, 0.012, 0.0315, 'x', 0.004).move(0, y, -0.002), 0.003)
        body = body.join(disc(0.0185, -0.0315, -0.012, 'x', 0.004).move(0, y, -0.002), 0.003)
    window = box(0.030, 0.030, 0.12, 0.006)
    return body.cut(window, 0.003).turn(x=-31).move(0.0735, 0.372, -0.588)


@part('steering', BLACK, faces=460, both=True, voxel=0.0014, levels=2)
def brake_hoses() -> Shape:
    down = tube([(0.080, 0.410, -0.550), (0.118, 0.500, -0.545), (0.134, 0.640, -0.500), (0.112, 0.780, -0.440), (0.060, 0.860, -0.420), (0.0, 0.880, -0.425)], 0.0042)
    up = tube([(0.212, 0.930, -0.415), (0.170, 0.905, -0.455), (0.090, 0.885, -0.450), (0.0, 0.880, -0.430)], 0.0042)
    return down.join(up)


@part('steering', ALLOY, faces=900, voxel=0.0016)
def clamps() -> Shape:
    top = extrude(outline([(-0.140, -0.028, 0.02), (-0.100, 0.034, 0.03), (-0.040, 0.040, 0.03), (0.040, 0.040, 0.03), (0.100, 0.034, 0.03), (0.140, -0.028, 0.02), (0.088, -0.040, 0.02), (0, -0.018, 0.04), (-0.088, -0.040, 0.02)]), -0.011, 0.011, 'y', 0.003)
    top = top.cut(extrude(outline([(-0.062, -0.002, 0.008), (-0.030, 0.018, 0.008), (-0.030, -0.006, 0.008)]), -0.1, 0.1, 'y').mirrored(), 0.002)
    base = extrude(outline([(-0.138, -0.026, 0.02), (-0.100, 0.034, 0.03), (0.100, 0.034, 0.03), (0.138, -0.026, 0.02), (0.090, -0.038, 0.02), (-0.090, -0.038, 0.02)]), -0.020, 0.020, 'y', 0.004)
    nut = disc(0.021, 0.0, 0.020, 'y', 0.002)
    return join_all([top.join(nut, 0.001).turn(x=RAKE).move(0, 0.922, -0.4085), base.turn(x=RAKE).move(0, 0.722, -0.5055)])


@part('steering', SATIN, faces=560, both=True, voxel=0.0014)
def bars() -> Shape:
    clip = tube([on_fork(0.905), on_fork(0.955)], 0.0345, bend=False)
    bar = tube([(0.120, 0.905, -0.4100), (0.290, 0.9330, -0.3650), (0.432, 0.9180, -0.3150)], 0.0112, bend=False)
    pod = box(0.036, 0.040, 0.034, 0.007).turn(y=-20).move(0.262, 0.930, -0.373)
    pump = box(0.058, 0.026, 0.036, 0.006).turn(y=-18).move(0.206, 0.934, -0.402)
    return join_all([clip, bar, pod, pump], 0.004)


@part('steering', GRIP, faces=300, both=True, voxel=0.0014)
def grips() -> Shape:
    grip = tube([(0.292, 0.9328, -0.3642), (0.412, 0.9202, -0.3220)], 0.0165, bend=False)
    return grip.join(tube([(0.288, 0.9332, -0.3656), (0.294, 0.9326, -0.3636)], 0.0230, bend=False), 0.002)


@part('steering', TRIM, faces=240, both=True, voxel=0.0014, levels=2)
def bar_ends() -> Shape:
    return tube([(0.414, 0.9200, -0.3213), (0.438, 0.9174, -0.3130)], [0.0190, 0.0150], bend=False)


@part('steering', FORGED, faces=300, both=True, voxel=0.0013, levels=2)
def levers() -> Shape:
    blade = tube([(0.232, 0.930, -0.408), (0.280, 0.927, -0.432), (0.350, 0.920, -0.420), (0.420, 0.910, -0.386)], [0.0075, 0.0062, 0.0055, 0.0068])
    return blade


@part('steering', SATIN, faces=260, both=True, voxel=0.0014, levels=2)
def lever_guards() -> Shape:
    return tube([(0.436, 0.9176, -0.3140), (0.462, 0.916, -0.372), (0.440, 0.917, -0.436), (0.372, 0.921, -0.458)], [0.0075, 0.0072, 0.0068, 0.0050])


@part('steering', GLASS, faces=140, both=True, levels=2)
def fluid_pots() -> Shape:
    return disc(0.0150, 0.952, 0.974, 'y', 0.004).move(0.200, 0, -0.408).join(tube([(0.200, 0.940, -0.406), (0.200, 0.956, -0.408)], 0.005, bend=False))


@part('steering', PAINTED, faces=1000, voxel=0.0018, lining=(BLACK, lambda: mudguard_skin().grow(-0.0024)))
def front_mudguard() -> Shape:
    side = outline([
        (-1.100, 0.575), (-0.928, 0.470, 0.02), (-0.850, 0.540, 0.1), (-0.770, 0.560, 0.1), (-0.690, 0.520, 0.05), (-0.655, 0.420, 0.02), (-0.600, 0.455, 0.02), (-0.560, 0.500, 0.04),
        (-0.500, 0.440, 0.05), (-0.424, 0.330, 0.012), (-0.398, 0.360, 0.012), (-0.340, 0.560), (-0.500, 0.780), (-0.900, 0.780),
    ])
    return mudguard_skin().hollow(0.004).clip(extrude(side, -0.2, 0.2), 0.0018)


@lru_cache(1)
def mudguard_skin() -> Shape:
    return spun(outline([(0.0, -0.079), (0.285, -0.079, 0.03), (0.322, -0.062, 0.03), (0.333, -0.022, 0.03), (0.336, 0.0, 0.06), (0.333, 0.022, 0.03), (0.322, 0.062, 0.03), (0.285, 0.079, 0.03), (0.0, 0.079)])).move(0, 0.3, -0.71)


# ---- Wheels, drawn around their own axles --------------------------------------------------------

def tyre_mesh(radius: float, half: float) -> list[Mesh]:
    """Sidewall, shoulder and a crown round enough to lean on. Fewer steps for each level of detail."""
    out = []
    for steps, sides in ((13, 72), (7, 36), (5, 20)):
        lean = np.linspace(-1, 1, steps) * 1.28
        depth = min(0.062, half * 0.72)
        crown = np.stack([radius - depth + np.cos(lean) * depth, np.sin(lean) / np.sin(1.28) * half], 1)
        wall = np.array([[0.688, 0.66], [0.700, 0.80], [0.735, 0.955], [0.790, 1.015], [crown[-1, 0] / radius - 0.012, 1.012]]) * [radius, half]
        profile = np.concatenate([wall * [1, -1], crown, wall[::-1]])
        out.append(turned(profile.astype(np.float32), sides))
    return out


@part('front.tyre', TYRE)
def front_tyre() -> list[Mesh]:
    return tyre_mesh(FRONT_RADIUS, FRONT_HALF)


@part('rear.tyre', TYRE)
def rear_tyre() -> list[Mesh]:
    return tyre_mesh(REAR_RADIUS, REAR_HALF)


def barrel(radius: float, half: float) -> Shape:
    r, w = radius * 0.72, half * 0.83
    return spun(outline([(r - 0.006, -w), (r + 0.010, -w, 0.002), (r + 0.010, -w * 0.86, 0.002), (r - 0.016, -w * 0.45, 0.01), (r - 0.016, w * 0.45, 0.01), (r + 0.010, w * 0.86, 0.002),
                         (r + 0.010, w, 0.002), (r - 0.006, w), (r - 0.010, w * 0.80, 0.004), (r - 0.027, w * 0.40, 0.01), (r - 0.027, -w * 0.40, 0.01), (r - 0.010, -w * 0.80, 0.004)]))


@part('front.tyre', SATIN, faces=1500, voxel=0.0018)
def front_rim() -> Shape:
    return barrel(FRONT_RADIUS, FRONT_HALF)


@part('rear.tyre', SATIN, faces=1500, voxel=0.0018)
def rear_rim() -> Shape:
    return barrel(REAR_RADIUS, REAR_HALF)


def rim_stripe(radius: float, half: float) -> Shape:
    r, w = radius * 0.72, half * 0.83
    stripe = [spun(outline([(r - 0.0065, side * (w + 0.0008)), (r + 0.0065, side * (w + 0.0008)), (r + 0.0065, side * (w - 0.003)), (r - 0.0065, side * (w - 0.003))])) for side in (-1, 1)]
    return stripe[0].join(stripe[1])


@part('front.tyre', TRIM, faces=560, voxel=0.0016)
def front_stripe() -> Shape:
    return rim_stripe(FRONT_RADIUS, FRONT_HALF)


@part('rear.tyre', TRIM, faces=560, voxel=0.0016)
def rear_stripe() -> Shape:
    return rim_stripe(REAR_RADIUS, REAR_HALF)


def star(radius: float, half: float, hub: float) -> Shape:
    """Five split spokes that swell into the hub and the rim."""
    rim = radius * 0.72 - 0.020
    arms = []
    for i in range(5):
        for lean in (-1, 1):
            a = i / 5 * 2 * np.pi
            tip = a + lean * 0.20
            arms.append(tube([(half * 0.22, np.cos(a) * hub * 0.8, np.sin(a) * hub * 0.8), (half * 0.10, np.cos(a + lean * 0.07) * rim * 0.55, np.sin(a + lean * 0.07) * rim * 0.55), (0, np.cos(tip) * rim, np.sin(tip) * rim)], [0.0155, 0.0095, 0.0125]))
    middle = disc(hub, -half * 0.62, half * 0.62, 'x', 0.008).join(disc(hub * 0.62, -half * 0.98, half * 0.98, 'x', 0.004), 0.006)
    return join_all([middle, *arms], 0.010).cut(disc(0.0135, -1, 1, 'x'), 0.002)


@part('front.spokes', SATIN, faces=2200, voxel=0.0018)
def front_spokes() -> Shape:
    return star(FRONT_RADIUS, FRONT_HALF, 0.040)


@part('rear.spokes', SATIN, faces=2200, voxel=0.0018)
def rear_spokes() -> Shape:
    return star(REAR_RADIUS, REAR_HALF, 0.050)


def wavy_disc(radius: float, start: float, end: float, waves: int, height: float) -> Shape:
    """A flat ring whose edge ripples, for brake discs and sprocket teeth."""
    middle, half = (start + end) / 2, (end - start) / 2
    def far(p: np.ndarray) -> np.ndarray:
        edge = radius - height * (0.5 + 0.5 * np.cos(np.arctan2(p[:, 2], p[:, 1]) * waves))
        return meet_in(np.hypot(p[:, 1], p[:, 2]) - edge, np.abs(p[:, 0] - middle) - half, 0.0006)
    return solid(far, (start, -radius, -radius), (end, radius, radius))


def brake_disc(radius: float, at: float, holes: int) -> Shape:
    """A drilled disc with a wavy edge."""
    ring = wavy_disc(radius, at - 0.0028, at + 0.0028, 10, 0.005).cut(disc(radius * 0.68, -1, 1, 'x'), 0.0006)
    def drilled(p: np.ndarray) -> np.ndarray:
        # Every hole is the same hole, turned round the axle.
        step = 2 * np.pi / holes
        r, angle = np.hypot(p[:, 1], p[:, 2]), np.arctan2(p[:, 2], p[:, 1])
        nearest = np.full(len(p), 1e3, np.float32)
        for share, offset in ((0.76, 0.0), (0.885, 0.5)):
            turn = (angle / step + offset) % 1.0 - 0.5
            nearest = np.minimum(nearest, np.hypot(r * np.cos(turn * step) - radius * share, r * np.sin(turn * step)) - 0.0042)
        return nearest
    return ring.cut(solid(drilled, ring.low, ring.high), 0.0006)


@part('front.disc', FORGED, faces=2600, voxel=0.0014, levels=2, both=True)
def front_discs() -> Shape:
    return brake_disc(0.155, 0.0735, 16)


@part('front.disc', ANODISED, faces=600, voxel=0.0016, levels=2, both=True)
def front_carriers() -> Shape:
    ring = disc(0.112, 0.0705, 0.0765, 'x', 0.001).cut(disc(0.098, -1, 1, 'x'), 0.001)
    arms = [box(0.006, 0.078, 0.014, 0.001).move(0, 0.066, 0).turn(x=i * 60).move(0.0735, 0, 0) for i in range(6)]
    hub = disc(0.034, 0.052, 0.0775, 'x', 0.002)
    return join_all([ring, *arms, hub], 0.003).cut(disc(0.0135, -1, 1, 'x'))


@part('rear.disc', FORGED, faces=1600, voxel=0.0014, levels=2)
def rear_disc() -> Shape:
    return brake_disc(0.110, 0.0985, 12).join(disc(0.046, 0.080, 0.1005, 'x', 0.002)).cut(disc(0.0135, -1, 1, 'x'))


@part('rear.disc', BRONZE, faces=1500, voxel=0.0014, levels=2)
def rear_sprocket() -> Shape:
    toothed = wavy_disc(0.105, -0.1145, -0.1095, 40, 0.0065)
    for i in range(5):
        a = i / 5 * 2 * np.pi
        toothed = toothed.cut(disc(0.021, -1, 1, 'x').move(0, np.cos(a) * 0.066, np.sin(a) * 0.066), 0.0015)
    return toothed.join(disc(0.042, -0.1160, -0.080, 'x', 0.003)).cut(disc(0.0135, -1, 1, 'x'))


@part('front.tyre', BLACK, faces=200)
def front_axle() -> Shape:
    return disc(0.0125, -0.118, 0.118, 'x', 0.002)
