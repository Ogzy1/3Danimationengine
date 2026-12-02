import asyncio
import json
import os
import subprocess
from pathlib import Path
import edge_tts

WORKSPACE = Path(__file__).resolve().parent.parent
SAMPLES_DIR = WORKSPACE / "out" / "voice_samples"
SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

TEST_SCRIPT = "In November 1932, the Australian military deployed heavy machine guns against twenty thousand giant birds. Within twenty-four hours, the soldiers realized they were outmaneuvered."

VOICES = [
    {
        "id": "ava_investigative",
        "voice": "en-US-AvaNeural",
        "rate": "+6%",
        "title": "Ava (Investigative & Modern Suspense Storyteller)",
        "tone": "Warm, cinematic, intimate, and breathless during high-stakes moments. Zero headphone fatigue."
    },
    {
        "id": "sonia_british_doc",
        "voice": "en-GB-SoniaNeural",
        "rate": "+4%",
        "title": "Sonia (Wry British Documentary Historian)",
        "tone": "Articulate, dry British irony, high narrative gravitas. Elevates stickmen disasters into gripping cinema."
    },
    {
        "id": "emma_dynamic",
        "voice": "en-US-EmmaNeural",
        "rate": "+8%",
        "title": "Emma (Dynamic Fast-Paced Narrative Explorer)",
        "tone": "Punchy, modern, articulate, high retention pacing (~190 WPM) for YouTube Shorts."
    }
]

async def generate_samples():
    print("🎙️ Generating Female Narrator Voice Benchmark Samples...\n")
    results = []
    
    for v in VOICES:
        wav_path = SAMPLES_DIR / f"{v['id']}.wav"
        words_path = SAMPLES_DIR / f"{v['id']}_words.json"
        
        communicate = edge_tts.Communicate(TEST_SCRIPT, v["voice"], rate=v["rate"])
        audio_data = bytearray()
        words = []
        
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_data.extend(chunk["data"])
            elif chunk["type"] == "SentenceBoundary":
                sent_text = chunk["text"]
                sent_start = chunk["offset"] / 10_000_000.0
                sent_dur = chunk["duration"] / 10_000_000.0
                sent_words = sent_text.split()
                total_chars = max(1, sum(len(w) for w in sent_words))
                cur_t = sent_start
                for w in sent_words:
                    w_dur = (len(w) / total_chars) * sent_dur
                    words.append({
                        "word": w,
                        "s": round(cur_t, 3),
                        "e": round(cur_t + w_dur, 3)
                    })
                    cur_t += w_dur
                
        temp_mp3 = SAMPLES_DIR / f"{v['id']}.mp3"
        with open(temp_mp3, "wb") as f:
            f.write(audio_data)
            
        os.system(f'ffmpeg -y -i "{temp_mp3}" -ar 48000 -ac 2 -sample_fmt s16 "{wav_path}" >nul 2>&1')
        if temp_mp3.exists():
            temp_mp3.unlink()
            
        with open(words_path, "w", encoding="utf-8") as f:
            json.dump(words, f, indent=2)
            
        # Exact duration via ffprobe
        cmd = f'ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "{wav_path}"'
        dur_str = subprocess.check_output(cmd, shell=True).decode().strip()
        duration = float(dur_str)
        wpm = (len(TEST_SCRIPT.split()) / (duration / 60.0))
        
        print(f"✅ {v['title']}")
        print(f"   Voice: {v['voice']} | Rate: {v['rate']}")
        print(f"   Duration: {duration:.2f}s | Speed: {wpm:.0f} WPM")
        print(f"   Words Aligned: {len(words)}")
        print(f"   Audio File: {wav_path}\n")
        
        results.append({
            **v,
            "duration": round(duration, 2),
            "wpm": round(wpm, 1),
            "file": str(wav_path)
        })
        
    summary_path = SAMPLES_DIR / "benchmark_summary.json"
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print("🎉 All benchmark voice samples generated successfully!")

if __name__ == "__main__":
    asyncio.run(generate_samples())
