"""Halls with real light in them: python halls.py hospital

Blender works out how daylight and lamps bounce around a hall, and the game only has to look it up. A hall is a list of
sheets, flat or bent. Each one gets its own patch on a single picture of light, the way a tailor lays pieces on a cloth.
The walls go to `src/render/halls/<name>.bin`, packed like every other model, and the light to `<name>.webp` beside it.

Like everything here, halls are in metres with Y up. The road runs through them along -Z.
"""

from __future__ import annotations

import importlib
import os
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, Sequence

import numpy as np

from finishes import Finish
from meshing import Mesh, unit

# How big the picture of light is, and the dots between two patches.
WIDE, HIGH = 2048, 1024
GAP = 2
# The brightest light the picture can hold. White paint in light of 1 looks as bright as a lamp that glows with 1.
BRIGHTEST = 6.0

# Fine textures that the game draws on top. The numbers match `PATTERNS` in `src/render/hall-material.ts`.
PLAIN, BOARDS, TERRAZZO = range(3)

Spot = Sequence[float]


@dataclass
class Sheet:
    """A grid of corners, seen from the side where its rows run to the right and its columns run up. `sharp` is how much room it gets on the picture."""

    spots: np.ndarray
    finish: Finish
    sharp: float = 1.0
    place: np.ndarray = field(default_factory=lambda: np.zeros(0))

    def __post_init__(self) -> None:
        self.spots = np.asarray(self.spots, np.float64)

    @property
    def steps(self) -> tuple[np.ndarray, np.ndarray]:
        """Metres from the first corner, along the rows and along the columns."""
        def walk(axis: int) -> np.ndarray:
            gaps = np.linalg.norm(np.diff(self.spots, axis=axis), axis=-1).mean(1 - axis)
            return np.concatenate([[0], np.cumsum(gaps)])
        return walk(0), walk(1)

    def normals(self) -> np.ndarray:
        rows, columns = (np.gradient(self.spots, axis=axis) for axis in (0, 1))
        return unit(np.cross(rows, columns).reshape(-1, 3)).reshape(self.spots.shape)

    def mesh(self) -> Mesh:
        index = np.arange(self.spots.shape[0] * self.spots.shape[1]).reshape(self.spots.shape[:2])
        a, b, c, d = index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]
        faces = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
        return Mesh(self.spots.reshape(-1, 3).astype(np.float32), self.normals().reshape(-1, 3).astype(np.float32), faces.astype(np.int32))


# ---- Making sheets -------------------------------------------------------------------------------

def flat(corner: Spot, across: Spot, up: Spot, finish: Finish, sharp: float = 1.0, steps: tuple[int, int] = (1, 1)) -> Sheet:
    """A rectangle that starts at `corner`. Seen from the front, `across` points right and `up` points up."""
    s, t = (np.linspace(0, 1, n + 1) for n in steps)
    return Sheet(np.array(corner, float) + s[:, None, None] * np.array(across, float) + t[None, :, None] * np.array(up, float), finish, sharp)


def between(first: np.ndarray, second: np.ndarray, finish: Finish, sharp: float = 1.0) -> Sheet:
    """A strip between two lines of spots. The first line runs to the right with the second one above it."""
    return Sheet(np.stack([first, second], 1), finish, sharp)


def drawn(outline: Sequence[tuple[float, float]], start: float, end: float, finish: Finish, sharp: float = 1.0, steps: int = 1) -> Sheet:
    """An outline of (x, y) spots pulled along the hall. An outline that runs from left to right faces up."""
    flat_line = np.array(outline, float)
    return Sheet(np.stack([np.column_stack([flat_line, np.full(len(flat_line), z)]) for z in np.linspace(start, end, steps + 1)], 1), finish, sharp)


