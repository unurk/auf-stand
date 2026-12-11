"""Regressionen der Themen-Ansicht und ihrer Artikelzuordnung."""

from types import SimpleNamespace
from datetime import date
import shutil
import subprocess

import pytest

from copilot import state, themen


def test_kurze_kuerzel_und_zusammensetzungen():
    topics = [{"name": kw, "schlagwort": kw} for kw in ("EU", "KI", "Miet")]
    titles = ["Heute neue Regeln für Kinder", "EU-Rat", "KI im Alltag", "Mietrecht"]
    articles = [SimpleNamespace(title=t, teaser=None, published=None, link="https://example.org")
                for t in titles]
    data = {}
    state.save_topic_articles(data, topics, articles)
    assert [a["title"] for group in data["topic_articles"].values() for a in group] == titles[1:]
    state.update_dossier(data, "## Deine Themen\n**KI:** Heute neue Regeln", topics,
                         date.today().isoformat())
    assert list(data["dossier"]) == ["KI"]


def test_verlauf_und_links():
    history = [{"date": "2026-12-11", "summary": text} for text in ("Morgen", "Abend")]
    article = {"date": "2026-12-10", "link": "https://example.org/", "title": "A & B"}
    day, markup = themen.karte("X", "Y", history, [article, article, dict(article, link="")])
    assert day == "2026-12-11"
    assert markup.index("Abend") < markup.index("Morgen")
    assert markup.count("A &amp; B") == 1
    assert "Frühere Entwicklungen (1)" in markup


def beispiel():
    return themen.uebersicht(
        ["Miete", "Energie", "Miete"], {},
        {"Energie": [{"date": "2026-12-11", "link": "https://example.org", "title": "Strompreis"}]},
        [],
    )


def test_sortierung_und_duplikate():
    markup = beispiel()
    assert markup.count('class="dossier-topic"') == 2
    assert markup.index('data-topic-name="Energie"') < markup.index('data-topic-name="Miete"')


def test_mobil_im_browser(tmp_path):
    browser = shutil.which("google-chrome") or shutil.which("chromium")
    if not browser:
        pytest.skip("Kein Chrome installiert")
    page = themen.ausstatten('<html lang="de"><head><meta charset="utf-8"></head><body>'
                             + beispiel() + '</body></html>')
    test = """
    const get = id => document.getElementById(id);
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    const visible = () => document.querySelectorAll('article:not([hidden])').length;
    check(visible() === 2, 'Übersicht');
    get('suche').value = 'strompreis';
    get('suche').oninput();
    check(visible() === 1 && document.querySelector('details[open]'), 'Suche');
    document.querySelector('.merken').click();
    get('suche').value = '';
    get('meine').click();
    check(visible() === 1, 'Favoriten');
    get('hinzu').click();
    get('eigen').elements.titel.value = 'Wohnbau';
    get('eigen').elements.wort.value = 'Bau';
    get('eigen').requestSubmit();
    check(visible() === 2 && get('meine').textContent === 'Favoriten (2)', 'Zählung');
    check(get('as-cmd-text').textContent.includes('/thema-neu Wohnbau|Bau'), 'Telegram');
    check(JSON.parse(localStorage.getItem('copilot_prefs')).length === 2, 'Speichern');
    document.querySelector('.entfernen').click();
    check(visible() === 1, 'Entfernen');
    document.body.dataset.test = 'passed';
    """
    source = tmp_path / "themen.html"
    source.write_text(page.replace("</body>", "<script>" + test + "</script></body>"), encoding="utf-8")
    result = subprocess.run(
        [browser, "--headless", "--no-sandbox", "--disable-background-networking",
         f"--user-data-dir={tmp_path / 'profile'}", "--window-size=390,844",
         "--dump-dom", source.as_uri()], capture_output=True, text=True, timeout=30,
    )
    assert 'data-test="passed"' in result.stdout, result.stderr[-1500:]
