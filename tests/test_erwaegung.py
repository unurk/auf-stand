from types import SimpleNamespace

from copilot import qualitaet, titelcheck


def test_feuerwerk_ist_kein_entwurf():
    md = """# Karner will illegales Feuerwerk künftig strafrechtlich verfolgen
## 1️⃣ Karner will illegales Feuerwerk strafrechtlich ahnden
**Was ist neu:** Update zu den Feuerwerksdebatte: Karner kann sich vorstellen, illegales Feuerwerk strafrechtlich zu verfolgen.
[→ Artikel](https://www.diepresse.com/41584089)
**Reifegrad:** Entwurf
**Was kommt:** Eine konkrete Gesetzesänderung ist noch nicht in Arbeit.
"""
    quelle = SimpleNamespace(title="Karner erwägt strafrechtliche Folgen bei illegalem Feuerwerk",
                             link="https://www.diepresse.com/41584089")
    md, n = qualitaet.entferne_reifegrad_bei_ereignissen(md)
    assert n == 1 and "Entwurf" not in md
    out, _ = titelcheck.pruefe_titel(md, [quelle])
    assert out.count(quelle.title) == 2 and " will " not in out
    assert "zur Feuerwerksdebatte" in out
    assert titelcheck.pruefe_titel(out, [quelle]) == (out, [])
    assert qualitaet.reifegrad_passt("Entwurf", "Die Novelle ist in Arbeit.")
