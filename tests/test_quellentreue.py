"""Punkte gegen Schlagzeile und Teaser der Quelle. Titel und Texte aus dem Archiv.

Die Teaser sind nachgestellt, weil das Archiv nur Titel, Text und Link enthält.
"""
import pytest

from copilot import main, quellentreue, titelcheck
from copilot.fetch import Article


def artikel(nr, titel, teaser=""):
    return Article(id=str(nr), title=titel, teaser=teaser, ressort="Politik", published=None,
                   link=f"https://www.diepresse.com/{nr}/x")


def ausgabe(*punkte, h1=None):
    """punkte: (Titel, Was ist neu, Warum es zählt, Artikel)"""
    kopf = [f"# ☀️ {h1 or punkte[0][0]}", "", "**Heute wichtig:**",
            *[f"{n}️⃣ {p[0]}" for n, p in enumerate(punkte, 1)], "", "---", ""]
    for n, (titel, neu, warum, a) in enumerate(punkte, 1):
        kopf += [f"## {n}️⃣ 🌍 {titel}", f"**Was ist neu:** {neu}",
                 f"**Warum es zählt:** {warum} (Politik)", f"[→ Artikel]({a.link})", ""]
    return "\n".join(kopf + ["---", "Schluss", ""])


VERBRENNER = artikel(41562935, "Aus vom Verbrenner-Aus vorerst gescheitert",
                     "Die EU-Staaten einigten sich nicht auf eine Lockerung der Regeln für 2035. "
                     "Damit bleibt das Verbot vorerst bestehen.")
PUTIN = artikel(41564213, "Putin stockt zum fünften Mal Armee auf",
                "Der Kremlchef erhöht die Sollstärke der russischen Armee auf 1,55 Millionen Soldaten.")
PUTIN_PUNKT = ("Putin vergrößert Russlands Armee erneut",
               "Der Kremlchef hat die Sollstärke der russischen Armee erhöht.", "Der Krieg geht weiter.", PUTIN)


def test_umkehrung_verbrenner_19_12():
    md = ausgabe(("EU-Verbrenner-Aus vorerst gescheitert",
                  "Damit ist das geplante Ende für neue Verbrenner-Autos vorerst vom Tisch.",
                  "Verbrenner bleiben vorerst legal käuflich.", VERBRENNER), PUTIN_PUNKT)
    out = main._pruefe_quellen(md, [VERBRENNER, PUTIN], "de")
    assert out.startswith("# ☀️ Aus vom Verbrenner-Aus vorerst gescheitert\n")
    assert "1️⃣ Aus vom Verbrenner-Aus vorerst gescheitert\n" in out
    assert "vom Tisch" not in out and "legal käuflich" not in out
    assert "**Was ist neu:** Die EU-Staaten einigten sich nicht auf eine Lockerung" in out
    # Quelle und Link bleiben, der zweite Punkt ist unverändert.
    assert f"(Politik)\n[→ Artikel]({VERBRENNER.link})" in out
    assert "## 2️⃣ 🌍 Putin vergrößert Russlands Armee erneut\n**Was ist neu:** Der Kremlchef" in out


@pytest.mark.parametrize("titel, original", [
    ("EU-Aus für Verbrenner vorerst gescheitert", "Aus vom Verbrenner-Aus vorerst gescheitert"),
    ("Rauchverbot in Lokalen beschlossen", "Ende des Rauchverbots in Lokalen beschlossen"),
])
def test_umkehrung_erkannt(titel, original):
    assert quellentreue.ist_umkehrung(titel, original)


@pytest.mark.parametrize("titel, original", [
    ("EU-Parlament beschließt Ausnahmen vom Verbrennerverbot",
     "EU-Parlament beschließt Ausnahmen vom Verbrennerverbot"),
    ("Spritpreisbremse ausgelaufen: Benzin verteuert sich um sieben Cent",
     "Deutlicher Preisanstieg an den Tankstellen nach Ende der alten Spritpreisbremse"),
    ("Regierung kippt Rauchverbot", "Ende des Rauchverbots in Lokalen"),
])
def test_richtige_titel_sind_keine_umkehrung(titel, original):
    assert not quellentreue.ist_umkehrung(titel, original)


@pytest.mark.parametrize("titel, original", [
    ("Ford beendet Fahrzeugproduktion in Deutschland",
     "2300 Arbeitsplätze betroffen: Ford will in Deutschland keine Autos mehr bauen"),
    ("Sozialplan für 190 Mitarbeiter des Ardo-Werks gerettet",
     "Nach Aus für Ardo-Werk: Sozialplan soll am Montag präsentiert werden"),
    ("Neos springen von Messenger-Überwachung ab",
     "VfGH würde Messenger-Überwachung grundsätzlich erlauben, aber Neos wollen nun vom Projekt abspringen"),
])
def test_absicht_der_quelle_bleibt_absicht(titel, original):
    a = artikel(1, original)
    text = "2300 Stellen sind betroffen." if "2300" in original else "Es gibt Verhandlungen."
    out = main._pruefe_quellen(ausgabe((titel, text, "Folge.", a)), [a], "de")
    assert out.startswith(f"# ☀️ {original}\n") and f"1️⃣ 🌍 {original}\n" in out
    assert text in out


