#!/usr/bin/env python3
"""
gb_dmg_reduce.py

Convert a sprite sheet to original Game Boy–friendly sprite colors:
- Output is an indexed PNG with a fixed 4-entry palette:
  index 0 = transparent
  index 1..3 = the 3 visible DMG shades (or grayscale)
- All pixels are remapped to the nearest of the 3 visible colors (or 0 if key color)
- Optional: validate that every 8x8 tile uses only indices {0..3} (it will, but this
  can catch accidental non-indexed input/output issues in pipelines)

Usage:
  python gb_dmg_reduce.py input.png output.png
  python gb_dmg_reduce.py input.png output.png --key top-left
  python gb_dmg_reduce.py input.png output.png --key "#000000"
  python gb_dmg_reduce.py input.png output.png --palette dmg
  python gb_dmg_reduce.py input.png output.png --palette gray --tilecheck

Notes:
- "key" is the color that becomes transparent (index 0). Default: top-left pixel.
- If your sprites have a solid background color, "top-left" usually works great.
"""

from __future__ import annotations
import argparse
import math
from typing import Tuple, List, Optional

from PIL import Image


RGB = Tuple[int, int, int]


DMG_GREEN_3: List[RGB] = [
    (224, 248, 207),  # light
    (134, 192, 108),  # mid
    (7, 24, 33),      # dark
]

GRAY_3: List[RGB] = [
    (230, 230, 230),  # light
    (140, 140, 140),  # mid
    (30, 30, 30),     # dark
]


def parse_hex_color(s: str) -> RGB:
    s = s.strip()
    if s.startswith("#"):
        s = s[1:]
    if len(s) != 6:
        raise ValueError("Hex color must be like #RRGGBB")
    r = int(s[0:2], 16)
    g = int(s[2:4], 16)
    b = int(s[4:6], 16)
    return (r, g, b)


def srgb_to_linear(c: float) -> float:
    # Approx. sRGB -> linear for better distance
    c = c / 255.0
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def color_distance(a: RGB, b: RGB) -> float:
    # Weighted distance in linear-ish space for perceptual-ish matching
    ar, ag, ab = (srgb_to_linear(x) for x in a)
    br, bg, bb = (srgb_to_linear(x) for x in b)
    dr = ar - br
    dg = ag - bg
    db = ab - bb
    return dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11


def nearest_palette_index(px: RGB, visible3: List[RGB]) -> int:
    # Return 1..3 for nearest of visible colors
    best_i = 1
    best_d = float("inf")
    for i, c in enumerate(visible3, start=1):
        d = color_distance(px, c)
        if d < best_d:
            best_d = d
            best_i = i
    return best_i


def build_pal_image(transparent_rgb: RGB, visible3: List[RGB], size: Tuple[int, int]) -> Image.Image:
    # Create a P-mode image with exactly 4 palette entries.
    out = Image.new("P", size)
    palette = []
    # index 0: "transparent" color (doesn't matter visually, but store something)
    palette.extend(list(transparent_rgb))
    # index 1..3: visible shades
    for c in visible3:
        palette.extend(list(c))
    # pad palette to 256 colors (Pillow requires 768 bytes)
    palette.extend([0] * (768 - len(palette)))
    out.putpalette(palette)
    # Set transparency for index 0
    out.info["transparency"] = 0
    return out


def tile_check_indices(im_p: Image.Image, tile: int = 8) -> None:
    # Verify each tile uses only indices 0..3 (should be true)
    w, h = im_p.size
    if w % tile != 0 or h % tile != 0:
        print(f"[tilecheck] Warning: image size {w}x{h} not divisible by {tile}. Continuing anyway.")

    pix = im_p.load()
    bad_tiles = []
    for ty in range(0, h, tile):
        for tx in range(0, w, tile):
            used = set()
            for y in range(ty, min(ty + tile, h)):
                for x in range(tx, min(tx + tile, w)):
                    used.add(pix[x, y])
                    if len(used) > 4:
                        bad_tiles.append((tx, ty, sorted(used)))
                        break
                if len(used) > 4:
                    break
            # also catch indices outside 0..3
            if any(u > 3 for u in used):
                bad_tiles.append((tx, ty, sorted(used)))

    if bad_tiles:
        print(f"[tilecheck] Found {len(bad_tiles)} tiles with illegal indices.")
        for tx, ty, used in bad_tiles[:25]:
            print(f"  Tile @ ({tx},{ty}) uses indices: {used}")
        if len(bad_tiles) > 25:
            print("  ... (more omitted)")
        raise SystemExit(2)
    else:
        print("[tilecheck] OK: all tiles use indices 0..3 only.")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("input", help="Input PNG (any mode)")
    ap.add_argument("output", help="Output indexed PNG (GB-friendly palette)")
    ap.add_argument("--palette", choices=["dmg", "gray"], default="dmg",
                    help="Choose the 3 visible shades")
    ap.add_argument("--key", default="top-left",
                    help='Transparency key: "top-left" or a hex color like "#000000"')
    ap.add_argument("--tilecheck", action="store_true",
                    help="Check each 8x8 tile for illegal indices (debug aid)")
    args = ap.parse_args()

    visible3 = DMG_GREEN_3 if args.palette == "dmg" else GRAY_3

    src = Image.open(args.input).convert("RGBA")
    w, h = src.size
    src_rgb = src.convert("RGB")

    if args.key.lower() == "top-left":
        key_rgb = src_rgb.getpixel((0, 0))
    else:
        key_rgb = parse_hex_color(args.key)

    out = build_pal_image(transparent_rgb=key_rgb, visible3=visible3, size=(w, h))

    src_px = src.load()
    rgb_px = src_rgb.load()
    out_px = out.load()

    # Map each pixel:
    # - if it matches key color (RGB) OR alpha == 0 => transparent (0)
    # - else => nearest of visible3 (1..3)
    for y in range(h):
        for x in range(w):
            r, g, b, a = src_px[x, y]
            if a == 0:
                out_px[x, y] = 0
                continue
            pr, pg, pb = rgb_px[x, y]
            if (pr, pg, pb) == key_rgb:
                out_px[x, y] = 0
            else:
                out_px[x, y] = nearest_palette_index((pr, pg, pb), visible3)

    if args.tilecheck:
        tile_check_indices(out, tile=8)

    # Save as indexed PNG with transparency at index 0
    out.save(args.output, optimize=True)
    print(f"Saved: {args.output}")
    print("Next step for GBDK: png2asset output.png -spr8x8 -o sprite.c")


if __name__ == "__main__":
    main()