"""Öffentliches Interesse bei Angriffen auf demokratische Einrichtungen."""
import re

from .budget import erster_satz
from .kompass import presse_id
from .titelcheck import _punkte, ohne_abo_vermerk

_ANGRIFF = re.compile(r"\b(?:Brand|Sprengstoff|Bomben)?anschlag\b", re.I)
_ZIEL = re.compile(
    r"\b(?:(?:SPÖ|ÖVP|FPÖ|NEOS|Grünen|KPÖ)[ -](?:Bundes)?(?:Zentrale|Parteizentrale)|"
    r"(?:Wiener|österreichische[s]?) Parlament|Nationalrat in Wien)\b", re.I)
_ALLTAG = re.compile(r"\b(?:kein\w*|ohne) (?:direkte |unmittelbare )?(?:Folgen|Auswirkungen) "
                     r"(?:für|auf) (?:den|deinen) Alltag\b", re.I)


def sichere_auswahl(md, articles):
    """Eine ausdrücklich wegen fehlender Alltagsfolgen verworfene Meldung retten."""
    lines = md.splitlines()
    punkte = _punkte(lines)
    if not 0 < len(punkte) < 5:
        return md
    start = next((i for i, z in enumerate(lines) if z.startswith("## ") and
                  "Geprüft, nicht aufgenommen" in z), None)
    if start is None:
        return md
    for i in range(start + 1, len(lines)):
        line = lines[i]
        if line.startswith(("## ", "---")):
            break
        ziel = _ZIEL.search(line)
        if not (ziel and _ANGRIFF.search(line) and _ALLTAG.search(line)):
            continue
        bisher = "\n".join(lines[:start])
        if ziel[0].casefold() in bisher.casefold():
            continue
        for a in articles:
            titel = ohne_abo_vermerk(a.title)
            if not (_ANGRIFF.search(titel) and ziel[0].casefold() in titel.casefold()
                    and a.teaser and presse_id(a.link) and a.link not in bisher):
                continue
            fakt = erster_satz(a.teaser.strip())
            if (not fakt or len(fakt.split()) > 40 or len(titel) > 160
                    or re.search(r"[\r\n<>\[\]*]", titel + fakt)
                    or not re.fullmatch(r"https://[^\s()<>]+", a.link)):
                continue
            # Nach dem Aufmacher und vor der Personalisierung. Der normale
            # Quellen-, Titel- und Budgetcheck läuft danach auch über diesen Punkt.
            del lines[i]
            ende = next((j for j in range(start + 1, len(lines))
                         if lines[j].startswith(("## ", "---"))), len(lines))
            if not any(z.strip() for z in lines[start + 1:ende]):
                del lines[start]
            for s, _ in punkte[1:]:
                lines[s] = re.sub(r"^## (\d)", lambda m: f"## {int(m[1]) + 1}", lines[s])
            pos = punkte[0][1]
            lines[pos:pos] = [f"## 2️⃣ 🏛️ {titel}", f"**Was ist neu:** {fakt}",
                              "**Warum es zählt:** Es geht um die Sicherheit politischer Arbeit in Österreich.",
                              f"[→ Artikel]({a.link})", ""]
            return "\n".join(lines) + ("\n" if md.endswith("\n") else "")
    return md
