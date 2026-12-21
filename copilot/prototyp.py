"""Presse-Prototyp: dieselbe App nur mit Presse-Artikeln, als eine Datei zum Vorführen.

`python -m copilot.main prototyp` liest die zuletzt veröffentlichte Startseite und
schreibt out/presse-prototyp.html. Kein API-Aufruf, kein Deploy: site/ und die
öffentliche App bleiben neutral. Farben und Satz lehnen sich an diepresse.com an.
Logo und Hausschriften sind bewusst nicht enthalten.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from . import kompass, quellentreue

BASE_DIR = Path(__file__).resolve().parent.parent
_HUELLE = """<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex"><meta name="theme-color" content="#fffdfb">
<title>auf-stand</title><style>body{margin:0}</style></head><body><div class="app"></div></body></html>"""


def nur_presse(data: dict) -> dict:
    """Nur Presse-Artikel, ohne Kurztexte, die ihrer Originalschlagzeile widersprechen."""
    rows = []
    for row in data["rows"]:
        if row.get("source"):
            continue
        original = row["link"].rstrip("/").rsplit("/", 1)[-1].replace("-", " ")
        text = f"**Was ist neu:** {row.get('fact', '')}"
        if row.get("fact") and (
            quellentreue.ist_umkehrung(row["title"], original)
            or quellentreue.ist_vollzug_statt_absicht(row["title"], text, original)
        ):
            continue
        rows.append({**row, **{k: kompass._RESSORT_ENDE_RE.sub("", row[k])
                               for k in ("fact", "why", "next") if row.get(k)}})
    return {**data, "brand": "presse", "rows": rows}


def baue(quelle: Path = BASE_DIR / "site" / "index.html",
         ziel: Path = BASE_DIR / "out" / "presse-prototyp.html") -> Path:
    treffer = re.search(r'<script type="application/json" id="briefing-data">(.*?)</script>',
                        quelle.read_text(encoding="utf-8"), re.DOTALL)
    if not treffer:
        raise SystemExit(f"Keine Ausgabe in {quelle} gefunden.")
    css = (Path(__file__).parent / "presse.css").read_text(encoding="utf-8")
    seite = kompass.einbauen(_HUELLE, nur_presse(json.loads(treffer[1])), extra_css=css)
    seite = re.sub(r"<title>.*?</title>", "<title>auf-stand · Presse-Prototyp</title>", seite, count=1)
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_text(seite, encoding="utf-8")
    return ziel
