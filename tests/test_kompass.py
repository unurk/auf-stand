"""Auf Stand: Ausgabenwechsel, private Auswahl und Rückfall bei KI-Ausfall."""
from datetime import date
from pathlib import Path
import json
import shutil
import subprocess
from types import SimpleNamespace

import pytest

from copilot import kompass, synthesize

LINK = "https://www.diepresse.com/123/artikel"
MD = f"[Lesen]({LINK})"
ASSETS = Path(kompass.__file__).parent


def test_signale_ohne_profil(monkeypatch):
    a = SimpleNamespace(title="Stromtarif sinkt", teaser="Für Mieter", link=LINK)
    monkeypatch.setattr(synthesize, "_provider_configured", lambda config: True)
    calls = []

    def model(prompt, *args, **kwargs):
        calls.append(prompt)
        return '{"123":{"tags":["Strom"],"gruppe":"Mieter","wichtig":true,"neu":true}}'

    monkeypatch.setattr(synthesize, "_complete", model)
    s = kompass.einordnen([a], MD, {"profile": "Geheim"}, {})
    assert "Geheim" not in calls[0] and not s["123"]["changed"]
    assert s["123"]["group"] == "Mieter"
    assert kompass.einordnen([a], MD, {}, s) == s and len(calls) == 1
    sent = {"123": s["123"]["rev"]}
    assert not kompass.push_erlaubt("mittag", MD, s, sent)
    assert kompass.push_erlaubt("abend", MD, s, sent)
    a.title = "Stromtarif steigt wieder"
    updated = kompass.einordnen([a], MD, {}, s)
    assert kompass.push_erlaubt("nachmittag", MD, updated, sent)
    updated["123"]["urgent"] = False
    assert not kompass.push_erlaubt("nachmittag", MD, updated, {})
    monkeypatch.setattr(synthesize, "_complete", lambda *a, **k: "kaputt")
    assert kompass.push_erlaubt("mittag", MD, kompass.einordnen([a], MD, {}, {}), {})


def test_zwei_titel_eine_quelle(tmp_path):
    editions = []
    for i, slot in enumerate(["abend", "morgen"]):
        path = tmp_path / slot
        path.write_text(f'<h2>Titel {i}</h2><p><strong>Was ist neu:</strong> Inhalt</p>'
                        f'<a class="source-link" href="{LINK}-{i}">Lesen</a>', encoding="utf-8")
        editions.append(((date(2026, 12, 12), 1, slot), path))
    rows = kompass.paket(editions, [{"date": "2026-09-11", "link": LINK+"alt"}], {})["rows"]
    assert len(rows) == 1 and rows[0]["earlier"] == ["2026-12-12-morgen"]
    assert rows[0]["fact"] == "Inhalt" and rows[0]["title"] == "Titel 0"


def test_start_ohne_externen_zaehler():
    page = kompass.einbauen('<head></head><body><script>window.__ZAEHLER__={}</script>'
                            '<script>sendExternalFeedback()</script>'
                            '<div class="streak">8 Tage in Folge</div>'
                            '<div class="done">8. Tag in Folge</div></body>', {"rows": []})
    assert "in Folge" not in page
    assert "__ZAEHLER__" not in page and "sendExternalFeedback" not in page
    assert "serviceWorker.register" in page


def test_entwurf_aus_archiv():
    html = ('<h2>Novelle</h2><p><strong>Was ist neu:</strong> Neuer Vorschlag.</p>'
            '<p class="reifegrad"><span class="rg rg-entwurf">Entwurf</span></p>'
            f'<a class="source-link" href="{LINK}">Lesen</a>')
    assert next(kompass._stories(html))["draft"]
    assert not next(kompass._stories(html.replace("rg-entwurf", "rg-beschlossen")))["draft"]


