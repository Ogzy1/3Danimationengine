#!/usr/bin/env python3
"""
BlunderLab Studios: Universal Dynamic Voice Engine (AES-3.0)
Completely data-driven, zero-hardcoding voice casting and sample-accurate audio synthesis.
- Collision-Free Voice Allocation for any cast size or character traits.
- Real-Time Emotion & Tension Modulation (pitch + rate offsets per beat).
- Master Narrator Anchor: 'en-US-AvaNeural' tuned to brisk animated-explainer pace (~208-218 WPM).
- Sample-Exact Word & Beat Synchronization: trims trailing/leading dead air and compresses >110ms
  internal pauses directly in PCM while mathematically remapping WordBoundary timestamps so captions
  never drift and ffmpeg silencedetect (>0.15s) stays at zero.
- Adaptive WPM Guard: gently applies pitch-preserving atempo ONLY if overall pace drifts outside
  [202, 224] WPM, rescaling all timestamps identically.
"""

import asyncio
import bisect
import json
import os
import re
import subprocess
import sys
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import edge_tts
import numpy as np

WORKSPACE = Path(__file__).resolve().parent.parent
SAMPLE_RATE = 48000
CHANNELS = 2
INTER_BEAT_PAUSE_SEC = 0.105  # Natural breathing gap (< 0.15s silence gate)
MAX_INTERNAL_SILENCE_SEC = 0.12
TARGET_WPM_MIN = 174.0
TARGET_WPM_MAX = 198.0
TARGET_WPM_IDEAL = 186.0

# Neural Voice Registry by Gender & Timbre — natural confident storytelling cadence (~185 WPM, never chipmunk-rushed)
NEURAL_VOICE_POOLS = {
    "female": [
        {"voice": "en-US-AvaNeural", "timbre": "warm_investigative", "base_rate": "+12%", "base_pitch": "+0Hz"},
        {"voice": "en-US-EmmaNeural", "timbre": "energetic_modern", "base_rate": "+13%", "base_pitch": "+1Hz"},
        {"voice": "en-GB-SoniaNeural", "timbre": "refined_documentary", "base_rate": "+10%", "base_pitch": "+0Hz"},
        {"voice": "en-US-JennyNeural", "timbre": "expressive_versatile", "base_rate": "+11%", "base_pitch": "+0Hz"},
        {"voice": "en-AU-NatashaNeural", "timbre": "crisp_outback", "base_rate": "+11%", "base_pitch": "+0Hz"},
        {"voice": "en-GB-LibbyNeural", "timbre": "warm_storyteller", "base_rate": "+10%", "base_pitch": "+0Hz"},
    ],
    "male": [
        {"voice": "en-US-GuyNeural", "timbre": "dynamic_agile", "base_rate": "+13%", "base_pitch": "+1Hz"},
        {"voice": "en-GB-RyanNeural", "timbre": "formal_commanding", "base_rate": "+9%", "base_pitch": "+1Hz"},
        {"voice": "en-US-AndrewNeural", "timbre": "intellectual_clear", "base_rate": "+11%", "base_pitch": "+0Hz"},
        {"voice": "en-US-DavisNeural", "timbre": "textured_vintage", "base_rate": "+10%", "base_pitch": "-2Hz"},
        {"voice": "en-AU-WilliamNeural", "timbre": "rugged_outback", "base_rate": "+11%", "base_pitch": "+1Hz"},
        {"voice": "en-GB-ThomasNeural", "timbre": "deep_authoritative", "base_rate": "+8%", "base_pitch": "-3Hz"},
        {"voice": "en-US-ChristopherNeural", "timbre": "calm_grounded", "base_rate": "+10%", "base_pitch": "-1Hz"},
    ],
}

