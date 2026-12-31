"""Paints one tuft of mist for the cloud between two areas: python mist.py

It is a small ball of real vapour, seen from the front: how much of what lies behind it is still there. The page
throws a handful of copies at the rider, so all of the shape is in how solid the picture is, and none in its colour.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

import clouds

OUT = Path(__file__).parent.parent / 'src' / 'ui' / 'tuft.webp'
SIZE = 256
# How often the heaps repeat across the ball, how ragged its edge is, and how much light it stops from front to back.
HEAPS, RAGGED, THICK = 1.5, 0.9, 3.0


def tuft(size: int, seed: int) -> np.ndarray:
    """From 0 for clear air to 1 for solid mist."""
    heaps = clouds.billows(128, seed)
    along = np.linspace(-1, 1, size, dtype=np.float32)
    seen = np.zeros((size, size), np.float32)
    down, across = np.meshgrid(along, along, indexing='ij')
    for deep in np.linspace(-1, 1, 96):
        ball = 1 - np.sqrt(across ** 2 + down ** 2 + deep ** 2)
        spots = [np.floor((axis * 0.5 + 0.5) * HEAPS * 128).astype(int) % 128 for axis in (across, down, np.full_like(across, deep))]
        vapour = ball * 1.25 - (1 - heaps[spots[0], spots[1], spots[2]]) * RAGGED
        seen += np.clip(vapour, 0, 1) * (2 / 96)
    return 1 - np.exp(-seen * THICK)


if __name__ == '__main__':
    solid = tuft(SIZE * 2, 21)
    # Nothing may reach the edge of the picture, or the page would show a straight line there.
    along = np.abs(np.linspace(-1, 1, SIZE * 2))
    edge = np.clip((1 - np.maximum(*np.meshgrid(along, along))) / 0.12, 0, 1)
    alpha = Image.fromarray(np.uint8(solid * edge * 255 + 0.5)).resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    white = Image.new('L', alpha.size, 255)
    Image.merge('RGBA', (white, white, white, alpha)).save(OUT, method=6)
    print(f'{OUT.name}: {OUT.stat().st_size / 1024:.1f} KB, {np.asarray(alpha).max() / 255:.2f} at its thickest')
