# auf-stand · Nachrichten in rund 90 Sekunden

> [AGENTS.md](AGENTS.md) ist die verbindliche Quelle für Ziel, täglichen
> Ablauf, Qualitäts-Issues und Merge-Regeln. Codex verantwortet Stabilität
> und Weiterentwicklung. [UEBERGABE.md](UEBERGABE.md) beschreibt den Betrieb.

## Was dieses Projekt ist

auf-stand verdichtet öffentliche Nachrichten für Österreich. Vier Ausgaben
um **06, 11, 16 und 20 Uhr** zeigen in höchstens 90 Sekunden, was sich
geändert hat und warum es zählt. Die Presse ist eine Quelle neben anderen.
Jede Meldung nennt das Medium und verlinkt den Originalbeitrag.

Wichtigste Produktregel: **Wir optimieren auf Time-to-Informed (kurz!), nicht auf
Time-on-Site.** Jedes Feature, das Scrollen, Stöbern oder längere Sessions fördert,
widerspricht dem Produkt und wird nicht gebaut.

## Architektur

```
copilot/
  fetch.py       RSS-Feeds holen & normalisieren (nur öffentliche Teaser; httpx + Timeout)
  state.py       Laufzeit-Zustand: gesehene Artikel, Feedback, Dossier, Push-Abos, Stats,
                 Lese-Signale, Wirkungs-Profil, „hat gefehlt"-Meldungen
  qualitaet.py   Qualitäts-Gate nach der Synthese: leere Themen-Deltas raus,
                 Tracker-Abschnitt gedeckelt, Lesezeit-Budget gemessen
  profil.py      Wirkungs-Profil (Betroffenheit statt Interesse) → „Für dich konkret"
  leserprofil.py Leserprofil aus 👍/👎 bzw. „Relevant"/„Weniger" (Telegram + Web-Zähler):
                 Gewichte je Thema/Ressort/Stichwort mit Abklingen → ordnet das Material
  karte.py       Teilbare Bild-Karte zum wichtigsten Punkt (matplotlib)
  podcast.py     RSS-Feed der Audio-Ausgaben (Apple Podcasts, Spotify, CarPlay)
  synthesize.py  Prompt bauen + Synthese über Provider (anthropic | glm via OpenRouter)
  render.py      Markdown- und HTML-Ausgabe nach out/
  deliver.py     Optionaler E-Mail-Versand (SMTP via .env), sonst nur Datei
  telegram.py    Telegram-Versand (MarkdownV2, Feedback-Buttons, Audio, Alerts)
  tts.py         Audio-Version des Lagebilds (OpenAI TTS, best-effort)
  webpush.py     Web-Push an PWA-Abonnenten (VAPID)
  webview.py     Statische PWA (site/): Lagebild, Dossier, Archiv — auf-stand + NYT
  rueckkanal.py  Telegram-Rückkanal: Fragen, /themen, /thema-neu, /push, Feedback-Taps
  quittung.py    Wochen-Quittung als Bild-Karte (Samstag)
  epaper.py      Verweis auf Today’s Paper nur für die englische Ausgabe
  engagement.py  Wöchentliche Messung: Öffnungen je Ausgabe (Web-Zähler + Telegram-Taps),
                 Feedback-Rate → berichte/engagement.md
  vorausschau.py Termin-Vorausschau in der Morgen-Ausgabe
  i18n.py        Deutsche/englische Textbausteine (deutsch und NYT)
  slot.py        Welche Ausgabe ein geplanter Lauf ist: aus dem Cron-Slot, nie aus der Uhrzeit;
                 > 3 h verspätet → übersprungen
  pages.py       Pages-Deploy-Entscheidung: deploy.json (Tree-Hash von site/) live ↔ HEAD →
                 Nachdeploy nach gescheitertem Deploy, sonst kein leerer Deploy
  titelcheck.py  Titel-Faktencheck: Zahlen im Punkt-Text, Absicht nicht als Vollzug,
                 Schlagzeile nur aus Punkt-Titeln/-Texten (sonst Titel von Punkt 1)
  quellentreue.py Punkte gegen Schlagzeile + Teaser der Quelle: Umkehrung, Absicht als Vollzug,
                 fremder Link (ohne Beleg im Material → Punkt gestrichen), Vorwurf ohne Beleg
  zeittreue.py   „ab Montag"/„ab morgen" müssen zum Datum im Punkt passen (sonst Datum)
  pruefung.py    Täglicher Qualitätscheck der veröffentlichten Ausgabe (qualitaet.yml → Issue + Telegram)
  budget.py      Lesezeit-Budget (90 s) durchsetzen: stufenweise kürzen, Links/Punkt 1 bleiben
  prototyp.py    Presse-Prototyp (presse.js/.css): „Täglicher Ausblick“ als eine Zeile über dem Feed einer
                 Presse-App. Sie öffnet einen kurzen Fließtext zum Tag, je Geschichte ein Absatz: was passiert
                 ist und was es für die selbst gewählte Lebenslage heißt, Betroffenes zuerst. Darunter
                 Lesetipps und Fragen: Eine Suche ohne KI
                 zitiert Artikel aus den öffentlichen Feeds im Wortlaut, ohne Treffer keine Antwort (Suchseite
                 und Archiv der „Presse“ sind für Bots gesperrt). Dazu Redaktionsansicht. Nur eigene Geschichten mit Autor und Porträt,
                 keine Agenturmeldungen, kein Maskottchen. Aussehen wie die
                 „Presse“-App, ohne Logo und Hausschriften (freie Schriften in schriften/). Texte aus out/fuer-dich.json gelten als „noch nicht
                 freigegeben“, bis der Autor zustimmt; bei Hinweis oder geändertem Original steht dessen
                 Wortlaut; nur out/, kein Deploy
  main.py        CLI: morgen|mittag|nachmittag|abend|catchup|feeds|woche|rueckkanal|site|karte|engagement|prototyp [--dry-run]
prompts/
  lagebild.md    Der redaktionelle Kern-Prompt (das Herz des Produkts; .en.md für NYT)
config.yaml      Feeds, Themen-Tracker, Empfänger, Provider/Modell (config.nyt.yaml: NYT)
data/state.json  Laufzeit-Zustand (gesehene Artikel; state.nyt.json für die NYT-Edition)
out/             Erzeugte Lagebilder (md + html + mp3)
tests/           pytest-Suite (hermetisch, ohne Netz) — läuft in CI bei jedem Push
```