# Emotion modulation table: (rate_percent_delta, pitch_hz_delta)
EMOTION_MODULATION: Dict[str, Tuple[int, int]] = {
    "shocked": (+10, +5),
    "frightened": (+12, +6),
    "excited": (+8, +3),
    "triumphant": (+6, +3),
    "confident": (+3, +1),
    "panicked": (+12, +6),
    "panicking": (+12, +6),
    "alarmed": (+9, +4),
    "neutral": (0, 0),
    "cautious": (-4, -2),
    "suspicious": (-3, -2),
    "exhausted": (-6, -3),
}


def _read_wav_int16(wav_path: Path) -> np.ndarray:
    with wave.open(str(wav_path), "rb") as wf:
        n_frames = wf.getnframes()
        n_ch = wf.getnchannels()
        raw = wf.readframes(n_frames)
    arr = np.frombuffer(raw, dtype=np.int16)
    if n_ch > 1:
        arr = arr.reshape(-1, n_ch)
    else:
        arr = np.repeat(arr[:, None], CHANNELS, axis=1)
    return arr


def _write_wav_int16(wav_path: Path, pcm: np.ndarray) -> float:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    pcm_c = np.ascontiguousarray(np.clip(pcm, -32767, 32767).astype(np.int16))
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm_c.tobytes())
    return pcm_c.shape[0] / float(SAMPLE_RATE)


