"""Presse-Prototyp: die Heute-Seite von „auf-stand“ in einer Presse-App, eine Datei zum Vorführen.

`python -m copilot.main prototyp` nimmt die Auswahl der zuletzt veröffentlichten
Ausgabe, davon nur eigene Geschichten mit Autor und Porträt, holt dazu Schlagzeile und Vorspann frisch aus den öffentlichen Feeds und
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
import base64
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo

import httpx

from . import kompass, quellentreue, titelcheck

ROOT = Path(__file__).resolve().parent.parent
# Weitere öffentliche Feeds für die Fragen. „Meinung“ fehlt: Ein Kommentar ist keine Auskunft.
ARCHIV_RESSORTS = ["Kultur", "Bildung", "Panorama", "Spectrum", "Schaufenster", "Sport"]
SCHRIFTEN = {"Presse Serif": "source-serif-4-latin-opsz-normal", "Presse Sans": "dm-sans-latin-wght-normal"}
MAX_MELDUNGEN = 3  # Absätze im Ausblick
WOERTER_PRO_SEKUNDE = 3.2  # wie qualitaet.lesezeit_sekunden
WIEN = ZoneInfo("Europe/Vienna")

_DATEN_RE = re.compile(r'<script type="application/json" id="briefing-data">(.*?)</script>', re.S)
_DU_RE = re.compile(r"\b(du|dich|dir|dein\w*)\b", re.IGNORECASE)
_SLOTS = {"morgen": 0, "mittag": 1, "nachmittag": 2, "abend": 3}


def hinweise(titel: str, text: str, original: str, vorspann: str, geaendert: bool = False) -> list[str]:
    """Was gegen einen KI-Text spricht. Mit Hinweis steht im Ausblick der Wortlaut des Originals."""
    material = f"{original} {vorspann}"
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


# Kürzel am Ende von Agenturmeldungen: „(APA/dpa)“, „(Reuters)“, „(red./APA)“.
_AGENTUR_RE = re.compile(r"\((?:[\w.]+/)*(?:APA|Reuters|AFP|dpa|AP|Bloomberg)(?:/[\w.]+)*\)")


def autor_aus(seite: str) -> dict:
    """Wer die Geschichte geschrieben hat, mit Porträt. Leer heißt: keine eigene Geschichte.

    Agenturmeldungen nennen nur „Die Presse“ als Urheber und tragen am Ende ein Kürzel.
    """
    if _AGENTUR_RE.search(re.sub(r"<(script|style|figure)\b.*?</\1>|<[^>]+>", " ", seite, flags=re.S)):
        return {}
    namen = []
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', seite, re.S):
        try:
            daten = json.loads(block)
        except ValueError:
            continue
        for eintrag in daten if isinstance(daten, list) else [daten]:
            wer = eintrag.get("author") if isinstance(eintrag, dict) else None
            namen += [w["name"] for w in (wer if isinstance(wer, list) else [wer])
                      if isinstance(w, dict) and w.get("@type") == "Person" and w.get("name")]
    namen = list(dict.fromkeys(namen))
    for roh in re.findall(r""":author='([^']*)'""", seite):
        try:
            person = json.loads(unescape(roh))
        except ValueError:
            continue
        # Auf der Seite stehen auch Autoren anderer Artikel: Nur wer im Artikel genannt ist, zählt.
        if person.get("name") in namen and str(person.get("image")).startswith("https://assets.diepresse.com/"):
            saetze = re.split(r"(?<=[a-zäöüß“)][.!?]) (?=[A-ZÄÖÜ])", (person.get("description") or "").strip())
            return {"name": " und ".join(namen), "foto": person["image"],
                    "link": f"https://www.diepresse.com/von/{person.get('slug', '')}",
                    "rolle": person.get("ressort") or "", "text": " ".join(saetze[:2])}
    return {}


def geschichten_aus(seite: str) -> list[dict]:
    """Die letzten Geschichten von der Profilseite eines Autors: Titel und Link."""
    return [{"titel": re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", titel))).strip(),
             "link": "https://www.diepresse.com" + pfad}
            for pfad, titel in re.findall(r'data-article-title[^>]*>\s*<a href="(/\d+/[^"]+)"[^>]*>(.*?)</a>', seite, re.S)]


