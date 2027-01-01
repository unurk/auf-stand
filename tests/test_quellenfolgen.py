from types import SimpleNamespace

from copilot import qualitaet, quellentreue, themen


def korrektur(titel, meldung, folge, quelle, teaser):
    a = SimpleNamespace(title=quelle, teaser=teaser, link="https://www.diepresse.com/1234")
    md = f"""# {titel}
## 1️⃣ {titel}
**Was ist neu:** {meldung}
**Warum es zählt:** {folge}
[→ Artikel]({a.link})
"""
    out, log = quellentreue.pruefe_quellen(md, [a])
    assert log and out.count(a.link) == 1
    return out


def test_steyr_freigaben_und_gropyus_projekte():
    out = korrektur("Red Cat übernimmt Mehrheit an Steyr Motors", "67 Prozent nahmen das Angebot an.",
                    "Die Produktion wird auf Rüstungsgüter umgestellt.",
                    "Red Cat sichert sich zwei Drittel der Steyr-Motors-Aktien",
                    "Mehr als 67 Prozent nahmen an. Rechtliche Freigaben werden im ersten Quartal 2027 erwartet.")
    assert "Freigaben werden im ersten Quartal 2027 erwartet" in out
    assert "Rüstungsgüter" not in out and "übernimmt Mehrheit" not in out
    out = korrektur("Gropyus droht die Insolvenz", "Ein Investor zahlte nicht.",
                    "Geplante Wohnbau-Projekte in Österreich stagnieren.",
                    "Gropyus droht die Insolvenz", "Investor zahlte zugesagte Finanzierung nicht aus.")
    assert "stagnieren" not in out and "Investor" in out
    assert not quellentreue._beleg_fehlt("**Warum es zählt:** Die Projekte stagnieren.",
                                        "Die Projekte stagnieren.")


def test_vermietungen_sind_kein_beleg_fuer_mieterrechte():
    titel = "Neues im Glücksspiel, bei Vermietungen und höhere Pensionen"
    out = korrektur("Neues Mietrecht und höhere Pensionen", "Neues bei Vermietungen.",
                    "Deine Pflichten als Mieter ändern sich.", titel, "Auch beim Homeoffice gibt es Änderungen.")
    assert "Mietrecht" not in out and "als Mieter" not in out and "Kurzmeldung" in out
    assert qualitaet.unbelegter_mietbezug("Mietregeln", titel)
    assert not qualitaet.unbelegter_mietbezug("Pflichten als Mieter", titel + " Das betrifft Mieter.")
    a = SimpleNamespace(title=titel, teaser="", link="https://www.diepresse.com/1234")
    zeile = "- **Mietrecht:** Neues bei Vermietungen ändert deine Rechte und Pflichten als Mieter."
    topic = {"name": "Mietrecht und Wohnkosten", "schlagwort": "Miet"}
    assert not qualitaet._belegtes_delta(zeile, [a], [topic])
    _, html = themen.karte("Mietrecht", "Miet", [
        {"summary": "Regeln bei Vermietungen, die deine Rechte und Pflichten als Mieter ändern."}
    ], [])
    assert "Pflichten" not in html
