"""Keeps the list of parts in a model and sculpts them side by side, reusing any that have not changed."""

from __future__ import annotations

import ast
import hashlib
import inspect
import os
import tempfile
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from multiprocessing import get_context
from pathlib import Path
from types import ModuleType
from typing import Callable

import numpy as np

import meshing
import shapes
from finishes import Finish
from meshing import Mesh
from shapes import Shape

CACHE = Path(os.environ.get('ART_CACHE', Path(tempfile.gettempdir()) / 'skyline-art'))
# Triangles kept in each level of detail: close up, mid range, far away.
LEVELS = (1.0, 0.3, 0.085)


@dataclass(frozen=True)
class Part:
    name: str
    piece: str
    finish: Finish
    build: Callable[[], Shape | list[Mesh]]
    faces: int
    voxel: float
    both: bool
    levels: int
    lining: tuple[Finish, Callable[[], Shape]] | None


@dataclass
class Skinned:
    """One finished mesh and what it is made of."""

    piece: str
    finish: Finish
    mesh: Mesh


class Model:
    def __init__(self) -> None:
        self.parts: list[Part] = []

    def part(
        self, piece: str, finish: Finish, faces: int = 400, voxel: float = 0.002, both: bool = False, levels: int = 3,
        lining: tuple[Finish, Callable[[], Shape]] | None = None,
    ) -> Callable[[Callable], Callable]:
        """Adds what the function below it makes. `both` sculpts the right side and mirrors it. `levels` is how many
        levels of detail keep the part. `lining` gives the inside of a thin panel its own finish."""
        def add(build: Callable) -> Callable:
            self.parts.append(Part(build.__name__, piece, finish, build, faces, voxel, both, levels, lining))
            return build
        return add


def _sources(module: ModuleType) -> dict[str, str]:
    """The code behind every name defined in a model file."""
    lines = inspect.getsource(module).splitlines(keepends=True)
    found = {}
    for node in ast.parse(''.join(lines)).body:
        text = ''.join(lines[node.lineno - 1:node.end_lineno])
        if isinstance(node, ast.FunctionDef):
            found[node.name] = text
        elif isinstance(node, ast.Assign):
            found |= {name.id: text for target in node.targets for name in ast.walk(target) if isinstance(name, ast.Name)}
    return found


def _key(part: Part, sources: dict[str, str]) -> str:
    """Changes when anything the part is made from changes, so only that part is sculpted again."""
    used, waiting = {}, [part.build.__name__]
    while waiting:
        name = waiting.pop()
        used[name] = sources[name]
        words = {node.id for node in ast.walk(ast.parse(sources[name])) if isinstance(node, ast.Name)}
        waiting += [word for word in words if word in sources and word not in used]
    if part.lining:
        used['lining'] = inspect.getsource(part.lining[1])
    text = [repr(sorted(used.items())), repr((part.faces, part.voxel, part.both, part.levels, LEVELS))]
    text += [inspect.getsource(module) for module in (shapes, meshing)]
    return hashlib.sha1('\n'.join(text).encode()).hexdigest()[:20]


def _sculpt(part: Part) -> list[list[tuple[int, np.ndarray, np.ndarray, np.ndarray]]]:
    made = part.build()
    if isinstance(made, list):
        return [[(0, m.points, m.normals, m.faces)] for m in made]
    dense = meshing.sculpt(made, part.voxel)
    levels = []
    for share in LEVELS[:part.levels]:
        mesh = meshing.mesh_of(made, dense, max(16, int(part.faces * share)), part.voxel)
        levels.append([(kind, m.points, m.normals, m.faces) for kind, m in enumerate(_split(mesh, part.lining)) if len(m.faces)])
    return levels


def _split(mesh: Mesh, lining: tuple[Finish, Callable[[], Shape]] | None) -> list[Mesh]:
    if not lining:
        return [mesh]
    hidden = (meshing.evaluate(lining[1](), mesh.points) < 0)[mesh.faces].all(1)
    return [_only(mesh, ~hidden), _only(mesh, hidden)]


def _only(mesh: Mesh, keep: np.ndarray) -> Mesh:
    used, faces = np.unique(mesh.faces[keep], return_inverse=True)
    return Mesh(mesh.points[used], mesh.normals[used], faces.reshape(-1, 3).astype(np.int32))


def _work(module: str, model: str, index: int, path: str) -> str:
    part = getattr(__import__(module), model).parts[index]
    rows = {}
    for level, meshes in enumerate(_sculpt(part)):
        for kind, points, normals, faces in meshes:
            rows |= {f'{level}.{kind}.p': points, f'{level}.{kind}.n': normals, f'{level}.{kind}.f': faces}
    np.savez(path, **rows)
    return part.name


def build(module: ModuleType, name: str, only: str = '', jobs: int = 4) -> list[list[Skinned]]:
    """Sculpts every part and returns the meshes for each level of detail."""
    model: Model = getattr(module, name)
    CACHE.mkdir(parents=True, exist_ok=True)
    sources = _sources(module)
    chosen = [(i, p) for i, p in enumerate(model.parts) if not only or any(word in p.name for word in only.split(','))]
    paths = {i: CACHE / f'{p.name}-{_key(p, sources)}.npz' for i, p in chosen}
    missing = [i for i, path in paths.items() if not path.exists()]
    if missing:
        with ProcessPoolExecutor(jobs, mp_context=get_context('spawn')) as pool:
            for done in [pool.submit(_work, module.__name__, name, i, str(paths[i])) for i in missing]:
                print('sculpted', done.result(), flush=True)
    levels: list[list[Skinned]] = [[] for _ in LEVELS]
    for i, part in chosen:
        with np.load(paths[i]) as saved:
            for label in sorted({key[:-2] for key in saved.files}):
                level, kind = map(int, label.split('.'))
                mesh = Mesh(*(saved[f'{label}.{k}'] for k in 'pnf'))
                finish = part.lining[0] if kind and part.lining else part.finish
                sides = [mesh, meshing.mirror(mesh)] if part.both else [mesh]
                levels[level] += [Skinned(part.piece, finish, side) for side in sides]
    return levels
