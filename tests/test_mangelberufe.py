from types import SimpleNamespace

from copilot import quellentreue as q


def test_fachkraefte_ohne_erfundene_rechtsfolge():
    a = SimpleNamespace(title="Liste der Mangelberufe wird 2027 kürzer",
                        teaser="Die Fachkräfteverordnung steht. Auf der bundesweiten Liste sind 51 Jobs.",
                        link="https://www.diepresse.com/41584942")
    md = f"""## 2️⃣ Fachkräfteverordnung 2027
**Was ist neu:** Die bundesweite Liste umfasst 51 Jobs.
**Warum es zählt:** Für Arbeitgeber aus Drittstaaten greift der Ausländerbeschäftigungsschutz wieder. [→ Artikel]({a.link})
"""
    out, log = q.pruefe_quellen(md, [a])
    assert log and "Drittstaaten" not in out and "beschäftigungsschutz" not in out
    assert "51 Jobs" in out and a.link in out
    assert q._beleg_fehlt("**Was kommt:** Die Arbeitserlaubnis erlischt automatisch.", a.teaser)
    assert not q._beleg_fehlt("**Warum es zählt:** Das betrifft Arbeitgeber aus Drittstaaten.",
                             "Das betrifft Arbeitgeber aus Drittstaaten.")
    letzte = q.veroeffentlicht(out, [a])
    a.teaser += " "
    a.title = "Mangelberufe 2027"
    assert q.quellenstand(a) in letzte
    a.teaser += "Nun stehen auch die regionalen Berufe fest."
    assert q.quellenstand(a) not in letzte
