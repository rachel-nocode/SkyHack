"""A photo studio in Blender, for judging a model before it goes into the game."""

from __future__ import annotations

import os

import bpy
import numpy as np
from mathutils import Vector

from finishes import ACCENT, CARBON, GOLD, HEAT, LAMP, PAINT, RUBBER, STEEL, TAIL, Finish
from meshing import Mesh

COLORS = {
    PAINT: (0.82, 0.82, 0.8), ACCENT: (0.75, 0.045, 0.012), RUBBER: (0.0055, 0.006, 0.0075), STEEL: (0.4, 0.44, 0.47),
    GOLD: (0.52, 0.25, 0.042), TAIL: (1.0, 0.02, 0.005), LAMP: (1.0, 0.9, 0.72), HEAT: (1.0, 0.2, 0.02),
}


def to_blender(p: np.ndarray) -> np.ndarray:
    """The game's Y is up and it faces -Z. Blender's Z is up, and models face +Y here."""
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def add_mesh(name: str, mesh: Mesh, material: bpy.types.Material) -> bpy.types.Object:
    data = bpy.data.meshes.new(name)
    points, faces = to_blender(mesh.points), mesh.faces
    data.vertices.add(len(points))
    data.vertices.foreach_set('co', points.astype(np.float32).ravel())
    data.loops.add(len(faces) * 3)
    data.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    data.polygons.add(len(faces))
    data.polygons.foreach_set('loop_start', np.arange(0, len(faces) * 3, 3, dtype=np.int32))
    data.update()
    data.normals_split_custom_set_from_vertices(to_blender(mesh.normals).tolist())
    data.materials.append(material)
    thing = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(thing)
    return thing


def material_for(finish: Finish, clay: bool = False) -> bpy.types.Material:
    key = f'{finish}-{clay}'
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    material = bpy.data.materials.new(key)
    material.use_nodes = True
    shader = material.node_tree.nodes['Principled BSDF']
    colour = (0.35, 0.35, 0.36) if clay else COLORS[finish.slot]
    shader.inputs['Base Color'].default_value = (*colour, 1)
    shader.inputs['Roughness'].default_value = 0.42 if clay else finish.rough
    shader.inputs['Metallic'].default_value = 0 if clay else finish.metal
    if not clay and finish.slot in (PAINT, ACCENT) or finish.weave == CARBON:
        shader.inputs['Coat Weight'].default_value = 1
        shader.inputs['Coat Roughness'].default_value = 0.04
    if finish.glow and not clay:
        shader.inputs['Emission Color'].default_value = (*colour, 1)
        shader.inputs['Emission Strength'].default_value = finish.glow * 0.4
    return material


def open_studio(width: int, height: int, samples: int) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.max_bounces = 4
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = int(os.environ.get('THREADS', os.cpu_count() or 4))
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.view_settings.view_transform = 'AgX'
    world = scene.world = bpy.data.worlds.new('studio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.16, 0.18, 0.23, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    floor = bpy.data.meshes.new('floor')
    floor.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
    ground = bpy.data.objects.new('floor', floor)
    dark = bpy.data.materials.new('floor')
    dark.use_nodes = True
    dark.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.07, 0.07, 0.08, 1)
    dark.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.5
    floor.materials.append(dark)
    scene.collection.objects.link(ground)
    for name, at, size, power, tint in (
        ('key', (3.2, 2.2, 3.6), 2.2, 330, (1, 0.93, 0.84)), ('fill', (-3.6, 1.2, 2.2), 2.6, 170, (0.8, 0.88, 1)),
        ('back', (1.2, -4.2, 2.6), 2.4, 300, (1, 0.86, 0.72)), ('top', (0, 0, 4.2), 2.6, 150, (1, 1, 1)),
    ):
        light = bpy.data.lights.new(name, 'AREA')
        light.size, light.energy, light.color = size, power, tint
        lamp = bpy.data.objects.new(name, light)
        lamp.location = at
        lamp.rotation_euler = (Vector((0, 0, 0.6)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(lamp)


def shoot(path: str, eye: tuple[float, float, float], look: tuple[float, float, float], lens: float = 60) -> None:
    """`eye` and `look` are in the game's own axes."""
    scene = bpy.context.scene
    camera = bpy.data.objects.get('camera')
    if not camera:
        camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
        scene.collection.objects.link(camera)
        scene.camera = camera
    here, there = (Vector(to_blender(np.array([p], float))[0]) for p in (eye, look))
    camera.location = here
    camera.rotation_euler = (there - here).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = lens
    camera.data.clip_start = 0.02
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

