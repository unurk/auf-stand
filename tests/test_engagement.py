"""Engagement-Messung: Öffnungen je Ausgabe (Web + Telegram) und Feedback-Rate."""
from datetime import date

import pytest

from copilot import engagement, webview

HEUTE = date(2026, 11, 21)  # Samstag → Zeitraum Sa 14.11. – Fr 20.11.
KONFIG = {"engagement": {"zaehler_url": "https://zaehler.example", "namespace": "auf-stand-test"}}


def _state():
    stats = [
        {"date": f"2026-11-{t:02d}", "edition": e}
        for t in range(14, 21) for e in ("morgen", "mittag", "nachmittag", "abend")
    ]
    stats.append({"date": "2026-11-13", "edition": "morgen"})  # außerhalb
    stats.append({"date": "2026-11-20", "edition": "catchup"})  # kein Slot
    return {
        "stats": stats,
        "read_events": [
            {"for_date": "2026-11-20", "edition": "morgen", "quelle": "telegram_tap"},
            {"for_date": "2026-11-19", "edition": "abend", "quelle": "artfb"},
            {"for_date": "", "edition": "", "quelle": "gelesen"},  # nicht zuordenbar
        ],
        "feedback": [{"date": "2026-11-19", "edition": "abend", "rating": "up"}],
        "article_feedback": [
            {"date": "2026-11-19", "edition": "abend", "article_idx": 0, "rating": "up"},
            {"date": "2026-11-18", "edition": "mittag", "article_idx": 1, "rating": "down"},
        ],
    }


class _Antwort:
    def __init__(self, status, wert=None):
        self.status_code, self._wert = status, wert

    def json(self):
        return {"value": self._wert}


def _fake_get(werte: dict):
    """URL-Endung → (Status, Wert); unbekannte Schlüssel = 400 (nie getroffen)."""
    aufrufe = []

    def get(url, timeout=15):
        aufrufe.append(url)
        for endung, (status, wert) in werte.items():
            if url.endswith(endung):
                return _Antwort(status, wert)
        return _Antwort(400)

    get.aufrufe = aufrufe
    return get


# ── Konfiguration ────────────────────────────────────────────────────────────

def test_ohne_konfiguration_kein_zaehler():
    assert engagement.zaehler_config({}) is None
    assert engagement.zaehler_config({"engagement": {"zaehler_url": "http://x", "namespace": "abc"}}) is None
    assert engagement.zaehler_config({"engagement": {"zaehler_url": "https://x", "namespace": ""}}) is None
    assert engagement.zaehler_config(KONFIG) == ("https://zaehler.example", "auf-stand-test")


def test_schluessel_wie_im_browser():
    assert engagement.zaehler_key("2026-11-20", "morgen", "offen") == "2026-11-20-morgen_offen"


# ── Telegram ─────────────────────────────────────────────────────────────────

def test_telegram_taps_zaehlen_als_oeffnung_und_feedback():
    offen, fb, taps = engagement.telegram_signale(_state(), engagement.zeitraum(HEUTE))
    assert offen == {("2026-11-20", "morgen"), ("2026-11-19", "abend"), ("2026-11-18", "mittag")}
    assert fb == {("2026-11-19", "abend"), ("2026-11-18", "mittag")}
    assert taps == 3


# ── Web-Zähler ───────────────────────────────────────────────────────────────

def test_lies_zaehler_status_codes():
    get = _fake_get({"/ok": (200, 3), "/fehlt": (404, None), "/kaputt": (500, None)})
    assert engagement.lies_zaehler("https://z", "ns", "ok", get) == 3
    assert engagement.lies_zaehler("https://z", "ns", "fehlt", get) == 0
    assert engagement.lies_zaehler("https://z", "ns", "nie", get) == 0      # 400
    assert engagement.lies_zaehler("https://z", "ns", "kaputt", get) is None

    def explodiert(url, timeout=15):
        raise OSError("offline")
    assert engagement.lies_zaehler("https://z", "ns", "x", explodiert) is None


def test_lies_zaehler_wartet_bei_rate_limit_einmal():
    antworten = iter([_Antwort(429), _Antwort(200, 2)])
    pausen = []
    wert = engagement.lies_zaehler("https://z", "ns", "k", lambda u, timeout=15: next(antworten),
                                   pausen.append)
    assert wert == 2 and pausen == [10]


def test_web_ohne_konfiguration_ist_no_op():
    get = _fake_get({})
    assert engagement.web_signale({("2026-11-20", "morgen")}, {}, get, lambda s: None) is None
    assert get.aufrufe == []


# ── Auswertung ───────────────────────────────────────────────────────────────

def _auswertung(web_werte=None, config=KONFIG):
    tage = engagement.zeitraum(HEUTE)
    state = _state()
    get = _fake_get(web_werte or {})
    web = engagement.web_signale(engagement.ausgaben_im_zeitraum(state, tage), config, get, lambda s: None)
    return engagement.auswerten(state, tage, web), get


