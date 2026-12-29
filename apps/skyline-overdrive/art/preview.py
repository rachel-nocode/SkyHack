"""Photographs a model: python preview.py bike [parts] [level] [views] [WxH] [samples]"""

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
}
WHEELS = {'front': (0, 0.3, -0.71), 'rear': (0, 0.318, 0.7)}


def main(name: str, only: str = '', level: str = '0', views: str = 'back,side', size: str = '1000x700', samples: str = '24') -> None:
    import studio

    levels = parts.build(importlib.import_module(name), name.upper(), '' if only == '-' else only)
    shown = levels[int(level)]
    studio.open_studio(*map(int, size.split('x')), int(samples))
    count = 0
    for i, item in enumerate(shown):
        wheel, _, piece = item.piece.partition('.')
        if piece in WHEELS:
            continue
        if wheel in WHEELS:
            item.mesh.points = item.mesh.points + WHEELS[wheel]
        count += len(item.mesh.faces)
        studio.add_mesh(f'{item.piece}{i}', item.mesh, studio.material_for(item.finish))
    print('triangles', count, flush=True)
    for view in views.split(','):
        eye, look, lens = VIEWS[view]
        studio.shoot(f'/tmp/blender/{name}-{view}.png', eye, look, lens)


if __name__ == '__main__':
    main(*sys.argv[1:])
