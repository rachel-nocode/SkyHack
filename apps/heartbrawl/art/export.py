"""Shades a model in Blender and packs it small for the game: python export.py bike

The game unpacks it in src/render/sculptures.ts. Both sides must agree on the layout: a 4-byte length, a JSON
contents list, then for each piece its corners, normals, finish and shade, for a rider its bones and its place on the
painted canvas, for a hall its place on the picture of light, and last its triangles. Everything is stored one byte
plane at a time, so that it squeezes well.
"""

from __future__ import annotations

import importlib
import json
import sys
import zlib
from dataclasses import asdict, dataclass, field
from pathlib import Path

import meshoptimizer
import numpy as np

import parts
from finishes import Finish
from meshing import Mesh, merge
from parts import Item

OUT = Path(__file__).parent.parent / 'src' / 'render' / 'sculptures'
# Brightest glow a corner can store.
GLOW = 12.0
# Marks corners that take their colour from the painted canvas.
PAINTED = 128
# How far away something can be and still cast shade, in metres.
REACH = {'bike': 0.35, 'rider': 0.24, 'car': 0.8, 'hauler': 1.2, 'tollkeeper': 1.5, 'traffic': 1.0, 'staff': 0.5}


@dataclass
class Piece:
    """Everything that moves together, joined into one mesh. The numbers have one row for every corner."""

    mesh: Mesh
    finish: np.ndarray
    carry: np.ndarray | None = None
    dress: np.ndarray | None = None
    shade: np.ndarray = field(default_factory=lambda: np.zeros(0))


Level = dict[str, Piece]


def sculpt(name: str) -> list[list[Item]]:
    levels = parts.build(importlib.import_module(name), name.upper())
    if name == 'rider':
        for level, more in zip(levels, parts.build(importlib.import_module('crests'), 'CRESTS')):
            level += more
    return levels


def gather(items: list[Item], worn: bool) -> Level:
    groups: dict[str, list[Item]] = {}
    for item in items:
        for name in item.piece.split():
            groups.setdefault(name, []).append(item)
    return {name: join(group, worn) for name, group in sorted(groups.items())}


def join(items: list[Item], worn: bool) -> Piece:
    piece = Piece(merge([i.mesh for i in items]), np.concatenate([np.tile(finish_bytes(i.finish), (len(i.mesh.points), 1)) for i in items]))
    if worn:
        import skin
        piece.carry, piece.dress = np.concatenate([skin.carry(i) for i in items]), np.concatenate([skin.dress(i) for i in items])
        piece.finish[:, 0] |= np.concatenate([np.full(len(i.mesh.points), PAINTED if i.part.wrap else 0, np.uint8) for i in items])
    return piece


def finish_bytes(finish: Finish) -> np.ndarray:
    return np.array([finish.slot | finish.weave << 3, round(finish.rough * 255), round(finish.metal * 255), round(finish.glow / GLOW * 255)], np.uint8)


# ---- Shade ---------------------------------------------------------------------------------------

Group = dict[str, list[Mesh]]


def stood(name: str, level: Level) -> Group:
    """Every piece where it stands on the finished model."""
    module = importlib.import_module(name)
    return {piece: parts.standing(module, piece, made.mesh) for piece, made in level.items()}


def scenes(name: str, level: Level, beside: Group) -> list[tuple[list[str], Group]]:
    """What to shade together, and everything that stands near it. Spinning parts only count what spins with them.

    In a model of many vehicles, only the pieces that share the word before the dot stand together.
    """
    everything = stood(name, level)
    if getattr(importlib.import_module(name), 'APART', False):
        families: dict[str, list[str]] = {}
        for piece in level:
            families.setdefault(piece.partition('.')[0], []).append(piece)
        return [(family, {piece: everything[piece] for piece in family}) for family in families.values()]
    turning = [piece for piece in level if piece.endswith(('spokes', 'disc', 'wheel'))]
    options = [piece for piece in level if piece.startswith('crest.')]
    still = [piece for piece in level if piece not in turning + options]
    out = [(still, {piece: everything[piece] for piece in level if piece not in options} | beside)]
    for wheel in sorted({piece.partition('.')[0] for piece in turning}):
        out.append(([piece for piece in turning if piece.startswith(wheel)], {piece: [level[piece].mesh] for piece in level if piece.startswith(wheel)}))
    return out + [([piece], {near: everything[near] for near in (*still, piece)}) for piece in options]


