"""Shades a model in Blender and packs it small for the game: python export.py bike

The game unpacks it in src/render/sculptures.ts. Both sides must agree on the layout:
a 4-byte length, a JSON contents list, then for each piece its corners, normals, finish, shade and
triangles, one byte plane at a time so that it squeezes well.
"""

from __future__ import annotations

import importlib
import json
import sys
import zlib
from pathlib import Path

import meshoptimizer
import numpy as np

import parts
from finishes import Finish
from meshing import Mesh, merge
from parts import Skinned

OUT = Path(__file__).parent.parent / 'src' / 'render' / 'sculptures'
# Brightest glow a corner can store.
GLOW = 12.0
PIECES = {'bike': {'front': (0, 0.3, -0.71), 'rear': (0, 0.318, 0.7)}}


def gather(items: list[Skinned]) -> dict[str, tuple[Mesh, np.ndarray]]:
    """Joins everything that moves together into one mesh, with a finish for every corner."""
    pieces: dict[str, list[Skinned]] = {}
    for item in items:
        pieces.setdefault(item.piece, []).append(item)
    return {name: (merge([i.mesh for i in group]), np.concatenate([np.tile(finish_bytes(i.finish), (len(i.mesh.points), 1)) for i in group]))
            for name, group in sorted(pieces.items())}


def finish_bytes(finish: Finish) -> np.ndarray:
    return np.array([finish.slot | finish.weave << 3, round(finish.rough * 255), round(finish.metal * 255), round(finish.glow / GLOW * 255)], np.uint8)


def shade(pieces: dict[str, tuple[Mesh, np.ndarray]], places: dict[str, tuple[float, float, float]], samples: int) -> dict[str, np.ndarray]:
    """How hidden from the sky each corner is, measured in Blender. Spinning parts only count what spins with them."""
    import bpy

    import studio

    def place(name: str) -> np.ndarray:
        return np.array(places.get(name.partition('.')[0], (0, 0, 0)), np.float32)

    turning = [name for name in pieces if name.endswith(('spokes', 'disc'))]
    still = [name for name in pieces if name not in turning]
    groups = [(still, still)] + [([name for name in turning if name.startswith(wheel)], [name for name in pieces if name.startswith(wheel)]) for wheel in ('front', 'rear')]
    out: dict[str, np.ndarray] = {}
    for wanted, present in groups:
        studio.open_studio(64, 64, samples)
        for light in [thing for thing in bpy.data.objects if thing.type == 'LIGHT']:
            bpy.data.objects.remove(light)
        bpy.context.scene.world.light_settings.distance = 0.35
        things = {}
        for name in present:
            mesh = pieces[name][0]
            lifted = Mesh(mesh.points + place(name), mesh.normals, mesh.faces)
            things[name] = studio.add_mesh(name, lifted, bpy.data.materials.new(name))
        for name in wanted:
            thing = things[name]
            layer = thing.data.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
            thing.data.color_attributes.active_color = layer
            bpy.ops.object.select_all(action='DESELECT')
            thing.select_set(True)
            bpy.context.view_layer.objects.active = thing
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            values = np.empty(len(thing.data.vertices) * 4, np.float32)
            thing.data.color_attributes['shade'].data.foreach_get('color', values)
            out[name] = 1 - values.reshape(-1, 4)[:, 0]
    return out


def order(mesh: Mesh) -> tuple[np.ndarray, np.ndarray]:
    """The order that suits a graphics card best, which also squeezes best. Returns triangles and the old corner of each new one."""
    index = mesh.faces.astype(np.uint32).reshape(-1)
    count = len(mesh.points)
    meshoptimizer.optimize_vertex_cache(index, index.copy(), len(index), count)
    used, first = np.unique(index, return_index=True)
    old = used[np.argsort(first)]
    new = np.zeros(count, np.uint32)
    new[old] = np.arange(len(old))
    return new[index], old


def planes(values: np.ndarray) -> bytes:
    """Steps between neighbours instead of the numbers themselves, split into low bytes and high bytes."""
    steps = np.diff(values.astype(np.int64), axis=0, prepend=np.zeros((1, values.shape[1]), np.int64))
    size = values.dtype.itemsize
    half = 1 << (size * 8 - 1)
    steps = (steps + half) % (half * 2) - half
    zigzag = np.where(steps < 0, -steps * 2 - 1, steps * 2).astype(np.uint32)
    return b''.join(((zigzag >> (8 * k)) & 255).astype(np.uint8).T.tobytes() for k in range(size))


def triangles(index: np.ndarray) -> bytes:
    """Each corner as its distance back from the newest corner so far. 0 means "a new one"."""
    newest = np.maximum.accumulate(np.concatenate([[-1], index.astype(np.int64)]))[:-1] + 1
    back = (newest - index).astype(np.uint32)
    return b''.join(((back >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(2 if back.max() < 65536 else 3))


def pack(levels: list[dict[str, tuple[Mesh, np.ndarray]]], shades: list[dict[str, np.ndarray]]) -> bytes:
    everything = np.concatenate([mesh.points for level in levels for mesh, _ in level.values()])
    low, size = everything.min(0), np.ptp(everything, axis=0).max()
    contents, body = [], []
    for number, level in enumerate(levels):
        for name, (mesh, finish) in level.items():
            index, old = order(mesh)
            spots = np.round((mesh.points[old] - low) / size * 65535).astype(np.uint16)
            normals = np.round(mesh.normals[old] * 127).astype(np.int8)
            dark = np.round(np.clip(shades[number][name][old], 0, 1) * 255).astype(np.uint8)[:, None]
            corners = triangles(index)
            contents.append({'name': name, 'level': number, 'points': len(old), 'corners': len(index), 'wide': len(corners) // len(index)})
            body += [planes(spots), planes(normals), planes(finish[old]), planes(dark), corners]
    head = json.dumps({'low': [round(float(v), 6) for v in low], 'size': round(float(size), 6), 'glow': GLOW, 'pieces': contents}, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    return zlib.compress(len(head).to_bytes(4, 'little') + head + b''.join(body), 9)


def main(name: str, samples: str = '48') -> None:
    levels = [gather(items) for items in parts.build(importlib.import_module(name), name.upper())]
    shades = [shade(level, PIECES.get(name, {}), int(samples)) for level in levels]
    OUT.mkdir(exist_ok=True)
    data = pack(levels, shades)
    (OUT / f'{name}.bin').write_bytes(data)
    for number, level in enumerate(levels):
        print('level', number, sum(len(m.faces) for m, _ in level.values()), 'triangles', sum(len(m.points) for m, _ in level.values()), 'corners')
    print(f'{name}.bin', round(len(data) / 1024), 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
