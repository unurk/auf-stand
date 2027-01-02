"""Quellentreue: Jeder Punkt muss zur Schlagzeile und zum Teaser seiner Quelle passen.

titelcheck.py vergleicht Titel und Text eines Punkts miteinander. Stimmen beide
überein, sind aber beide falsch, fällt das dort nicht auf. Hier zählt darum das
Original (öffentliche Schlagzeile + Teaser). Vorfälle aus dem Archiv:

- Umkehrung (18./19.12.2026): „EU-Verbrenner-Aus vorerst gescheitert“, Quelle
  „Aus vom Verbrenner-Aus vorerst gescheitert“. Gescheitert war die Lockerung.
- Absicht als Vollzug (1.12.): „Ford beendet Fahrzeugproduktion in Deutschland“,
  Quelle „Ford will in Deutschland keine Autos mehr bauen“.
- Fremde Quelle (17.12.): „EZB hält Leitzinsen bei 2,50 Prozent“ mit Link auf
  einen Artikel zum digitalen Euro. Tatsächlich wurde auf 2,75 Prozent erhöht.
- Vorwurf ohne Beleg (21.12.): „Alphabet umgeht EU-Steuern über Irland“, Quelle
  „Alphabet zahlt in der EU nur 362 Millionen Dollar Steuern“.

Alles deterministisch und ohne Netz. Nur für die deutsche Ausgabe.
"""
from __future__ import annotations

import hashlib
import re

from . import qualitaet
from .leserprofil import _STOPWOERTER
from .titelcheck import (
    _VOLLZUG_TEXT_RE, _ohne_links, _punkte, _quelle, _titel_teile, ohne_abo_vermerk, zahlen,
)

# Ohne „könnte“, „dürfte“, „droht“ und „wird“: Im Archiv (1.493 Punkte) standen
# sie meist in einem Nebenaspekt der Schlagzeile, der Titel war trotzdem richtig.
_ABSICHT_RE = re.compile(
    r"\b(will|wollen|möchte|möchten|plant|planen|erwägt|erwägen|soll|sollen)\b", re.IGNORECASE)
# Signale, mit denen ein Titel offen lässt, ob etwas schon passiert ist. Anders
# als in titelcheck zählt „für“ nicht („Sozialplan für 190 Mitarbeiter gerettet“).
_OFFEN_RE = re.compile(
    r"\b(will|wollen|möchte|möchten|plant|planen|geplant\w*|Pl[aä]n\w*|soll|sollen|erwägt|erwägen"
    r"|prüf\w*|kündigt|Ankündigung|Vorschlag|schlägt|forder\w*|Forderung|Entwurf|Gesetzesentwurf"
    r"|droh\w*|könnte\w*|dürfte\w*|Absicht|Vorstoß|Ziel\w*|dräng\w*|mahnt|warnt|strebt|bereite\w*"
    r"|offenbar|mutmaßlich\w*|Verdacht|Vorwurf|vor|bald|künftig|wird|werden|bietet|berät"
    r"|verhandel\w*|entscheidet|lehn\w*|verweiger\w*)\b|\?", re.IGNORECASE)

_ENDE = (r"(?:aus|ende|stopps?|aufhebung|rücknahme|abschaffung|lockerung|aufweichung|ausnahmen?"
         r"|verbote?s?|sperren?|bremsen?|pflicht)")
# „Aus vom Verbrenner-Aus“, „Ende des Rauchverbots“, „Lockerung der Impfpflicht“
_DOPPELT_RE = re.compile(
    rf"\b{_ENDE}\s+(?:vom|von|des|der|für|beim|zum|zur)\s+(?:\w+\s+)?[\w-]*{_ENDE}\b", re.IGNORECASE)
_ENDE_WORT_RE = re.compile(
    rf"(?:\w*{_ENDE}|beende\w*|ende[nt]|stopp\w*|kipp\w*|locker\w*|gelockert|aufgehoben|aufheben"
    r"|abgeschafft|abschaffen|schafft|hebt|ausgelaufen|auslaufen|läuft|fällt|fallen|weicht"
    r"|aufgeweicht|zurückgenommen)", re.IGNORECASE)


_LEER = frozenset("neue neuer neues neuen update prozent millionen milliarden euro jahr jahre".split())