def test_oeffnungen_je_ausgabe_web_und_telegram():
    a, get = _auswertung({
        "2026-11-20-morgen_offen": (200, 1),     # Web + Telegram → 1 Öffnung
        "2026-11-20-mittag_offen": (200, 2),     # zwei Geräte → trotzdem 1 Ausgabe
        "2026-11-17-nachmittag_offen": (200, 1),
        "2026-11-17-nachmittag_fb": (200, 2),    # Web-Feedback zu 2 Artikeln
    })
    assert a["geliefert"] == 28
    assert a["offen"] == 5
    slots = {s["edition"]: s for s in a["slots"]}
    assert slots["morgen"] == {"edition": "morgen", "uhr": "06", "geliefert": 7, "offen": 1,
                               "web": 1, "telegram": 1, "feedback": 0}
    assert slots["mittag"]["offen"] == 2 and slots["abend"]["offen"] == 1
    assert slots["nachmittag"]["feedback"] == 1
    assert a["feedback"] == 3 and a["feedback_taps"] == 5
    assert len(get.aufrufe) == 56  # 28 Ausgaben × (offen, fb)


def test_bericht_enthaelt_kennzahlen_und_matrix():
    a, _ = _auswertung({"2026-11-20-morgen_offen": (200, 1)})
    md = engagement.bericht_markdown(a)
    assert "## Woche 14.11.–20.11.2026" in md
    assert "**Geöffnet:** 3 von 28 Ausgaben (11 %)" in md
    assert "**Feedback-Rate:** 67 % (2 von 3 geöffneten Ausgaben, 3 Taps)" in md
    assert "| 06 Uhr | 7 | 1 | 14 % | 1 | 1 | 0 | 0 % |" in md
    assert "| Fr 20.11. | ✓WT | – | – | – |" in md
    assert "| Do 19.11. | – | – | – | ✓T💬 |" in md


def test_bericht_ohne_web_zaehler_nur_telegram():
    a, get = _auswertung(config={})
    md = engagement.bericht_markdown(a)
    assert get.aufrufe == []
    assert "Web-Zähler nicht konfiguriert" in md
    assert "| 06 Uhr | 7 | 1 | 14 % | – | 1 | 0 | 0 % |" in md


def test_messluecke_ab_12_dezember_bewahrt_signale_ohne_quote():
    tage = engagement.zeitraum(date(2026, 12, 19))
    stats = [{"date": d.isoformat(), "edition": slot} for d in tage for slot, _ in engagement.SLOTS]
    web = {(s["date"], s["edition"]): {"offen": int(i < 2), "fb": 0} for i, s in enumerate(stats)}
    state = {"stats": stats}
    md = engagement.bericht_markdown(engagement.auswerten(state, tage, web))
    assert "Öffnungsquote unbekannt" in md and "%" not in md
    assert "28 Ausgaben geliefert, für 2 liegt ein Öffnungssignal vor" in md
    assert "| Sa 12.12. | ✓W | ✓W | ? | ? |" in md
    assert "| Fr 18.12. | ? | ? | ? | ? |" in md

    # Vor der Umstellung bleibt ein gemessener Nullwert unterscheidbar.
    web[("2026-12-12", "mittag")]["offen"] = 0
    state["read_events"] = [{"for_date": "2026-12-12", "edition": "abend"}]
    a = engagement.auswerten(state, tage, web)
    assert a["matrix"][0][1] == ["✓W", "–", "?", "✓T"]


def test_unerreichbarer_web_zaehler_wird_markiert():
    def offline(url, timeout=15):
        raise OSError
    tage = engagement.zeitraum(HEUTE)
    web = engagement.web_signale({("2026-11-16", "morgen")}, KONFIG, offline, lambda s: None)
    a = engagement.auswerten(_state(), tage, web)
    assert "?" in dict(a["matrix"])[date(2026, 11, 16)]
    assert "nicht erreichbar" in engagement.bericht_markdown(a)
    assert "Öffnungsquote unbekannt" in engagement.bericht_markdown(a)


# ── Bericht-Datei ────────────────────────────────────────────────────────────

def test_bericht_datei_neueste_woche_oben_und_idempotent(tmp_path):
    pfad = tmp_path / "engagement.md"
    engagement.schreibe_bericht("## Woche A\n", "a", pfad)
    engagement.schreibe_bericht("## Woche B\n", "b", pfad)
    engagement.schreibe_bericht("## Woche B neu\n", "b", pfad)  # gleiche Woche → ersetzt
    text = pfad.read_text(encoding="utf-8")
    assert text.startswith("# Engagement")
    assert text.index("Woche B neu") < text.index("Woche A")
    assert text.count("<!-- woche:b -->") == 1 and "## Woche B\n" not in text


