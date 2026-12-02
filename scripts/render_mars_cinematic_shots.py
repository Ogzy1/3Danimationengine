import os
import sys
import json
import time
from blender_client import BlenderClient

BLENDER_SCRIPT = """
import bpy
import math
from mathutils import Vector

# 1. Clean scene
bpy.ops.object.select_all(action='SELECT')
for obj in bpy.context.selected_objects:
    bpy.data.objects.remove(obj, do_unlink=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.fps = 30
scene.view_settings.view_transform = 'Filmic'
scene.view_settings.look = 'Medium High Contrast'

# 2. Materials
# Gold Foil (Kapton)
m_foil = bpy.data.materials.new("KaptonGold")
m_foil.use_nodes = True
n = m_foil.node_tree.nodes; l = m_foil.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
bsdf = n.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.95, 0.68, 0.12, 1.0)
bsdf.inputs['Metallic'].default_value = 0.95
bsdf.inputs['Roughness'].default_value = 0.28
noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 40.0
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.18
l.new(noise.outputs['Fac'], bump.inputs['Height'])
l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Solar Panel
m_solar = bpy.data.materials.new("SolarArray")
m_solar.use_nodes = True
n = m_solar.node_tree.nodes; l = m_solar.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
bsdf = n.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.04, 0.08, 0.22, 1.0)
bsdf.inputs['Metallic'].default_value = 0.5
bsdf.inputs['Roughness'].default_value = 0.15
l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Titanium / Metal
m_metal = bpy.data.materials.new("TitaniumMetal")
m_metal.use_nodes = True
n = m_metal.node_tree.nodes; l = m_metal.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
bsdf = n.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.35, 0.35, 0.38, 1.0)
bsdf.inputs['Metallic'].default_value = 0.9
bsdf.inputs['Roughness'].default_value = 0.35
l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Ceramic White (Dish)
m_dish = bpy.data.materials.new("CeramicDish")
m_dish.use_nodes = True
n = m_dish.node_tree.nodes; l = m_dish.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
bsdf = n.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Base Color'].default_value = (0.92, 0.92, 0.95, 1.0)
bsdf.inputs['Roughness'].default_value = 0.2
l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Mars Surface
m_mars = bpy.data.materials.new("MarsSurface")
m_mars.use_nodes = True
n = m_mars.node_tree.nodes; l = m_mars.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
bsdf = n.new('ShaderNodeBsdfPrincipled')
noise = n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 8.0; noise.inputs['Detail'].default_value = 8.0
ramp = n.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].position = 0.2
ramp.color_ramp.elements[0].color = (0.38, 0.12, 0.05, 1.0) # Dark basalt
ramp.color_ramp.elements[1].position = 0.65
ramp.color_ramp.elements[1].color = (0.78, 0.28, 0.10, 1.0) # Rusty red
bump = n.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25
l.new(noise.outputs['Fac'], ramp.inputs['Fac'])
l.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
l.new(noise.outputs['Fac'], bump.inputs['Height'])
l.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Roughness'].default_value = 0.85
l.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

# Re-entry Plasma Fire Material
m_plasma = bpy.data.materials.new("PlasmaFire")
m_plasma.use_nodes = True
n = m_plasma.node_tree.nodes; l = m_plasma.node_tree.links; n.clear()
out = n.new('ShaderNodeOutputMaterial')
emit = n.new('ShaderNodeEmission')
emit.inputs['Color'].default_value = (1.0, 0.42, 0.05, 1.0)
emit.inputs['Strength'].default_value = 8.0
l.new(emit.outputs['Emission'], out.inputs['Surface'])

# 3. Create Objects
# Mars Planet
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=22.0, location=(14.0, 36.0, -8.0))
mars = bpy.context.active_object
mars.name = "Planet_Mars"
mars.data.materials.append(m_mars)
bpy.ops.object.shade_smooth()

# Orbiter Spacecraft Bus
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=1.3, depth=1.8, location=(0, 0, 0))
bus = bpy.context.active_object
bus.name = "Orbiter_Bus"
bus.data.materials.append(m_foil)

# High-Gain Dish
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=(-1.6, 0.2, 0.9))
dish = bpy.context.active_object
dish.name = "HighGain_Dish"
dish.scale = (0.35, 1.0, 1.0)
dish.rotation_euler = (math.radians(25), math.radians(-45), 0)
dish.data.materials.append(m_dish)
dish.parent = bus

# Solar Wing
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, -2.8, 0))
wing = bpy.context.active_object
wing.name = "Solar_Wing"
wing.scale = (0.08, 2.6, 1.2)
wing.data.materials.append(m_solar)
wing.parent = bus

# Engine Nozzle
bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.6, radius2=0.25, depth=0.8, location=(0, 0, -1.25))
engine = bpy.context.active_object
engine.name = "Main_Engine"
engine.rotation_euler = (math.radians(180), 0, 0)
engine.data.materials.append(m_metal)
engine.parent = bus

# RCS Thrusters
for idx, (rx, ry) in enumerate([(0.95, 0.95), (-0.95, 0.95), (0.95, -0.95), (-0.95, -0.95)]):
    bpy.ops.mesh.primitive_cube_add(size=0.22, location=(rx, ry, -0.7))
    rcs = bpy.context.active_object
    rcs.name = f"RCS_{idx+1}"
    rcs.data.materials.append(m_dish)
    rcs.parent = bus

# Plasma Entry Cone (Initially hidden)
bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=2.8, depth=4.5, location=(0, 0, -0.5))
plasma = bpy.context.active_object
plasma.name = "Entry_Plasma"
plasma.rotation_euler = (math.radians(180), 0, 0)
plasma.data.materials.append(m_plasma)
plasma.parent = bus
plasma.hide_render = True

# 4. Space Lighting
# Key Sun
sun_data = bpy.data.lights.new(name="Sun_Key", type='SUN')
sun_data.energy = 2.5
sun_data.color = (1.0, 0.98, 0.93)
sun = bpy.data.objects.new("Sun_Key", sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(48), math.radians(-25), math.radians(72))

# Mars Bounce Rim Light
bounce_data = bpy.data.lights.new(name="Mars_Bounce", type='AREA')
bounce_data.energy = 25.0
bounce_data.size = 6.0
bounce_data.color = (0.92, 0.35, 0.12)
bounce = bpy.data.objects.new("Mars_Bounce", bounce_data)
scene.collection.objects.link(bounce)
bounce.location = (10.0, 24.0, -5.0)

# Camera
cam_data = bpy.data.cameras.new(name="Cinematic_Camera")
cam_data.lens = 50.0
cam = bpy.data.objects.new("Cinematic_Camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

# Set background space color
world = bpy.data.worlds.get("SpaceWorld") or bpy.data.worlds.new("SpaceWorld")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes; wlinks = world.node_tree.links; wnodes.clear()
w_out = wnodes.new('ShaderNodeOutputWorld')
w_bg = wnodes.new('ShaderNodeBackground')
w_bg.inputs['Color'].default_value = (0.003, 0.005, 0.012, 1.0)
w_bg.inputs['Strength'].default_value = 0.5
wlinks.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

import os
OUT_DIR = "C:/Users/DELL/Downloads/youtubeautomation/out/blender_shots"
os.makedirs(OUT_DIR, exist_ok=True)

# 5. Render Shot 1: Wide Deep Space Orbit
bus.rotation_euler = (math.radians(-18), math.radians(22), math.radians(-35))
cam.location = (-4.8, -9.5, 2.8)
direction = bus.location - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
cam_data.lens = 42.0
plasma.hide_render = True
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_1_approach.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 1 rendered: Wide Deep Space")

# 6. Render Shot 2: Dish Antenna & Spacecraft Telemetry Close-up
cam.location = (-2.2, -3.2, 1.4)
direction = dish.matrix_world.translation - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
cam_data.lens = 75.0
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_2_dish_telemetry.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 2 rendered: Dish Telemetry Close-up")

# 7. Render Shot 3: Propulsion & Unit Mismatch Thruster Angle
cam.location = (1.8, -2.6, -2.4)
direction = engine.matrix_world.translation - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
cam_data.lens = 60.0
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_3_engine_thrusters.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 3 rendered: Engine Thruster Angle")

# 8. Render Shot 4: Atmospheric Descent Horizon
bus.rotation_euler = (math.radians(35), math.radians(-15), math.radians(45))
cam.location = (-1.5, -5.2, 0.4)
direction = bus.location - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
cam_data.lens = 48.0
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_4_descent.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 4 rendered: Descent Horizon")

# 9. Render Shot 5: Atmospheric Entry Fiery Plasma Burn
plasma.hide_render = False
cam.location = (-2.8, -4.5, 1.8)
direction = bus.location - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
cam_data.lens = 55.0
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_5_plasma_burn.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 5 rendered: Fiery Plasma Re-entry")

# 10. Render Shot 6: Mars Horizon Aftermath
plasma.hide_render = True
bus.hide_render = True
cam.location = (0, -25.0, 4.0)
cam.rotation_euler = (math.radians(82), 0, 0)
cam_data.lens = 32.0
bpy.context.view_layer.update()
scene.render.filepath = f"{OUT_DIR}/shot_6_aftermath.png"
bpy.ops.render.render(write_still=True)
print("✅ Shot 6 rendered: Mars Horizon Aftermath")

bus.hide_render = False
"""

def main():
    print("🚀 Connecting to live Blender on 127.0.0.1:9876...")
    client = BlenderClient()
    res = client.execute_code(BLENDER_SCRIPT, timeout=300.0)
    print("Blender response:", res)

if __name__ == "__main__":
    main()