Ablauf einer Ausgabe: fetch -> state filtert auf „neu seit letzter Ausgabe" ->
synthesize (Claude oder GLM, je nach `provider` in config.yaml) -> qualitaet
(Gate) -> render -> deliver/telegram/tts/karte/webpush -> state aktualisieren.
Ist nichts Neues da, geht statt Schweigen eine kurze Ruhe-Ausgabe raus.

## Konventionen

- Python 3.10+, keine Frameworks. Abhängigkeiten minimal halten (requirements.txt).
- Alle Nutzertexte und Prompts auf Deutsch (österreichisches Publikum).
- Secrets nur über .env (siehe .env.example), niemals in Code oder config.yaml.
- `--dry-run` muss immer funktionieren: baut den Prompt und schreibt ihn nach out/,
  ohne API-Call. So ist die Pipeline ohne Kosten testbar.
- Das Qualitäts-Gate im Prompt nicht aufweichen: Lieber 1 Punkt oder die ehrliche
  Aussage „heute wenig Wesentliches" als 3 erzwungene Punkte.

## Content-Zugang (wichtig)

- RSS-Feeds (diepresse.com/rss/<Ressort>) sind öffentlich: Headlines + Teaser.
  Feed-URLs regelmäßig verifizieren (`python -m copilot.main feeds` — Exit-Code 1,
  sobald auch nur ein Feed leer bleibt). Das Ressort-Schema ändert sich: Zuletzt
  waren Aussenpolitik, EU und Tech auf 404 gelaufen und Unternehmen antwortete mit
  200, aber ohne Einträge — vier von neun Feeds still tot. Ein Feed ohne Artikel
  gilt darum als Fehler, nicht als „heute nichts Neues".
