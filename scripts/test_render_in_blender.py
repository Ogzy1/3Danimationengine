import bpy

bpy.ops.wm.read_homefile(use_empty=False)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 4
scene.cycles.device = 'CPU'
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920

# Replace point light with Sun light
bpy.ops.object.select_all(action='DESELECT')
bpy.data.objects['Light'].select_set(True)
bpy.ops.object.delete()

sun_data = bpy.data.lights.new(name="Sun", type='SUN')
sun_data.energy = 2.5
sun_obj = bpy.data.objects.new(name="Sun", object_data=sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (0.7, 0.3, 0.9)

# Give Cube a rich metallic blue material
cube = bpy.data.objects['Cube']
mat = bpy.data.materials.new(name="BlueMetal")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs['Base Color'].default_value = (0.1, 0.3, 0.8, 1.0)
bsdf.inputs['Metallic'].default_value = 0.8
bsdf.inputs['Roughness'].default_value = 0.2
cube.data.materials.clear()
cube.data.materials.append(mat)

scene.render.filepath = 'C:/Users/DELL/Downloads/youtubeautomation/out/inspect/default_cube.png'
bpy.ops.render.render(write_still=True)
print("SUCCESS: Rendered shaded cube!")
