#!/usr/bin/env python3
import os
import sys
import json
import re
import time
import argparse
import urllib.parse
import urllib.request
from pathlib import Path
from dotenv import load_dotenv

WORKSPACE = Path(__file__).resolve().parent.parent
load_dotenv(WORKSPACE / ".env")

if str(WORKSPACE) not in sys.path:
    sys.path.insert(0, str(WORKSPACE))

from scripts.storyboard import normalize_storyboard

HISTORY_FILE = WORKSPACE / "topics_history.json"

# Generic structural capability hints only (the engine dynamically builds custom primitives, props & outfits)
SHAPE_HINT_FAMILIES = (
    "custom 3D `primitives` arrays (recommended for unique objects!) OR generic silhouettes "
    "(cylindrical_tank, suspension_bridge, factory_building, ship_hull, locomotive, spacecraft, console_bank, brick_rowhouse, tower, mesa, etc.)"
)


def load_history():
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []


def save_history(history):
    try:
        with open(HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(history, f, indent=2)
    except Exception as e:
        print(f"[Warning] Could not save history: {e}")


def _sanitize_screenplay_shapes(data: dict) -> dict:
    """Normalizes structural timing & aliases cleanly without inventing story content."""
    scenes = data.get("scenes") or []
    concat_lines = []
    for sc in scenes:
        line = str(sc.get("spoken_line") or "").strip()
        if line:
            concat_lines.append(line)
        for ev in sc.get("actor_events") or []:
            parent_detail = str(ev.get("action_detail") or "").strip()
            beats = ev.get("action_beats") or []
            if beats:
                n_b = len(beats)
                for bi, b in enumerate(beats):
                    if "start" not in b and "start_time" in b:
                        b["start"] = b["start_time"]
                    if "end" not in b and "end_time" in b:
                        b["end"] = b["end_time"]
                    if not str(b.get("action_detail") or "").strip():
                        b["action_detail"] = parent_detail or str(b.get("action") or ev.get("action") or "act")
                    if not b.get("action"):
                        b["action"] = ev.get("action", "gesture")
                    if not b.get("emotion"):
                        b["emotion"] = ev.get("emotion", "neutral")

                valid_mono = True
                prev = 0.0
                for bi, b in enumerate(beats):
                    s_v = float(b.get("start", bi / n_b))
                    e_v = float(b.get("end", (bi + 1) / n_b))
                    if s_v < prev - 0.02 or e_v <= s_v + 0.02:
                        valid_mono = False
                        break
                    prev = e_v
                if not valid_mono:
                    for bi, b in enumerate(beats):
                        b["start"] = round(bi / float(n_b), 3)
                        b["end"] = round((bi + 1) / float(n_b), 3)
                else:
                    beats[0]["start"] = 0.0
                    for bi in range(1, n_b):
                        beats[bi]["start"] = float(beats[bi - 1]["end"])
                    beats[-1]["end"] = 1.0
    if concat_lines:
        data["script"] = " ".join(concat_lines)
    return data


def screenplay_quality_issues(data: dict) -> list:
    """Strictly validates that Gemini directed a rich, physically stageable film."""
    issues = []
    scenes = data.get("scenes") or []
    characters = data.get("characters") or []

    if not (9 <= len(scenes) <= 13):
        issues.append(f"need 9-13 fast-paced scenes (~4.5-6.5s each for pro explainer pacing), got {len(scenes)}")

    script_text = str(data.get("script") or "").strip()
    total_words = len(script_text.split())
    if not (165 <= total_words <= 220):
        issues.append(f"total spoken word count must be 175-208 words (~185 WPM over ~60s), got {total_words}")

    if not (3 <= len(characters) <= 4):
        issues.append("3 to 4 distinct declared characters are required")

    known = set()
    used_appearances = set()
    for c in characters:
        cid = str(c.get("id") or "")
        known.add(cid)
        sig = (c.get("headwear"), c.get("outfit"), (c.get("colors") or {}).get("shirt"))
        if sig in used_appearances:
            issues.append(f"character {cid!r} duplicates visual outfit/shirt palette of another character")
        used_appearances.add(sig)

    for index, scene in enumerate(scenes):
        label = scene.get("id", f"scene_{index + 1}")
        spoken = str(scene.get("spoken_line") or "").strip()
        if len(spoken.split()) < 8:
            issues.append(f"{label}: spoken_line must be at least 8 words")
        if not str(scene.get("visual_action") or "").strip():
            issues.append(f"{label}: missing concrete visual_action")

        root_env = data.get("environment") or {}
        env = scene.get("environment") or {}
        eff_setting = env.get("setting") or root_env.get("setting")
        if not (env.get("sky_color") or env.get("biome") or root_env.get("sky_color") or root_env.get("biome")):
            issues.append(f"{label}: environment must describe setting and sky_color/ground_color colors")
        if eff_setting not in ("interior", "exterior"):
            issues.append(f"{label}: environment.setting must be 'interior' or 'exterior'")

        set_pieces = scene.get("set_pieces") or []
        if not (1 <= len(set_pieces) <= 5):
            issues.append(f"{label}: set_pieces must contain 1-5 structures (with optional custom primitives)")

        world_signs = scene.get("world_signs") or []
        if len(world_signs) < 1:
            issues.append(f"{label}: include at least 1 world_signs gauge/placard/headline explaining visual facts")

        props = scene.get("hero_props") or []
        if len(props) < 1:
            issues.append(f"{label}: hero_props must list at least 1 visible ground prop")

        events = scene.get("actor_events") or []
        if not events:
            issues.append(f"{label}: missing actor_events (need at least 1-3 staged characters per scene)")

        for ev_idx, event in enumerate(events):
            actor = event.get("actor_id")
            if actor not in known:
                issues.append(f"{label}: actor_id {actor!r} is not declared")
            if not event.get("action") or not event.get("emotion") or not str(event.get("action_detail") or "").strip():
                issues.append(f"{label}: actor event needs action, emotion and concrete action_detail")
            beats = event.get("action_beats") or []
            min_beats = 2
            if len(beats) < min_beats:
                issues.append(f"{label}: actor {actor!r} needs at least {min_beats} sequential timed action_beats covering 0.0..1.0")
            last_end = 0.0
            for beat in beats:
                bstart = float(beat.get("start", -1))
                bend = float(beat.get("end", 0))
                if bstart < last_end - 0.01 or bend <= bstart or not str(beat.get("action_detail") or "").strip():
                    issues.append(f"{label}: actor {actor!r} has invalid action_beats")
                    break
                last_end = bend
            if beats and (float(beats[0].get("start", 1)) > 0.02 or last_end < 0.98):
                issues.append(f"{label}: actor {actor!r} action_beats must span 0.0 to 1.0")

        camera = scene.get("camera") or {}
        for key in ("start_pos", "end_pos", "look_at"):
            if key not in camera:
                issues.append(f"{label}: camera missing {key}")

    return issues


def _fetch_web_visual_context(topic_prompt: str) -> str:
    """
    Dynamically queries live Web / Wikipedia APIs for real-world architectural, environmental,
    uniform/attire, climate, and engineering measurements for ANY topic (zero hardcoded data).
    """
    query = (topic_prompt or "").strip()
    if not query:
        return ""
    snippets = []
    headers = {"User-Agent": "BlunderLabFilmStudio/1.0 (https://blunderlab.local; studio@blunderlab.local) Python/3.13"}
    try:
        # 1. Wikipedia Search -> Top matching page title
        search_url = (
            "https://en.wikipedia.org/w/api.php?action=query&list=search&srlimit=2"
            f"&srsearch={urllib.parse.quote(query)}&format=json"
        )
        req = urllib.request.Request(search_url, headers=headers)
        with urllib.request.urlopen(req, timeout=6) as resp:
            sdata = json.loads(resp.read().decode("utf-8"))
        hits = sdata.get("query", {}).get("search", [])
        if hits:
            page_title = hits[0]["title"]
            ext_url = (
                "https://en.wikipedia.org/w/api.php?action=query&prop=extracts"
                f"&explaintext=1&exchars=2400&titles={urllib.parse.quote(page_title)}&format=json"
            )
            with urllib.request.urlopen(urllib.request.Request(ext_url, headers=headers), timeout=6) as eresp:
                edata = json.loads(eresp.read().decode("utf-8"))
            pages = edata.get("query", {}).get("pages", {})
            for pinfo in pages.values():
                ext = (pinfo.get("extract") or "").strip()
                if ext:
                    snippets.append(f"[WEB REFERENCE — {page_title}]\n{ext[:2200]}")
                    break
    except Exception as ex:
        print(f"ℹ️ Wikipedia lookup skipped ({ex})")

    if not snippets:
        try:
            ddg_html = f"https://html.duckduckgo.com/html/?q={urllib.parse.quote(query + ' historical facts colors architecture')}"
            with urllib.request.urlopen(urllib.request.Request(ddg_html, headers={"User-Agent": "Mozilla/5.0"}), timeout=6) as hresp:
                raw_html = hresp.read().decode("utf-8", errors="ignore")
            text_chunks = re.findall(r'class="result__snippet"[^>]*>(.*?)</a>', raw_html, flags=re.S)
            cleaned = [re.sub(r"<[^>]+>", "", c).strip() for c in text_chunks[:5]]
            cleaned = [c for c in cleaned if c]
            if cleaned:
                snippets.append("[WEB SEARCH SNIPPETS]\n" + "\n".join(f"- {c}" for c in cleaned))
        except Exception:
            pass

    try:
        ddg_url = f"https://api.duckduckgo.com/?q={urllib.parse.quote(query)}&format=json&no_html=1"
        with urllib.request.urlopen(urllib.request.Request(ddg_url, headers=headers), timeout=5) as dresp:
            ddata = json.loads(dresp.read().decode("utf-8"))
        abstract = (ddata.get("AbstractText") or "").strip()
        if abstract:
            snippets.append(f"[WEB SUMMARY]\n{abstract[:800]}")
    except Exception:
        pass

    return "\n\n".join(snippets)


def _distill_visual_palette_with_small_model(client, topic_prompt: str, web_context: str) -> str:
    """Uses a small fast Gemini model over live web search context to derive non-hardcoded colors, attire, and bespoke 3D props."""
    if not web_context:
        return ""
    try:
        r = client.models.generate_content(
            model="gemini-3-flash-preview",
            contents=(
                f"From the real historical reference below for '{topic_prompt}', list concisely in plain text:\n"
                "1) Authentic sky, ground, water, and structure HEX colors matched to the real historical setting (warm slate/cobble/wood/stone/earth tones for roads & floors — NEVER use neon purple/magenta/cyan for real streets or floors!).\n"
                "2) Real-world period/role outfits and props.\n"
                "3) Exact quantitative stats/dates/warnings for visual signs.\n"
                "4) Emotional character beats (e.g. crying, shivering, covering ears, inspecting gauges, cheering, facepalming).\n\n"
                f"{web_context[:2600]}"
            ),
        )
        return (r.text or "").strip()[:1400]
    except Exception:
        return web_context[:1400]


def _build_director_prompt(
    topic_prompt: str,
    used_titles: list,
    repair_feedback: str = "",
    visual_research_context: str = "",
) -> str:
    topic_instruction = (
        f"Adapt THIS specific historical event / engineering story: '{topic_prompt}'"
        if topic_prompt
        else "Select an astonishing, TRUE real-world historical blunder, engineering disaster, bizarre military failure, or physics catastrophe."
    )

    research_block = (
        f"\nGROUNDED LIVE WEB & AI VISUAL RESEARCH FOR THIS TOPIC (apply these exact colors, weather, structures, outfits & facts!):\n{visual_research_context}\n"
        if visual_research_context
        else ""
    )

    feedback_block = (
        f"\nCRITICAL REPAIR INSTRUCTIONS FROM VALIDATOR (fix every single item below):\n{repair_feedback}\n"
        if repair_feedback
        else ""
    )

    return f"""
You are the Master Screenwriter, Production Designer & Cinematographer for viral 3D animated YouTube Shorts ("2D/3D StikMan Explainer" style).
{topic_instruction}
{research_block}{feedback_block}

EVERY MOVIE MUST BE 100% DYNAMICALLY DIRECTED FROM THIS JSON — THE ENGINE HAS ZERO HARDCODED PROPS OR SETS FOR YOUR STORY!
If something is NOT explicitly described in `environment`, `set_pieces` (including optional bespoke `primitives`!), `world_signs`, `scene_effects`, `hero_props`, `actor_events`, or `camera`, the viewer will NOT see it.
Your job is to TELL THE STORY CLEARLY and SHOW & EXPLAIN EVERY TECHNICAL DETAIL VISUALLY in 3D!

STRICT FILMMAKING RULES:
1. NARRATION SCRIPT & PRO EXPLAINER PACING (MATCHES VIRAL EXPLAINER SHORTS):
   - Single Master Storyteller (`speaker_id`: "narrator") delivering conversational, punchy investigative narration, OR up to 1–2 short brisk character quotes (`speaker_id`: declared character id) ONLY where direct character dialogue sells a beat. Never assign a character's `speaker_id` to narrator lines!
   - Total spoken words across ALL `scenes[*].spoken_line` MUST be 175 to 208 words (~57–64s at a natural ~185 WPM cadence, NOT rushed).
   - Sentence 1 MUST be an eyebrow-raising paradoxical hook with concrete numbers/stakes.
   - Narrative arc across 10 to 12 brisk visual scenes (~4.5–6.5 seconds per cut, cycling wide -> detail/cutaway -> reaction -> action!):
     Scene 1 [Hook] -> Scene 2 [Construction / Setup] -> Scene 3 [Cocky Overconfidence / Laughing Ignored Warnings] -> Scene 4 [First Clues / Creaks & Leaks] -> Scene 5 [Inside Cutaway Explanation of Pressure/Mechanism] -> Scene 6 [Fatal Trigger / Fracture] -> Scene 7 [Climax Wave / Disaster Sweeping Through Street] -> Scene 8 [Panic Chase / Escape] -> Scene 9 [Destruction Impact / Rescue] -> Scene 10–11 [Scientific "You see..." Cutaway / Force-Arrow Root Cause] -> Scene 12 [Irony / Aftermath Verdict].
   - Visual clarity rule: whenever narration mentions an object, number, gauge reading, temperature, speed, pressure, internal physics, or flooding wave, you MUST stage it clearly in 3D (`world_signs`, `set_pieces` including `cutaway_chamber`/`pendulum_cutaway`/`strata_diagram` cutaways, and `scene_effects`)! NEVER use flat `box` structures in `set_pieces` to represent water, liquid waves, smoke, or airflow — ALWAYS use `scene_effects` (`fluid_surge`, `rising_flood`, `force_arrows`, `vortex_ribbons`) for liquids and invisible physics!

2. DISTINCT CHARACTERS & GENUINE SCRIPT-TRUE ACTING (ZERO REPETITIVE WAVING/HEAD-SHAKING!):
   - Declare 3 to 4 visually distinct characters (`characters`). Freely design period-authentic `headwear` (e.g., top_hat, bowler_hat, flat_cap, hard_hat, helmet, crown, beret, pilot_cap, captain_cap, beanie, fedora, or none), `outfit` (coat, overalls, suit_tie, victorian_vest, uniform, lab_coat, tunic, trench_coat, parka), vivid contrasting `shirt` & `vest` hex colors, and authentic `held_prop`.
   - Stage 1 to 3 relevant characters per scene (`actor_events`), well-spaced (`x` in `[-1.5, +1.5]`, >=1.4m apart). Write 2–3 sequential `action_beats` covering `0.0 -> 1.0`.
   - MATCH EVERY POSE & COMIC EXPRESSION TO WHAT IS ACTUALLY HAPPENING:
     * Expressive acting verbs natively supported: walk, sprint, stand_calm, arms_behind, laugh, sleep, drag_strain, inspect_gauge, inspect_ground, write_notes, shield_eyes, point, talk, turn_wheel, work_hammer, drink, facepalm, cry, sob, cover_ears, shiver, kneel, react_surprise, panic_flail, celebrate, sit, idle.
     * Put the actor's primary verb in `action` (e.g. approach, reach, press, pull, point, react_surprise), not a list of verbs. Use separate beats for approach, contact and reaction. A quiet observer may wait. Never make everyone react identically to narration.
     * `target_pos` is a foot destination for travel only. For contact, stage an actual prop and give `look_at_pos` on its near surface, in world coordinates within about 0.45m of the shoulder. Omit later `start_pos` to keep the landed mark. Use `look_at_target_id` to watch another actor. `contact_word` can pin a reach/press/point to the onset of a word actually spoken inside that beat.
     * Rich comic expressions natively supported: neutral, cautious, suspicious, worried, sad, crying, despair, frightened, shocked (wide eyes + sweat drop!), sweating, laughing (crescent ^ ^ eyes!), sleeping (closed slits + Zzz!), excited, confident, happy, deadpan.
     * Use `stand_calm`, `arms_behind`, `inspect_gauge`, `write_notes`, `laugh`, `sleep`, `cry`, `cover_ears`, `shiver`, `drag_strain`, `sprint` instead of generic `talk`! Keep `talk` ONLY for a character actually speaking a line!

3. DYNAMIC 3D WORLDS, CUTAWAYS, BESPOKE PRIMITIVES, SIGNS & FX (OPEN-ENDED ENGINE):
   - Set `environment` freely from your Web Research: `biome`, `setting` (`"exterior"` or `"interior"`), `time_of_day`, `weather`, and authentic stylized `sky_color`, `horizon_color`, `ground_color`, `wall_color` hex codes (use realistic street/ground colors like slate `#4E4A43`, stone `#64748B`, dirt `#78350F`, grass `#4D7C0F`, or snow `#E2E8F0` — NEVER purple/magenta roads unless an alien sci-fi planet)!
   - `set_pieces`: put background structures at `z: -4.5..-8.5`, but place a handled control or work surface NEXT TO the actor's landing mark. A primitive can have `motion` with `start_fraction`, `end_fraction` of the scene and a local translation `offset`; start a drawer, door or indicator AFTER contact and let the result hold. Use cutaways for internal mechanisms and `scene_effects` rather than fake fluid cubes ({SHAPE_HINT_FAMILIES}).
   - `world_signs`: 1 to 2 clear explanatory 3D signage/diagram objects per scene strictly inside portrait bounds (`x` in `[-0.75, +0.75]`, `y` in `[2.4, 3.0]`, `z` in `[-3.6, -2.0]`), `style` like `gauge_dial`, `blueprint_chart`, `hazard_placard`, `newspaper_headline`, `warning_banner`.
   - `scene_effects`: dynamic 3D effects (`fluid_surge`, `rising_flood`, `force_arrows`, `vortex_ribbons`, `liquid_leak`, `structural_collapse`, `debris_burst`, `fire_plume`, `steam_vent`, `smoke_billow`, `spark_shower`, `freeze_frost`, `shockwave_ring`, `falling_snow`, `cash_shower`, `projectile_arc`) with `scale` in `0.7..1.4`.
   - `hero_props`: 2 to 5 grounded props (`crate`, `barrel`, `rubble`, `valve`, `gauge`, `table`, `lamp_post`, `lantern`, `beam`, etc.).

4. CINEMATOGRAPHY & TRANSITIONS (HIGH VISUAL ENERGY):
   - Use diverse shot angles across consecutive scenes (`ESTABLISHING_WIDE`, `HERO_PUSH_IN`, `LOW_ANGLE_POWER`, `DUTCH_TILT_TENSION`, `OVER_THE_SHOULDER`, `CLOSE_REACTION`).
   - For hand/prop contact, use a stable three-quarter or side view showing hand, surface and outcome together: `shot_type: "LOCKED"`, identical camera start/end and FOV, `shake_intensity: 0`. Use an authored camera move only when it reveals information; do not use camera shake to stand in for acting.
   - Scene transitions (`transition`): prefer `"whip_pan"`, `"zoom_punch"`, or `"dissolve"` (avoid blinding white flashes!).

5. SOUND DESIGN (`sound_design`):
   - Concrete cues per scene: `"foley_sfx"`: comma-separated descriptive sound tags (e.g., `"metallic_rivet_groan, warning_gauge_tick"` or `"heavy_rupture_boom, rushing_fluid_roar"`), `"music_mood"`: `"curious_mystery"` | `"rising_tension"` | `"catastrophe"` | `"wry_resolution"`.

Do NOT repeat these previous titles: {used_titles[-12:]}

RETURN STRICTLY ONE VALID JSON OBJECT WITH EXACT KEYS BELOW (replace placeholders with your chosen story's real data):
{{
  "title": "Punchy Title Under 48 Chars #Shorts",
  "topic": "Brief topic descriptor",
  "sourcing": {{
    "historical_event": "Exact historical event name",
    "year": 1900,
    "location": "City or landmark",
    "failure_mechanism": "Technical physics or human error cause"
  }},
  "script": "Full concatenated spoken script (175-208 words across 10-12 scenes) matching every scene spoken_line.",
  "environment": {{
    "theme": "concise_visual_theme",
    "biome": "industrial_yard",
    "setting": "exterior",
    "time_of_day": "day",
    "weather": "none",
    "sky_color": "#5B9BD5",
    "horizon_color": "#D6E6F2",
    "ground_color": "#4E4A43",
    "wall_color": "#7C4D3B"
  }},
  "characters": [
    {{
      "id": "lead",
      "name": "Character Full Name",
      "role": "Lead specialist / operator",
      "gender": "male",
      "archetype": "stikman_hybrid",
      "headwear": "hard_hat",
      "outfit": "overalls",
      "held_prop": "clipboard",
      "colors": {{ "skin": "#F4F1EA", "shirt": "#2563EB", "pants": "#1E293B", "vest": "#EA580C", "hat": "#FACC15" }},
      "initial_position": [-1.4, 0, 0.4]
    }}
  ],
  "scenes": [
    {{
      "id": "scene_1_hook",
      "title": "Opening Hook Scene",
      "spoken_line": "Concise punchy hook sentence with specific numbers and stakes.",
      "speaker_id": "narrator",
      "visual_action": "Describe camera movement, environment details, structure state, and character choreography.",
      "environment": {{
        "biome": "industrial_yard",
        "setting": "exterior",
        "time_of_day": "day",
        "weather": "none",
        "sky_color": "#4B86C4",
        "horizon_color": "#CBDCEB",
        "ground_color": "#554F47",
        "wall_color": "#8A4636"
      }},
      "transition": {{ "type": "whip_pan", "duration_seconds": 0.25 }},
      "set_pieces": [
        {{
          "kind": "cylindrical_tank",
          "label": "PRIMARY UNIT #1",
          "position": [0, 0, -5.8],
          "scale": [1.35, 1.3, 1.35],
          "color": "#334155",
          "accent_color": "#B45309",
          "material_style": "steel",
          "state": "strained"
        }},
        {{
          "kind": "brick_rowhouse",
          "position": [-5.2, 0, -6.5],
          "scale": [1.0, 1.0, 1.0],
          "color": "#7C3F30",
          "material_style": "brick",
          "state": "intact"
        }}
      ],
      "world_signs": [
        {{
          "style": "blueprint_chart",
          "text": "MEASURED STAT",
          "subtext": "KEY READING / WARNING",
          "position": [2.7, 2.3, -3.5],
          "rotationY": -0.25,
          "scale": 1.15,
          "value": 0.85
        }}
      ],
      "scene_effects": [
        {{
          "kind": "steam_vent",
          "color": "#CBD5E1",
          "origin": [0.8, 1.6, -4.4],
          "scale": 1.0,
          "start_fraction": 0.2,
          "end_fraction": 1.0
        }}
      ],
      "hero_props": ["crate", "barrel", "gauge"],
      "camera": {{
        "shot_type": "ESTABLISHING_WIDE",
        "ease": "snap_settle",
        "start_pos": [-2.8, 2.5, 6.2],
        "end_pos": [1.2, 2.2, 4.4],
        "look_at": [0, 1.8, -2.5],
        "fov_start": 50,
        "fov_end": 42,
        "dutch_tilt": 0.0,
        "shake_intensity": 0.01,
        "keyframes": [
          {{ "t": 0.0, "pos": [-2.8, 2.5, 6.2], "fov": 50 }},
          {{ "t": 0.5, "pos": [-0.5, 2.1, 4.9], "fov": 45 }},
          {{ "t": 1.0, "pos": [1.2, 2.2, 4.4], "fov": 42 }}
        ]
      }},
      "actor_events": [
        {{
          "actor_id": "lead",
          "action": "walk",
          "emotion": "suspicious",
          "action_detail": "Walks briskly across ground clutching clipboard and pointing toward primary structure.",
          "equipped_item": "clipboard",
          "start_pos": [-1.8, 0, 0.8],
          "target_pos": [-0.6, 0, -0.5],
          "action_beats": [
            {{ "start": 0.0, "end": 0.35, "action": "walk", "emotion": "suspicious", "action_detail": "Walks across deck carrying clipboard", "start_pos": [-1.8, 0, 0.8], "target_pos": [-0.6, 0, -0.5], "equipped_item": "clipboard" }},
            {{ "start": 0.35, "end": 0.7, "action": "inspect_gauge", "emotion": "cautious", "action_detail": "Checks pressure dial and peers upward", "look_at_pos": [0, 3.0, -5.0], "equipped_item": "clipboard" }},
            {{ "start": 0.7, "end": 1.0, "action": "point", "emotion": "shocked", "action_detail": "Points urgently toward anomaly", "look_at_pos": [0.8, 1.8, -4.5], "equipped_item": "clipboard" }}
          ]
        }}
      ],
      "sound_design": {{
        "foley_sfx": "metallic_creak, gauge_tick",
        "music_mood": "curious_mystery"
      }}
    }}
  ]
}}
"""


def _extract_json(raw_text: str) -> dict:
    txt = (raw_text or "").strip()
    if txt.startswith("```"):
        lines = txt.splitlines()
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        txt = "\n".join(lines).strip()
    return json.loads(txt)


def generate_script(topic_prompt=None):
    """
    100% Dynamic Gemini Virtual Director & Screenwriter.
    Zero hardcoded story queues or fallbacks: validates and auto-repairs with Gemini until
    every scene has rich 3D sets, explanatory world signs, camera choreography, and multi-beat acting.
    """
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set in environment or .env. Cannot run dynamic AI generation without an API key."
        )

    from google import genai

    client = genai.Client(api_key=api_key)
    history = load_history()
    used_titles = [item.get("title", "") for item in history]
    models_to_try = ["gemini-3-flash-preview", "gemini-3.8-flash", "gemini-flash-latest"]

    # Stage 1: Live Web Research + Small AI Visual Context Distiller (0 hardcoding!)
    web_ctx = _fetch_web_visual_context(topic_prompt or "")
    visual_research_context = (
        _distill_visual_palette_with_small_model(client, topic_prompt or "", web_ctx)
        if web_ctx
        else ""
    )
    if visual_research_context:
        print(f"🌐 Grounded Live Web Research attached ({len(visual_research_context)} chars)!")

    repair_feedback = ""
    last_error = None
    last_draft_json = ""
    semantic_attempts = 0
    transient_retries = 0

    while semantic_attempts < 4 and transient_retries < 5:
        prompt = _build_director_prompt(topic_prompt or "", used_titles, repair_feedback, visual_research_context)
        if last_draft_json and repair_feedback:
            prompt += f"\n\nYOUR PREVIOUS DRAFT JSON TO PATCH CLEANLY:\n{last_draft_json[:22000]}\n"
        model_id = models_to_try[transient_retries % len(models_to_try)]
        try:
            print(f"🤖 Calling {model_id} (attempt {semantic_attempts + 1}/4)...")
            response = client.models.generate_content(
                model=model_id,
                contents=prompt,
                config={"response_mime_type": "application/json"},
            )
            semantic_attempts += 1
            data = _extract_json(response.text)
            data = _sanitize_screenplay_shapes(data)
            issues = screenplay_quality_issues(data)
            if issues:
                last_draft_json = json.dumps(data)
                repair_feedback = "\n".join(f"- {iss}" for iss in issues[:25])
                last_error = ValueError(f"Attempt {semantic_attempts} validation issues: {'; '.join(issues[:8])}")
                print(f"⚠️ Director quality check flagged {len(issues)} issue(s), auto-refining with Gemini...")
                continue

            data["composition"] = "ScriptShort"
            data["storyboard"] = normalize_storyboard(data.get("storyboard"), data)
            history.append({"title": data.get("title"), "topic": data.get("topic"), "year": (data.get("sourcing") or {}).get("year")})
            save_history(history)
            word_count = len(str(data.get("script", "")).split())
            print(f"✨ Gemini successfully directed: '{data.get('title')}' ({len(data.get('scenes', []))} scenes, {word_count} words)")
            return data
        except Exception as exc:
            last_error = exc
            err_str = str(exc)
            if "503" in err_str or "UNAVAILABLE" in err_str or "429" in err_str:
                transient_retries += 1
                print(f"⏳ Transient API demand/rate notice ({model_id}), backing off 2.5s and switching model...")
                time.sleep(2.5)
                continue
            semantic_attempts += 1
            repair_feedback = f"Previous call error: {exc}. Output strictly valid JSON matching the exact schema."
            print(f"⚠️ Gemini attempt {semantic_attempts} warning ({model_id}): {exc}")
            time.sleep(1.0)

    raise RuntimeError(f"Dynamic Gemini screenplay generation failed: {last_error}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Autonomous Screenwriter & Virtual Director")
    parser.add_argument("--topic", type=str, default=None, help="Specific topic or prompt to direct")
    parser.add_argument("--output", type=str, default=None, help="Save generated JSON to file")
    args = parser.parse_args()

    result = generate_script(topic_prompt=args.topic)
    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2)
        print(f"Saved generated screenplay to {out_path}")
    else:
        print(json.dumps(result, indent=2))
