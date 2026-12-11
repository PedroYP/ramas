# Clay head-and-shoulders avatars for the 2D family graph: female, male and
# "not recorded" (a sprout instead of hair) for children, young people, adults and
# older people. Rendered square and cropped to a circle by the app. The skin is the
# emoji yellow on purpose: a portrait should not suggest anyone's race or ancestry, which
# Ramas records only as self-identified data for the rules that ask for it.
#   blender -b -P assets-src/blender/avatars.py -- --out var/brand
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import clay  # noqa: E402

SEXES = ['f', 'm', 'u']
AGES = ['child', 'young', 'adult', 'elder']
SHIRT = {'f': ('#34c3b2', '#2a9f93'), 'm': ('#5aa9e6', '#3f86c4'), 'u': ('#9ccf55', '#7fb043')}
HAIR = {'child': '#5b3b28', 'young': '#3d281b', 'adult': '#4a3324', 'elder': '#d6d8d4'}


def build(sex, age):
    skin = clay.clay('Skin', '#ffd04d', '#f5aa2c', axis='Z', low=0.9, high=1.9, world=True)
    dark = clay.clay('Eye', '#1b1714', roughness=0.25)
    blush = clay.clay('Blush', '#ff9db0', roughness=0.7)
    shirt = clay.clay('Shirt', *SHIRT[sex], axis='Z', low=0.0, high=0.9, world=True)
    hair = clay.clay('Hair', HAIR[age], roughness=0.7)
    child = age == 'child'
    head_r = 0.56 if child else 0.48
    head_z = 1.32 if child else 1.42
    clay.sphere('Shoulders', (0, 0.05, 0.38 if child else 0.42), (0.62 if child else 0.82, 0.5, 0.55), shirt)
    clay.sphere('Neck', (0, 0, 0.88), (0.16, 0.16, 0.2), skin)
    clay.sphere('Head', (0, 0, head_z), (head_r, head_r * 0.95, head_r * 1.05), skin)
    clay.sphere('EarL', (-head_r * 0.98, 0.02, head_z - 0.02), (0.09, 0.06, 0.11), skin)
    clay.sphere('EarR', (head_r * 0.98, 0.02, head_z - 0.02), (0.09, 0.06, 0.11), skin)
    front = -head_r * 0.93
    for x in (-0.16, 0.16):
        clay.sphere('Eye', (x * (1.1 if child else 1), front, head_z + 0.03), (0.05, 0.03, 0.065), dark)
        clay.sphere('Blush', (x * 1.7, front + 0.05, head_z - 0.1), (0.07, 0.02, 0.045), blush)
    arc = [(math.sin(a) * 0.1, front - 0.005, head_z - 0.15 - math.cos(a) * 0.04) for a in (-1.1, -0.5, 0, 0.5, 1.1)]
    clay.tube('Smile', arc, 0.014, dark)
    top = head_z + head_r * 0.62
    if sex == 'f':
        clay.sphere('HairTop', (0, 0.06, top - 0.04), (head_r * 1.06, head_r * 1.0, head_r * 0.62), hair)
        if age == 'elder':
            # A short grey bob, so she reads differently from the older man.
            for x in (-1, 1):
                clay.sphere('Bob', (x * head_r * 0.9, 0.02, head_z - 0.08), (0.17, 0.2, 0.3), hair)
            clay.sphere('Bun', (0, 0.3, top + 0.1), (0.2, 0.2, 0.2), hair)
        else:
            clay.sphere('HairBack', (0, 0.26, head_z - 0.25), (head_r * 1.02, 0.3, head_r * 0.95), hair)
            for x in (-1, 1):
                clay.sphere('Lock', (x * head_r * 0.92, -0.02, head_z - 0.3), (0.14, 0.16, 0.38), hair)
        if child:
            for x in (-1, 1):
                clay.sphere('Pigtail', (x * head_r * 1.12, 0.12, head_z + 0.12), (0.14, 0.14, 0.2), hair)
    elif sex == 'm':
        clay.sphere('HairTop', (0, 0.08, top - 0.02), (head_r * 1.03, head_r * 0.98, head_r * 0.5), hair)
        if age == 'adult':
            clay.sphere('Beard', (0, -0.18, head_z - 0.32), (head_r * 0.62, 0.2, 0.2), hair)
    else:
        stem = clay.clay('Stem', '#56b86a', '#2f9a6a', axis='Z', low=1.7, high=2.3, world=True)
        leaf = clay.clay('Leaf', '#7fe37a', '#3fbf8f')
        clay.tube('Stem', [(0, 0, top + 0.02), (0.02, 0, top + 0.22)], 0.035, stem)
        for side in (-1, 1):
            clay.sphere('Leaf', (side * 0.14, 0, top + 0.3), (0.13, 0.035, 0.065), leaf, rot=(0, math.radians(-side * 28), 0))
    if age == 'elder':
        frame = clay.clay('Glasses', '#2e3b38', roughness=0.35)
        for x in (-0.17, 0.17):
            clay.torus('Lens', (x, front - 0.03, head_z + 0.03), 0.1, 0.014, frame, rot=(math.radians(90), 0, 0))
        clay.tube('Bridge', [(-0.07, front - 0.03, head_z + 0.05), (0.07, front - 0.03, head_z + 0.05)], 0.012, frame)
    clay.lights(0.85)
    clay.camera(loc=(0.8, -6.4, 1.6), target=(0, 0, head_z - 0.08), lens=74)


if __name__ == '__main__':
    out, extra = clay.args()
    os.makedirs(out, exist_ok=True)
    for sex in SEXES:
        for age in AGES:
            clay.reset(resolution=256, samples=40)
            build(sex, age)
            clay.render(os.path.abspath(os.path.join(out, f'avatar-{sex}-{age}.png')))
