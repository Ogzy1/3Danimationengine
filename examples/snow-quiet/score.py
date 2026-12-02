"""Render the original Snow Quiet soundtrack. Requires NumPy, SciPy and FFmpeg.

python examples/snow-quiet/score.py [--voice auto|edge|windows] [--out DIR]
Auto uses the credential-free Edge voice, then offline Windows SAPI if unavailable.
"""

import argparse
import asyncio
import base64
from dataclasses import dataclass
import io
import json
from math import gcd
from pathlib import Path
import re
import subprocess
import sys
import wave

import numpy as np
from scipy import signal


SR = 48_000
DURATION = 60
FRAMES = SR * DURATION
EDGE_VOICE = "en-US-ChristopherNeural"
WINDOWS_VOICE = "Microsoft David Desktop"
DEFAULT_OUT = Path(__file__).resolve().parents[2] / "out" / "snow-quiet-audio"

# Text, Edge rate, then (first sample time, latest end, number of words or all).
SCRIPT = (
    ("Last night, this bell woke the village. This morning, it barely carried.", 6, ((1.10, 4.88, None),)),
    ("Before the snow, the stone courtyard threw the ringing right back at us.", 10, ((5.11, 6.06, 3), (7.39, 9.88, None))),
    ("By dawn, fresh powder covered every stone. Same bell. Same strike.", 3, ((10.18, 14.73, None),)),
    ("Listen to what happens to the tail.", 10, ((15.08, 16.83, None),)),
    ("The bell did not get weaker. We were still hearing it through the air.", 5, ((20.17, 24.82, None),)),
    ("What changed was the ground. Fresh snow is a loose pile of ice crystals.", 5, ((25.15, 29.80, None),)),
    ("Between the crystals are tiny, connected air pockets. Some of the sound goes inside.", 7, ((30.16, 34.82, None),)),
    ("As air wiggles through the narrow gaps, friction turns a little sound energy into heat.", 9, ((35.16, 39.83, None),)),
    ("That is why the echoes fade. Loose snow acts like a giant outdoor acoustic panel.", 9, ((40.15, 44.81, None),)),
    ("Pack it down, or let it freeze into a crust, and more sound can bounce back.", 9, ((45.16, 49.86, None),)),
    ("We left the bell alone after that. The village finally got to sleep in.", 4, ((50.15, 54.86, None),)),
    ("Only one thing ruined the quiet. My boots.", 8, ((55.10, 57.60, None),)),
)

BELLS = ((0.69, "powder", 0.46), (6.34, "stone", 1.0), (17.14, "powder", 1.0))
STEPS = (
    (11.80, 0.40, -0.24), (12.35, 0.49, -0.11), (12.90, 0.54, -0.23),
    (13.45, 0.60, 0.03), (14.00, 0.71, -0.08),
    (56.10, 0.87, -0.18), (56.92, 0.96, 0.15), (57.75, 1.16, -0.12), (58.58, 1.06, 0.19),
)


@dataclass(frozen=True)
class Word:
    text: str
    start: float
    end: float


def frame(sec):
    return round(sec * SR)


def timebase(duration):
    return np.arange(frame(duration), dtype=np.float32) / SR


def ramp(t, start, end):
    x = np.clip((t - start) / (end - start), 0, 1)
    return x * x * (3 - 2 * x)


def pan(mono, position=0):
    angle = (position + 1) * np.pi / 4
    return mono[:, None] * np.array([np.cos(angle), np.sin(angle)], dtype=np.float32)


def add(bus, sound, start):
    pos = frame(start)
    n = min(len(sound), len(bus) - pos)
    bus[pos:pos + n] += sound[:n]


def band(samples, lo, hi):
    filt = signal.butter(2, (lo, hi), "bandpass", fs=SR, output="sos")
    return signal.sosfilt(filt, samples).astype(np.float32)


def noise(rng, n, lo, hi):
    samples = band(rng.standard_normal(n, dtype=np.float32), lo, hi)
    return samples / (np.sqrt(np.mean(samples ** 2)) + 1e-9)


def ffmpeg(*args, data):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *args], input=data,
                            capture_output=True, timeout=25)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors="replace").strip())
    return result


