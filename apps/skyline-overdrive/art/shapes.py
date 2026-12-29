"""Solid shapes described by distance: every shape answers "how far is this point from my surface?".

Negative is inside. Shapes join, cut and round off like clay, so fairings, castings and armour come
out with the soft edges that catch the light. Units are metres, facing -Z, with +X right and +Y up.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable, Sequence

import numpy as np
from numba import njit, prange
from scipy.interpolate import CubicSpline

Points = np.ndarray
Distance = Callable[[Points], np.ndarray]


# ---- Meeting of two surfaces ---------------------------------------------------------------------

def meet_out(a: np.ndarray, b: np.ndarray, radius: float) -> np.ndarray:
    """Union with a round inside corner, like a weld."""
    if radius <= 0:
        return np.minimum(a, b)
    u, w = np.maximum(radius - a, 0), np.maximum(radius - b, 0)
    return np.maximum(radius, np.minimum(a, b)) - np.sqrt(u * u + w * w)


def meet_in(a: np.ndarray, b: np.ndarray, radius: float) -> np.ndarray:
    """Intersection with a round outside corner, like a sanded edge."""
    if radius <= 0:
        return np.maximum(a, b)
    u, w = np.maximum(radius + a, 0), np.maximum(radius + b, 0)
    return np.minimum(-radius, np.maximum(a, b)) + np.sqrt(u * u + w * w)


@dataclass(frozen=True)
class Shape:
    """A solid. `low` and `high` are corners of a box that holds all of it."""

    far: Distance
    low: tuple[float, float, float]
    high: tuple[float, float, float]

    def __call__(self, p: Points) -> np.ndarray:
        return self.far(p)

    def join(self, other: Shape, radius: float = 0.0) -> Shape:
        return Shape(lambda p: meet_out(self.far(p), other.far(p), radius), _least(self.low, other.low), _most(self.high, other.high))

    def cut(self, other: Shape, radius: float = 0.0) -> Shape:
        return Shape(lambda p: meet_in(self.far(p), -other.far(p), radius), self.low, self.high)

    def clip(self, other: Shape, radius: float = 0.0) -> Shape:
        return Shape(lambda p: meet_in(self.far(p), other.far(p), radius), _most(self.low, other.low), _least(self.high, other.high))

    def grow(self, by: float) -> Shape:
        return Shape(lambda p: self.far(p) - by, _shift(self.low, -by), _shift(self.high, by))

    def hollow(self, wall: float) -> Shape:
        """Keeps a skin of this thickness, inside the old surface."""
        return Shape(lambda p: (lambda d: np.maximum(d, -(d + wall)))(self.far(p)), self.low, self.high)

    def groove(self, line: Distance, width: float, depth: float) -> Shape:
        """Cuts a panel gap where `line` is zero."""
        def far(p: Points) -> np.ndarray:
            d = self.far(p)
            return meet_in(d, -np.maximum(np.abs(line(p)) - width / 2, -(d + depth)), width * 0.35)
        return Shape(far, self.low, self.high)

    def move(self, x: float = 0, y: float = 0, z: float = 0) -> Shape:
        by = np.array([x, y, z], np.float32)
        return Shape(lambda p: self.far(p - by), _add(self.low, by), _add(self.high, by))

    def turn(self, x: float = 0, y: float = 0, z: float = 0) -> Shape:
        """Turns around the origin: X first, then Y, then Z, in degrees."""
        spin = rotation(x, y, z)
        corners = np.array([[a, b, c] for a in (self.low[0], self.high[0]) for b in (self.low[1], self.high[1]) for c in (self.low[2], self.high[2])])
        turned = corners @ spin.T
        return Shape(lambda p: self.far(p @ spin), tuple(turned.min(0)), tuple(turned.max(0)))

    def shift(self, across: Distance, axis: int = 0) -> Shape:
        """Slides the shape along an axis by an amount that depends on where you are, to bend or slant it."""
        def far(p: Points) -> np.ndarray:
            q = p.copy()
            q[:, axis] -= across(p)
            return self.far(q)
        spread = 0.12
        low, high = list(self.low), list(self.high)
        low[axis] -= spread
        high[axis] += spread
        return Shape(far, tuple(low), tuple(high))

    def within(self, low: tuple[float, float, float], high: tuple[float, float, float]) -> Shape:
        """Tightens the box the shape is looked for in."""
        return Shape(self.far, _most(self.low, low), _least(self.high, high))

    def mirrored(self) -> Shape:
        """The shape and its reflection on the other side of the bike."""
        def far(p: Points) -> np.ndarray:
            q = p.copy()
            q[:, 0] = np.abs(q[:, 0])
            return self.far(q)
        reach = max(abs(self.low[0]), abs(self.high[0]))
        return Shape(far, (-reach, *self.low[1:]), (reach, *self.high[1:]))


def rotation(x: float, y: float, z: float) -> np.ndarray:
    ax, ay, az = np.radians([x, y, z])
    cx, sx, cy, sy, cz, sz = np.cos(ax), np.sin(ax), np.cos(ay), np.sin(ay), np.cos(az), np.sin(az)
    about_x = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    about_y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    about_z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return (about_z @ about_y @ about_x).astype(np.float32)


def _least(a, b): return tuple(min(p, q) for p, q in zip(a, b))
def _most(a, b): return tuple(max(p, q) for p, q in zip(a, b))
def _shift(a, by): return tuple(p + by for p in a)
def _add(a, by): return tuple(float(p + q) for p, q in zip(a, by))


def join_all(shapes: Sequence[Shape], radius: float = 0.0) -> Shape:
    whole = shapes[0]
    for shape in shapes[1:]:
        whole = whole.join(shape, radius)
    return whole


# ---- Lines and outlines --------------------------------------------------------------------------

class Line:
    """A smooth curve of one number over another, such as tank height along the bike."""

    def __init__(self, *points: tuple[float, float]):
        at, value = np.array(points, float).T
        dense = np.linspace(at[0], at[-1], 4001)
        self.at = dense
        self.value = CubicSpline(at, value, bc_type='natural')(dense) if len(at) > 2 else np.interp(dense, at, value)
        self.slope = np.gradient(self.value, dense)

    def __call__(self, x: np.ndarray) -> np.ndarray:
        """Beyond its ends the curve carries on straight."""
        inside = np.interp(x, self.at, self.value)
        before, after = np.minimum(x - self.at[0], 0), np.maximum(x - self.at[-1], 0)
        return (inside + before * self.slope[0] + after * self.slope[-1]).astype(np.float32)


def soft(points: Sequence[tuple[float, float]], closed: bool = True, step: float = 0.0015) -> np.ndarray:
    """A flowing curve through every point."""
    p = np.array(points, float)
    if closed:
        p = np.vstack([p, p[:1]])
    along = np.concatenate([[0], np.cumsum(np.sqrt(np.linalg.norm(np.diff(p, axis=0), axis=1)))])
    spline = CubicSpline(along, p, bc_type='periodic' if closed else 'natural')
    rough = spline(np.linspace(0, along[-1], 2000))
    length = np.linalg.norm(np.diff(rough, axis=0), axis=1).sum()
    return spline(np.linspace(0, along[-1], max(16, int(length / step)), endpoint=not closed)).astype(np.float32)


def outline(points: Sequence[tuple[float, ...]], step: float = 0.0015) -> np.ndarray:
    """A closed outline with straight edges. A third number on a point rounds that corner."""
    count = len(points)
    path: list[np.ndarray] = []
    for i, (*corner, radius) in enumerate((*p[:2], p[2] if len(p) > 2 else 0.0) for p in points):
        here = np.array(corner, float)
        before, after = (np.array(points[(i + k) % count][:2], float) - here for k in (-1, 1))
        into, out = before / np.linalg.norm(before), after / np.linalg.norm(after)
        half = np.arccos(np.clip(into @ out, -1, 1)) / 2
        if radius <= 0 or half > np.pi / 2 - 1e-3:
            path.append(here[None])
            continue
        back = min(radius / np.tan(half), 0.499 * np.linalg.norm(before), 0.499 * np.linalg.norm(after))
        bend = back * np.tan(half)
        middle = here + (into + out) / np.linalg.norm(into + out) * bend / np.sin(half)
        start, end = here + into * back - middle, here + out * back - middle
        sweep = np.arctan2(start[0] * end[1] - start[1] * end[0], start @ end)
        turns = np.linspace(0, sweep, max(3, int(abs(sweep) * bend / step)))
        cos, sin = np.cos(turns), np.sin(turns)
        path.append(middle + np.stack([start[0] * cos - start[1] * sin, start[0] * sin + start[1] * cos], 1))
    return np.concatenate(path).astype(np.float32)


@njit(parallel=True, fastmath=True, cache=True)
def _to_outline(u: np.ndarray, w: np.ndarray, path: np.ndarray) -> np.ndarray:
    n, m = len(u), len(path)
    out = np.empty(n, np.float32)
    for i in prange(n):
        x, y, best, inside = u[i], w[i], np.float32(1e9), False
        ax, ay = path[m - 1]
        for j in range(m):
            bx, by = path[j]
            ex, ey, px, py = bx - ax, by - ay, x - ax, y - ay
            t = (px * ex + py * ey) / (ex * ex + ey * ey + np.float32(1e-18))
            t = min(np.float32(1), max(np.float32(0), t))
            dx, dy = px - ex * t, py - ey * t
            best = min(best, dx * dx + dy * dy)
            if (ay > y) != (by > y) and x < ex * (y - ay) / (by - ay) + ax:
                inside = not inside
            ax, ay = bx, by
        out[i] = -np.sqrt(best) if inside else np.sqrt(best)
    return out


@njit(parallel=True, fastmath=True, cache=True)
def _to_path(p: np.ndarray, path: np.ndarray, radius: np.ndarray) -> np.ndarray:
    n, m = len(p), len(path)
    out = np.empty(n, np.float32)
    for i in prange(n):
        x, y, z = p[i]
        best = np.float32(1e9)
        for j in range(m - 1):
            ax, ay, az = path[j]
            ex, ey, ez = path[j + 1, 0] - ax, path[j + 1, 1] - ay, path[j + 1, 2] - az
            px, py, pz = x - ax, y - ay, z - az
            t = (px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez + np.float32(1e-18))
            t = min(np.float32(1), max(np.float32(0), t))
            dx, dy, dz = px - ex * t, py - ey * t, pz - ez * t
            best = min(best, np.sqrt(dx * dx + dy * dy + dz * dz) - (radius[j] + (radius[j + 1] - radius[j]) * t))
        out[i] = best
    return out


AXES = {'x': (2, 1, 0), 'y': (0, 2, 1), 'z': (0, 1, 2)}


def flat_to(path: np.ndarray, across: str = 'x') -> Distance:
    """Distance to an outline drawn flat. Across X it is seen from the side as (z, y), across Y from above as
    (x, z), and across Z from the front as (x, y)."""
    u, w, _ = AXES[across]
    path = np.ascontiguousarray(path, np.float32)
    return lambda p: _to_outline(np.ascontiguousarray(p[:, u]), np.ascontiguousarray(p[:, w]), path)


def extrude(path: np.ndarray, start: float, end: float, across: str = 'x', edge: float = 0.0) -> Shape:
    """Gives a flat outline thickness between `start` and `end`, with rounded edges."""
    u, w, t = AXES[across]
    flat = flat_to(path, across)
    middle, half = (start + end) / 2, (end - start) / 2
    low, high = [0.0] * 3, [0.0] * 3
    low[u], low[w], low[t] = float(path[:, 0].min()), float(path[:, 1].min()), start
    high[u], high[w], high[t] = float(path[:, 0].max()), float(path[:, 1].max()), end
    return Shape(lambda p: meet_in(flat(p), np.abs(p[:, t] - middle) - half, edge), tuple(low), tuple(high))


def tube(points: Sequence[tuple[float, float, float]], radius: float | Sequence[float], bend: bool = True, step: float = 0.004) -> Shape:
    """A pipe or limb along a curve. A list of radii makes it swell and narrow."""
    p = np.array(points, float)
    radii = np.full(len(p), radius, float) if np.isscalar(radius) else np.array(radius, float)
    if bend and len(p) > 2:
        along = np.concatenate([[0], np.cumsum(np.sqrt(np.linalg.norm(np.diff(p, axis=0), axis=1)))])
        length = np.linalg.norm(np.diff(p, axis=0), axis=1).sum()
        dense = np.linspace(0, along[-1], max(8, int(length / step)))
        p, radii = CubicSpline(along, p, bc_type='natural')(dense), CubicSpline(along, radii, bc_type='natural')(dense)
    path, thick = np.ascontiguousarray(p, np.float32), np.ascontiguousarray(radii, np.float32)
    reach = float(radii.max())
    return Shape(lambda q: _to_path(np.ascontiguousarray(q, np.float32), path, thick), tuple(p.min(0) - reach), tuple(p.max(0) + reach))


# ---- Simple solids -------------------------------------------------------------------------------

def box(width: float, height: float, depth: float, edge: float = 0.0) -> Shape:
    half = np.array([width, height, depth], np.float32) / 2
    def far(p: Points) -> np.ndarray:
        q = np.abs(p) - (half - edge)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - edge
    return Shape(far, tuple(-half), tuple(half))


def ball(x: float, y: float | None = None, z: float | None = None) -> Shape:
    size = np.array([x, y or x, z or x], np.float32)
    def far(p: Points) -> np.ndarray:
        near, steep = np.linalg.norm(p / size, axis=1), np.linalg.norm(p / (size * size), axis=1)
        return near * (near - 1) / np.maximum(steep, 1e-6)
    return Shape(far, tuple(-size), tuple(size))


def spun(profile: np.ndarray, axis: str = 'x') -> Shape:
    """Turns an outline of (radius, along) around an axis, like a lathe."""
    a = 'xyz'.index(axis)
    b, c = [i for i in range(3) if i != a]
    path = np.ascontiguousarray(profile, np.float32)
    reach = float(profile[:, 0].max())
    low, high = [-reach] * 3, [reach] * 3
    low[a], high[a] = float(profile[:, 1].min()), float(profile[:, 1].max())
    def far(p: Points) -> np.ndarray:
        r = np.sqrt(p[:, b] ** 2 + p[:, c] ** 2).astype(np.float32)
        return _to_outline(np.ascontiguousarray(r), np.ascontiguousarray(p[:, a]), path)
    return Shape(far, tuple(low), tuple(high))


def disc(radius: float, start: float, end: float, axis: str = 'x', edge: float = 0.0) -> Shape:
    a = 'xyz'.index(axis)
    b, c = [i for i in range(3) if i != a]
    low, high = [-radius] * 3, [radius] * 3
    low[a], high[a] = start, end
    middle, half = (start + end) / 2, (end - start) / 2
    return Shape(
        lambda p: meet_in(np.sqrt(p[:, b] ** 2 + p[:, c] ** 2) - radius, np.abs(p[:, a] - middle) - half, edge),
        tuple(low), tuple(high))


def solid(far: Distance, low: tuple[float, float, float], high: tuple[float, float, float]) -> Shape:
    """Any distance rule, held inside a box."""
    return Shape(far, low, high)


# ---- Bodies with crease lines --------------------------------------------------------------------

EDGE_STEPS = 9
CORNER_STEPS = 9


@njit(parallel=True, fastmath=True, cache=True)
def _to_section(x: np.ndarray, y: np.ndarray, z: np.ndarray, table: np.ndarray, start: float, step: float, mirrored: bool) -> np.ndarray:
    n, (rows, m, _) = len(x), table.shape
    out = np.empty(n, np.float32)
    for i in prange(n):
        at = min(max((z[i] - start) / step, np.float32(0)), np.float32(rows - 1.001))
        row = int(at)
        t = np.float32(at - row)
        px, py = (abs(x[i]) if mirrored else x[i]), y[i]
        best, inside = np.float32(1e9), False
        last = table[row, m - 1] * (1 - t) + table[row + 1, m - 1] * t
        ax, ay = last[0], last[1]
        for j in range(m):
            bx = table[row, j, 0] * (1 - t) + table[row + 1, j, 0] * t
            by = table[row, j, 1] * (1 - t) + table[row + 1, j, 1] * t
            ex, ey, qx, qy = bx - ax, by - ay, px - ax, py - ay
            if j > 0 or not mirrored:
                u = min(np.float32(1), max(np.float32(0), (qx * ex + qy * ey) / (ex * ex + ey * ey + np.float32(1e-18))))
                dx, dy = qx - ex * u, qy - ey * u
                best = min(best, dx * dx + dy * dy)
            if (ay > py) != (by > py) and px < ex * (py - ay) / (by - ay) + ax:
                inside = not inside
            ax, ay = bx, by
        out[i] = -np.sqrt(best) if inside else np.sqrt(best)
    return out


def _round_sections(corner: np.ndarray, radius: np.ndarray, bulge: np.ndarray, mirrored: bool) -> np.ndarray:
    """Rounds every corner of every section, and swells the edges between them."""
    rows, count, _ = corner.shape
    if mirrored:
        # The first and last corners sit on the middle of the bike, where the other half carries on.
        reflect = np.array([-1, 1])
        before = np.concatenate([corner[:, 1:2] * reflect, corner[:, :-1]], 1)
        after = np.concatenate([corner[:, 1:], corner[:, -2:-1] * reflect], 1)
    else:
        before, after = np.roll(corner, 1, 1), np.roll(corner, -1, 1)
    into, out = before - corner, after - corner
    long_in, long_out = (np.linalg.norm(e, axis=2, keepdims=True) for e in (into, out))
    into, out = into / np.maximum(long_in, 1e-9), out / np.maximum(long_out, 1e-9)
    half = np.arccos(np.clip((into * out).sum(2, keepdims=True), -1, 1)) / 2
    back = np.minimum(radius[None, :, None] / np.maximum(np.tan(half), 1e-3), 0.46 * np.minimum(long_in, long_out))
    first, last = corner + into * back, corner + out * back
    t = np.linspace(0, 1, CORNER_STEPS)[None, None, :, None]
    # A quadratic through the corner is close to a circle for the shallow bends used here, and it never folds over.
    bends = first[:, :, None] * (1 - t) ** 2 + corner[:, :, None] * 2 * t * (1 - t) + last[:, :, None] * t ** 2
    parts = []
    s = np.linspace(0, 1, EDGE_STEPS + 2)[1:-1][None, :, None]
    for k in range(count):
        bend = bends[:, k]
        if mirrored and k == 0:
            bend = bend[:, CORNER_STEPS // 2:]
        if mirrored and k == count - 1:
            bend = bend[:, :CORNER_STEPS // 2 + 1]
        parts.append(bend)
        if mirrored and k == count - 1:
            continue
        a, b = last[:, k, None], first[:, (k + 1) % count, None]
        along = b - a
        side = np.stack([-along[..., 1], along[..., 0]], -1)
        side /= np.maximum(np.linalg.norm(side, axis=2, keepdims=True), 1e-9)
        parts.append(a + along * s + side * (bulge[:, k, None, None] * 4 * s * (1 - s)))
    return np.concatenate(parts, 1).astype(np.float32)


def loft(
    stations: Sequence[tuple[float, Sequence[tuple[float, float]]]], corner: float | Sequence[float] = 0.01,
    bulge: float | Sequence[float] = 0.0, ends: tuple[float, float] = (0.004, 0.004), mirrored: bool = True, step: float = 0.002,
) -> Shape:
    """A body drawn as slices along Z. Corner number k of every slice joins up into one crease line.

    A mirrored body lists only its right half, clockwise as seen from behind: from the top middle, round
    to the bottom middle. `bulge` swells the surface between two creases, outwards when positive.
    """
    at = np.array([z for z, _ in stations], float)
    corners = np.array([c for _, c in stations], float)
    count = corners.shape[1]
    start, end = at[0], at[-1]
    dense = np.linspace(start, end, max(8, int((end - start) / step)))
    smooth = CubicSpline(at, corners, bc_type='natural')(dense) if len(at) > 2 else corners[0] + (corners[1] - corners[0]) * ((dense - start) / (end - start))[:, None, None]
    if mirrored:
        smooth[..., 0] = np.maximum(smooth[..., 0], 0)
    radius = np.full(count, corner, float) if np.isscalar(corner) else np.array(corner, float)
    edges = count - 1 if mirrored else count
    swell = np.full(edges, bulge, float) if np.isscalar(bulge) else np.array(bulge, float)
    table = _round_sections(smooth, radius, np.broadcast_to(swell, (len(dense), edges)), mirrored)
    grain = float(dense[1] - dense[0])

    def far(p: Points) -> np.ndarray:
        x, y, z = (np.ascontiguousarray(p[:, a], np.float32) for a in range(3))
        body = _to_section(x, y, z, table, np.float32(start), np.float32(grain), mirrored)
        return meet_in(meet_in(body, start - z, ends[0]), z - end, ends[1])

    wide = float(np.abs(table[..., 0]).max())
    low_x = -wide if mirrored else float(table[..., 0].min())
    return Shape(far, (low_x, float(table[..., 1].min()), start), (wide if mirrored else float(table[..., 0].max()), float(table[..., 1].max()), end))
