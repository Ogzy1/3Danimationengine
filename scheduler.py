#!/usr/bin/env python3
"""
TubeGent Master Autonomous Scheduler & Production Engine
Features:
1. End-to-End Generative Production: Gemini 3.5 AI Director -> Neural Edge-TTS (~210 WPM) -> DynamicWorldFactory 3D Core -> Broadcast MP4
2. Manifest & Movie Registry: Tracks all rendered shorts, durations, sizes, and YouTube upload status.
3. YouTube Verification: Checks whether shorts have already been uploaded to YouTube or are pending approval.
4. Auto-Maintenance: Automatically cleans temporary intermediate frame caches to keep disk and app fast.
5. Cron / Interval Automation: Runs 24/7 or on periodic intervals without duplicate topics.
"""

import os
import sys
import time
import json
import argparse
import subprocess
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv

WORKSPACE = Path(__file__).resolve().parent
load_dotenv(WORKSPACE / ".env")

if str(WORKSPACE) not in sys.path:
    sys.path.insert(0, str(WORKSPACE))

MANIFEST_FILE = WORKSPACE / "out" / "production_manifest.json"
SHORTS_DIR = WORKSPACE / "out"

def load_manifest() -> list:
    """Loads the production manifest of rendered movies and upload statuses."""
    if MANIFEST_FILE.exists():
        try:
            with open(MANIFEST_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []

def save_manifest(manifest: list):
    """Saves the production manifest."""
    MANIFEST_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(MANIFEST_FILE, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

def sync_manifest_with_disk():
    """Scans out directory and registers any existing MP4 videos."""
    manifest = load_manifest()
    existing_files = {item.get("file") for item in manifest}

    # Discover any MP4 files in out directory
    for mp4_file in SHORTS_DIR.glob("*.mp4"):
        rel_path = str(mp4_file.relative_to(WORKSPACE)).replace("\\", "/")
        if rel_path not in existing_files:
            file_stat = mp4_file.stat()
            size_mb = round(file_stat.st_size / (1024 * 1024), 2)
            c_time = datetime.fromtimestamp(file_stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S")

            # Determine title & topic
            title = mp4_file.stem.replace("_", " ").title()
            if "london_beer" in mp4_file.name:
                title = "When London Drowned In Boiling Beer #Shorts"
                topic = "The 1814 London Beer Flood"
            else:
                topic = title

            entry = {
                "id": mp4_file.stem,
                "title": title,
                "topic": topic,
                "file": rel_path,
                "size_mb": size_mb,
                "duration_seconds": 65.78 if "london_beer" in mp4_file.name else 60.0,
                "created_at": c_time,
                "uploaded_to_youtube": False,
                "youtube_id": None,
                "youtube_url": None,
                "status": "ready_local"
            }
            manifest.append(entry)
            print(f"📦 Registered local movie in manifest: {mp4_file.name} ({size_mb} MB)")

    save_manifest(manifest)
    return manifest

def list_movies(check_remote: bool = False):
    """
    Lists all movies produced by the engine, their file specs, and YouTube upload status.
    """
    manifest = sync_manifest_with_disk()

    if check_remote:
        print("\n🔍 Checking YouTube API to verify live channel uploads...")
        try:
            from scripts.upload_youtube import get_channel_uploaded_videos
            yt_videos = get_channel_uploaded_videos()
            for entry in manifest:
                clean_title = entry["title"].lower().replace("#shorts", "").strip()
                for yt in yt_videos:
                    clean_yt = yt["title"].lower().replace("#shorts", "").strip()
                    if clean_title in clean_yt or clean_yt in clean_title:
                        entry["uploaded_to_youtube"] = True
                        entry["youtube_id"] = yt["video_id"]
                        entry["youtube_url"] = yt["url"]
                        entry["status"] = "live_on_youtube"
            save_manifest(manifest)
        except Exception as e:
            print(f"[Notice] Could not verify remote YouTube status: {e}")

    print("\n" + "=" * 90)
    print("🎬  TUBEGENT PRODUCTION & UPLOAD REGISTRY")
    print("=" * 90)
    print(f"{'TITLE / TOPIC':<42} {'DURATION':<10} {'SIZE':<9} {'CREATED':<19} {'STATUS'}")
    print("-" * 90)

    if not manifest:
        print("No movies found in registry. Run 'python scheduler.py --now' to produce one!")
    else:
        for m in manifest:
            title = m.get("title", "Untitled")[:40]
            dur = f"{m.get('duration_seconds', 0):.1f}s"
            sz = f"{m.get('size_mb', 0)}MB"
            dt = m.get("created_at", "")[:19]
            if m.get("uploaded_to_youtube"):
                status = f"✅ UPLOADED ({m.get('youtube_url')})"
            else:
                status = "⏳ LOCAL (Ready / Pending Approval)"
            print(f"{title:<42} {dur:<10} {sz:<9} {dt:<19} {status}")

    print("=" * 90 + "\n")

def produce_episode(topic: str = None, upload: bool = False) -> dict:
    """
    Executes a single autonomous production run:
    1. Gemini 3.5 AI Director (Screenplay + Research)
    2. Edge-TTS Narrator (~210 WPM)
    3. DynamicWorldFactory 3D Assembly & Remotion Render
    4. Auto-clean intermediate caches
    5. Register in manifest and optional YouTube upload
    """
    print("\n" + "=" * 70)
    print(f"🎬 [TUBEGENT AUTOMATION]: Starting Autonomous Generative Short Run")
    print(f"🕒 Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 70)

    from scripts.make_movie import run_pipeline
    from scripts.cleanup_out import clean_out_directory

    # Generate a clean timestamped filename
    slug = f"short_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    out_mp4 = SHORTS_DIR / f"{slug}.mp4"

    print(f"🚀 Launching end-to-end pipeline (Topic: {topic or 'Auto-Discover Historical Blunder'})...")
    run_pipeline(topic=topic, render=True, output_path=str(out_mp4))

    # Read generated active project for metadata
    project_file = WORKSPACE / "src" / "engine" / "active_project.json"
    title = "Autonomous 3D Short"
    topic_name = topic or "Historical Blunder"
    duration = 60.0

    if project_file.exists():
        try:
            with open(project_file, "r", encoding="utf-8") as f:
                pdata = json.load(f)
                title = pdata.get("title", title)
                topic_name = pdata.get("topic", topic_name)
                duration = pdata.get("totalDurationSeconds", duration)
        except Exception:
            pass

    size_mb = round(out_mp4.stat().st_size / (1024 * 1024), 2) if out_mp4.exists() else 0.0

    # Auto-clean intermediate debug stills
    clean_out_directory()

    # Register in manifest
    manifest = load_manifest()
    entry = {
        "id": slug,
        "title": title,
        "topic": topic_name,
        "file": str(out_mp4.relative_to(WORKSPACE)).replace("\\", "/"),
        "size_mb": size_mb,
        "duration_seconds": duration,
        "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "uploaded_to_youtube": False,
        "youtube_id": None,
        "youtube_url": None,
        "status": "ready_local"
    }

    # Upload if requested and authorized
    if upload:
        print("\n📤 Uploading to YouTube Channel...")
        try:
            from scripts.upload_youtube import upload_short, is_youtube_configured
            if is_youtube_configured():
                res = upload_short(
                    video_file=str(out_mp4),
                    title=title,
                    description=f"{title}\n\n#Shorts #BlunderLab #Animation #History #Viral"
                )
                if res and "id" in res:
                    entry["uploaded_to_youtube"] = True
                    entry["youtube_id"] = res["id"]
                    entry["youtube_url"] = f"https://youtube.com/shorts/{res['id']}"
                    entry["status"] = "live_on_youtube"
                    print(f"🎉 Live URL: {entry['youtube_url']}")
            else:
                print("🔒 [APPROVAL / AUTH LOCK]: No valid YouTube token.json found. Video saved locally in out/.")
        except Exception as e:
            print(f"[Warning] YouTube upload encountered an issue: {e}")
    else:
        print("🔒 [APPROVAL LOCK]: Video saved locally in out/. Run with --upload when ready to publish to YouTube.")

    manifest.append(entry)
    save_manifest(manifest)
    print(f"\n🎉 Finished! Movie ready: {entry['file']} ({entry['size_mb']} MB)")
    return entry

def main():
    parser = argparse.ArgumentParser(description="TubeGent Autonomous Scheduler & Production Hub")
    parser.add_argument("--now", action="store_true", help="Produce one new 3D short immediately")
    parser.add_argument("--topic", type=str, default=None, help="Custom topic to adapt")
    parser.add_argument("--list", action="store_true", help="List all produced movies and YouTube upload status")
    parser.add_argument("--check-uploads", action="store_true", help="Verify live upload status on YouTube channel")
    parser.add_argument("--clean", action="store_true", help="Clean temporary render files to free disk space")
    parser.add_argument("--upload", action="store_true", help="Upload the newly produced video to YouTube")
    parser.add_argument("--schedule-daily", action="store_true", help="Run 3x daily automated posting schedule (09:00, 14:00, 19:00 from .env)")
    parser.add_argument("--interval", type=int, default=None, help="Run continuously every N minutes")
    args = parser.parse_args()

    auto_upload_env = os.getenv("AUTO_UPLOAD", "false").lower() == "true"
    should_upload = args.upload or auto_upload_env

    if args.clean:
        from scripts.cleanup_out import clean_out_directory
        clean_out_directory()
        return

    if args.list or args.check_uploads:
        list_movies(check_remote=args.check_uploads)
        return

    if args.now:
        produce_episode(topic=args.topic, upload=should_upload)
        list_movies()
        return

    if args.schedule_daily:
        import schedule
        publish_times_str = os.getenv("PUBLISH_TIMES", "09:00,14:00,19:00")
        times = [t.strip() for t in publish_times_str.split(",") if t.strip()]
        channel_name = os.getenv("CHANNEL_NAME", "BlunderLab Studios")
        niche = os.getenv("CHANNEL_NICHE", "Historical Blunders & Engineering Catastrophes")

        print("\n" + "=" * 70)
        print(f"🤖 [TUBEGENT 24/7 DAEMON]: Active for '{channel_name}'")
        print(f"🎯 Niche: {niche}")
        print(f"📅 Daily Posting Schedule (3 Posts/Day): {times}")
        print(f"🔒 Auto-Upload Mode: {'ENABLED' if should_upload else 'LOCAL REVIEW (Approval Lock ON)'}")
        print("=" * 70 + "\n")

        for t in times:
            schedule.every().day.at(t).do(produce_episode, upload=should_upload)
            print(f"⏰ Registered daily slot at {t}")

        print("\n💤 Daemon listening for next scheduled slot. Press Ctrl+C to stop.")
        while True:
            schedule.run_pending()
            time.sleep(30)
        return

    if args.interval:
        print(f"🕒 TubeGent Scheduler active! Running automatically every {args.interval} minutes...")
        while True:
            try:
                produce_episode(topic=args.topic, upload=should_upload)
                list_movies()
            except Exception as e:
                print(f"[Error in scheduled run]: {e}")
            print(f"💤 Sleeping for {args.interval} minutes until next production cycle...")
            time.sleep(args.interval * 60)
        return

    # Default action if no args passed
    list_movies()

if __name__ == "__main__":
    main()