- Für Codex gelten ausschließlich öffentliche Teaser. Keine Volltexte aus
  `manual_input/` verwenden und keine Paywalls umgehen.

## Stand & Roadmap

Gebaut und in Betrieb: 4 Ausgaben/Tag via GitHub Actions, Telegram (inkl.
👍/👎-Feedback, Rückkanal, Audio), E-Mail, PWA mit Web-Push, Themen-Dossiers,
Wochen-Quittung, NYT-Parallel-Edition, pytest-Suite in CI.

Dazugekommen (Konsumenten-Ausbau):

- **Qualitäts-Gate** (`qualitaet.py`): hält Themen-Abschnitt und Lesezeit im Budget
- **Wirkungs-Profil** (`profil.py`): „Für dich konkret"-Zeile statt behaupteter Relevanz
- **Lese-Signale statt Zustell-Zählung**: Streak, Quittung und Nachhol-Leiste
  messen die Leserin, nicht unseren Cron
- **Vollständigkeits-Beweis**: „geprüft, nicht aufgenommen" + `/fehlt`-Rückmeldung
- **Reifegrad** je Punkt (Gerücht → Entwurf → Beschlossen → Gilt ab) und **Nachtrag**
- **Ruhe-Ausgabe**, **Podcast-Feed** (`podcast.py`), **Teilen-Karte** (`karte.py`),
  **Wochen-Quiz**

## Was bewusst NICHT gebaut wird

- Kein Artikel-Feed, keine Endlos-Liste, kein „Mehr laden"
- Keine Klick-Personalisierung (kein Tracking von Klicks/Verweildauer); Themen-Tracker
  sind explizit gewählte Themen. Erlaubt ist nur explizites Feedback („Relevant"/
  „Weniger", 👍/👎) → `leserprofil.py`; Top-Nachrichten fallen dadurch nie weg.
- Kein Dauerrauschen: Ausgaben/Pushes ausschließlich zu den vier festen
  Ausgabenzeiten (06/11/16/20). Die festen Zeitpunkte sind selbst der
  Anti-Doomscroll-Mechanismus — keine beliebigen Zusatz-Pushes dazwischen.
- Credential-basiertes Scraping hinter der Paywall

## Auslösung / Timing

Die Ausgaben laufen in GitHub Actions (`.github/workflows/lagebild.yml`). Verlässlich
**pünktlich** ist nur der externe Trigger: cron-job.org stößt 4×/Tag + Sa den Workflow per
`workflow_dispatch`-API an (Setup: `scripts/setup_cron.sh`, Doku im README). Jeder Trigger
benennt die Ausgabe explizit über den `edition`-Workflow-Input. Die GitHub-eigenen
`schedule`-Crons sind erwiesenermaßen unzuverlässig (verspätet/ausgelassen) und bleiben nur
als Best-Effort-Fallback; der Block-Guard in `main.py` hält Doppelläufe idempotent.
Ein geplanter Lauf bestimmt seine Ausgabe aus dem Cron-Ausdruck, der gefeuert hat
(`github.event.schedule` → `python -m copilot.main slot --schedule …`, Tabelle in
`copilot/slot.py`), **nie aus der Uhrzeit**. Startet er mehr als 3 h nach seinem Slot
(Wiener Zeit), wird er übersprungen. Anlass: Am 21.11. lief ein verspäteter 20-Uhr-Cron um
01:08 als Morgen-Ausgabe und sperrte die echte 06-Uhr-Ausgabe. Neue Crons im Workflow
brauchen einen Eintrag in `slot.CRON_SLOTS` (ein Test prüft das).
