# Übergabe · Betrieb von Auf Stand

## Ziel ab 13.12.2026

Die App soll so nützlich sein, dass auch andere Menschen sie regelmäßig öffnen.
Ziel sind ein verständlicher Erstbesuch in 30 Sekunden und ein Lagebild in höchstens
90 Sekunden. Die messbaren Meilensteine stehen in [AGENTS.md](AGENTS.md). Codex ist allein für Stabilität und Weiterentwicklung verantwortlich.
[AGENTS.md](AGENTS.md) ist verbindlich und ersetzt die früheren Sitzungsregeln.

## Täglicher Ablauf in Wien

- GitHub Actions erzeugt die Ausgaben um 06, 11, 16 und 20 Uhr (`lagebild.yml`).
- Der Qualitätscheck (`qualitaet.yml`) meldet Befunde als Issue mit Label
  `qualitaetscheck` und per Telegram. Der Cron läuft um 05:40 UTC, also im
  Winter um 06:40 Uhr und im Sommer um 07:40 Uhr Wiener Zeit.
- Um 07:10 Uhr prüft Codex den Stand und offene Nachkontrollen. Fehlt der
  heutige Check, prüft Codex die Ausgabe selbst. Reihenfolge der Bearbeitung
  ist `qualitaetscheck`, dann `auftrag` (nur von `unurk`), dann `claude-review`,
  dann höchstens ein Ziel-Schritt.
- Ab 14.12.2026 prüft Claude um 18:40 Uhr die Merges der letzten 24 Stunden
  und den Live-Erstbesuch. Claude meldet Befunde als `claude-review` und
  darf nur bei belegtem Totalausfall einen Revert-PR öffnen. Codex prüft
  und mergt bestätigte Reverts, behebt Befunde oder widerspricht begründet.
  Claude schreibt keinen Code und mergt nichts.
- Pro Änderung Tests und PR gegen `master`. Squash-Merge nur nach den
  [Merge-Regeln](AGENTS.md#merge-und-nachkontrolle), danach Pages und nächste
  Ausgabe kontrollieren. Ergebnisse ins [Ziel-Log](https://github.com/unurk/auf-stand/issues/55).

## Feed-Domains

- Jede neue Feed-Domain (RSS/Atom-Quelle, auch für internationale Quellen) vorab
  im [Ziel-Log](https://github.com/unurk/auf-stand/issues/55) zur Freigabe melden,
  wie in [AGENTS.md](AGENTS.md) festgelegt. Unur gibt frei.
- Ein PR, der eine noch nicht freigegebene Feed-Domain einführt, bleibt offen,
  bis die Freigabe im Ziel-Log steht. Er fällt nicht unter den Selbst-Merge.
- Freigaben werden im Ziel-Log festgehalten. Zuletzt am 15.12.2026
  (nachträglich): `feeds.bbci.co.uk`, `feeds.npr.org`, `www.cbc.ca` aus #62.

## Was der tägliche Check prüft

Gelesen wird genau das, was die Leserin sieht: `site/archiv/<datum>-morgen.html`.

- Ausgabe da und pünktlich (spätestens 90 Min. nach 06:00; nicht Stunden zu früh)
- Schlagzeile/Punkt-Titel gegen Text: Zahlen, Absicht ≠ Vollzug, keine fremden Aussagen
- Wochentag gegen Datum („ab Montag" bei „1. Dezember")
- „Heute wichtig" = Punkte, jeder Punkt mit „Weiterlesen bei …“ mit dem jeweiligen Medium
- Lesezeit ≤ 90 s

Kein Befund → kein Issue, keine Nachricht. Für eine andere Ausgabe oder einen
anderen Tag: Actions → „Qualitätscheck" → *Run workflow*.

## Backlog (Stand 27.11.2026)

Offen aus der Bot-Zeit, nach Nutzen für die Stabilität sortiert:

1. **Reifegrad bei Absicht**: „Gilt ab 1.12" stand bei einem Plan („will … auslaufen lassen");
   richtig wäre „Entwurf". Regel: `ist_absicht` → Reifegrad höchstens „Entwurf". (27.11.)
2. **Schlagzeilen-Abgleich zu streng** für trennbare Verben/Ableitungen („läuft aus" ↔
   „auslaufen", „sinken" ↔ „Senkung"); fiel deshalb 27.11. auf einen schlechteren Titel zurück.
3. **Telegram „4 von 5" (20.11.)**: Ursache nie belegt (Text kam vollständig an). Nur weiter
   verfolgen, wenn es wieder auftritt — dann Screenshot anfordern.
4. GitHub-PRs aus der Anfangszeit: #15 (GLM-Provider), #14 (LLM-as-Judge — widerspricht
   „keine neuen Kosten", eher schließen), #8, #7, #6 (Webapp). Vor Bearbeitung prüfen, ob noch aktuell.
