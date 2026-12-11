"""Freitextauswahl ohne Übermittlung des Profils an die Pipeline."""

import shutil
import subprocess

import pytest

from copilot.auswahl import einbauen, katalog


def item(n, title):
    return dict(link=f"https://www.diepresse.com/{n}/artikel?query=test",
                date="2026-12-11", title=title, teaser="Nicht publizieren")


def test_katalog_nur_oeffentliche_felder():
    raw = item(11, "Titel")
    assert katalog([raw, raw, dict(raw, link="https://example.org/1"), dict(raw, date=None)]) == [
        dict(title="Titel", link="https://www.diepresse.com/11/artikel", date="2026-12-11")
    ]
    page = einbauen("<head></head><body><header></header></body>", [item(1, "</script><b>")])
    assert "</script><b>" not in page
    assert "Nicht publizieren" not in page


def test_browser_interessen(tmp_path):
    browser = shutil.which("google-chrome") or shutil.which("chromium")
    if not browser:
        pytest.skip("Chrome fehlt")
    items = [item(1, "Mietrecht in Wien"), item(2, "Wiener Fußball"),
             item(3, "Stromkosten sinken"), item(4, "Kinder spielen"),
             item(5, "KI im Alltag"), item(6, "Mieten und Fußball")]
    page = einbauen('<html lang="de"><head><meta charset="utf-8"></head>'
                    '<body><h1>Meine Themen</h1></body></html>', items, editor=True)
    js = """
    const get = id => document.getElementById(id);
    const check = (v, msg) => { if (!v) throw Error(msg); };
    const choose = (text, exclude='') => {
      get('interessen').open = true;
      get('freitext').value = text;
      get('ausschluss').value = exclude;
      get('wunsch').requestSubmit();
      return Array.from(get('vorschlaege').children, a => a.pathname);
    };
    const result = choose('Mich interessieren Mieten in Wien und Strompreise, aber kein Fußball.');
    check(result.join() === '/1/artikel,/3/artikel', 'Ranking und Ausschluss');
    check(localStorage.getItem('presse:interessen:v1').includes('Mieten'), 'Speichern');
    check(choose('KI').join() === '/5/artikel', 'KI / Kinder');
    check(choose('Mieten', 'Fußball').join() === '/1/artikel', 'Ausschlussfeld');
    check(choose('Vulkane').length === 0, 'Keine fremden Treffer');
    get('vergessen').click();
    check(!localStorage.getItem('presse:interessen:v1') && !get('freitext').value, 'Löschen');
    document.body.dataset.test = 'passed';
    """
    source = tmp_path / "auswahl.html"
    source.write_text(page.replace("</body>", "<script>" + js + "</script></body>"), encoding="utf-8")
    result = subprocess.run(
        [browser, "--headless", "--no-sandbox", "--disable-background-networking",
         f"--user-data-dir={tmp_path / 'profile'}", "--window-size=390,844",
         "--dump-dom", source.as_uri()], capture_output=True, text=True, timeout=30,
    )
    assert 'data-test="passed"' in result.stdout, result.stderr[-1500:]
