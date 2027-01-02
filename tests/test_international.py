"""External news and local matching without downloading any model during CI."""
from datetime import date
from pathlib import Path
import shutil
import subprocess

import pytest

from copilot import international as news


def test_reuters():
    xml = b"""<rss><channel><item>
      <title>New climate targets - Reuters</title>
      <source url="https://www.reuters.com">Reuters</source>
      <pubDate>Fri, 11 Dec 2026 23:30:00 GMT</pubDate>
      <link>https://news.google.com/rss/articles/CBMi123?oc=5</link>
    </item></channel></rss>"""
    today = date(2026, 12, 12)
    rows = news.parse_feed("Reuters", xml, today)
    assert rows[0]["date"] == "2026-12-12" and rows[0]["title"] == "New climate targets"
    assert rows[0]["link"].endswith("CBMi123")
    for bad in (xml.replace(b"www.reuters.com", b"example.org"),
                xml.replace(b"news.google.com", b"news.google.com.example.org"),
                xml.replace(b"/rss/articles/", b"/redirect/"),
                xml.replace(b"GMT", b"")):
        assert not news.parse_feed("Reuters", bad, today)
    with pytest.raises(ValueError):
        news.parse_feed("Reuters", b"<!DOCTYPE rss>" + xml, today)


def test_refresh(monkeypatch):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    today = datetime.now(ZoneInfo("Europe/Vienna")).date()
    def entry(source, number, age=0):
        return dict(source=source, date=date.fromordinal(today.toordinal()-age).isoformat(),
                    title=f"News {number}", link=news.FEEDS[source].rsplit("/", 1)[0]+f"/{number}")
    old = entry("Import AI", 31, 12)
    state = {"international": [old, old, entry("One Useful Thing", 5, 14), entry("OpenAI", 7, 7)]}
    monkeypatch.setattr(news, "collect", lambda source, day:
                        [entry(source, i) for i in range(10)] if source=="Interconnects" else [])
    news.refresh(state)
    assert len(state["international"]) == 6
    assert state["international"][-1]["source"] == "Import AI"


def test_local_model():
    if not shutil.which("node"):
        pytest.skip("Node fehlt")
    subprocess.run(["node", "-e", """
const assert=require('node:assert/strict');
const {compute,selection,job}=require('./copilot/kompass.js');
const {compare}=require('./site/semantic.js');
const data={edition:'2026-12-12-mittag',rows:['Rooftop panels','Urban transport','Clean energy',
  'Rent rises in Graz','Power grid congestion','Space','Sport'].map((title,i)=>({
    title,id:String(i),date:'2026-12-12',earlier:[],source:i===6?'OpenAI':'Reuters',edition:''
  }))};
const memory={read:{},votes:{},radar:['Sonnenstrom'],disabled:['OpenAI']};
const prefs={text:'Photovoltaik. Mieten in Wien. Kein Sport.',exclude:'Raumfahrt'};
const input=job(data,prefs,memory);
assert.deepEqual(input.interests,['Photovoltaik','Mieten in Wien']);
assert.equal(input.stories.length,6);
assert.equal(compute(data,{text:'Strom',exclude:''},memory)[0].id,'4');
assert.deepEqual(selection(data,compute(data,prefs,memory),true),[]);
assert.equal(compute(data,{text:'Stromnetze',exclude:''},memory)[0].id,'4');
const titles={...data,rows:[
  {...data.rows[0],source:'One Useful Thing'},
  {...data.rows[1],title:'One thing to remember'}
]};
const named=compute(titles,{text:'One Useful Thing',exclude:''},memory,
  {'1':{interests:[.9],questions:[0],avoid:0}});
assert.deepEqual(selection(titles,named,true).map(r=>r.id),['0']);
const vector=t=>t==='Mieten in Wien'||t.startsWith('Rent')?[0,1,0]:
  ['Raumfahrt','Space','Sport'].includes(t)?[0,0,1]:[1,0,0];
const mock=async texts=>({tolist:()=>texts.map(vector)});
(async()=>{
  let progress;
  const scores=await compare(mock,input,p=>progress=p);
  assert.equal(progress,100);
  const rows=compute(data,prefs,memory,scores);
  assert.equal(rows.find(r=>r.id==='3').semantic,undefined);
  assert.equal(rows.find(r=>r.id==='5').excluded,true);
  const result=selection(data,rows,true);
  assert.equal(result.length,2);
  assert.deepEqual(result[0].watches,['Sonnenstrom']);
  assert.equal(result[0].semantic,'Photovoltaik');
})().catch(err=>{console.error(err);process.exit(1)});
"""], cwd=Path(__file__).resolve().parents[1], check=True)


def test_news_rdf_and_public_broadcasters():
    raw = b"""<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
        xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns="http://purl.org/rss/1.0/">
        <item><title>Eine Nachricht</title><link>https://orf.at/stories/123/</link>
        <dc:date>2026-12-12T10:00:00+01:00</dc:date></item>
        </rdf:RDF>"""
    today = date(2026, 12, 12)
    assert news.parse_feed("ORF", raw, today)[0]["title"] == "Eine Nachricht"
    assert not news.parse_feed("ORF", raw.replace(b"orf.at", b"unrelated.org"), today)
    assert news._url("ORF Wien", "https://wien.orf.at/stories/123/")
    assert not news._url("ORF Wien", "https://orf.at/stories/123/")
    assert not news._url("tagesschau", "https://example.org/artikel")


def test_nachrichtenredaktionen():
    day = date(2026, 12, 15)
    for source, host in [("BBC", "www.bbc.com"), ("NPR", "www.npr.org"), ("CBC", "www.cbc.ca")]:
        xml = f"""<rss><channel><item>
          <title>Parliament debates reform</title><author>The Associated Press</author>
          <description>New data show that many districts still face delays.</description>
          <pubDate>Tue, 15 Dec 2026 03:00:00 GMT</pubDate>
          <link>https://{host}/news/reform?tracking=no</link>
        </item></channel></rss>""".encode()
        row, = news.shortlist(news.parse_feed(source, xml, day), day)
        assert row["link"] == f"https://{host}/news/reform"
        assert row["wire"] == "AP" and row["fact"].startswith("New data")
        assert not news.parse_feed(source, xml.replace(host.encode(), b"unrelated.org"), day)
