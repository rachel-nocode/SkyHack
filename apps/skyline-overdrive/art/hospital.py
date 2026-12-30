"""The arrivals hall of the hospital, where the road ends: white ribs, warm oak, and the sun coming up behind a window as tall as the hall.

The rider comes in at z = 0. The window is at END, and outside it lies a terrace over the clouds.
"""

from __future__ import annotations

from typing import Iterator

import numpy as np

from finishes import Finish
from machines import linear
from meshing import Mesh
from parts import Stand
from halls import BOARDS, TERRAZZO, Sheet, between, crate, drawn, drum, flat, mirrored, moved

WHITE, CORAL, STONE, METAL, OAK, LEAF, LAMP, TEAL = range(8)
# What the game paints it. The colours in `hospital.ts` come in the same order.
COLORS = dict(enumerate(map(linear, ('#efebe4', '#ff5a45', '#c9c0b4', '#b9b4ac', '#b98d5c', '#6f8f4e', '#ffe2b8', '#3fb0ac'))))

PLASTER = Finish(WHITE, 0.6)
FLOOR = Finish(STONE, 0.1, 0, 0, TERRAZZO)
WOOD = Finish(OAK, 0.5, 0, 0, BOARDS)
BENCH = Finish(OAK, 0.4)
FRAME = Finish(WHITE, 0.4)
INLAY = Finish(METAL, 0.25, 0.8)
CLOTH = Finish(TEAL, 0.8)
GREEN = Finish(LEAF, 0.7)
SOIL = Finish(OAK, 0.9)
LINE = Finish(CORAL, 0.3, 0, 1.2)
WARM = Finish(LAMP, 0.4, 0, 5)
SOFT = Finish(LAMP, 0.4, 0, 2.2)
COVE = Finish(LAMP, 0.4, 0, 6)
SKY = Finish(WHITE, 0.4, 0, 1.5)
SIGN = Finish(CORAL, 0.4, 0, 4)
MINT = Finish(TEAL, 0.4, 0, 1.4)

# Half the width of the hall, the height where its walls start to lean in, and its highest point.
HALF, SHOULDER, TOP = 12.6, 5.0, 13.4
START, END = 2.0, -86.0
# A rib every few metres, from the way in to the window.
PITCH, THICK = 8.5, 0.62
RIBS = [-0.9 - PITCH * i for i in range(11)]
# Far from where the rider stops, a rough idea of the light is enough.
SHARP_FROM = -40.0
# Half the opening of the skylight along the top, in radians.
SLOT = np.radians(10)


def sharpness(z: float) -> float:
    return 1.0 if z < SHARP_FROM else 0.45


# ---- Ribs and vault ------------------------------------------------------------------------------

def vault(angle: np.ndarray | float, inset: np.ndarray | float = 0.0) -> np.ndarray:
    """Spots on the arch, from the right shoulder at 0 to the left one at pi."""
    return np.stack([(HALF - inset) * np.cos(angle), SHOULDER + (TOP - SHOULDER - inset) * np.sin(angle)], -1)


def arch(z: float, deep: float = 0.0, steps: int = 30) -> np.ndarray:
    """The whole arch from the floor on the right to the floor on the left. `deep` ribs get slimmer towards the top."""
    angle = np.linspace(0, np.pi, steps + 1)
    inset = deep * (0.62 + 0.38 * np.cos(angle) ** 2)
    feet = np.array([[HALF - deep, 0], [HALF - deep, SHOULDER * 0.5]])
    line = np.concatenate([feet, vault(angle, inset), feet[::-1] * [-1, 1]])
    return np.column_stack([line, np.full(len(line), z)])


def rib(z: float) -> list[Sheet]:
    sharp, near, far = sharpness(z), z + THICK / 2, z - THICK / 2
    deep = 0.85
    return [
        between(arch(near, deep), arch(far, deep), PLASTER, sharp),
        between(arch(near), arch(near, deep), PLASTER, sharp),
        between(arch(far, deep), arch(far), PLASTER, sharp),
        between(arch(z + 0.055, deep + 0.012), arch(z - 0.055, deep + 0.012), WARM, 0.3),
    ]