def _enden(text: str) -> int:
    return sum(bool(_ENDE_WORT_RE.fullmatch(w)) for w in re.findall(r"[A-Za-zÄÖÜäöüß]+", text))


def ist_umkehrung(titel: str, original: str) -> bool:
    """Die Quelle meldet das Ende eines Endes, der Titel nur noch eines davon."""
    return bool(_DOPPELT_RE.search(original)) and _enden(titel) < _enden(original)


def _woerter(text: str) -> set[str]:
    """Inhaltswörter ab 4 Buchstaben. Kürzel wie EZB oder EU belegen allein nichts."""
    return {w.lower() for w in re.findall(r"[A-Za-zÄÖÜäöüß]{4,}", _ohne_links(text or ""))
            if w.lower() not in _STOPWOERTER and w.lower() not in _LEER}


def _verwandt(a: str, b: str) -> bool:
    """Gleicher Wortanfang oder Kompositum („Steuer“ in „Paketsteuer“)."""
    return a == b or (min(len(a), len(b)) >= 5 and (a[:5] == b[:5] or a in b or b in a))


def _gemeinsam(a: str, b: str) -> int:
    y = _woerter(b)
    return sum(any(_verwandt(v, w) for w in y) for v in _woerter(a))


def ist_vollzug_statt_absicht(titel: str, text: str, original: str) -> bool:
    """Die Quelle meldet einen Plan, der Titel eine Tatsache zum selben Vorgang."""
    if not _ABSICHT_RE.search(original) or _OFFEN_RE.search(titel):
        return False
    m = re.search(r"\*\*Was ist neu:\*\*\s*(.+)", text)
    if m and _VOLLZUG_TEXT_RE.search(m.group(1)):
        return False  # im Text steht ein Beschluss, die Schlagzeile kann älter sein
    return _gemeinsam(titel, original) >= 2


_VORWURF_RE = re.compile(
    r"\b(umgeh(?:t|en)|hinterzieh\w*|hinterzog\w*|betr[üo]g\w*|betrug|trickst?\w*|vertusch\w*"
    r"|verschleier\w*|täusch(?:t|en|te|ten)|getäuscht|lüg(?:t|en)|manipulier\w*|besticht|bestochen"
    r"|veruntreu\w*|unterschlag\w*|unterschlug\w*)\b", re.IGNORECASE)


def vorwurf_ohne_beleg(text: str, material: str) -> str:
    """Erster Vorwurf im Text, für den Schlagzeile und Teaser kein Wort liefern, sonst ''."""
    for m in _VORWURF_RE.finditer(text):
        if m.group(0).lower()[:5] not in material.lower():
            return m.group(0)
    return ""


def ist_fremde_quelle(titel: str, text: str, artikel) -> bool:
    """Weder ein Stichwort noch eine Zahl aus Schlagzeile und Teaser der Quelle.

    Ohne aussagekräftigen Teaser kein Urteil: Schlagzeilen sind oft bildhaft
    („Das iranische Regime schießt sich gerade selbst ins Knie“).
    """
    teaser = getattr(artikel, "teaser", "") or ""
    if len(_woerter(teaser)) < 5:
        return False
    material = f"{artikel.title} {teaser}"
    kern = re.sub(r"\([^)]*\)\s*(?:\[[^\]]*\]\([^)]*\))?\s*$", "", text, flags=re.MULTILINE)
    punkt = f"{titel} {_ohne_links(kern)}"
    namen = lambda t: set(re.findall(r"\b(?=\w*\d)\w+(?:,\d+)?", t))  # noqa: E731  A1, COP31, 30
    return _gemeinsam(punkt, material) == 0 and not namen(punkt) & namen(material)


def _ersetze_teile(block: list[str], teaser: str) -> list[str]:
    """Nach einer Umkehrung taugen auch Text und Einordnung nicht: Teaser statt beider."""
    from .budget import erster_satz

    neu = []
    for zeile in block:
        if zeile.startswith("**Was ist neu:**"):
            zeile = f"**Was ist neu:** {erster_satz(teaser, 2)}"
        elif zeile.startswith(("**Warum es zählt:**", "**Was kommt:**")):
            quelle = qualitaet._QUELLE_SCHWANZ_RE.search(zeile)
            zeile = quelle.group(1).strip() if quelle else ""
            if not zeile:
                continue
        neu.append(zeile)
    return neu


