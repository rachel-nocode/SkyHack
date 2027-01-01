"""Makes the paper that the menus are printed on, and the wear in their ink: python paper.py

Both are small pictures that repeat without a seam. The paper is pulp with short fibres in it. The ink is all in how
solid the picture is: the page prints through it, and wherever it is thin, the print looks rubbed off.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).parent.parent / 'src' / 'ui' / 'paper'
SIZE = 384
FIBRES = 900

random = np.random.default_rng(9)


def middle(picture: Image.Image) -> np.ndarray:
    """The middle one of three by three tiles, from 0 to 1. Its edges fit together, because its neighbours were there."""
    return np.asarray(picture, np.float32)[SIZE:2 * SIZE, SIZE:2 * SIZE] / 255


def tiled(values: np.ndarray) -> Image.Image:
    return Image.fromarray(np.tile(values.astype(np.float32), (3, 3)) * 255)


def patches(across: int) -> np.ndarray:
    """Soft light and dark patches, this many next to each other."""
    return middle(tiled(random.random((across, across))).resize((SIZE * 3, SIZE * 3), Image.Resampling.BICUBIC))


def blurred(values: np.ndarray, radius: float) -> np.ndarray:
    return middle(tiled(values).convert('L').filter(ImageFilter.GaussianBlur(radius)))


def grain(radius: float) -> np.ndarray:
    """Fine dust: 0 on average, and mostly between -1 and 1."""
    dust = blurred(random.random((SIZE, SIZE)), radius)
    return (dust - dust.mean()) / dust.std()


def fibres() -> np.ndarray:
    """Short threads in every direction, a little darker or lighter than the pulp around them."""
    drawn = np.zeros((SIZE, SIZE), np.float32)
    for _ in range(FIBRES):
        x, y, angle, length = random.random(4) * (SIZE, SIZE, np.pi, 16) + (0, 0, 0, 6)
        bend = (random.random() - 0.5) * 0.12
        tone = random.choice([-1, -1, 1]) * (0.35 + random.random() * 0.65)
        for _ in range(int(length * 1.5)):
            drawn[int(y) % SIZE, int(x) % SIZE] += tone * 0.5
            x += np.cos(angle) * 0.67
            y += np.sin(angle) * 0.67
            angle += bend
    return blurred(np.clip(0.5 + drawn * 0.235, 0, 1), 0.6) * 2 - 1


def paper() -> np.ndarray:
    pulp = 0.5 * patches(4) + 0.3 * patches(9) + 0.2 * patches(23)
    return 0.952 + (pulp - pulp.mean()) * 0.10 + grain(0.8) * 0.011 + fibres() * 0.045


def ink() -> np.ndarray:
    """From 0 where it is gone to 1 where it held. The pinholes gather in worn spots."""
    worn = 0.6 * patches(7) + 0.4 * patches(19)
    return 1 - np.clip((grain(0.75) - 1.75 + (worn - 0.42) * 3.2) * 1.6, 0, 1) * 0.92


def picture(values: np.ndarray) -> Image.Image:
    return Image.fromarray(np.uint8(np.clip(values, 0, 1) * 255))


if __name__ == '__main__':
    picture(paper()).convert('RGB').save(OUT / 'paper.webp', quality=62, method=6)
    black = Image.new('L', (SIZE, SIZE), 0)
    Image.merge('RGBA', (black, black, black, picture(ink()))).save(OUT / 'ink.webp', quality=50, alpha_quality=60, method=6)
    for name in ('paper.webp', 'ink.webp'):
        print(f'{name}: {(OUT / name).stat().st_size / 1024:.1f} KB')
