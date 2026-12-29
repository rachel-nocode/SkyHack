"""Clouds made of real volume: where the vapour is, and how light finds its way through it.

Distances are metres. The viewer stands at the origin, 0 metres high, on a planet of the usual size, so far
clouds sink behind the horizon. Nothing here knows about colour: each picture says how much light from the sun,
from the sky above and from the ground below reaches the eye, and the game multiplies in its own colours.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numba import njit, prange

PLANET = 6_371_000.0
# How much light one metre of the thickest cloud stops.
THICKNESS = 0.045


# ---- Noise ---------------------------------------------------------------------------------------

@njit(inline='always')
def scramble(x: int, y: int, z: int, seed: int) -> int:
    h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (seed * 2654435761)
    h &= 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 0x45D9F3B) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 0x45D9F3B) & 0xFFFFFFFF
    return h ^ (h >> 16)


@njit(inline='always')
def pull(h: int, x: float, y: float, z: float) -> float:
    """The slope of the noise at one lattice corner: one of twelve directions."""
    k = h % 12
    u = x if k < 8 else y
    v = y if k < 4 else z
    return (u if h & 16 else -u) + (v if h & 32 else -v)


@njit(inline='always')
def ease(f: float) -> float:
    return f * f * f * (f * (f * 6 - 15) + 10)


@njit(fastmath=True)
def waves(x: float, y: float, z: float, period: int, seed: int) -> float:
    """Smooth noise from about -1 to 1 that repeats every `period` cells."""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    fx, fy, fz = x - i, y - j, z - k
    sx, sy, sz = ease(fx), ease(fy), ease(fz)
    total = 0.0
    for a in range(2):
        for b in range(2):
            for c in range(2):
                h = scramble((i + a) % period, (j + b) % period, (k + c) % period, seed)
                share = (sx if a else 1 - sx) * (sy if b else 1 - sy) * (sz if c else 1 - sz)
                total += share * pull(h, fx - a, fy - b, fz - c)
    return total


@njit(fastmath=True)
def bubbles(x: float, y: float, z: float, period: int, seed: int) -> float:
    """1 in the middle of a bubble, 0 between bubbles."""
    i, j, k = int(np.floor(x)), int(np.floor(y)), int(np.floor(z))
    nearest = 9.0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                h = scramble((i + a) % period, (j + b) % period, (k + c) % period, seed)
                dx = i + a + (h & 1023) / 1023 - x
                dy = j + b + ((h >> 10) & 1023) / 1023 - y
                dz = k + c + ((h >> 20) & 1023) / 1023 - z
                nearest = min(nearest, dx * dx + dy * dy + dz * dz)
    return max(0.0, 1.0 - np.sqrt(nearest))


@njit(fastmath=True)
def fizz(x: float, y: float, z: float, period: int, seed: int) -> float:
    """Three sizes of bubbles together, across a block that is 1 wide."""
    total = 0.0
    for share in (0.58, 0.28, 0.14):
        total += share * bubbles(x * period, y * period, z * period, period, seed + period)
        period *= 2
    return total


@njit(inline='always')
def stretch(value: float, low: float, high: float) -> float:
    return min(1.0, max(0.0, (value - low) / (high - low)))


@njit(parallel=True, fastmath=True, cache=True)
def billows(size: int, seed: int) -> np.ndarray:
    """A block of soft heaps with puffy edges, the shape of a fair-weather cloud. It repeats in every direction."""
    out = np.empty((size, size, size), np.float32)
    for i in prange(size):
        for j in range(size):
            for k in range(size):
                x, y, z = i / size, j / size, k / size
                soft, loud, total = 0.0, 0.5, 0.0
                for octave in range(5):
                    period = 4 << octave
                    soft += loud * waves(x * period, y * period, z * period, period, seed + octave)
                    total += loud
                    loud *= 0.5
                soft = stretch(soft / total, -0.42, 0.42)
                puffs = fizz(x, y, z, 4, seed + 40)
                heap = puffs + soft * (1 - puffs)
                out[i, j, k] = stretch(heap + (fizz(x, y, z, 8, seed + 80) - 0.5) * 0.45, 0.42, 1.0)
    return out


@njit(parallel=True, fastmath=True, cache=True)
def froth(size: int, seed: int) -> np.ndarray:
    """Small bubbles that eat into the edges of a cloud."""
    out = np.empty((size, size, size), np.float32)
    for i in prange(size):
        for j in range(size):
            for k in range(size):
                out[i, j, k] = fizz(i / size, j / size, k / size, 4, seed)
    return out


@njit(fastmath=True)
def look(block: np.ndarray, x: float, y: float, z: float) -> float:
    """Reads a repeating block between its points. One whole block is 1 wide."""
    n = block.shape[0]
    x, y, z = (x - np.floor(x)) * n, (y - np.floor(y)) * n, (z - np.floor(z)) * n
    i, j, k = int(x) % n, int(y) % n, int(z) % n
    fx, fy, fz = x - int(x), y - int(y), z - int(z)
    a, b, c = (i + 1) % n, (j + 1) % n, (k + 1) % n
    near = (block[i, j, k] * (1 - fx) + block[a, j, k] * fx) * (1 - fy) + (block[i, b, k] * (1 - fx) + block[a, b, k] * fx) * fy
    far = (block[i, j, c] * (1 - fx) + block[a, j, c] * fx) * (1 - fy) + (block[i, b, c] * (1 - fx) + block[a, b, c] * fx) * fy
    return near * (1 - fz) + far * fz


@njit(fastmath=True)
def hills(x: float, z: float, wide: float, octaves: int, seed: int) -> float:
    """Broad, soft noise over the ground from 0 to 1. One hill is about `wide` metres across."""
    total, loud, sum_loud = 0.0, 1.0, 0.0
    for octave in range(octaves):
        total += loud * waves(x / wide + 91.7, 0.37 + octave * 3.1, z / wide - 47.3, 4096, seed + octave)
        sum_loud += loud
        loud *= 0.5
        wide *= 0.5
    return stretch(total / sum_loud, -0.55, 0.55)


# ---- Weather -------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Weather:
    """Heights are metres above the viewer. `cover` runs from clear blue at 0 to a closed ceiling at 1."""

    floor: float
    ceiling: float
    cover: float
    # How much of the sky grows into towers rather than small heaps.
    towers: float
    seed: int
    # Nothing stands closer than this.
    nearest: float = 0.0
    # Compass angle and width, in radians, of a clear lane that keeps the sun or moon in view.
    lane: tuple[float, float] = (0.0, 0.0)
    # High ice clouds: 0 for none.
    veil: float = 0.0

    def numbers(self) -> np.ndarray:
        return np.array([self.floor, self.ceiling, self.cover, self.towers, self.seed, *self.lane, self.veil, self.nearest], np.float64)


@njit(fastmath=True)
def plan(x: float, z: float, w: np.ndarray) -> tuple[float, float]:
    """How much cloud stands over one spot on the ground, and how tall it may grow, both from 0 to 1."""
    seed = int(w[4])
    crowd = hills(x, z, 15_000.0, 3, seed) * 0.62 + hills(x, z, 5_200.0, 3, seed + 11) * 0.38
    cover = stretch(crowd, 0.94 - w[2], 1.18 - w[2] * 0.62)
    if w[8] > 0:
        cover *= stretch(np.sqrt(x * x + z * z), w[8], w[8] * 1.9)
    tall = stretch(hills(x, z, 21_000.0, 2, seed + 23), 0.75 - w[3] * 0.6, 1.0 - w[3] * 0.25)
    if w[6] > 0:
        turn = np.arctan2(x, -z) - w[5]
        turn = abs(np.arctan2(np.sin(turn), np.cos(turn)))
        cover *= 0.12 + 0.88 * stretch(turn, w[6] * 0.45, w[6] * 1.5)
    return cover, tall


@njit(fastmath=True)
def vapour(x: float, high: float, z: float, cover: float, tall: float, w: np.ndarray, heaps: np.ndarray, foam: np.ndarray, fine: bool) -> float:
    """How thick the cloud is at one point, from 0 to 1."""
    if cover <= 0.001:
        return 0.0
    layer = w[1] - w[0]
    up = (high - w[0]) / layer
    if up <= 0.0 or up >= 1.0:
        return 0.0
    # The wind leans the tops over.
    lean = high * 0.35
    shape = look(heaps, (x + lean) / 6_800.0, high / 6_800.0 + 0.31, z / 6_800.0) - 0.5
    # A heap, tallest over the middle of its patch of ground. Metres below its surface, plus lumps.
    heap = (0.1 + 0.9 * tall) * cover ** 0.62 - up
    thick = heap * layer / 1_050.0 + shape * 1.7 - 0.1
    if thick <= 0.0:
        return 0.0
    thick = min(1.0, thick)
    if fine:
        edge = look(foam, (x + lean) / 1_150.0, high / 1_150.0, z / 1_150.0)
        edge = edge * 0.72 + look(foam, x / 287.0, high / 287.0, z / 287.0) * 0.28
        thick -= (1 - edge) * 0.55 * (1 - thick)
        if thick <= 0.0:
            return 0.0
    return min(1.0, thick * 2.2)


# ---- Light ---------------------------------------------------------------------------------------

@njit(fastmath=True)
def glint(turn: float, forward: float) -> float:
    """How much light carries on after bouncing off a droplet. `turn` is the cosine of the bend. 1 is even in all directions."""
    f2 = forward * forward
    return (1 - f2) / (1 + f2 - 2 * forward * turn) ** 1.5


@njit(fastmath=True)
def scatter(depth: float, turn: float) -> float:
    """Sunlight reaching the eye from inside a cloud. Light that bounced many times goes deeper but forgets its direction."""
    total, share, reach, sharp = 0.0, 1.0, 1.0, 1.0
    for _ in range(4):
        bounce = 0.72 * glint(turn, 0.82 * sharp) + 0.28 * glint(turn, -0.28 * sharp)
        total += share * np.exp(-depth * reach) * bounce
        share *= 0.52
        reach *= 0.32
        sharp *= 0.48
    return total


@njit(fastmath=True)
def height_of(x: float, y: float, z: float) -> float:
    """Height above the curved ground."""
    return np.sqrt(x * x + (y + PLANET) ** 2 + z * z) - PLANET


@njit(fastmath=True)
def shaded(x: float, y: float, z: float, dx: float, dy: float, dz: float, first: float, grow: float, steps: int, w: np.ndarray, heaps: np.ndarray, foam: np.ndarray) -> float:
    """How much cloud lies between a point and the light in one direction."""
    depth, at, step = 0.0, 0.0, first
    for n in range(steps):
        near = at + step * 0.5
        px, py, pz = x + dx * near, y + dy * near, z + dz * near
        cover, tall = plan(px, pz, w)
        depth += vapour(px, height_of(px, py, pz), pz, cover, tall, w, heaps, foam, n < 4) * step
        at += step
        step *= grow
        if depth * THICKNESS > 26:
            break
    return depth * THICKNESS


@njit(fastmath=True)
def glow_from_below(x: float, y: float, z: float, start: float, w: np.ndarray, heaps: np.ndarray, foam: np.ndarray) -> float:
    """Light that comes up from the horizon and the ground, on whatever is open to it."""
    total = 0.0
    for n in range(3):
        turn = (n + start) * 2.0944
        depth = shaded(x, y, z, 0.82 * np.sin(turn), -0.57, 0.82 * np.cos(turn), 40.0 * (0.7 + 0.6 * start), 1.8, 5, w, heaps, foam)
        total += np.exp(-depth * 0.2)
    return total / 3


@njit(fastmath=True)
def shell(dx: float, dy: float, dz: float, height: float) -> float:
    """How far along a view the curved layer at `height` is."""
    return -PLANET * dy + np.sqrt((PLANET * dy) ** 2 + 2 * PLANET * height + height * height)


@njit(fastmath=True)
def march(dx: float, dy: float, dz: float, light: np.ndarray, start: float, w: np.ndarray, heaps: np.ndarray, foam: np.ndarray, out: np.ndarray) -> None:
    """One line of sight. `out` gets the light from the sun, the sky and the ground, and how solid the cloud is."""
    from_ = max(shell(dx, dy, dz, w[0]), 0.0) if w[0] > 0 else 0.0
    from_, to = max(from_, w[8]), min(shell(dx, dy, dz, w[1]), 150_000.0)
    turn = dx * light[0] + dy * light[1] + dz * light[2]
    clear, sun, sky, ground, far, seen = 1.0, 0.0, 0.0, 0.0, 0.0, 0.0
    stride = min(420.0, max(70.0, from_ * 0.011))
    t = from_ + stride * start
    inside = False
    while t < to and clear > 0.012:
        x, y, z = dx * t, dy * t, dz * t
        high = height_of(x, y, z)
        cover, tall = plan(x, z, w)
        thick = vapour(x, high, z, cover, tall, w, heaps, foam, inside)
        small = min(110.0, max(9.0, t * 0.0019))
        if not inside:
            if thick > 0:
                # Something is here. Step back and walk through it slowly.
                inside, misses = True, 0
                t = max(from_, t - stride) + small * start
                continue
            stride = min(420.0, max(70.0, t * 0.011))
            t += stride
            continue
        if thick <= 0:
            misses += 1
            if misses > 26:
                inside = False
            t += small
            continue
        misses = 0
        stop = 1 - np.exp(-thick * THICKNESS * small)
        depth = shaded(x, y, z, light[0], light[1], light[2], 22.0, 1.62, 11, w, heaps, foam)
        above = shaded(x, y, z, 0.0, 1.0, 0.0, 40.0 * (0.7 + 0.6 * start), 1.8, 5, w, heaps, foam)
        part = clear * stop
        sun += part * scatter(depth, turn)
        sky += part * (0.12 + 0.88 * np.exp(-above * 0.16))
        ground += part * glow_from_below(x, y, z, start, w, heaps, foam)
        far += part * t
        seen += part
        clear *= 1 - stop
        t += small
    out[0], out[1], out[2], out[3] = sun, sky, ground, seen
    if seen > 0:
        # Air swallows distant clouds. They sink into the colour of the sky behind them.
        out[:4] *= np.exp(-((far / seen) / 52_000.0) ** 1.3)


@njit(fastmath=True)
def veil(dx: float, dy: float, dz: float, light: np.ndarray, w: np.ndarray, out: np.ndarray) -> None:
    """Thin ice clouds, combed out by the wind far above everything else. They go behind what `out` already holds."""
    if w[7] <= 0:
        return
    t = shell(dx, dy, dz, 8_600.0)
    x, z = dx * t, dz * t
    seed = int(w[4]) + 60
    bend = hills(x, z, 19_000.0, 3, seed) - 0.5
    along, across = x * 0.82 + z * 0.57, z * 0.82 - x * 0.57 + bend * 9_000.0
    combed = hills(along * 0.16, across, 2_600.0, 6, seed + 7)
    patchy = stretch(hills(x, z, 13_000.0, 3, seed + 19), 0.36, 0.8)
    thick = stretch(combed, 0.42, 1.05) ** 1.4 * patchy * w[7]
    thick *= np.exp(-(t / 105_000.0) ** 1.5)
    turn = dx * light[0] + dy * light[1] + dz * light[2]
    solid = (1 - np.exp(-thick * 1.7)) * (1 - out[3])
    out[0] += solid * (0.55 + 0.45 * min(6.0, glint(turn, 0.7)))
    out[1] += solid * 0.75
    out[2] += solid * 0.55
    out[3] += solid


@njit(parallel=True, fastmath=True, cache=True)
def paint(views: np.ndarray, light: np.ndarray, w: np.ndarray, heaps: np.ndarray, foam: np.ndarray, seed: int) -> np.ndarray:
    """`views` is a grid of directions. Returns light from the sun, the sky and the ground, and how solid each spot is."""
    rows, columns = views.shape[:2]
    out = np.zeros((rows, columns, 4), np.float32)
    # Column by column, so that every worker gets its share of the busy part near the horizon.
    for spot in prange(rows * columns):
        i, j = np.int64(spot) % rows, np.int64(spot) // rows
        dx, dy, dz = views[i, j, 0], max(0.0004, views[i, j, 1]), views[i, j, 2]
        found = np.zeros(4)
        march(dx, dy, dz, light, (scramble(i, j, 3, seed) & 65535) / 65536, w, heaps, foam, found)
        veil(dx, dy, dz, light, w, found)
        out[i, j] = found
    return out
