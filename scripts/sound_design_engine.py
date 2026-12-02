#!/usr/bin/env python3
"""
BlunderLab Studios: Cinematic Foley SFX, Dramatic Underscore & Broadcast Mastering Engine
Inspired by viral animated explainer sound design:
- Act-aware atmospheric synth underscore (sub drone, pulsing tension, dramatic drop before climax, finale thud)
- Word-synced & visual-synced layered stereo Foley (metallic clangs w/ reverb tail, crisp snaps, rushing flood torrents,
  deep seismic crashes, crowd laughs/murmurs, howling wind, whoosh pans)
- Clean RMS sidechain ducking under narration + two-pass EBU R128 mastering (-14.5 LUFS)
"""

import json
import math
import re
import subprocess
import sys
import wave
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import numpy as np
from scipy import signal

WORKSPACE = Path(__file__).resolve().parent.parent
SAMPLE_RATE = 48000
CHANNELS = 2
TARGET_LUFS = -14.5
TARGET_TP = -1.5
TARGET_LRA = 3.2


def _read_wav_float(wav_path: Path) -> Tuple[np.ndarray, float]:
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        ch = wf.getnchannels()
        n = wf.getnframes()
        raw = wf.readframes(n)
    arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if ch > 1:
        arr = arr.reshape(-1, ch)
    else:
        arr = np.repeat(arr[:, None], CHANNELS, axis=1)
    if arr.shape[1] != CHANNELS:
        arr = np.repeat(arr[:, :1], CHANNELS, axis=1)
    return arr, arr.shape[0] / float(sr)


def _write_wav_float(wav_path: Path, audio: np.ndarray) -> float:
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    clean = np.nan_to_num(audio, nan=0.0, posinf=0.95, neginf=-0.95)
    safe = np.tanh(clean * 0.96) / 0.96
    pcm = np.clip(safe * 32767.0, -32767.0, 32767.0).astype(np.int16)
    pcm = np.ascontiguousarray(pcm)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(CHANNELS)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())
    return pcm.shape[0] / float(SAMPLE_RATE)


def _bandpass(noise: np.ndarray, low_hz: float, high_hz: float, order: int = 3) -> np.ndarray:
    nyq = SAMPLE_RATE * 0.5
    lo = max(20.0, min(nyq - 120.0, low_hz)) / nyq
    hi = max(lo + 0.01, min(0.98, high_hz / nyq))
    sos = signal.butter(order, [lo, hi], btype="bandpass", output="sos")
    return signal.sosfilt(sos, noise)


def _lowpass(sig: np.ndarray, cutoff_hz: float, order: int = 3) -> np.ndarray:
    nyq = SAMPLE_RATE * 0.5
    wn = max(0.004, min(0.98, cutoff_hz / nyq))
    sos = signal.butter(order, wn, btype="lowpass", output="sos")
    return signal.sosfilt(sos, sig)


def _pink_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n).astype(np.float32)
    b, a = signal.butter(1, 0.06, btype="lowpass")
    pink = signal.lfilter(b, a, white)
    peak = max(1e-6, float(np.max(np.abs(pink))))
    return (pink / peak).astype(np.float32)


def _add_hall_tail(mono: np.ndarray, mix: float = 0.28) -> np.ndarray:
    """Adds crisp stereo-like comb/early-reflection tail so metallic clangs & booms sound physical."""
    n = len(mono)
    out = mono.copy()
    for delay_ms, decay in [(31, 0.42), (59, 0.30), (97, 0.21), (151, 0.14)]:
        d = int(delay_ms * SAMPLE_RATE / 1000)
        if d < n:
            out[d:] += _lowpass(mono[:-d], 2400.0) * (decay * mix)
    return out / max(1e-5, float(np.max(np.abs(out))))


