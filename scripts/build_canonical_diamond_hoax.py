import json
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent

# Load existing props to keep wordTimeline and audioTrack
with open(WORKSPACE / "out" / "active_props.json", "r", encoding="utf-8") as f:
    data = json.load(f)

project = data["project"]

# 8 Canonical Narrative Scenes (100% matched to dynamic_voice.wav & reference comic strip)
canonical_scenes = [
    {
        "id": "scene_1_bank",
        "title": "1872: San Francisco Bank",
        "startTime": 0.05,
        "endTime": 11.0,
        "spokenLine": "In 1872, two scruffy miners walked into the Bank of California with a mysterious canvas sack of raw diamonds.",
        "narrationLine": "In 1872, two scruffy miners walked into the Bank of California with a mysterious canvas sack of raw diamonds.",
        "theme": "victorian_bank",
        "camera": {
            "startTime": 0.05,
            "endTime": 11.0,
            "shotType": "ESTABLISHING_WIDE",
            "startPos": [1.4, 1.85, 4.4],
            "endPos": [0.9, 1.75, 4.0],
            "lookAtTarget": [0.2, 1.15, 0.4],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "deposit_counter",
                "startTime": 0.05,
                "endTime": 11.0,
                "emotion": "suspicious",
                "speed": 1.0,
                "startPos": [0.25, 0.0, 0.35],
                "targetPos": [0.25, 0.0, 0.35]
            },
            {
                "actorId": "partner",
                "action": "stand",
                "startTime": 0.05,
                "endTime": 11.0,
                "emotion": "neutral",
                "speed": 0.5,
                "startPos": [1.35, 0.0, 0.8],
                "targetPos": [1.35, 0.0, 0.8]
            }
        ]
    },
    {
        "id": "scene_2_london",
        "title": "London Gem Exchange",
        "startTime": 11.0,
        "endTime": 16.5,
        "spokenLine": "Secretly, they had bought $20,000 of cheap London industrial diamond scraps and real gold dust.",
        "narrationLine": "Secretly, they had bought $20,000 of cheap London industrial diamond scraps and real gold dust.",
        "theme": "london_gem_exchange",
        "camera": {
            "startTime": 11.0,
            "endTime": 16.5,
            "shotType": "MEDIUM_TWO_SHOT",
            "startPos": [0.2, 1.75, 3.8],
            "endPos": [0.0, 1.7, 3.5],
            "lookAtTarget": [0.1, 1.1, 0.4],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "talk",
                "startTime": 11.0,
                "endTime": 16.5,
                "emotion": "confident",
                "speed": 0.8,
                "startPos": [0.35, 0.0, 0.35],
                "targetPos": [0.35, 0.0, 0.35]
            },
            {
                "actorId": "partner",
                "action": "hold_sack",
                "startTime": 11.0,
                "endTime": 16.5,
                "emotion": "excited",
                "speed": 0.5,
                "startPos": [-0.65, 0.0, 0.45],
                "targetPos": [-0.65, 0.0, 0.45]
            }
        ]
    },
    {
        "id": "scene_3_night_mesa",
        "title": "Wyoming Mesa - Midnight",
        "startTime": 16.5,
        "endTime": 22.5,
        "spokenLine": "In the dead of night, they loaded old shotguns and blasted the gems straight into Wyoming sandstone crevices.",
        "narrationLine": "In the dead of night, they loaded old shotguns and blasted the gems straight into Wyoming sandstone crevices.",
        "theme": "wyoming_night_mesa",
        "camera": {
            "startTime": 16.5,
            "endTime": 22.5,
            "shotType": "DUTCH_TILT_TENSION",
            "startPos": [0.3, 1.65, 4.2],
            "endPos": [0.2, 1.6, 3.9],
            "lookAtTarget": [0.2, 1.25, 1.0],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": -3.5,
            "shakeIntensity": 0.05
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "fire_shotgun",
                "startTime": 16.5,
                "endTime": 22.5,
                "emotion": "shocked",
                "speed": 1.2,
                "startPos": [-0.4, 0.0, 0.9],
                "targetPos": [-0.4, 0.0, 0.9]
            },
            {
                "actorId": "partner",
                "action": "lantern_watch",
                "startTime": 16.5,
                "endTime": 22.5,
                "emotion": "suspicious",
                "speed": 0.5,
                "startPos": [1.2, 0.0, 1.3],
                "targetPos": [1.2, 0.0, 1.3]
            }
        ]
    },
    {
        "id": "scene_4_remote_mesa",
        "title": "The Remote Mesa",
        "startTime": 22.5,
        "endTime": 28.5,
        "spokenLine": "When tycoons and jewelers inspected the remote mesa, they saw sparkling gemstones embedded deep in solid rock.",
        "narrationLine": "When tycoons and jewelers inspected the remote mesa, they saw sparkling gemstones embedded deep in solid rock.",
        "theme": "remote_mesa_day",
        "camera": {
            "startTime": 22.5,
            "endTime": 28.5,
            "shotType": "LOW_ANGLE_INSPECTION",
            "startPos": [0.1, 1.5, 3.8],
            "endPos": [0.0, 1.45, 3.5],
            "lookAtTarget": [0.0, 0.95, 0.8],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.02
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "inspect",
                "startTime": 22.5,
                "endTime": 28.5,
                "emotion": "excited",
                "speed": 0.8,
                "startPos": [-0.4, 0.0, 0.8],
                "targetPos": [-0.4, 0.0, 0.8]
            },
            {
                "actorId": "partner",
                "action": "inspect",
                "startTime": 22.5,
                "endTime": 28.5,
                "emotion": "confident",
                "speed": 0.5,
                "startPos": [0.75, 0.0, 1.1],
                "targetPos": [0.75, 0.0, 1.1]
            }
        ]
    },
    {
        "id": "scene_5_tiffany",
        "title": "Tiffany & Co., New York",
        "startTime": 28.5,
        "endTime": 36.0,
        "spokenLine": "Even Charles Tiffany, founder of Tiffany and Company, certified the field as a genuine billion-dollar bonanza.",
        "narrationLine": "Even Charles Tiffany, founder of Tiffany and Company, certified the field as a genuine billion-dollar bonanza.",
        "theme": "tiffany_office",
        "camera": {
            "startTime": 28.5,
            "endTime": 36.0,
            "shotType": "OVER_DESK_REACTION",
            "startPos": [0.15, 1.6, 3.6],
            "endPos": [0.05, 1.55, 3.3],
            "lookAtTarget": [0.05, 1.1, 0.6],
            "fovStart": 44,
            "fovEnd": 42,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "stamp_certificate",
                "startTime": 28.5,
                "endTime": 36.0,
                "emotion": "confident",
                "speed": 0.8,
                "startPos": [0.0, 0.0, 0.3],
                "targetPos": [0.0, 0.0, 0.3]
            },
            {
                "actorId": "partner",
                "action": "stand",
                "startTime": 28.5,
                "endTime": 36.0,
                "emotion": "excited",
                "speed": 0.5,
                "startPos": [1.3, 0.0, 0.9],
                "targetPos": [1.3, 0.0, 0.9]
            }
        ]
    },
    {
        "id": "scene_6_payout",
        "title": "The $600,000 Payout",
        "startTime": 36.0,
        "endTime": 45.0,
        "spokenLine": "Luckily for the fraudsters, greedy investors handed them over $600,000 in pure cash to buy them out.",
        "narrationLine": "Luckily for the fraudsters, greedy investors handed them over $600,000 in pure cash to buy them out.",
        "theme": "vault_payout",
        "camera": {
            "startTime": 36.0,
            "endTime": 45.0,
            "shotType": "HERO_PUSH_IN",
            "startPos": [0.25, 1.7, 4.0],
            "endPos": [0.15, 1.6, 3.6],
            "lookAtTarget": [0.1, 1.15, 1.0],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.02
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "hold_money_bags",
                "startTime": 36.0,
                "endTime": 45.0,
                "emotion": "excited",
                "speed": 1.0,
                "startPos": [0.05, 0.0, 1.0],
                "targetPos": [0.05, 0.0, 1.0]
            },
            {
                "actorId": "partner",
                "action": "celebrate",
                "startTime": 36.0,
                "endTime": 45.0,
                "emotion": "excited",
                "speed": 0.8,
                "startPos": [-1.2, 0.0, 1.5],
                "targetPos": [-1.2, 0.0, 1.5]
            }
        ]
    },
    {
        "id": "scene_7_anthill",
        "title": "The Desert Anthill",
        "startTime": 45.0,
        "endTime": 53.0,
        "spokenLine": "Unluckily for the billionaires, geologist Clarence King noticed emeralds and diamonds resting side-by-side on anthills!",
        "narrationLine": "Unluckily for the billionaires, geologist Clarence King noticed emeralds and diamonds resting side-by-side on anthills!",
        "theme": "desert_anthill",
        "camera": {
            "startTime": 45.0,
            "endTime": 53.0,
            "shotType": "GROUND_LEVEL_CLOSEUP",
            "startPos": [0.0, 1.15, 3.0],
            "endPos": [0.0, 1.05, 2.7],
            "lookAtTarget": [0.0, 0.55, 0.6],
            "fovStart": 46,
            "fovEnd": 44,
            "dutchTilt": 0.0,
            "shakeIntensity": 0.015
        },
        "actorEvents": [
            {
                "actorId": "miner",
                "action": "crouch_anthill",
                "startTime": 45.0,
                "endTime": 53.0,
                "emotion": "confident",
                "speed": 0.9,
                "startPos": [-0.35, 0.0, 0.7],
                "targetPos": [-0.35, 0.0, 0.7]
            },
            {
                "actorId": "partner",
                "action": "stand",
                "startTime": 45.0,
                "endTime": 53.0,
                "emotion": "neutral",
                "speed": 0.5,
                "startPos": [1.2, 0.0, 1.4],
                "targetPos": [1.2, 0.0, 1.4]
            }
        ]
    },
    {
        "id": "scene_8_mountain",
        "title": "Diamond Mountain",
        "startTime": 53.0,
        "endTime": 60.88,
        "spokenLine": "When greed blinds investors, a shotgun blast of cheap dust looks like heaven. Today, that mesa is still named Diamond Mountain.",
        "narrationLine": "When greed blinds investors, a shotgun blast of cheap dust looks like heaven. Today, that mesa is still named Diamond Mountain.",
        "theme": "diamond_mountain_vista",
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
                "actorId": "miner",
                "action": "stand",
                "startTime": 53.0,
                "endTime": 60.88,
                "emotion": "confident",
                "speed": 0.6,
                "startPos": [-0.2, 0.0, 0.9],
                "targetPos": [-0.2, 0.0, 0.9]
            },
            {
                "actorId": "partner",
                "action": "sit",
                "startTime": 53.0,
                "endTime": 60.88,
                "emotion": "neutral",
                "speed": 0.5,
                "startPos": [-1.2, 0.0, 1.4],
                "targetPos": [-1.2, 0.0, 1.4]
            }
        ]
    }
]

project["scenes"] = canonical_scenes
project["hideKaraoke"] = True

# Write back to active_props.json and active_project.json
with open(WORKSPACE / "out" / "active_props.json", "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)

with open(WORKSPACE / "src" / "engine" / "active_project.json", "w", encoding="utf-8") as f:
    json.dump(project, f, indent=2)

print("✅ Successfully synchronized 8 canonical narrative scenes into active_props.json and active_project.json!")