def ceiling(start: float, end: float) -> list[Sheet]:
    """Oak between two ribs, a shelf that hides a row of lamps, and a slot full of sky."""
    sharp = sharpness(end)
    half = np.pi / 2
    oak = [drawn(vault(np.linspace(a, b, 10)), start, end, WOOD, sharp) for a, b in ((0, half - SLOT), (half + SLOT, np.pi))]
    edge, rim = vault(half - SLOT)
    slot = [
        drawn([(edge, rim), (edge, rim + 0.7)], start, end, PLASTER, sharp), drawn([(-edge, rim + 0.7), (-edge, rim)], start, end, PLASTER, sharp),
        drawn([(edge, rim + 0.7), (-edge, rim + 0.7)], start, end, SKY, 0.3),
    ]
    inside = HALF - 0.8
    shelf = [
        drawn([(HALF, SHOULDER - 0.3), (inside, SHOULDER - 0.3)], start, end, PLASTER, sharp),
        drawn([(inside, SHOULDER - 0.3), (inside, SHOULDER)], start, end, PLASTER, sharp),
        drawn([(inside, SHOULDER), (HALF, SHOULDER)], start, end, PLASTER, sharp),
        drawn([(HALF - 0.42, SHOULDER + 0.02), (HALF - 0.12, SHOULDER + 0.02)], start, end, COVE, 0.3),
    ]
    return oak + slot + mirrored(shelf)


# ---- What is behind the arches -------------------------------------------------------------------

CLEAR = 4.3
DEEP = 4.6


def posts(start: float, end: float, count: int, high: float = CLEAR, skip: tuple[int, ...] = ()) -> list[Sheet]:
    """The frame of a glass wall on the right side of the hall."""
    spots = np.linspace(start, end, count + 1)
    out = [sheet for i, z in enumerate(spots) if i not in skip for sheet in crate((HALF - 0.05, 0, z - 0.045), (HALF + 0.07, high, z + 0.045), FRAME, 'xzZ', sharpness(z))]
    return out + crate((HALF - 0.05, high - 0.1, end), (HALF + 0.07, high, start), FRAME, 'xy', sharpness(end))


def shell(start: float, end: float, back: Finish = PLASTER, deep: float = DEEP) -> list[Sheet]:
    """An empty room behind the wall on the right, with lamps in its ceiling."""
    sharp, long, far = sharpness(end), start - end, HALF + deep
    middle = (start + end) / 2
    lamps = [flat((HALF + deep * share - 0.13, CLEAR - 0.02, end + 1.0), (0.26, 0, 0), (0, 0, long - 2.0), SOFT, 0.3) for share in (0.32, 0.74)]
    return [
        flat((HALF, 0, start), (deep, 0, 0), (0, 0, -long), FLOOR, sharp), flat((HALF, CLEAR, end), (deep, 0, 0), (0, 0, long), PLASTER, sharp),
        flat((far, 0, end), (0, 0, long), (0, CLEAR, 0), back, sharp),
        flat((HALF, 0, end), (deep, 0, 0), (0, CLEAR, 0), PLASTER, sharp), flat((far, 0, start), (-deep, 0, 0), (0, CLEAR, 0), PLASTER, sharp),
        # The wall above the opening.
        flat((HALF, CLEAR, end), (0, 0, long), (0, SHOULDER - 0.3 - CLEAR, 0), PLASTER, sharp), *lamps,
    ] if middle else []


