"""The underside of a storm: a ceiling of long waves that steps down in shelves to a low lip, with rain glowing behind it.

Distances are metres and the viewer stands at the origin, like in clouds.py. This cloud has no top and no gaps, only a
surface to look up at. That makes it quick to find, and its light can be read from its slopes.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from numba import njit, prange

from clouds import height_of, look, scramble, shell, stretch, waves

# How far in front of the lip the first shelf starts, and how many there are.
RUN, SHELVES = 3_000.0, 4.0
# Nothing hangs lower than this above the lip, and nothing reaches higher than this above the roof.
SAG, REACH = 190.0, 330.0


@dataclass(frozen=True)
class Front:
    # Compass angle the storm stands at, and metres to its lowest edge.
    toward: float
    distance: float
    # Heights of that edge and of the ceiling overhead.
    lip: float
    roof: float
    seed: int

    def numbers(self) -> np.ndarray:
        return np.array([np.sin(self.toward), -np.cos(self.toward), self.distance, self.lip, self.roof, self.seed], np.float64)


@njit(inline='always')
def soft(t: float) -> float:
    return t * t * (3 - 2 * t)


@njit(fastmath=True)
def lie(x: float, z: float, f: np.ndarray) -> tuple[float, float]:
    """How far past the lip a spot is, and how far along it. The front curves around the viewer, and the wind bends it."""
    ahead, along = x * f[0] + z * f[1], z * f[0] - x * f[1]
    seed = int(f[5])
    bend = waves(x / 5_200, 0.3, z / 5_200, 512, seed) * 1_500 + waves(x / 1_900, 0.7, z / 1_900, 512, seed + 1) * 420
    return ahead + along * along / 17_000 - f[2] + bend, along


@njit(fastmath=True)
def underside(x: float, z: float, f: np.ndarray) -> tuple[float, float]:
    """Height of the bottom of the cloud above one spot, and how far down the face of its shelf that is, from 0 to 1."""
    past, along = lie(x, z, f)
    seed = int(f[5])
    down = stretch(past, -RUN, 0.0)
    shelf = down * SHELVES
    whole = np.floor(shelf)
    face = stretch(shelf - whole, 0.4, 1.0)
    down = (whole + soft(face)) / SHELVES
    high = f[4] - (f[4] - f[3]) * down
    if past > 0:
        # Behind the lip the cloud is torn open and much higher.
        high += (f[4] * 0.62 - f[3]) * soft(stretch(past, 0.0, 900.0))
        face = 1.0
    # Overhead it rolls like the sea seen from below: round bellies with sharp creases between them.
    swell = past / 1_150 + waves(x / 2_600, 1.3, z / 2_600, 512, seed + 2) * 1.9
    high += (1 - abs(np.sin(swell * np.pi))) * 230 * (1 - down * 0.75) - 90
    # Combed along the front by the wind.
    high += waves(past / 260, along / 3_400, 2.7, 512, seed + 3) * 95
    lumps, wide = 120.0, 900.0
    for octave in range(3):
        high += waves(x / wide, 4.1 + octave, z / wide, 4096, seed + 4 + octave) * lumps
        lumps *= 0.52
        wide *= 0.5
    return high, face


@njit(fastmath=True)
def torn(x: float, high: float, z: float, foam: np.ndarray) -> float:
    """Ragged edges, in metres."""
    broad = look(foam, x / 1_500.0, high / 900.0, z / 1_500.0) - 0.48
    small = look(foam, x / 420.0, high / 260.0, z / 420.0) - 0.48
    return broad * 190 + small * 75


@njit(fastmath=True)
def look_up(dx: float, dy: float, dz: float, start: float, f: np.ndarray, foam: np.ndarray, out: np.ndarray) -> None:
    """One line of sight. `out` gets light from the open sky behind the viewer, from above, and from the rain ahead."""
    t = max(shell(dx, dy, dz, max(1.0, f[3] - SAG)), 0.0)
    turn = np.arctan2(dx * -f[1] + dz * f[0], dx * f[0] + dz * f[1])
    # The rain hides whatever is behind it.
    curtain = f[2] * 2.1 / max(0.35, np.cos(turn * 0.55))
    to = min(shell(dx, dy, dz, f[4] + REACH), curtain)
    clear, back, sky, rain = 1.0, 0.0, 0.0, 0.0
    t += max(10.0, t * 0.012) * start
    while t < to and clear > 0.015:
        x, y, z = dx * t, dy * t, dz * t
        high = height_of(x, y, z)
        base, face = underside(x, z, f)
        if base - high > 260:
            t += max(14.0, min((base - high) * 0.45, t * 0.02))
            continue
        step = max(8.0, t * 0.004)
        thick = stretch(high - base + torn(x, high, z, foam), -30.0, 170.0)
        if thick <= 0:
            t += step
            continue
        # The slope of the surface, with its torn edges.
        reach = 30.0 + t * 0.005
        slope_x = (underside(x + reach, z, f)[0] - base + torn(x, high, z, foam) - torn(x + reach, high, z, foam)) / reach
        slope_z = (underside(x, z + reach, f)[0] - base + torn(x, high, z, foam) - torn(x, high, z + reach, foam)) / reach
        slope_y = 1 + (torn(x, high + reach, z, foam) - torn(x, high, z, foam)) / reach
        size = np.sqrt(slope_x * slope_x + slope_z * slope_z + slope_y * slope_y) + 1e-6
        # How squarely the surface faces the storm, from -1 (its back to it) to 1, and how much it looks down.
        facing, falling = (slope_x * f[0] + slope_z * f[1]) / size, slope_y / size
        past, _ = lie(x, z, f)
        smooth = f[4] - (f[4] - f[3]) * stretch(past, -RUN, 0.0)
        crease = stretch(high - smooth, -220.0, 300.0)
        part = clear * (1 - np.exp(-thick * 0.011 * step))
        back += part * max(0.0, 0.12 - facing * 0.9) * (1 - 0.82 * face) * (0.45 + 0.55 * crease)
        sky += part * (0.2 + 0.8 * crease) * (1 - 0.45 * face) * (0.6 + 0.4 * max(0.0, 1 - falling))
        near = np.exp(-max(0.0, -past) / 1_500)
        rain += part * near * max(0.0, 0.2 + facing * 0.8) * (0.35 if past < 0 else 0.9)
        clear -= part
        t += step
    # What is left is the rain itself: bright air, with darker curtains where it falls hardest.
    streaks = waves(turn * 9, dy * 1.5, 0.5, 4096, int(f[5]) + 20) * 0.5 + waves(turn * 31, dy * 2.0, 1.5, 4096, int(f[5]) + 21) * 0.3
    glow = (0.78 + streaks * 0.8) * np.exp(-(turn / 1.25) ** 2)
    out[0], out[1], out[2], out[3] = back, sky + clear * 0.2, rain + clear * max(0.05, glow), 1.0


@njit(parallel=True, fastmath=True, cache=True)
def paint(views: np.ndarray, f: np.ndarray, foam: np.ndarray, seed: int) -> np.ndarray:
    rows, columns = views.shape[:2]
    out = np.zeros((rows, columns, 4), np.float32)
    # Column by column, so that every worker gets its share of the busy part near the horizon.
    for spot in prange(rows * columns):
        i, j = np.int64(spot) % rows, np.int64(spot) // rows
        found = np.zeros(4)
        look_up(views[i, j, 0], max(0.0004, views[i, j, 1]), views[i, j, 2], (scramble(i, j, 3, seed) & 65535) / 65536, f, foam, found)
        out[i, j] = found
    return out
