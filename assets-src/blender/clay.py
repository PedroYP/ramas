# Shared helpers for Ramas's clay renders: a clean scene, a matte clay material with
# a soft two-colour gradient, soft studio light, a camera and transparent PNG output.
# Run the scripts with Blender 5.x in the background, for example:
#   blender -b -P assets-src/blender/avatars.py -- --out var/brand
import math
import sys

import bpy
from mathutils import Vector


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = 'var/brand'
    extra = {}
    for i, item in enumerate(argv):
        if item == '--out':
            out = argv[i + 1]
        elif item.startswith('--'):
            extra[item[2:]] = argv[i + 1] if i + 1 < len(argv) else ''
    return out, extra


def reset(resolution=640, samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.9, 0.95, 0.95, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
    return scene


def hex_rgb(value):
    value = value.lstrip('#')
    srgb = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb) + (1,)


def clay(name, top, bottom=None, roughness=0.62, axis='Z', low=-1.0, high=1.0, world=False):
    """A matte clay material; with `bottom`, a soft gradient along an axis (object or world space)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = roughness
    for key, val in (('Subsurface Weight', 0.12), ('Coat Weight', 0.08), ('Coat Roughness', 0.4), ('Specular IOR Level', 0.35)):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = val
    if 'Subsurface Radius' in bsdf.inputs:
        bsdf.inputs['Subsurface Radius'].default_value = (0.3, 0.2, 0.15)
    if bottom is None:
        bsdf.inputs['Base Color'].default_value = hex_rgb(top)
        return mat
    coord = nodes.new('ShaderNodeTexCoord')
    sep = nodes.new('ShaderNodeSeparateXYZ')
    rng = nodes.new('ShaderNodeMapRange')
    ramp = nodes.new('ShaderNodeValToRGB')
    rng.inputs['From Min'].default_value = low
    rng.inputs['From Max'].default_value = high
    ramp.color_ramp.elements[0].color = hex_rgb(bottom)
    ramp.color_ramp.elements[1].color = hex_rgb(top)
    if world:
        geometry = nodes.new('ShaderNodeNewGeometry')
        links.new(geometry.outputs['Position'], sep.inputs['Vector'])
    else:
        links.new(coord.outputs['Object'], sep.inputs['Vector'])
    links.new(sep.outputs[axis], rng.inputs['Value'])
    links.new(rng.outputs['Result'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def smooth(obj, levels=2):
    mod = obj.modifiers.new('Subsurf', 'SUBSURF')
    mod.levels = levels
    mod.render_levels = levels
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def sphere(name, loc, scale, mat, rot=(0, 0, 0), segments=48, rings=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return assign(obj, mat)


def cylinder(name, loc, radius, depth, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bevel = obj.modifiers.new('Bevel', 'BEVEL')
    bevel.width = min(radius, depth) * 0.25
    bevel.segments = 4
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return assign(obj, mat)


def torus(name, loc, major, minor, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=64, minor_segments=24, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return assign(obj, mat)


def box(name, loc, size, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bevel = obj.modifiers.new('Bevel', 'BEVEL')
    bevel.width = min(size) * 0.25
    bevel.segments = 5
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return assign(obj, mat)


def tube(name, points, radius, mat):
    """A soft clay tube through 3D points (a bezier curve with a round bevel)."""
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 8
    curve.use_fill_caps = True
    spline = curve.splines.new('BEZIER')
    spline.bezier_points.add(len(points) - 1)
    for point, co in zip(spline.bezier_points, points):
        point.co = co
        point.handle_left_type = point.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    curve.materials.append(mat)
    return obj


def text(name, body, loc, size, mat, rot=(math.radians(90), 0, 0)):
    curve = bpy.data.curves.new(name, 'FONT')
    curve.body = body
    curve.size = size
    curve.extrude = size * 0.12
    curve.bevel_depth = size * 0.04
    curve.bevel_resolution = 4
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    obj = bpy.data.objects.new(name, curve)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    curve.materials.append(mat)
    return obj


def lights(strength=1.0):
    def area(name, loc, energy, size, color=(1, 1, 1)):
        data = bpy.data.lights.new(name, 'AREA')
        data.energy = energy * strength
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name, data)
        obj.location = loc
        bpy.context.collection.objects.link(obj)
        direction = Vector((0, 0, 0.6)) - obj.location
        obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    area('Key', (3.2, -4.2, 4.6), 620, 5)
    area('Fill', (-4.5, -3.0, 2.2), 240, 6, (0.92, 1.0, 1.0))
    area('Rim', (0.5, 4.5, 3.8), 480, 4, (0.85, 1.0, 0.9))


def camera(loc=(0, -7.2, 1.35), target=(0, 0, 0.85), lens=58):
    data = bpy.data.cameras.new('Camera')
    data.lens = lens
    cam = bpy.data.objects.new('Camera', data)
    cam.location = loc
    bpy.context.collection.objects.link(cam)
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    return cam


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('rendered', path)