@pytest.mark.parametrize("titel, text, original", [
    # Beschluss im Text: Die Schlagzeile kann älter sein.
    ("Koalition fixiert Wehrpflicht-Gesamtpaket", "Die Koalition hat das Gesamtpaket beschlossen.",
     "Koalition will Wehrpflicht-Gesamtpaket präsentieren"),
    # Titel lässt es selbst offen.
    ("USA bereiten neue Zollrunde vor", "Neue Zölle sind in Arbeit.", "USA planen neue Zollrunde"),
    # „könnte“ steht im Nebenaspekt, der Titel ist richtig.
    ("OGH: Arbeitgeber muss Internetkosten im Homeoffice tragen", "Der OGH hat geurteilt.",
     "OGH-Entscheid könnte dazu führen, dass Homeoffice bald seltener wird"),
])
def test_kein_fehlalarm_bei_absicht(titel, text, original):
    a = artikel(1, original)
    md = ausgabe((titel, text, "Folge.", a))
    assert quellentreue.pruefe_quellen(md, [a]) == (md, [])


EZB = ("Update: EZB hält Leitzinsen bei 2,50 Prozent",
       "Der EZB-Rat hat die Kreditzinsen unverändert bei 2,50 Prozent belassen.",
       "Das Zinsniveau bleibt stabil.")
DIGITAL = artikel(9, "Der digitale Euro kommt – und was haben wir dann davon?",
                  "Mit dem neuen Zahlungsmittel der EZB sollen Bürger bargeldlos und anonym einkaufen können.")


def test_erfundener_punkt_ohne_beleg_faellt_weg_17_12():
    md = ausgabe((*EZB, DIGITAL), PUTIN_PUNKT)
    out = main._pruefe_quellen(md, [DIGITAL, PUTIN], "de")
    assert "EZB" not in out and DIGITAL.link not in out
    assert out.startswith("# ☀️ Putin vergrößert Russlands Armee erneut\n")
    assert "## 1️⃣ 🌍 Putin" in out and "## 2" not in out and out.count("1️⃣ ") == 2
    assert out.endswith("---\nSchluss\n")


def test_fremder_link_wird_durch_die_passende_quelle_ersetzt():
    zins = artikel(10, "EZB erhöht Leitzinsen auf 2,75 Prozent", "Der Rat hebt die Kreditzinsen an.")
    out, log = quellentreue.pruefe_quellen(ausgabe((*EZB, DIGITAL)), [DIGITAL, zins])
    assert zins.link in out and DIGITAL.link not in out and "Link passte nicht" in log[0]


def test_einziger_punkt_bleibt_und_wird_gemeldet():
    md = ausgabe((*EZB, DIGITAL))
    out, log = quellentreue.pruefe_quellen(md, [DIGITAL])
    assert out == md and log[0].startswith("⚠️")


def test_ohne_teaser_kein_urteil_ueber_die_quelle():
    ohne = artikel(9, DIGITAL.title)
    md = ausgabe((*EZB, ohne), PUTIN_PUNKT)
    assert quellentreue.pruefe_quellen(md, [ohne, PUTIN]) == (md, [])


def test_nyt_ausgabe_bleibt_unberuehrt():
    md = ausgabe((*EZB, DIGITAL), PUTIN_PUNKT)
    assert main._pruefe_quellen(md, [DIGITAL, PUTIN], "en") == md


def test_zahl_streichen_hinterlaesst_keinen_wortrest_10_12():
    """Im Archiv: „US-Notenbank Fed hebt Leitzins um punkte an“."""
    z = titelcheck.streiche_zahlen
    assert z("US-Notenbank Fed hebt Leitzins um 0,25 Prozentpunkte an", set()) \
        == "US-Notenbank Fed hebt Leitzins an"
    assert z("Aktie fällt um rund 20 Prozent", set()) == "Aktie fällt"
    assert z("EZB senkt Zinsen auf 2 Prozent", set()) == "EZB senkt Zinsen"


def test_abo_vermerk_steht_nicht_im_titel():
    a = artikel(1, "Mülldeponien sollen EU-weit teurer werden [premium]")
    md = ausgabe((a.title, "Die EU plant höhere Gebühren.", "Müll wird teurer.", a))
    out = main._pruefe_titel(md, [a])
    assert "[premium]" not in out and "1️⃣ Mülldeponien sollen EU-weit teurer werden\n" in out


ALPHABET = artikel(41567245, "Alphabet zahlt in der EU nur 362 Millionen Dollar Steuern – trotz Milliardenumsätzen",
                   "Der Google-Mutterkonzern wickelte sein Europageschäft großteils über Irland ab.")


def test_vorwurf_ohne_beleg_wird_originalschlagzeile_21_12():
    punkt = ("Alphabet umgeht EU-Steuern über Irland",
             "Alphabet zahlte in der EU 362 Millionen Dollar Steuern.", "Es geht um viel Geld.", ALPHABET)
    out = main._pruefe_quellen(ausgabe(punkt, PUTIN_PUNKT), [ALPHABET, PUTIN], "de")
    assert f"## 1️⃣ 🌍 {ALPHABET.title}\n" in out and "umgeht" not in out


@pytest.mark.parametrize("text, material, vorwurf", [
    ("Konzern umgeht Steuern", "Wie der Konzern Steuern umgehen konnte", ""),
    ("Betrug bei Förderungen", "Anklage wegen Fördergeldbetrugs", ""),
    ("Bank umgibt sich mit Beratern", "Bank holt Berater", ""),
    ("Minister lügt im Ausschuss", "Minister sagt im Ausschuss aus", "lügt"),
])
def test_vorwurf_braucht_ein_wort_in_der_quelle(text, material, vorwurf):
    assert quellentreue.vorwurf_ohne_beleg(text, material) == vorwurf
