import json
import subprocess
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent

props_file = WORKSPACE / "out" / "active_props.json"
with open(props_file, "r", encoding="utf-8") as f:
    data = json.load(f)

project = data.get("project", {})
fps = project.get("fps", 30)
scenes = project.get("scenes", [])

inspect_dir = WORKSPACE / "out" / "inspect"
inspect_dir.mkdir(parents=True, exist_ok=True)

print(f"🎬 Batch rendering stills for story: '{project.get('title', 'Unknown')}' ({len(scenes)} scenes)...")

for idx, sc in enumerate(scenes):
    num = idx + 1
    sc_id = sc.get("id", f"scene_{num}")
    filename = f"{sc_id}.png" if sc_id.startswith(f"scene_{num}") else f"scene_{num}_{sc_id}.png"
    out_path = inspect_dir / filename
    
    start_t = sc.get("startTime", 0)
    end_t = sc.get("endTime", start_t + 5.0)
    mid_t = (start_t + end_t) / 2.0
    frame_num = int(mid_t * fps)
    
    rel_out = f"out/inspect/{filename}"
    cmd = [
        "npx.cmd", "remotion", "still", "src/index.ts", "FilmEngineComicPanel",
        rel_out, f"--frame={frame_num}", "--props=out/active_props.json"
    ]
    print(f"🎬 Scene #{num} ({sc.get('title')}): rendering frame {frame_num} -> {rel_out}...")
    subprocess.run(cmd, cwd=str(WORKSPACE), check=True)
    print(f"✅ Rendered {rel_out}")

print("🎉 All procedural 3D comic panels rendered successfully!")