def _place_mono_event(buf: np.ndarray, start_sec: float, mono: np.ndarray, gain: float = 0.5, pan: float = 0.0) -> None:
    if len(mono) == 0:
        return
    idx = int(round(start_sec * SAMPLE_RATE))
    if idx >= buf.shape[0] or idx + len(mono) <= 0:
        return
    src_start = max(0, -idx)
    dst_start = max(0, idx)
    copy_len = min(len(mono) - src_start, buf.shape[0] - dst_start)
    if copy_len <= 0:
        return
    clip = mono[src_start : src_start + copy_len] * gain
    pan_l = math.sqrt(0.5 * (1.0 - max(-0.85, min(0.85, pan))))
    pan_r = math.sqrt(0.5 * (1.0 + max(-0.85, min(0.85, pan))))
    buf[dst_start : dst_start + copy_len, 0] += clip * pan_l
    buf[dst_start : dst_start + copy_len, 1] += clip * pan_r


def _synth_whoosh(duration: float, pitch_peak: float, rng: np.random.Generator) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.maximum(0.0, np.sin(np.pi * t)) ** 1.7
    noise = _bandpass(rng.standard_normal(n).astype(np.float32), 280.0, pitch_peak)
    sweep = np.sin(2.0 * np.pi * (140.0 + 420.0 * env) * (t * duration)) * 0.16
    return (noise * 0.85 + sweep) * env / max(1e-5, float(np.max(np.abs((noise * 0.85 + sweep) * env))))


def _synth_metallic_clang(duration: float = 0.85, base_hz: float = 640.0, rng: Optional[np.random.Generator] = None) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, duration, n, dtype=np.float32)
    # Inharmonic metallic bell partials
    sig = np.zeros(n, dtype=np.float32)
    for ratio, amp, decay in [(1.0, 0.55, 5.5), (2.41, 0.38, 8.2), (3.85, 0.25, 11.5), (5.92, 0.16, 15.0)]:
        sig += amp * np.sin(2.0 * np.pi * (base_hz * ratio) * t) * np.exp(-t * decay)
    if rng is not None:
        strike = _bandpass(rng.standard_normal(n).astype(np.float32), 1400.0, 5200.0) * np.exp(-t * 48.0)
        sig += strike * 0.45
    return _add_hall_tail(sig, mix=0.45)


def _synth_snap_crack(rng: np.random.Generator) -> np.ndarray:
    n = int(0.32 * SAMPLE_RATE)
    t = np.linspace(0.0, 0.32, n, dtype=np.float32)
    crack = _bandpass(rng.standard_normal(n).astype(np.float32), 900.0, 6800.0) * np.exp(-t * 42.0)
    punch = np.sin(2.0 * np.pi * (240.0 * np.exp(-t * 25.0) + 55.0) * t) * np.exp(-t * 22.0)
    return _add_hall_tail(crack * 0.85 + punch * 0.55, mix=0.32)


def _synth_impact(duration: float, deep_hz: float, crunch: float, rng: np.random.Generator) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, duration, n, dtype=np.float32)
    freq = deep_hz * np.exp(-t * 11.0) + 34.0
    phase = 2.0 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    sub = np.sin(phase) * np.exp(-t * 4.8)
    rumble = _lowpass(_pink_noise(n, rng), 260.0) * np.exp(-t * 2.6)
    burst = _bandpass(rng.standard_normal(n).astype(np.float32), 260.0, 2800.0) * np.exp(-t * 9.5)
    return _add_hall_tail(sub * 0.72 + rumble * 0.48 + burst * crunch, mix=0.35)


def _synth_creak(duration: float) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, duration, n, dtype=np.float32)
    mod = np.sin(2.0 * np.pi * (12.0 + 7.0 * np.sin(2.0 * np.pi * 2.1 * t)) * t)
    carrier = np.sin(2.0 * np.pi * (78.0 + 34.0 * np.sin(2.0 * np.pi * 1.15 * t)) * t + 3.2 * mod)
    env = np.maximum(0.0, np.sin(np.pi * (t / max(0.01, duration)))) ** 0.75
    out = _lowpass(carrier, 1100.0) * env
    return _add_hall_tail(out, mix=0.25)


