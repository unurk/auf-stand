"""Presse-Prototyp: Original vor KI-Text, eine Datei, öffentliche App bleibt neutral."""
from datetime import datetime, timezone
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from copilot import kompass, prototyp
from copilot.fetch import Article

ASSETS = Path(kompass.__file__).parent
TAG = "2026-12-21"
JETZT = datetime(2026, 12, 21, 20, 0, tzinfo=timezone.utc)


def artikel(nr, titel, teaser, ressort="Startseite"):
    return Article(str(nr), titel, teaser, f"https://www.diepresse.com/{nr}/slug", ressort, JETZT)


def zeile(nr, titel, fact, **mehr):
    return {"id": str(nr), "title": titel, "link": f"https://www.diepresse.com/{nr}/slug", "fact": fact,
            "why": "", "date": TAG, "edition": f"{TAG}-abend", "earlier": [], "position": 0, **mehr}


# Der Fall vom 21.12.: Die Kurzfassung war überholt, das Original längst geändert.
BAWAG = zeile(1, "Bawag und easybank lahmgelegt nach Security-Vorfall",
              "Bawag hat App und Online-Banking gesperrt. (Wissenschaft/Tech)",
              why="Betroffene Kunden haben aktuell keinen Zugriff auf ihre Finanzen.", rev="alter-stand")
BAWAG_NEU = artikel(1, "easybank, BAWAG und PayLife: Apps vorübergehend gesperrt",
                    "Inzwischen funktionieren die Services der BAWAG-Marken wieder.")
ALPHABET = artikel(2, "Alphabet zahlt in der EU nur 362 Millionen Dollar Steuern [premium]",
                   "Der Konzern wickelte sein Europageschäft großteils über Irland ab.", "Wirtschaft")


def test_leser_sehen_das_original_und_die_redaktion_den_hinweis():
    m = prototyp.auswahl({"edition": f"{TAG}-abend", "rows": [BAWAG]}, [BAWAG_NEU])[0]
    assert m["titel"] == BAWAG_NEU.title and m["text"] == BAWAG_NEU.teaser
    assert m["aktualisiert"] and "seither geändert" in m["ki"]["hinweise"][0]
    assert m["ki"]["text"].endswith("gesperrt.") and m["zeit"].endswith("21:00+01:00")


def test_unveraendertes_original_gilt_nicht_als_aktualisiert():
    rev = kompass._digest(BAWAG_NEU.title[:160] + BAWAG_NEU.teaser[:160])
    m = prototyp.auswahl({"edition": f"{TAG}-abend", "rows": [{**BAWAG, "rev": rev}]}, [BAWAG_NEU])[0]
    assert not m["aktualisiert"] and m["ki"]["hinweise"] == []


@pytest.mark.parametrize("titel, text, hinweis", [
    ("Alphabet umgeht EU-Steuern über Irland", "Der Konzern zahlt wenig.", "„umgeht“"),
    ("Alphabet zahlt 500 Millionen", "Der Konzern zahlt wenig.", "500"),
    ("Alphabet zahlt wenig", "Das betrifft dich.", "„du“"),
])
def test_hinweise_vor_der_freigabe(titel, text, hinweis):
    m = prototyp.auswahl({"edition": f"{TAG}-abend", "rows": [zeile(2, titel, text)]}, [ALPHABET])[0]
    assert m["abo"] and "[premium]" not in m["titel"] and m["ressort"] == "Wirtschaft"
    assert hinweis in " ".join(m["ki"]["hinweise"])


def test_auswahl_nur_heute_nur_presse_nur_mit_original_hoechstens_fuenf():
    rows = [zeile(10, "Zweite am Abend", "x", position=1), zeile(11, "Erste am Mittag", "x", edition=f"{TAG}-mittag"),
            zeile(12, "Erste am Abend", "x"), zeile(13, "Gestern", "x", date="2026-12-20"),
            zeile(14, "ORF-Meldung", "x", source="ORF"), zeile(15, "Nicht mehr im Feed", "x"),
            *[zeile(20 + i, "Weitere", "x", position=2) for i in range(5)]]
    feed = [artikel(n, "T", "Vorspann.") for n in (10, 11, 12, 13, 14, 20, 21, 22, 23, 24)]
    ids = [m["id"] for m in prototyp.auswahl({"edition": f"{TAG}-abend", "rows": rows}, feed)]
    assert ids == ["12", "11", "10", "20", "21"]


