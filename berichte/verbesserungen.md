# Wöchentliche Verbesserungen

Protokoll der Sonntags-Session „auf-stand: wöchentliche Verbesserung" (siehe UEBERGABE.md).
Je Woche höchstens **eine** kleine, belegte Änderung — neueste oben.

**Öffentliches Repo:** nur zusammengefasste Werte, keine Chat-IDs, keine State-Auszüge.

Format je Eintrag:

```
## KW <nn> (<Datum>) — <Kurztitel>
- Signale: <z. B. 6 Votes: Wirtschaft 4× Relevant, Politik 2× Weniger; 3 von 28 Ausgaben geöffnet>
- Anlass: <welcher Befund, warum diese eine Änderung>
- Änderung: <was, wo> · PR #<n> · gemergt ja/nein (Grund)
- Erwartung: <woran man nächste Woche sieht, ob es gewirkt hat>
```

<!-- Einträge ab hier, neueste oben -->

## KW 48 (29.11.2026) — Themen-Zuordnung: „KI" ≠ „Kind", „EU" ≠ „Euro"
- Signale: 8 Votes in 7 Tagen (5× Relevant: Wirtschaft/Zölle/Unternehmen, Pensionen; 3× Weniger: Recht, Bildung, Insolvenz-Statistik); 26 von 28 Ausgaben geöffnet, Feedback-Rate 15 %.
- Anlass: Das Leserprofil stufte „Künstliche Intelligenz" mit −1,42 ab — beide Belege waren Fehlzuordnungen („Kind im Gymnasium", „Sexualstrafrecht"), weil das Schlagwort „KI" als Wortanfang auch „Kind/Kinder" traf; „EU" traf ebenso „Euro". Im November-Archiv waren 20 von 34 KI- und 54 von 103 EU-Zuordnungen falsch. Mit −1,42 fielen echte KI-Meldungen sogar aus dem Material.
- Änderung: Schlagwörter mit ≤ 3 Zeichen treffen nur noch als Abkürzung („KI-Agenda", „der EU"); gespeicherte Votes werden beim Profil-Neuberechnen nachgeprüft (`copilot/leserprofil.py`). Profil-Wirkung: KI −1,42 → 0, EU 2,55 → 0,82; alle übrigen Gewichte unverändert. · PR #40 · gemergt: siehe PR
- Erwartung: KI-Meldungen tauchen wieder auf, wenn sie wichtig sind; Wirtschaft/Zölle bleiben bevorzugt. Nächste Woche prüfen: keine Thema-Zuordnung „KI"/„EU" bei Votes ohne die Abkürzung in der Überschrift.
