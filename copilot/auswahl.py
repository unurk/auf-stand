"""Private Auswahl im Browser aus öffentlichen Artikeltiteln, ohne Leserprofil im Build."""

import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit


def katalog(artikel):
    """Nur datierte öffentliche Presse-Links, ohne Teaser, Parameter oder Nutzerdaten."""
    items = {}
    for item in artikel:
        try:
            day = date.fromisoformat(item.get("date")).isoformat()
            url = urlsplit(item["link"])
            title = item["title"].strip()
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
        match = re.fullmatch(r"/(\d+)(?:/[^/?#\s]*)?/?", url.path)
        if not title or not match or url.hostname not in ("diepresse.com", "www.diepresse.com"):
            continue
        key = match[1]
        if key not in items or day > items[key]["date"]:
            items[key] = dict(date=day, title=title[:300], link="https://www.diepresse.com" + url.path)
    return sorted(items.values(), key=lambda a: a["date"], reverse=True)[:160]


def einbauen(page, artikel, *, editor=False):
    marker = '<h1>Meine Themen</h1>' if editor else '</header>'
    if marker not in page:
        return page
    folder = Path(__file__).parent
    css = (folder / "auswahl.css").read_text(encoding="utf-8")
    js = (folder / "auswahl.js").read_text(encoding="utf-8")
    data = json.dumps(katalog(artikel), ensure_ascii=False).replace("<", r"\u003c")
    form = """
      <details id="interessen">
        <summary>Was interessiert dich?</summary>
        <form id="wunsch" autocomplete="off">
          <label for="freitext">Beschreibe deine Interessen</label>
          <textarea id="freitext" rows="3" maxlength="600" spellcheck="false"
            placeholder="Mich interessieren Mieten in Wien und Strompreise, aber kein Fußball."></textarea>
          <label for="ausschluss">Ausblenden (optional)</label>
          <input id="ausschluss" maxlength="200" placeholder="z. B. Promis, Motorsport">
          <p>Wir vergleichen Begriffe und Synonyme mit aktuellen Überschriften. Dein Text bleibt in diesem Browser. Die reguläre Ausgabe und Telegram bleiben unverändert.</p>
          <button type="submit" class="as-btn-primary">Auswahl anzeigen</button>
          <button type="button" id="vergessen">Löschen</button>
        </form>
      </details>""" if editor else '<a class="anpassen" href="dossier.html#interessen">Anpassen</a>'
    block = f"""
    <section class="auswahl" id="fuer-dich" hidden aria-label="Für dich">
      <div class="rubrik">Für dich</div>
      {form}
      <p id="trefferinfo" role="status"></p>
      <div id="vorschlaege"></div>
    </section>
    <script type="application/json" id="katalog">{data}</script>"""
    return (page.replace(marker, marker + block, 1)
            .replace("</head>", f"<style>{css}</style></head>", 1)
            .replace("</body>", f"<script>{js}</script></body>", 1))
