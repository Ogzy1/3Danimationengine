#!/usr/bin/env python3
"""
BlunderLab Studios: End-to-End 100% Dynamic Generative AI Film Pipeline
Orchestration:
1. Gemini Virtual Director & Screenwriter (zero hardcoded story queues)
2. DynamicVoiceEngine (sample-accurate PCM alignment & brisk ~210 WPM narration)
3. FDL Compiler (builds continuous scenes, setPieces, worldSigns, sceneEffects, camera keyframes)
4. Procedural Foley SFX + Adaptive Musical Underscore + -14 LUFS Broadcast Mastering
5. Remotion 3D Rasterization & Synced MP4 Muxing
"""

import argparse
import asyncio
import json
import math
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional

WORKSPACE = Path(__file__).resolve().parent.parent
if str(WORKSPACE) not in sys.path:
    sys.path.insert(0, str(WORKSPACE))

def _map_structure_specs(raw_list: Optional[List[Dict]]) -> List[Dict]:
    mapped = []
    for sp in raw_list or []:
        if not isinstance(sp, dict) or not sp.get("kind"):
            continue
        prims = []
        for pr in sp.get("primitives") or []:
            if isinstance(pr, dict) and pr.get("shape"):
                prims.append({
                    k: v
                    for k, v in {
                        "shape": pr.get("shape", "box"),
                        "profile": pr.get("profile"),
                        "position": pr.get("position", [0, 0.5, 0]),
                        "rotation": pr.get("rotation"),
                        "scale": pr.get("scale", [1, 1, 1]),
                        "color": pr.get("color"),
                        "materialStyle": pr.get("materialStyle", pr.get("material_style")),
                        "animate": pr.get("animate", "none"),
                        "motion": {
                            "startFraction": pr["motion"].get("start_fraction", pr["motion"].get("startFraction", 0)),
                            "endFraction": pr["motion"].get("end_fraction", pr["motion"].get("endFraction", 1)),
                            "offset": pr["motion"]["offset"],
                        } if (pr.get("motion") or {}).get("offset") is not None else None,
                        "oscillation": {
                            "startFraction": pr["oscillation"].get("start_fraction", pr["oscillation"].get("startFraction", 0)),
                            "endFraction": pr["oscillation"].get("end_fraction", pr["oscillation"].get("endFraction", 1)),
                            "rotation": pr["oscillation"]["rotation"],
                            "cycles": pr["oscillation"].get("cycles", 2),
                        } if (pr.get("oscillation") or {}).get("rotation") is not None else None,
                    }.items()
                    if v is not None
                })

        obj = {
            k: v
            for k, v in {
                "id": sp.get("id"),
                "kind": sp.get("kind"),
                "label": sp.get("label"),
                "position": sp.get("position", [0, 0, -5.5]),
                "scale": sp.get("scale"),
                "rotationY": sp.get("rotationY", sp.get("rotation_y")),
                "color": sp.get("color"),
                "accentColor": sp.get("accentColor", sp.get("accent_color")),
                "materialStyle": sp.get("materialStyle", sp.get("material_style")),
                "state": sp.get("state", "intact"),
                "stateProgress": sp.get("stateProgress", sp.get("state_progress")),
                "primitives": prims if prims else None,
            }.items()
            if v is not None
        }
        mapped.append(obj)
    return mapped


def _map_sign_specs(raw_list: Optional[List[Dict]]) -> List[Dict]:
    mapped = []
    for ws in raw_list or []:
        if not isinstance(ws, dict) or not ws.get("text"):
            continue
        raw_pos = list(ws.get("position") or [0.0, 2.55, -2.8])
        # Clamp world signs inside safe 9:16 portrait frustum bounds so signs never clip off top/side edges
        safe_pos = [
            round(max(-0.58, min(0.58, float(raw_pos[0]))), 2),
            round(max(2.25, min(2.85, float(raw_pos[1]))), 2),
            round(max(-4.0, min(-2.35, float(raw_pos[2]))), 2),
        ]
        mapped.append({
            k: v
            for k, v in {
                "text": ws.get("text"),
                "subtext": ws.get("subtext"),
                "style": ws.get("style", "wooden_board"),
                "position": safe_pos,
                "rotationY": ws.get("rotationY", ws.get("rotation_y", 0.0)),
                "scale": min(0.84, float(ws.get("scale", 0.78))),
                "value": ws.get("value"),
                "dangerThreshold": ws.get("dangerThreshold", ws.get("danger_threshold", 0.72)),
            }.items()
            if v is not None
        })
    return mapped


