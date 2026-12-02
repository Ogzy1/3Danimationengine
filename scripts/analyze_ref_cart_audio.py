import subprocess
import json
import wave
import numpy as np

# Extract audio to wav
subprocess.run([
    "ffmpeg", "-y", "-i", "references/analysis_i4hYq1oSXTg/ref_cart.webm",
    "-vn", "-ac", "1", "-ar", "16000", "references/analysis_i4hYq1oSXTg/ref_cart.wav"
], check=True)

with wave.open("references/analysis_i4hYq1oSXTg/ref_cart.wav", "rb") as wf:
    n_channels = wf.getnchannels()
    sampwidth = wf.getsampwidth()
    framerate = wf.getframerate()
    n_frames = wf.getnframes()
    raw = wf.readframes(n_frames)

audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
duration = len(audio) / framerate
rms = np.sqrt(np.mean(audio**2))
peak = np.max(np.abs(audio))

# VAD / silence calculation
frame_len = int(0.05 * framerate) # 50ms windows
energies = [np.sqrt(np.mean(audio[i:i+frame_len]**2)) for i in range(0, len(audio) - frame_len, frame_len)]
silence_frames = sum(1 for e in energies if e < 0.02)
silence_ratio = silence_frames / len(energies)

print(f"Audio Duration: {duration:.2f}s")
print(f"RMS Energy: {rms:.4f}")
print(f"Peak: {peak:.4f} ({20*np.log10(peak):.2f} dBFS)")
print(f"Silence Ratio (< -34 dBFS): {silence_ratio*100:.2f}%")

# Count words in vtt
words = []
with open("references/analysis_i4hYq1oSXTg/ref_cart.en-orig.vtt", "r", encoding="utf-8") as f:
    for line in f:
        line = line.strip()
        if not line or "-->" in line or line.startswith("WEBVTT") or line.startswith("Kind:") or line.startswith("Language:"):
            continue
        # Strip timestamps
        import re
        clean_line = re.sub(r"<[^>]+>", "", line)
        words.extend(clean_line.split())

# Unique words count
total_words = len(words)
wpm = (total_words / duration) * 60
print(f"Total Words: {total_words}")
print(f"Speech Rate: {wpm:.1f} WPM")
