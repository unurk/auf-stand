from types import SimpleNamespace

from copilot import budget, kompass, oeffentlichkeit, qualitaet, render, titelcheck, webview


def test_parteizentrale_nicht_allein_wegen_fehlender_alltagsfolgen_streichen():
    md = """# Luftabwehr
## 1️⃣ Luftabwehr
**Was ist neu:** Verhandlungen laufen.
**Warum es zählt:** Offen ist die künftige Luftabwehr.
## 2️⃣ Angriff auf Ölanlagen
**Was ist neu:** Anlagen wurden getroffen.
**Warum es zählt:** Es geht um die Ölversorgung.
## 🔍 Geprüft, nicht aufgenommen
- Mutmaßlicher Brandanschlag auf SPÖ-Zentrale — Ermittlungen laufen, keine Folgen für deinen Alltag
- Feuerwerk explodiert in Tirol — lokale Einzelmeldung
---
"""
    a = SimpleNamespace(title="Mutmaßlicher Brandanschlag auf SPÖ-Zentrale in Wien [premium]",
                        teaser="In Wien ermittelt die Polizei wegen eines mutmaßlichen Brandanschlags.",
                        link="https://www.diepresse.com/41585431/brandanschlag")
    out = oeffentlichkeit.sichere_auswahl(md, [a])
    out, _ = budget.kuerze_auf_budget(out, 90, 3.2)
    assert "## 2️⃣ 🏛️ Mutmaßlicher Brandanschlag" in out and "## 3️⃣ Angriff" in out
    assert "Folgen für deinen Alltag" not in out and "Feuerwerk" in out
    assert "[premium]" not in out and out.count(a.link) == 1
    assert not qualitaet.fehlende_struktur(out, "de")
    assert len(titelcheck._punkte(out.splitlines())) == 3
    assert qualitaet.lesezeit_sekunden(out) <= 90
    assert oeffentlichkeit.sichere_auswahl(out, [a]) == out
    assert oeffentlichkeit.sichere_auswahl(md, []) == md
    for anders in (md.replace("SPÖ", "ÖVP"), md.replace("keine Folgen für deinen Alltag", "schon gemeldet")):
        assert oeffentlichkeit.sichere_auswahl(anders, [a]) == anders
    html = webview._enhance_content(render._markdown_to_html(render.mit_quellen(out)))
    story = next(kompass._stories(html))
    assert story["link"] == a.link and "Mutmaßlicher Brandanschlag" in story["title"]
    assert "ermittelt" in story["fact"]