def plant(at: tuple[float, float, float], high: float, seed: int, pot: float = 0.34) -> list[Sheet]:
    """A small olive tree in a white pot. Every leaf can be seen from both sides."""
    rng = np.random.default_rng(seed)
    out = [
        drum(at, [(pot * 0.72, 0), (pot, pot * 1.5), (pot * 0.9, pot * 1.5), (pot * 0.86, pot * 1.36)], PLASTER, 14, 0.6),
        drum(at, [(pot * 0.86, pot * 1.36), (0.02, pot * 1.38)], SOIL, 10, 0.3),
        drum(at, [(0.035, pot * 1.3), (0.028, high * 0.62), (0.012, high * 0.86)], SOIL, 6, 0.3),
    ]
    middle = np.array(at) + [0, high * 0.76, 0]
    for _ in range(int(70 * high)):
        way = rng.normal(size=3)
        spot = middle + way / np.linalg.norm(way) * rng.uniform(0.35, 1) ** 0.5 * np.array([0.26, 0.25, 0.26]) * high
        along, side = rng.normal(size=(2, 3))
        along /= np.linalg.norm(along)
        side = np.cross(along, side)
        side /= np.linalg.norm(side)
        long, wide = rng.uniform(0.13, 0.22), rng.uniform(0.045, 0.07)
        leaf = np.array([[spot - side * wide * 0.2, spot + along * long - side * wide * 0.15], [spot + side * wide, spot + along * long + side * wide * 0.15]])
        out += [Sheet(leaf, GREEN, 0.4), Sheet(leaf[::-1], GREEN, 0.4)]
    return out


def bench(x: float, start: float, end: float) -> list[Sheet]:
    """A long seat with a back, for people who wait."""
    return [
        *crate((x - 0.55, 0.40, end), (x, 0.48, start), BENCH, 'xYyzZ', 0.7), *crate((x - 0.10, 0.48, end), (x, 0.92, start), BENCH, 'xYzZ', 0.7),
        *[side for z in (start - 0.4, end + 0.4) for side in crate((x - 0.45, 0, z - 0.04), (x - 0.10, 0.40, z + 0.04), FRAME, 'xzZ', 0.5)],
    ]


def heart(size: float, turns: int = 40) -> np.ndarray:
    """The outline of a heart, `size` metres wide, that starts and ends at its tip."""
    t = np.linspace(np.pi, -np.pi, turns + 1)
    return np.stack([16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)], 1) * size / 32


def band(line: np.ndarray, half: float) -> tuple[np.ndarray, np.ndarray]:
    """Both edges of a flat line that is `half` metres wide on either side, with neat corners."""
    step = np.diff(line, axis=0)
    step /= np.linalg.norm(step, axis=1, keepdims=True)
    side = np.stack([step[:, 1], -step[:, 0]], 1)
    lean = np.concatenate([side[:1], side[:-1] + side[1:], side[-1:]])
    lean /= np.maximum((lean ** 2).sum(1, keepdims=True), 0.5) / np.concatenate([[[1]], np.full((len(side) - 1, 1), 2), [[1]]])
    return line + lean * half, line - lean * half


def painting(far: float, middle: float, seed: int, wide: float = 2.7, low: float = 1.45, high: float = 3.05) -> list[Sheet]:
    """A framed picture of hills at sunrise. No two are the same."""
    rng = np.random.default_rng(seed)
    z = np.linspace(-wide / 2, wide / 2, 17)
    ridge = lambda height, swing: low + height + swing * (np.sin(z * rng.uniform(1.3, 2.1) + rng.uniform(0, 6)) + 0.4 * np.sin(z * rng.uniform(3.2, 4.6) + rng.uniform(0, 6)))
    lines = [np.full(len(z), high), ridge(1.02, 0.13), ridge(0.68, 0.11), ridge(0.34, 0.08), np.full(len(z), low)]
    at = lambda line: np.column_stack([np.full(len(z), far - 0.03), line, middle + z])
    turn = np.linspace(0, -2 * np.pi, 25)[:, None] + np.pi / 2
    radius, sun = np.array([[0.004, 0.2]]), (middle + rng.uniform(-0.8, 0.8), high - 0.38)
    disc = np.stack([np.full((25, 2), far - 0.036), sun[1] + radius * np.sin(turn), sun[0] + radius * np.cos(turn)], -1)
    edge, out = 0.06, (wide / 2 + 0.06)
    return [
        *[between(at(below), at(above), Finish(paint, 0.85), 0.4) for above, below, paint in zip(lines, lines[1:], (LAMP, STONE, TEAL, LEAF))], Sheet(disc, Finish(CORAL, 0.85), 0.4),
        *[side for a, b, c, d in ((low - edge, low, -out, out), (high, high + edge, -out, out), (low, high, -out, -out + edge), (low, high, out - edge, out)) for side in crate((far - 0.08, a, middle + c), (far, b, middle + d), BENCH, 'xyYzZ', 0.3)],
    ]