def _tighten_pcm_and_remap_words(
    pcm: np.ndarray,
    words: List[Dict],
    win_ms: int = 10,
    silence_thresh: int = 175,
) -> Tuple[np.ndarray, List[Dict], float]:
    """
    Removes Edge-TTS leading/trailing padding and compresses internal pauses longer
    than MAX_INTERNAL_SILENCE_SEC down to MAX_INTERNAL_SILENCE_SEC in 10ms frames,
    remapping every word start/end timestamp identically so audio <-> caption sync stays 0ms drift.
    """
    win_samples = int(SAMPLE_RATE * win_ms / 1000)
    n_wins = pcm.shape[0] // win_samples
    if n_wins < 4:
        dur = pcm.shape[0] / float(SAMPLE_RATE)
        return pcm, words, dur

    usable = pcm[: n_wins * win_samples]
    mono_peak = np.max(np.abs(usable), axis=1).reshape(n_wins, win_samples).max(axis=1)
    active_idxs = np.where(mono_peak > silence_thresh)[0]

    if len(active_idxs) == 0:
        dur = pcm.shape[0] / float(SAMPLE_RATE)
        return pcm, words, dur

    first_active = max(0, int(active_idxs[0]) - 1)  # preserve 10ms attack breath
    last_active = min(n_wins - 1, int(active_idxs[-1]) + 2)  # preserve 20ms tail decay

    max_quiet_wins = max(3, int(round((MAX_INTERNAL_SILENCE_SEC * 1000) / win_ms)))
    kept_win_indices: List[int] = []
    # Map old_time -> new_time piecewise via kept windows
    orig_points: List[float] = []
    new_points: List[float] = []

    w_idx = first_active
    while w_idx <= last_active:
        if mono_peak[w_idx] > silence_thresh:
            run_start = w_idx
            while w_idx <= last_active and mono_peak[w_idx] > silence_thresh:
                kept_win_indices.append(w_idx)
                w_idx += 1
        else:
            q_start = w_idx
            while w_idx <= last_active and mono_peak[w_idx] <= silence_thresh:
                w_idx += 1
            q_len = w_idx - q_start
            keep_n = min(q_len, max_quiet_wins)
            half_a = keep_n // 2
            half_b = keep_n - half_a
            for k in range(half_a):
                kept_win_indices.append(q_start + k)
            for k in range(half_b):
                kept_win_indices.append(w_idx - half_b + k)

    # Assemble tight PCM with 3ms micro-crossfade only across compressed jumps
    fade_n = min(144, win_samples // 2)
    chunks: List[np.ndarray] = []
    out_cursor = 0
    for idx_pos, ow in enumerate(kept_win_indices):
        chunk = usable[ow * win_samples : (ow + 1) * win_samples].copy()
        if idx_pos > 0 and kept_win_indices[idx_pos - 1] != ow - 1:
            # Smooth splice transition
            ramp = np.linspace(0.0, 1.0, fade_n)[:, None]
            chunks[-1][-fade_n:] = (chunks[-1][-fade_n:] * (1.0 - ramp)).astype(np.int16)
            chunk[:fade_n] = (chunk[:fade_n] * ramp).astype(np.int16)
        chunks.append(chunk)
        orig_points.append(ow * win_ms / 1000.0)
        new_points.append(out_cursor * win_ms / 1000.0)
        out_cursor += 1

    # Add end boundary
    orig_points.append((last_active + 1) * win_ms / 1000.0)
    new_points.append(out_cursor * win_ms / 1000.0)

    tight_pcm = np.vstack(chunks)
    tight_dur = tight_pcm.shape[0] / float(SAMPLE_RATE)

    def remap(t_sec: float) -> float:
        if not orig_points:
            return max(0.0, min(tight_dur, t_sec))
        if t_sec <= orig_points[0]:
            return 0.0
        if t_sec >= orig_points[-1]:
            return tight_dur
        pos = bisect.bisect_right(orig_points, t_sec) - 1
        pos = max(0, min(pos, len(orig_points) - 2))
        o0, o1 = orig_points[pos], orig_points[pos + 1]
        n0, n1 = new_points[pos], new_points[pos + 1]
        if o1 <= o0:
            return n0
        frac = (t_sec - o0) / (o1 - o0)
        return max(0.0, min(tight_dur, n0 + frac * (n1 - n0)))

    remapped_words: List[Dict] = []
    for w in words:
        ns = remap(float(w["s"]))
        ne = remap(float(w["e"]))
        if ne <= ns:
            ne = min(tight_dur, ns + 0.05)
        remapped_words.append({
            "word": w["word"],
            "s": round(ns, 3),
            "e": round(ne, 3),
        })

    return tight_pcm, remapped_words, tight_dur


class DynamicVoiceCaster:
    """Dynamically resolves character voices for ANY script with zero hardcoded story checks."""

    FEMALE_INDICATORS = {
        "she", "her", "mrs", "miss", "ms", "queen", "lady", "madam", "girl", "woman",
        "emma", "ava", "clara", "zora", "mary", "sarah", "elizabeth", "catherine", "victoria", "anna", "elena"
    }

    @classmethod
    def infer_gender(cls, name: str, description: str = "") -> str:
        text = f"{name} {description}".lower()
        words = set(re.findall(r"\b[a-z]+\b", text))
        if words & cls.FEMALE_INDICATORS:
            return "female"
        return "male"

    @classmethod
    def cast_project_characters(cls, characters: List[Dict]) -> Dict[str, Dict]:
        """Dynamically assigns a distinct voice to every character without collisions."""
        assigned_cast: Dict[str, Dict] = {
            "narrator": {
                "name": "Master Narrator",
                "voice": "en-US-AvaNeural",
                "base_rate": 12,
                "base_pitch": 0,
                "timbre": "investigative_suspense",
            }
        }
        used_voices = {"en-US-AvaNeural"}

        for char in characters:
            c_id = char.get("id", "character")
            name = char.get("name", c_id.title())

            if "voice" in char and char["voice"]:
                assigned_cast[c_id] = {
                    "name": name,
                    "voice": char["voice"],
                    "base_rate": int(char.get("rateOffset", 12)),
                    "base_pitch": int(char.get("pitchOffset", 0)),
                    "timbre": "custom_override",
                }
                used_voices.add(char["voice"])
                continue

            gender = char.get("gender") or cls.infer_gender(name, f"{char.get('archetype', '')} {char.get('role', '')}")
            pool = NEURAL_VOICE_POOLS.get(gender, NEURAL_VOICE_POOLS["male"])

            selected_profile = next((c for c in pool if c["voice"] not in used_voices), None)
            if not selected_profile:
                selected_profile = pool[len(assigned_cast) % len(pool)]

            used_voices.add(selected_profile["voice"])
            base_r = int(selected_profile["base_rate"].replace("%", "").replace("+", ""))
            base_p = int(selected_profile["base_pitch"].replace("Hz", "").replace("+", ""))

            assigned_cast[c_id] = {
                "name": name,
                "voice": selected_profile["voice"],
                "base_rate": base_r,
                "base_pitch": base_p,
                "timbre": selected_profile["timbre"],
            }

        return assigned_cast

    @classmethod
    def modulate_for_emotion(cls, base_rate: int, base_pitch: int, emotion: str) -> Tuple[str, str]:
        e_key = (emotion or "neutral").lower().strip()
        rate_delta, pitch_delta = EMOTION_MODULATION.get(e_key, (0, 0))
        final_rate = max(-10, min(55, base_rate + rate_delta))
        final_pitch = max(-12, min(12, base_pitch + pitch_delta))
        rate_str = f"+{final_rate}%" if final_rate >= 0 else f"{final_rate}%"
        pitch_str = f"+{final_pitch}Hz" if final_pitch >= 0 else f"{final_pitch}Hz"
        return rate_str, pitch_str


class DynamicVoiceEngine:
    """Master Audio Synthesizer: compiles any screenplay into a tightly-synced voice bed."""

    @staticmethod
    async def synthesize_speech_segment(
        text: str,
        out_wav: Path,
        voice: str,
        rate: str,
        pitch: str,
    ) -> Dict:
        out_wav.parent.mkdir(parents=True, exist_ok=True)
        temp_mp3 = out_wav.with_suffix(".temp.mp3")

        communicate = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
        audio_data = bytearray()
        word_events: List[Dict] = []
        sent_events: List[Dict] = []

        async for chunk in communicate.stream():
            ctype = chunk["type"]
            if ctype == "audio":
                audio_data.extend(chunk["data"])
            elif ctype == "WordBoundary":
                start_s = chunk["offset"] / 10_000_000.0
                dur_s = max(0.04, chunk["duration"] / 10_000_000.0)
                word_events.append({
                    "word": chunk["text"],
                    "s": round(start_s, 3),
                    "e": round(start_s + dur_s, 3),
                })
            elif ctype == "SentenceBoundary":
                sent_text = (chunk.get("text") or "").strip()
                sent_start = chunk["offset"] / 10_000_000.0
                sent_dur = max(0.08, chunk["duration"] / 10_000_000.0)
                sent_words = sent_text.split()
                total_chars = max(1, sum(len(w) for w in sent_words))
                cur_t = sent_start
                for w in sent_words:
                    w_dur = (len(w) / total_chars) * sent_dur
                    sent_events.append({
                        "word": w,
                        "s": round(cur_t, 3),
                        "e": round(cur_t + w_dur, 3),
                    })
                    cur_t += w_dur

        raw_words = word_events if word_events else sent_events
        raw_words.sort(key=lambda item: (item["s"], item["e"]))

        with open(temp_mp3, "wb") as f:
            f.write(audio_data)

        cmd = [
            "ffmpeg", "-y", "-i", str(temp_mp3),
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-sample_fmt", "s16",
            str(out_wav),
        ]
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

        if temp_mp3.exists():
            temp_mp3.unlink()

        raw_pcm = _read_wav_int16(out_wav)
        tight_pcm, tight_words, tight_dur = _tighten_pcm_and_remap_words(raw_pcm, raw_words)
        exact_dur = _write_wav_int16(out_wav, tight_pcm)

        return {
            "file": str(out_wav),
            "pcm": tight_pcm,
            "duration": exact_dur,
            "words": tight_words,
            "voice": voice,
            "rate": rate,
            "pitch": pitch,
        }

    @classmethod
    async def process_screenplay(
        cls,
        screenplay_path: str,
        out_audio_path: str,
        out_words_path: str,
        active_props_path: Optional[str] = None,
    ) -> float:
        with open(screenplay_path, "r", encoding="utf-8") as f:
            story = json.load(f)

        characters = []
        if active_props_path and Path(active_props_path).exists():
            with open(active_props_path, "r", encoding="utf-8") as pf:
                props_data = json.load(pf)
                characters = props_data.get("project", {}).get("characters", [])
        if not characters:
            characters = story.get("characters", [])

        cast = DynamicVoiceCaster.cast_project_characters(characters)
        print("\n🎭 DYNAMIC CHARACTER VOICE CASTING (Zero Hardcoding):")
        for cid, info in cast.items():
            print(f"   [{cid.upper()}]: {info['name']} -> {info['voice']} ({info['timbre']})")

        scenes = story.get("scenes", [])
        temp_dir = WORKSPACE / "out" / "temp_audio_beats"
        temp_dir.mkdir(parents=True, exist_ok=True)

        pcm_segments: List[np.ndarray] = []
        all_words: List[Dict] = []
        beat_timings: List[Dict] = []
        total_samples_written = 0
        pause_samples = int(round(INTER_BEAT_PAUSE_SEC * SAMPLE_RATE))
        pause_block = np.zeros((pause_samples, CHANNELS), dtype=np.int16)

        print(f"\n🎬 Processing {len(scenes)} narrative beats cleanly...")

        spoken_indices = [
            i for i, sc in enumerate(scenes)
            if (sc.get("narrationLine") or sc.get("spokenLine") or sc.get("spoken_line") or sc.get("narration_line") or sc.get("text") or "").strip()
        ]
        last_spoken_idx = spoken_indices[-1] if spoken_indices else -1

        for idx, sc in enumerate(scenes):
            num = idx + 1
            text = (
                sc.get("narrationLine")
                or sc.get("spokenLine")
                or sc.get("spoken_line")
                or sc.get("narration_line")
                or sc.get("text")
                or ""
            ).strip()
            if not text:
                continue

            speaker_id = sc.get("speakerId") or sc.get("speaker_id") or sc.get("speaker") or "narrator"
            actor_events = sc.get("actorEvents") or sc.get("actor_events") or []
            emotion = actor_events[0].get("emotion", "neutral") if actor_events else "neutral"

            char_profile = cast.get(speaker_id, cast["narrator"])
            rate, pitch = DynamicVoiceCaster.modulate_for_emotion(
                char_profile["base_rate"],
                char_profile["base_pitch"],
                emotion,
            )

            beat_wav = temp_dir / f"beat_{num}.wav"
            res = await cls.synthesize_speech_segment(
                text,
                beat_wav,
                voice=char_profile["voice"],
                rate=rate,
                pitch=pitch,
            )

            beat_start_s = total_samples_written / float(SAMPLE_RATE)
            seg_pcm = res["pcm"]
            pcm_segments.append(seg_pcm)
            total_samples_written += seg_pcm.shape[0]

            # Offset word timestamps using EXACT sample offset (zero drift!)
            for w in res["words"]:
                all_words.append({
                    "word": w["word"],
                    "s": round(beat_start_s + w["s"], 3),
                    "e": round(beat_start_s + w["e"], 3),
                })

            beat_audio_end_s = total_samples_written / float(SAMPLE_RATE)

            # Insert real PCM pause block between beats (except after last spoken beat)
            if idx != last_spoken_idx:
                pcm_segments.append(pause_block)
                total_samples_written += pause_samples

            beat_slot_end_s = total_samples_written / float(SAMPLE_RATE)
            beat_timings.append({
                "sceneIndex": idx,
                "sceneId": sc.get("id", f"scene_{num}"),
                "startTime": round(beat_start_s, 3),
                "speechEndTime": round(beat_audio_end_s, 3),
                "endTime": round(beat_slot_end_s, 3),
                "wordCount": len(text.split()),
            })

        if not pcm_segments:
            raise RuntimeError("No spoken narration/dialogue lines found in screenplay scenes.")

        master_pcm = np.vstack(pcm_segments)
        out_audio_p = Path(out_audio_path)
        total_dur = _write_wav_int16(out_audio_p, master_pcm)

        # Normalize global speaking pace into [TARGET_WPM_MIN, TARGET_WPM_MAX] if Edge-TTS drifts
        total_spoken_words = max(1, len(all_words))
        current_wpm = (total_spoken_words / total_dur) * 60.0 if total_dur > 0 else TARGET_WPM_IDEAL
        tempo_factor = 1.0
        if current_wpm < TARGET_WPM_MIN or current_wpm > TARGET_WPM_MAX:
            tempo_factor = max(0.84, min(1.26, TARGET_WPM_IDEAL / max(80.0, current_wpm)))
            print(f"⏱️ Adaptive Pacing Guard: measured {current_wpm:.1f} WPM -> applying pitch-safe atempo={tempo_factor:.3f}")
            pre_tempo_wav = out_audio_p.with_suffix(".pre_tempo.wav")
            out_audio_p.replace(pre_tempo_wav)
            subprocess.run(
                [
                    "ffmpeg", "-y", "-i", str(pre_tempo_wav),
                    "-af", f"atempo={tempo_factor:.5f}",
                    "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-sample_fmt", "s16",
                    str(out_audio_p),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=True,
            )
            if pre_tempo_wav.exists():
                pre_tempo_wav.unlink()

            probe_cmd = [
                "ffprobe", "-v", "error", "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1", str(out_audio_p),
            ]
            new_dur = float(subprocess.check_output(probe_cmd).decode().strip())
            scale_t = new_dur / max(0.01, total_dur)
            for w in all_words:
                w["s"] = round(w["s"] * scale_t, 3)
                w["e"] = round(min(new_dur, max(w["s"] + 0.04, w["e"] * scale_t)), 3)
            for bt in beat_timings:
                bt["startTime"] = round(bt["startTime"] * scale_t, 3)
                bt["speechEndTime"] = round(bt["speechEndTime"] * scale_t, 3)
                bt["endTime"] = round(bt["endTime"] * scale_t, 3)
            total_dur = new_dur
            current_wpm = (total_spoken_words / total_dur) * 60.0

        # Ensure contiguous beat timings starting at 0.0 and ending cleanly at total_dur
        if beat_timings:
            beat_timings[0]["startTime"] = 0.0
            for i in range(len(beat_timings) - 1):
                beat_timings[i + 1]["startTime"] = beat_timings[i]["endTime"]
            beat_timings[-1]["endTime"] = round(total_dur, 3)

        out_words_p = Path(out_words_path)
        out_words_p.parent.mkdir(parents=True, exist_ok=True)
        with open(out_words_p, "w", encoding="utf-8") as f:
            json.dump(all_words, f, indent=2)

        meta_path = out_audio_p.with_name("master_audio_meta.json")
        with open(meta_path, "w", encoding="utf-8") as mf:
            json.dump(
                {
                    "totalDuration": round(total_dur, 3),
                    "wordsCount": len(all_words),
                    "actualWpm": round(current_wpm, 1),
                    "tempoFactor": round(tempo_factor, 4),
                    "beatTimings": beat_timings,
                },
                mf,
                indent=2,
            )

        print(f"\n🎉 Master Voice Track Generated: {out_audio_path}")
        print(f"⏱️ Duration: {total_dur:.3f}s | Words: {len(all_words)} | Pace: {current_wpm:.1f} WPM")
        print(f"📝 Subtitle Timeline: {out_words_path} & {meta_path}\n")
        return total_dur


if __name__ == "__main__":
    screenplay_file = sys.argv[1] if len(sys.argv) > 1 else str(WORKSPACE / "out" / "active_screenplay.json")
    props_file = sys.argv[2] if len(sys.argv) > 2 else str(WORKSPACE / "out" / "active_props.json")
    out_audio = sys.argv[3] if len(sys.argv) > 3 else str(WORKSPACE / "out" / "master_audio_track.wav")
    out_words = sys.argv[4] if len(sys.argv) > 4 else str(WORKSPACE / "out" / "master_words_timeline.json")

    asyncio.run(
        DynamicVoiceEngine.process_screenplay(
            screenplay_file,
            out_audio,
            out_words,
            props_file,
        )
    )
