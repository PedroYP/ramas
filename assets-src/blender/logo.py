# The Ramas mark: a clay Y (one trunk splitting into two branches), with a node at
# each end: a tiny family graph. Rendered front-on on a transparent background.
#   blender -b -P assets-src/blender/logo.py -- --out var/brand
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import clay  # noqa: E402
import bpy  # noqa: E402


def build():
    wood = clay.clay('Branch', '#2fc4b4', '#9ccf55', axis='Z', low=0.0, high=1.6, world=True)
    node = clay.clay('Node', '#e9fff9', roughness=0.35)
    gold = clay.clay('Gold', '#ffc447', roughness=0.4)
    clay.tube('Trunk', [(0, 0, 0.1), (0, 0, 0.55), (0, 0, 0.85)], 0.16, wood)
    for side in (-1, 1):
        clay.tube('Branch', [(0, 0, 0.8), (side * 0.25, 0, 1.12), (side * 0.52, 0, 1.45)], 0.14, wood)
        clay.sphere('Tip', (side * 0.55, -0.02, 1.5), (0.2, 0.2, 0.2), node)
    clay.sphere('Root', (0, -0.02, 0.05), (0.22, 0.22, 0.22), gold)
    clay.lights(0.9)
    cam = clay.camera(loc=(0, -6, 0.8), target=(0, 0, 0.8), lens=50)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2.2


if __name__ == '__main__':
    out, _ = clay.args()
    os.makedirs(out, exist_ok=True)
    clay.reset(resolution=512, samples=48)
    build()
    clay.render(os.path.abspath(os.path.join(out, 'logo.png')))
