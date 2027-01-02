"""The offline test suite does not fetch models or access external audio services."""
import shutil
import subprocess

import pytest

from copilot import briefing_audio as voice, kompass


def edition():
    rows = [dict(id=str(i), source=src, title=txt, date=day, earlier=[], edition="",
                 link=f"https://example.org/news/{i}") for i, (src, txt, day) in enumerate([
        ("ORF", "Bis 2029 [premium]", "2026-12-12"),
        ("tagesschau", "Berlin", "2026-12-10"),
        ("Reuters", "An English headline", "2026-12-11"),
        ("ORF Wien", "Archiv", "2026-12-09"),
    ])]
    return {"edition": "2026-12-12-morgen", "rows": rows}


def test_tokenizer_api_issue_64():
    class Legacy:
        @staticmethod
        def from_file(path):
            return Legacy()

        def get_vocab_size(self):
            return 4000

    class Config:
        @staticmethod
        def from_file(path):
            return Config()

        def compile(self):
            return Legacy()

    # Both language models in Pocket TTS immediately ask the loader for the size.
    for api in (Legacy, Config):
        original = api.from_file
        with voice._tokenizer_loader(api):
            assert api.from_file("tokenizer.json").get_vocab_size() == 4000
        assert api.from_file is original
    with pytest.raises(ValueError), voice._tokenizer_loader(Config):
        raise ValueError("model failed")
    assert isinstance(Config.from_file("tokenizer.json"), Config)


def test_german_figures():
    assert voice.spoken("Bis 2029.", "de") == "Bis zweitausendneunundzwanzig."
    assert voice.spoken("0,94 und 1.600", "de") == "null Komma neun vier und eintausendsechshundert"
    assert voice.spoken("In 2029.", "en") == "In 2029."


def test_reuse_and_invalidate(tmp_path):
    data = edition()
    calls = []

    def factory(lang):
        def synth(text, dest):
            calls.append((lang, text))
            dest.write_bytes(b"\xff" * 8000)
        return synth

    def render():
        return voice.build(data, tmp_path / "out", tmp_path / "cache", factory)

    first = render()
    assert set(first) == {"0", "1", "2"}
    assert first["2"]["lang"] == "en" and first["1"]["seconds"] == 1
    assert calls[0] == ("de", "Bis zweitausendneunundzwanzig.")
    assert render() == first and len(calls) == 3
    data["rows"][0]["fact"] = "Die Einigung ist da."
    assert render()["0"]["file"] != first["0"]["file"] and len(calls) == 4


def test_mobile_playlist(tmp_path):
    browser = shutil.which("google-chrome") or shutil.which("chromium")
    if not browser:
        pytest.skip("Chrome fehlt")
    data = edition()
    data["rows"][1]["date"] = "2026-12-12"
    page = kompass.einbauen('<!doctype html><html><head><meta charset="utf-8"></head>'
                            '<body><div class="app"></div></body></html>', data)
    mock = """
    window.onerror=(message,source,line)=>document.body.dataset.error=message+' '+line;
    window.onunhandledrejection=e=>document.body.dataset.error=e.reason.message;
    const stories=JSON.parse(document.getElementById('briefing-data').textContent);
    let paths=[],joined,worker;
    localStorage.setItem('aufstand:welt:2',JSON.stringify({meaning:true}));
    localStorage.setItem('presse:interessen:v1',JSON.stringify({text:'Verkehr',exclude:''}));
    window.Worker=class {
      constructor(){worker=this;}
      postMessage(){} terminate(){}
    };
    window.fetch=async path=>{
      paths.push(path);
      if(path.endsWith('.json'))return {ok:true,json:async()=>({
        edition:stories.edition,clips:stories.rows.map((r,i)=>({...r,
          lang:'de',fact:'',file:String(i).repeat(64)+'.mp3',seconds:1
        }))})};
      return {ok:true,arrayBuffer:async()=>new Uint8Array(8000).fill(255).buffer};
    };
    Object.defineProperty(HTMLMediaElement.prototype,'src',{set(s){this._src=s;},get(){return this._src;}});
    URL.createObjectURL=blob=>{joined=blob;return 'blob:test'};
    HTMLMediaElement.prototype.play=async function(){this.onplay()};
    HTMLMediaElement.prototype.pause=function(){this.onpause?.()};
    """
    checks = """
    (async()=>{
      const find=s=>document.querySelector('#briefing '+s);
      const button=find('[data-act=audio]');
      document.body.dataset.result='start';button.click();
      await new Promise(resolve=>setTimeout(resolve,80));
      const player=find('#recording');
      document.body.dataset.result=[joined?.size,player.hidden,button.textContent,paths.length,find('#voice-state').textContent].join(' ');
      if(!joined||joined.size!==16000||player.hidden||!button.textContent.includes('Pause'))return;
      if(paths.length!==3||!paths[1].includes('0'.repeat(64))||!paths[2].includes('1'.repeat(64)))return;
      worker.onmessage({data:{ready:true}});
      worker.onmessage({data:{scores:{'0':{interests:[0],questions:[],avoid:1}}}});
      if(find('#apply-model').hidden)return;
      for(const hash of ['radar','heute']){
        location.hash=hash;
        await new Promise(resolve=>setTimeout(resolve,40));
        if(find('#recording')!==player || player.hidden || find('#dock').hidden)return;
      }
      if(!find('[data-act=audio]').textContent.includes('Pause'))return;
      find('[data-act=speed]').click();
      document.body.dataset.result='speed '+player.playbackRate;
      if(Math.abs(player.playbackRate-1.15)>.001)return;
      find('[data-act=close-audio]').click();
      if(!player.hidden)return;
      window.fetch=async path=>path.includes('0'.repeat(64))?{ok:false}:
          {ok:true,arrayBuffer:async()=>new Uint8Array(8000).fill(255).buffer};
      find('[data-act=audio]').click();
      await new Promise(resolve=>setTimeout(resolve,80));
      if(joined.size!==8000||!find('#voice-state').textContent.includes('1 von 2'))return;
      find('[data-act=close-audio]').click();
      find('#apply-model').click();
      if(document.querySelectorAll('#briefing article').length!==1)return;
      document.body.dataset.result='ready';
    })();
    """
    html = page.replace("</script><script>", "</script><script>"+mock+"</script><script>", 1)
    target = tmp_path / "voice.html"
    target.write_text(html.replace("</body>", "<script>"+checks+"</script></body>"), encoding="utf-8")
    result = subprocess.run([browser, "--headless", "--no-sandbox", "--disable-background-networking",
                             f"--user-data-dir={tmp_path / 'profile'}", "--window-size=390,844",
                             "--virtual-time-budget=500", "--dump-dom", target.as_uri()],
                            capture_output=True, text=True, timeout=30)
    assert 'data-result="ready"' in result.stdout, result.stdout.partition('<body')[2][:500]