def hole_angaben(meldungen: list[dict]) -> None:
    """Autor samt Porträt je Artikel. Gemerkt wird nur die Adresse, das Bild bleibt bei der „Presse“."""
    from .fetch import USER_AGENT

    def lade(url):
        try:
            antwort = httpx.get(url, headers={"User-Agent": USER_AGENT}, timeout=15, follow_redirects=True)
            return antwort.text if antwort.status_code == 200 else ""
        except httpx.HTTPError:
            return ""

    def hole(m):
        autor = autor_aus(lade(m["link"]))
        if autor:
            autor["geschichten"] = [g for g in geschichten_aus(lade(autor["link"]))
                                    if kompass.presse_id(g["link"]) != m["id"]][:3]
        return autor
    with ThreadPoolExecutor(MAX_MELDUNGEN) as pool:
        for m, autor in zip(meldungen, pool.map(hole, meldungen)):
            m["autor"] = autor


def _uhrzeit(artikel) -> str:
    return artikel.published.astimezone(WIEN).isoformat(timespec="minutes") if artikel.published else ""


def auswahl(data: dict, artikel: list, hoechstens: int = MAX_MELDUNGEN, vorgemerkt: list[str] = ()) -> list[dict]:
    """Höchstens drei Meldungen des Tages, die wichtigste jeder Ausgabe zuerst.

    `vorgemerkt` sind Artikel, für die es Sätze „Für dich“ gibt: Sie kommen zuerst, in ihrer
    Reihenfolge, und auch dann, wenn die öffentliche Ausgabe sie nicht hatte (dann ohne KI-Vorschlag).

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
    rows += [{"id": i, "link": originale[i].link} for i in vorgemerkt
             if i in originale and i not in {r["id"] for r in rows}]
    rang = {i: n for n, i in enumerate(vorgemerkt)}
    rows.sort(key=lambda r: rang.get(r["id"], len(rang)))
    out = []
    for r in rows[:hoechstens]:
        a = originale[r["id"]]
        stand = kompass._digest(a.title[:160] + (a.teaser or "")[:160])
        geaendert = bool(r.get("rev")) and r["rev"] != stand
        out.append({
            "id": r["id"], "link": "https://www.diepresse.com/" + r["link"].split(".com/", 1)[1],
            "ressort": a.ressort if a.ressort != "Startseite" else (r.get("tags") or ["Aktuell"])[0],
            "zeit": _uhrzeit(a), "abo": "[premium]" in a.title.lower(), "aktualisiert": geaendert,
            "titel": titelcheck.ohne_abo_vermerk(a.title), "text": a.teaser,
        })
        if r.get("fact"):
            text = kompass._RESSORT_ENDE_RE.sub("", r["fact"])
            _setze_kurztext(out[-1], text, hinweise(r["title"], text, out[-1]["titel"], a.teaser, geaendert))
    return out


def _setze_kurztext(m: dict, text: str, warnungen: list[str]) -> None:
    m["kurz"] = "" if warnungen else text
    m["ki"] = {"text": text, "hinweise": warnungen}


def lies_fuer_dich(pfad: Path, meldungen: list[dict]) -> None:
    """Texte für den Ausblick, je Geschichte, aus einer geprüften Datei.

    {"41567510": {"stand": "<Schlagzeile> <Vorspann>", "kurz": "Was ist passiert?",
                  "lesen": "Warum lesenswert?", "texte": {"alle": "…", "miete": "…"}}}
    Hat sich das Original seither geändert, fallen sie weg: Sie könnten nicht mehr stimmen.
    """
    daten = json.loads(pfad.read_text(encoding="utf-8")) if pfad.exists() else {}
    for m in meldungen:
        eintrag = daten.get(m["id"], {})
        if eintrag and eintrag.get("stand") != f"{m['titel']} {m['text']}":
            print(f"Text für den Ausblick entfällt, Original geändert: {m['titel']}")
            eintrag = {}
        if kurz := eintrag.get("kurz"):
            _setze_kurztext(m, kurz, hinweise("", kurz.replace("**", ""), m["titel"], m["text"]))
            for warnung in m["ki"]["hinweise"]:
                print(f"Kurztext nicht übernommen ({m['titel']}): {warnung}")
        m["lesen"] = eintrag.get("lesen", "")
        m["fuer"] = {k: v for k, v in eintrag.get("texte", {}).items() if isinstance(v, str)}


def ganze_saetze(text: str) -> str:
    """Die Feeds schneiden manchen Vorspann mitten im Satz ab."""
    text = text.strip()
    if re.search(r"[.!?…][“\"]?$", text):
        return text
    ganz = re.match(r"(.*[^\d][.!?][“\"]?) (?=[A-ZÄÖÜ„])", text)
    return ganz[1] if ganz else text + " …"


def archiv(artikel: list, ohne: set[str] = frozenset()) -> list[dict]:
    """Artikel, aus denen Fragen beantwortet werden: Schlagzeile und Vorspann im Wortlaut.

    Nur Abo-Artikel, denn Agenturmeldungen sind frei zugänglich.
    """
    out = {}
    for a in artikel:
        key = kompass.presse_id(a.link)
        if not key or key in ohne or not a.teaser or "[premium]" not in a.title.lower():
            continue
        if key not in out or out[key]["ressort"] == "Aktuell":
            out[key] = {"titel": titelcheck.ohne_abo_vermerk(a.title), "text": ganze_saetze(a.teaser),
                        "link": a.link, "zeit": _uhrzeit(a), "abo": True,
                        "ressort": "Aktuell" if a.ressort == "Startseite" else a.ressort}
    return list(out.values())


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
        feeds = (config or {}).get("feeds", []) + [
            {"name": n, "url": f"https://www.diepresse.com/rss/{n}"} for n in ARCHIV_RESSORTS]
        # Die Startseite zuletzt: Bei doppelten Artikeln soll das Fachressort dabeistehen.
        feeds.sort(key=lambda f: f["name"] == "Startseite")
        artikel = fetch.fetch_all({"feeds": feeds, "max_articles_per_feed": 500}).articles
    data = json.loads(match[1])
    vorgemerkt = list(json.loads(fuer.read_text(encoding="utf-8"))) if fuer.exists() else []
    meldungen = auswahl(data, artikel, 3 * MAX_MELDUNGEN if live else MAX_MELDUNGEN, vorgemerkt)
    if not meldungen:
        raise ValueError("Keine Meldung der Ausgabe steht noch in den Presse-Feeds. "
                         "Den Prototyp am Tag der Ausgabe bauen.")
    lies_fuer_dich(fuer, meldungen)
    if live:
        hole_angaben(meldungen)
        # Nur eigene Geschichten der „Presse“, keine Agenturmeldungen, und jede mit Gesicht.
        for m in meldungen:
            if not m["autor"]:
                print(f"Keine eigene Geschichte mit Autor und Foto, nicht aufgenommen: {m['titel']}")
        meldungen = [m for m in meldungen if m["autor"]][:MAX_MELDUNGEN]
        if not meldungen:
            raise ValueError("Keine Meldung mit Autor und Foto gefunden.")
    jetzt = (jetzt or datetime.now(WIEN)).astimezone(WIEN)
    daten = {"ausgabe": data["edition"], "abgeglichen": jetzt.isoformat(timespec="minutes"),
             "wps": WOERTER_PRO_SEKUNDE, "meldungen": meldungen,
             "archiv": archiv(artikel, {m["id"] for m in meldungen})}
    ordner = Path(__file__).parent
    # Die Schriften stecken in der Datei, damit sie überall gleich aussieht und nichts nachlädt.
    schriften = "".join(
        f'@font-face{{font-family:"{name}";font-weight:200 900;src:url(data:font/woff2;base64,'
        f'{base64.b64encode((ordner / "schriften" / f"{datei}.woff2").read_bytes()).decode()}) format("woff2")}}'
        for name, datei in SCHRIFTEN.items())
    payload = json.dumps(daten, ensure_ascii=False).replace("<", r"\u003c")
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_text(
        '<!doctype html><html lang="de-AT"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<meta name="robots" content="noindex"><meta name="color-scheme" content="light dark">'
        f'<title>Auf Stand · Prototyp</title><style>{schriften}{(ordner / "presse.css").read_text(encoding="utf-8")}</style>'
        '</head><body><div id="app"></div>'
        f'<script type="application/json" id="daten">{payload}</script>'
        f'<script>{(ordner / "presse.js").read_text(encoding="utf-8")}</script></body></html>',
        encoding="utf-8")
    return ziel
