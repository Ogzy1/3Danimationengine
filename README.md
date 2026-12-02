# TubeGent: Autonomous Generative 3D Video Rendering Engine

[![GitHub Repository](https://img.shields.io/badge/GitHub-darkzOGx%2Fyoutube--automation--agent-blue.svg)](https://github.com/darkzOGx/youtube-automation-agent)
[![Remotion 4.0](https://img.shields.io/badge/Remotion-4.0-blueviolet.svg)](https://remotion.dev)
[![Gemini 3.5](https://img.shields.io/badge/Gemini-3.5_Flash_Lite-orange.svg)](https://deepmind.google/technologies/gemini/)
[![Three.js](https://img.shields.io/badge/Three.js-r170-black.svg)](https://threejs.org/)

**TubeGent** is a high-velocity, fully autonomous 3D cartoon video rendering engine engineered specifically for viral YouTube Shorts, TikToks, and Reels. It turns real-world historical blunders, engineering catastrophes, and scientific chain reactions into cinematic 55–65 second vertical animations in minutes—with zero manual keyframing or hardcoded sets.

---

## 🌟 Core Engine Capabilities

### 1. Dynamic Biome Synthesis (`DynamicWorldFactory`) — Zero Hardcoding
The engine dynamically generates and grounds environments to match the AI screenplay without hardcoding single-location sets:
- **Victorian City & Industrial Brewery (`VictorianCityWorld`)**: Broad cobblestone streets, granite sidewalks, multi-story brick facades with arched windows and glowing mullioned glass, the Great Horse Shoe Brewery complex with 22-foot wooden fermentation vats, failing iron hoops, gas lampposts, wooden barrels, and dynamic liquid flood surge planes.
- **Subterranean Cavern & Shaft (`SubterraneanCavernWorld`)**: Deep arched rock tunnels, heavy timber bent framing (posts, crossbeams, braces), iron railroad tracks on wooden ties, shimmering ore veins, hanging kerosene lanterns with dynamic light flickering, and atmospheric dust motes.
- **Arctic Research Outpost (`ProceduralWorld`)**: Pressurized circular airlock bulkheads, industrial floor grates, telemetry computer consoles with glowing wave monitors, and exterior blizzard snowfall.
- **Modular Interior Architecture**: Semantic landmark props (counters, desks, stools, shelves, signs) that instantly communicate location without watching the full video.

### 2. Character Acting (`FilmEngine`)
Each actor has a timeline of entrances, travel, interactions and reactions. A walking foot plants according to distance travelled, not elapsed movie time. The geometric rig has preparation, contact, hold and recovery poses for reaching, pressing, pulling, pointing, sipping and other supported actions. Unsupported verbs use a quiet hold and are reported by the acting check.

### 3. Mesh Clipping & Z-Fighting Prevention
- **AABB Torso & Surface Clamping**: Analytical Inverse Kinematics mathematically bound arm and hand reaches, ensuring props and limbs never penetrate torso geometry.
- **Calculated Surface Snapping**: Automated seating offset calculation (`deskTop = surfaceY + height / 2`) guarantees characters rest cleanly on furniture without sinking into desks or counters.

### 4. Proximity Camera Safety Guardrails
- Automatically clamps camera distance ($Z \ge 2.2$m) in vertical 9:16 portrait framing to prevent hyper-zoom clipping of hats, heads, and facial expressions during close-ups.

### 5. Clean Viral Typography Standard
- **No Header Bars & No Bottom Pills**: Completely eliminates visual clutter.
- **Centered Lower-Third Active-Word Karaoke**: 82px Montserrat extra-bold text with a 22px black stroke and deep drop shadow, perfectly synchronized with millisecond neural TTS speech word boundaries.

---

## 🎬 Architecture & Pipeline Flow

```mermaid
flowchart LR
    A["Topic / Historical Blunder"] --> B["Gemini 3.5 AI Director"]
    B --> C["Screenplay JSON & 3D Directives"]
    C --> D["Edge-TTS Neural Narrator (~210 WPM)"]
    D --> E["Word-Boundary Timestamp Alignment"]
    E --> F["DynamicWorldFactory Biome Generator"]
    F --> G["Remotion 3D Engine + Cel-Shaded Rig"]
    G --> H["Viral 60s MP4 Short"]
```

---

## 🚀 Quickstart & Usage

### 1. Generate & Render a Dynamic Historical Short
```bash
# End-to-end autonomous research, voice synthesis, 3D set assembly, and broadcast render:
python scripts/make_movie.py --topic "The 1814 London Beer Flood" --render --output out/london_beer_flood.mp4
```

### 2. Inspect Single Keyframe Stills
```bash
# Render frame 60 (establishing wide street):
python scripts/make_movie.py --script out/dynamic_story_test.json --still 60 --output out/inspect/frame_60.png

# Render frame 360 (foreman hammering vat):
python scripts/make_movie.py --script out/dynamic_story_test.json --still 360 --output out/inspect/frame_360.png
```

### 3. Run Quality Verification Gate
```bash
python scripts/perfect_gate.py --check
```

### 4. Stage and Check Character Actions

[The Service Gate](examples/gate-cue.json) is an offline `FilmEngine` example: one actor walks to a pedestal, presses the visible switch, then reacts as the barrier rises. No voice service, reference footage or credentials are required for this example.

```bash
npm run check:acting -- examples/gate-cue.json
npm run preview:acting
npm run test:motion
python -m unittest scripts.test_screenplay_motion
```

The preview is `out/gate-cue.mp4` (5 seconds, 540x960, silent). To check an existing film without rendering, pass its compiled props to `npm run check:acting -- out/active_props.json`. Warnings include the actor, time and staging problem. `make_movie.py` runs this check before a still or movie render; add `--strict-acting` to stop on warnings.

- In a screenplay, `start_fraction` and `end_fraction` place an actor event within its scene. Compiled `actorEvents` use absolute film seconds; their `actionBeats[].start/end` are fractions of the **event**. Omit the next `start_pos` to inherit the last landed position. An actor is offstage between event windows.
- Give a travel action a `target_pos` for the **feet**. For hand contact, place a real prop within reach and set `look_at_pos` on its near surface in **world coordinates**. `look_at_target_id` follows another actor's current position. Explicitly set `equipped_item: "none"` to empty a hand.
- Use `contact_word` on a supported contact action to land its hit on a word in the beat's word timeline. A missing cue is reported, not guessed. Keep distinct actions in distinct beats; use `wait` for an intentional hold.
- A custom primitive's `motion` takes `start_fraction`, `end_fraction` and a local translation `offset`. Time it just after contact. It holds its final position until the cut. Rising flood and frost effects also hold by default; set `hold_end: false` for an intentional cutoff.
- For a tripod shot, use `shot_type: "LOCKED"`, identical start/end camera positions and FOVs, a world-space look target, and `shake_intensity: 0`. Physical contacts are directed, not a general-purpose collision or grasping simulation.

---

## 📁 Repository Structure

```
├── scripts/
│   ├── make_movie.py               # End-to-end pipeline orchestrator
│   ├── generate_topic_and_script.py # Gemini 3.5 Screenwriter & Virtual Director
│   ├── voice_generator.py          # Edge-TTS neural speech synthesizer with word timestamps
│   └── perfect_gate.py             # Pre-render QA gate checking kinematics & camera safety
├── src/
│   ├── engine/
│   │   ├── FilmEngine.tsx          # Main Remotion composition & scene controller
│   │   ├── world/
│   │   │   ├── DynamicWorldFactory.ts    # Dynamic biome resolver (Zero hardcoding)
│   │   │   ├── VictorianCityWorld.ts     # London cobblestone, brewery vats & flood surge
│   │   │   ├── SubterraneanCavernWorld.ts # Caverns, timber bents, railroad & ore
│   │   │   └── ProceduralWorld.ts        # Arctic research base & snow telemetry
│   │   ├── characters/
│   │   │   ├── GeometricRig3D.ts   # Hybrid 2D/3D cartoon rig with kinematic poses
│   │   │   └── PropFactory3D.ts    # 3D props (hammers, tankards, wrenches, datapads)
│   │   └── director/
│   │       └── Cinematography.ts   # Virtual camera angles, Dutch tilts, FOV transitions
└── out/                            # Rendered inspection frames and final MP4 videos
```

---

## ⚖️ License
MIT License. Built for autonomous content generation by [darkzOGx](https://github.com/darkzOGx).