def _index(tmp_path, rows):
    index = tmp_path / "index.html"
    index.write_text('<script type="application/json" id="briefing-data">'
                     + json.dumps({"edition": f"{TAG}-abend", "rows": rows}) + "</script>", encoding="utf-8")
    return index


def test_eine_datei_ohne_nachladen(tmp_path):
    boese = artikel(1, "</script><b>x [premium]", "Vorspann.")
    seite = prototyp.baue(_index(tmp_path, [BAWAG]), tmp_path / "out" / "p.html", [boese, artikel(3, "Frei", "Agentur.")], JETZT,
                          fuer=tmp_path / "fehlt.json").read_text(encoding="utf-8")
    daten = json.loads(re.search(r'id="daten">(.*?)</script>', seite, re.S)[1])
    assert daten["meldungen"][0]["titel"] == "</script><b>x" and daten["abgeglichen"].startswith("2026-12-21T21:00")
    assert 'content="noindex"' in seite and "kein Angebot der „Presse“" in seite
    # Nur die Fotos der „Presse“ kommen aus dem Netz, und nur, wenn eine Meldung eines hat.
    assert not re.search(r'<(?:script|link)[^>]+(?:src|href)=|url\(|@import', seite)
    assert not re.search(r'<img[^>]+src="(?!\$\{esc\((?:b\.url|a\.foto|m\.autor\.foto)\)\}")', seite)
    assert not daten["meldungen"][0].get("bild")
    assert daten["archiv"] == [{"titel": "</script><b>x", "link": boese.link}]


def _artikelseite(autor, person, text="Eigener Text."):
    ld = json.dumps([{"@type": "NewsArticle", "author": autor}])
    return (f'<script type="application/ld+json">{ld}</script><p>{text}</p>'
            f"<author-follow-button :author='{json.dumps(person)}'></author-follow-button>")


def test_nur_eigene_geschichten_mit_autor_und_foto():
    anna = {"name": "Anna Muster", "slug": "anna-muster", "image": "https://assets.diepresse.com/a.jpg",
            "ressort": "Economist", "description": "Schreibt über Geld. Lebt am 6. Jänner auf. Dritter Satz."}
    ld = [{"@type": "Person", "name": "Anna Muster"}]
    assert prototyp.autor_aus(_artikelseite(ld, anna)) == {
        "name": "Anna Muster", "foto": anna["image"], "link": "https://www.diepresse.com/von/anna-muster",
        "rolle": "Economist", "text": "Schreibt über Geld. Lebt am 6. Jänner auf."}
    # Agentur: kein Name im Artikel, oder ein Kürzel am Ende. Ein Autor vom Seitenrand zählt nicht.
    assert prototyp.autor_aus(_artikelseite({"@type": "NewsMediaOrganization", "name": "Die Presse"}, anna)) == {}
    for kuerzel in ("(APA)", "(APA/dpa)", "(red./Reuters)"):
        assert prototyp.autor_aus(_artikelseite(ld, anna, f"Text. {kuerzel}")) == {}
    assert prototyp.autor_aus(_artikelseite([{"@type": "Person", "name": "Wer Anders"}], anna)) == {}
    assert prototyp.autor_aus(_artikelseite(ld, {**anna, "image": "https://example.org/a.jpg"})) == {}


def test_letzte_geschichten_von_der_profilseite():
    seite = ('<h3 data-article-title><a href="/12/spar-chef" class="x">Spar: „So viele <span>Diebe</span> &amp; Co“</a></h3>'
             '<a href="/13/werbung">Kein Artikel</a>')
    assert prototyp.geschichten_aus(seite) == [
        {"titel": "Spar: „So viele Diebe & Co“", "link": "https://www.diepresse.com/12/spar-chef"}]


