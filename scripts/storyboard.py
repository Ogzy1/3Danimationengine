"""Structured, narration-timed storyboard helpers for the reusable Shorts engine."""
import re
from typing import Any


ENVIRONMENTS = {
    "city", "factory", "harbor", "bridge_site", "workshop", "countryside", "desert", "space", "mine", "rail_yard"
}
SUBJECTS = {
    "container", "bridge", "vehicle", "aircraft", "spacecraft", "ship", "train", "building", "machine", "dam", "generic"
}
ACTIONS = {
    "establish", "approach", "inspect", "cover_up", "tension", "repair", "failure", "surge", "impact",
    "escape", "trapped", "aftermath", "consequence", "analogy"
}
CAMERAS = {"wide", "low", "close", "tracking", "overhead"}


def _norm(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", str(text).lower())


def _first_kind(text: str) -> str:
    rules = [
        ("bridge", ("bridge", "viaduct")),
        ("spacecraft", ("orbiter", "spacecraft", "rocket", "satellite", "probe")),
        ("aircraft", ("aircraft", "plane", "airplane", "bomber", "jet")),
        ("container", ("tank", "vat", "barrel", "silo", "boiler", "fermentation")),
        ("ship", ("ship", "boat", "vessel", "liner")),
        ("train", ("train", "locomotive", "railway", "railroad")),
        ("dam", ("dam", "reservoir", "levee")),
        ("vehicle", ("car", "truck", "bus", "vehicle", "carriage", "tractor")),
        ("building", ("building", "tower", "factory", "brewery", "warehouse", "mine")),
        ("machine", ("machine", "engine", "motor", "turbine", "press", "generator")),
    ]
    lower = text.lower()
    for kind, words in rules:
        if any(word in lower for word in words):
            return kind
    return "generic"


def _environment(text: str) -> str:
    lower = text.lower()
    for env, words in (
        ("space", ("mars", "space", "orbit", "planet")),
        ("city", ("london", "street", "cobble", "neighborhood", "city")),
        ("factory", ("brewery", "factory", "plant", "vat")),
        ("bridge_site", ("bridge", "crossing", "riverbank")),
        ("harbor", ("harbor", "port", "river", "coast", "sea")),
        ("rail_yard", ("railway", "railroad", "train", "station")),
        ("mine", ("mine", "mining", "shaft")),
        ("workshop", ("lab", "laboratory", "workshop", "engineer")),
        ("desert", ("desert", "arid", "canyon")),
        ("countryside", ("farm", "field", "village", "rural")),
    ):
        if any(word in lower for word in words):
            return env
    return "city"


def _action(sentence: str, index: int, count: int) -> str:
    s = sentence.lower()
    if any(w in s for w in ("analogy", "like a", "imagine", "you see", "swing")):
        return "analogy"
    if any(w in s for w in ("trapped", "stuck", "couldn't escape", "could not escape", "quicksand")):
        return "trapped"
    if any(w in s for w in ("flee", "ran", "running", "rushed", "escaped", "sprinted")):
        return "escape"
    if any(w in s for w in ("wave", "flood", "surge", "rushed through", "swept")):
        return "surge"
    if any(w in s for w in ("explod", "burst", "collapse", "collapsed", "snapped", "failed", "ripped", "broke", "crash")):
        return "failure"
    if any(w in s for w in ("pressure", "expanded", "heated", "warm", "ferment", "strained", "creaked")):
        return "tension"
    if any(w in s for w in ("paint", "covered up", "hid the", "disguise")):
        return "cover_up"
    if any(w in s for w in ("leak", "crack", "noticed", "inspect", "warning")):
        return "inspect"
    if any(w in s for w in ("afterward", "afterwards", "years later", "decades later", "smell", "remember")):
        return "aftermath"
    if any(w in s for w in ("rule", "forced", "changed", "consequence", "finally")):
        return "consequence"
    if index == 0:
        return "establish"
    if index == count - 1:
        return "aftermath"
    if index == count - 2:
        return "failure"
    return "approach"


def infer_storyboard(script_data: dict[str, Any], duration_seconds: float = 57.4) -> dict[str, Any]:
    """Produce a safe fallback plan from a script when a model omits its visual plan."""
    title = str(script_data.get("title", "History's Domino Effect"))
    topic = str(script_data.get("topic", ""))
    script = str(script_data.get("script", ""))
    source = f"{title}. {topic}. {script}"
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", script) if s.strip()]
    if not sentences:
        sentences = [title]
    # Eight compact scenes preserve the short's escalation rhythm, with exact script sentences as anchors.
    count = min(8, len(sentences))
    groups: list[str] = []
    for i in range(count):
        start = round(i * len(sentences) / count)
        end = max(start + 1, round((i + 1) * len(sentences) / count))
        groups.append(" ".join(sentences[start:end]))
    subject_kind = _first_kind(source)
    environment = _environment(source)
    beats = []
    for i, line in enumerate(groups):
        action = _action(line, i, count)
        camera = "wide" if i in (0, count - 1) else "close" if action in {"inspect", "tension", "failure"} else "tracking" if action in {"surge", "escape"} else "low"
        beats.append({
            "spoken_line": line,
            "environment": environment,
            "subject_kind": subject_kind,
            "subject": topic or title,
            "action": action,
            "character_action": "react" if action in {"failure", "surge", "impact"} else "work" if action in {"inspect", "repair", "cover_up"} else "move",
            "camera": camera,
            "detail": line,
        })
    return {"duration_seconds": duration_seconds, "beats": beats}


def normalize_storyboard(raw: Any, script_data: dict[str, Any], duration_seconds: float = 57.4) -> dict[str, Any]:
    if not isinstance(raw, dict) or not isinstance(raw.get("beats"), list) or len(raw["beats"]) < 4:
        return infer_storyboard(script_data, duration_seconds)
    fallback = infer_storyboard(script_data, duration_seconds)
    script_tokens = _norm(script_data.get("script", ""))
    beats = []
    cursor = 0
    for i, beat in enumerate(raw["beats"][:10]):
        if not isinstance(beat, dict):
            return fallback
        spoken_line = str(beat.get("spoken_line", "")).strip()
        if not spoken_line:
            return fallback
        quoted_tokens = _norm(spoken_line)
        if not quoted_tokens:
            return fallback
        match_at = next((j for j in range(cursor, len(script_tokens) - len(quoted_tokens) + 1)
                         if script_tokens[j:j + len(quoted_tokens)] == quoted_tokens), None)
        if match_at is None:
            return fallback
        cursor = match_at + len(quoted_tokens)
        beats.append({
            "spoken_line": spoken_line,
            "environment": beat.get("environment") if beat.get("environment") in ENVIRONMENTS else fallback["beats"][min(i, len(fallback["beats"]) - 1)]["environment"],
            "subject_kind": beat.get("subject_kind") if beat.get("subject_kind") in SUBJECTS else fallback["beats"][min(i, len(fallback["beats"]) - 1)]["subject_kind"],
            "subject": str(beat.get("subject") or fallback["beats"][min(i, len(fallback["beats"]) - 1)]["subject"]),
            "action": beat.get("action") if beat.get("action") in ACTIONS else _action(spoken_line, i, len(raw["beats"])),
            "character_action": str(beat.get("character_action", "react")),
            "camera": beat.get("camera") if beat.get("camera") in CAMERAS else "wide",
            "detail": str(beat.get("detail", spoken_line)),
        })
    return {"duration_seconds": duration_seconds, "beats": beats}


def renderer_props(storyboard: dict[str, Any], words: list[dict[str, Any]], duration_seconds: float, fps: int = 30) -> dict[str, Any]:
    """Align each beat's quoted narration to actual TTS word boundaries."""
    usable = [w for w in words if isinstance(w, dict) and "s" in w and "e" in w]
    tokens = [_norm(w.get("word", "")) for w in usable]
    flat = [t[0] if t else "" for t in tokens]
    beats = []
    fallback_beats = max(1, len(storyboard.get("beats", [])))
    for i, beat in enumerate(storyboard.get("beats", [])):
        needle = _norm(beat.get("spoken_line", ""))
        found = None
        if needle:
            for j in range(max(1, len(flat) - len(needle) + 1)):
                if flat[j:j + len(needle)] == needle:
                    found = (float(usable[j]["s"]), float(usable[j + len(needle) - 1]["e"]))
                    break
        if found is None:
            a, b = duration_seconds * i / fallback_beats, duration_seconds * (i + 1) / fallback_beats
        else:
            a, b = found
        beats.append({**beat, "start_frame": max(0, round(a * fps)), "end_frame": max(round(a * fps) + 1, round(b * fps))})
    return {"duration_in_frames": max(1, round(duration_seconds * fps)), "fps": fps, "beats": beats, "words": usable}