def quellenstand(artikel) -> str:
    """Gleicher öffentlicher Inhalt trotz neuer URL-Endung oder Leerzeichen."""
    text = (artikel.teaser or "").strip() or artikel.title
    return hashlib.sha256(" ".join(text.casefold().split()).encode()).hexdigest()


def veroeffentlicht(markdown: str, articles: list) -> set[str]:
    lines = markdown.splitlines()
    return {quellenstand(quelle) for s, e in _punkte(lines)
            if (quelle := _quelle("\n".join(lines[s:e]), articles))}


def _beleg_fehlt(zeile: str, material: str) -> bool:
    if not zeile.startswith(("**Warum es zählt:**", "**Was kommt:**")):
        return False
    # Konkrete Betriebsfolgen brauchen mehr als nur denselben Firmennamen.
    for signal in (r"\bumgestell\w*", r"\bstagnier\w*", r"\bstillgeleg\w*", r"\bentlass\w*",
                   r"\bwirksam\w*", r"\b\w*prämien\b", r"\btrifft\b[^.!?]*\bdirekt\b",
                   r"\b\w*risiko\b[^.!?]*\berhöht\b", r"\b\w*bonusmodelle\w*"):
        if re.search(signal, _ohne_links(zeile), re.I) and not re.search(signal, material, re.I):
            return True
    for m in re.finditer(
        r"\b(?:Arbeitgeber[n]? aus Drittstaaten|Arbeitnehmer[n]? aus Drittstaaten|"
        r"\w*(?:beschäftigungsschutz|arbeitserlaubnis|beschäftigungsbewilligung)|"
        r"(?:greift|gilt|entfällt|erlischt) (?:automatisch|wieder))\b",
        _ohne_links(zeile), re.I,
    ):
        if m[0].casefold() not in material.casefold():
            return True
    return False