def test_vorgemerkte_geschichten_zuerst_und_ohne_ki_vorschlag():
    feed = [artikel(1, "A", "Vorspann."), artikel(5, "Eigene Geschichte", "Vorspann.")]
    out = prototyp.auswahl({"edition": f"{TAG}-abend", "rows": [BAWAG]}, feed, vorgemerkt=["5", "99"])
    assert [(m["id"], bool(m["ki"])) for m in out] == [("5", False), ("1", True)]


def test_wichtig_fuer_dich_nur_solange_das_original_gleich_ist(tmp_path):
    datei = tmp_path / "fuer.json"
    datei.write_text(json.dumps({"1": {"stand": "Titel Vorspann.", "texte": {"alle": "Satz", "miete": 3}}}), encoding="utf-8")
    gleich, neu, ohne = ({"id": "1", "titel": "Titel", "text": "Vorspann."},
                         {"id": "1", "titel": "Titel", "text": "Vorspann geändert."},
                         {"id": "2", "titel": "Titel", "text": "Vorspann."})
    prototyp.lies_fuer_dich(datei, [gleich, neu, ohne])
    assert gleich["fuer"] == {"alle": "Satz"} and neu["fuer"] == {} and ohne["fuer"] == {}
    prototyp.lies_fuer_dich(tmp_path / "fehlt.json", [gleich])
    assert gleich["fuer"] == {}


def test_foto_nur_mit_nachweis_und_nur_vom_server_der_presse():
    def seite(foto, url="https://img.diepresse.com/a.jpg?x=1&amp;y=2"):
        return (f'<meta property="og:image" content="{url}">'
                f'<script type="application/ld+json">{json.dumps([{"image": foto}])}</script>')
    foto = {"author": "Reuters", "caption": "Symbolbild."}
    assert prototyp.bild_aus(seite(foto)) == {
        "url": "https://img.diepresse.com/a.jpg?x=1&y=2", "text": "Symbolbild.", "von": "Reuters"}
    assert prototyp.bild_aus(seite({"caption": "Ohne Nachweis"})) == {}
    assert prototyp.bild_aus(seite(foto, "https://example.org/a.jpg")) == {}
    assert prototyp.bild_aus("<script type='application/ld+json'>kaputt</script>") == {}


def test_ohne_originale_kein_ungepruefter_prototyp(tmp_path):
    with pytest.raises(ValueError, match="Presse-Feeds"):
        prototyp.baue(_index(tmp_path, [BAWAG]), tmp_path / "p.html", [], JETZT)
    assert not (tmp_path / "p.html").exists()


def test_oeffentliche_app_bleibt_neutral():
    seite = kompass.einbauen("<head></head><body></body>", {"edition": f"{TAG}-abend", "rows": [BAWAG]})
    assert "Redaktionsansicht" not in seite and "Prototyp" not in seite


@pytest.mark.parametrize("ende", ["(Wissenschaft/Tech)", "(Recht/Justiz)", "(Wirtschaft · Bericht: Max Muster)"])
def test_ressort_notiz_steht_nicht_auf_der_karte(ende):
    html = (f'<h2>T</h2><p><strong>Was ist neu:</strong> Die Bank (Bawag) prüft. {ende}</p>'
            '<a class="source-link" href="https://www.diepresse.com/1/x">Lesen</a>')
    assert next(kompass._stories(html))["fact"] == "Die Bank (Bawag) prüft."
    # Andere Klammern gehören zum Text.
    assert next(kompass._stories(html.replace(ende, "(ÖVP)")))["fact"].endswith("(ÖVP)")


def _node(code):
    if not shutil.which("node"):
        pytest.skip("Node fehlt")
    subprocess.run(["node", "-e", "const assert=require('node:assert/strict');" + code], cwd=ASSETS, check=True)


def test_markierung_lesezeit_und_naechste_ausgabe():
    _node("""
const {fremd,sekunden,dauer,naechste}=require('./presse.js');
const original='Nun darf die Bank auf Aktien zugreifen. Dafür braucht sie 3 Käufer.';
assert.equal(fremd('gibt',original),true);
assert.equal(fremd('Aktien,',original),false);
assert.equal(fremd('Käufers',original),false);
assert.equal(fremd('wird',original),false);
assert.equal(sekunden([{titel:'a b',text:'c d',einordnung:''}],2),2);
assert.equal(dauer(63),'1 Minute');assert.equal(dauer(88),'1½ Minuten');assert.equal(dauer(41),'40 Sekunden');
assert.equal(naechste('abend'),'morgen um 6 Uhr');assert.equal(naechste('morgen'),'heute um 11 Uhr');
""")


