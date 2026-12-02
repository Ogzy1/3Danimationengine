#!/usr/bin/env python3
"""
BlunderLab Studios: Universal Perfect Gate Delegator
Runs the objective video_tools.py measurement suite against any rendered MP4 and
saves a structured audit scorecard without hardcoded asset assertions.
"""

import json
import subprocess
import sys
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent
DEFAULT_MP4 = WORKSPACE / "out" / "dynamic_60s_movie.mp4"
SKILL_VIDEO_TOOLS = WORKSPACE.parent / ".agents" / "skills" / "animation-quality-review" / "scripts" / "video_tools.py"


def run_perfect_gate(video_path: Path = DEFAULT_MP4) -> int:
    if not video_path.exists():
        print(f"❌ Rendered MP4 not found: {video_path}")
        return 1

    if not SKILL_VIDEO_TOOLS.exists():
        print(f"⚠️ video_tools.py not found at {SKILL_VIDEO_TOOLS}; running structural error_gate instead.")
        from scripts.error_gate import run_error_gate
        return run_error_gate()

    out_dir = WORKSPACE / "out" / "inspect" / "measure"
    cmd = [
        sys.executable,
        str(SKILL_VIDEO_TOOLS),
        "measure",
        str(video_path),
        str(out_dir),
        "--against",
        "animated-explainer-shorts",
    ]
    print(f"📊 Measuring {video_path} against animated-explainer-shorts playbook...")
    res = subprocess.run(cmd)
    scorecard = out_dir / "scorecard.md"
    if scorecard.exists():
        print(scorecard.read_text(encoding="utf-8"))
    return res.returncode


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_MP4
    sys.exit(run_perfect_gate(target))
