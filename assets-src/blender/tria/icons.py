# Turns Tría's front view into the logo and the app icons.
#   python assets-src/blender/tria/icons.py <logo.png> public
import os, sys
from PIL import Image
src, public = sys.argv[1], sys.argv[2]
BACKGROUND = (7, 17, 14, 255)  # the manifest's theme colour

art = Image.open(src).convert('RGBA')
art = art.crop(art.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
side = max(art.size)
square = Image.new('RGBA', (side, side), (0, 0, 0, 0))
square.paste(art, ((side - art.width) // 2, (side - art.height) // 2))

def fit(size, share):
    inner = round(size * share)
    return square.resize((inner, inner), Image.LANCZOS)

def transparent(size, share):
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    art = fit(size, share)
    canvas.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    return canvas

def solid(size, share):
    canvas = Image.new('RGBA', (size, size), BACKGROUND)
    canvas.alpha_composite(fit(size, share), ((size - round(size * share)) // 2,) * 2)
    return canvas.convert('RGB')

transparent(96, 0.96).save(os.path.join(public, 'brand', 'logo.webp'), quality=90, alpha_quality=100, method=6)
transparent(64, 0.94).save(os.path.join(public, 'brand', 'favicon-64.png'), optimize=True)
solid(180, 0.74).save(os.path.join(public, 'brand', 'apple-touch-icon.png'), optimize=True)
# Maskable icons keep the art inside the central safe zone.
for size in (192, 512):
    solid(size, 0.62).save(os.path.join(public, f'ramas-{size}.png'), optimize=True)
print('icons written')