def _map_effect_specs(raw_list: Optional[List[Dict]]) -> List[Dict]:
    mapped = []
    for ef in raw_list or []:
        if not isinstance(ef, dict) or not ef.get("kind"):
            continue
        mapped.append({
            k: v
            for k, v in {
                "kind": ef.get("kind"),
                "color": ef.get("color"),
                "secondaryColor": ef.get("secondaryColor", ef.get("secondary_color")),
                "origin": ef.get("origin"),
                "direction": ef.get("direction"),
                "scale": ef.get("scale", 1.0),
                "startFraction": ef.get("startFraction", ef.get("start_fraction", 0.1)),
                "endFraction": ef.get("endFraction", ef.get("end_fraction", 1.0)),
                "holdEnd": ef.get("hold_end", ef.get("holdEnd")),
                "intensity": ef.get("intensity", 1.0),
            }.items()
            if v is not None
        })
    return mapped


def _blocking_fields(source: Dict) -> Dict:
    fields = [("start_pos", "startPos"), ("target_pos", "targetPos"), ("look_at_pos", "lookAtPos"),
              ("look_at_target_id", "lookAtTargetId"), ("equipped_item", "equippedItem"),
              ("left_equipped_item", "leftEquippedItem"), ("contact_word", "contactWord"), ("speed", "speed"), ("pose", "pose")]
    return {field: value for key, field in fields if (value := source.get(key, source.get(field))) is not None}


