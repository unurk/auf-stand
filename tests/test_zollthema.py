from types import SimpleNamespace

from copilot import qualitaet, render, state, themen


def test_zoll_ist_nicht_immer_us_handelspolitik():
    topic = {"name": "US-Zölle und Folgen für die Exportwirtschaft", "schlagwort": "Zoll"}
    def artikel(title, teaser, nr):
        return SimpleNamespace(title=title, teaser=teaser, link=f"https://www.diepresse.com/{nr}")

    gericht = artikel("US-Gericht verbietet kostenpflichtige Trump-Posts", "Verfassungsverstoß", 1)
    feuerwerk = artikel("Beschlagnahmte Feuerwerkskörper", "Der Zoll meldet einen Anstieg.", 2)
    handel = artikel("USA bereiten neue Zollrunde vor", "Die EU ist betroffen.", 3)
    md = """## Deine Themen
- **US-Zölle:** Ein US-Gericht verbietet kostenpflichtige Trump-Posts.
- **US-Zölle:** Die USA bereiten eine neue Zollrunde vor.
## Geprüft, nicht aufgenommen
"""
    out, _ = qualitaet.trim_tracker_section(md, articles=[gericht, feuerwerk, handel], topics=[topic])
    assert "Trump-Posts" not in out and handel.link in out
    assert "Weiterlesen bei der Presse" in render.mit_quellen(out)
    ohne, _ = qualitaet.trim_tracker_section(md, articles=[gericht, feuerwerk], topics=[topic])
    assert "Deine Themen" not in ohne and "Geprüft" in ohne
    assert not state._thementreffer("Zoll", feuerwerk.teaser)
    _, html = themen.karte(topic["name"], "Zoll", [{"summary": gericht.title}],
                           [vars(feuerwerk), vars(handel)])
    assert "Feuerwerkskörper" not in html and "Trump-Posts" not in html and handel.link in html


def test_einzelner_kupferzoll_bleibt_im_us_dossier():
    artikel = dict(title="Trump verhängt neuen Zoll", date="2026-12-31",
                   link="https://www.diepresse.com/41587832/trump-verhaengt-neuen-zoll")
    assert state._thementreffer("zoll", artikel["title"])
    assert state._thementreffer("Zoll", "USA erheben 15 Prozent Zoll auf Kupfer")
    assert not state._thementreffer("Zoll", "Der Zoll beschlagnahmt Feuerwerk aus den USA")
    assert not state._thementreffer("Zoll", "China verhängt neuen Zoll auf Kupfer")
    datum, html = themen.karte("US-Zölle", "Zoll", [], [artikel])
    assert datum == artikel["date"]
    assert artikel["title"] in html and artikel["link"] in html


def test_us_zoelle_genitiv_und_zoll_auf_waren():
    for titel in ("Trumps Zölle treffen Österreichs Exporte", "Trumps neue Zölle",
                  "US-Präsident verhängt Zoll auf Kupfer", "Trump kündigt Zoll auf Kupfer an",
                  "Trump droht mit Zöllen", "US-Zoll auf Stahl steigt"):
        assert state._thementreffer("Zoll", titel), titel
    for titel in ("China verhängt Zoll auf Stahl", "US-Zoll beschlagnahmt Feuerwerk",
                  "Trumps Posts vor Gericht", "US-Zoll kontrolliert Pakete"):
        assert not state._thementreffer("Zoll", titel), titel
