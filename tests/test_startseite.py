"""Startseite mit und ohne gespeicherten Lesestand."""

import shutil
import subprocess
from pathlib import Path

from copilot import startseite


BEISPIEL = (
    '<header class="lagebild-header" data-ausgabe="2026-12-11-abend">'
    '<h1>Wien &amp; Tirol</h1><p class="byline">Redaktion</p>'
    '<div class="audio-player"><audio controls></audio></div></header>'
    '<div class="highlights"><p><strong>Heute wichtig:</strong></p>'
    '<p>Wien &amp; Tirol</p></div><hr>'
    '<h2>Wien &amp; Tirol</h2><p><strong>Was ist neu:</strong> Bericht.</p>'
    '<p><strong>Warum es zählt:</strong> Kontext.</p>'
    '<p><strong>Was kommt:</strong> Vorschau.</p>'
    '<div class="article-fb" data-key="2026-12-11|abend|0">'
    '<button data-title="Wien &amp; Tirol">Teilen</button></div>'
    '<h2 class="pruef-head">Geprüft</h2><div class="done">Lesezeit ca. 45 Sekunden.</div>'
)


def test_titel_einmal_und_audio_erreichbar():
    page = startseite.einstieg(BEISPIEL)
    assert page.count(">Wien &amp; Tirol<") == 1
    assert "1 Meldung · ca. 45 Sekunden Lesezeit" in page
    assert "KI-Einordnung" in page and "Ausblick" in page
    assert page.index("</details>") < page.index("<audio")
    assert startseite.artikel(page) == [("2026-12-11|abend|0", "Wien & Tirol")]
    assert startseite.einstieg(page) == page


def test_eigene_leitzeile_und_zusatzinfos_bleiben():
    page = BEISPIEL.replace("<h1>Wien &amp; Tirol", "<h1>Heute in Österreich")
    page = page.replace("<p>Wien &amp; Tirol", "<p>Ein zusätzlicher Hinweis")
    result = startseite.einstieg(page)
    assert "Heute in Österreich" in result and "zusätzlicher Hinweis" in result
    assert startseite.einstieg("<h1>Ruhiger Tag</h1>") == "<h1>Ruhiger Tag</h1>"


def test_lesestand():
    if not shutil.which("node"):
        import pytest
        pytest.skip("Node für JS-Test nicht installiert")
    js = Path(startseite.__file__).with_suffix(".js").read_text(encoding="utf-8")
    cases = """
const assert = require('node:assert/strict');
const liste = ['abend','mittag','morgen'].map(id => ({id}));
const check = (ids, start) => rueckblick(liste, id => ids.includes(id), start);
assert.deepEqual(check([], null).offen, []);
assert.deepEqual(check(['morgen'], 'morgen').offen, [liste[1]]);
assert.deepEqual(check(['abend','morgen'], 'morgen').offen, [liste[1]]);
assert.deepEqual(check(['abend','mittag','morgen'], 'morgen').offen, []);
assert.equal(check(['mittag'], 'mittag').letzte, liste[1]);
assert.equal(check([], 'gestern').letzte, undefined);
assert.equal(check([], 'gestern').offen.length, 2);
"""
    subprocess.run(["node", "-e", "const window={}, document={getElementById:()=>null};\n"
                    + js + cases], check=True)