def _synth_fluid_surge(duration: float, rng: np.random.Generator) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.maximum(0.0, np.sin(np.pi * t)) ** 0.55
    pink = _pink_noise(n, rng)
    rumble = _bandpass(pink, 75.0, 380.0)
    roar = _bandpass(rng.standard_normal(n).astype(np.float32), 420.0, 1950.0) * (0.45 + 0.35 * np.sin(2 * np.pi * 2.8 * t))
    out = (rumble * 0.85 + roar * 0.5) * env
    return out / max(1e-5, float(np.max(np.abs(out))))


def _synth_steam_or_wind(duration: float, hi_band: bool, rng: np.random.Generator) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, 1.0, n, dtype=np.float32)
    env = np.maximum(0.0, np.sin(np.pi * t)) ** 0.75
    raw = rng.standard_normal(n).astype(np.float32)
    filtered = _bandpass(raw, 1100.0, 4400.0) if hi_band else _bandpass(raw, 240.0, 880.0)
    howl = np.sin(2.0 * np.pi * (310.0 + 85.0 * np.sin(2.0 * np.pi * 0.7 * t)) * (t * duration)) * 0.14
    out = (filtered + (0.0 if hi_band else howl)) * env
    return out / max(1e-5, float(np.max(np.abs(out))))


def _synth_crowd_reaction(duration: float, is_laugh: bool, rng: np.random.Generator) -> np.ndarray:
    n = max(16, int(duration * SAMPLE_RATE))
    t = np.linspace(0.0, duration, n, dtype=np.float32)
    voices = np.zeros(n, dtype=np.float32)
    for k in range(5):
        pulse_rate = 5.5 + k * 0.7 if is_laugh else 2.2 + k * 0.4
        mod = np.maximum(0.0, np.sin(2.0 * np.pi * pulse_rate * t + k)) ** (2 if is_laugh else 1)
        formant = _bandpass(rng.standard_normal(n).astype(np.float32), 360.0 + k * 90, 1300.0 + k * 150)
        voices += formant * mod * 0.28
    env = np.maximum(0.0, np.sin(np.pi * (t / max(0.01, duration)))) ** 0.65
    return _add_hall_tail(voices * env, mix=0.35)


def _synth_clock_tick() -> np.ndarray:
    n = int(0.09 * SAMPLE_RATE)
    t = np.linspace(0.0, 0.09, n, dtype=np.float32)
    sig = np.sin(2.0 * np.pi * 1450.0 * t) * np.exp(-t * 65.0) + np.sin(2.0 * np.pi * 620.0 * t) * np.exp(-t * 48.0) * 0.5
    return sig / max(1e-5, float(np.max(np.abs(sig))))


