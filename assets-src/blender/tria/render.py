# Renders Tría's scenes exactly as they were modelled and animated (model, actions, lights,
# camera, floor shadow): only the size changes, and every second frame is kept.
#   blender -b assets-src/blender/tria/tria-gestures.blend -P assets-src/blender/tria/render.py -- <frames> 2 64 "02 Tría - Fuerza=strength" ...
#   blender -b assets-src/blender/tria/tria-turntable.blend -P assets-src/blender/tria/render.py -- <frames> 2 64 "01 Tría / ciclo frontal=graph"
# Then: python assets-src/blender/tria/encode.py <frames> public/brand 300 75 60
import bpy, sys, os
argv = sys.argv[sys.argv.index('--') + 1:]
out, step, percent = argv[0], int(argv[1]), int(argv[2])
for name in argv[3:]:
    scene_name, pose = name.split('=')
    sc = bpy.data.scenes[scene_name]
    sc.render.resolution_percentage = percent
    sc.frame_step = step
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    folder = os.path.join(out, pose)
    os.makedirs(folder, exist_ok=True)
    sc.render.filepath = os.path.join(folder, '')
    bpy.ops.render.render(animation=True, scene=sc.name)
    print('DONE', pose, flush=True)
