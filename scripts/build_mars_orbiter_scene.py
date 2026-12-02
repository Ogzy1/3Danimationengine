import os
import sys
import json
import time
from blender_client import BlenderClient

BLENDER_CODE = """
import bpy
import math
from mathutils import Vector, Euler

# 1. Clean existing scene
bpy.ops.object.select_all(action='SELECT')
for obj in bpy.context.selected_objects:
    if obj.type in ['MESH', 'LIGHT', 'CAMERA']:
        bpy.data.objects.remove(obj, do_unlink=True)

scene = bpy.context.scene

# Configure Render Settings (1080x1920 vertical for YouTube Shorts)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.resolution_percentage = 100
scene.render.fps = 30
scene.view_settings.view_transform = 'Filmic'
scene.view_settings.look = 'Medium High Contrast'

# 2. Simple Deep Space World
world = bpy.data.worlds.get("SpaceWorld") or bpy.data.worlds.new("SpaceWorld")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes; wlinks = world.node_tree.links; wnodes.clear()
w_out = wnodes.new('ShaderNodeOutputWorld')
w_bg = wnodes.new('ShaderNodeBackground')
w_bg.inputs['Color'].default_value = (0.003, 0.005, 0.012, 1.0)
w_bg.inputs['Strength'].default_value = 0.5
wlinks.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

# 3. Realistic Materials
def make_gold_foil():
    mat = bpy.data.materials.new(name="KaptonGoldFoil")
    mat.use_nodes = True
    n = mat.node_tree.nodes; l = mat.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    bsdf = n.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.95, 0.68, 0.12, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.95
    bsdf.inputs['Roughness'].default_value = 0.28
    
    # Micro wrinkles bump
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 35.0
    noise.inputs['Detail'].default_value = 6.0
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.15
    l.new(noise.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def make_solar_cell_mat():
    mat = bpy.data.materials.new(name="PhotovoltaicSolarCells")
    mat.use_nodes = True
    n = mat.node_tree.nodes; l = mat.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    bsdf = n.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.04, 0.08, 0.22, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.4
    bsdf.inputs['Roughness'].default_value = 0.12
    l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def make_white_ceramic():
    mat = bpy.data.materials.new(name="ThermalCeramicWhite")
    mat.use_nodes = True
    n = mat.node_tree.nodes; l = mat.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    bsdf = n.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.92, 0.92, 0.94, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.05
    bsdf.inputs['Roughness'].default_value = 0.22
    l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def make_burnt_titanium():
    mat = bpy.data.materials.new(name="BurntTitaniumNozzle")
    mat.use_nodes = True
    n = mat.node_tree.nodes; l = mat.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    bsdf = n.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Base Color'].default_value = (0.25, 0.24, 0.28, 1.0)
    bsdf.inputs['Metallic'].default_value = 0.92
    bsdf.inputs['Roughness'].default_value = 0.35
    l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

def make_mars_mat():
    mat = bpy.data.materials.new(name="ProceduralMarsSurface")
    mat.use_nodes = True
    n = mat.node_tree.nodes; l = mat.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    bsdf = n.new('ShaderNodeBsdfPrincipled')
    
    noise = n.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 8.0
    noise.inputs['Detail'].default_value = 8.0
    noise.inputs['Roughness'].default_value = 0.65
    
    ramp = n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.2
    ramp.color_ramp.elements[0].color = (0.35, 0.12, 0.05, 1.0)   # Dark canyon
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (0.78, 0.28, 0.10, 1.0)  # Rusty Martian red
    
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.25
    
    l.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    l.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    l.new(noise.outputs['Fac'], bump.inputs['Height'])
    l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.85
    l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat

foil_m = make_gold_foil()
solar_m = make_solar_cell_mat()
ceramic_m = make_white_ceramic()
titanium_m = make_burnt_titanium()
mars_m = make_mars_mat()

# 4. Construct Planet Mars
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=18.0, location=(14.0, 36.0, -8.0))
mars = bpy.context.active_object
mars.name = "Planet_Mars"
mars.data.materials.append(mars_m)
bpy.ops.object.shade_smooth()

# 5. Construct Mars Climate Orbiter (Hard-Surface Hero Model)
# Main Bus (Octagonal Prism with Gold Foil)
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.3, depth=1.8, location=(0, 0, 0))
bus = bpy.context.active_object
bus.name = "Orbiter_Bus"
bus.data.materials.append(foil_m)

# High-Gain Parabolic Dish Antenna
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=(-1.6, 0.2, 0.9))
dish = bpy.context.active_object
dish.name = "HighGain_Dish"
dish.scale = (0.35, 1.0, 1.0)
dish.rotation_euler = (math.radians(25), math.radians(-45), 0)
dish.data.materials.append(ceramic_m)
dish.parent = bus

# Dish Feed Horn
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.18, depth=0.45, location=(-2.0, 0.35, 1.25))
feed = bpy.context.active_object
feed.name = "Dish_FeedHorn"
feed.rotation_euler = (math.radians(25), math.radians(-45), 0)
feed.data.materials.append(titanium_m)
feed.parent = bus

# Solar Array Wing (Left Wing with multi-segment cells)
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -2.8, 0))
wing = bpy.context.active_object
wing.name = "Solar_Array_Wing"
wing.scale = (0.08, 2.6, 1.2)
wing.data.materials.append(solar_m)
wing.parent = bus

# Solar Wing Hinge / Gimbal Boom
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.09, depth=1.2, location=(0, -1.3, 0))
hinge = bpy.context.active_object
hinge.name = "Solar_Hinge"
hinge.rotation_euler = (math.radians(90), 0, 0)
hinge.data.materials.append(titanium_m)
hinge.parent = bus

# Main Rocket Engine Nozzle (Leros 455 N)
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.6, radius2=0.25, depth=0.8, location=(0, 0, -1.25))
engine = bpy.context.active_object
engine.name = "Main_Engine_Nozzle"
engine.rotation_euler = (math.radians(180), 0, 0)
engine.data.materials.append(titanium_m)
engine.parent = bus

# Attitude Control RCS Thruster Pods (4 corners)
for idx, (rx, ry) in enumerate([(0.95, 0.95), (-0.95, 0.95), (0.95, -0.95), (-0.95, -0.95)]):
    bpy.ops.mesh.primitive_cube_add(size=0.22, location=(rx, ry, -0.7))
    rcs_pod = bpy.context.active_object
    rcs_pod.name = f"RCS_Pod_{idx+1}"
    rcs_pod.data.materials.append(ceramic_m)
    rcs_pod.parent = bus

# Subtle orbital rotation tilt on hero spacecraft
bus.rotation_euler = (math.radians(-18), math.radians(22), math.radians(-35))

# 6. Three-Point Space Lighting
# Key Sun Light (Directional sunlight in vacuum)
sun_data = bpy.data.lights.new(name="Sun_KeyLight", type='SUN')
sun_data.energy = 2.5
sun_data.color = (1.0, 0.98, 0.93)
sun_obj = bpy.data.objects.new("Sun_KeyLight", sun_data)
scene.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (math.radians(48), math.radians(-25), math.radians(72))

# Planet Mars Bounce Rim Light (Soft reddish warm fill reflecting from Mars)
bounce_data = bpy.data.lights.new(name="Mars_BounceRimLight", type='AREA')
bounce_data.energy = 25.0
bounce_data.size = 5.0
bounce_data.color = (0.92, 0.35, 0.12)
bounce_obj = bpy.data.objects.new("Mars_BounceRimLight", bounce_data)
scene.collection.objects.link(bounce_obj)
bounce_obj.location = (10.0, 24.0, -5.0)

# Track bounce light toward spacecraft
track_bounce = bounce_obj.constraints.new(type='TRACK_TO')
track_bounce.target = bus
track_bounce.track_axis = 'TRACK_NEGATIVE_Z'
track_bounce.up_axis = 'UP_Y'

# 7. Cinematic Camera Setup (Vertical 9:16 Shorts Framing)
cam_data = bpy.data.cameras.new(name="Cinematic_Hero_Camera")
cam_data.lens = 52.0
cam_data.dof.use_dof = False

cam_obj = bpy.data.objects.new("Cinematic_Hero_Camera", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

# Position camera for dynamic 3/4 hero view looking past orbiter toward Mars
cam_obj.location = (-3.2, -6.8, 1.8)
direction = bus.location - cam_obj.location
cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
bpy.context.view_layer.update()

# 8. Render Still Frame Showcase
output_path = "C:/Users/DELL/Downloads/youtubeautomation/out/inspect/mars_orbiter_cinematic.png"
scene.render.filepath = output_path
bpy.ops.render.render(write_still=True)
print(f"✅ Photorealistic Mars Cinematic frame rendered: {output_path}")
"""

def main():
    print("🚀 Connecting to live Blender on 127.0.0.1:9876...")
    client = BlenderClient()
    ping = client.ping()
    if ping.get("status") != "success":
        print(f"❌ Failed to reach Blender: {ping}")
        return

    print("🎨 Executing 3D Film Mars Cinematic Scene Builder in Blender...")
    res = client.execute_code(BLENDER_CODE)
    print("Blender response:", res)

if __name__ == "__main__":
    main()
