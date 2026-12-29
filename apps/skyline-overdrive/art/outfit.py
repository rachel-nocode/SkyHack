"""What the rider wears. Slots pick a colour from the rider's own palette in `src/render/rider-model.ts`."""

from __future__ import annotations

from finishes import BRUSHED, CARBON, LEATHER, MESH, PERFORATED, Finish

HELMET, TRIM, SUIT, DARK, ARMOUR, VISOR, GLOW, SKIN = range(8)

# Leather, from the most to the least visible.
HIDE = Finish(SUIT, 0.46, 0.02, 0, LEATHER)
VENTED = Finish(SUIT, 0.56, 0.02, 0, PERFORATED)
STRETCH = Finish(DARK, 0.74)
GLOVE = Finish(DARK, 0.5, 0.02, 0, LEATHER)
BOOT = Finish(DARK, 0.4, 0.04, 0, LEATHER)
PIPING = Finish(TRIM, 0.42, 0.02)
STRAP = Finish(TRIM, 0.5, 0.02)
RUBBER = Finish(DARK, 0.82)

SHELL = Finish(HELMET, 0.14, 0.12)
BAND = Finish(TRIM, 0.16, 0.12)
PLATE = Finish(ARMOUR, 0.38, 0.7)
STEEL_PLATE = Finish(ARMOUR, 0.46, 0.85, 0, BRUSHED)
WOVEN = Finish(DARK, 0.26, 0.1, 0, CARBON)
MATT = Finish(DARK, 0.5, 0.2)
GRILLE = Finish(DARK, 0.6, 0.5, 0, MESH)
GLASS = Finish(VISOR, 0.05, 0.85)
LIGHT = Finish(GLOW, 0.4, 0, 3)

# The hero's colours, for judging the model in Blender.
COLORS = {
    HELMET: (0.80, 0.79, 0.76), TRIM: (0.85, 0.075, 0.018), SUIT: (0.016, 0.021, 0.034), DARK: (0.0075, 0.0085, 0.011),
    ARMOUR: (0.20, 0.23, 0.26), VISOR: (0.0025, 0.003, 0.005), GLOW: (0.85, 0.075, 0.018), SKIN: (0.55, 0.27, 0.15),
}
