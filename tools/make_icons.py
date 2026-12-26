#!/usr/bin/env python3
"""
Builds the favicon, app icons and share image from the original 1996 art.

Usage (needs Pillow: pip install pillow):
    python tools/make_icons.py

Everything is scaled in whole steps without smoothing, so the pixels stay crisp.
"""

from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / 'assets'
WIZARD = 2          # sprite number: the wizard facing down (the start pose)
TILE = 32
PURPLE = (72, 0, 120)

def scaled(img, factor):
    return img.resize((img.width * factor, img.height * factor), Image.NEAREST)

def centred(img, size, background):
    canvas = Image.new('RGBA', size, background)
    canvas.alpha_composite(img, ((size[0] - img.width) // 2, (size[1] - img.height) // 2))
    return canvas

sheet = Image.open(ASSETS / 'sprites.png').convert('RGBA')
wizard = sheet.crop((WIZARD * TILE, 0, (WIZARD + 1) * TILE, TILE))
title = Image.open(ASSETS / 'title.png').convert('RGBA')

wizard.save(ASSETS / 'favicon.png')
centred(scaled(wizard, 5), (192, 192), PURPLE).save(ASSETS / 'icon-192.png')
# 384 of 512 px keeps the wizard's body inside the circle Android may crop to.
centred(scaled(wizard, 12), (512, 512), PURPLE).save(ASSETS / 'icon-512.png')
centred(scaled(title, 3), (1200, 630), (0, 0, 0)).convert('RGB').save(ASSETS / 'share.png')
