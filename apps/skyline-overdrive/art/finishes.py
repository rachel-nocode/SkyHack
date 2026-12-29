"""What each part is made of. Slots pick a colour from the game's palette, so every rider can repaint the bike."""

from __future__ import annotations

from dataclasses import dataclass

PAINT, ACCENT, RUBBER, STEEL, GOLD, TAIL, LAMP, HEAT = range(8)

# Fine texture the game draws on top.
PLAIN, CARBON, LEATHER, MESH, BRUSHED, KNURLED, CAST, PERFORATED = range(8)


@dataclass(frozen=True)
class Finish:
    slot: int
    rough: float
    metal: float = 0.0
    glow: float = 0.0
    weave: int = PLAIN


PAINTED = Finish(PAINT, 0.2, 0.1)
TRIM = Finish(ACCENT, 0.24, 0.1)
ANODISED = Finish(ACCENT, 0.32, 0.6, 0, BRUSHED)
WOVEN = Finish(RUBBER, 0.26, 0.1, 0, CARBON)
BLACK = Finish(RUBBER, 0.55, 0.05)
SATIN = Finish(RUBBER, 0.38, 0.4)
CASE = Finish(RUBBER, 0.5, 0.6, 0, CAST)
TYRE = Finish(RUBBER, 0.86)
GRIP = Finish(RUBBER, 0.9, 0, 0, KNURLED)
HIDE = Finish(RUBBER, 0.72, 0, 0, LEATHER)
GAUZE = Finish(RUBBER, 0.6, 0.5, 0, MESH)
ALLOY = Finish(STEEL, 0.34, 0.9, 0, BRUSHED)
FORGED = Finish(STEEL, 0.28, 0.95)
CHROME = Finish(STEEL, 0.14, 1.0)
BRONZE = Finish(GOLD, 0.34, 0.9)
GLASS = Finish(RUBBER, 0.06, 0.4)
TAIL_LIGHT = Finish(TAIL, 0.3, 0, 7)
HEADLIGHT = Finish(LAMP, 0.3, 0, 9)
DAYLIGHT = Finish(LAMP, 0.3, 0, 2.5)
SCREEN = Finish(LAMP, 0.4, 0, 0.7)
EMBER = Finish(HEAT, 0.7, 0, 0.35)

# Colours for judging the bike in Blender.
COLORS = {
    PAINT: (0.82, 0.82, 0.8), ACCENT: (0.75, 0.045, 0.012), RUBBER: (0.0055, 0.006, 0.0075), STEEL: (0.4, 0.44, 0.47),
    GOLD: (0.52, 0.25, 0.042), TAIL: (1.0, 0.02, 0.005), LAMP: (1.0, 0.9, 0.72), HEAT: (1.0, 0.2, 0.02),
}
