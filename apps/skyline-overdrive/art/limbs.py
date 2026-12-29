"""Shapes for living things: limbs, trunks that bend, and the ways leather folds and stretches over them."""

from __future__ import annotations

from typing import Callable, Sequence

import numpy as np
from numba import njit, prange

from shapes import Distance, Line, Points, Shape, _to_outline as to_outline, meet_in, soft


def swell(shape: Shape, amount: Distance, most: float = 0.01) -> Shape:
    """Pushes the surface out by an amount that depends on where you are: folds, ribs and padding."""
    return Shape(lambda p: shape.far(p) - amount(p), tuple(v - most for v in shape.low), tuple(v + most for v in shape.high))


def _soft_oval(x: np.ndarray, z: np.ndarray, right: np.ndarray, left: np.ndarray, front: np.ndarray, back: np.ndarray, square: float) -> np.ndarray:
    """Distance to an oval that may reach a different way on each of its four sides."""
    a, b = np.where(x > 0, right, left), np.where(z > 0, front, back)
    ratio = (np.abs(x / a) ** square + np.abs(z / b) ** square) ** (1 / square)
    reach = np.sqrt(x * x + z * z)
    return np.where(ratio > 1e-3, reach - reach / np.maximum(ratio, 1e-3), -np.minimum(a, b)).astype(np.float32)


def limb(stations: Sequence[tuple[float, ...]], square: float = 2.15, ends: tuple[float, float] = (0.03, 0.03)) -> Shape:
    """A sleeve along Y. Each station is (y, reach towards +x, towards -x, towards +z, towards -z), and may add the
    x and z of its middle."""
    table = np.array([(*s, 0, 0)[:7] for s in stations], float)
    y = table[:, 0]
    lines = [Line(*zip(y, table[:, k])) for k in range(1, 7)]
    start, end = float(y[0]), float(y[-1])

    def far(p: Points) -> np.ndarray:
        at = np.clip(p[:, 1], start - 0.02, end + 0.02)
        right, left, front, back, x, z = (line(at) for line in lines)
        body = _soft_oval(p[:, 0] - x, p[:, 2] - z, *(np.maximum(r, 0.006) for r in (right, left, front, back)), square)
        return meet_in(meet_in(body, start - p[:, 1], ends[0]), p[:, 1] - end, ends[1])

    wide = float(table[:, 1:5].max() + np.abs(table[:, 5:]).max()) + 0.004
    return Shape(far, (-wide, start, -wide), (wide, end, wide))


@njit(parallel=True, fastmath=True, cache=True)
def _along_curve(y: np.ndarray, z: np.ndarray, path: np.ndarray, step: np.float32) -> tuple[np.ndarray, np.ndarray]:
    n, m = len(y), len(path)
    along, off = np.empty(n, np.float32), np.empty(n, np.float32)
    for i in prange(n):
        best, where, side = np.float32(1e9), np.float32(0), np.float32(1)
        for j in range(m - 1):
            ey, ez = path[j + 1, 0] - path[j, 0], path[j + 1, 1] - path[j, 1]
            py, pz = y[i] - path[j, 0], z[i] - path[j, 1]
            t = (py * ey + pz * ez) / (ey * ey + ez * ez)
            # The curve carries on straight past both ends.
            t = max(np.float32(0) if j > 0 else np.float32(-1e6), min(np.float32(1) if j < m - 2 else np.float32(1e6), t))
            dy, dz = py - ey * t, pz - ez * t
            far = dy * dy + dz * dz
            if far < best:
                best, where, side = far, (j + t) * step, ey * dz - ez * dy
        along[i] = where
        off[i] = np.sqrt(best) if side >= 0 else -np.sqrt(best)
    return along, off


class Curve:
    """A bent line in the bike's middle plane, given as (y, z) points. Riders' spines and necks follow one."""

    def __init__(self, *points: tuple[float, float]) -> None:
        dense = soft(points, closed=False, step=0.004)
        self.path = np.ascontiguousarray(dense, np.float32)
        self.step = np.float32(np.linalg.norm(np.diff(dense, axis=0), axis=1).mean())
        self.length = float(self.step * (len(dense) - 1))

    def measure(self, p: Points) -> tuple[np.ndarray, np.ndarray]:
        """How far along the curve each point is, and how far off it: positive behind, negative in front."""
        return _along_curve(np.ascontiguousarray(p[:, 1]), np.ascontiguousarray(p[:, 2]), self.path, self.step)

    def body(self, stations: Sequence[tuple[float, float, float, float]], square: float = 2.3, ends: tuple[float, float] = (0.03, 0.02)) -> Shape:
        """A trunk around the curve. Each station is (distance along, half width, reach behind, reach in front)."""
        table = np.array(stations, float)
        wide, behind, before = (Line(*zip(table[:, 0], table[:, k])) for k in (1, 2, 3))
        start, end = float(table[0, 0]), float(table[-1, 0])

        def far(p: Points) -> np.ndarray:
            s, off = self.measure(p)
            at = np.clip(s, start - 0.02, end + 0.02)
            half = np.maximum(wide(at), 0.01)
            body = _soft_oval(p[:, 0], off, half, half, np.maximum(behind(at), 0.01), np.maximum(before(at), 0.01), square)
            return meet_in(meet_in(body, start - s, ends[0]), s - end, ends[1])

        reach = float(table[:, 1:].max()) + 0.02
        low, high = self.path.min(0) - reach, self.path.max(0) + reach
        return Shape(far, (-reach, float(low[0]), float(low[1])), (reach, float(high[0]), float(high[1])))


