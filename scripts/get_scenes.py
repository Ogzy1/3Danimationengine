import json
from pathlib import Path

props_p = Path("blunderlab_youtube_1/out/active_props.json")
with open(props_p, "r", encoding="utf-8") as f:
    d = json.load(f)

for i, sc in enumerate(d["project"]["scenes"]):
    s = sc.get("startTime", 0)
    e = sc.get("endTime", 0)
    mid = (s + e) / 2.0
    f_num = int(mid * 30)
    title = sc.get("title", f"Scene {i+1}")
    spoken = sc.get("spokenLine", "")[:50]
    print(f"Scene {i+1}: {title} | Frame {f_num} ({s:.1f}s - {e:.1f}s) | \"{spoken}...\"")
