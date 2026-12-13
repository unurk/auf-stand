"""Kompakter Einstieg nur für die deutsche Startseite. Archivtexte bleiben erhalten."""

import html
import re
from pathlib import Path

_ASSETS = Path(__file__).parent


def _text(markup: str) -> str:
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", markup)).split())


def einstieg(content: str) -> str:
    count = content.count('<div class="article-fb"')
    if not count or not all(tag in content for tag in (
        '<header class="lagebild-header"', '<p class="byline">', '<h1>', '</header>',
    )):
        return content

    # Nur die Liste ausblenden, wenn jede Zeile auch als Kartentitel vorkommt.
    titles = {_text(t) for t in re.findall(r"<h2>(.*?)</h2>", content, re.S)}
    box = re.search(r'<div class="highlights">(.*?)</div>', content, re.S)
    if box:
        rows = re.findall(r"<p>(.*?)</p>", box[1], re.S)
        if len(rows) > 1 and _text(rows[0]) == "Heute wichtig:" and all(
            _text(row) in titles for row in rows[1:]
        ):
            content = content[:box.start()] + content[box.end():]

    def headline(match):
        if _text(match[1]) not in titles:
            return '<h1 id="begrussung">Dein Überblick</h1><p class="leitzeile">' + match[1] + '</p>'
        return '<h1 id="begrussung">Dein Überblick</h1>'

    content = re.sub(r"<h1>(.*?)</h1>", headline, content, count=1, flags=re.S)
    duration = re.search(r"Lesezeit ca\.\s*(\d+)\s*Sekunden", content)
    meta = "1 Meldung" if count == 1 else f"{count} Meldungen"
    if duration:
        meta += f" · ca. {duration[1]} Sekunden Lesezeit"
    content = re.sub(
        r'<p class="byline">.*?</p>',
        f'<p class="byline">{meta}</p><div id="lesestand"></div>'
        '<details class="ausgabe-info"><summary>Ausgabe &amp; Begrüßung</summary>'
        '<p>KI-Zusammenfassung aus öffentlichen Kurztexten. Die Quellen stehen bei den Meldungen.</p>'
        '<label hidden id="namensfeld">Vorname auf diesem Gerät '
        '<input maxlength="32" autocomplete="off" placeholder="Optional"></label>',
        content, count=1, flags=re.S,
    )
    # Audio bleibt direkt erreichbar.
    end = '<div class="audio-player">' if '<div class="audio-player">' in content.split('</header>', 1)[0] else '</header>'
    content = content.replace(end, "</details>" + end, 1)
    for original, label, style in (
        ("Was ist neu", "Was ist neu", "meldung"),
        ("Warum es zählt", "KI-Einordnung", "analyse"),
        ("Was kommt", "Ausblick", "ausblick"),
    ):
        content = content.replace(
            f"<p><strong>{original}:</strong>",
            f'<p class="{style}"><strong>{label}</strong>',
        )
    return content


def ausstatten(page: str) -> str:
    if 'id="lesestand"' not in page:
        return page
    css = (_ASSETS / "startseite.css").read_text(encoding="utf-8")
    js = (_ASSETS / "startseite.js").read_text(encoding="utf-8")
    return page.replace("</head>", f"<style>{css}</style></head>", 1).replace(
        "</body>", f"<script>{js}</script></body>", 1
    )


def artikel(roh: str) -> list[tuple[str, str]]:
    """Nur die öffentlichen Titel und ihre bestehenden Feedback-Schlüssel."""
    return [
        (key, _text(title))
        for key, title in re.findall(
            r'<div class="article-fb" data-key="([^"]+)">(?:(?!</div>).)*?'
            r'data-title="([^"]+)"', roh, re.S
        )
    ]
