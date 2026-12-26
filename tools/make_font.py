#!/usr/bin/env python3
"""
Turns the IBM VGA 8x16 outline font into the picture the game draws text with.

Usage (needs Pillow: pip install pillow):
    python tools/make_font.py

Output: assets/vga8x16.png, the characters 32 to 126 in rows of 16, white on
transparent. Why a picture and not the font file: browsers smooth the edges of
font text, and the original game had hard pixels.
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FIRST, LAST, COLS = 32, 126, 16
W, H = 8, 16
ZOOM = 16           # every font pixel becomes a 16x16 block: easy to read exactly

font = ImageFont.truetype(str(ROOT / 'reference' / 'ibm-vga-8x16.woff'), H * ZOOM)
rows = (LAST - FIRST) // COLS + 1
sheet = Image.new('LA', (COLS * W, rows * H), (255, 0))

for code in range(FIRST, LAST + 1):
    big = Image.new('L', (W * ZOOM, H * ZOOM), 0)
    ImageDraw.Draw(big).text((0, 0), chr(code), fill=255, font=font)
    n = code - FIRST
    for y in range(H):
        for x in range(W):
            block = big.crop((x * ZOOM + 2, y * ZOOM + 2, (x + 1) * ZOOM - 2, (y + 1) * ZOOM - 2))
            low, high = block.getextrema()
            if low != high:
                raise SystemExit(f'{chr(code)!r}: pixel {x},{y} is not clearly on or off')
            if high:
                sheet.putpixel(((n % COLS) * W + x, (n // COLS) * H + y), (255, 255))

sheet.save(ROOT / 'assets' / 'vga8x16.png', optimize=True)
print(f'vga8x16.png: {LAST - FIRST + 1} characters, {sheet.width}x{sheet.height}')
