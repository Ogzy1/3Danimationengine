import json
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent

# 1. Characters for the 1932 Australian Emu War
characters = [
    {
        "id": "major",
        "name": "Major G.P.W. Meredith",
        "archetype": "stikman_hybrid",
        "headwear": "miner_slouch", # Australian military slouch hat
        "outfit": "plaid_miner",    # Khaki officer uniform
        "heldProp": "none",
        "colors": {
            "skin": "#FFFFFF",
            "shirt": "#854D0E",     # Military Khaki Brown
            "pants": "#3F2C1D"      # Officer trousers
        },
        "initialPosition": [0.0, 0.0, 1.0],
        "initialRotationY": 0.1
    },
    {
        "id": "corporal",
        "name": "Corporal S. McMurray",
        "archetype": "stikman_hybrid",
        "headwear": "beanie",       # Military soldier beret/cap
        "outfit": "teal_henley",    # Soldier field tunic
        "heldProp": "musket",       # Lewis machine gun / rifle
        "colors": {
            "skin": "#FFFFFF",
            "shirt": "#3F6212",     # Olive drab green
            "pants": "#1C1917"
        },
        "initialPosition": [1.1, 0.0, 1.2],
        "initialRotationY": -0.2
    }
]

# 2. 8 Canonical Narrative Scenes
scenes = [
    {
        "id": "scene_1_hook",
        "title": "1932: War Declared",
        "startTime": 0.05,
        "endTime": 7.5,
        "spokenLine": "Attention! We have strict military orders to eliminate the emus!",
        "narrationLine": "In 1932, the Australian Army declared war on 20,000 giant birds armed with heavy machine guns... and lost.",
        "theme": "outback_military_camp",
        "sfx": "MARCH!",
        "sfx_loc": "bottom_left",
        "camera": {
            "startTime": 0.05,
            "endTime": 7.5,
            "shotType": "ESTABLISHING_WIDE",
            "startPos": [1.4, 1.85, 4.4],
            "endPos": [1.0, 1.75, 4.0],
            "lookAtTarget": [0.3, 1.15, 0.6],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "major",
                "action": "talk",
                "startTime": 0.05,
                "endTime": 7.5,
                "emotion": "confident",
                "speed": 0.8,
                "startPos": [-0.2, 0.0, 0.8],
                "targetPos": [-0.2, 0.0, 0.8]
            },
            {
                "actorId": "corporal",
                "action": "carry_shoulder",
                "equippedItem": "musket",
                "startTime": 0.05,
                "endTime": 7.5,
                "emotion": "neutral",
                "speed": 0.5,
                "startPos": [1.1, 0.0, 1.1],
                "targetPos": [1.1, 0.0, 1.1]
            }
        ]
    },
    {
        "id": "scene_2_scouting",
        "title": "The 20,000 Invaders",
        "startTime": 7.5,
        "endTime": 15.0,
        "spokenLine": "By Jove, look through the glasses! The entire horizon is black with feathers!",
        "narrationLine": "Over 20,000 hungry emus had invaded Western Australian wheat fields, trampling crops and smashing fences.",
        "theme": "western_australian_outback",
        "sfx": "GASP!",
        "sfx_loc": "top_right",
        "camera": {
            "startTime": 7.5,
            "endTime": 15.0,
            "shotType": "MEDIUM_TWO_SHOT",
            "startPos": [0.2, 1.7, 3.8],
            "endPos": [0.0, 1.65, 3.4],
            "lookAtTarget": [0.2, 1.15, 0.5],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "major",
                "action": "reach_inspect",
                "equippedItem": "magnifying_glass", # used as binoculars
                "startTime": 7.5,
                "endTime": 15.0,
                "emotion": "shocked",
                "speed": 0.8,
                "startPos": [-0.2, 0.0, 0.7],
                "targetPos": [-0.2, 0.0, 0.7]
            },
            {
                "actorId": "corporal",
                "action": "stand",
                "equippedItem": "musket",
                "startTime": 7.5,
                "endTime": 15.0,
                "emotion": "suspicious",
                "speed": 0.5,
                "startPos": [1.0, 0.0, 0.9],
                "targetPos": [1.0, 0.0, 0.9]
            }
        ]
    },
    {
        "id": "scene_3_ambush",
        "title": "The Waterhole Ambush",
        "startTime": 15.0,
        "endTime": 22.5,
        "spokenLine": "Hold your fire, lads... wait until they're within fifty paces!",
        "narrationLine": "On November 4th, the soldiers set up an ambush near a waterhole, waiting for 1,000 emus to drink.",
        "theme": "remote_mesa_day",
        "sfx": "CLICK!",
        "sfx_loc": "top_right",
        "camera": {
            "startTime": 15.0,
            "endTime": 22.5,
            "shotType": "LOW_ANGLE_INSPECTION",
            "startPos": [0.1, 1.45, 3.6],
            "endPos": [0.0, 1.4, 3.3],
            "lookAtTarget": [0.1, 1.05, 0.8],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": -2.0,
            "shakeIntensity": 0.02
        },
        "actorEvents": [
            {
                "actorId": "major",
                "action": "crouch",
                "startTime": 15.0,
                "endTime": 22.5,
                "emotion": "cautious",
                "speed": 0.5,
                "startPos": [-0.5, 0.0, 0.9],
                "targetPos": [-0.5, 0.0, 0.9]
            },
            {
                "actorId": "corporal",
                "action": "aim_two_handed",
                "equippedItem": "musket",
                "startTime": 15.0,
                "endTime": 22.5,
                "emotion": "suspicious",
                "speed": 0.8,
                "startPos": [0.4, 0.0, 0.9],
                "targetPos": [0.4, 0.0, 0.9]
            }
        ]
    },
    {
        "id": "scene_4_gun_jam",
        "title": "Point-Blank Blast",
        "startTime": 22.5,
        "endTime": 30.0,
        "spokenLine": "The gun jammed! The birds are scattering in guerrilla squads!",
        "narrationLine": "They opened fire at point-blank range! But after a quick burst, the gun jammed, and the birds scattered at 30 miles per hour.",
        "theme": "wyoming_night_mesa", # Dramatic high contrast smoke/fire atmosphere
        "sfx": "RAT-A-TAT!",
        "sfx_loc": "top_right",
        "camera": {
            "startTime": 22.5,
            "endTime": 30.0,
            "shotType": "DUTCH_TILT_TENSION",
            "startPos": [0.35, 1.6, 3.8],
            "endPos": [0.25, 1.55, 3.5],
            "lookAtTarget": [0.2, 1.25, 0.9],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": 4.5,
            "shakeIntensity": 0.06
        },
        "actorEvents": [
            {
                "actorId": "corporal",
                "action": "fire_shotgun",
                "equippedItem": "musket",
                "startTime": 22.5,
                "endTime": 30.0,
                "emotion": "shocked",
                "speed": 1.2,
                "startPos": [-0.3, 0.0, 0.9],
                "targetPos": [-0.3, 0.0, 0.9]
            },
            {
                "actorId": "major",
                "action": "panic_flail",
                "startTime": 22.5,
                "endTime": 30.0,
                "emotion": "frightened",
                "speed": 0.8,
                "startPos": [1.1, 0.0, 1.3],
                "targetPos": [1.1, 0.0, 1.3]
            }
        ]
    },
    {
        "id": "scene_5_truck_chase",
        "title": "The Truck Chase",
        "startTime": 30.0,
        "endTime": 37.5,
        "spokenLine": "Step on the gas! We'll chase them down across the desert!",
        "narrationLine": "Desperate for victory, Major Meredith mounted a heavy machine gun onto a speeding military truck to chase them across the desert.",
        "theme": "remote_mesa_day",
        "sfx": "VROOOM!",
        "sfx_loc": "top_left",
        "camera": {
            "startTime": 30.0,
            "endTime": 37.5,
            "shotType": "HERO_PUSH_IN",
            "startPos": [0.2, 1.65, 3.8],
            "endPos": [0.1, 1.55, 3.4],
            "lookAtTarget": [0.1, 1.15, 0.7],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.03
        },
        "actorEvents": [
            {
                "actorId": "corporal",
                "action": "aim_two_handed",
                "equippedItem": "musket",
                "startTime": 30.0,
                "endTime": 37.5,
                "emotion": "excited",
                "speed": 1.0,
                "startPos": [0.2, 0.0, 0.8],
                "targetPos": [0.2, 0.0, 0.8]
            },
            {
                "actorId": "major",
                "action": "stand",
                "startTime": 30.0,
                "endTime": 37.5,
                "emotion": "confident",
                "speed": 0.8,
                "startPos": [-0.8, 0.0, 1.0],
                "targetPos": [-0.8, 0.0, 1.0]
            }
        ]
    },
    {
        "id": "scene_6_crash",
        "title": "The Fence Crash",
        "startTime": 37.5,
        "endTime": 45.0,
        "spokenLine": "Hold on! The steering broke! We're crashing through the wire!",
        "narrationLine": "The truck hit a fence at 40 miles an hour and crashed! The gunner couldn't aim because of the bumps, and not a single bird was hit.",
        "theme": "fence_crash_outback",
        "sfx": "CRASH!",
        "sfx_loc": "top_right",
        "camera": {
            "startTime": 37.5,
            "endTime": 45.0,
            "shotType": "DUTCH_TILT_TENSION",
            "startPos": [0.15, 1.6, 3.6],
            "endPos": [0.05, 1.5, 3.3],
            "lookAtTarget": [0.0, 0.95, 0.7],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": -4.0,
            "shakeIntensity": 0.06
        },
        "actorEvents": [
            {
                "actorId": "corporal",
                "action": "panic_flail",
                "startTime": 37.5,
                "endTime": 45.0,
                "emotion": "shocked",
                "speed": 1.2,
                "startPos": [0.3, 0.0, 0.8],
                "targetPos": [0.3, 0.0, 0.8]
            },
            {
                "actorId": "major",
                "action": "shock",
                "startTime": 37.5,
                "endTime": 45.0,
                "emotion": "frightened",
                "speed": 1.0,
                "startPos": [-0.7, 0.0, 1.1],
                "targetPos": [-0.7, 0.0, 1.1]
            }
        ]
    },
    {
        "id": "scene_7_surrender",
        "title": "Parliamentary Surrender",
        "startTime": 45.0,
        "endTime": 53.0,
        "spokenLine": "'If we had a military division with the stamina of these birds, it would face any army in the world.'",
        "narrationLine": "After firing nearly 10,000 bullets, Major Meredith wrote his official surrender report to Parliament: 'The birds have guerrilla command.'",
        "theme": "military_headquarters_office",
        "sfx": "SIGNED!",
        "sfx_loc": "bottom_right",
        "camera": {
            "startTime": 45.0,
            "endTime": 53.0,
            "shotType": "OVER_DESK_REACTION",
            "startPos": [0.1, 1.55, 3.5],
            "endPos": [0.0, 1.5, 3.2],
            "lookAtTarget": [0.0, 1.05, 0.6],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "major",
                "action": "interact_surface", # writing report at desk
                "startTime": 45.0,
                "endTime": 53.0,
                "emotion": "exhausted",
                "speed": 0.8,
                "startPos": [0.0, 0.0, 0.3],
                "targetPos": [0.0, 0.0, 0.3]
            },
            {
                "actorId": "corporal",
                "action": "stand",
                "startTime": 45.0,
                "endTime": 53.0,
                "emotion": "neutral",
                "speed": 0.5,
                "startPos": [1.2, 0.0, 0.9],
                "targetPos": [1.2, 0.0, 0.9]
            }
        ]
    },
    {
        "id": "scene_8_legend",
        "title": "The Emu Victory",
        "startTime": 53.0,
        "endTime": 60.88,
        "spokenLine": "The greatest military blunder in bird warfare history!",
        "narrationLine": "Today, that wild outback still belongs to the birds. Final score: Emus: 1. Australian Army: 0.",
        "theme": "outback_legend_vista",
        "environment": {
            "setting": "exterior",
            "features": {
                "hasSignpost": {"text": "WESTERN AUSTRALIA"},
                "hasMesas": True,
                "hasCacti": True
            }
        },
        "sfx": "LEGEND",
        "sfx_loc": "bottom_right",
        "camera": {
            "startTime": 53.0,
            "endTime": 60.88,
            "shotType": "ESTABLISHING_WIDE",
            "startPos": [1.8, 2.1, 5.2],
            "endPos": [1.5, 2.0, 4.8],
            "lookAtTarget": [0.3, 1.35, 0.8],
            "fovStart": 48,
            "fovEnd": 46,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "major",
                "action": "stand",
                "startTime": 53.0,
                "endTime": 60.88,
                "emotion": "confident",
                "speed": 0.6,
                "startPos": [-0.2, 0.0, 0.9],
                "targetPos": [-0.2, 0.0, 0.9]
            },
            {
                "actorId": "corporal",
                "action": "celebrate", # waving to the birds
                "startTime": 53.0,
                "endTime": 60.88,
                "emotion": "excited",
                "speed": 0.8,
                "startPos": [-1.1, 0.0, 1.3],
                "targetPos": [-1.1, 0.0, 1.3]
            }
        ]
    }
]

# Write active_props.json and active_screenplay.json
project = {
    "id": "emu_war_1932",
    "title": "The 1932 Great Australian Emu War #Shorts",
    "fps": 30,
    "totalDurationSeconds": 60.88,
    "characters": characters,
    "scenes": scenes,
    "hideKaraoke": True
}

data = { "project": project }

with open(WORKSPACE / "out" / "active_props.json", "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)

with open(WORKSPACE / "out" / "active_screenplay.json", "w", encoding="utf-8") as f:
    json.dump({
        "title": "The 1932 Great Australian Emu War",
        "scenes": scenes
    }, f, indent=2)

print("🎉 Successfully generated brand new story: 'The 1932 Great Australian Emu War'!")