def test_folgen_ohne_profil_mit_profil_und_bei_knappem_budget():
    if not shutil.which("node"):
        pytest.skip("Node fehlt")
    subprocess.run(["node", "-e", """
const assert=require('node:assert/strict');
const {compute,withImpact}=require('./kompass.js');
const edition='2026-12-21-morgen';
const story={id:'1',date:'2026-12-21',edition,position:0,earlier:[],title:'Mietrecht',
  fact:'Die Regeln ändern sich.',why:'Die Grenze gilt ab Mai. (Wirtschaft)',
  group:'Mieter',effect:'Bestandsmieten bleiben gleich.'};
function view(text='',exclude='',row=story){
  const prefs={text,exclude};
  const rows=compute({edition,rows:[row]},prefs,{read:{},votes:{},radar:[]});
  return withImpact(rows,prefs)[0];
}
assert.equal(view().answer,'Die Grenze gilt ab Mai.');
assert.equal(view('Ich wohne zur Miete').answer,'Für Mieter · Bestandsmieten bleiben gleich.');
assert.equal(view('Ich bin kein Mieter').answer,view().answer);
assert.equal(view('Miete','Mieter').answer,view().answer);
assert.match(view('Miete','',{...story,draft:true}).answer,/noch nicht/);
assert.equal(view('','',{...story,why:'',effect:''}).answer,'');
const long=view('','',{...story,fact:'Wort '.repeat(246)});
assert.equal(long.inline,false);
assert.equal(long.answer,view().answer);
assert.equal(long.top,true);
// 21.12.2026, Nachmittag: Die Bedingung gehört zum sichtbaren Fakt.
const fact='Die Raiffeisen Bank International darf nun über in Russland festgehaltene Aktien im Wert von über drei Milliarden Euro verfügen. '+
  'Voraussetzung ist, dass sie einen Käufer für die Anteile am Baukonzern Strabag findet. (Wirtschaft)';
const rbi=view('','',{...story,title:'Raiffeisen',fact,why:'Die Rückführung entlastet die Bilanz.'});
assert.equal(rbi.inline,true);
assert.equal(rbi.lead||rbi.fact,fact);
"""], cwd=ASSETS, check=True)


def test_relevanz():
    if not shutil.which("node"):
        pytest.skip("Node fehlt")
    subprocess.run(["node", "-e", """
const assert=require('node:assert/strict');
const {compute,selection,enabled}=require('./kompass.js');
assert.equal(enabled({title:'No premium tag'}, {mode:'free'}),false);
assert.equal(enabled({source:'ORF'}, {mode:'free'}),true);
assert.equal(enabled({source:'ORF'}, {mode:'free',disabled:['ORF']}),false);
assert.equal(enabled({}, {mode:'subs',subscriptions:['Die Presse']}),true);
assert.equal(enabled({source:'Reuters'}, {mode:'subs',subscriptions:['Die Presse']}),false);
const mem={read:{},votes:{},radar:['Mieten in Wien']};
const data={edition:'2026-12-12-mittag',rows:['Mietrecht in Wien','Mietrecht in Tirol',
  'KI in der Arztpraxis','KI-Agenten','Kinder','Energiepreise steigen'].map((title,i)=>({
    title,id:String(i),date:'2026-12-12',earlier:[],edition:'',position:1
  }))};
const calc=()=>compute(data,{text:'KI-Agenten und Mieten in Wien, kein Fußball',exclude:'Tirol'},mem);
const result=()=>selection(data,calc(),true);
assert.deepEqual(result().map(r=>r.id),['0','3']);
assert.equal(result()[0].watches.length,1);
mem.read['0']='abc';
assert.deepEqual(result().map(r=>r.id),['3']);
Object.assign(data.rows[0],{changed:true,rev:'def'});
assert.equal(result()[0].changed,true);
const all=calc().map(r=>({...r,edition:data.edition,seen:false,excluded:false}));
assert.equal(selection(data,all,true).length,5);
assert.equal(selection(data,[],true).length,0);
"""], cwd=ASSETS, check=True)


