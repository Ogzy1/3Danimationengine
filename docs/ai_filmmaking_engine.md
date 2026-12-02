# AI Filmmaking & Mathematical Animation Engine Architecture

## 1. Executive Summary
The **AI Filmmaking Engine** automates the entire end-to-end production of cinematic narrative videos from raw screenplays and story prompts without requiring manual camera positioning, manual keyframing, or heavy GPU video generation models.

It implements a **Filmmaking Compiler** on top of a **Deterministic 2D/3D Hybrid Graphics Engine**, faithfully matching the visual language, pacing, and charm of viral channels like **StikMan** (as seen in `ScreenRecording_11-15-2026 08-35-58_1.mp4`).

---

## 2. Core Architecture: The Filmmaking Pipeline

```
[ Screenplay / Story Prompt ]
           │
           ▼
[ AI Screenplay Compiler ] ─────────► Deconstructs into Beats, Emotions & Roles
           │
           ▼
[ Virtual Director ] ──────────────► Applies Film Grammar (Wide, OTS, Close-up, Dutch Tilt)
           │
           ▼
[ Film Description Language (FDL) ] ─► Deterministic Scene & Actor IR (JSON)
           │
           ▼
[ 2D/3D Hybrid Engine ] ────────────► StikMan Vector Cards + 3D Low-Poly Cavern
           │
           ▼
[ Remotion CPU Renderer ] ──────────► Final 1080x1920 MP4 with Active Karaoke Captions
```

---

## 3. The Virtual Director: Cinematic Grammar
Rather than relying on human camera setup, the Virtual Director automatically chooses shot types based on narrative beats:

| Story Beat Type | Shot Framing | Camera Movement & Lens | Visual Purpose |
| :--- | :--- | :--- | :--- |
| **Exposition / Setup** | `ESTABLISHING_WIDE` | Low-angle slow forward track, 46° FOV | Sets atmospheric tone & introduces environment |
| **Dialogue / Sitting** | `POINT_OF_VIEW` | Medium two-shot, gentle orbit, 38° FOV | Focuses on conversational rapport & prop interaction |
| **Tension / Footstep** | `CLOSE_REACTION` | Dynamic push-in, 32° FOV, subtle Dutch tilt | Heightens suspicion; focuses on eye shifts & facial micro-expressions |
| **Threat Reveal** | `OVER_THE_SHOULDER` | Tight OTS over musket barrel, 36° FOV | Creates depth, sightline clarity, and directional tension |
| **Action Climax** | `DUTCH_TILT_TENSION` | Sharp roll angle (5.5°), camera shake, 30° FOV | Delivers visceral impact during shooting, recoil, or collapse |

---

## 4. The StikMan 2D-on-3D Hybrid Aesthetic

### Character Vector Rig (`src/engine/characters/StikManRig.ts`)
- **Offscreen Vector Canvas:** Rendered dynamically at 768x1024 resolution and uploaded to GPU as a `CanvasTexture`.
- **Bean Head:** Pure white (`#FFFFFF`) with heavy black ink outlines (`#1A1A1A`).
- **Facial Rig:**
  - *Eyes:* Bead pupils with highlight shine, periodic natural blinking, suspicious squinting, wide fear flinch.
  - *Mouth:* Talking lipsync phonemes (`talk_open`, `talk_wide`), smirk, confident smile, gasp.
- **Outfits & Headwear:**
  - *Miner Outfit:* Red-and-black flannel plaid grid, yellow leather suspenders with brass buckle clasps.
  - *Miner Slouch Hat:* Curved wide brim, pinched brown crown, brass carbide lamp glowing with yellow core.
  - *Casual Outfit:* Teal henley shirt with collar buttons and ribbed yellow/ochre beanie hat with black bangs.
- **Props:**
  - 19th-century Flintlock Musket Shotgun with metal barrel, brass bands, and wooden stock.
  - Heavy steel pickaxe, ceramic coffee mug with rising steam, campfire sandwich.
- **Motion Math:** Pure deterministic CPU math ($A \sin(\omega t)$ walking gait, arm aiming, recoil recoil-kick, breathing, contact shadow blob).

---

## 5. 3D Procedural Environments (`src/engine/world/GoldMineWorld.ts`)
- **Arched Stone Mine Shaft:** Procedural tunnel geometry with warm golden sandstone shading (`#8E6A4D`).
- **Timber Bents:** Heavy wooden post-and-beam framing sets repeating down the shaft with diagonal corner braces.
- **Iron Railroad Tracks:** Dual steel rails mounted on weathered wooden ties spanning the shaft into the dark.
- **Gold Ore Veins:** Sparkling clusters of gold nuggets embedded in the stone walls with warm emissive glitter.
- **Lighting & Atmosphere:**
  - Vintage hanging kerosene lanterns with warm point lights and flame flicker math.
  - 250 floating atmospheric dust particles drifting in the lantern beams.
  - Wooden supply crates ("CANDLES"), blue enamel coffee pot, chopped log stools.

---

## 6. How to Run & Produce Films

### Inspecting Key Frames:
```bash
# Render frame 45 (Establishing shot of Silas with musket)
npx remotion still src/index.ts FilmEngine out/inspect/stikman_goldmine_frame_45.png --frame=45

# Render frame 200 (Prospector sitting on log stool having coffee)
npx remotion still src/index.ts FilmEngine out/inspect/stikman_goldmine_frame_200.png --frame=200

# Render frame 330 (Close reaction push-in)
npx remotion still src/index.ts FilmEngine out/inspect/stikman_goldmine_frame_330.png --frame=330

# Render frame 450 (Over-the-shoulder shot down the tracks)
npx remotion still src/index.ts FilmEngine out/inspect/stikman_goldmine_frame_450.png --frame=450
```

### Compiling and Rendering a New Story:
```bash
python scripts/make_movie.py --story gold_mine --render --output out/stikman_gold_mine_movie.mp4
```
