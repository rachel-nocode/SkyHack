"""What makes each rival easy to tell apart from behind: antennae, spikes, a braid, a welder's plate, fins and horns.

Everything here is bolted to the helmet. Spots are measured from the middle of the head.
"""

from __future__ import annotations

import numpy as np
from scipy.interpolate import CubicSpline

from limbs import Wrap, sheet, smooth
from outfit import LIGHT, MATT, PLATE, RUBBER, STEEL_PLATE, STRAP
from meshing import Mesh, studs
from parts import Model
from rider import FACE, HEAD, TOP, on_head, shell
from shapes import Points, Shape, ball, box, disc, extrude, join_all, outline, tube

CRESTS = Model()
part = CRESTS.part


def along(points: list[tuple[float, float, float]], t: float) -> tuple[np.ndarray, np.ndarray]:
    """A spot on a bent line, and the way the line runs there. `t` goes from 0 to 1."""
    p = np.array(points, float)
    curve = CubicSpline(np.linspace(0, 1, len(p)), p, bc_type='natural')
    way = curve(t, 1)
    return curve(t), way / np.linalg.norm(way)


# ---- Moth: two feathered antennae ----------------------------------------------------------------

STEM = [(0.046, 0.120, -0.055), (0.072, 0.205, -0.050), (0.122, 0.285, 0.005), (0.176, 0.318, 0.090), (0.205, 0.305, 0.165)]


@part('crest.antennae', STRAP, faces=2600, voxel=0.0013, both=True, bone='head')
def antennae() -> Shape:
    """A stem with a comb of barbs down both sides, longest in the middle."""
    barbs = [tube(STEM, [0.0078, 0.0068, 0.0056, 0.0042, 0.0022])]
    for t in np.linspace(0.20, 0.96, 17):
        at, way = along(STEM, t)
        long = 0.066 * np.sin(np.pi * (t - 0.08) / 0.98) ** 0.8 + 0.006
        beside = np.cross(way, (0.35, 0.55, -0.76))
        beside /= np.linalg.norm(beside)
        for side in (-1, 1):
            tip = at + (beside * side * 0.86 + way * 0.52) * long
            middle = (at + tip) / 2 + way * -0.006
            barbs.append(tube([tuple(at), tuple(middle), tuple(tip)], [0.0034, 0.0030, 0.0014]))
    return on_head(join_all(barbs, 0.0016))


@part('crest.antennae', PLATE, faces=200, voxel=0.0014, both=True, bone='head', levels=2)
def antennae_mounts() -> Shape:
    return on_head(tube([(0.040, 0.106, -0.056), (0.046, 0.122, -0.055), (0.050, 0.138, -0.0545)], [0.0165, 0.0135, 0.0095]))


# ---- Grit: a mohawk of blades --------------------------------------------------------------------

def crown_spot(turn: float, out: float = 0.0) -> np.ndarray:
    """A spot on the middle line of the helmet. 0 degrees is straight ahead, 90 is the top."""
    way = np.array([0, np.sin(np.radians(turn)), -np.cos(np.radians(turn))])
    reach = np.linspace(0.08, 0.24, 321)
    skin = shell()(np.array(HEAD + way * reach[:, None], np.float32))
    return way * (reach[np.argmin(np.abs(skin))] + out)


@part('crest.spikes', STRAP, faces=2200, voxel=0.0014, bone='head')
def spikes() -> Shape:
    blades = []
    for i, turn in enumerate(np.linspace(36, 128, 7)):
        base, high = crown_spot(turn, -0.006), 0.122 - abs(i - 3.4) * 0.012
        out = base / np.linalg.norm(base)
        back = np.array([0, -out[2], out[1]]) * -1
        tip = base + out * high - back * high * 0.55
        # Seen from the side each one is a shark's tooth. Seen from behind it is a thin blade.
        root, rear = base + back * 0.021, base - back * 0.024
        belly = base + out * high * 0.52 - back * high * 0.10
        tooth = outline([(root[2], root[1], 0.004), (belly[2] - back[2] * -0.004, belly[1], 0.10), (tip[2], tip[1], 0.0012), (rear[2] + out[2] * 0.012, rear[1] + out[1] * 0.012, 0.012)])
        thin = lambda p, base=base, out=out, high=high: 0.0125 * (1 - 0.86 * np.clip((p[:, 1:] - base[1:].astype(np.float32)) @ out[1:].astype(np.float32) / high, 0, 1))
        flat = extrude(tooth, -0.02, 0.02, 'x', 0.001)
        blades.append(Shape(lambda p, flat=flat, thin=thin: np.maximum(flat(p), (np.abs(p[:, 0]) - thin(p)) * 0.95 + np.maximum(flat(p) + 0.008, 0) * 0.6), flat.low, flat.high))
    return on_head(join_all(blades))


