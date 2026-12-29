"""What the gang's car, its truck and the boss's rig have in common: wheels, lamps, bolts and warning stripes.

In metres, standing at the origin and facing -Z. Wheels are one metre high, with their outer face at X = 0.
"""

from __future__ import annotations

from dataclasses import dataclass
from functools import partial
from typing import Sequence

import numpy as np

from finishes import ACCENT, COLORS, GOLD, HEAT, PAINT, Finish
from meshing import Mesh, facing_out, merge, planted, studs, swept, turned
from parts import Stand
from shapes import AXES, Shape, box, disc, extrude, join_all, outline, rotation, solid, spun, tube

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
    return [studs(list(places), size, size * 0.7, 6)]


def stripes(plate: Shape, along: int, up: int, pitch: float = 0.34, lean: float = 1.0, lift: float = 0.003) -> Shape:
    """Slanted warning stripes, laid over a plate. `along` and `up` are the axes they run across: 0, 1 or 2."""
    skin = plate.grow(lift)
    size = pitch / float(np.hypot(1, lean))
    def band(p: np.ndarray) -> np.ndarray:
        return (np.abs((p[:, along] + lean * p[:, up]) / pitch % 1 - 0.5) - 0.25) * size
    return skin.clip(solid(band, skin.low, skin.high), 0.002)


def _beyond(flat: np.ndarray, way: np.ndarray, start: float) -> np.ndarray:
    """The part of a flat outline that lies further along `way` than `start`."""
    far = flat @ way - start
    out = []
    for here, there, a, b in zip(flat, np.roll(flat, -1, 0), far, np.roll(far, -1)):
        if a >= 0:
            out.append(here)
        if (a >= 0) != (b >= 0):
            out.append(here + (there - here) * a / (a - b))
    return np.array(out)


def decals(*panels: tuple[Sequence[tuple[float, float]], str, float, int], pitch: float = 0.36, lean: float = 1.0) -> list[Mesh]:
    """Slanted warning stripes painted on flat panels, a few triangles each.

    A panel is its outline, which must bulge outwards at every corner, the axis it is drawn across, where it sits on that axis, and which way it faces: 1 or -1.
    """
    way = np.array([1, lean])
    out = []
    for corners, across, at, facing in panels:
        flat = np.array(corners, float)
        u, w, t = AXES[across]
        reach = flat @ way / pitch
        for i in range(int(np.floor(reach.min())), int(np.ceil(reach.max()))):
            band = _beyond(flat, way, i * pitch)
            band = _beyond(band, -way, -(i + 0.5) * pitch) if len(band) else band
            if len(band) < 3:
                continue
            points, normals = np.zeros((2, len(band), 3), np.float32)
            points[:, u], points[:, w], points[:, t], normals[:, t] = band[:, 0], band[:, 1], at, facing
            fan = np.stack([np.zeros(len(band) - 2, np.int32), np.arange(1, len(band) - 1), np.arange(2, len(band))], 1).astype(np.int32)
            out.append(facing_out(Mesh(points, normals, fan)))
    return [merge(out)] * 3


def _rounded(path: Sequence[Spot], bend: float, turns: int) -> np.ndarray:
    corners = np.array(path, float)
    if not bend:
        return corners
    out = [corners[:1]]
    for before, here, after in zip(corners, corners[1:], corners[2:]):
        start, end = (here + (to - here) * min(bend / np.linalg.norm(to - here), 0.45) for to in (before, after))
        t = np.linspace(0, 1, turns + 1)[:, None]
        out.append(start * (1 - t) ** 2 + here * 2 * t * (1 - t) + end * t ** 2)
    return np.concatenate([*out, corners[-1:]])


def piping(paths: Sequence[Sequence[Spot]], radius: float, bend: float = 0.12) -> list[Mesh]:
    """Round bars that run straight between soft corners. Long thin things come out cleaner this way than from clay."""
    return [merge([swept(_rounded(path, bend, turns), radius, sides) for path in paths]) for sides, turns in ((10, 5), (6, 3), (4, 2))]


def spikes(places: Sequence[tuple[Spot, Spot]], length: float, radius: float) -> list[Mesh]:
    """Steel points. Each place is a spot and the way the point faces."""
    return [planted(turned(np.array([(radius, 0), (radius * 0.06, length), (0.0005, length)], np.float32), sides, 'y'), list(places)) for sides in (8, 5)]


def placed(mesh: Mesh, at: Spot = (0, 0, 0), turn: Spot = (0, 0, 0)) -> Mesh:
    """Turned the way shapes turn, and then moved."""
    spin = rotation(*turn).T
    return Mesh(mesh.points @ spin + np.array(at, np.float32), mesh.normals @ spin, mesh.faces)