def waiting(start: float, end: float, seed: int) -> list[Sheet]:
    middle, far = (start + end) / 2, HALF + DEEP
    return [
        *shell(start, end), *posts(start, end, 3), *bench(far - 0.15, middle + 2.4, middle - 1.2), *plant((far - 0.7, 0, middle - 2.4), 2.3, seed),
        *painting(far, middle + 0.6, seed),
    ]


def reception(start: float, end: float) -> list[Sheet]:
    """A long desk, and a heart of light on the oak wall behind it."""
    middle, far = (start + end) / 2, HALF + DEEP
    left, right = band(heart(1.7), 0.05)
    at = lambda line: np.column_stack([np.full(len(line), far - 0.03), line[:, 1] + 2.75, line[:, 0] + middle])
    return [
        *shell(start, end, WOOD), *posts(start, end, 3, skip=(1, 2)), between(at(left), at(right), SIGN, 0.4),
        *crate((HALF + 1.5, 0, middle - 2.7), (HALF + 2.2, 1.06, middle + 2.7), PLASTER, 'xzZ'), *crate((HALF + 1.4, 1.06, middle - 2.8), (HALF + 2.3, 1.12, middle + 2.8), BENCH, 'xYyzZ'),
        flat((HALF + 1.49, 0.10, middle - 2.7), (0, 0, 5.4), (0, 0.07, 0), MINT, 0.3), *plant((far - 0.7, 0, end + 0.8), 2.2, 5),
    ]


def emergency(start: float, end: float) -> list[Sheet]:
    """A wide corridor with its doors open. This is where everybody came running out of."""
    long, deep = start - end, 11.0
    far, sharp = HALF + deep, sharpness(end)
    doors = [side for low, high in ((start - 1.3, start - 0.1), (end + 0.1, end + 1.3)) for side in crate((HALF - 0.14, 0, low), (HALF - 0.08, 3.3, high), Finish(TEAL, 0.2, 0, 0.15), 'xXzZ', 0.6)]
    return [
        *shell(start, end, PLASTER, deep), *posts(start, end, 2, skip=(1,)), *doors,
        *[flat(corner, across, (0, 0.34, 0), Finish(TEAL, 0.5), 0.5) for corner, across in (((HALF, 1.05, end + 0.02), (deep, 0, 0)), ((far, 1.05, start - 0.02), (-deep, 0, 0)))],
        # Two doors at the far end, with light behind their windows.
        *crate((far - 0.10, 0, (start + end) / 2 - 1.5), (far, 2.5, (start + end) / 2 + 1.5), Finish(TEAL, 0.4), 'xYzZ', sharp),
        *[flat((far - 0.12, 1.3, (start + end) / 2 + z), (0, 0, 0.6), (0, 0.8, 0), SOFT, 0.3) for z in (-1.0, 0.4)],
        flat((HALF - 0.02, CLEAR + 0.02, end + 0.2), (0, 0, long - 0.4), (0, 0.10, 0), SIGN, 0.3),
    ]


def garden(start: float, end: float) -> list[Sheet]:
    """Nothing but glass: the terrace and the morning sky."""
    return [*posts(start, end, 3, SHOULDER - 0.3), flat((HALF, 0, start), (TERRACE - HALF, 0, 0), (0, 0, end - start), FLOOR, 0.5)]


