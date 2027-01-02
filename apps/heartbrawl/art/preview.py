"""Photographs a model: python preview.py bike [parts] [level] [views] [WxH] [samples] [model to show beside it]"""

import importlib
import math
import sys

import parts

def around(turn: float, distance: float, height: float, look: tuple[float, float, float] = (0, 0.6, 0)) -> tuple[float, float, float]:
    """A spot on a circle around the model. 0 degrees is straight behind, 90 is its right side, 180 is in front."""
    angle = math.radians(turn)
    return look[0] + math.sin(angle) * distance, height, look[2] + math.cos(angle) * distance


VIEWS = {
    'back': (around(28, 2.5, 1.35, (0, 0.62, 0.1)), (0, 0.62, 0.1), 62),
    'race': (around(4, 3.4, 1.75, (0, 0.62, 0)), (0, 0.66, 0), 70),
    'side': (around(90, 3.2, 0.95, (0, 0.6, 0)), (0, 0.6, 0), 60),
    'left': (around(-90, 3.2, 0.95, (0, 0.6, 0)), (0, 0.6, 0), 60),
    'front': (around(142, 2.6, 1.15, (0, 0.6, -0.1)), (0, 0.6, -0.1), 62),
    'face': (around(168, 2.0, 0.95, (0, 0.75, -0.4)), (0, 0.72, -0.4), 85),
    'nose': (around(132, 1.5, 1.05, (0, 0.75, -0.55)), (0, 0.76, -0.55), 75),
    'tail': (around(24, 1.35, 1.25, (0, 0.85, 0.7)), (0, 0.83, 0.7), 75),
    'high': (around(35, 2.4, 2.1, (0, 0.8, 0)), (0, 0.8, 0), 62),
    'low': (around(60, 1.9, 0.45, (0, 0.45, 0.4)), (0, 0.45, 0.4), 60),
    'chase': (around(0, 3.4, 2.2, (0, 0.9, 0)), (0, 0.95, 0), 62),
    'spine': (around(18, 1.7, 1.95, (0, 1.15, 0.15)), (0, 1.15, 0.12), 60),
    'rider': (around(90, 2.7, 1.2, (0, 0.95, 0.05)), (0, 0.95, 0.05), 70),
    'hero': (around(140, 2.3, 1.35, (0, 1.0, 0)), (0, 1.0, 0), 62),
    'head': (around(135, 1.1, 1.5, (0, 1.46, -0.12)), (0, 1.45, -0.12), 85),
    'nape': (around(28, 1.1, 1.75, (0, 1.45, -0.1)), (0, 1.44, -0.1), 85),
    'cheek': (around(90, 1.1, 1.46, (0, 1.45, -0.12)), (0, 1.45, -0.12), 85),
    'hand': (around(150, 0.75, 1.25, (0.34, 0.95, -0.33)), (0.34, 0.95, -0.33), 85),
    'fist': (around(60, 0.75, 1.1, (0.34, 0.95, -0.33)), (0.34, 0.95, -0.33), 85),
    'boot': (around(70, 1.0, 0.75, (0.2, 0.5, 0.36)), (0.2, 0.5, 0.36), 70),
    'heel': (around(20, 1.0, 0.75, (0.2, 0.5, 0.36)), (0.2, 0.52, 0.36), 70),
    'knee': (around(120, 1.1, 0.95, (0.27, 0.7, 0.08)), (0.27, 0.7, 0.08), 75),
    'corner': (around(35, 3.4, 1.15, (0, 0.2, 0)), (0, 0.26, 0), 48),
    'behind': (around(0, 3.4, 0.95, (0, 0.3, 0)), (0, 0.3, 0), 62),
    'above': (around(24, 1.7, 2.6, (0, 0.2, 0)), (0, 0.2, 0), 44),
    'ahead': (around(146, 3.4, 0.75, (0, 0.25, 0)), (0, 0.25, 0), 48),
    'flank': (around(90, 3.6, 0.5, (0, 0.28, 0)), (0, 0.28, 0), 56),
    'close': (around(62, 2.2, 0.62, (0, 0.25, 0.1)), (0, 0.22, 0.1), 50),
    'arm': (around(65, 1.2, 1.35, (0.33, 1.12, -0.06)), (0.33, 1.12, -0.06), 75),
}


def place(name: str, only: str, level: int) -> int:
    """Puts a model in the studio and counts its triangles."""
    import studio

    module = importlib.import_module(name)
    count = 0
    for i, item in enumerate(parts.build(module, name.upper(), only)[level]):
        for mesh in parts.standing(module, item.piece, item.mesh):
            count += len(mesh.faces)
            studio.add_mesh(f'{name}.{item.piece}{i}', mesh, studio.material_for(item.finish, module.COLORS))
    return count


def main(name: str, only: str = '', level: str = '0', views: str = 'back,side', size: str = '1000x700', samples: str = '24', beside: str = '') -> None:
    import studio

    # Bigger models say how much bigger than a bike they are, and the camera steps back.
    scale = getattr(importlib.import_module(name), 'SCALE', 1)
    studio.open_studio(*map(int, size.split('x')), int(samples), scale)
    count = place(name, '' if only == '-' else only, int(level))
    if beside:
        place(beside, '', 1)
    print('triangles', count, flush=True)
    for view in views.split(','):
        eye, look, lens = VIEWS[view]
        studio.shoot(f'/tmp/blender/{name}-{view}.png', *(tuple(scale * v for v in spot) for spot in (eye, look)), lens)


if __name__ == '__main__':
    main(*sys.argv[1:])
