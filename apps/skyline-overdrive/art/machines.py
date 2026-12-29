"""What the gang's car, its truck and the boss's rig have in common: wheels, lamps, bolts and warning stripes.

In metres, standing at the origin and facing -Z. Wheels are one metre high, with their outer face at X = 0.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import partial
from typing import Sequence

import numpy as np

from finishes import ACCENT, COLORS, GOLD, HEAT, PAINT, Finish
from meshing import Mesh, merge, studs, turned
from parts import Stand
from shapes import Shape, box, disc, extrude, join_all, outline, solid, spun, tube

Spot = tuple[float, float, float]

# A second coat, brushed on by hand.
WARPAINT = Finish(GOLD, 0.5, 0.05)
# Burning fuel, and the lamps that flash before something bad happens.
HOT = Finish(HEAT, 0.4, 0, 3)


def linear(code: str) -> tuple[float, float, float]:
    """A web colour, the way light adds up."""
    return tuple(((int(code[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))


def painted(paint: str, accent: str, second: str) -> dict[int, tuple[float, float, float]]:
    """What the game paints it, for judging it in Blender."""
    return COLORS | {PAINT: linear(paint), ACCENT: linear(accent), GOLD: linear(second)}


# Corners this big need fewer steps than the ones on a bike.
cutout = partial(outline, step=0.008)
pipe = partial(tube, step=0.03)


def slab(points: Sequence[tuple[float, ...]], start: float, end: float, across: str = 'x', edge: float = 0.008) -> Shape:
    """A plate cut from a drawing. The third number of a point rounds that corner."""
    return extrude(cutout(points), start, end, across, edge)


def rod(start: Spot, end: Spot, radius: float) -> Shape:
    return tube([start, end], radius, bend=False)


def bolts(places: Sequence[tuple[Spot, Spot]], size: float = 0.016) -> list[Mesh]:
    """Bolt heads. Each place is a spot and the way the bolt faces."""
    return [studs(list(places), size, size * 0.7)]


def stripes(plate: Shape, along: int, up: int, pitch: float = 0.34, lean: float = 1.0, lift: float = 0.003) -> Shape:
    """Slanted warning stripes, laid over a plate. `along` and `up` are the axes they run across: 0, 1 or 2."""
    skin = plate.grow(lift)
    size = pitch / float(np.hypot(1, lean))
    def band(p: np.ndarray) -> np.ndarray:
        return (np.abs((p[:, along] + lean * p[:, up]) / pitch % 1 - 0.5) - 0.25) * size
    return skin.clip(solid(band, skin.low, skin.high), 0.002)


def copies(levels: Sequence[Mesh], places: Sequence[Spot]) -> list[Mesh]:
    """The same mesh in many places, at every level of detail."""
    return [merge([Mesh(mesh.points + np.array(at, np.float32), mesh.normals, mesh.faces) for at in places]) for mesh in levels]


def lamp_ring(radius: float, at: Spot, depth: float = 0.05) -> Shape:
    """The hood around a round lamp that faces forwards."""
    x, y, z = at
    return disc(radius, z, z + depth, 'z', 0.006).cut(disc(radius * 0.86, z - 0.01, z + depth * 0.5, 'z'), 0.003).move(x, y, 0)


def lamp_glass(radius: float, at: Spot, depth: float = 0.05) -> Shape:
    x, y, z = at
    return disc(radius * 0.84, z + depth * 0.2, z + depth * 0.45, 'z', 0.008).move(x, y, 0)


# ---- Wheels --------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Axle:
    """Metres behind the middle, from the middle out to the face of the tyre, and how high the axle is."""

    z: float
    outside: float
    radius: float
    steers: bool = False

    def stands(self) -> list[Stand]:
        return [Stand((side * self.outside, self.radius, self.z), self.radius * 2, side < 0) for side in (1, -1)]


def wheels(axles: Sequence[Axle]) -> dict[str, list[Stand]]:
    return {'wheel': [stand for axle in axles for stand in axle.stands()]}


def tyre(half: float, rim: float, lugs: float = 0.0) -> list[Mesh]:
    """A square-shouldered tyre with grooves. `half` is half its width, `rim` the radius where the metal starts."""
    out = []
    for grooves, sides in ((4, 56), (2, 32), (0, 18)):
        tread = [(0.485, -half), (0.5, -half * 0.86)]
        for i in range(grooves):
            x = half * 0.86 * ((i + 0.5) / grooves * 2 - 1)
            tread += [(0.5, x - 0.012), (0.484, x - 0.007), (0.484, x + 0.007), (0.5, x + 0.012)]
        tread += [(0.5, half * 0.86), (0.485, half)]
        wall = [(rim, half * 0.86), (rim + 0.02, half * 0.97), ((rim + 0.5) / 2, half * 1.04)]
        profile = np.array([*[(r, -x) for r, x in wall], *tread, *reversed(wall)], np.float32)
        out.append(turned(profile, sides, at=(-half, 0, 0)))
    return out


def dish(half: float, rim: float, deep: float) -> Shape:
    """The metal inside the tyre: a lip, then a wall that drops to the plate the bolts go through."""
    profile = cutout([
        (0.0, -deep - 0.03), (rim * 0.62, -deep - 0.03, 0.02), (rim * 0.80, -deep * 0.8, 0.02), (rim - 0.018, -0.022, 0.006), (rim - 0.012, 0.004, 0.004), (rim + 0.012, 0.004, 0.004),
        (rim + 0.012, -half * 2 + 0.02), (rim - 0.02, -half * 2 + 0.02), (rim - 0.04, -deep - 0.09), (0.0, -deep - 0.10),
    ])
    return spun(profile)


def ring_of(shape: Shape, count: int, offset: float = 0.0) -> Shape:
    """The same shape all the way round the axle."""
    return join_all([shape.turn(x=(i + offset) * 360 / count) for i in range(count)])


def nuts(count: int, radius: float, x: float, size: float) -> list[Mesh]:
    turns = np.arange(count) / count * 2 * np.pi
    return bolts([((x, float(np.cos(a)) * radius, float(np.sin(a)) * radius), (1, 0, 0)) for a in turns], size)


def spike(length: float, radius: float) -> Shape:
    """A steel point that faces +X."""
    return tube([(-0.02, 0, 0), (0, 0, 0), (length, 0, 0)], [radius, radius, 0.006], bend=False).join(disc(radius * 1.5, -0.02, 0.012, 'x', 0.006), 0.01)


__all__ = ['HOT', 'WARPAINT', 'Axle', 'Shape', 'bolts', 'box', 'copies', 'cutout', 'dish', 'lamp_glass', 'lamp_ring', 'nuts', 'painted', 'pipe', 'ring_of', 'rod', 'slab', 'spike', 'stripes', 'tyre', 'wheels']
