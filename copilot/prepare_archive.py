"""Historische Exporte beim Pages-Deploy bis zum nächsten regulären Neubau angleichen."""
from pathlib import Path
import re


def remove_epaper(html):
    # Frühe Exporte haben am Seitenende kein schließendes </p>.
    return re.sub(r'<p>📰 <strong>Die Presse — E-Paper</strong>[^<]*<a [^>]+>[^<]*</a>(?:</p>)?', '', html)


def remove_streak(html):
    """Die öffentliche Ausgabe kennt die Leseserie des Besuchers nicht."""
    return re.sub(
        r"(Du bist informiert|You(?:'|&#x27;)re informed) — (?:\d+\. Tag in Folge|day \d+ in a row)",
        r"\1", html,
    )


def neutral(html):
    html = remove_streak(remove_epaper(html))
    html = html.replace(' · Die Presse · auf-stand</title>', ' · auf-stand</title>')
    html = html.replace('class="wordmark-text">Die Presse</div>', 'class="wordmark-text">auf-stand</div>')
    html = html.replace('    <div class="copilot-pill">auf-stand</div>\n', '')
    html = html.replace('Von der „Presse"-Redaktion', 'KI-Zusammenfassung')
    html = html.replace('Die Presse kuratiert um', 'Ausgaben um')
    html = html.replace('favicon-32.png" sizes="32x32" type="image/png"', 'zeichen.svg" type="image/svg+xml"')
    html = html.replace('apple-touch-icon.png', 'aufstand-touch.png')
    return re.sub(r'  <a href="https://www\.diepresse\.com/epaper" class="tab".*?</a>\n', '', html)


def clean(folder):
    for path in folder.glob("*.html"):
        html = path.read_text(encoding="utf-8")
        updated = re.sub(r"<script>window\.__ZAEHLER__=.*?</script>", "", html, flags=re.S)
        updated = neutral(updated)
        if updated != html:
            path.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    clean(Path("site/archiv"))
    for path in Path("site/nyt").rglob("*.html"):
        html = path.read_text(encoding="utf-8")
        updated = remove_streak(html).replace('<span>Presse</span>', '<span>auf-stand</span>')
        if updated != html:
            path.write_text(updated, encoding="utf-8")
