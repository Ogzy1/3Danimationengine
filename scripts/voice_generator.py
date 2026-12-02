import asyncio
import json
import os
import sys
import edge_tts

# Default expressive channel narrator (Ava - The Investigative Storyteller)
VOICE = "en-US-AvaNeural"

async def generate_speech(text: str, out_wav_path: str, out_words_path: str, voice: str = VOICE, rate: str = "+6%"):
    print(f"Generating speech with voice '{voice}' at rate '{rate}'...")
    communicate = edge_tts.Communicate(text, voice, rate=rate)
    words = []
    sentence_words = []
    audio_data = bytearray()
    
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_data.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            start_s = chunk["offset"] / 10_000_000.0
            dur_s = chunk["duration"] / 10_000_000.0
            words.append({
                "word": chunk["text"],
                "s": round(start_s, 3),
                "e": round(start_s + dur_s, 3)
            })
        elif chunk["type"] == "SentenceBoundary":
            sent_text = chunk["text"]
            sent_start = chunk["offset"] / 10_000_000.0
            sent_dur = chunk["duration"] / 10_000_000.0
            sent_words = sent_text.split()
            total_chars = max(1, sum(len(w) for w in sent_words))
            
            cur_t = sent_start
            for w in sent_words:
                w_dur = (len(w) / total_chars) * sent_dur
                sentence_words.append({
                    "word": w,
                    "s": round(cur_t, 3),
                    "e": round(cur_t + w_dur, 3)
                })
                cur_t += w_dur

    # Edge TTS can emit both event types; WordBoundary is the precise source.
    # Use SentenceBoundary estimates only when precise word events are absent.
    if not words:
        words = sentence_words
    words.sort(key=lambda item: (item["s"], item["e"]))

    temp_mp3 = out_wav_path.replace(".wav", ".mp3")
    with open(temp_mp3, "wb") as f:
        f.write(audio_data)
        
    os.system(f'ffmpeg -y -i "{temp_mp3}" -ar 48000 -ac 2 -sample_fmt s16 "{out_wav_path}" >nul 2>&1')
    if os.path.exists(temp_mp3) and temp_mp3 != out_wav_path:
        os.remove(temp_mp3)
        
    with open(out_words_path, "w", encoding="utf-8") as f:
        json.dump(words, f, indent=2)
        
    # Get audio duration via ffprobe
    import subprocess
    cmd = f'ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "{out_wav_path}"'
    dur = float(subprocess.check_output(cmd, shell=True).decode().strip())
    print(f"Generated voice: {out_wav_path} (Duration: {dur:.2f}s, {len(words)} words)")
    return dur

if __name__ == "__main__":
    text = sys.argv[1] if len(sys.argv) > 1 else ""
    wav = sys.argv[2] if len(sys.argv) > 2 else "out/test.wav"
    words_file = sys.argv[3] if len(sys.argv) > 3 else "out/test_words.json"
    rate = sys.argv[4] if len(sys.argv) > 4 else "-4%"
    voice = sys.argv[5] if len(sys.argv) > 5 else VOICE
    asyncio.run(generate_speech(text, wav, words_file, voice=voice, rate=rate))