@pytest.mark.parametrize("visited", [False, True])
def test_mobil(tmp_path, visited):
    browser = shutil.which("google-chrome") or shutil.which("chromium")
    if not browser:
        pytest.skip("Chrome fehlt")
    data = {"edition":"2026-12-12-mittag", "rows":[
        dict(id="123", edition="2026-12-12-mittag", title="Mieten in Wien",
             link=LINK, premium=True, date="2026-12-12", fact="Mieten steigen. " + "Ein weiterer Satz mit Hintergrund. " * 5
             + "Voraussetzung ist die Zustimmung des Gemeinderats.", earlier=[], position=0,
             why="Neuverträge werden teurer.", group="Mieter", effect="Altverträge bleiben gleich."),
        dict(id="int-1", edition="", title="Electricity bills", source="Reuters",
             link="https://news.google.com/rss/articles/ABC", date="2026-12-12", earlier=[])
    ]}
    page = kompass.einbauen('<html><head><meta charset="utf-8"></head><body>'
                            '<div class="app"></div></body></html>', data)
    if visited:
        setup = """<script>localStorage.setItem('aufstand:welt:2','{"visited":true}')</script>"""
        page = page.replace("<body>", "<body>" + setup, 1)
    script = """
    const find=s=>document.querySelector('#briefing '+s);
    let step=0;
    window.addEventListener('error',e=>document.body.dataset.error=step+' '+e.message);
    const check=value=>{step++;if(!value)throw Error('Assertion failed');};
    const nav=hash=>{location.hash=hash;window.dispatchEvent(new Event('hashchange'));};
    check(find('article h2').textContent==='Mieten in Wien');
    if (VISITED) {
      check(!find('.cover .intro') && find('h1').innerText.startsWith('Guten '));
    } else {
      check(find('.cover .intro').innerText.includes('ohne Anmeldung'));
      check(find('h1').innerText===(find('#stale').hidden?'Was heute zählt':'Nachrichten im Überblick'));
    }
    check(find('.logo').firstChild.textContent==='auf-stand');
    check(find('article .insight a').textContent.includes('Weiterlesen bei der Presse'));
    check(find('article .tag').innerText==='Original mit Abo');
    check(find('article > p').innerText.endsWith('Voraussetzung ist die Zustimmung des Gemeinderats.'));
    check(find('article > .impact h3').textContent==='Was heißt das für mich?');
    check(find('article > .impact p').innerText==='Neuverträge werden teurer.');
    check(!find('article details').open && !find('article .insight').textContent.includes('Neuverträge'));
    check(find('main').scrollWidth<=find('main').clientWidth);
    find('[data-act=pin]').click();
    nav('saved');
    check(find('.mini a').textContent.includes('Mieten in Wien'));
    find('[data-act=pin]').click();
    check(!find('.mini'));
    nav('welt');
    find('textarea').value='Mieten in Wien';
    find('textarea').dispatchEvent(new Event('input',{bubbles:true}));
    nav('radar');
    find('textarea').value='Wiener Linien';
    find('textarea').dispatchEvent(new Event('input',{bubbles:true}));
    nav('welt');
    check(!find('a[href*="/epaper"]'));
    check(find('textarea').value==='Mieten in Wien');
    nav('radar');
    check(find('textarea').value==='Wiener Linien');
    find('textarea').value='';
    find('textarea').dispatchEvent(new Event('input',{bubbles:true}));
    nav('welt');
    find('input[name=name]').value='A <B>';
    find('#profile').requestSubmit();
    nav('heute');
    check(!find('.cover .intro'));
    check(find('h1').textContent.includes('A <B>') && !find('h1 b'));
    check(find('article > .impact p').innerText==='Für Mieter · Altverträge bleiben gleich.');
    check(find('article .insight').textContent.includes('Neuverträge werden teurer.'));
    find('[data-act=watch]').click();
    nav('radar');
    find('textarea').value='Wie entwickeln sich Mieten in Wien?';
    find('#track').requestSubmit();
    find('[data-act=note]').click();
    check(find('[data-act=note]').getAttribute('aria-pressed')==='true');
    nav('heute');
    check(!find('article') && find('h1').textContent==='Du bist auf Stand.');
    find('[data-act=undo]').click();
    find('[data-act=finish]').click();
    check(!find('article'));
    nav('welt');
    check(!find('[name=meaning]').checked);

    let worker;
    window.Worker=class {
      constructor(url){worker=this;check(url==='semantic.js');}
      postMessage(input){this.input=input;}
      terminate(){this.stopped=true;}
    };
    find('[name=meaning]').checked=true;
    find('textarea').value='Energiekosten';
    find('#profile').requestSubmit();
    nav('heute');
    check(worker && !worker.input);
    worker.onmessage({data:{ready:true}});
    check(worker.input.interests[0]==='Energiekosten');
    worker.onmessage({data:{scores:{'int-1':{interests:[.9],questions:[0],avoid:0}}}});
    check(find('article .insight a').textContent.includes('Weiterlesen bei Reuters'));
    check(worker.stopped && find('article .source').textContent.includes('Reuters via Google News'));
    nav('quellen');
    check(find('input[value=Reuters]').checked);
    find('input[value=Reuters]').click();
    nav('heute');
    worker.onerror();
    check(find('#model').textContent.includes('nicht verfügbar') && !find('article'));
    nav('radar');
    check(!find('.reading'));
    nav('quellen');
    find('[data-act=subscribe]').click();
    find('[data-item=subs]').click();
    check(find('input[value="Die Presse"]').checked);
    check(find('input[value=Reuters]').disabled);
    find('[data-item=free]').click();
    check(find('input[value="Die Presse"]').disabled);
    check(find('input[value=ORF]').checked);
    find('[name=label]').value='Zeitung';
    find('[name=label]').dispatchEvent(new Event('input',{bubbles:true}));
    nav('heute');nav('quellen');
    check(find('[name=label]').value==='Zeitung');
    find('[name=url]').value='https://example.org/';
    find('#addpaper').requestSubmit();
    check(find('.external a').href==='https://example.org/');
    find('[data-act=appearance]').click();
    find('[data-item=large]').click();
    find('[data-item=dark]').click();
    check(document.getElementById('briefing').dataset.size==='large');
    find('[data-act=close]').click();
    check(find('main').scrollWidth<=find('main').clientWidth);
    document.body.dataset.test='passed';
    """
    script = script.replace("VISITED", json.dumps(visited))
    path = tmp_path / "kompass.html"
    path.write_text(page.replace("</body>", f"<script>{script}</script></body>"), encoding="utf-8")
    result = subprocess.run([browser, "--headless", "--no-sandbox", "--disable-background-networking",
                             f"--user-data-dir={tmp_path / 'profile'}", "--window-size=390,844",
                             "--dump-dom", path.as_uri()], capture_output=True, text=True, timeout=30)
    assert 'data-test="passed"' in result.stdout, result.stdout.partition('<body')[2][:300]


def test_startseitenkarten_folgen_archivkorrekturen():
    """Auch ältere personalisierbare Karten dürfen keine zurückgezogenen Aussagen enthalten."""
    import re

    site = ASSETS.parent / "site"
    html = (site / "index.html").read_text(encoding="utf-8")
    data = json.loads(re.search(r'id="briefing-data">(.+?)</script>', html, re.S)[1])
    for row in data["rows"]:
        edition = row.get("edition")
        if not edition or not row["id"].isdigit():
            continue  # ergänzende RSS-Titel ohne eigenen Archivpunkt
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}-[a-z]+", edition)
        archiv = (site / "archiv" / f"{edition}.html").read_text(encoding="utf-8")
        punkte = [p for p in kompass._stories(archiv) if p["id"] == row["id"]]
        assert any(all(row.get(k) == v for k, v in p.items()) for p in punkte), (edition, row["id"])