def align_scenes_with_words(
    scenes: list,
    words: list,
    total_audio_dur: float,
    story_data: dict = None,
    audio_meta: dict = None,
) -> list:
    """
    Strictly contiguous scene alignment using exact PCM beatTimings from DynamicVoiceEngine,
    preserving every FDL v3 parametric field (setPieces, worldSigns, sceneEffects, camera keyframes).
    """
    if not scenes:
        return []

    n = len(scenes)
    beat_timings = (audio_meta or {}).get("beatTimings") or []
    use_exact_beats = len(beat_timings) == n

    if not use_exact_beats:
        word_counts = [max(4, len(str(sc.get("spoken_line") or sc.get("spokenLine") or sc.get("narrationLine") or "").split())) for sc in scenes]
        total_wc = max(1, sum(word_counts))
        cursor = 0.0
        beat_timings = []
        for idx, wc in enumerate(word_counts):
            dur = total_audio_dur * (wc / total_wc)
            end_t = total_audio_dur if idx == n - 1 else round(cursor + dur, 3)
            beat_timings.append({"startTime": round(cursor, 3), "endTime": end_t})
            cursor = end_t

    aligned = []
    root_env = (story_data or {}).get("environment") or {}

    for idx, sc in enumerate(scenes):
        start_t = float(beat_timings[idx]["startTime"])
        end_t = float(beat_timings[idx]["endTime"])
        if idx == 0:
            start_t = 0.0
        else:
            start_t = float(aligned[-1]["endTime"])
        if idx == n - 1:
            end_t = round(total_audio_dur, 3)
        elif end_t <= start_t:
            end_t = round(min(total_audio_dur, start_t + 0.5), 3)

        cam = sc.get("camera") or {}
        raw_keyframes = []
        for kf in cam.get("keyframes") or []:
            raw_keyframes.append({
                k: v
                for k, v in {
                    "t": float(kf.get("t", 0.0)),
                    "pos": kf.get("pos", cam.get("start_pos", [0, 2, 5])),
                    "lookAt": kf.get("lookAt", kf.get("look_at")),
                    "fov": max(30, min(62, float(kf["fov"]))) if kf.get("fov") is not None else None,
                    "dutchTilt": kf.get("dutchTilt", kf.get("dutch_tilt")),
                }.items()
                if v is not None
            })

        fov_s = max(30.0, min(62.0, float(cam.get("fov_start", cam.get("fovStart", 48)))))
        fov_e = max(30.0, min(62.0, float(cam.get("fov_end", cam.get("fovEnd", 42)))))

        fdl_cam = {
            "startTime": start_t,
            "endTime": end_t,
            "shotType": cam.get("shot_type", cam.get("shotType", "ESTABLISHING_WIDE")),
            **({"framing": "authored"} if cam.get("framing") == "authored" else {}),
            "startPos": cam.get("start_pos", cam.get("startPos", [-2.4, 2.2, 5.4])),
            "endPos": cam.get("end_pos", cam.get("endPos", [1.4, 1.9, 4.2])),
            "lookAtTarget": cam.get("look_at", cam.get("lookAtTarget", "lead")),
            "fovStart": fov_s,
            "fovEnd": fov_e,
            "dutchTilt": float(cam.get("dutch_tilt", cam.get("dutchTilt", 0.0))),
            "shakeIntensity": float(cam.get("shake_intensity", cam.get("shakeIntensity", 0))),
            "ease": cam.get("ease", "snap_settle"),
        }
        if raw_keyframes:
            fdl_cam["keyframes"] = raw_keyframes

        actor_events = []
        # A previously compiled FDL can be re-aligned to a new voice track without losing its entrances.
        old_start, old_end = sc.get("startTime", start_t), sc.get("endTime", end_t)
        old_span = old_end - old_start
        for ae in sc.get("actor_events") or sc.get("actorEvents") or []:
            aid = ae.get("actor_id", ae.get("actorId", "lead"))
            # Event windows are fractions of the aligned voice scene; child beats are fractions of their event.
            span = end_t - start_t
            def event_time(edge, default):
                fraction = ae.get(f"{edge}_fraction", ae.get(f"{edge}Fraction"))
                if fraction is None and old_span > 0 and f"{edge}Time" in ae:
                    fraction = (ae[f"{edge}Time"] - old_start) / old_span
                return start_t + span * float(fraction if fraction is not None else default)
            beats = []
            for beat in ae.get("action_beats") or ae.get("actionBeats") or []:
                beats.append({
                    "start": float(beat.get("start", 0.0)),
                    "end": float(beat.get("end", 1.0)),
                    "action": beat.get("action", ae.get("action", "idle")),
                    "actionDetail": beat.get("action_detail", beat.get("actionDetail", "")),
                    "emotion": beat.get("emotion", ae.get("emotion", "neutral")),
                    **_blocking_fields(beat),
                })

            ev = {
                "actorId": aid,
                "action": ae.get("action", "idle"),
                "actionDetail": ae.get("action_detail", ae.get("actionDetail", "")),
                "startTime": event_time("start", 0),
                "endTime": event_time("end", 1),
                "emotion": ae.get("emotion", "neutral"),
                **_blocking_fields(ae),
            }
            if beats:
                ev["actionBeats"] = beats
            actor_events.append(ev)

        sc_env = sc.get("environment") or {}
        biome = sc_env.get("biome", sc.get("biome", root_env.get("biome", "urban_street")))
        time_of_day = sc_env.get("time_of_day", sc_env.get("timeOfDay", sc.get("timeOfDay", root_env.get("time_of_day", "day"))))
        weather = sc_env.get("weather", sc.get("weather", root_env.get("weather", "none")))
        theme = sc_env.get("theme", sc.get("theme", biome))

        mapped_env = {
            k: v
            for k, v in {
                "setting": sc_env.get("setting", root_env.get("setting", "exterior")),
                "biome": biome,
                "timeOfDay": time_of_day,
                "weather": weather,
                "theme": theme,
                "skyColor": sc_env.get("sky_color", sc_env.get("skyColor")),
                "horizonColor": sc_env.get("horizon_color", sc_env.get("horizonColor")),
                "groundColor": sc_env.get("ground_color", sc_env.get("groundColor")),
                "wallColor": sc_env.get("wall_color", sc_env.get("wallColor")),
                "lighting": sc_env.get("lighting"),
                "features": sc_env.get("features"),
            }.items()
            if v is not None
        }

        tr = sc.get("transition") or {}
        sd = sc.get("sound_design") or sc.get("soundDesign") or {}
        line = sc.get("spoken_line") or sc.get("spokenLine") or sc.get("narrationLine") or ""

        scene_obj = {
            "id": sc.get("id", f"scene_{idx + 1}"),
            "title": sc.get("title", f"Scene {idx + 1}"),
            "startTime": start_t,
            "endTime": end_t,
            "narrationLine": line,
            "spokenLine": line,
            "speakerId": sc.get("speaker_id", sc.get("speakerId", "narrator")),
            "visualAction": sc.get("visual_action", sc.get("visualAction", "")),
            "heroProps": sc.get("hero_props", sc.get("heroProps", [])),
            "theme": theme,
            "biome": biome,
            "timeOfDay": time_of_day,
            "weather": weather,
            "environment": mapped_env,
            "setPieces": _map_structure_specs(sc.get("set_pieces", sc.get("setPieces"))),
            "worldSigns": _map_sign_specs(sc.get("world_signs", sc.get("worldSigns"))),
            "sceneEffects": _map_effect_specs(sc.get("scene_effects", sc.get("sceneEffects"))),
            "transition": {
                "type": tr.get("type", "whip_pan" if idx > 0 else "cut"),
                "durationSeconds": float(tr.get("duration_seconds", tr.get("durationSeconds", 0.25))),
            },
            "camera": fdl_cam,
            "actorEvents": actor_events,
            "soundDesign": {
                "foleySfx": sd.get("foley_sfx", sd.get("foleySfx", "")),
                "musicMood": sd.get("music_mood", sd.get("musicMood", "curious_mystery")),
            },
        }
        aligned.append(scene_obj)

    return aligned