@part('crest.spikes', RUBBER, faces=420, voxel=0.0016, bone='head', levels=2)
def spikes_strip() -> Shape:
    """The rail the blades are screwed to."""
    return sheet(shell(), 0.0075, TOP.cut(outline([(-0.05, -0.110), (0.013, -0.110, 0.006), (0.019, 0.02, 0.05), (0.015, 0.110, 0.006), (-0.05, 0.110)])), lambda p: HEAD[1] + 0.02 - p[:, 1], edge=0.003, deep=0.006)


# ---- Salt and Pepper: a long braid ---------------------------------------------------------------

BRAID = [(0, 0.074, 0.148), (0, 0.092, 0.205), (0, 0.072, 0.300), (0, 0.012, 0.392), (0, -0.066, 0.462)]


@part('crest.tail', STRAP, faces=2400, voxel=0.0015, bone='head')
def braid() -> Shape:
    """Three strands woven over each other."""
    steps, strands = np.linspace(0, 1, 90), []
    for first in range(3):
        path, thick = [], []
        for t in steps:
            at, way = along(BRAID, t)
            up = np.cross(way, (1, 0, 0))
            turn = t * np.pi * 2 * 4.6 + first * np.pi * 2 / 3
            wide = (0.0165 - 0.0055 * t) * min(1, t * 9 + 0.35)
            path.append(tuple(at + np.array([1, 0, 0]) * np.sin(turn) * wide * 1.15 + up * np.sin(turn * 2) * wide * 0.52))
            thick.append((0.0150 - 0.0058 * t) * min(1, 0.72 + t * 4))
        strands.append(tube(path, thick, bend=False))
    end, way = along(BRAID, 1.0)
    tuft = tube([tuple(end), tuple(end + way * 0.040), tuple(end + way * 0.090 + np.array([0, -0.012, 0]))], [0.0120, 0.0165, 0.0020])
    return on_head(join_all(strands, 0.0012).join(tuft, 0.002))


@part('crest.tail', PLATE, faces=420, voxel=0.0014, bone='head', levels=2)
def braid_rings() -> Shape:
    """A socket on the helmet, and a clasp that ties the end."""
    start, first = along(BRAID, 0.0)
    end, last = along(BRAID, 0.985)
    socket = tube([tuple(start - first * 0.020), tuple(start + first * 0.004), tuple(start + first * 0.012)], [0.0270, 0.0245, 0.0205])
    return on_head(socket.join(tube([tuple(end - last * 0.008), tuple(end), tuple(end + last * 0.008)], [0.0150, 0.0158, 0.0150])))


# ---- Anvil: a bucket welded together from steel plate ---------------------------------------------

FACES = 8
# How far the front, the front corners, the sides, the back corners and the back stand from the middle.
WALLS = (0.212, 0.176, 0.146, 0.158, 0.168)


def wall(turn: int) -> tuple[np.ndarray, float]:
    """Which way one wall of the bucket faces, and how far out it stands. 0 is the front."""
    angle = turn * np.pi / 4
    return np.array([np.sin(angle), 0, -np.cos(angle)]), WALLS[turn if turn <= 4 else 8 - turn]


