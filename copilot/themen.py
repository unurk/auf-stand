"""Deutsche Themenübersicht. Die Auswahl bleibt auf dem Gerät."""

from datetime import date
from html import escape
from pathlib import Path
from urllib.parse import urlsplit


def _datum(value):
    try:
        return date.fromisoformat(value).isoformat()
    except (TypeError, ValueError):
        return ""


def _zeit(value):
    return (f'<time datetime="{value}">{date.fromisoformat(value):%d.%m.%Y}</time>'
            if value else "")


def _artikel(articles):
    seen = set()
    for item in sorted(articles, key=lambda a: _datum(a.get("date")), reverse=True):
        url = (item.get("link") or "").strip()
        try:
            parsed = urlsplit(url)
        except ValueError:
            continue
        if parsed.scheme not in ("https", "http") or not parsed.hostname:
            continue
        if item.get("title") and url not in seen:
            seen.add(url)
            yield _datum(item.get("date")), url, item["title"]


def karte(name, kw, entries, articles, question=""):
    if kw.casefold() == "miet":
        # Die unbelegte Altmeldung steht noch im Verlauf älterer Ausgaben.
        entries = [e for e in entries if "bei Vermietungen, die deine Rechte und Pflichten als Mieter"
                   not in (e.get("summary") or "")]
    if kw.casefold() == "zoll":
        from .state import _thementreffer
        entries = [e for e in entries if _thementreffer(kw, e.get("summary") or "")]
        articles = [a for a in articles if _thementreffer(kw, a.get("title") or "")]
    # Bei mehreren Ausgaben am selben Tag ist der letzte Eintrag der jüngste.
    history = sorted(
        [(_datum(e.get("date")), e["summary"]) for e in reversed(entries) if e.get("summary")],
        key=lambda pair: pair[0], reverse=True,
    )
    links = list(_artikel(articles))
    latest = max(history[0][0] if history else "", links[0][0] if links else "")
    label = "1 Artikel" if len(links) == 1 else f"{len(links)} Artikel"
    if not links:
        label = "Verlauf" if history else "Noch keine Beiträge"
    body = ""
    if history:
        when, summary = history[0]
        body += f'<p class="topic-stand">{_zeit(when)}{escape(summary)}</p>'
    if links:
        items = "".join(
            f'<li class="topic-article"><a href="{escape(url)}" target="_blank" rel="noopener">'
            f'<span class="topic-article-title">{escape(title)}</span>{_zeit(when)}</a></li>'
            for when, url, title in links
        )
        body += f'<ul class="topic-articles">{items}</ul>'
    if len(history) > 1:
        items = "".join(f'<li>{_zeit(day)}{escape(text)}</li>' for day, text in history[1:])
        body += f'<details class="verlauf"><summary>Frühere Entwicklungen ({len(history)-1})</summary><ol>{items}</ol></details>'
    if question:
        body += f'<p class="as-card-q">{escape(question)}</p>'
    return latest, (
        f'<article class="dossier-topic" data-topic-name="{escape(name)}" data-kw="{escape(kw)}">'
        f'<details><summary><span class="thema-meta">#{escape(kw)} · {label} {_zeit(latest)}</span>'
        f'<span class="thema-titel">{escape(name)}</span></summary>'
        f'{body or "<p>Hier gibt es noch keine Meldungen.</p>"}</details>'
        '<button type="button" class="merken" aria-pressed="false" hidden>☆</button></article>'
    )


def uebersicht(topics, dossier, articles, questions):
    from .synthesize import topic_name, topic_keyword

    fragen = {q["name"]: q["question"] for q in questions or []}
    cards = {}
    for topic in topics:
        name = topic_name(topic)
        if not name or name in cards:
            continue
        question = fragen.get(name) or (topic.get("assessment_question") if isinstance(topic, dict) else "")
        cards[name] = karte(name, topic_keyword(topic), dossier.get(name, []),
                            articles.get(name, []), question)
    ordered = sorted(cards.values(), key=lambda pair: pair[0], reverse=True)
    return """
<section id="themen">
  <h1>Meine Themen</h1>
  <div id="werkzeuge" hidden>
    <input id="suche" type="search" aria-label="Themen und Artikel durchsuchen" placeholder="Thema oder Artikel suchen">
    <div class="filter">
      <button id="alle" aria-pressed="true">Alle</button>
      <button id="meine" aria-pressed="false">Favoriten</button>
      <button id="hinzu" aria-expanded="false" aria-controls="eigen">+ Thema</button>
    </div>
    <form id="eigen" hidden>
      <label>Eigenes Thema<input name="titel" required maxlength="90" placeholder="Pensionsreform"></label>
      <label>Schlagwort<input name="wort" required maxlength="32" placeholder="Pension"></label>
      <button class="as-btn-primary">Hinzufügen</button>
      <p role="alert" id="fehler"></p>
    </form>
    <p id="hinweis" role="status"></p>
    <p id="speicher" hidden>Deine Auswahl gilt nur, solange diese Seite geöffnet ist.</p>
    <details id="sync" hidden><summary>Auswahl an Telegram übertragen</summary>
      <p>Die Sterne gelten auf diesem Gerät. Sende die Befehle einzeln an deinen Bot, um auch das Lagebild anzupassen.</p>
      <pre class="as-cmd-box" id="as-cmd-text"></pre>
      <button id="kopieren" class="tg-copy-btn">Kopieren</button>
    </details>
  </div>
  <div id="topic-list">""" + "".join(card for _, card in ordered) + """
  </div>
</section>
"""


def ausstatten(page):
    folder = Path(__file__).parent
    css = (folder / "themen.css").read_text(encoding="utf-8")
    js = (folder / "themen.js").read_text(encoding="utf-8")
    return page.replace("</head>", f"<style>{css}</style></head>", 1).replace(
        "</body>", f"<script>{js}</script></body>", 1
    )
