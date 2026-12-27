"""
The two Inter files the webview ships, cut from the ones in @fontsource-variable/inter
to a third of their size. Run again after upgrading that package and commit the result:

    pip install fonttools brotli && python scripts/fonts/subset.py

- The weight axis loses its 100 to 400 half: the styles start at 400. From 400 to
  900 every outline and advance is the original's, to the unit (no re-optimising).
- The fraction features (frac, numr, dnom) and their glyphs go: nothing turns them on.
- Latin Extended keeps the letters of the European languages, Turkish, Azerbaijani and
  pinyin. The rest (IPA, Vietnamese, transliteration, currency signs) falls back to the
  system font, as Cyrillic, Greek and CJK always did.

The `unicode-range` of the Latin Extended @font-face in src/webview/styles/base.css
lists the same characters as EXT.
"""

from io import BytesIO
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).parent
SOURCE = HERE / "../../node_modules/@fontsource-variable/inter/files"
EXT = [
    *range(0x0100, 0x0180),  # Latin Extended-A: Polish, Czech, Turkish, Baltic...
    0x018F, 0x0259,  # Azerbaijani schwa
    *range(0x01CD, 0x01DD),  # pinyin tones
    *range(0x0218, 0x021C),  # Romanian comma letters
    *range(0x1E80, 0x1E86), 0x1EF2, 0x1EF3,  # Welsh
    0x1E9E, 0x2020,  # capital sharp s, dagger
]  # fmt: skip

for name, keep in [("inter-latin-wght-normal.woff2", None), ("inter-latin-ext-wght-normal.woff2", EXT)]:
    narrow = BytesIO()
    source = TTFont(SOURCE / name, recalcTimestamp=False)
    instantiateVariableFont(source, {"wght": (400, 900)}, optimize=False).save(narrow)
    font = TTFont(narrow, recalcTimestamp=False)
    options = Options(
        layout_features=["calt", "ccmp", "locl", "pnum", "tnum", "kern", "mark", "mkmk"],
        name_IDs=["*"],
        notdef_outline=True,
    )
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=[c for c in font.getBestCmap() if keep is None or c in keep])
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(HERE / name)
    print(name, (HERE / name).stat().st_size)
