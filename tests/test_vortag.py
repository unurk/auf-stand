from types import SimpleNamespace

from copilot import main, quellentreue


def test_morgen_vergleicht_den_ganzen_vortag():
    steyr = SimpleNamespace(title="Steyr Motors", teaser="Rechtliche Freigaben stehen noch aus.")
    abend = SimpleNamespace(title="Gropyus", teaser="Eine zugesagte Finanzierung fehlt.")
    speicher = {}
    tag = "2026-12-31"
    for punkt in (steyr, abend):
        main._merke_punktquellen(speicher, tag, {quellentreue.quellenstand(punkt)})
    main._merke_punktquellen(speicher, tag, set())
    auswahl = [steyr, abend]
    assert main._morgenmaterial(auswahl, speicher, "2027-01-01") == []
    assert main._morgenmaterial(auswahl, speicher, "2027-01-02") == auswahl
    steyr.teaser = "Die Übernahme wurde genehmigt."
    assert main._morgenmaterial(auswahl, speicher, "2027-01-01") == [steyr]
    main._merke_punktquellen(speicher, "2027-01-01", {quellentreue.quellenstand(steyr)})
    assert main._morgenmaterial(auswahl, speicher, "2027-01-02") == [abend]


def test_morgen_am_jahreswechsel_mit_quellen_aus_zwei_bloecken():
    """Der gleiche Link allein darf keine neue Fassung unterdrücken."""
    from pathlib import Path
    import subprocess
    from copilot import pruefung

    archiv = Path(__file__).resolve().parents[1] / "site" / "archiv"

    def quellen(name):
        seite = (archiv / f"{name}.html").read_text(encoding="utf-8")
        return {p["quelle"] for p in pruefung.lies_ausgabe(seite)["punkte"]}

    morgen = quellen("2027-01-01-morgen")
    speicher = {}
    kandidaten = []
    for slot in ("mittag", "nachmittag"):
        links = morgen & quellen(f"2026-12-31-{slot}")
        assert links
        for link in links:
            a = SimpleNamespace(link=link, title="Meldung", teaser=f"Stand vom {slot}")
            kandidaten.append(a)
            main._merke_punktquellen(speicher, "2026-12-31", {quellentreue.quellenstand(a)})
    alt = kandidaten[0]
    neu = SimpleNamespace(link=alt.link, title=alt.title, teaser="Neue Entscheidung am Morgen")
    assert main._morgenmaterial(kandidaten + [neu], speicher, "2027-01-01") == [neu]

    # Der Archivcheck muss die Quellen nach dem Jahreswechsel weiter auflösen.
    # In flachen Checkouts ist der erste Commit kein sicherer Zeitbeleg.
    bericht = subprocess.run(
        ["python", "-m", "copilot.main", "pruefen", "--datum", "2027-01-01", "--ausgabe", "morgen"],
        cwd=archiv.parents[1], text=True, capture_output=True, check=True,
    ).stdout
    assert "2027-01-01" in bericht
    assert "Quell-Link fehlt" not in bericht and "Ausgabe fehlt" not in bericht
