# Rami, the Ramas mascot: a little clay sprout whose top splits into two leafy
# branches (a Y, like a family tree). Original design for Ramas; it shares only a
# clay look and a teal-to-lime palette with the Relate style, not its shape.
#   blender -b -P assets-src/blender/mascot.py -- --out var/brand [--pose wave]
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import clay  # noqa: E402

TOP, BOTTOM = '#2fc4b4', '#9ccf55'
POSES = ['wave', 'magnifier', 'doctor', 'graph', 'think']


def body(eyes_up=0.0):
    skin = clay.clay('Rami', TOP, BOTTOM, axis='Z', low=0.35, high=1.55, world=True)
    leaf = clay.clay('Leaf', '#7fe37a', '#3fbf8f', axis='X', low=-0.4, high=0.4)
    dark = clay.clay('Eye', '#14211d', roughness=0.25)
    blush = clay.clay('Blush', '#ff9db0', roughness=0.7)
    trunk = clay.sphere('Body', (0, 0, 0.9), (0.62, 0.56, 0.78), skin)
    clay.smooth(trunk, 1)
    # Feet
    for x in (-0.24, 0.24):
        clay.sphere('Foot', (x, -0.12, 0.15), (0.2, 0.24, 0.12), skin)
    # Face
    for x in (-0.18, 0.18):
        clay.sphere('Eye', (x, -0.5, 1.07 + eyes_up), (0.06, 0.035, 0.08), dark)
        clay.sphere('Shine', (x + 0.02, -0.535, 1.1 + eyes_up), (0.018, 0.01, 0.018), clay.clay('Shine', '#ffffff', roughness=0.2))
        clay.sphere('Blush', (x * 1.75, -0.45, 0.93), (0.08, 0.02, 0.05), blush)
    arc = [(math.sin(a) * 0.12, -0.545 + abs(math.sin(a)) * 0.01, 0.9 - math.cos(a) * 0.05) for a in (-1.2, -0.6, 0, 0.6, 1.2)]
    clay.tube('Smile', arc, 0.016, dark)
    # The Y on top: a short stem that splits into two branches, each with a leaf.
    stem = clay.clay('Stem', '#56b86a', '#2f9a6a', axis='Z', low=1.5, high=2.1, world=True)
    clay.tube('Stem', [(0, 0, 1.55), (0, 0, 1.78)], 0.05, stem)
    for side in (-1, 1):
        tip = (side * 0.28, 0, 2.05)
        clay.tube('Branch', [(0, 0, 1.76), (side * 0.12, 0, 1.92), tip], 0.04, stem)
        clay.sphere('Leaf', (side * 0.4, 0, 2.14), (0.2, 0.05, 0.1), leaf, rot=(0, math.radians(-side * 28), 0))
    return skin


def arm(name, start, end, skin):
    clay.tube(name, [start, ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - 0.05, (start[2] + end[2]) / 2), end], 0.09, skin)
    clay.sphere(name + 'Hand', end, (0.12, 0.12, 0.12), skin)


def sparkle(loc, size=0.05):
    glow = clay.clay('Sparkle', '#fffbe6', roughness=0.3)
    clay.sphere('Sparkle', loc, (size, size * 0.4, size * 2.2), glow)
    clay.sphere('Sparkle', loc, (size * 2.2, size * 0.4, size), glow)