def build_film_project(
    story_data: dict,
    audio_rel_path: str,
    words: list,
    audio_dur: float,
    audio_meta: dict = None,
) -> dict:
    """Compiles Gemini screenplay into a 100% parametric FDL v3 FilmProject."""
    raw_env = story_data.get("environment") or {}
    biome = raw_env.get("biome", "urban_street")
    theme = raw_env.get("theme", biome)

    environment = {
        "theme": theme,
        "biome": biome,
        "setting": raw_env.get("setting", "exterior"),
        "timeOfDay": raw_env.get("time_of_day", raw_env.get("timeOfDay", "day")),
        "weather": raw_env.get("weather", "none"),
        "skyColor": raw_env.get("sky_color", raw_env.get("skyColor", "#5B9BD5")),
        "horizonColor": raw_env.get("horizon_color", raw_env.get("horizonColor", "#D6E6F2")),
        "fogNear": float(raw_env.get("fog_near", raw_env.get("fogNear", 22))),
        "fogFar": float(raw_env.get("fog_far", raw_env.get("fogFar", 85))),
        "groundColor": raw_env.get("ground_color", raw_env.get("groundColor", "#4E4A43")),
        "wallColor": raw_env.get("wall_color", raw_env.get("wallColor", "#7C4D3B")),
        "lighting": raw_env.get(
            "lighting",
            {
                "ambientColor": "#94A3B8",
                "ambientIntensity": 0.85,
                "sunPosition": [10, 18, 12],
                "sunColor": "#FFF4DC",
                "sunIntensity": 1.08,
            },
        ),
        "setPieces": _map_structure_specs(raw_env.get("set_pieces", raw_env.get("setPieces"))),
        "worldSigns": _map_sign_specs(raw_env.get("world_signs", raw_env.get("worldSigns"))),
    }

    characters = []
    placed_init = []
    for idx, c in enumerate(story_data.get("characters", [])):
        col = c.get("colors") or {}
        skin = col.get("skin", "#F4F1EA")
        if str(skin).upper() in ("#FFFFFF", "#FFF"):
            skin = "#F4F1EA"

        pos = list(c.get("initial_position", c.get("initialPosition", [(-1.6 + idx * 1.6), 0, 0.4])))
        if "initial_position" not in c and "initialPosition" not in c:
            while any(math.hypot(pos[0] - px, pos[2] - pz) < 1.3 for px, pz in placed_init):
                pos[0] += 1.45
        placed_init.append((pos[0], pos[2]))

        characters.append({
            "id": c.get("id", f"char_{idx + 1}"),
            "name": c.get("name", f"Actor {idx + 1}"),
            "archetype": c.get("archetype", "stikman_hybrid"),
            "headwear": c.get("headwear", "none"),
            "outfit": c.get("outfit", "Victorian_vest".lower()),
            "heldProp": c.get("held_prop", c.get("heldProp", "none")),
            "colors": {
                "skin": skin,
                "shirt": col.get("shirt", "#3B82F6"),
                "pants": col.get("pants", "#1E293B"),
                "hair": col.get("hair", "#18181B"),
                "vest": col.get("vest", "#78350F"),
                "hat": col.get("hat", col.get("vest", "#3F3F46")),
                **({"scarf": col["scarf"]} if col.get("scarf") else {}),
                **({"faceTexture": col["faceTexture"]} if col.get("faceTexture") else {}),
            },
            "initialPosition": [round(float(pos[0]), 2), round(float(pos[1]), 2), round(float(pos[2]), 2)],
            "initialRotationY": c.get("initial_rotation_y", c.get("initialRotationY", 0)),
            "scale": c.get("scale", 1.0),
            "role": c.get("role", ""),
        })

    scenes = align_scenes_with_words(story_data.get("scenes", []), words, audio_dur, story_data, audio_meta)

    project = {
        "id": re.sub(r"[^a-zA-Z0-9_]", "_", story_data.get("topic", "dynamic_short")).lower()[:40],
        "title": story_data.get("title", "AI Directed Historical Short"),
        "fps": 30,
        "totalDurationSeconds": round(audio_dur, 3),
        "renderStyle": story_data.get("render_style", story_data.get("renderStyle", "smooth_cartoon")),
        "environment": environment,
        "characters": characters,
        "scenes": scenes,
        "audioTrack": audio_rel_path,
        "wordsTimeline": words,
    }
    return project