def _prism(corners: np.ndarray, start: float, end: float, across: str, edge: float) -> Mesh:
    """A flat outline given thickness, with its edges taken off. Light runs over the bevels as if they were round, and the flat sides stay flat.

    The outline must bulge outwards at every corner.
    """
    u, w, t = AXES[across]
    count, sides = len(corners), np.arange(len(corners))
    along = np.roll(corners, -1, 0) - corners
    along /= np.linalg.norm(along, axis=1, keepdims=True)
    out = np.stack([along[:, 1], -along[:, 0]], 1)
    out *= np.sign((out * (corners - corners.mean(0))).sum(1))[:, None]
    # Every side has four corners of its own, and so do both ends. The bevels run between them.
    places = np.concatenate([corners + along * edge, np.roll(corners, -1, 0) - along * edge, corners + (along - np.roll(along, 1, 0)) * edge])
    points, normals = np.zeros((2, 2, count * 3, 3), np.float32)
    points[..., [u, w]] = places
    normals[:, :count * 2, [u, w]] = np.tile(out, (2, 1))
    for i, (at, way) in enumerate(((start, -1), (end, 1))):
        points[i, :count * 2, t], points[i, count * 2:, t], normals[i, count * 2:, t] = at - way * edge, at, way
    after, other = (sides + 1) % count, count * 3
    first, last, rim = sides, sides + count, sides + count * 2
    quads = [(first, last, last + other, first + other), (last, first[after], first[after] + other, last + other)]
    quads += [(first + end, last + end, rim[after] + end, rim + end) for end in (0, other)]
    faces = [np.stack([q[a], q[b], q[c]], 1) for q in quads for a, b, c in ((0, 1, 2), (0, 2, 3))]
    faces += [np.stack([last + end, first[after] + end, rim[after] + end], 1) for end in (0, other)]
    faces += [np.stack([np.full(count - 2, rim[0]), rim[1:-1], rim[2:]], 1) + end for end in (0, other)]
    points, normals, faces = points.reshape(-1, 3), normals.reshape(-1, 3), np.concatenate(faces).astype(np.int32)
    corner = points[faces]
    flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
    faces[(flat * normals[faces].sum(1)).sum(1) < 0] = faces[(flat * normals[faces].sum(1)).sum(1) < 0][:, ::-1]
    return Mesh(points, normals, faces[np.linalg.norm(flat, axis=1) > 1e-10])


def plates(*cuts: tuple[Sequence[tuple[float, float]], float, float, str], edge: float = 0.012) -> list[Mesh]:
    """Like `slab`, for outlines that bulge outwards at every corner. Exact, and only a few triangles. Far away they lose their bevels."""
    return [merge([_prism(np.array(corners, float), start, end, across, bevel) for corners, start, end, across in cuts]) for bevel in (edge, edge, 0)]


def blocks(*boxes: tuple[Spot, Spot] | tuple[Spot, Spot, Spot], edge: float = 0.012) -> list[Mesh]:
    """Beams and boxes: the size of each, where its middle is, and how it is turned."""
    def box_of(width: float, height: float, depth: float, bevel: float) -> Mesh:
        return _prism(np.array([(-width, -height), (width, -height), (width, height), (-width, height)], float) / 2, -depth / 2, depth / 2, 'z', bevel)
    return [merge([placed(box_of(*size, bevel), *where) for size, *where in boxes]) for bevel in (edge, edge, 0)]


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


def tyre(half: float, rim: float, sides: int = 56, grooves: int = 4) -> list[Mesh]:
    """A square-shouldered tyre with grooves. `half` is half its width, `rim` the radius where the metal starts."""
    out = []
    for grooves, sides in ((grooves, sides), (grooves // 2, sides * 4 // 7), (0, sides * 2 // 7)):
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


def lathe(sides: int, *runs: Sequence[tuple[float, float]], at: Spot = (0, 0, 0), axis: str = 'x') -> Mesh:
    """Something round, spun from outlines of (radius, along the axis). Every run stays smooth, and there is an edge where two runs meet."""
    return merge([turned(np.array(run, np.float32), sides, axis, at) for run in runs])


def spike(length: float, radius: float) -> Shape:
    """A steel point that faces +X."""
    return tube([(-0.02, 0, 0), (0, 0, 0), (length, 0, 0)], [radius, radius, 0.006], bend=False).join(disc(radius * 1.5, -0.02, 0.012, 'x', 0.006), 0.01)


__all__ = [
    'HOT', 'WARPAINT', 'Axle', 'Shape', 'blocks', 'bolts', 'box', 'copies', 'cutout', 'decals', 'dish', 'lamp_glass', 'lamp_ring', 'lathe', 'nuts', 'painted', 'pipe', 'piping',
    'placed', 'plates', 'ring_of', 'rod', 'slab', 'spike', 'spikes', 'stripes', 'tyre', 'wheels',
]