def crate(low: Spot, high: Spot, finish: Finish, sides: str = 'xXyYzZ', sharp: float = 1.0) -> list[Sheet]:
    """A box. `sides` lists the faces that anyone can see: a small letter for the low end of that axis, a capital for the high end."""
    (x, y, z), (X, Y, Z) = low, high
    w, h, d = X - x, Y - y, Z - z
    faces = {
        'x': ((x, y, z), (0, 0, d), (0, h, 0)), 'X': ((X, y, Z), (0, 0, -d), (0, h, 0)),
        'y': ((x, y, z), (w, 0, 0), (0, 0, d)), 'Y': ((x, Y, Z), (w, 0, 0), (0, 0, -d)),
        'z': ((X, y, z), (-w, 0, 0), (0, h, 0)), 'Z': ((x, y, Z), (w, 0, 0), (0, h, 0)),
    }
    return [flat(*faces[side], finish, sharp) for side in sides]


def drum(at: Spot, profile: Sequence[tuple[float, float]], finish: Finish, sides: int = 16, sharp: float = 1.0) -> Sheet:
    """Something round that stands up: rows of (radius, height), from the bottom to the top."""
    angle = np.linspace(0, -2 * np.pi, sides + 1)[:, None]
    radius, height = np.array(profile, float).T
    spots = np.stack([np.cos(angle) * radius, np.broadcast_to(height, (sides + 1, len(height))), np.sin(angle) * radius], -1)
    return Sheet(spots + np.array(at, float), finish, sharp)


def mirrored(sheets: Iterable[Sheet]) -> list[Sheet]:
    """The same sheets on both sides of the hall."""
    sheets = list(sheets)
    return sheets + [Sheet((sheet.spots * [-1, 1, 1])[::-1], sheet.finish, sheet.sharp) for sheet in sheets]


def moved(sheets: Iterable[Sheet], at: Spot, turn: float = 0.0) -> list[Sheet]:
    """The same sheets somewhere else, turned to the left by so many degrees."""
    angle = np.radians(turn)
    matrix = np.array([[np.cos(angle), 0, -np.sin(angle)], [0, 1, 0], [np.sin(angle), 0, np.cos(angle)]])
    return [Sheet(sheet.spots @ matrix + np.array(at, float), sheet.finish, sheet.sharp) for sheet in sheets]


# ---- Laying them on the picture ------------------------------------------------------------------

def lay_out(sheets: Sequence[Sheet]) -> float:
    """Gives every sheet a patch of the picture, as big as fits. Returns how many dots a metre gets."""
    sizes = np.array([[steps[-1] for steps in sheet.steps] for sheet in sheets])
    sharp = np.array([sheet.sharp for sheet in sheets])
    few, many = 1.0, 200.0
    while many - few > 0.05:
        dots = (few + many) / 2
        few, many = (dots, many) if _shelves(sizes, sharp * dots) is not None else (few, dots)
    for sheet, place in zip(sheets, _shelves(sizes, sharp * few)):
        sheet.place = place
    return few


def _shelves(sizes: np.ndarray, dots: np.ndarray) -> np.ndarray | None:
    """Patches as (x, y, width, height, turned), side by side on shelves, or nothing if they do not fit."""
    room = np.maximum(np.ceil(sizes * dots[:, None]), 2).astype(int)
    turned = room[:, 1] > room[:, 0]
    room = np.where(turned[:, None], room[:, ::-1], room)
    out = np.zeros((len(room), 5), int)
    x, y, shelf = GAP, GAP, 0
    for i in np.lexsort((-room[:, 0], -room[:, 1])):
        wide, high = room[i]
        if wide + GAP * 2 > WIDE:
            return None
        if x + wide + GAP > WIDE:
            x, y, shelf = GAP, y + shelf + GAP, 0
        if y + high + GAP > HIGH:
            return None
        out[i] = x, y, wide, high, turned[i]
        x, shelf = x + wide + GAP, max(shelf, high)
    return out


def spots_on_picture(sheet: Sheet) -> np.ndarray:
    """Where each corner of a sheet lies on the picture, from 0 to 1, counted from the bottom left. Half a dot inside its patch, so that no light leaks in from next door."""
    s, t = (steps / max(steps[-1], 1e-9) for steps in sheet.steps)
    s, t = np.meshgrid(s, t, indexing='ij')
    x, y, wide, high, turned = sheet.place
    if turned:
        s, t = 1 - t, s
    return np.stack([(x + 0.5 + s * (wide - 1)) / WIDE, (y + 0.5 + t * (high - 1)) / HIGH], -1).reshape(-1, 2)


