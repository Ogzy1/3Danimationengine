import os
import shutil
from pathlib import Path

WORKSPACE = Path(__file__).resolve().parent.parent
OUT_DIR = WORKSPACE / "out"
INSPECT_DIR = OUT_DIR / "inspect"

# Files that represent production assets or active master deliverables
KEEP_FILES = {
    "dynamic_london_beer_movie.mp4",
    "dynamic_story_test.json",
    "blunderlab_avatar.jpg",
    "blunderlab_banner.jpg",
    "blunderlab_banner_2048x1152.jpg",
    "channel_analytics.json",
}

def clean_out_directory():
    print(f"🧹 Scanning '{OUT_DIR}' for temporary renders and intermediate files...")
    freed_bytes = 0
    removed_count = 0

    if not OUT_DIR.exists():
        print("Out directory does not exist.")
        return

    # 1. Clean out/inspect directory (all the dozens of temporary test png frames)
    if INSPECT_DIR.exists():
        for file in INSPECT_DIR.glob("*"):
            if file.is_file():
                # Keep only the latest 5 verification frames
                if file.name.startswith("verify_"):
                    continue
                try:
                    sz = file.stat().st_size
                    file.unlink()
                    freed_bytes += sz
                    removed_count += 1
                except Exception as e:
                    print(f"Could not delete {file.name}: {e}")

    # 2. Clean out/measure_blunder if it exists
    measure_dir = OUT_DIR / "measure_blunder"
    if measure_dir.exists():
        try:
            for f in measure_dir.rglob("*"):
                if f.is_file():
                    freed_bytes += f.stat().st_size
                    removed_count += 1
            shutil.rmtree(measure_dir)
            print("Removed out/measure_blunder directory.")
        except Exception as e:
            print(f"Could not remove measure_blunder: {e}")

    # 3. Clean root of out/
    for file in OUT_DIR.iterdir():
        if file.is_file() and file.name not in KEEP_FILES:
            if (
                file.suffix in [".png", ".jpg", ".tmp", ".log"]
                or file.name.startswith("test_")
                or file.name.startswith("minecraft_")
                or file.name.startswith("sample_")
            ):
                try:
                    sz = file.stat().st_size
                    file.unlink()
                    freed_bytes += sz
                    removed_count += 1
                except Exception as e:
                    print(f"Could not delete {file.name}: {e}")

    freed_mb = freed_bytes / (1024 * 1024)
    print(f"✨ Cleanup finished! Removed {removed_count} temporary files, freeing {freed_mb:.2f} MB.")
    print(f"🔒 Protected production renders: {list(KEEP_FILES)}")

if __name__ == "__main__":
    clean_out_directory()
