import json
import os

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
words_path = os.path.join(HERE, "out", "current_words.json")

with open(words_path, "r", encoding="utf-8") as f:
    words = json.load(f)

# Use forward slash paths for Remotion
shots_dir = os.path.join(HERE, "out", "blender_shots").replace("\\", "/")

cinematic_props = {
    "durationInFrames": 1604,
    "fps": 30,
    "shots": [
        {
            "image": "blender_shots/shot_1_approach.png",
            "start_frame": 0,
            "end_frame": 270,
            "motion": "push_in"
        },
        {
            "image": "blender_shots/shot_2_dish_telemetry.png",
            "start_frame": 270,
            "end_frame": 540,
            "motion": "pull_out"
        },
        {
            "image": "blender_shots/shot_3_engine_thrusters.png",
            "start_frame": 540,
            "end_frame": 810,
            "motion": "pan_up"
        },
        {
            "image": "blender_shots/shot_4_descent.png",
            "start_frame": 810,
            "end_frame": 1080,
            "motion": "push_in"
        },
        {
            "image": "blender_shots/shot_5_plasma_burn.png",
            "start_frame": 1080,
            "end_frame": 1350,
            "motion": "pull_out"
        },
        {
            "image": "blender_shots/shot_6_aftermath.png",
            "start_frame": 1350,
            "end_frame": 1604,
            "motion": "push_in"
        }
    ],
    "words": words
}

out_props = os.path.join(HERE, "out", "cinematic_props.json")
with open(out_props, "w", encoding="utf-8") as f:
    json.dump(cinematic_props, f, indent=2)

print(f"✅ Generated cinematic props with {len(cinematic_props['shots'])} shots and {len(words)} words: {out_props}")