def render_movie_preview(props_file: str, frame_number: int = 45, output_png: str = "out/inspect/preview.png"):
    Path(output_png).parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "npx.cmd" if sys.platform == "win32" else "npx",
        "remotion", "still", "src/index.ts", "FilmEngine",
        output_png, f"--frame={frame_number}",
        f"--props={props_file}",
    ]
    print(f"🎬 Rendering inspection frame {frame_number} -> {output_png}...")
    subprocess.run(cmd, cwd=str(WORKSPACE), check=True)
    print(f"✅ Inspection frame saved: {output_png}")


def render_full_movie(props_file: str, output_mp4: str = "out/dynamic_60s_movie.mp4", audio_file: str = None):
    out_p = Path(output_mp4).resolve()
    out_p.parent.mkdir(parents=True, exist_ok=True)
    temp_video = str(out_p.parent / f"{out_p.stem}_muted_temp.mp4")

    cmd = [
        "npx.cmd" if sys.platform == "win32" else "npx",
        "remotion", "render", "src/index.ts", "FilmEngine",
        temp_video, "--concurrency=1", "--muted",
        f"--props={props_file}",
    ]
    print(f"🎥 Rendering broadcast-grade short (video frames) -> {temp_video}...")
    subprocess.run(cmd, cwd=str(WORKSPACE), check=True)
    print("✅ Visual frames rendered successfully!")

    resolved_audio = None
    if audio_file and Path(audio_file).exists():
        resolved_audio = Path(audio_file)
    else:
        try:
            with open(props_file, "r", encoding="utf-8") as f:
                pdata = json.load(f)
                track = pdata.get("project", {}).get("audioTrack")
                if track:
                    cand = WORKSPACE / "public" / track
                    if cand.exists():
                        resolved_audio = cand
        except Exception:
            pass
        if not resolved_audio:
            cand = WORKSPACE / "public" / "dynamic_voice.wav"
            if cand.exists():
                resolved_audio = cand

    if resolved_audio and resolved_audio.exists():
        print(f"🎵 Muxing mastered audio track ({resolved_audio.name}) -> {out_p}...")
        mux_cmd = [
            "ffmpeg", "-y",
            "-i", temp_video,
            "-i", str(resolved_audio),
            "-c:v", "copy",
            "-c:a", "aac",
            "-b:a", "192k",
            "-movflags", "+faststart",
            "-shortest",
            str(out_p),
        ]
        subprocess.run(mux_cmd, check=True)
        try:
            if Path(temp_video).exists():
                Path(temp_video).unlink(missing_ok=True)
        except Exception:
            pass
        print(f"🎉 Final broadcast movie ready with synced SFX/music/voice: {out_p}")
    else:
        print(f"⚠️ No audio track found; moving muted render to {out_p}")
        if Path(temp_video).exists():
            shutil.move(temp_video, str(out_p))

    default_outro = WORKSPACE / "assets" / "carter_outro.mp4"
    if default_outro.exists() and out_p.exists() and os.getenv("DISABLE_AUTO_OUTRO", "0") != "1":
        tmp_outro_mux = out_p.parent / f"{out_p.stem}_with_outro_tmp.mp4"
        print(f"🎬 Appending Carter outro ({default_outro.name}) -> {out_p}...")
        concat_cmd = [
            "ffmpeg", "-y",
            "-i", str(out_p),
            "-i", str(default_outro),
            "-filter_complex",
            "[0:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,setsar=1[v0];"
            "[1:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p,setsar=1[v1];"
            "[0:a]aformat=sample_rates=48000:channel_layouts=stereo[a0];"
            "[1:a]aformat=sample_rates=48000:channel_layouts=stereo[a1];"
            "[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
            str(tmp_outro_mux),
        ]
        subprocess.run(concat_cmd, check=True)
        shutil.move(str(tmp_outro_mux), str(out_p))
        print(f"✅ Outro appended cleanly to {out_p}")


