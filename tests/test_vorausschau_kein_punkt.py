"""#43 (11.12.2026): Termin-Vorausschau „📅 Diese Woche noch" ist kein Punkt.

Die Web-Ansicht hängte die Feedback-/Teilen-Leiste an jede <h2> außer
„Deine Themen" — auch an die Vorausschau (Leiste Nr. 3 bei nur 3 Punkten).
Der tägliche Qualitätscheck zählte sie deshalb als 4. Punkt: „Heute wichtig
(3) spiegelt die 4 Punkte nicht", „Quell-Link fehlt bei Punkt 4".
"""
import re
from datetime import date, datetime
from pathlib import Path

from copilot import pruefung, slot, webview

ROOT = Path(__file__).resolve().parent.parent
SEITE = ROOT / "site/archiv/2026-12-11-morgen.html"


def _punkt(titel, link):
    return (f"<h2>{titel}</h2>\n  <p><strong>Was ist neu:</strong> Etwas.</p>\n"
            f'  <p><a class="source-link" href="{link}">Weiterlesen bei der Presse →</a></p>\n')


INHALT = (
    _punkt("Nationalrat beschließt neue Sozialhilfe", "https://www.diepresse.com/1/a")
    + _punkt("Impfungen in Apotheken ab 2027", "https://www.diepresse.com/2/b")
    + "<h2>📅 Diese Woche noch</h2>\n  <p>- Do 17. Dez. · EZB-Ratssitzung</p>\n"
    + "<h2>📅 Still ahead this week</h2>\n  <p>- Thu Dec 17 · ECB</p>\n<hr>"
)


def test_vorausschau_bekommt_keine_feedback_leiste():
    out = webview._add_article_feedback(INHALT, "2026-12-11", "morgen")
    assert re.findall(r'data-key="([^"]+)"', out) == ["2026-12-11|morgen|0", "2026-12-11|morgen|1"]
    vorausschau = out[out.index("📅 Diese Woche noch"):]
    assert 'class="article-fb"' not in vorausschau


def test_echte_seite_vom_11_12_nach_neuaufbau_ohne_befund(tmp_path):
    h = SEITE.read_text(encoding="utf-8")
    a, b = h.index('<div class="wrap">'), h.index('<nav class="tabbar">')
    neu = h[:a] + webview._add_article_feedback(h[a:b], "2026-12-11", "morgen") + h[b:]
    assert len(re.findall(r'class="article-fb"', neu)) == 3
    (tmp_path / SEITE.name).write_text(neu, encoding="utf-8")
    d = date(2026, 12, 11)
    befunde = pruefung.pruefe(
        d, "morgen", {"editions": {"morgen": {"time": "06:00"}}}, archiv=tmp_path,
        commit_zeit=lambda p: datetime(2026, 12, 11, 6, 2, tzinfo=slot.WIEN),
        jetzt=datetime(2026, 12, 11, 8, 0, tzinfo=slot.WIEN),
    )
    assert befunde == []