# ---- The window, the terrace and the floor -------------------------------------------------------

TERRACE = 17.0
EDGE = END - 9.0


def bar(start: tuple[float, float], end: tuple[float, float], half: float, z: float) -> list[Sheet]:
    """A flat bar of the window frame between two spots, with a thread of light along it."""
    line = np.array([start, end], float)
    left, right = band(line, half)
    at = lambda edge, z: np.column_stack([edge, np.full(len(edge), z)])
    thread = band(line, 0.028)
    return [between(at(left, z), at(right, z), FRAME), between(at(right, z), at(right, z - 0.22), FRAME, 0.7), between(at(left, z - 0.22), at(left, z), FRAME, 0.7), between(at(thread[0], z + 0.012), at(thread[1], z + 0.012), WARM, 0.3)]


def window() -> list[Sheet]:
    """A rising sun, drawn in white bars across the end of the hall."""
    z, foot, hub = END + 0.1, 3.3, 3.2
    out = []
    for angle in np.radians([30, 60, 90, 120, 150]):
        way = np.array([np.cos(angle), np.sin(angle)])
        # Walks out from the middle until it meets the arch.
        far = next(r for r in np.arange(hub, 20, 0.02) if (way[0] * r / HALF) ** 2 + (max(foot + way[1] * r - SHOULDER, 0) / (TOP - SHOULDER)) ** 2 >= 0.985)
        out += bar(tuple([0, foot] + way * hub), tuple([0, foot] + way * far), 0.09, z)
    ring = np.radians(np.linspace(0, 180, 19))
    for a, b in zip(ring, ring[1:]):
        out += bar((hub * np.cos(a), foot + hub * np.sin(a)), (hub * np.cos(b), foot + hub * np.sin(b)), 0.11, z)
    out += bar((HALF, foot), (-HALF, foot), 0.13, z)
    for x in (-9.6, -6.4, -3.2, 3.2, 6.4, 9.6):
        out += bar((x, 0), (x, foot), 0.07, z)
    return out


def terrace() -> list[Sheet]:
    rail = [*crate((-TERRACE, 1.04, EDGE + 0.10), (TERRACE, 1.10, EDGE + 0.18), FRAME, 'yYzZ', 0.4), *[side for x in np.linspace(-TERRACE, TERRACE, 11) for side in crate((x - 0.03, 0, EDGE + 0.11), (x + 0.03, 1.04, EDGE + 0.17), FRAME, 'xXZ', 0.4)]]
    trees = [plant((x, 0, z), high, seed, 0.62) for x, z, high, seed in ((-6.2, END - 5.0, 3.6, 11), (7.6, END - 4.4, 3.2, 12), (-11.0, END - 6.0, 4.0, 13), (12.4, END - 6.2, 3.8, 14))]
    return [flat((-TERRACE, 0, END), (TERRACE * 2, 0, 0), (0, 0, EDGE - END), FLOOR, 0.6), flat((-TERRACE, -0.5, EDGE), (TERRACE * 2, 0, 0), (0, 0.5, 0), PLASTER, 0.2), *rail, *[sheet for tree in trees for sheet in tree]]


# Where the heartbeat jumps, and how: metres along the road, and metres to the right.
BEAT = ((0, 0), (0.9, 0), (1.5, 0.45), (2.1, -1.7), (3.1, 2.3), (3.9, -0.8), (4.5, 0), (5.4, 0))
BEATS = (-6.0, -20.0, -34.0, -48.0)
HEART_AT, HEART_SIZE = -68.0, 6.4