def _build_cinematic_underscore(total_samples: int, scenes: List[Dict], rng: np.random.Generator) -> np.ndarray:
    """
    Synthesizes an atmospheric cinematic narrative score:
    - Low warm mysterious drone + sparse subtle investigative pulse (never a monotonous toy loop!)
    - Brief dramatic silence drop right at catastrophe impact entry before epic swelling bass/strings
    - Deep resonant bass thud at conclusion
    """
    music = np.zeros((total_samples, CHANNELS), dtype=np.float32)
    total_dur = total_samples / float(SAMPLE_RATE)
    t_all = np.linspace(0.0, total_dur, total_samples, dtype=np.float32)

    # Harmonic chord roots following D Minor dramatic arc
    root_curve = np.full(total_samples, 73.42, dtype=np.float32)  # D2
    intensity_curve = np.full(total_samples, 0.55, dtype=np.float32)

    for idx, sc in enumerate(scenes):
        s0 = max(0, min(total_samples - 1, int(float(sc.get("startTime", 0.0)) * SAMPLE_RATE)))
        s1 = max(s0 + 1, min(total_samples, int(float(sc.get("endTime", total_dur)) * SAMPLE_RATE)))
        sd = sc.get("soundDesign") or {}
        mood = str(sd.get("musicMood", "")).lower()
        effects = sc.get("sceneEffects") or []
        has_danger = any(e.get("kind") in ("fluid_surge", "structural_collapse", "fire_plume", "debris_burst", "rising_flood", "shockwave_ring") for e in effects)

        # Modulate tension & harmonic progression per act
        prog = idx / max(1, len(scenes) - 1)
        chord_hz = [73.42, 65.41, 58.27, 55.00][min(3, int(prog * 4))]
        root_curve[s0:s1] = chord_hz

        if has_danger or "catastrophe" in mood or "panic" in mood:
            intensity_curve[s0:s1] = 1.0
            # Brief 0.20s dramatic hush drop at start of climax scene so impact SFX punches cleanly!
            drop_len = min(s1 - s0, int(0.20 * SAMPLE_RATE))
            intensity_curve[s0 : s0 + drop_len] = 0.08
        elif "tension" in mood or 0.3 <= prog <= 0.72:
            intensity_curve[s0:s1] = 0.78
        elif prog > 0.85 or "resolution" in mood:
            intensity_curve[s0:s1] = 0.70

    # Smooth intensity transitions (20ms window average)
    k_smooth = int(0.025 * SAMPLE_RATE)
    intensity_smooth = np.convolve(intensity_curve, np.ones(k_smooth, dtype=np.float32) / k_smooth, mode="same")

    # Warm rich sawtooth-filtered cinematic pad + sub octave drone
    phase_root = 2.0 * np.pi * np.cumsum(root_curve) / SAMPLE_RATE
    pad_l = (
        np.sin(phase_root) * 0.42
        + np.sin(phase_root * 1.498) * 0.25
        + np.sin(phase_root * 2.0 + 0.3) * 0.14
        + np.sin(phase_root * 3.0 + np.sin(2.0 * np.pi * 0.25 * t_all)) * 0.08
    )
    pad_r = (
        np.sin(phase_root + 0.15) * 0.42
        + np.sin(phase_root * 1.498 + 0.4) * 0.25
        + np.sin(phase_root * 2.0 - 0.3) * 0.14
        + np.sin(phase_root * 3.0 + np.cos(2.0 * np.pi * 0.25 * t_all)) * 0.08
    )
    pad_l = _lowpass(pad_l, 480.0) * intensity_smooth * 0.42
    pad_r = _lowpass(pad_r, 480.0) * intensity_smooth * 0.42
    music[:, 0] += pad_l
    music[:, 1] += pad_r

    # Subtle rhythmic heartbeat/ticking pulse during rising tension & climax
    beat_sec = 60.0 / 116.0  # 0.517s grounded cinematic pulse
    t = 0.0
    step = 0
    while t < total_dur - 0.4:
        sample_i = min(total_samples - 1, int(t * SAMPLE_RATE))
        cur_int = float(intensity_smooth[sample_i])
        if cur_int >= 0.72 and step % 2 == 0:
            pulse = _synth_impact(0.18, 82.0, 0.06, rng)
            _place_mono_event(music, t, pulse, gain=0.22 * cur_int, pan=0.0)
        elif cur_int >= 0.68 and step % 2 == 1:
            _place_mono_event(music, t, _synth_clock_tick(), gain=0.10, pan=-0.15 if step % 4 == 1 else 0.15)
        step += 1
        t = step * (beat_sec * 0.5)

    # Final cinematic bass drop near conclusion
    if total_dur > 4.0:
        _place_mono_event(music, max(0.0, total_dur - 1.25), _synth_impact(1.1, 78.0, 0.12, rng), gain=0.45, pan=0.0)

    # Subtle ambient air bed so RMS never collapses to hard digital zero
    air = _pink_noise(total_samples, rng) * 0.014
    music[:, 0] += air
    music[:, 1] += air
    return music


