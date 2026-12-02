import os
import sys
import json
import time
from blender_client import BlenderClient

BLENDER_CODE = """
import bpy
import math
from mathutils import Vector

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.fps = 30
scene.frame_start = 1
scene.frame_end = 60  # 2-second high-impact cinematic camera orbit

bus = bpy.data.objects['Orbiter_Bus']
cam = bpy.data.objects['Cinematic_Hero_Camera']

# Animate Spacecraft Rotation
bus.animation_data_clear()
bus.rotation_euler = (math.radians(-18), math.radians(22), math.radians(-35))
bus.keyframe_insert(data_path="rotation_euler", frame=1)
bus.rotation_euler = (math.radians(-15), math.radians(35), math.radians(-25))
bus.keyframe_insert(data_path="rotation_euler", frame=60)

# Animate Camera Orbit
cam.animation_data_clear()
# Frame 1: Low 3/4 angle
cam.location = (-3.8, -7.5, 2.2)
cam.rotation_euler = (bus.location - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.keyframe_insert(data_path="location", frame=1)
cam.keyframe_insert(data_path="rotation_euler", frame=1)

# Frame 60: Smooth cinematic push-in & Dutch roll looking toward Mars horizon
cam.location = (-2.1, -4.8, 1.2)
cam.rotation_euler = (bus.location - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.keyframe_insert(data_path="location", frame=60)
cam.keyframe_insert(data_path="rotation_euler", frame=60)

# Output direct H.264 MP4 video
scene.render.image_settings.file_format = 'FFMPEG'
scene.render.ffmpeg.format = 'MPEG4'
scene.render.ffmpeg.codec = 'H264'
scene.render.ffmpeg.constant_rate_factor = 'HIGH'
scene.render.ffmpeg.ffmpeg_preset = 'REALTIME'
output_video = "C:/Users/DELL/Downloads/youtubeautomation/out/mars_3d_shot1.mp4"
scene.render.filepath = output_video

print("🎬 Rendering 60-frame cinematic 3D animation in Blender Cycles...")
bpy.ops.render.render(animation=True)
print(f"✅ Render finished: {output_video}")
"""

def main():
    print("🚀 Connecting to live Blender on 127.0.0.1:9876...")
    client = BlenderClient()
    res = client.execute_code(BLENDER_CODE, timeout=300.0)
    print("Blender response:", res)

if __name__ == "__main__":
    main()