def pose(name):
    target = (0.15, 0, 1.05)
    eyes_up = 0.03 if name == 'think' else 0.0
    skin = body(eyes_up)
    left_shoulder, right_shoulder = (-0.55, 0, 1.0), (0.55, 0, 1.0)
    if name == 'wave':
        arm('ArmR', right_shoulder, (0.92, -0.08, 1.62), skin)
        arm('ArmL', left_shoulder, (-0.78, -0.08, 0.62), skin)
        sparkle((1.2, -0.2, 1.95)); sparkle((-0.95, -0.2, 1.75), 0.035)
    elif name == 'magnifier':
        arm('ArmR', right_shoulder, (0.78, -0.45, 0.95), skin)
        arm('ArmL', left_shoulder, (-0.78, -0.08, 0.62), skin)
        rim = clay.clay('Rim', '#ffc447', roughness=0.4)
        glass = bpy_glass()
        clay.torus('Lens', (0.95, -0.78, 1.35), 0.3, 0.05, rim, rot=(math.radians(90), 0, 0))
        clay.cylinder('Glass', (0.95, -0.78, 1.35), 0.27, 0.02, glass, rot=(math.radians(90), 0, 0))
        clay.cylinder('Handle', (0.85, -0.6, 1.02), 0.055, 0.42, rim, rot=(math.radians(15), math.radians(-25), 0))
        target = (0.35, 0, 1.1)
    elif name == 'doctor':
        tube = clay.clay('Stethoscope', '#2b3a36', roughness=0.35)
        metal = clay.clay('Metal', '#c9d6d2', roughness=0.25)
        clay.tube('Stetho', [(-0.36, -0.42, 1.28), (-0.3, -0.56, 0.98), (0, -0.62, 0.78), (0.3, -0.56, 0.98), (0.36, -0.42, 1.28)], 0.025, tube)
        clay.cylinder('Chest', (0, -0.64, 0.72), 0.08, 0.04, metal, rot=(math.radians(90), 0, 0))
        board = clay.clay('Board', '#8a6a4f', roughness=0.6)
        paper = clay.clay('Paper', '#f5f7f2', roughness=0.8)
        clay.box('Clipboard', (-0.82, -0.42, 0.82), (0.42, 0.05, 0.58), board, rot=(0, math.radians(8), 0))
        clay.box('Paper', (-0.82, -0.46, 0.78), (0.34, 0.02, 0.46), paper, rot=(0, math.radians(8), 0))
        clay.box('Clip', (-0.83, -0.47, 1.08), (0.16, 0.04, 0.06), metal, rot=(0, math.radians(8), 0))
        cross = clay.clay('Cross', '#ff4d6d', roughness=0.5)
        clay.box('CrossV', (-0.82, -0.49, 0.8), (0.05, 0.02, 0.16), cross, rot=(0, math.radians(8), 0))
        clay.box('CrossH', (-0.82, -0.49, 0.8), (0.16, 0.02, 0.05), cross, rot=(0, math.radians(8), 0))
        arm('ArmL', left_shoulder, (-0.66, -0.4, 0.72), skin)
        arm('ArmR', right_shoulder, (0.8, -0.1, 0.66), skin)
        target = (-0.1, 0, 1.0)
    elif name == 'graph':
        node = clay.clay('Node', '#2ef2d0', roughness=0.35)
        accent = clay.clay('NodeAccent', '#ffc447', roughness=0.35)
        link = clay.clay('Link', '#cfeee6', roughness=0.5)
        points = [(1.25, -0.1, 1.55), (1.7, 0.0, 1.15), (1.2, -0.1, 0.8), (1.75, 0.0, 1.75)]
        for a, b in ((0, 1), (1, 2), (0, 2), (0, 3)):
            clay.tube('Link', [points[a], points[b]], 0.025, link)
        for i, p in enumerate(points):
            clay.sphere('Node', p, (0.13, 0.13, 0.13), accent if i == 1 else node)
        arm('ArmR', right_shoulder, (0.98, -0.15, 1.28), skin)
        arm('ArmL', left_shoulder, (-0.78, -0.08, 0.62), skin)
        target = (0.6, 0, 1.15)
    elif name == 'think':
        arm('ArmR', right_shoulder, (0.22, -0.56, 0.8), skin)
        arm('ArmL', left_shoulder, (-0.72, -0.12, 0.66), skin)
        mark = clay.clay('Question', '#ffc447', roughness=0.4)
        clay.text('Question', '?', (0.85, -0.1, 1.95), 0.65, mark)
        target = (0.25, 0, 1.15)
    clay.lights()
    clay.camera(loc=(target[0] + 2.0, -6.6, 1.75), target=target, lens=72)


def bpy_glass():
    import bpy
    mat = bpy.data.materials.new('Glass')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.75, 1, 0.95, 1)
    bsdf.inputs['Roughness'].default_value = 0.05
    if 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = 0.9
    bsdf.inputs['Alpha'].default_value = 0.18
    return mat


if __name__ == '__main__':
    out, extra = clay.args()
    os.makedirs(out, exist_ok=True)
    for name in ([extra['pose']] if 'pose' in extra else POSES):
        clay.reset(resolution=640, samples=48)
        pose(name)
        clay.render(os.path.abspath(os.path.join(out, f'mascot-{name}.png')))
