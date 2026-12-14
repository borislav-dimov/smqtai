"""Build every icon file from the transparent artwork in assets/icon-art.png.

Usage: python scripts/gen-icons.py   (needs Pillow)
The background is brand.iconBackground in src/config/brand.ts, so the launcher icon and splash match.
"""
import re
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
assets = root / "assets"
background = re.search(r"iconBackground: '(#\w{6})'", (root / "src/config/brand.ts").read_text("utf8")).group(1)
art = Image.open(assets / "icon-art.png").convert("RGBA")
art = art.crop(art.getbbox())
SIZE = 1024


def place(share, fill=(0, 0, 0, 0)):
    """The artwork centred on a square, its longest side taking `share` of it."""
    side = round(SIZE * share)
    scaled = art.resize([round(x * side / max(art.size)) for x in art.size], Image.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE), fill)
    out.alpha_composite(scaled, tuple((SIZE - x) // 2 for x in scaled.size))
    return out


place(0.74, background).convert("RGB").save(assets / "icon.png")  # iOS rejects icons with transparency
place(0.46).save(assets / "android-icon-foreground.png")  # stays inside the circle launchers may crop to
place(1).save(assets / "splash-icon.png")
place(0.8, background).resize((48, 48), Image.LANCZOS).save(assets / "favicon.png")