def test_ratespiel_nur_aus_schlagzeilen_und_nie_mit_ernsten_themen():
    _node("""
const {quiz}=require('./presse.js');
const m=(id,titel,text='',tags=[])=>({id,titel,text,tags,ressort:'Wirtschaft'});
const tag=[m('1','easybank, BAWAG und PayLife: Apps gesperrt','BAWAG-Dienste laufen wieder.',['easybank','Bawag']),
  m('2','Raiffeisen: Milliarden kommen nach Wien','',['Raiffeisen','Oligarchen Aktien']),
  m('3','OeNB-Prognose: Wirtschaft wächst'), m('4','Sexualstrafrecht: ÖVP will Gesamtpaket','',['Sexualstrafrecht']),
  m('5','Cyberangriffe nehmen zu: EZB rät zu Bargeld')];
const fragen=quiz(tag);
assert.deepEqual(fragen.map(f=>f.antwort),['BAWAG','Raiffeisen','OeNB']);
for(const f of fragen){
  assert.equal(f.optionen.length,3);assert.equal(new Set(f.optionen).size,3);assert(f.optionen.includes(f.antwort));
  assert(tag.some(x=>x.titel===f.vor+f.antwort+f.nach));
}
assert.deepEqual(quiz(tag),fragen);
// 21.12.: kein Spiel mit Gewalt, Tod oder Krieg.
assert(!quiz([tag[3],tag[4],tag[1],m('6','NATO: Drei Tote bei Anschlag')]).some(f=>/ÖVP|NATO/.test(f.antwort)));
assert.deepEqual(quiz(tag.slice(0,1)),[]);
""")


def test_seite_laeuft_auf_aelteren_iphones():
    # Safari vor iOS 16.4 bricht bei Lookbehind das ganze Skript ab.
    assert not re.search(r"\(\?<[!=]", (ASSETS / "presse.js").read_text(encoding="utf-8"))


def test_empfehlungen_mit_kurztext_zuerst():
    _node("""
const {compute,selection}=require('./kompass.js');
const memory=()=>({read:{},votes:{},radar:[]}), prefs={text:'',exclude:''};
const row=(id,title,more)=>({id,title,link:'https://example.org/'+id,date:'2026-12-21',edition:'',earlier:[],source:'ORF',...more});
// 21.12.: „Erwin Wurm zu Gast“ stand ohne Text als erste Empfehlung.
const data={edition:'2026-12-21-abend',rows:[row('leer','Erwin Wurm zu Gast'),
  row('text','RBI erhält Zugriff auf Milliarden',{fact:'Die Bank hat eine Genehmigung erhalten.'})]};
assert.equal(selection(data,compute(data,prefs,memory()),true,memory())[0].id,'text');
""")


def test_grund_behauptet_keine_betroffenheit_und_suche_erfindet_nichts():
    _node("""
const {grund,finde,GLOSSAR,PROFIL}=require('./presse.js');
const fuer={miete:'Miete-Satz',alle:'Für alle',job:' '};
assert.deepEqual(grund(fuer,['miete']),{text:'Miete-Satz',wegen:PROFIL.miete[1]});
assert.deepEqual(grund(fuer,['job']),{text:'Für alle',wegen:''});
assert.deepEqual(grund(fuer,[]),{text:'Für alle',wegen:''});
assert.deepEqual(grund(undefined,['miete']),{text:'',wegen:''});
const archiv=[{titel:'Raiffeisen verkauft Aktien',link:'a'},{titel:'Wetter in Tirol',link:'b'}];
assert.deepEqual(finde('Was macht Raiffeisen?',archiv).map(x=>x.link),['a']);
assert.deepEqual(finde('Was macht Raiffeisen?',archiv,['a']),[]);
assert.deepEqual(finde('Wer gewinnt die Wahl?',archiv),[]);
assert.ok(GLOSSAR.every(g=>g.length===3&&g[0].test(g[1])),'Jede Glossarfrage findet ihre Antwort');
""")