def run_pipeline(
    topic: str = None,
    script_file: str = None,
    still_frame: int = None,
    render: bool = False,
    output_path: str = None,
    strict_acting: bool = False,
):
    from scripts.dynamic_voice_engine import DynamicVoiceEngine
    from scripts.sound_design_engine import master_project_audio

    out_script = WORKSPACE / "out" / "active_screenplay.json"
    out_script.parent.mkdir(parents=True, exist_ok=True)

    # 1. Obtain Screenplay dynamically from Gemini or file
    if script_file and Path(script_file).exists():
        print(f"📖 Loading screenplay from {script_file}...")
        with open(script_file, "r", encoding="utf-8") as f:
            story = json.load(f)
    else:
        from scripts.generate_topic_and_script import generate_script

        print(f"🧠 Prompting Gemini AI Director for topic: '{topic or 'Auto-Discover'}'...")
        story = generate_script(topic_prompt=topic)

    with open(out_script, "w", encoding="utf-8") as f:
        json.dump(story, f, indent=2)

    script_text = story.get("script", "")
    print(f"📝 Script: \"{script_text[:90]}...\" ({len(script_text.split())} words)")

    # 2. Sample-Accurate Neural Voice & Subtitle Synthesis
    raw_voice_wav = WORKSPACE / "out" / "master_voice_raw.wav"
    out_wav = WORKSPACE / "public" / "dynamic_voice.wav"
    out_words = WORKSPACE / "public" / "dynamic_words.json"
    out_wav.parent.mkdir(parents=True, exist_ok=True)

    print("🎙️ Synthesizing tightly synced neural voice track (DynamicVoiceEngine)...")
    audio_dur = asyncio.run(
        DynamicVoiceEngine.process_screenplay(
            str(out_script),
            str(raw_voice_wav),
            str(out_words),
        )
    )
    with open(out_words, "r", encoding="utf-8") as f:
        words = json.load(f)

    audio_meta = {}
    meta_path = raw_voice_wav.with_name("master_audio_meta.json")
    if meta_path.exists():
        with open(meta_path, "r", encoding="utf-8") as mf:
            audio_meta = json.load(mf)

    # 3. Compile FDL Project (contiguous scene boundaries matching sample-accurate voice beats)
    print("⚙️ Compiling Film Description Language (FDL v3) project...")
    fdl = build_film_project(story, "dynamic_voice.wav", words, audio_dur, audio_meta)

    props_data = {"project": fdl}
    props_path = WORKSPACE / "out" / "active_props.json"
    with open(props_path, "w", encoding="utf-8") as f:
        json.dump(props_data, f, indent=2)

    if strict_acting or render or still_frame is not None:
        check = subprocess.run(["node", "--require", "./scripts/register-motion-ts.cjs", "scripts/check-acting.cjs", str(props_path)],
                               cwd=WORKSPACE, check=strict_acting)
        if check.returncode:
            print("Acting preflight reported issues above; use --strict-acting to stop before rendering.")

    fdl_path = WORKSPACE / "src" / "engine" / "active_project.json"
    with open(fdl_path, "w", encoding="utf-8") as f:
        json.dump(fdl, f, indent=2)

    # 4. Layer Procedural Foley SFX, Adaptive Ducked Underscore Music & Master to -14 LUFS
    print("🎧 Synthesizing procedural Foley SFX & ducked underscore -> Mastering -14 LUFS...")
    master_project_audio(str(raw_voice_wav), str(props_path), str(out_wav))
    shutil.copyfile(out_wav, WORKSPACE / "out" / "master_audio_track.wav")
    shutil.copyfile(out_words, WORKSPACE / "out" / "master_words_timeline.json")

    print(
        f"🎬 Active FilmProject ready: '{fdl['title']}' "
        f"({len(fdl['scenes'])} scenes, {fdl['totalDurationSeconds']}s, "
        f"{len(words)} words @ {audio_meta.get('actualWpm', '?')} WPM)"
    )

    # 5. Render Still or Full Movie
    if still_frame is not None:
        out_img = output_path or "out/inspect/dynamic_frame_preview.png"
        render_movie_preview(str(props_path), still_frame, out_img)
    elif render:
        out_mp4 = output_path or "out/dynamic_60s_movie.mp4"
        render_full_movie(str(props_path), out_mp4)
    else:
        print("💡 Pipeline compiled! Run with --still <frame> to inspect or --render to produce MP4.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Autonomous Generative Video Rendering Pipeline")
    parser.add_argument("--topic", type=str, default=None, help="Topic for Gemini to research and direct")
    parser.add_argument("--script", type=str, default=None, help="Existing screenplay JSON file")
    parser.add_argument("--still", type=int, default=None, help="Render a still frame for visual review")
    parser.add_argument("--render", action="store_true", help="Render full short video to MP4")
    parser.add_argument("--strict-acting", action="store_true", help="Stop before activating or rendering a plan with staging warnings")
    parser.add_argument("--output", type=str, default=None, help="Output destination file")
    args = parser.parse_args()

    run_pipeline(
        topic=args.topic,
        script_file=args.script,
        still_frame=args.still,
        render=args.render,
        output_path=args.output,
        strict_acting=args.strict_acting,
    )
