import os
import subprocess
import shutil
import time
import re

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def run_cmd(cmd):
    print(f"[RUNNING]: {cmd}")
    res = subprocess.run(cmd, shell=True, capture_output=True, text=True, cwd=HERE)
    if res.returncode != 0:
        print(f"[ERROR]: {res.stderr}")
    return res

def main():
    silent_video = os.path.join(HERE, "out", "cinematic_silent.mp4")
    voice_audio = os.path.join(HERE, "out", "current_voice.wav")
    final_video = os.path.join(HERE, "out", "new_story_master.mp4")

    if not os.path.exists(silent_video) or not os.path.exists(voice_audio):
        print("❌ Missing video or audio input file.")
        return

    print("🎬 Muxing 3D Cinematic Film Video + Neural Voice Narration...")
    mux_cmd = f'ffmpeg -y -i "{silent_video}" -i "{voice_audio}" -c:v copy -c:a aac -b:a 192k -shortest "{final_video}"'
    run_cmd(mux_cmd)

    # Backup copy
    dest_copy = os.path.join(HERE, "blunderlab_youtube_1", "The_$500M_Mistake_Inches_vs_Ce_Short.mp4")
    try:
        shutil.copy2(final_video, dest_copy)
        print(f"✅ Backup created at: {dest_copy}")
    except Exception as e:
        print(f"Notice on copy: {e}")

    # Poster extract
    poster_frame = os.path.join(HERE, "out", "inspect", "new_story_poster.jpg")
    run_cmd(f'ffmpeg -y -ss 00:00:03 -i "{final_video}" -frames:v 1 -update 1 "{poster_frame}"')

    # Remove temporary silent video
    if os.path.exists(silent_video):
        try:
            os.remove(silent_video)
            print("🧹 Removed intermediate silent render.")
        except Exception:
            pass

    # Update Dashboard
    index_path = os.path.join(HERE, "dashboard", "index.html")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8") as f:
            html = f.read()

        ts = int(time.time())
        html = re.sub(
            r'<video id="videoPlayer"[^>]*>.*?</video>',
            f'<video id="videoPlayer" controls playsinline poster="/out/inspect/new_story_poster.jpg?v={ts}">\n            <source src="/out/new_story_master.mp4?v={ts}" type="video/mp4">\n            Your browser does not support HTML5 video.\n          </video>',
            html,
            flags=re.DOTALL
        )
        html = re.sub(r'<h1 class="video-title">.*?</h1>', f'<h1 class="video-title">The $500M Mistake: Inches vs Centimeters #Shorts</h1>', html)
        html = re.sub(r'<strong>\d+(\.\d+)?s.*?</strong>', f'<strong>53.5s (YouTube Shorts Ready)</strong>', html)
        
        with open(index_path, "w", encoding="utf-8") as f:
            f.write(html)
        print("✅ Dashboard index.html updated to show 3D cinematic film master!")

    print("\n🎉 [COMPLETE]: 3D Cinematic Film Short is ready in Dashboard (http://localhost:5000)!")

if __name__ == "__main__":
    main()