def bucket(p: Points, thin: float = 0.0) -> np.ndarray:
    """Eight walls that lean in towards a flat lid."""
    d = np.full(len(p), -1.0, np.float32)
    for turn in range(FACES):
        way, out = wall(turn)
        d = np.maximum(d, (p @ way.astype(np.float32) + p[:, 1] * 0.10 - out + thin) / 1.005)
        d = np.maximum(d, (p @ way.astype(np.float32) * 0.62 + p[:, 1] - 0.170 - out * 0.36 + thin) / 1.18)
    return np.maximum(d, p[:, 1] - 0.158 + thin)


def corner(turn: int, high: float) -> np.ndarray:
    """Where two walls and a height meet."""
    (a, near), (b, far) = wall(turn), wall((turn + 1) % FACES)
    flat = np.linalg.solve(np.array([a[[0, 2]], b[[0, 2]]]), [near - high * 0.10, far - high * 0.10])
    return np.array([flat[0], high, flat[1]])


def hem(p: Points) -> np.ndarray:
    """The bottom edge, cut higher behind to clear the rider's back."""
    return -(p[:, 1] + 0.128 - np.maximum(p[:, 2], -0.06) * 0.36)


def slots() -> list[Shape]:
    """A slit to see through, and holes to breathe through."""
    holes = [extrude(outline([(-0.110, 0.036, 0.004), (0.110, 0.036, 0.004), (0.104, 0.008, 0.004), (-0.104, 0.008, 0.004)]), -0.30, -0.08, 'z')]
    for x in (-0.045, -0.027, -0.009, 0.009, 0.027, 0.045):
        holes += [disc(0.0052, -0.30, -0.10, 'z').move(x, y, 0) for y in (-0.050, -0.068, -0.086)]
    return holes


@part('crest.block', STEEL_PLATE, faces=2600, voxel=0.0017, bone='head')
def helm() -> Shape:
    holes = slots()

    def far(p: Points) -> np.ndarray:
        d = np.maximum(np.maximum(bucket(p), -bucket(p, 0.0075)), hem(p))
        for hole in holes:
            d = np.maximum(d, -hole(p))
        return d
    seams = [tube([tuple(corner(turn, y) * (0.995, 1, 0.995)) for y in np.linspace(-0.12, 0.128, 5)], 0.0044) for turn in range(FACES)]
    welds = join_all(seams)
    whole = Shape(far, (-0.18, -0.20, -0.24), (0.18, 0.165, 0.20))
    return on_head(Shape(lambda p: np.maximum(np.minimum(whole(p), welds(p)), hem(p) - 0.001), whole.low, whole.high))


@part('crest.block', LIGHT, faces=140, voxel=0.0014, bone='head')
def helm_glow() -> Shape:
    """Behind the slit something is always red hot."""
    lamp = extrude(outline([(-0.112, 0.029), (0.112, 0.029), (0.106, 0.015), (-0.106, 0.015)]), -0.30, -0.10, 'z')
    return on_head(Shape(lambda p: np.maximum(np.maximum(bucket(p, 0.0095), -bucket(p, 0.0125)), lamp(p)), lamp.low, lamp.high))


@part('crest.block', MATT, faces=0, bone='head', levels=2)
def helm_bolts() -> list[Mesh]:
    """Heavy bolts down both edges of every wall."""
    places = []
    for turn in range(FACES):
        way, _ = wall(turn)
        # The strip of paint on the back already has its own.
        for y in (0.106, 0.056) if turn == 4 else (0.106, 0.056, -0.045) if turn in (3, 5) else (0.106, 0.056, -0.072):
            a, b = corner((turn - 1) % FACES, y), corner(turn, y)
            across = (b - a) / np.linalg.norm(b - a)
            places += [(tuple(HEAD + spot), tuple(way + np.array([0, 0.10, 0]))) for spot in (a + across * 0.016, b - across * 0.016)]
    return [studs(places, 0.0072, 0.0052, sides) for sides in (8, 5)]