def _compute_voice_duck_gain(voice: np.ndarray) -> np.ndarray:
    mono = np.max(np.abs(voice), axis=1)
    hop = int(0.020 * SAMPLE_RATE)
    n_blocks = max(1, len(mono) // hop)
    trimmed = mono[: n_blocks * hop].reshape(n_blocks, hop)
    block_rms = np.sqrt(np.mean(trimmed ** 2, axis=1))

    speech_mask = (block_rms > 0.016).astype(np.float32)
    env = np.zeros(n_blocks, dtype=np.float32)
    cur = 0.0
    for i in range(n_blocks):
        target = speech_mask[i]
        coeff = 0.65 if target > cur else 0.12
        cur = cur + coeff * (target - cur)
        env[i] = cur

    # Duck score cleanly under narration (-19 dB), swell up slightly in gaps (-11 dB)
    gain_blocks = 0.30 - 0.19 * env
    gain_full = np.repeat(gain_blocks, hop)
    if len(gain_full) < len(mono):
        gain_full = np.pad(gain_full, (0, len(mono) - len(gain_full)), mode="edge")
    return gain_full[: len(mono), None]


def _synthesize_scene_and_word_sfx(
    total_samples: int,
    scenes: List[Dict],
    words: List[Dict],
    rng: np.random.Generator,
) -> np.ndarray:
    sfx_buf = np.zeros((total_samples, CHANNELS), dtype=np.float32)
    total_dur = total_samples / float(SAMPLE_RATE)

    # 1. Word-exact Foley triggers (matches spoken moments like "clang", "snap", "laughed", "tsunami", "crash")
    last_word_sfx_t = -1.0
    for w in words:
        wt = re.sub(r"[^a-z]", "", str(w.get("word", "")).lower())
        ts = float(w.get("s", 0.0))
        if ts - last_word_sfx_t < 0.75:
            continue
        if wt in ("snap", "snapped", "crack", "cracked", "gunshot", "broke", "ripped"):
            _place_mono_event(sfx_buf, ts, _synth_snap_crack(rng), gain=0.42, pan=0.0)
            last_word_sfx_t = ts
        elif wt in ("clang", "clink", "bell", "dropped", "fell", "metal", "rivet", "rivets"):
            _place_mono_event(sfx_buf, ts, _synth_metallic_clang(0.75, 720.0, rng), gain=0.28, pan=0.15)
            last_word_sfx_t = ts
        elif wt in ("laugh", "laughed", "laughing", "mocked", "chuckled"):
            _place_mono_event(sfx_buf, ts, _synth_crowd_reaction(1.3, True, rng), gain=0.24, pan=0.0)
            last_word_sfx_t = ts
        elif wt in ("tsunami", "wave", "flood", "molasses", "water", "surge", "roared"):
            _place_mono_event(sfx_buf, ts, _synth_fluid_surge(1.5, rng), gain=0.34, pan=-0.1)
            last_word_sfx_t = ts
        elif wt in ("explosion", "rubble", "collapse", "collapsed", "earthquake", "crash", "plunged", "thunder"):
            _place_mono_event(sfx_buf, ts, _synth_impact(1.1, 92.0, 0.55, rng), gain=0.45, pan=0.0)
            last_word_sfx_t = ts

    # 2. Scene transitions & visual sceneEffects
    for idx, sc in enumerate(scenes):
        s0 = float(sc.get("startTime", 0.0))
        s1 = float(sc.get("endTime", s0 + 5.0))
        dur = max(0.5, s1 - s0)

        if idx > 0:
            tr_type = str((sc.get("transition") or {}).get("type", "whip_pan")).lower()
            if tr_type in ("whip_pan", "zoom_punch", "smoke_wipe", "dissolve"):
                whoosh = _synth_whoosh(0.26, 2200.0 if tr_type == "whip_pan" else 1450.0, rng)
                _place_mono_event(sfx_buf, max(0.0, s0 - 0.08), whoosh, gain=0.24, pan=0.18 if idx % 2 == 0 else -0.18)
            if tr_type == "zoom_punch":
                _place_mono_event(sfx_buf, max(0.0, s0 - 0.03), _synth_impact(0.22, 118.0, 0.25, rng), gain=0.30, pan=0.0)

        for ef_idx, ef in enumerate(sc.get("sceneEffects") or []):
            kind = str(ef.get("kind", "")).lower()
            start_f = float(ef.get("startFraction", 0.1))
            end_f = float(ef.get("endFraction", 0.92))
            ef_t = s0 + dur * start_f
            ef_dur = max(0.45, min(dur * (end_f - start_f), 4.2))
            pan = -0.22 if ef_idx % 2 == 0 else 0.22

            if kind in ("fluid_surge", "rising_flood", "liquid_leak"):
                _place_mono_event(sfx_buf, ef_t, _synth_fluid_surge(ef_dur, rng), gain=0.36, pan=pan)
            elif kind in ("structural_collapse", "debris_burst", "shockwave_ring"):
                _place_mono_event(sfx_buf, ef_t, _synth_impact(min(1.25, ef_dur), 96.0, 0.58, rng), gain=0.42, pan=0.0)
            elif kind in ("fire_plume", "steam_vent", "smoke_billow"):
                _place_mono_event(sfx_buf, ef_t, _synth_steam_or_wind(ef_dur, hi_band=(kind == "steam_vent"), rng=rng), gain=0.25, pan=pan)
            elif kind in ("freeze_frost", "falling_snow"):
                _place_mono_event(sfx_buf, ef_t, _synth_steam_or_wind(ef_dur, hi_band=False, rng=rng), gain=0.18, pan=0.0)

        sd = sc.get("soundDesign") or {}
        foley_list = sd.get("foleySfx") or []
        if isinstance(foley_list, str):
            foley_list = [x.strip() for x in foley_list.split(",") if x.strip()]
        for f_idx, f_desc in enumerate(foley_list[:3]):
            fl = str(f_desc).lower()
            t_hit = min(total_dur - 0.15, s0 + dur * (0.15 + f_idx * 0.28))
            if any(k in fl for k in ["creak", "groan", "strain", "metal", "rivet", "stress"]):
                _place_mono_event(sfx_buf, t_hit, _synth_creak(0.75), gain=0.26, pan=-0.2)
            elif any(k in fl for k in ["laugh", "mock", "crowd", "chatter"]):
                _place_mono_event(sfx_buf, t_hit, _synth_crowd_reaction(1.1, "laugh" in fl or "mock" in fl, rng), gain=0.22, pan=0.0)
            elif any(k in fl for k in ["clink", "clang", "bell", "gauge", "tick"]):
                _place_mono_event(sfx_buf, t_hit, _synth_metallic_clang(0.65, 680.0, rng), gain=0.24, pan=0.15)
            elif any(k in fl for k in ["snap", "crack", "gunshot"]):
                _place_mono_event(sfx_buf, t_hit, _synth_snap_crack(rng), gain=0.38, pan=0.0)
            elif any(k in fl for k in ["roar", "wave", "flood", "surge", "splash", "pour", "syrup", "liquid"]):
                _place_mono_event(sfx_buf, t_hit, _synth_fluid_surge(min(1.8, dur * 0.6), rng), gain=0.30, pan=0.15)
            elif any(k in fl for k in ["boom", "rupture", "collapse", "crash", "slam", "impact", "explode"]):
                _place_mono_event(sfx_buf, t_hit, _synth_impact(0.85, 95.0, 0.55, rng), gain=0.38, pan=0.0)
            elif any(k in fl for k in ["wind", "blizzard", "howl", "steam", "hiss", "fire"]):
                _place_mono_event(sfx_buf, t_hit, _synth_steam_or_wind(min(1.5, dur * 0.5), hi_band=("steam" in fl or "hiss" in fl), rng=rng), gain=0.22, pan=0.2)

    return sfx_buf


def master_project_audio(
    voice_wav_path: str,
    project_json_path: str,
    out_master_wav_path: str,
) -> Dict:
    voice_p = Path(voice_wav_path)
    out_p = Path(out_master_wav_path)
    voice_pcm, exact_dur = _read_wav_float(voice_p)
    n_samples = voice_pcm.shape[0]

    scenes: List[Dict] = []
    words: List[Dict] = []
    proj_p = Path(project_json_path)
    if proj_p.exists():
        with open(proj_p, "r", encoding="utf-8") as f:
            pdata = json.load(f)
            proj = pdata.get("project", pdata)
            scenes = proj.get("scenes", [])
            words = proj.get("wordsTimeline", [])

    rng = np.random.default_rng(seed=4207)
    music_bed = _build_cinematic_underscore(n_samples, scenes, rng)
    duck_gain = _compute_voice_duck_gain(voice_pcm)
    sfx_bed = _synthesize_scene_and_word_sfx(n_samples, scenes, words, rng)

    raw_mix = voice_pcm * 1.0 + music_bed * duck_gain + sfx_bed * 0.78
    raw_mix = np.nan_to_num(raw_mix, nan=0.0, posinf=0.95, neginf=-0.95)
    peak = max(1e-4, float(np.max(np.abs(raw_mix))))
    if peak > 0.74:
        raw_mix = raw_mix * (0.74 / peak)

    raw_tmp = out_p.with_suffix(".raw_mix.wav")
    _write_wav_float(raw_tmp, raw_mix)

    p1 = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(raw_tmp),
            "-af", f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
    )
    stderr_txt = p1.stderr or ""
    json_start = stderr_txt.rfind("{")
    json_end = stderr_txt.rfind("}")
    norm_filter = f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}"
    if json_start != -1 and json_end > json_start:
        try:
            stats = json.loads(stderr_txt[json_start : json_end + 1])
            norm_filter = (
                f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA}:linear=true"
                f":measured_I={stats['input_i']}"
                f":measured_LRA={stats['input_lra']}"
                f":measured_TP={stats['input_tp']}"
                f":measured_thresh={stats['input_thresh']}"
                f":offset={stats['target_offset']}"
            )
        except Exception:
            pass

    out_p.parent.mkdir(parents=True, exist_ok=True)
    res_ln = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(raw_tmp),
            "-af", f"{norm_filter},apad=pad_dur=0.05",
            "-t", f"{exact_dur:.6f}",
            "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-sample_fmt", "s16",
            str(out_p),
        ],
        capture_output=True,
        text=True,
    )
    if res_ln.returncode != 0:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(raw_tmp),
                "-af", f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA={TARGET_LRA},apad=pad_dur=0.05",
                "-t", f"{exact_dur:.6f}",
                "-ar", str(SAMPLE_RATE), "-ac", str(CHANNELS), "-sample_fmt", "s16",
                str(out_p),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )

    if raw_tmp.exists():
        raw_tmp.unlink()

    print(f"🔊 Cinematic Sound Design Mastered ({TARGET_LUFS} LUFS target): {out_p} ({exact_dur:.3f}s)")
    return {"path": str(out_p), "duration": round(exact_dur, 3), "target_lufs": TARGET_LUFS}


if __name__ == "__main__":
    v_wav = sys.argv[1] if len(sys.argv) > 1 else str(WORKSPACE / "out" / "master_voice_track.wav")
    p_json = sys.argv[2] if len(sys.argv) > 2 else str(WORKSPACE / "out" / "active_props.json")
    out_wav = sys.argv[3] if len(sys.argv) > 3 else str(WORKSPACE / "out" / "master_audio_track.wav")
    master_project_audio(v_wav, p_json, out_wav)
