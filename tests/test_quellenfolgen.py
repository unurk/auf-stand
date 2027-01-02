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


def test_steuerlast_ist_kein_anstieg_der_ertraege():
    out = korrektur("Immobilienerträge werden steuerlich teurer",
                    "Zudem fallen bestimmte Immobilienerträge ab heute höher aus.",
                    "Dein Netto steigt.", "Was sich bei Immobilien und Homeoffice ändert",
                    "Telearbeit wird weniger attraktiv. Bestimmte Immobilienerträge werden höher besteuert.")
    assert "höher besteuert" in out and "höher aus" not in out and "Netto" not in out


def test_wartephase_bleibt_auch_nach_kuerzung():
    from copilot.budget import erster_satz

    out = korrektur("Österreich öffnet Glücksspielmarkt",
                    "Anbieter können ab sofort Lizenzen beantragen.",
                    "Staatliche Einnahmen von bis zu 850 Millionen Euro.",
                    "850 Millionen Euro als Ziel – Österreich öffnet Glücksspielmarkt",
                    "Das Monopol fällt. Damit Wettanbieter Online-Lizenzen erwerben können, "
                    "startete eine neunmonatige „Cooling-Off“-Phase.")
    satz = erster_satz(out.split("**Was ist neu:** ")[1])
    assert "Wettanbieter" in satz and "neunmonatige" in satz and "als Ziel" in out
    assert "ab sofort" not in out and "bis zu" not in out


def test_kein_kausalschluss_aus_verkehrszahlen_oder_zoll():
    for folge in ("Das bestätigt die Wirksamkeit.", "Das kann Prämien beeinflussen.",
                  "Das trifft die Exportwirtschaft direkt.", "Das Suchtrisiko erhöht sich."):
        assert quellentreue._beleg_fehlt("**Warum es zählt:** " + folge, "Die Zahl sank.")
        assert not quellentreue._beleg_fehlt("**Warum es zählt:** " + folge, folge)
