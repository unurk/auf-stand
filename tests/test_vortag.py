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