def decode(data, input_format):
    pcm = ffmpeg("-loglevel", "error", "-f", input_format, "-i", "pipe:0",
                 "-ac", "1", "-ar", str(SR), "-f", "f32le", "pipe:1", data=data).stdout
    return np.frombuffer(pcm, dtype="<f4")


def check_words(text, words):
    pattern = r"[A-Za-z]+(?:'[A-Za-z]+)?"
    expected = re.findall(pattern, text)
    actual = re.findall(pattern, " ".join(w.text for w in words))
    if len(words) != len(expected) or [w.lower() for w in actual] != [w.lower() for w in expected]:
        raise ValueError(f"Missing or mismatched voice boundaries: {text!r} -> {actual!r}")
    return [Word(token, w.start, w.end) for token, w in zip(expected, words)]


async def edge_narration():
    import edge_tts
    from aiohttp import ClientError
    from edge_tts.exceptions import EdgeTTSException

    limit = asyncio.Semaphore(4)

    async def take(text, rate):
        media, words = bytearray(), []
        async with limit:
            stream = edge_tts.Communicate(text, EDGE_VOICE, rate=f"{rate:+d}%", boundary="WordBoundary",
                                          connect_timeout=5, receive_timeout=8).stream()
            async for event in stream:
                if event["type"] == "audio":
                    media.extend(event["data"])
                elif event["type"] == "WordBoundary":
                    start, length = event["offset"] / 1e7, event["duration"] / 1e7
                    words.append(Word(event["text"], start, start + length))
        return decode(media, "mp3"), check_words(text, words)

    try:
        return await asyncio.wait_for(asyncio.gather(*(take(text, rate) for text, rate, _ in SCRIPT)), 27)
    except (ClientError, EdgeTTSException) as err:
        raise RuntimeError(f"Edge voice request failed: {err}") from err


# System.Speech exposes SAPI word/phoneme events on the same clock as its output wave.
WINDOWS_SYNTH = r"""
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies ([System.Speech.Synthesis.SpeechSynthesizer].Assembly.Location) -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Speech.Synthesis;
public class SnowVoice {
    public class Mark {
        public string text { get; set; }
        public double start { get; set; }
        public double end { get; set; }
    }
    public class Take {
        public string wav { get; set; }
        public List<Mark> words { get; set; }
        public List<Mark> phonemes { get; set; }
    }
    public static Take Render(string text, string voice, int rate) {
        var take = new Take { words = new List<Mark>(), phonemes = new List<Mark>() };
        using (var speaker = new SpeechSynthesizer())
        using (var wave = new MemoryStream()) {
            speaker.SelectVoice(voice);
            speaker.Rate = rate;
            speaker.SetOutputToWaveStream(wave);
            speaker.SpeakProgress += (sender, e) => take.words.Add(new Mark {text=e.Text, start=e.AudioPosition.TotalSeconds});
            speaker.PhonemeReached += (sender, e) => take.phonemes.Add(new Mark {
                text=e.Phoneme, start=e.AudioPosition.TotalSeconds, end=(e.AudioPosition + e.Duration).TotalSeconds
            });
            speaker.Speak(text);
            speaker.SetOutputToNull();
            take.wav = Convert.ToBase64String(wave.ToArray());
        }
        return take;
    }
}
'@
$inputData = [Console]::In.ReadToEnd() | ConvertFrom-Json
$takes = @($inputData.lines | ForEach-Object { [SnowVoice]::Render($_.text, $inputData.voice, $_.rate) })
ConvertTo-Json -InputObject $takes -Depth 6 -Compress
"""