# ---- Clothing ------------------------------------------------------------------------------------

class Wrap:
    """Flat coordinates on a curved surface, in metres, so a panel can be drawn like a sewing pattern."""

    def __init__(self, across: Distance, along: Distance) -> None:
        self.across, self.along = across, along

    def __call__(self, p: Points) -> tuple[np.ndarray, np.ndarray]:
        return np.ascontiguousarray(self.across(p), np.float32), np.ascontiguousarray(self.along(p), np.float32)

    def cut(self, pattern: np.ndarray) -> Distance:
        """Distance to an outline drawn on the flat pattern."""
        path = np.ascontiguousarray(pattern, np.float32)
        return lambda p: to_outline(*self(p), path)


def round_limb(local: Callable[[Points], Points], radius: float, middle: float = 0.0, start: float = 0.0) -> Wrap:
    """Unrolls a sleeve. `middle` is the angle that lies at 0 across: 0 is the +x side and 90 the +z side."""
    def across(p: Points) -> np.ndarray:
        q = local(p)
        turn = np.arctan2(q[:, 2], q[:, 0]) - np.radians(middle)
        return ((turn + np.pi) % (2 * np.pi) - np.pi) * radius
    return Wrap(across, lambda p: local(p)[:, 1] + start)


def dome(middle: Sequence[float], pole: Sequence[float], up: Sequence[float], radius: float) -> Wrap:
    """Flattens a dome seen from the direction of its pole. Nothing is stretched near the pole."""
    at, out = np.array(middle, np.float32), np.array(pole, float) / np.linalg.norm(pole)
    high = np.array(up, float) - out * (np.array(up, float) @ out)
    high /= np.linalg.norm(high)
    side = np.cross(high, out)

    def flat(p: Points, way: np.ndarray) -> np.ndarray:
        q = p - at
        far = np.maximum(np.linalg.norm(q, axis=1), 1e-6)
        lean = np.arccos(np.clip(q @ out.astype(np.float32) / far, -1, 1))
        return (q @ way.astype(np.float32)) / np.maximum(np.sin(lean) * far, 1e-6) * lean * radius
    return Wrap(lambda p: flat(p, side), lambda p: flat(p, high))


def sheet(base: Shape, lift: float, *cuts: Distance, edge: float = 0.001, deep: float = 0.004) -> Shape:
    """A layer laid over a body: as thick as `lift`, trimmed to every cut, with rounded edges."""
    def far(p: Points) -> np.ndarray:
        d = base.far(p)
        layer = d - lift
        for cut in cuts:
            layer = meet_in(layer, cut(p), edge)
        return np.maximum(layer, -(d + deep))
    grown = base.grow(lift)
    return Shape(far, grown.low, grown.high)


def ribs(line: Distance, step: float, deep: float) -> Distance:
    """Rounded ridges with a sharp valley between them, like the stretch panels in race suits."""
    return lambda p: deep * (np.sqrt(np.abs(np.sin(np.pi * line(p) / step)) + 0.02) - 1)


def smooth(low: float, high: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def creases(line: Distance, step: float, deep: float, where: Distance) -> Distance:
    """Folds in leather: a few uneven bulges with creases between them. `where` fades them in from 0 to 1."""
    def far(p: Points) -> np.ndarray:
        wander = np.sin(p[:, 0] * 41 + p[:, 1] * 23) * 0.20 + np.sin(p[:, 2] * 37 - p[:, 0] * 29 + 1.3) * 0.22
        wave = line(p) / step + wander
        uneven = 0.75 + 0.25 * np.sin(np.floor(wave) * 12.9 + 0.7)
        return deep * where(p) * uneven * (np.sqrt(np.abs(np.sin(np.pi * wave)) + 0.015) - 0.72)
    return far
