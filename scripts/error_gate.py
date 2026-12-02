#!/usr/bin/env python3
"""
BlunderLab Studios: Real Parametric Project & Render Audit Gate (Zero Hardcoding)
Audits the active FilmProject (`out/active_props.json`) + optional rendered MP4 or inspect PNGs
for timeline contiguity, FDL scene richness, word-timeline sync, camera FOV bounds, and pixel quality.
"""

import json
import sys
from pathlib import Path
from PIL import Image, ImageFilter
import numpy as np

WORKSPACE = Path(__file__).resolve().parent.parent
PROPS_PATH = WORKSPACE / "out" / "active_props.json"
INSPECT_DIR = WORKSPACE / "out" / "inspect"


def analyze_frame_pixels(img_path: Path) -> dict:
    img = Image.open(img_path).convert("RGB")
    arr = np.array(img, dtype=np.float32)
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    edge_img = img.convert("L").filter(ImageFilter.FIND_EDGES)
    edge_arr = np.array(edge_img, dtype=np.float32)
    edge_pct = float(np.mean(edge_arr > 25.0) * 100.0)

    blown_white_pct = float(np.mean(luma > 246.0) * 100.0)
    mean_luma = float(np.mean(luma))
    contrast = float(np.percentile(luma, 95) - np.percentile(luma, 5))

    return {
        "file": img_path.name,
        "resolution": f"{img.width}x{img.height}",
        "mean_luma": round(mean_luma, 1),
        "contrast_p95_p5": round(contrast, 1),
        "edge_pct": round(edge_pct, 2),
        "blown_white_pct": round(blown_white_pct, 2),
        "ok": edge_pct >= 2.5 and blown_white_pct <= 18.0 and contrast >= 60.0,
    }


def run_error_gate(props_path: Path = PROPS_PATH) -> int:
    print("=" * 80)
    print("🎯 PARAMETRIC FDL & FRAME QUALITY AUDIT GATE")
    print("=" * 80)

    if not props_path.exists():
        print(f"❌ Missing active project props: {props_path}")
        return 1

    with open(props_path, "r", encoding="utf-8") as f:
        pdata = json.load(f)
    proj = pdata.get("project", pdata)

    scenes = proj.get("scenes", [])
    words = proj.get("wordsTimeline", [])
    chars = proj.get("characters", [])
    total_dur = float(proj.get("totalDurationSeconds", 0.0))

    failures = []

    # 1. Timeline Contiguity & Word Sync
    if not scenes:
        failures.append("Project has zero scenes.")
    else:
        if abs(scenes[0]["startTime"]) > 0.02:
            failures.append(f"Scene 1 starts at {scenes[0]['startTime']}s instead of 0.0s")
        for i in range(len(scenes) - 1):
            gap = abs(scenes[i + 1]["startTime"] - scenes[i]["endTime"])
            if gap > 0.015:
                failures.append(f"Gap between {scenes[i]['id']} and {scenes[i + 1]['id']}: {gap:.3f}s")
        if abs(scenes[-1]["endTime"] - total_dur) > 0.05:
            failures.append(f"Last scene ends at {scenes[-1]['endTime']}s vs totalDuration {total_dur}s")

    if words:
        last_word_end = max(float(w["e"]) for w in words)
        if last_word_end > total_dur + 0.05:
            failures.append(f"Word timeline exceeds project duration: {last_word_end:.2f}s > {total_dur:.2f}s")
        wpm = (len(words) / max(1.0, total_dur)) * 60.0
        print(f"⏱️ Duration: {total_dur:.2f}s | Words: {len(words)} | WPM: {wpm:.1f}")
        if not (190.0 <= wpm <= 240.0):
            failures.append(f"Spoken WPM {wpm:.1f} outside ideal range [190, 240]")

    # 2. Scene Richness (Set Pieces + World Signs + Multi-Beat Acting + Camera FOV)
    for sc in scenes:
        sid = sc.get("id", "?")
        if not sc.get("setPieces"):
            failures.append(f"{sid}: missing setPieces structures")
        if not sc.get("worldSigns"):
            failures.append(f"{sid}: missing worldSigns diagram/gauge/signage")
        fov_s = sc.get("camera", {}).get("fovStart", 45)
        fov_e = sc.get("camera", {}).get("fovEnd", 45)
        if not (28 <= fov_s <= 66 and 28 <= fov_e <= 66):
            failures.append(f"{sid}: camera FOV ({fov_s}->{fov_e}) out of [28, 66]")
        declared_ids = {c.get("id") for c in chars}
        staged_actors = {ev.get("actorId") for ev in sc.get("actorEvents", [])}
        if not staged_actors:
            failures.append(f"{sid}: has zero staged actorEvents")
        unknown = staged_actors - declared_ids
        if unknown:
            failures.append(f"{sid}: undeclared cast members: {sorted(unknown)}")

    # 3. Inspect any PNGs currently in out/inspect
    frame_reports = []
    if INSPECT_DIR.exists():
        for png in sorted(INSPECT_DIR.glob("*.png"))[:12]:
            rep = analyze_frame_pixels(png)
            frame_reports.append(rep)
            status = "✅" if rep["ok"] else "⚠️"
            print(f"{status} {rep['file']:<32} luma={rep['mean_luma']} contrast={rep['contrast_p95_p5']} edge={rep['edge_pct']}% white={rep['blown_white_pct']}%")
            if not rep["ok"]:
                failures.append(f"Frame pixel check warning in {rep['file']}: edge={rep['edge_pct']}% white={rep['blown_white_pct']}%")

    print("-" * 80)
    if failures:
        print("❌ AUDIT FAILURES:")
        for fl in failures:
            print(f"   - {fl}")
        verdict = "FAIL"
    else:
        print("✅ ALL PARAMETRIC FDL, TIMING & FRAME CHECKS PASSED!")
        verdict = "PASS"
    print("=" * 80)

    INSPECT_DIR.mkdir(parents=True, exist_ok=True)
    with open(INSPECT_DIR / "error_gate_report.json", "w", encoding="utf-8") as f:
        json.dump(
            {
                "title": proj.get("title"),
                "verdict": verdict,
                "failures": failures,
                "frames": frame_reports,
            },
            f,
            indent=2,
        )
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(run_error_gate())
