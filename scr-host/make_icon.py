"""Draws the screensaver host icon (a little CRT monitor) as a multi-size .ico."""
from PIL import Image, ImageDraw
import sys

def draw(n):
    s = 64
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle([4, 6, 59, 47], fill=(192, 192, 192), outline=(0, 0, 0))
    d.line([5, 7, 58, 7], fill=(255, 255, 255)); d.line([5, 7, 5, 46], fill=(255, 255, 255))
    d.rectangle([10, 11, 53, 41], fill=(0, 0, 0))
    for x, h in [(14, 18), (20, 26), (26, 12), (32, 22), (38, 16), (44, 24), (49, 10)]:
        d.line([x, 13, x, 13 + h], fill=(40, 220, 90), width=2)
    d.line([12, 36, 24, 26, 34, 34, 51, 20], fill=(255, 40, 40), width=2)
    d.rectangle([24, 48, 39, 53], fill=(160, 160, 160), outline=(0, 0, 0))
    d.rectangle([14, 54, 49, 58], fill=(192, 192, 192), outline=(0, 0, 0))
    return im.resize((n, n), Image.LANCZOS if n > 32 else Image.NEAREST)

big = draw(64)
big.save(sys.argv[1], sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