def test_bericht_datei_behaelt_hoechstens_max_wochen(tmp_path):
    pfad = tmp_path / "engagement.md"
    for i in range(5):
        engagement.schreibe_bericht(f"## Woche {i}\n", str(i), pfad, max_wochen=3)
    text = pfad.read_text(encoding="utf-8")
    assert "Woche 4" in text and "Woche 2" in text and "Woche 1" not in text


def test_cmd_dry_run_schreibt_nichts(tmp_path):
    pfad = tmp_path / "engagement.md"
    rc = engagement.cmd_engagement({}, _state(), dry_run=True, heute=HEUTE, pfad=pfad)
    assert rc == 0 and not pfad.exists()
    engagement.cmd_engagement({}, _state(), heute=HEUTE, pfad=pfad)
    assert "## Woche 14.11.–20.11.2026" in pfad.read_text(encoding="utf-8")


# ── Web-Seite ────────────────────────────────────────────────────────────────

def test_seitenkopf_traegt_ausgaben_id():
    kopf = webview._lagebild_header("2026-11-20", "morgen", 3, 90, "de", "Schlagzeile")
    assert '<header class="lagebild-header" data-ausgabe="2026-11-20-morgen">' in kopf


def test_zaehler_skript_nur_mit_konfiguration():
    assert webview._zaehler_script({}) == ""
    skript = webview._zaehler_script(KONFIG)
    assert 'window.__ZAEHLER__={"base": "https://zaehler.example", "ns": "auf-stand-test"}' in skript


def test_seiten_js_zaehlt_cookie_frei_und_einmal_je_ausgabe():
    js = webview._PAGE_TEMPLATE
    assert "credentials:'omit'" in js and "referrerPolicy:'no-referrer'" in js
    assert "einmal('zaehler_offen_'+id,'offen')" in js
    assert "window.__zaehleFeedback(bar.dataset.key)" in js
    assert "if(!z||!z.base||!z.ns||!head) return;" in js  # ohne Konfiguration no-op


def test_archiv_neubau_ersetzt_kopf_mit_attribut():
    """Der Kopf trägt jetzt ein Attribut — der Neubau muss ihn trotzdem finden."""
    html = webview._lagebild_header("2026-11-20", "morgen", 1, 90, "de", "A") + "<h2>A</h2><p>x</p><hr>"
    einmal = webview._enhance_content(html, "2026-11-20", "morgen", "de")
    assert einmal.count("<header") == 1
    assert webview._enhance_content(einmal, "2026-11-20", "morgen", "de") == einmal


def test_leere_woche_mit_konfiguriertem_zaehler_meldet_nicht_unkonfiguriert():
    a = engagement.auswerten({}, engagement.zeitraum(HEUTE), {})
    assert "nicht konfiguriert" not in engagement.bericht_markdown(a)


def test_stoerungsantwort_mit_status_200_ist_kein_null_wert():
    class _Fehler:
        status_code = 200

        def json(self):
            return {"error": "Failed to get data. Try again later."}

    assert engagement.lies_zaehler("https://z", "ns", "k", lambda u, timeout=15: _Fehler()) is None


def test_service_worker_cacht_zaehler_requests_nicht():
    """Der Cache-first-Zweig für fremde Origins hätte Zähler-Requests verschluckt."""
    sw = webview._SERVICE_WORKER
    assert sw.index("if(req.cache === 'no-store') return;") < sw.index("url.origin !== self.location.origin")
    assert "cache:'no-store'" in webview._PAGE_TEMPLATE


WOCHEN = {"engagement": {"zaehler_url": "https://abacus.jasoncameron.dev", "namespace": "test",
                         "wocheninfo": "https://unurk.github.io/auf-stand/datenschutz.html"}}


@pytest.fixture
def wocheninfo(tmp_path, monkeypatch):
    seite = tmp_path / "datenschutz.html"
    monkeypatch.setattr(engagement, "WOCHENINFO_DATEI", seite)
    seite.write_text("<h1>Datenschutz</h1>", encoding="utf-8")
    return seite


def test_wochenmessung_braucht_lokale_datenschutzseite(wocheninfo):
    def bleibt_aus(config):
        assert not webview._wochen_script(config)
        assert not engagement.wochenbericht(config, HEUTE, lambda *a, **kw: pytest.fail("Abruf"))

    assert webview._wochen_script(WOCHEN)
    for pfad in ("../datenschutz.html", "index.html"):
        url = "https://unurk.github.io/auf-stand/" + pfad
        bleibt_aus({"engagement": {**WOCHEN["engagement"], "wocheninfo": url}})
    wocheninfo.write_text("  ", encoding="utf-8")
    bleibt_aus(WOCHEN)
    wocheninfo.unlink()
    bleibt_aus(WOCHEN)