def shade(name: str, level: Level, beside: Group, samples: int) -> None:
    """Measures in Blender how hidden from the sky each corner is."""
    import bpy

    import studio

    for wanted, present in scenes(name, level, beside):
        studio.open_studio(64, 64, samples)
        for light in [thing for thing in bpy.data.objects if thing.type == 'LIGHT']:
            bpy.data.objects.remove(light)
        bpy.context.scene.world.light_settings.distance = REACH[name]
        things = {piece: [studio.add_mesh(piece, mesh, bpy.data.materials.new(piece)) for mesh in meshes][0] for piece, meshes in present.items()}
        for piece in wanted:
            thing = things[piece]
            layer = thing.data.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
            thing.data.color_attributes.active_color = layer
            bpy.ops.object.select_all(action='DESELECT')
            thing.select_set(True)
            bpy.context.view_layer.objects.active = thing
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            values = np.empty(len(thing.data.vertices) * 4, np.float32)
            thing.data.color_attributes['shade'].data.foreach_get('color', values)
            level[piece].shade = 1 - values.reshape(-1, 4)[:, 0]


def neighbours(name: str) -> Group:
    """The bike shades the rider, and the rider shades the bike. Cars and trucks stand alone."""
    other = {'bike': 'rider', 'rider': 'bike'}.get(name)
    if not other:
        return {}
    pieces = stood(other, gather(sculpt(other)[1], False))
    return {f'beside {piece}': meshes for piece, meshes in pieces.items() if not piece.startswith('crest.')}


# ---- Packing -------------------------------------------------------------------------------------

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


def pack(levels: list[Level], more: dict[str, object]) -> bytes:
    everything = np.concatenate([piece.mesh.points for level in levels for piece in level.values()])
    low, size = everything.min(0), np.ptp(everything, axis=0).max()
    contents, body = [], []
    for number, level in enumerate(levels):
        for name, piece in level.items():
            index, old = order(piece.mesh)
            spots = np.round((piece.mesh.points[old] - low) / size * 65535).astype(np.uint16)
            normals = np.round(piece.mesh.normals[old] * 127).astype(np.int8)
            dark = np.round(np.clip(piece.shade[old], 0, 1) * 255).astype(np.uint8)[:, None]
            corners = triangles(index)
            contents.append({'name': name, 'level': number, 'points': len(old), 'corners': len(index), 'wide': len(corners) // len(index)})
            rows = [spots, normals, piece.finish[old], dark, *(extra[old] for extra in (piece.carry, piece.dress) if extra is not None)]
            body += [*map(planes, rows), corners]
    table = {'low': [round(float(v), 6) for v in low], 'size': round(float(size), 6), 'glow': GLOW, 'pieces': contents, **more}
    head = json.dumps(table, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    return zlib.compress(len(head).to_bytes(4, 'little') + head + b''.join(body), 9)


def details(name: str) -> dict[str, object]:
    """What the game needs to know about a model besides its shape."""
    if name == 'rider':
        import rig
        import skin
        return {'pose': {joint: [round(float(v), 5) for v in at] for joint, at in rig.POSE.items()}, 'bones': rig.BONES, 'canvas': skin.CANVAS}
    module = importlib.import_module(name)
    return {'machine': {'axles': [asdict(axle) for axle in module.AXLES], **module.SPOTS}} if hasattr(module, 'AXLES') else {}


def main(name: str, samples: str = '48') -> None:
    levels = [gather(items, name == 'rider') for items in sculpt(name)]
    beside = neighbours(name)
    for level in levels:
        shade(name, level, beside, int(samples))
    data = pack(levels, details(name))
    OUT.mkdir(exist_ok=True)
    (OUT / f'{name}.bin').write_bytes(data)
    for number, level in enumerate(levels):
        print('level', number, {name: len(piece.mesh.faces) for name, piece in level.items()}, sum(len(piece.mesh.points) for piece in level.values()), 'corners')
    print(f'{name}.bin', round(len(data) / 1024), 'KB')


if __name__ == '__main__':
    main(*sys.argv[1:])
