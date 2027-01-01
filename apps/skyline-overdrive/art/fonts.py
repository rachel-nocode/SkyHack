"""Cuts the typefaces on paper down to the letters the game prints: python fonts.py FOLDER

It needs fonttools and brotli, and the whole typefaces. FOLDER is where this put them:

    npm install @fontsource-variable/archivo@6.0.2 @fontsource/special-elite@6.0.0

Who made them, and what their licences allow, is in src/ui/fonts/README.md.
"""

from __future__ import annotations

import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

OUT = Path(__file__).parent.parent / 'src' / 'ui' / 'fonts'
ARCHIVO = '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'
SPECIAL_ELITE = '@fontsource/special-elite/files/special-elite-latin-400-normal.woff2'

# What a keyboard has, and the signs that print needs: × · – — ‘ ’ “ ” …
LETTERS = [*range(0x20, 0x7F), *map(ord, '×·–—‘’“”…')]


def cut(font: TTFont, name: str) -> None:
    options = Options()
    options.layout_features = ['kern', 'liga', 'mark', 'tnum']
    options.hinting = False
    # Its name, its makers and its licence stay in the file.
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=LETTERS)
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.recalcTimestamp = False
    font.save(OUT / name)
    print(f'{name}: {(OUT / name).stat().st_size / 1024:.1f} KB')


if __name__ == '__main__':
    shelf = Path(sys.argv[1]) / 'node_modules'
    for name, weight, width in (('archivo-black-expanded', 900, 125), ('archivo-bold-wide', 700, 112)):
        cut(instantiateVariableFont(TTFont(shelf / ARCHIVO), {'wght': weight, 'wdth': width}), f'{name}.woff2')
    cut(TTFont(shelf / SPECIAL_ELITE), 'special-elite.woff2')