def windows_narration():
    if sys.platform != "win32":
        raise RuntimeError("The offline fallback needs Windows and its installed David Desktop voice.")
    script = base64.b64encode(WINDOWS_SYNTH.encode("utf-16le")).decode("ascii")
    request = {"voice": WINDOWS_VOICE, "lines": [{"text": text, "rate": 1 if rate <= 6 else 2}
                                                 for text, rate, _ in SCRIPT]}
    result = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", script],
                            input=json.dumps(request).encode(), capture_output=True, timeout=30)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors="replace"))
    takes = json.loads(result.stdout)
    if len(takes) != len(SCRIPT):
        raise RuntimeError("Unexpected number of Windows narration takes.")
    clips = []
    for take, (text, _, _) in zip(takes, SCRIPT):
        with wave.open(io.BytesIO(base64.b64decode(take["wav"])), "rb") as recording:
            if recording.getsampwidth() != 2 or recording.getnchannels() != 1:
                raise ValueError("Expected mono 16-bit PCM from Windows SAPI.")
            audio = np.frombuffer(recording.readframes(recording.getnframes()), dtype="<i2").astype(np.float32) / 32768
            rate = recording.getframerate()
        if rate != SR:
            divisor = gcd(rate, SR)
            audio = signal.resample_poly(audio, SR // divisor, rate // divisor)
        # System.Speech converts byte offsets using its 16 kHz event clock, not the WAV rate.
        clock = 16_000 / rate
        phonemes = [(p["start"] * clock, p["end"] * clock) for p in take["phonemes"]
                    if p["text"].lower() not in ("", "\x07", " ", "_", "sil", "pau")]
        words = []
        for i, w in enumerate(take["words"]):
            start = w["start"] * clock
            following = take["words"][i + 1]["start"] * clock if i + 1 < len(take["words"]) else len(audio) / SR
            voiced = (offset for onset, offset in phonemes if start - .001 <= onset < following - .001)
            end = max(start, min(following, max(voiced, default=following)))
            words.append(Word(w["text"], start, end))
        clips.append((audio, check_words(text, words)))
    return clips


def narrate(bus, takes):
    lines, speaking = [], []
    for index, ((audio, words), (text, _, windows)) in enumerate(zip(takes, SCRIPT)):
        audio = band(audio, 78, 10400)
        audio -= 0.15 * band(audio, 2650, 4200)
        blocks = audio[:len(audio) // 480 * 480].reshape(-1, 480)
        rms = np.sqrt(np.mean(blocks ** 2, axis=1))
        active = rms[rms > np.max(rms) * 0.19]
        audio *= 0.117 / np.sqrt(np.mean(active ** 2))
        audio = 0.43 * np.tanh(audio / 0.43)

        marks, segments, first = [], [], 0
        for start, deadline, count in windows:
            last = len(words) if count is None else first + count
            prev_end = words[first - 1].end if first else 0
            next_start = words[last].start if last < len(words) else len(audio) / SR
            src_start = frame(max(0, words[first].start - 0.047, (prev_end + words[first].start) / 2 if first else 0))
            src_end = frame(min(next_start, words[last - 1].end + 0.085,
                                (words[last - 1].end + next_start) / 2 if last < len(words) else next_start))
            clip = audio[src_start:src_end].copy()
            target = min(len(clip), frame(deadline) - frame(start))
            factor = len(clip) / target
            if factor > 1:
                if factor > 1.035:
                    print(f"Shot {index + 1:02d}: speech fit {factor:.3f}x ({words[first].text})", file=sys.stderr)
                padded = np.pad(clip, (0, frame(0.12))).astype("<f4")
                out = ffmpeg("-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0",
                             "-af", f"atempo={factor:.9f}", "-f", "f32le", "pipe:1", data=padded.tobytes()).stdout
                clip = np.frombuffer(out, dtype="<f4")[:target].copy()
            t = timebase(len(clip) / SR)
            clip *= ramp(t, 0, 0.008) * (1 - ramp(t, t[-1] - 0.017, t[-1]))
            add(bus, pan(clip), start)
            stop = start + len(clip) / SR
            speaking.append((start, stop))
            segments.append({"start": round(start, 6), "end": round(stop, 6)})
            for w in words[first:last]:
                begin = start + (w.start - src_start / SR) / factor
                end = min(stop, start + (w.end - src_start / SR) / factor)
                marks.append({"word": w.text, "start": round(begin, 6), "end": round(end, 6)})
            first = last

        lines.append({"shot": index + 1, "shotStart": index * 5, "shotEnd": (index + 1) * 5,
                      "text": text, "start": marks[0]["start"], "end": marks[-1]["end"],
                      "words": marks, "segments": segments})
    return lines, speaking


def bells(bus, rng):
    t = timebase(0.78)
    direct = np.zeros_like(t)
    for hz, amp, decay, phase in (
        (239.4, .24, .132, .33), (473.8, .69, .095, 1.29), (477.1, .20, .106, .58),
        (568.2, .47, .116, .12), (720.6, .17, .078, 2.30), (953.7, .91, .074, .82),
        (958.5, .27, .102, 2.31), (1271, .18, .063, .14), (1848, .35, .044, 1.63),
        (2231, .23, .037, .25), (3048, .22, .025, .84), (4073, .16, .018, .26),
    ):
        direct += amp * np.sin(2 * np.pi * hz * t + phase) * np.exp(-t / decay)
    direct += .072 * noise(rng, len(t), 1650, 8200) * np.exp(-t / .0085)
    direct *= ramp(t, 0, .0027) * (1 - ramp(t, .59, .78))
    direct *= .44 / np.max(np.abs(direct))
    reflection = band(direct, 205, 2900)
    softened = band(reflection, 240, 1570)
    for start, surface, level in BELLS:
        add(bus, pan(direct * level), start)
        if surface == "powder":
            add(bus, pan(softened * (.019 * level), .14), start + .144)
            continue
        # The direct strike is identical; stone contributes distinct, spatial returns.
        for delay, amp, position in ((.144, .57, -.49), (.318, .40, .52), (.508, .30, -.26),
                                     (.718, .24, .35), (.943, .163, -.43), (1.176, .105, .48),
                                     (1.405, .067, -.18), (1.642, .035, .23)):
            add(bus, pan((reflection if delay < .6 else softened) * amp, position), start + delay)
        for delay in np.linspace(.26, 1.97, 46):
            amp = rng.uniform(.017, .050) * np.exp(-1.70 * delay) * rng.choice((-1, 1))
            add(bus, pan(softened * amp, rng.uniform(-.76, .76)), start + delay + rng.uniform(-.013, .013))


def footsteps(bus, rng):
    t = timebase(.42)
    for start, level, position in STEPS:
        heel = noise(rng, len(t), 62, 215) * (.072 * np.exp(-t / .032))
        snow = noise(rng, len(t), 335, 1780) * (.081 * np.exp(-t / .075))
        crunch = noise(rng, len(t), 1420, 6380)
        envelope = .076 * np.exp(-t / .046)
        for center in (.015, .026, .041, .061, .090, .119, .151, .187, .231):
            center += rng.uniform(-.008, .010)
            width = rng.uniform(.003, .011)
            envelope += rng.uniform(.028, .071) * np.exp(-4.5 * center - ((t - center) / width) ** 2)
        toe_at = rng.uniform(.063, .089)
        toe = (.041 * noise(rng, len(t), 470, 2300) * ramp(t, toe_at, toe_at + .009)
               * np.exp(-np.maximum(0, t - toe_at) / .071))
        step = .29 * np.tanh((heel + snow + toe + crunch * envelope) / .29)
        tail = .205 if start in (56.10, 56.92) else rng.uniform(.257, .310)
        step *= level * ramp(t, 0, .0055) * (1 - ramp(t, tail - .07, tail))
        add(bus, pan(step, position), start)


def air(bus, rng, t):
    common = .0026 * noise(rng, len(t), 90, 440) + .0012 * noise(rng, len(t), 510, 2730)
    wind = .72 + .14 * np.sin(2 * np.pi * .16 * t + 1.2) + .08 * np.sin(2 * np.pi * .41 * t)
    for center, width, amount in ((2.7, 2.8, .30), (10.9, 1.8, .37), (24.8, 2.1, .24), (52.6, 4.2, .36)):
        wind += amount * np.exp(-((t - center) / width) ** 2)
    wind *= (1 - .36 * (ramp(t, 15.4, 16.5) - ramp(t, 19.0, 20.1)))
    wind *= ramp(t, 0, .40) * (1 - ramp(t, 59.18, 59.99))
    for channel in (0, 1):
        wide = .0010 * noise(rng, len(t), 620, 3280) + .00031 * noise(rng, len(t), 3000, 6500)
        bus[:, channel] += wind * (common + wide)


# A falling three-note motif moves between felt keys and wooden mallets. The
# bow colors are single held notes, not a continuous pad under the demonstration.
KEYS = (
    (.21, 50, .043), (1.34, 69, .032), (2.49, 65, .037), (3.83, 64, .032),
    (9.88, 50, .057), (10.62, 57, .042), (12.19, 65, .038), (13.78, 64, .034),
    (19.39, 50, .065), (19.74, 57, .039), (20.58, 64, .037), (22.04, 65, .040),
    (23.90, 57, .034), (24.67, 46, .061), (25.13, 53, .046), (26.04, 62, .036),
    (27.79, 65, .036), (29.33, 48, .058), (30.25, 55, .045), (31.19, 62, .039),
    (32.86, 64, .036), (34.58, 45, .055), (35.31, 52, .041), (36.40, 59, .034),
    (37.85, 64, .041), (39.29, 46, .059), (40.04, 53, .045), (41.06, 60, .045),
    (42.66, 65, .044), (44.41, 43, .066), (45.23, 50, .048), (46.17, 57, .033),
    (47.63, 58, .043), (49.39, 41, .063), (49.82, 53, .050), (50.37, 60, .044),
    (52.10, 65, .044), (53.33, 57, .037), (53.77, 52, .033), (54.13, 50, .038),
)
MALLETS = (
    (3.13, 69, .017), (11.08, 69, .026), (12.66, 65, .019), (13.54, 64, .021),
    (21.45, 69, .023), (22.89, 65, .025), (24.04, 64, .022), (26.74, 67, .026),
    (28.52, 65, .025), (30.75, 67, .030), (32.25, 64, .025), (33.93, 62, .023),
    (36.97, 67, .023), (38.52, 64, .024), (41.65, 69, .026), (43.58, 65, .024),
    (45.84, 65, .026), (46.92, 62, .023), (48.49, 60, .025),
    (50.87, 69, .031), (52.56, 65, .025), (53.60, 64, .022),
)
BOWS = (
    (1.80, 3.1, 50, .015, -.25), (11.24, 3.5, 53, .017, .15),
    (19.83, 4.7, 45, .022, -.34), (23.19, 3.22, 53, .013, .41),
    (25.64, 4.18, 46, .020, -.29), (29.62, 4.79, 48, .021, -.36),
    (31.63, 3.0, 55, .014, .39), (34.54, 4.85, 45, .018, -.28),
    (39.70, 4.63, 53, .019, .36), (44.54, 4.59, 43, .021, -.28),
    (49.60, 5.69, 53, .025, .30), (51.28, 4.21, 45, .019, -.32),
)


def music(rng, t, speaking):
    bus = np.zeros((FRAMES, 2), dtype=np.float32)
    for is_key, notes in ((True, KEYS), (False, MALLETS)):
        for start, note, amp in notes:
            u = timebase(2.6 if is_key else 1.1)
            hz = 440 * 2 ** ((note - 69) / 12)
            phase = 2 * np.pi * hz * u
            if is_key:
                tone = (.71 * np.sin(phase) * np.exp(-u / .53) + .23 * np.sin(phase * 1.0014) * np.exp(-u / .59)
                        + .17 * np.sin(phase * 2.0021) * np.exp(-u / .29)
                        + .083 * np.sin(phase * 3.007) * np.exp(-u / .16)
                        + .019 * noise(rng, len(u), 550, 1740) * np.exp(-u / .027))
                pos = -.23 + .018 * (note - 58)
            else:
                tone = (.87 * np.sin(phase) * np.exp(-u / .248)
                        + .062 * np.sin(phase * 3.93) * np.exp(-u / .052)
                        + .025 * noise(rng, len(u), 800, 2820) * np.exp(-u / .021))
                pos = .32 - .016 * (note - 62)
            tone *= amp * ramp(u, 0, .015 if is_key else .007) * (1 - ramp(u, u[-1] - .20, u[-1]))
            add(bus, pan(tone, pos), start)
            add(bus, pan(band(tone, 230, 2700) * .145, -pos * .83), start + .084)

    for start, length, note, amp, pos in BOWS:
        u = timebase(length)
        hz = 440 * 2 ** ((note - 69) / 12)
        phase = 2 * np.pi * hz * u + .08 * np.sin(2 * np.pi * 4.22 * u + start)
        tone = (.73 * np.sin(phase) + .208 * np.sin(2 * phase + .3)
                + .122 * np.sin(3 * phase - 1.21) + .032 * np.sin(5 * phase + .44))
        bow = (.86 + .14 * np.sin(.91 * u + start)) * ramp(u, 0, .83) * (1 - ramp(u, length - 1.23, length))
        add(bus, pan(tone * (amp * bow), pos), start)

    gain = (1 - ramp(t, 4.39, 5.01) + ramp(t, 9.77, 10.23))
    gain *= (1 - ramp(t, 14.55, 15.42) + ramp(t, 19.19, 20.06)) * (1 - ramp(t, 54.34, 55.94))
    for start, stop in speaking:
        left, right = frame(max(0, start - .15)), frame(min(DURATION, stop + .38))
        u = t[left:right]
        gain[left:right] *= 1 - .55 * (ramp(u, start - .15, start + .015) - ramp(u, stop + .025, stop + .38))
    return bus * gain[:, None]


def master(bus, output):
    fmt = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0"]
    report = ffmpeg(*fmt, "-af", "loudnorm=I=-16.5:TP=-1.5:LRA=11:print_format=json",
                    "-f", "null", "-", data=bus.astype("<f4", copy=False).tobytes())
    meter = json.loads(re.search(r'\{\s*"input_i".*?\}', report.stderr.decode(), re.S)[0])
    gain_db = min(-16.5 - float(meter["input_i"]), -1.5 - float(meter["input_tp"]))
    bus *= 10 ** (gain_db / 20)
    ffmpeg("-loglevel", "error", *fmt, "-map_metadata", "-1", "-c:a", "pcm_s24le", str(output),
           data=bus.astype("<f4", copy=False).tobytes())
    return round(float(meter["input_i"]) + gain_db, 2), round(float(meter["input_tp"]) + gain_db, 2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice", choices=("auto", "edge", "windows"), default="auto")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    takes = None
    if args.voice != "windows":
        try:
            takes = asyncio.run(edge_narration())
        except (ImportError, OSError, RuntimeError, ValueError, subprocess.TimeoutExpired) as err:
            if args.voice == "edge":
                raise
            print(f"Edge narration unavailable ({type(err).__name__}); trying offline Windows.", file=sys.stderr)
    if takes is None:
        takes = windows_narration()
        voice, timing = WINDOWS_VOICE, "Windows SAPI word starts and phoneme-informed ends"
    else:
        voice, timing = EDGE_VOICE, "Edge synthesis WordBoundary starts/durations"

    rng = np.random.default_rng(73351)
    t = timebase(DURATION)
    bus = np.zeros((FRAMES, 2), dtype=np.float32)
    lines, speaking = narrate(bus, takes)
    air(bus, rng, t)
    bus += music(rng, t, speaking)
    bells(bus, rng)
    footsteps(bus, rng)

    args.out.mkdir(parents=True, exist_ok=True)
    loudness, true_peak = master(bus, args.out / "mix.wav")
    cues = [{"type": "bell", "time": t, "surface": surface, "directGain": gain} for t, surface, gain in BELLS]
    cues += [{"type": "footstep", "time": t, "surface": "snow"} for t, _, _ in STEPS]
    timeline = {"audioFile": "mix.wav", "duration": DURATION, "sampleRate": SR, "channels": 2,
                "voice": voice, "wordTiming": timing + "; absolute master seconds, mapped through edit/tempo",
                "credits": "Original synthesized script, music, atmosphere and effects; no recordings or sample assets.",
                "lines": lines, "cues": sorted(cues, key=lambda cue: cue["time"])}
    (args.out / "lines.json").write_text(json.dumps(timeline, indent=2) + "\n", encoding="utf-8")
    print(f"{args.out / 'mix.wav'} | {DURATION:.3f}s, 48 kHz stereo | {loudness:.2f} LUFS, {true_peak:.2f} dBTP")
    print(f"Narration: {voice} | {sum(len(line['words']) for line in lines)} word marks")


if __name__ == "__main__":
    main()