def floor() -> list[Sheet]:
    """Polished stone, two lines of brass, and a heartbeat that leads to a heart."""
    out = []
    for start, end in ((START, SHARP_FROM), (SHARP_FROM, END)):
        for left, right, finish in ((-HALF, -8.65, FLOOR), (-8.65, -8.55, INLAY), (-8.55, 8.55, FLOOR), (8.55, 8.65, INLAY), (8.65, HALF, FLOOR)):
            out.append(drawn([(left, 0), (right, 0)], start, end, finish, sharpness(end) if finish is FLOOR else 0.3))
    path = [(0, START)] + [(x, at - along) for at in BEATS for along, x in BEAT]
    curve = heart(HEART_SIZE)
    # The line runs into the tip of the heart, goes round it once, and stops where it came in.
    path += [(x, HEART_AT - y) for x, y in curve]
    left, right = band(np.array(path), 0.10)
    at = lambda edge: np.column_stack([edge[:, 0], np.full(len(edge), 0.01), edge[:, 1]])
    return out + [between(at(left), at(right), LINE, 0.3)]


def build() -> list[Sheet]:
    """Everything that never moves."""
    out = [*floor(), *window(), *terrace()]
    for z in RIBS:
        out += rib(z)
    right = {0: waiting, 1: waiting, 2: waiting, 3: waiting, 4: waiting, 5: waiting, 6: waiting, 7: lambda a, b, _: reception(a, b), 8: lambda a, b, _: garden(a, b), 9: lambda a, b, _: garden(a, b)}
    left = right | {7: lambda a, b, _: emergency(a, b)}
    for i, (here, there) in enumerate(zip(RIBS, RIBS[1:])):
        start, end = here - THICK / 2, there + THICK / 2
        out += ceiling(start, end)
        out += right[i](start, end, i)
        other = left[i](start, end, i + 20)
        out += mirrored(other)[len(other):]
    return out


# ---- For Blender only ----------------------------------------------------------------------------

# The way to the sun, seen from the hall, and what the game lights the morning with. See the mood `dawn` in `atmosphere.ts`.
SUN = np.array([0.104, 0.169, -0.980])
SUN_POWER = 6.0
# Where the ambulances wait: metres to the right, metres down the hall, and how far they are turned.
AMBULANCES = ((-8.1, -71.5, 152.0), (8.3, -73.5, 24.0))


def furniture() -> Iterator[tuple[str, Mesh, Finish]]:
    """Things that stand in the light without being part of the walls."""
    import parts
    import traffic

    for i, item in enumerate(parts.build(traffic, 'TRAFFIC', 'ambulance')[1]):
        for k, (x, z, turn) in enumerate(AMBULANCES):
            angle = np.radians(turn)
            matrix = np.array([[np.cos(angle), 0, -np.sin(angle)], [0, 1, 0], [np.sin(angle), 0, np.cos(angle)]], np.float32)
            yield f'ambulance {k} {i}', Mesh(item.mesh.points @ matrix + np.array([x, 0, z], np.float32), item.mesh.normals @ matrix, item.mesh.faces), PLASTER


def lights() -> None:
    """The sun, and a sky that goes from pink to blue."""
    import bpy
    from mathutils import Vector

    import studio

    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.color, sun.angle = SUN_POWER, linear('#ffc48a'), np.radians(1.5)
    lamp = bpy.data.objects.new('sun', sun)
    lamp.rotation_euler = Vector(studio.to_blender(-SUN[None])[0]).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(lamp)
    tree = bpy.context.scene.world.node_tree
    where, apart, ramp = (tree.nodes.new(f'ShaderNode{kind}') for kind in ('TexCoord', 'SeparateXYZ', 'ValToRGB'))
    background = tree.nodes['Background']
    tree.links.new(where.outputs['Generated'], apart.inputs[0])
    tree.links.new(apart.outputs['Z'], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], background.inputs[0])
    background.inputs[1].default_value = 1.6
    stops = ramp.color_ramp.elements
    for stop, (at, code) in zip([stops[0], stops[1], stops.new(0.3)], ((0.0, '#ee8f86'), (0.72, '#2f69bd'), (0.3, '#b995c8'))):
        stop.position, stop.color = at, (*linear(code), 1)
