import sys
import os
import json
from blender_client import BlenderClient

BLENDER_CODE = """
import bpy
import math

# 1. Reset scene meshes & lights
bpy.ops.object.select_all(action='SELECT')
for obj in bpy.context.selected_objects:
    if obj.type in ['MESH', 'LIGHT']:
        bpy.data.objects.remove(obj, do_unlink=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.device = 'CPU'
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = 90

# 2. Rich Procedural Materials
def make_wood_mat():
    mat = bpy.data.materials.new(name="RichAgedOak")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    
    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    tex_coord = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    ramp = nodes.new('ShaderNodeValToRGB')
    
    noise.inputs['Scale'].default_value = 18.0
    noise.inputs['Detail'].default_value = 8.0
    noise.inputs['Roughness'].default_value = 0.7
    
    # Color ramp from dark oak to warm wood
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = (0.22, 0.12, 0.05, 1.0)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (0.42, 0.25, 0.12, 1.0)
    
    links.new(tex_coord.outputs['Object'], noise.inputs['Vector'])
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    
    bsdf.inputs['Roughness'].default_value = 0.62
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def make_iron_mat():
    mat = bpy.data.materials.new(name="CastIron")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.12, 0.12, 0.14, 1.0)
        bsdf.inputs['Metallic'].default_value = 0.92
        bsdf.inputs['Roughness'].default_value = 0.32
    return mat

def make_brass_mat():
    mat = bpy.data.materials.new(name="Brass")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.85, 0.65, 0.22, 1.0)
        bsdf.inputs['Metallic'].default_value = 0.95
        bsdf.inputs['Roughness'].default_value = 0.22
    return mat

def make_cobble_mat():
    mat = bpy.data.materials.new(name="Cobblestone")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    vor = nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 8.0
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.28, 0.26, 0.24, 1.0)
    ramp.color_ramp.elements[1].color = (0.48, 0.44, 0.39, 1.0)
    links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.88
    return mat

def make_brick_mat():
    mat = bpy.data.materials.new(name="RedBrick")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.52, 0.22, 0.15, 1.0)
        bsdf.inputs['Roughness'].default_value = 0.85
    return mat

mat_wood = make_wood_mat()
mat_iron = make_iron_mat()
mat_brass = make_brass_mat()
mat_cobble = make_cobble_mat()
mat_brick = make_brick_mat()

def smooth_obj(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

# 3. Cobblestone Ground
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
ground = bpy.context.active_object
ground.name = "Cobblestone_Street"
ground.data.materials.append(mat_cobble)

# 4. Massive Wooden Fermentation Vat (Radius 3.8m, Height 8m)
bpy.ops.mesh.primitive_cylinder_add(radius=3.8, depth=8.0, location=(0, 0, 4.0), vertices=64)
vat = bpy.context.active_object
vat.name = "Horse_Shoe_Brewery_Vat"
smooth_obj(vat)
vat.data.materials.append(mat_wood)

# Vat Conical Roof
bpy.ops.mesh.primitive_cone_add(radius1=4.1, depth=1.6, location=(0, 0, 8.8), vertices=64)
roof = bpy.context.active_object
roof.name = "Vat_Roof"
smooth_obj(roof)
roof.data.materials.append(mat_wood)

# 5. Heavy Cast-Iron Hoops
for idx, z in enumerate([1.1, 2.5, 4.0, 5.5, 7.0]):
    bpy.ops.mesh.primitive_torus_add(major_radius=3.86, minor_radius=0.12, location=(0, 0, z), major_segments=64, minor_segments=16)
    hoop = bpy.context.active_object
    hoop.name = f"Iron_Hoop_{idx+1}"
    smooth_obj(hoop)
    hoop.data.materials.append(mat_iron)

# 6. Brass Valve & Spigot
bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=1.2, location=(0, -3.9, 0.7), rotation=(math.pi/2, 0, 0))
valve = bpy.context.active_object
smooth_obj(valve)
valve.data.materials.append(mat_brass)

# 7. Background Victorian Brewery Walls
bpy.ops.mesh.primitive_cube_add(size=1, location=(-10, 8, 7))
bldg_l = bpy.context.active_object
bldg_l.scale = (6, 14, 14)
bldg_l.data.materials.append(mat_brick)

bpy.ops.mesh.primitive_cube_add(size=1, location=(10, 8, 7))
bldg_r = bpy.context.active_object
bldg_r.scale = (6, 14, 14)
bldg_r.data.materials.append(mat_brick)

# 8. Sunlight & Sky Lighting
# World Sky
scene.world = bpy.data.worlds.new("LondonSky")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
if bg:
    bg.inputs['Color'].default_value = (0.58, 0.72, 0.88, 1.0)
    bg.inputs['Strength'].default_value = 1.0

# Key Sun
sun_data = bpy.data.lights.new('KeySun', 'SUN')
sun_data.energy = 5.5
sun_data.color = (1.0, 0.95, 0.85)
sun_obj = bpy.data.objects.new('KeySun', sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (math.radians(48), math.radians(22), math.radians(-35))

# Warm Rim Light
rim_data = bpy.data.lights.new('RimSun', 'SUN')
rim_data.energy = 2.0
rim_data.color = (0.95, 0.75, 0.5)
rim_obj = bpy.data.objects.new('RimSun', rim_data)
scene.collection.objects.link(rim_obj)
rim_obj.rotation_euler = (math.radians(30), math.radians(-30), math.radians(140))

# 9. Camera framing (Full view of 8-meter vat in vertical 9:16)
cam = bpy.data.objects.get("Camera")
if not cam:
    cam_data = bpy.data.cameras.new("Camera")
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
scene.camera = cam

# Clear constraints
for c in cam.constraints:
    cam.constraints.remove(c)

track = cam.constraints.new(type='TRACK_TO')
track.target = vat
track.track_axis = 'TRACK_NEGATIVE_Z'
track.up_axis = 'UP_Y'

# Animate Camera Push-in from 24m away to 18m
cam.location = (0.0, -24.0, 4.5)
cam.keyframe_insert(data_path="location", frame=1)

cam.location = (2.0, -18.0, 5.2)
cam.keyframe_insert(data_path="location", frame=90)

scene.frame_set(30)

# Render frame 30 to inspect
render_out = r"C:\\Users\\DELL\\Downloads\\youtubeautomation\\out\\inspect\\blender_vat_showcase.png"
scene.render.filepath = render_out
scene.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print("SUCCESS: Rendered framed showcase to " + render_out)
"""

def main():
    client = BlenderClient()
    print("Building full 3D brewery scene with procedural shaders and camera framing in live Blender...")
    res = client.execute_code(BLENDER_CODE)
    print("Blender response:", res)

if __name__ == "__main__":
    main()