def pruefe_quellen(markdown: str, articles: list) -> tuple[str, list[str]]:
    """Vergleicht jeden Punkt mit seiner Quelle. → (Markdown, Korrekturen fürs Log)"""
    lines = markdown.splitlines()
    punkte = _punkte(lines)
    log: list[str] = []
    gestrichen = 0
    ueberholt: list[str] = []  # Titel, die nicht mehr gelten, auch nicht in der H1
    erster_korrigiert = False
    # Rückwärts, damit geänderte Blocklängen die früheren Indizes nicht verschieben.
    for n, (s, e) in reversed(list(enumerate(punkte, 1))):
        block = lines[s + 1:e]
        text = "\n".join(block)
        artikel = _quelle(text, articles)
        if artikel is None:
            continue
        praefix, titel = _titel_teile(lines[s])
        original = ohne_abo_vermerk(artikel.title)
        material = f"{original} {artikel.teaser or ''}"
        teaser = (artikel.teaser or "").strip()
        vorbehalt = re.search(
            r"\b(?:Freigaben?|Genehmigungen?)\b[^.!?]*(?:erwartet|ausstehend|stehen noch aus)",
            teaser, re.I,
        )
        mietbezug = qualitaet.unbelegter_mietbezug(f"{titel} {text}", material)
        uebernahme = vorbehalt and re.search(r"übernimmt|Übernahme", f"{titel} {material}", re.I)
        steuer = re.search(r"\b\w*erträge\b[^.!?]*\bhöher besteuert\b", teaser, re.I)
        frist = re.search(r"\bWettanbieter\w*\b[^.!?]*(?:Cooling[- ]Off|Warte(?:zeit|phase|frist))",
                          teaser, re.I)
        if (mietbezug or uebernahme or steuer or frist) and original and not ist_fremde_quelle(titel, text, artikel):
            # Titel und Teaser gehören zusammen. Die Bedingung bleibt im Fakt,
            # auch wenn das Lesebudget später den Ausblick streicht.
            from .budget import erster_satz, satzliste

            teaser = " ".join(teaser.split())
            fakt = erster_satz(teaser or original, 2)
            bedingung = frist or steuer or (vorbehalt if uebernahme else None)
            if bedingung:
                # Beim Kürzen auf einen Satz muss der Vorbehalt stehen bleiben.
                kern = " ".join(bedingung[0].split())
                saetze = satzliste(teaser)
                wichtig = next((z for z in saetze if kern in z), teaser)
                fakt = " ".join(dict.fromkeys([wichtig, saetze[0]]))
            erster_korrigiert |= n == 1
            lines[s] = praefix + original
            ueberholt.append(titel)
            neu = [f"**Was ist neu:** {fakt}"]
            if mietbezug:
                neu.append("**Warum es zählt:** Aus der Kurzmeldung lassen sich keine "
                           "konkreten Änderungen für einzelne Mietverträge ableiten.")
            elif uebernahme:
                neu.append("**Warum es zählt:** Die Übernahme hängt noch von den Freigaben ab.")
            neu.extend([f"[→ Artikel]({artikel.link})", ""])
            lines[s + 1:e] = neu
            log.append(f"Punkt {n}: auf die belegten Angaben der Quelle zurückgeführt")
            continue
        for j, zeile in enumerate(block):
            if _beleg_fehlt(zeile, material):
                # Einen angehängten Quellenlink behalten.
                quelle = qualitaet._QUELLE_SCHWANZ_RE.search(zeile)
                block[j] = lines[s + 1 + j] = quelle[1].strip() if quelle else ""
                log.append(f"Punkt {n}: unbelegte Gruppe oder Rechtsfolge entfernt")
        text = "\n".join(block)
        if ist_fremde_quelle(titel, text, artikel):
            ersatz = qualitaet.passendster_artikel(titel, text, articles)
            if ersatz is not None and ersatz.link != artikel.link:
                lines[s + 1:e] = [z.replace(artikel.link, ersatz.link) for z in block]
                log.append(f"Punkt {n}: Link passte nicht zu „{titel}“ → „{ersatz.title}“")
            elif len(punkte) - gestrichen > 1:
                del lines[s:e]
                gestrichen += 1
                ueberholt.append(titel)
                log.append(f"Punkt {n}: „{titel}“ ohne Beleg im Material gestrichen "
                           f"(verlinkt war „{original}“)")
            else:
                log.append(f"⚠️ Punkt {n}: „{titel}“ ohne Beleg im Material, einziger Punkt")
        elif ist_umkehrung(titel, original):
            lines[s] = praefix + original
            teaser = (getattr(artikel, "teaser", "") or "").strip()
            if teaser:
                lines[s + 1:e] = _ersetze_teile(block, teaser)
            ueberholt.append(titel)
            log.append(f"Punkt {n}: Aussage umgekehrt — „{titel}“ → „{original}“")
        elif ist_vollzug_statt_absicht(titel, text, original):
            if not zahlen(original, False) <= zahlen(_ohne_links(text)):
                log.append(f"⚠️ Punkt {n}: Titel klingt vollzogen, Quelle „{original}“ "
                           "nennt Zahlen ohne Deckung im Text")
                continue
            lines[s] = praefix + original
            ueberholt.append(titel)
            log.append(f"Punkt {n}: Quelle meldet Absicht — „{titel}“ → „{original}“")
        elif (artikel.teaser and (vorwurf := vorwurf_ohne_beleg(titel, f"{original} {artikel.teaser}"))
              and zahlen(original, False) <= zahlen(_ohne_links(text))):
            lines[s] = praefix + original
            ueberholt.append(titel)
            log.append(f"Punkt {n}: Vorwurf „{vorwurf}“ ohne Beleg — „{titel}“ → „{original}“")
    if gestrichen:
        for n, (s, _) in enumerate(_punkte(lines), 1):
            lines[s] = re.sub(r"^## \d", f"## {n}", lines[s])
    h1 = next((i for i, z in enumerate(lines) if z.startswith("# ")), None)
    if h1 is not None and (erster_korrigiert or any(_gemeinsam(alt, lines[h1]) >= 2 for alt in ueberholt)):
        praefix = re.match(r"^# [^\wÄÖÜäöüß„\"']*", lines[h1]).group(0)
        lines[h1] = praefix + _titel_teile(lines[_punkte(lines)[0][0]])[1]
        log.insert(0, "H1: folgt dem berichtigten Punkt 1")
    if not log:
        return markdown, []
    return "\n".join(lines) + ("\n" if markdown.endswith("\n") else ""), log[::-1]
