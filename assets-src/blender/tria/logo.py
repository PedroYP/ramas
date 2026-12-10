# The logo is Tría's first turntable frame, facing the camera, without the floor shadow.
#   blender -b assets-src/blender/tria/tria-turntable.blend -P assets-src/blender/tria/logo.py -- <out.png>
# Then: python assets-src/blender/tria/icons.py <out.png> public
import bpy, sys
out = sys.argv[sys.argv.index('--') + 1]
sc = bpy.data.scenes['01 Tría / ciclo frontal']
for obj in sc.objects:
    if obj.name.startswith('Suelo'):
        obj.hide_render = True
sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.frame_set(1)
sc.render.filepath = out
bpy.ops.render.render(write_still=True, scene=sc.name)
print('DONE logo', flush=True)
