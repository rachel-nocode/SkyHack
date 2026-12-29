"""Paints the clouds for every part of the course: python sky.py [golden|storm|night ...] [--draft]

Each sky is a picture that wraps all the way around, saved in src/render/skies. The road never points backwards, so
the picture spends most of its dots on what is ahead. It is black and white, and holds four pictures side by side:
light from the sun or moon, light from the sky, light from below, and how solid the clouds are. The game mixes them
with its own colours in src/render/sky.ts.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import clouds
import storm
from clouds import Weather
from storm import Front

GAME = Path(__file__).parent.parent / 'src' / 'render'
OUT = GAME / 'skies'
CACHE = Path('/tmp/skyline-art')

WIDTH, HEIGHT = 2048, 640
# Compass angle in the middle of the picture, and how much bigger things are drawn there than right behind.
AHEAD, ZOOM = 0.26, 2.3
# Angle above the horizon of the bottom edge, and how much more room low angles get than high ones.
LOWEST, CURVE = -0.004, 1.5
# The most sunlight a picture can hold. Thin edges near the sun are far brighter, so light eases off on its way there.
BRIGHTEST = 2.4

SKIES = {
    'golden': Weather(floor=-60, ceiling=5600, cover=0.5, towers=0.7, seed=7, nearest=3600, lane=(0.62, 0.12), veil=0.85),
    'storm': Front(toward=0.7, distance=3500, lip=620, roof=1700, seed=3),
    'night': Weather(floor=-60, ceiling=5200, cover=0.4, towers=0.6, seed=12, nearest=4200, lane=(0.98, 0.2), veil=0.5),
}


def light_of(mood: str) -> np.ndarray:
    """The direction of the sun or moon, read from the game's own numbers so the two always agree."""
    source = (GAME / 'atmosphere.ts').read_text()
    found = re.search(rf'{mood}: {{\s*azimuth: ([\d.]+), elevation: ([\d.]+)', source)
    if not found:
        raise SystemExit(f'There is no light called {mood} in atmosphere.ts.')
    compass, height = map(float, found.groups())
    return np.array([np.sin(compass) * np.cos(height), np.sin(height), -np.cos(compass) * np.cos(height)])


def directions(width: int, height: int) -> np.ndarray:
    """Which way every dot of the picture looks. `skySpot` in skies.ts is the same sum backwards."""
    across = (np.arange(width) + 0.5) / width
    up = 1 - (np.arange(height) + 0.5) / height
    compass = AHEAD + 2 * np.arctan2(np.sin((across - 0.5) * np.pi), ZOOM * np.cos((across - 0.5) * np.pi))
    rise = LOWEST + up ** CURVE * (np.pi / 2 - LOWEST)
    compass, rise = np.meshgrid(compass, rise)
    return np.stack([np.sin(compass) * np.cos(rise), np.sin(rise), -np.cos(compass) * np.cos(rise)], -1)


def noise() -> tuple[np.ndarray, np.ndarray]:
    CACHE.mkdir(exist_ok=True)
    kept = CACHE / 'cloud-noise.npz'
    if not kept.exists():
        np.savez(kept, heaps=clouds.billows(128, 5), foam=clouds.froth(64, 9))
    with np.load(kept) as found:
        return found['heaps'], found['foam']


def paint(mood: str, draft: bool) -> np.ndarray:
    """Painted at twice the size and shrunk, so edges come out clean."""
    scale = 1 if draft else 2
    width, height = (WIDTH // 2, HEIGHT // 2) if draft else (WIDTH, HEIGHT)
    heaps, foam = noise()
    views, sky = directions(width * scale, height * scale), SKIES[mood]
    if isinstance(sky, Front):
        found = storm.paint(views, sky.numbers(), foam, 1)
    else:
        found = clouds.paint(views, light_of(mood), sky.numbers(), heaps, foam, 1)
    return found.reshape(height, scale, width, scale, 4).mean((1, 3))


def pack(picture: np.ndarray) -> np.ndarray:
    sun, sky, ground, solid = np.moveaxis(picture, -1, 0)
    # Stored as a square root, which keeps the dark end smooth.
    tiles = [np.sqrt(1 - np.exp(-sun / BRIGHTEST)), sky, ground, solid]
    sheet = np.block([[tiles[0], tiles[1]], [tiles[2], tiles[3]]])
    return np.round(np.clip(sheet, 0, 1) * 255).astype(np.uint8)


def main() -> None:
    draft = '--draft' in sys.argv
    moods = [name for name in sys.argv[1:] if not name.startswith('-')] or list(SKIES)
    OUT.mkdir(exist_ok=True)
    (OUT / 'layout.json').write_text(json.dumps({'ahead': AHEAD, 'zoom': ZOOM, 'lowest': LOWEST, 'curve': CURVE, 'brightest': BRIGHTEST}) + '\n')
    for mood in moods:
        path = OUT / f'{mood}.webp'
        Image.fromarray(pack(paint(mood, draft))).save(path, quality=82, method=6)
        print(f'{mood}: {path.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