# ---- Light ---------------------------------------------------------------------------------------

def _join(sheets: Sequence[Sheet]) -> tuple[Mesh, np.ndarray]:
    from meshing import merge
    return merge([sheet.mesh() for sheet in sheets]), np.concatenate([spots_on_picture(sheet) for sheet in sheets])


def build_scene(hall, sheets: Sequence[Sheet], samples: int):
    """Puts the hall into an empty Blender scene, with its lights and whatever else stands around in it. Returns the walls."""
    import bpy

    import studio

    studio.open_studio(int(os.environ.get("WIDTH", 960)), int(os.environ.get("HEIGHT", 540)), samples)
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing)
    mesh, spots = _join(sheets)
    walls = studio.add_mesh('walls', mesh, studio.material_for(sheets[0].finish, hall.COLORS))
    finishes = list(dict.fromkeys(sheet.finish for sheet in sheets))
    walls.data.materials.clear()
    for finish in finishes:
        material = studio.material_for(finish, hall.COLORS)
        shader = material.node_tree.nodes['Principled BSDF']
        shader.inputs['Emission Strength'].default_value = finish.glow
        walls.data.materials.append(material)
    counts = [len(sheet.mesh().faces) for sheet in sheets]
    walls.data.polygons.foreach_set('material_index', np.repeat([finishes.index(sheet.finish) for sheet in sheets], counts).astype(np.int32))
    layer = walls.data.uv_layers.new(name='light')
    layer.data.foreach_set('uv', spots[mesh.faces.reshape(-1)].astype(np.float32).ravel())
    for name, thing, finish in hall.furniture():
        studio.add_mesh(name, thing, studio.material_for(finish, hall.COLORS))
    hall.lights()
    return walls


def bake(walls, sun_only: bool) -> np.ndarray:
    """What falls on every dot of the picture, as (row, column, colour) from the bottom up. White paint there would look exactly that bright."""
    import bpy

    scene = bpy.context.scene
    picture = bpy.data.images.new('light', WIDE, HIGH, float_buffer=True, is_data=True)
    for material in walls.data.materials:
        nodes = material.node_tree.nodes
        nodes.active = nodes.get('light') or nodes.new('ShaderNodeTexImage')
        nodes.active.name, nodes.active.image = 'light', picture
    if sun_only:
        for lamp in [thing for thing in scene.objects if thing.type == 'LIGHT' and thing.data.type != 'SUN']:
            bpy.data.objects.remove(lamp)
        for material in bpy.data.materials:
            material.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
        scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    bpy.ops.object.select_all(action='DESELECT')
    walls.select_set(True)
    bpy.context.view_layer.objects.active = walls
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'} if sun_only else {'DIRECT', 'INDIRECT'}, margin=GAP, use_clear=True, target='IMAGE_TEXTURES')
    values = np.empty(WIDE * HIGH * 4, np.float32)
    picture.pixels.foreach_get(values)
    return values.reshape(HIGH, WIDE, 4)[..., :3]


def without_grain(light: np.ndarray) -> np.ndarray:
    """Smooths out the grain that is left after a few hundred rays, but no edges. Blender's own filter for finished pictures does it."""
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    grainy = bpy.data.images.new('grainy', WIDE, HIGH, float_buffer=True, is_data=True)
    grainy.pixels.foreach_set(np.concatenate([light, np.ones((HIGH, WIDE, 1), np.float32)], 2).ravel())
    grainy.update()
    steps = bpy.data.node_groups.new('steps', 'CompositorNodeTree')
    steps.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    source, smooth, result = (steps.nodes.new(kind) for kind in ('CompositorNodeImage', 'CompositorNodeDenoise', 'NodeGroupOutput'))
    source.image = grainy
    steps.links.new(source.outputs[0], smooth.inputs[0])
    steps.links.new(smooth.outputs[0], result.inputs[0])
    scene.compositing_node_group = steps
    # It only runs after a render, so there is one of nothing.
    scene.camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(scene.camera)
    render = scene.render
    render.engine, scene.cycles.samples = 'CYCLES', 1
    render.resolution_x, render.resolution_y = WIDE, HIGH
    render.compositor_device = render.compositor_denoise_device = 'CPU'
    render.image_settings.file_format, render.image_settings.color_depth = 'OPEN_EXR', '32'
    render.filepath = '/tmp/skyline-art/smooth.exr'
    bpy.ops.render.render(write_still=True)
    values = np.empty(WIDE * HIGH * 4, np.float32)
    bpy.data.images.load(render.filepath).pixels.foreach_get(values)
    return values.reshape(HIGH, WIDE, 4)[..., :3]


