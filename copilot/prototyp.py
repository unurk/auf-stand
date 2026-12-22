"""Presse-Prototyp: „Auf Stand“ als Modul einer Nachrichten-App, eine Datei zum Vorführen.

`python -m copilot.main prototyp` nimmt die Auswahl der zuletzt veröffentlichten
Ausgabe, holt dazu Schlagzeile und Vorspann frisch aus den öffentlichen Feeds und
schreibt out/presse-prototyp.html. Kein Modellaufruf, kein Deploy.

Leser sehen zunächst nur den Wortlaut der Redaktion. Der KI-Kurztext ist ein
Vorschlag, den die Redaktionsansicht neben das Original stellt. Anlass
(21.12.2026): „Bawag und easybank lahmgelegt“ stand noch da, als das Original
längst „Inzwischen funktionieren die Services wieder“ meldete.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from html import unescape
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

import httpx

from . import kompass, quellentreue, titelcheck

ROOT = Path(__file__).resolve().parent.parent
MAX_MELDUNGEN = 5
WOERTER_PRO_SEKUNDE = 3.2  # wie qualitaet.lesezeit_sekunden
WIEN = ZoneInfo("Europe/Vienna")

_DATEN_RE = re.compile(r'<script type="application/json" id="briefing-data">(.*?)</script>', re.S)
_DU_RE = re.compile(r"\b(du|dich|dir|dein\w*)\b", re.IGNORECASE)
_SLOTS = {"morgen": 0, "mittag": 1, "nachmittag": 2, "abend": 3}


def hinweise(row: dict, artikel, geaendert: bool) -> list[str]:
    """Was die Redaktion vor der Übernahme des KI-Texts wissen muss."""
    titel, text = row["title"], row.get("fact", "")
    original = titelcheck.ohne_abo_vermerk(artikel.title)
    material = f"{original} {artikel.teaser}"
    out = []
    if geaendert:
        out.append("Das Original wurde seither geändert. Der Vorschlag beruht auf dem früheren Stand.")
    if quellentreue.ist_umkehrung(titel, original):
        out.append("Der Titel kehrt die Aussage des Originals um.")
    if quellentreue.ist_vollzug_statt_absicht(titel, f"**Was ist neu:** {text}", original):
        out.append("Das Original meldet eine Absicht, der Titel eine Tatsache.")
    if vorwurf := quellentreue.vorwurf_ohne_beleg(f"{titel} {text}", material):
        out.append(f"Der Vorwurf „{vorwurf}“ steht nicht in Schlagzeile oder Vorspann.")
    if fremd := titelcheck.zahlen(f"{titel} {text}", False) - titelcheck.zahlen(material, False):
        out.append("Zahl ohne Beleg im Vorspann: " + ", ".join(sorted(fremd)) + ".")
    if _DU_RE.search(f"{titel} {text}"):
        out.append("Spricht die Leser mit „du“ an.")
    return out


def bild_aus(seite: str) -> dict:
    """Vorschaubild eines Artikels samt Nachweis aus den Angaben für Suchmaschinen."""
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', seite, re.S):
        try:
            daten = json.loads(block)
        except ValueError:
            continue
        for eintrag in daten if isinstance(daten, list) else [daten]:
            foto = eintrag.get("image") if isinstance(eintrag, dict) else None
            foto = foto[0] if isinstance(foto, list) and foto else foto
            vorschau = re.search(r'<meta[^>]*property="og:image"[^>]*content="([^"]+)"', seite)
            if not isinstance(foto, dict) or not vorschau or not foto.get("author"):
                continue  # Ohne Bildnachweis kein Bild.
            if not vorschau[1].startswith("https://img.diepresse.com/"):
                continue
            return {"url": unescape(vorschau[1]), "text": str(foto.get("caption") or ""),
                    "von": str(foto["author"])}
    return {}


def hole_bilder(meldungen: list[dict]) -> None:
    """Merkt sich nur die Adresse. Das Foto selbst bleibt auf dem Server der „Presse“."""
    from .fetch import USER_AGENT

    def hole(m):
        try:
            antwort = httpx.get(m["link"], headers={"User-Agent": USER_AGENT}, timeout=15, follow_redirects=True)
            return bild_aus(antwort.text) if antwort.status_code == 200 else {}
        except httpx.HTTPError:
            return {}
    with ThreadPoolExecutor(MAX_MELDUNGEN) as pool:
        for m, bild in zip(meldungen, pool.map(hole, meldungen)):
            m["bild"] = bild


def _uhrzeit(artikel) -> str:
    return artikel.published.astimezone(WIEN).isoformat(timespec="minutes") if artikel.published else ""


def auswahl(data: dict, artikel: list) -> list[dict]:
    """Höchstens fünf Meldungen des Tages, die wichtigste jeder Ausgabe zuerst.

    Ohne Original im Feed keine Meldung: Dann ließe sich der Stand nicht prüfen.
    """
    originale = {}
    for a in artikel:
        key = kompass.presse_id(a.link)
        # Dieselbe Meldung steht oft auch auf der Startseite. Das Fachressort sagt mehr.
        if key and a.teaser and (key not in originale or originale[key].ressort == "Startseite"):
            originale[key] = a
    tag = data["edition"][:10]
    rows = [r for r in data["rows"]
            if r["date"] == tag and r.get("fact") and r.get("edition") and not r.get("source")
            and r["id"] in originale]
    rows.sort(key=lambda r: (r.get("position", 9), -_SLOTS.get(r["edition"][11:], 0)))
    out = []
    for r in rows[:MAX_MELDUNGEN]:
        a = originale[r["id"]]
        stand = kompass._digest(a.title[:160] + (a.teaser or "")[:160])
        geaendert = bool(r.get("rev")) and r["rev"] != stand
        out.append({
            "id": r["id"], "link": "https://www.diepresse.com/" + r["link"].split(".com/", 1)[1],
            "ressort": a.ressort if a.ressort != "Startseite" else (r.get("tags") or ["Aktuell"])[0],
            "zeit": _uhrzeit(a), "abo": "[premium]" in a.title.lower(), "aktualisiert": geaendert,
            "titel": titelcheck.ohne_abo_vermerk(a.title), "text": a.teaser, "tags": r.get("tags") or [],
            "ki": {"titel": r["title"], "text": kompass._RESSORT_ENDE_RE.sub("", r["fact"]),
                   "einordnung": kompass._RESSORT_ENDE_RE.sub("", r.get("why", "")),
                   "hinweise": hinweise(r, a, geaendert)},
        })
    return out


def lies_fuer_dich(pfad: Path, meldungen: list[dict]) -> None:
    """Sätze für „Für dich“, je Meldung und Gruppe, aus einer geprüften Datei.

    {"41567510": {"stand": "<Schlagzeile> <Vorspann>", "texte": {"alle": "…", "miete": "…"}}}
    Hat sich das Original seither geändert, fallen die Sätze weg: Sie könnten nicht mehr stimmen.
    """
    daten = json.loads(pfad.read_text(encoding="utf-8")) if pfad.exists() else {}
    for m in meldungen:
        eintrag = daten.get(m["id"], {})
        if eintrag and eintrag.get("stand") != f"{m['titel']} {m['text']}":
            print(f"„Für dich“ entfällt, Original geändert: {m['titel']}")
            eintrag = {}
        m["fuer"] = {k: v for k, v in eintrag.get("texte", {}).items() if isinstance(v, str)}


def baue(quelle: Path = ROOT / "site" / "index.html",
         ziel: Path = ROOT / "out" / "presse-prototyp.html",
         artikel: list | None = None, jetzt: datetime | None = None, config: dict | None = None,
         fuer: Path = ROOT / "out" / "fuer-dich.json") -> Path:
    match = _DATEN_RE.search(quelle.read_text(encoding="utf-8"))
    if not match:
        raise ValueError(f"Keine Ausgabe in {quelle} gefunden")
    live = artikel is None
    if live:
        from . import fetch
        artikel = fetch.fetch_all(config or {}).articles
    data = json.loads(match[1])
    meldungen = auswahl(data, artikel)
    if not meldungen:
        raise ValueError("Keine Meldung der Ausgabe steht noch in den Presse-Feeds. "
                         "Den Prototyp am Tag der Ausgabe bauen.")
    lies_fuer_dich(fuer, meldungen)
    if live:
        hole_bilder(meldungen)
    jetzt = (jetzt or datetime.now(WIEN)).astimezone(WIEN)
    daten = {"ausgabe": data["edition"], "abgeglichen": jetzt.isoformat(timespec="minutes"),
             "wps": WOERTER_PRO_SEKUNDE, "meldungen": meldungen,
             # Für „Frag nach“: heutige Schlagzeilen mit Link, sonst nichts.
             "archiv": [{"titel": t, "link": l} for l, t in {
                 a.link: titelcheck.ohne_abo_vermerk(a.title) for a in artikel if kompass.presse_id(a.link)}.items()]}
    ordner = Path(__file__).parent
    payload = json.dumps(daten, ensure_ascii=False).replace("<", r"\u003c")
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_text(
        '<!doctype html><html lang="de-AT"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<meta name="robots" content="noindex"><meta name="color-scheme" content="light dark">'
        f'<title>Auf Stand · Prototyp</title><style>{(ordner / "presse.css").read_text(encoding="utf-8")}</style>'
        '</head><body><div id="app"></div>'
        f'<script type="application/json" id="daten">{payload}</script>'
        f'<script>{(ordner / "presse.js").read_text(encoding="utf-8")}</script></body></html>',
        encoding="utf-8")
    return ziel