@part('crest.block', STRAP, faces=500, voxel=0.0015, bone='head', levels=2)
def helm_patch() -> Shape:
    """A painted plate on the back, so he is easy to spot from behind."""
    piece = extrude(outline([(-0.036, 0.090, 0.005), (0.036, 0.090, 0.005), (0.040, 0.000, 0.005), (0.0, -0.040, 0.005), (-0.040, 0.000, 0.005)]), 0.05, 0.24, 'z')
    return on_head(Shape(lambda p: np.maximum(np.maximum(bucket(p) - 0.0045, -bucket(p) - 0.003), piece(p)), piece.low, piece.high))


# ---- Flare: three racing fins --------------------------------------------------------------------

def fin(scale: float, lift: float) -> Shape:
    """A thin blade with a hooked tip, drawn from the side."""
    points = [(-0.092, 0.100, 0.01), (-0.020, 0.158, 0.12), (0.070, 0.222, 0.10), (0.172, 0.262, 0.0012), (0.132, 0.206, 0.05), (0.116, 0.150, 0.05), (0.124, 0.096, 0.01), (0.000, 0.080, 0.01)]
    side = outline([(z, 0.112 + (y - 0.112) * scale + lift, *r) for z, y, *r in points])
    rim = Wrap(lambda p: p[:, 2], lambda p: p[:, 1]).cut(side)
    flat = extrude(side, -0.0085, 0.0085, 'x', 0.0008)
    # Ground to an edge all the way round.
    return Shape(lambda p: np.maximum(flat(p), (np.abs(p[:, 0]) - 0.0066 + np.maximum(rim(p) + 0.016, 0) * 0.32) * 0.95), flat.low, flat.high)


@part('crest.fins', STRAP, faces=1300, voxel=0.0013, bone='head')
def fins() -> Shape:
    side = fin(0.72, -0.012).turn(z=-16).move(0.036, -0.004, 0.006)
    return on_head(fin(1.0, 0.0).join(side.mirrored()))


@part('crest.fins', LIGHT, faces=160, voxel=0.0012, bone='head')
def fin_light() -> Shape:
    """A strip up the back edge of the middle fin."""
    return on_head(tube([(0, 0.116, 0.1235), (0, 0.150, 0.1190), (0, 0.184, 0.1250), (0, 0.216, 0.1410)], [0.0040, 0.0040, 0.0038, 0.0028]))


# ---- Vesper: horns and war paint -----------------------------------------------------------------

HORN = [(0.096, 0.076, -0.030), (0.150, 0.120, -0.034), (0.186, 0.196, 0.000), (0.176, 0.284, 0.064), (0.132, 0.342, 0.142)]


@part('crest.horns', STRAP, faces=1700, voxel=0.0014, both=True, bone='head')
def horns() -> Shape:
    """Ridged at the root and polished smooth towards the tip."""
    steps = np.linspace(0, 1, 120)
    path = [tuple(along(HORN, t)[0]) for t in steps]
    thick = [(0.0330 * (1 - t) ** 0.72 + 0.0008) + 0.0022 * (1 - smooth(0.42, 0.66, np.array(t))) * (abs(np.sin(t * np.pi * 15)) ** 0.6 - 0.5) for t in steps]
    return on_head(tube(path, thick, bend=False))


@part('crest.horns', PLATE, faces=320, voxel=0.0014, both=True, bone='head', levels=2)
def horn_rings() -> Shape:
    start, way = along(HORN, 0.10)
    return on_head(tube([tuple(start - way * 0.012), tuple(start), tuple(start + way * 0.009)], [0.0400, 0.0385, 0.0345]))


@part('crest.horns', LIGHT, faces=260, voxel=0.0012, both=True, bone='head')
def war_paint() -> Shape:
    """Two claw marks across each cheek."""
    marks = [outline([(0.150, y, 0.001), (0.262, y + 0.030, 0.004), (0.268, y + 0.022, 0.004), (0.160, y - 0.009, 0.003)]) for y in (-0.044, -0.068)]
    cuts = [FACE.cut(mark) for mark in marks]
    return sheet(shell(), 0.0012, lambda p: np.minimum(cuts[0](p), cuts[1](p)), lambda p: 0.02 - p[:, 0], deep=0.002)
