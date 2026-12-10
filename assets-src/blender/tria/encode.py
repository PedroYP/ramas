# Encodes each pose for the web: an animated WebP loop at 12 fps with lossy alpha, and a
# still from frame 19 (the frame the gestures were reviewed on) for reduced motion.
#   python assets-src/blender/tria/encode.py <frames> public/brand 300 75 60 [pose ...]
import sys, os
from PIL import Image, ImageChops

def edge_fade(size, inner=0.2):
    # 0 at the frame edge, 255 from `inner` of the width inwards, eased.
    ramp = []
    for i in range(size):
        d = min(i, size - 1 - i) / size
        x = max(0.0, min(1.0, d / inner))
        ramp.append(round(255 * x * x * (3 - 2 * x)))
    cols = Image.new('L', (size, size)); rows = Image.new('L', (size, size))
    cols.putdata([ramp[x] for y in range(size) for x in range(size)])
    rows.putdata([ramp[y] for y in range(size) for x in range(size)])
    return ImageChops.darker(cols, rows)

def soften_floor(frame, fade):
    # The floor shadow is black and semi-transparent and was rendered up to the frame edge,
    # where it ends in a straight line. Fade only those pixels near the edge; Tría and her
    # props (opaque, or coloured at their anti-aliased rim) are left exactly as rendered.
    r, g, b, a = frame.split()
    dark = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v < 24 else 0)
    shadow = ImageChops.darker(dark, a.point(lambda v: 255 if v < 250 else 0))
    frame.putalpha(Image.composite(ImageChops.multiply(a, fade), a, shadow))
    return frame
frames_dir, out, size, quality, alpha = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
# The turntable's still faces the camera; each gesture's still is the frame it was reviewed on.
STILL = {'graph': '0001.png'}
poses = sys.argv[6:] or sorted(os.listdir(frames_dir))
os.makedirs(out, exist_ok=True)
for pose in poses:
    folder = os.path.join(frames_dir, pose)
    names = sorted(n for n in os.listdir(folder) if n.endswith('.png'))
    fade = edge_fade(size)
    frames = [soften_floor(Image.open(os.path.join(folder, n)).convert('RGBA').resize((size, size), Image.LANCZOS), fade) for n in names]
    anim = os.path.join(out, f'mascot-{pose}-anim.webp')
    frames[0].save(anim, save_all=True, append_images=frames[1:], duration=round(1000 / 12), loop=0,
                   quality=quality, alpha_quality=alpha, method=6, minimize_size=True, allow_mixed=False)
    still_name = STILL.get(pose, '0019.png')
    still_name = still_name if still_name in names else names[len(names) // 2]
    still = os.path.join(out, f'mascot-{pose}.webp')
    soften_floor(Image.open(os.path.join(folder, still_name)).convert('RGBA').resize((size, size), Image.LANCZOS), fade).save(still, quality=86, alpha_quality=90, method=6)
    print(pose, len(frames), 'frames', round(os.path.getsize(anim) / 1024), 'KB anim', round(os.path.getsize(still) / 1024), 'KB still', flush=True)