def save_light(path: Path, light: np.ndarray, sun: np.ndarray) -> None:
    """One picture, from the top down: the light, and below it how much sun gets in. Square roots leave more steps for the dark parts."""
    from PIL import Image

    steps = lambda values: np.round(np.sqrt(np.clip(values, 0, 1)) * 255).astype(np.uint8)[::-1]
    Image.fromarray(np.concatenate([steps(light / BRIGHTEST), np.repeat(steps(sun)[..., None], 3, 2)])).save(path, quality=90, method=6)


def pack_walls(sheets: Sequence[Sheet], floor: Finish) -> bytes:
    """The floor stays on its own, because the game lets it mirror everything else."""
    from export import Piece, finish_bytes, pack

    def piece(some: Sequence[Sheet]) -> Piece:
        mesh, spots = _join(some)
        finish = np.concatenate([np.tile(finish_bytes(sheet.finish), (sheet.spots.shape[0] * sheet.spots.shape[1], 1)) for sheet in some])
        return Piece(mesh, finish, dress=np.round(spots * 65535).astype(np.uint16), shade=np.zeros(len(mesh.points)))

    return pack([{'floor': piece([sheet for sheet in sheets if sheet.finish == floor]), 'walls': piece([sheet for sheet in sheets if sheet.finish != floor])}], {'brightest': BRIGHTEST})


def finish(name: str, hall, sheets: Sequence[Sheet]) -> None:
    """Turns what was worked out into the two files of the game. The sun is kept apart, so that riders can throw their shadows into it."""
    from export import OUT as MODELS

    out = MODELS.parent / 'halls'
    out.mkdir(exist_ok=True)
    worked_out = np.load(f'/tmp/skyline-art/{name}-light.npz')
    everything, straight = worked_out['everything'], worked_out['straight']
    sun = straight.max(2) * np.pi / hall.SUN_POWER
    save_light(out / f'{name}.webp', without_grain(np.maximum(everything - straight, 0)), sun)
    (out / f'{name}.bin').write_bytes(pack_walls(sheets, hall.FLOOR))
    for file in (f'{name}.bin', f'{name}.webp'):
        print(file, round((out / file).stat().st_size / 1024), 'KB')


def main(name: str, task: str = 'bake', *options: str) -> None:
    hall = importlib.import_module(name)
    sheets: list[Sheet] = hall.build()
    dots = lay_out(sheets)
    mesh, _ = _join(sheets)
    print(f'{len(sheets)} sheets, {len(mesh.faces)} triangles, {len(mesh.points)} corners, {dots:.1f} dots a metre', flush=True)
    if task == 'finish':
        return finish(name, hall, sheets)
    walls = build_scene(hall, sheets, int(options[0]))
    if task == 'look':
        import studio
        # After the number of samples come the views: x:y:z:look x:look y:look z:lens
        for i, view in enumerate(options[1:]):
            x, y, z, *there, lens = map(float, view.split(':'))
            studio.shoot(f'/tmp/skyline-art/{name}-{i}.png', (x, y, z), tuple(there), lens)
        return
    everything = bake(walls, sun_only=False)
    print('light is done', flush=True)
    straight = bake(walls, sun_only=True)
    print('sun is done', flush=True)
    np.savez_compressed(f'/tmp/skyline-art/{name}-light.npz', everything=everything, straight=straight)
    finish(name, hall, sheets)


if __name__ == '__main__':
    main(*sys.argv[1:])
