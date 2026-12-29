"""Turns distance shapes into light meshes with exact normals."""

from __future__ import annotations

from dataclasses import dataclass

import fast_simplification
import meshoptimizer
import numpy as np
from skimage.measure import marching_cubes

from shapes import Shape

COARSE = 8


@dataclass
class Mesh:
    points: np.ndarray
    normals: np.ndarray
    faces: np.ndarray


def evaluate(shape: Shape, p: np.ndarray, batch: int = 1_500_000) -> np.ndarray:
    return np.concatenate([np.asarray(shape(p[i:i + batch]), np.float32) for i in range(0, len(p), batch)])


def gradient(shape: Shape, p: np.ndarray, reach: float) -> np.ndarray:
    """Which way is out, measured across `reach` metres on each side."""
    out = np.empty_like(p)
    for axis in range(3):
        step = np.zeros(3, np.float32)
        step[axis] = reach
        out[:, axis] = evaluate(shape, p + step) - evaluate(shape, p - step)
    return out / (2 * reach)


def _sample(shape: Shape, voxel: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Fills a block of space with distances, looking closely only near the surface."""
    # The odd offset keeps flat faces from landing exactly on the grid, which would leave empty triangles.
    low = np.array(shape.low, float) - voxel * np.array([3.37, 3.41, 3.43])
    blocks = np.ceil((np.array(shape.high, float) + voxel * 3 - low) / (voxel * COARSE)).astype(int)
    size = blocks * COARSE + 1
    middles = np.stack(np.meshgrid(*[(np.arange(n) + 0.5) * voxel * COARSE + low[a] for a, n in enumerate(blocks)], indexing='ij'), -1)
    rough = evaluate(shape, middles.reshape(-1, 3).astype(np.float32)).reshape(blocks)
    near = np.abs(rough) < voxel * COARSE * 0.87 * 1.6
    volume = np.repeat(np.repeat(np.repeat(np.sign(rough) + (rough == 0), COARSE, 0), COARSE, 1), COARSE, 2).astype(np.float32)
    volume = np.pad(volume, ((0, 1),) * 3, 'edge')
    cells = np.repeat(np.repeat(np.repeat(near, COARSE, 0), COARSE, 1), COARSE, 2)
    touched = np.zeros(size, bool)
    for shift in np.ndindex(2, 2, 2):
        touched[tuple(slice(s, s + n) for s, n in zip(shift, cells.shape))] |= cells
    where = np.nonzero(touched)
    volume[where] = evaluate(shape, np.stack([w * voxel + low[a] for a, w in enumerate(where)], 1).astype(np.float32))
    mask = np.zeros(size, bool)
    mask[tuple(slice(0, n) for n in cells.shape)] = cells
    return volume, mask, low


def sculpt(shape: Shape, voxel: float) -> tuple[np.ndarray, np.ndarray]:
    """A dense mesh with every corner pulled exactly onto the surface."""
    volume, mask, low = _sample(shape, voxel)
    points, faces, _, _ = marching_cubes(volume, 0.0, spacing=(voxel,) * 3, mask=mask, gradient_direction='descent')
    return weld(snap(shape, (points + low).astype(np.float32), voxel), faces, voxel * 0.02)


def weld(points: np.ndarray, faces: np.ndarray, reach: float) -> tuple[np.ndarray, np.ndarray]:
    """Joins corners that sit on top of each other and drops the triangles that vanish."""
    _, first, same = np.unique(np.round(points / reach).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    faces = same.reshape(-1)[faces]
    whole = (faces[:, 0] != faces[:, 1]) & (faces[:, 1] != faces[:, 2]) & (faces[:, 2] != faces[:, 0])
    return points[first], faces[whole].astype(np.int32)


def snap(shape: Shape, points: np.ndarray, voxel: float) -> np.ndarray:
    for _ in range(2):
        slope = gradient(shape, points, voxel * 0.25)
        push = evaluate(shape, points) / np.maximum((slope * slope).sum(1), 0.2)
        points = points - np.clip(push, -voxel * 0.6, voxel * 0.6)[:, None] * slope
    return points.astype(np.float32)


def lighten(points: np.ndarray, faces: np.ndarray, target: int) -> tuple[np.ndarray, np.ndarray]:
    """Drops triangles where the surface is flat and keeps them where it bends."""
    for haste in (2, 4, 6):
        if len(faces) <= target * 1.05:
            break
        points, faces = fast_simplification.simplify(points, faces, target_count=target, agg=haste)
    if len(faces) > target * 1.05:
        # Big flat sheets bring the first tool to a halt. This one is coarser, but it always gets there.
        kept = np.zeros(faces.size, np.uint32)
        count = meshoptimizer.simplify(kept, faces.astype(np.uint32).reshape(-1), points.astype(np.float32), target_index_count=target * 3, target_error=1.0)
        faces = kept[:count].reshape(-1, 3)
    points, faces = np.asarray(points, np.float32), np.asarray(faces, np.int32)
    corner = points[faces]
    area = np.linalg.norm(np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]), axis=1)
    faces = faces[area > 1e-12]
    used, faces = np.unique(faces, return_inverse=True)
    return points[used], faces.reshape(-1, 3).astype(np.int32)


def mesh_of(shape: Shape, dense: tuple[np.ndarray, np.ndarray], target: int, voxel: float) -> Mesh:
    points, faces = lighten(*dense, target)
    points = snap(shape, points, voxel)
    return crisp(points, unit(gradient(shape, points, voxel * 0.35)), faces)


def unit(way: np.ndarray) -> np.ndarray:
    return (way / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-30)).astype(np.float32)


def crisp(points: np.ndarray, normals: np.ndarray, faces: np.ndarray, crease: float = 42, trust: float = 9) -> Mesh:
    """Keeps flat faces flat right up to their rounded edges.

    Every corner of every triangle leans the way its larger neighbours do, unless they are across a crease.
    The exact normal of the shape is better still, so it is used wherever the two agree.
    """
    corner = points[faces]
    flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0]).astype(np.float64)
    # A triangle squashed to a line faces nowhere, and phones draw that as a black dot.
    real = np.linalg.norm(flat, axis=1) > 1e-13
    faces, flat = faces[real], flat[real]
    way = unit(flat)
    # Every pair of triangles that share a corner.
    owner = np.repeat(np.arange(len(faces)), 3)
    spot = faces.reshape(-1)
    order = np.argsort(spot, kind='stable')
    count = np.bincount(spot, minlength=len(points))
    start = np.concatenate([[0], np.cumsum(count)[:-1]])
    pairs = count[spot]
    mine = np.repeat(np.arange(len(spot)), pairs)
    step = np.arange(len(mine)) - np.repeat(np.cumsum(pairs) - pairs, pairs)
    other = owner[order[start[spot][mine] + step]]
    alike = (way[owner[mine]] * way[other]).sum(1) > np.cos(np.radians(crease))
    lean = np.zeros((len(spot), 3))
    np.add.at(lean, mine[alike], flat[other[alike]])
    lean = unit(lean)
    exact = normals[spot]
    lean = np.where(((lean * exact).sum(1) > np.cos(np.radians(trust)))[:, None], exact, lean)
    # Corners that ended up with the same normal become one point again.
    key = np.column_stack([spot, np.round(lean * 50).astype(np.int64)])
    _, first, same = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return Mesh(points[spot[first]], lean[first].astype(np.float32), same.reshape(-1, 3).astype(np.int32))


def mirror(mesh: Mesh) -> Mesh:
    """The same part on the other side."""
    flip = np.array([-1, 1, 1], np.float32)
    return Mesh(mesh.points * flip, mesh.normals * flip, mesh.faces[:, ::-1])


def turned(profile: np.ndarray, sides: int, axis: str = 'x', at: tuple[float, float, float] = (0, 0, 0)) -> Mesh:
    """Spins an open outline of (radius, along) around an axis. For tyres, where every corner should be shared."""
    slope = np.gradient(profile, axis=0)
    out = np.stack([slope[:, 1], -slope[:, 0]], 1)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    angle = np.arange(sides) / sides * 2 * np.pi
    a = 'xyz'.index(axis)
    b, c = (a + 1) % 3, (a + 2) % 3
    points, normals = np.zeros((2, sides, len(profile), 3), np.float32)
    for target, (r, x) in ((points, profile.T), (normals, out.T)):
        target[..., a] = x
        target[..., b] = np.cos(angle)[:, None] * r
        target[..., c] = np.sin(angle)[:, None] * r
    index = np.arange(sides * len(profile)).reshape(sides, -1)
    beside = np.roll(index, -1, 0)
    p, q, r, s = index[:, :-1], beside[:, :-1], beside[:, 1:], index[:, 1:]
    faces = np.concatenate([np.stack([p, q, r], -1).reshape(-1, 3), np.stack([p, r, s], -1).reshape(-1, 3)])
    mesh = Mesh((points + np.array(at, np.float32)).reshape(-1, 3), normals.reshape(-1, 3), faces.astype(np.int32))
    return facing_out(mesh)


def facing_out(mesh: Mesh) -> Mesh:
    """Winds every triangle to agree with its normals."""
    corner = mesh.points[mesh.faces]
    flat = np.cross(corner[:, 1] - corner[:, 0], corner[:, 2] - corner[:, 0])
    if (flat * mesh.normals[mesh.faces].sum(1)).sum() < 0:
        mesh.faces = mesh.faces[:, ::-1].copy()
    return mesh


def merge(meshes: list[Mesh]) -> Mesh:
    start = np.cumsum([0] + [len(m.points) for m in meshes[:-1]])
    return Mesh(
        np.concatenate([m.points for m in meshes]), np.concatenate([m.normals for m in meshes]),
        np.concatenate([m.faces + s for m, s in zip(meshes, start)]).astype(np.int32))


def studs(places: list[tuple[tuple[float, float, float], tuple[float, float, float]]], radius: float, height: float, sides: int = 8) -> Mesh:
    """Bolt heads: each place is a spot and the direction the bolt faces."""
    rim = np.array([[radius, 0], [radius, height * 0.7], [radius * 0.78, height], [0.0005, height]], np.float32)
    head = turned(rim, sides, 'y')
    out = []
    for spot, way in places:
        up = np.array(way, float) / np.linalg.norm(way)
        side = np.cross(up, [0, 0, 1] if abs(up[2]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        frame = np.stack([side, up, np.cross(side, up)]).astype(np.float32)
        out.append(Mesh(head.points @ frame + np.array(spot, np.float32), head.normals @ frame, head.faces))
    return merge([facing_out(m) for m in out])
