"""Presse-Prototyp: nur Presse-Artikel, eine Datei, öffentliche App bleibt neutral."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from copilot import kompass, prototyp

ASSETS = Path(kompass.__file__).parent
TAG = "2026-12-21"


def zeile(nr, titel, slug, **mehr):
    return {"id": str(nr), "title": titel, "link": f"https://www.diepresse.com/{nr}/{slug}",
            "date": TAG, "edition": f"{TAG}-abend", "earlier": [], "position": 0, **mehr}


DATEN = {"edition": f"{TAG}-abend", "rows": [
    zeile(1, "Bawag sperrt App", "bawag-sperrt-app", fact="Karten funktionieren. (Wissenschaft/Tech)"),
    zeile(2, "Sozialplan für 190 Mitarbeiter des Ardo-Werks gerettet",
          "nach-aus-fuer-ardo-werk-sozialplan-soll-am-montag-praesentiert-werden", fact="Verhandelt wird noch."),
    zeile(3, "EU-Verbrenner-Aus vorerst gescheitert", "aus-vom-verbrenner-aus-vorerst-gescheitert",
          fact="Vom Tisch."),
    {**zeile(4, "Fremde Meldung", "x"), "source": "ORF", "link": "https://orf.at/stories/1/"},
]}


def test_nur_presse_und_keine_widersprueche_zum_original():
    daten = prototyp.nur_presse(DATEN)
    assert [r["id"] for r in daten["rows"]] == ["1"]
    assert daten["rows"][0]["fact"] == "Karten funktionieren."
    assert daten["brand"] == "presse" and "brand" not in DATEN


def test_eine_datei_ohne_fremde_quellen(tmp_path):
    index = tmp_path / "index.html"
    index.write_text('<script type="application/json" id="briefing-data">'
                     + json.dumps(DATEN) + "</script>", encoding="utf-8")
    seite = prototyp.baue(index, tmp_path / "out" / "p.html").read_text(encoding="utf-8")
    daten = json.loads(re.search(r'id="briefing-data">(.*?)</script>', seite, re.S)[1])
    assert len(daten["rows"]) == 1 and "orf.at/stories" not in seite
    assert "[data-brand=presse]" in seite and 'content="noindex"' in seite
    assert not re.search(r'<(?:script|link|img)[^>]+(?:src|href)=', seite)


def test_oeffentliche_app_bleibt_neutral():
    seite = kompass.einbauen("<head></head><body></body>", DATEN)
    assert "[data-brand=presse]" not in seite and '"brand"' not in seite


@pytest.mark.parametrize("ende", ["(Wissenschaft/Tech)", "(Recht/Justiz)", "(Wirtschaft · Bericht: Max Muster)"])
def test_ressort_notiz_steht_nicht_auf_der_karte(ende):
    html = (f'<h2>T</h2><p><strong>Was ist neu:</strong> Die Bank (Bawag) prüft. {ende}</p>'
            '<a class="source-link" href="https://www.diepresse.com/1/x">Lesen</a>')
    assert next(kompass._stories(html))["fact"] == "Die Bank (Bawag) prüft."
    # Andere Klammern gehören zum Text.
    assert next(kompass._stories(html.replace(ende, "(ÖVP)")))["fact"].endswith("(ÖVP)")


def test_empfehlungen_mit_kurztext_zuerst_und_presse_ergaenzt_nur_von_heute():
    if not shutil.which("node"):
        pytest.skip("Node fehlt")
    subprocess.run(["node", "-e", """
const assert=require('node:assert/strict');
const {compute,selection}=require('./kompass.js');
const memory=()=>({read:{},votes:{},radar:[]}), prefs={text:'',exclude:''};
const pick=data=>selection(data,compute(data,prefs,memory()),true,memory()).map(r=>r.id);
const row=(id,title,more)=>({id,title,link:'https://example.org/'+id,date:'2026-12-21',edition:'',earlier:[],...more});
// 21.12.: „Erwin Wurm zu Gast“ stand ohne Text als erste Empfehlung.
const orf=[row('leer','Erwin Wurm zu Gast',{source:'ORF'}),
  row('text','RBI erhält Zugriff auf Milliarden',{source:'ORF',fact:'Die Bank hat eine Genehmigung erhalten.'})];
assert.equal(pick({edition:'2026-12-21-abend',rows:orf})[0],'text');
const presse=[row('heute','Zinsen steigen',{fact:'Neu.',edition:'2026-12-21-morgen',position:0}),
  row('gestern','Mieten sinken',{fact:'Alt.',date:'2026-12-20',edition:'2026-12-20-abend',position:0})];
assert.deepEqual(pick({edition:'2026-12-21-abend',brand:'presse',rows:presse}),['heute']);
assert.deepEqual(pick({edition:'2026-12-21-abend',rows:presse}),[]);
"""], cwd=ASSETS, check=True)