def test_wochenbericht_nur_mit_freigabe(wocheninfo):
    assert not webview._wochen_script(KONFIG)
    assert not engagement.wochenbericht(KONFIG, HEUTE)
    werte = {"wal_2026-11-09_neu": (200, 3), "wal_2026-11-09_rueckkehr": (200, 2),
             "wal_2026-11-09_aktiv": (200, 7), "wal_2026-11-02_neu": (200, 5)}

    def bericht():
        return engagement.wochenbericht(WOCHEN, HEUTE, _fake_get(werte), lambda _: None)

    assert "2026-11-09 bis 2026-11-15 (Wien) · WAL 12" in bericht()
    assert "40 % (2 von 5)" in bericht()
    werte["wal_2026-11-02_neu"] = (404, None)
    assert "Vorwoche unbekannt" in bericht()
    werte["wal_2026-11-09_neu"] = (503, None)
    assert "WAL unbekannt" in bericht()


def test_wochenbericht_erklaert_verzerrung_durch_fehlende_meldungen(wocheninfo):
    # Von fünf Erstaktiven fehlt eine Meldung. Beide Rückkehrmeldungen kommen an.
    werte = {"wal_2026-11-02_neu": (200, 4), "wal_2026-11-09_neu": (200, 0),
             "wal_2026-11-09_rueckkehr": (200, 2), "wal_2026-11-09_aktiv": (200, 0)}
    bericht = engagement.wochenbericht(WOCHEN, HEUTE, _fake_get(werte), lambda _: None)
    assert "50 % (2 von 4)" in bericht
    assert "Rückkehrquote ist eine Schätzung" in bericht
    assert "erhöhen" in bericht and "senken" in bericht


def test_wochen_opt_in_mobil(tmp_path, wocheninfo):
    import shutil
    import subprocess

    browser = shutil.which("google-chrome") or shutil.which("chromium")
    if not browser:
        pytest.skip("Chrome fehlt")
    page = tmp_path / "test.html"
    page.write_text("""<!doctype html><meta charset="utf-8">
    <header class="lagebild-header" data-ausgabe="2026-12-28-morgen"></header>
    <wochen-statistik></wochen-statistik>
    <script>
    const hits=[], key='aufstand:wochen:v1', check=ok=>{if(!ok)throw Error('Messung')};
    window.fetch=async (url,opts)=>{hits.push([url,opts])};
    Object.defineProperty(navigator,'locks',{value:{request:async (name,fn)=>fn()}});
    let now='2026-12-28T10:00Z';
    const RealDate=Date;
    window.Date=class extends RealDate {constructor(t){super(t??now)}};
    </script>""" + webview._wochen_script(WOCHEN) + """
    <script>
    const button=document.querySelector('wochen-statistik button');
    check(!localStorage.getItem(key) && !hits.length);
    // Simulate consent in another tab, then clearing all site data there.
    localStorage.setItem(key, '{}');
    window.dispatchEvent(new StorageEvent('storage', {key, newValue:'{}'}));
    check(button.textContent==='Einwilligung widerrufen');
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent('storage', {key:null}));
    check(button.textContent==='Wochenstatistik erlauben' && !hits.length);
    button.click();
    const openSlot=slot=>{
      document.querySelector('header').dataset.ausgabe='2026-12-28-'+slot;
      window.dispatchEvent(new Event('pageshow'));
    };
    openSlot('morgen');
    check(!hits.length && JSON.parse(localStorage.getItem(key)).edition);
    openSlot('mittag');openSlot('abend');
    check(hits.length===1 && hits[0][0].endsWith('/test/wal_2026-12-28_neu'));
    check(hits[0][1].credentials==='omit' && hits[0][1].referrerPolicy==='no-referrer');
    // Browsers reject no-cors with redirect:error before sending a request.
    const request=new Request(hits[0][0],hits[0][1]);
    check(request.mode==='cors' && request.redirect==='error');
    now='2027-01-03T23:00Z';
    openSlot('morgen');openSlot('mittag');
    check(hits.length===2 && hits[1][0].endsWith('2027-01-04_rueckkehr'));
    now='2027-01-11T12:00Z';
    openSlot('mittag');openSlot('morgen');
    check(hits.length===3 && hits[2][0].endsWith('2027-01-11_aktiv'));
    button.click();
    openSlot('morgen');openSlot('abend');
    check(hits.length===3 && !localStorage.getItem(key));
    document.body.dataset.result='ok';
    </script>""", encoding="utf-8")
    result = subprocess.run([browser, "--headless", "--no-sandbox", "--window-size=390,844",
                             f"--user-data-dir={tmp_path / 'profile'}", "--dump-dom", page.as_uri()],
                            capture_output=True, text=True, timeout=30, check=True)
    assert 'data-result="ok"' in result.stdout
