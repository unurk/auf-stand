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
