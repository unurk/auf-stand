"""Build reusable audio from the public start page. No profiles, accounts or API keys."""
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

PRESETS = {"de": ("german", "juergen"), "en": ("english", "alba")}
GERMAN = {"ORF", "ORF Wien", "tagesschau", "Die Presse"}
VERSION = "pocket-tts-4.0.1-mp3-v1"


_SMALL = ("null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn "
          "vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn").split()
_TENS = "null zehn zwanzig dreißig vierzig fünfzig sechzig siebzig achtzig neunzig".split()


def number(n):
    if n < 20:
        return _SMALL[n]
    if n < 100:
        prefix = ("ein" if n % 10 == 1 else number(n % 10)) + "und" if n % 10 else ""
        return prefix + _TENS[n // 10]
    size, word = (1000, "tausend") if n >= 1000 else (100, "hundert")
    head, tail = divmod(n, size)
    return ("ein" if head == 1 else number(head)) + word + (number(tail) if tail else "")


def spoken(text, lang):
    """Spell out German years and figures which the multilingual tokenizer can misread."""
    if lang != "de":
        return text

    def replace(m):
        whole = m[1].replace(".", "")
        if len(whole) > 6 or (whole.startswith("0") and len(whole) > 1):
            value = " ".join(number(int(d)) for d in whole)
        else:
            value = number(int(whole))
        if m[2]:
            value += " Komma " + " ".join(number(int(d)) for d in m[2])
        return " " + value + " "

    text = text.replace("km/h", "Kilometer pro Stunde").replace("%", " Prozent").replace("€", " Euro")
    text = re.sub(r"(?<=\d)/(?=\d)", " Schrägstrich ", text)
    text = re.sub(r"([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)(?:,([0-9]+))?", replace, text)
    text = re.sub(r"\s+([.,;:!?-])", r"\1", text)
    return " ".join(text.split())


def eligible(data):
    day = date.fromisoformat(data["edition"][:10])
    for row in data["rows"]:
        if not 0 <= (day - date.fromisoformat(row["date"])).days <= 2:
            continue
        lang = "de" if row.get("source", "Die Presse") in GERMAN else "en"
        title = re.sub(r"\s*\[premium\]", "", row["title"], flags=re.I).strip()
        if not title:
            continue
        if not title.endswith((".", "!", "?", "…")):
            title += "."
        text = (title + " " + (row.get("fact") or "")).strip()
        text = spoken(text, lang)
        digest = hashlib.sha256(f"{VERSION}:{lang}:{text}".encode()).hexdigest()
        yield row, lang, text, digest


def encode(model, state, text, dest):
    import numpy as np
    audio = model.generate_audio(state, text).detach().cpu().numpy().reshape(-1)
    rate = model.sample_rate
    if not (rate * .35 < audio.size < rate * 180 and np.isfinite(audio).all()
            and np.abs(audio).max() > .001):
        raise ValueError("Invalid speech")
    # Constant bitrate without ID3 or Xing headers for seamless joining in the player.
    result = subprocess.run(
        ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1",
         "-i", "pipe:0", "-af", "apad=pad_dur=0.28", "-ar", "24000", "-ac", "1",
         "-c:a", "libmp3lame", "-b:a", "64k", "-write_xing", "0", "-id3v2_version", "0",
         "-f", "mp3", "pipe:1"],
        input=audio.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True, timeout=30)
    if not result.stdout.startswith(b"\xff"):
        raise ValueError("Expected MPEG frames")
    dest.write_bytes(result.stdout)


def _tokenizer_loader(tokenizer):
    """Pocket TTS 4.0.1 expects the pre-1.0 Tokenizer API while loading models."""
    from contextlib import nullcontext
    from unittest.mock import patch

    if hasattr(tokenizer, "get_vocab_size") or not hasattr(tokenizer, "compile"):
        return nullcontext()
    # In tokenizers 1.0 only CompiledTokenizer has get_vocab_size, encode and decode.
    # Scope the adapter to model setup in this single-threaded CLI.
    load = tokenizer.from_file
    return patch.object(tokenizer, "from_file", staticmethod(lambda path: load(path).compile()))


def speaker(lang):
    import torch
    from pocket_tts import TTSModel
    from tokenizers import Tokenizer
    torch.set_num_threads(2)
    language, voice = PRESETS[lang]
    with _tokenizer_loader(Tokenizer):
        model = TTSModel.load_model(language=language)
        state = model.get_state_for_audio_prompt(voice)
    def generate(text, dest):
        torch.manual_seed(42)
        encode(model, state, text, dest)

    return generate


def build(data, out, cache, factory=speaker, sample=False):
    out.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)
    clips = {}
    stories = list(eligible(data))
    for language in PRESETS:
        synth = None
        subset = [s for s in stories if s[1] == language]
        if sample:
            subset = subset[:3 if language == 'de' else 1]
        for row, lang, text, digest in subset:
            path = cache / (digest + ".mp3")
            try:
                if not path.exists() or path.stat().st_size < 2000:
                    synth = synth or factory(lang)
                    synth(text, path)
                payload = path.read_bytes()
                if len(payload) < 2000 or payload[0] != 255:
                    raise ValueError("Invalid MP3")
                (out / path.name).write_bytes(payload)
                clips[row["id"]] = dict(file=path.name, title=row["title"], fact=row.get("fact") or "",
                                        lang=lang, seconds=len(payload)/8000)
            except Exception as exc:
                if sample:
                    raise
                print(f"Skipping {lang} {digest[:8]} ({type(exc).__name__})")
                if synth is None:
                    break
        del synth
    if stories and not clips:
        raise RuntimeError("No audio could be generated")
    valid = {digest + ".mp3" for _, _, _, digest in stories}
    for path in cache.glob("*.mp3"):
        if re.fullmatch(r"[a-f0-9]{64}\.mp3", path.name) and path.name not in valid:
            path.unlink()
    manifest = {"edition": data["edition"], "clips": clips}
    (out / "index.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    print(f"Audio ready: {len(clips)} clips")
    return clips


if __name__ == "__main__":
    page = Path("site/index.html").read_text(encoding="utf-8")
    raw = re.search(r'<script type="application/json" id="briefing-data">(.*?)</script>', page, re.S)
    if not raw:
        raise SystemExit("Missing public stories")
    sample = "--sample" in sys.argv
    out = Path("site/stimmen")
    clips = build(json.loads(raw[1]), out, Path(".audio-cache"), sample=sample)
    if sample:
        assert {c["lang"] for c in clips.values()} == {"de", "en"}
        Path("juergen.mp3").write_bytes(b"".join((out / c["file"]).read_bytes()
                                                 for c in clips.values() if c["lang"] == "de"))
