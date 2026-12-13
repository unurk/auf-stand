"""Erzeugt das Lagebild: Prompt zusammenbauen, Claude API aufrufen."""
from __future__ import annotations

import os
import re
from datetime import datetime
from pathlib import Path

from . import i18n

BASE_DIR = Path(__file__).resolve().parent.parent
PROMPTS_DIR = BASE_DIR / "prompts"
MANUAL_DIR = BASE_DIR / "manual_input"


def topic_name(topic) -> str:
    """Name eines Trackers — akzeptiert String oder {name, schlagwort}."""
    return topic["name"] if isinstance(topic, dict) else str(topic)


def topic_keyword(topic) -> str:
    """Schlagwort zum Zuordnen einer Delta-Zeile; Fallback: erstes Wort des Namens."""
    if isinstance(topic, dict) and topic.get("schlagwort"):
        return str(topic["schlagwort"])
    return topic_name(topic).split()[0] if topic_name(topic) else ""


def date_label(edition_label: str, lang: str = "de") -> str:
    now = datetime.now()
    return i18n.t(lang, "date_label_fmt").format(
        weekday=i18n.t(lang, "weekdays")[now.weekday()],
        day=now.day,
        month=i18n.t(lang, "months")[now.month - 1],
        year=now.year,
        edition=edition_label,
    )


def load_manual_fulltexts() -> list[tuple[str, str]]:
    """Liest manuell abgelegte Volltexte: (Titel, Text)."""
    texts: list[tuple[str, str]] = []
    if not MANUAL_DIR.exists():
        return texts
    for path in sorted(MANUAL_DIR.glob("*.txt")) + sorted(MANUAL_DIR.glob("*.md")):
        if path.name.lower() == "readme.md":
            continue
        raw = path.read_text(encoding="utf-8").strip()
        if not raw:
            continue
        first, _, rest = raw.partition("\n")
        texts.append((first.strip("# ").strip(), rest.strip()))
    return texts


def _format_verlauf(entries: list[dict]) -> str:
    """Kompakte Verlaufszeile aus den letzten Dossier-Einträgen."""
    parts = []
    for e in entries[-3:]:
        d = e.get("date", "")
        tag = f"[{d[8:10]}.{d[5:7]}.] " if len(d) >= 10 else ""
        parts.append(f"{tag}{e.get('summary', '')}")
    return " ".join(parts)


def ausgabe_zweck(
    edition: str,
    lang: str = "de",
    termine: list[dict] | None = None,
    bisher_heute: list[str] | None = None,
) -> str:
    """Block „Zweck dieser Ausgabe" für den Prompt — oder '' (z. B. catchup).

    Jede der vier Ausgaben hat einen eigenen Job: 06 Überblick, 11 nur Neues,
    16 Update, 20 Einordnung + Ausblick. Dazu bekommen die späteren Ausgaben die
    heute schon gebrachten Punkt-Titel (gegen Wiederholung bzw. für die
    Einordnung am Abend) und die Abend-Ausgabe die Termine von morgen.
    """
    from .vorausschau import get_upcoming

    zwecke = i18n.t(lang, "zweck")
    text = zwecke.get(edition) if isinstance(zwecke, dict) else None
    if not text:
        return ""
    teile = [i18n.t(lang, "zweck_heading"), text]
    if bisher_heute and edition != "morgen":
        teile.append("")
        teile.append(i18n.t(lang, "bisher_heute_heading"))
        teile.extend(f"- {h}" for h in bisher_heute)
    if edition == "abend":
        morgen = [
            t.get("name", "") for t in get_upcoming(termine or [], days_ahead=1)
            if t["delta_days"] == 1 and t.get("name")
        ]
        if morgen:
            teile.append("")
            teile.append(i18n.t(lang, "termine_morgen_heading"))
            teile.extend(f"- {n}" for n in morgen)
    return "\n".join(teile)


def build_prompt(
    articles: list,
    topics: list,
    edition_label: str,
    termine: list[dict] | None = None,
    dossier: dict | None = None,
    article_feedback_hint: str = "",
    user_topic_prefs: list[str] | None = None,
    next_edition: str = "",
    edition_emoji: str = "☀️",
    show_vorausschau: bool = False,
    lang: str = "de",
    prompt_file: str = "lagebild.md",
    profil: dict | None = None,
    missing_hint: str = "",
    budget_hint: str = "",
    edition: str = "",
    bisher_heute: list[str] | None = None,
    leserprofil_block: str = "",
) -> str:
    from .vorausschau import format_vorausschau

    template = (PROMPTS_DIR / prompt_file).read_text(encoding="utf-8")
    tracker_hint = i18n.t(lang, "tracker_hint") if topics else ""
    vorausschau = format_vorausschau(termine or [], lang) if show_vorausschau else ""
    template = (
        template.replace("{EDITION_EMOJI}", edition_emoji)
        .replace("{DATUM_LABEL}", date_label(edition_label, lang))
        .replace("{TRACKER_SECTION_HINT}", tracker_hint)
        .replace("{VORAUSSCHAU_SECTION}", vorausschau)
        .replace("{NICHT_AUFGENOMMEN_SECTION}", i18n.t(lang, "nicht_aufgenommen_hint"))
        .replace("{AUSGABE_ZWECK}", ausgabe_zweck(edition, lang, termine, bisher_heute))
        .replace("{LESEZEIT}", "90")
        .replace("{NAECHSTE_AUSGABE}", next_edition)
    )

    lines = [template]
    if profil:
        from .profil import prompt_block
        block = prompt_block(profil, lang)
        if block:
            lines.append(block)
    if leserprofil_block:
        lines.append(leserprofil_block)
    if user_topic_prefs:
        pref_hint = (
            "\n\n---\n\n# Nutzerpräferenzen\n"
            f"Der Nutzer möchte bevorzugt über folgende Themen informiert werden: "
            f"{', '.join(user_topic_prefs)}.\n"
            "Priorisiere diese Themen im Lagebild, sofern es relevante Entwicklungen gibt.\n"
        )
        lines.append(pref_hint)
    kalibrierung = "".join([article_feedback_hint, missing_hint, budget_hint])
    if kalibrierung:
        lines.append(f"\n\n---\n\n# Kalibrierung\n{kalibrierung}")
    lines.append("\n\n---\n\n# Material\n")

    if topics:
        dossier = dossier or {}
        lines.append(i18n.t(lang, "section_topics"))
        for topic in topics:
            name = topic_name(topic)
            lines.append(f"- {name}")
            verlauf = _format_verlauf(dossier.get(name, []))
            if verlauf:
                lines.append(f"{i18n.t(lang, 'verlauf_prefix')}{verlauf}")
        lines.append("")

    fulltexts = load_manual_fulltexts()
    if fulltexts:
        lines.append(i18n.t(lang, "section_fulltexts"))
        for title, text in fulltexts:
            lines.append(f"### {title}\n{text}\n")

    lines.append(i18n.t(lang, "section_articles_fmt").format(n=len(articles)))
    for article in articles:
        published = (
            article.published.strftime("%d.%m. %H:%M UTC") if article.published else "ohne Datum"
        )
        link_part = f"\n  Link: {article.link}" if article.link else ""
        author_part = (
            f"{i18n.t(lang, 'author_prefix')}{article.author}"
            if getattr(article, "author", None)
            else ""
        )
        if article.fulltext:
            lines.append(
                f"- [{article.ressort}] {article.title} ({published}){author_part}{link_part}\n"
                f"  [VOLLTEXT]\n{article.fulltext}\n  [/VOLLTEXT]"
            )
        else:
            lines.append(
                f"- [{article.ressort}] {article.title} ({published}){author_part}\n  {article.teaser}{link_part}"
            )

    return "\n".join(lines)


def generate_assessment_questions(articles: list, topics: list, config: dict) -> list[dict]:
    """Generiert je Thema eine konkrete, artikel-basierte Assessment-Frage."""
    import json as _json
    if not _provider_configured(config) or not articles or not topics:
        return []
    topic_lines = "\n".join(
        f"- {topic_name(t)} (Schlagwort: {topic_keyword(t)})" for t in topics
    )
    article_lines = "\n".join(
        f"- [{a.ressort}] {a.title}: {(a.teaser or '')[:100]}"
        for a in articles[:30]
    )
    if (config.get("language") or "de") == "en":
        prompt = (
            "You generate assessment questions for a news app.\n\n"
            f"Available topics:\n{topic_lines}\n\n"
            f"Current articles (today):\n{article_lines}\n\n"
            "Task: Generate exactly one assessment question for EACH topic.\n"
            "Each question should:\n"
            "- Refer concretely to current articles where possible\n"
            "- Be phrased personally (\"affects you\", \"interests you\")\n"
            "- Be short (1 sentence, max. 120 characters)\n"
            "- Be answerable with yes or no\n\n"
            "Reply ONLY with a JSON array:\n"
            '[{"name": "<exact topic name>", "question": "<question>"}]\n'
            "No other output."
        )
    else:
        prompt = (
            "Du generierst Assessment-Fragen für eine Nachrichten-App.\n\n"
            f"Verfügbare Themen:\n{topic_lines}\n\n"
            f"Aktuelle Presse-Artikel (heute):\n{article_lines}\n\n"
            "Aufgabe: Generiere für JEDES Thema exakt eine Assessment-Frage.\n"
            "Die Frage soll:\n"
            "- Konkret auf aktuelle Artikel Bezug nehmen, wenn möglich\n"
            "- Persönlich formuliert sein (\"betrifft dich\", \"interessiert dich\")\n"
            "- Kurz sein (1 Satz, max. 120 Zeichen)\n"
            "- Mit Ja oder Nein beantwortbar sein\n\n"
            "Antworte NUR mit einem JSON-Array:\n"
            '[{"name": "<exakter Themenname>", "question": "<Frage>"}]\n'
            "Keine anderen Ausgaben."
        )
    try:
        text = _complete(prompt, config, max_tokens=1000, anthropic_model="claude-haiku-4-5-20251001")
        m = re.search(r"\[.*\]", text, re.DOTALL)
        return _json.loads(m.group()) if m else []
    except Exception as exc:
        print(f"generate_assessment_questions Fehler: {exc}")
        return []


def generate_quiz(material: list[str], config: dict, lang: str = "de", anzahl: int = 3) -> list[dict]:
    """Baut Quizfragen aus den Punkten der Woche — die einzige echte Wirkungsmessung.

    Zustellung lässt sich zählen, Informiertheit nicht. Drei Fragen am Samstag
    schließen die Lücke — und liefern nebenbei die ehrlichste Prompt-Kalibrierung,
    die es gibt: Was nicht hängen blieb, war zu schwach erzählt.
    """
    import json as _json
    if not _provider_configured(config) or not material:
        return []
    stoff = "\n".join(f"- {m}" for m in material[:40])
    if lang == "en":
        prompt = (
            "You write a short weekly quiz for a news briefing product.\n\n"
            f"These were this week's points:\n{stoff}\n\n"
            f"Write exactly {anzahl} multiple-choice questions about the FACTS in "
            "these points. Each: 3 options, exactly one correct, plausible distractors, "
            "question max 120 characters, options max 60. No trick questions.\n"
            'Reply ONLY with JSON: [{"frage": "...", "optionen": ["a","b","c"], '
            '"richtig": 0, "erklaerung": "one short sentence"}]'
        )
    else:
        prompt = (
            "Du schreibst ein kurzes Wochen-Quiz für ein Nachrichten-Briefing.\n\n"
            f"Das waren die Punkte dieser Woche:\n{stoff}\n\n"
            f"Formuliere genau {anzahl} Multiple-Choice-Fragen zu den FAKTEN aus diesen "
            "Punkten. Je 3 Optionen, genau eine richtig, plausible Ablenker, Frage max. "
            "120 Zeichen, Optionen max. 60. Keine Fangfragen, kein Marketing-Ton.\n"
            'Antworte NUR mit JSON: [{"frage": "...", "optionen": ["a","b","c"], '
            '"richtig": 0, "erklaerung": "ein kurzer Satz"}]'
        )
    try:
        text = _complete(prompt, config, max_tokens=1200)
        m = re.search(r"\[.*\]", text, re.DOTALL)
        if not m:
            return []
        fragen = _json.loads(m.group())
    except Exception as exc:
        print(f"generate_quiz Fehler: {exc}")
        return []
    sauber = []
    for f in fragen:
        optionen = f.get("optionen") or []
        richtig = f.get("richtig")
        if not f.get("frage") or len(optionen) < 2 or not isinstance(richtig, int):
            continue
        if not 0 <= richtig < len(optionen):
            continue
        sauber.append({
            "frage": str(f["frage"]),
            "optionen": [str(o) for o in optionen],
            "richtig": richtig,
            "erklaerung": str(f.get("erklaerung", "")),
        })
    return sauber[:anzahl]


def synthesize(prompt: str, config: dict) -> str:
    """Erzeugt das Lagebild über den konfigurierten Provider (anthropic | glm)."""
    return _complete(prompt, config, max_tokens=int(config.get("max_tokens", 1500)))


def korrigiere_sprache(lagebild: str, woerter: list[str], config: dict) -> str:
    """Lässt englische Einsprengsel einmal vom Modell eindeutschen.

    Nur ein gezielter Schlussredaktions-Aufruf (kein neues Lagebild): Das
    Ergebnis wird nur übernommen, wenn Struktur und Links erhalten bleiben —
    sonst bleibt der Originaltext stehen. Ohne konfigurierten Provider: no-op.
    """
    if not woerter or not _provider_configured(config):
        return lagebild
    prompt = (
        "Du bist Schlussredakteur:in bei auf-stand. Im folgenden Lagebild stehen "
        f"englische Wörter: {', '.join(woerter)}.\n"
        "Ersetze jedes davon durch einen passenden deutschen Ausdruck. Ändere sonst "
        "NICHTS: gleiche Struktur, gleiche Überschriften, gleiche Emojis, Zahlen, "
        "Links und Zeilenumbrüche. Eigennamen und Zitate bleiben, wie sie sind. "
        "Gib ausschließlich das korrigierte Lagebild aus, ohne Kommentar.\n\n"
        f"{lagebild}"
    )
    kandidat = _nachbessern(lagebild, prompt, config)
    return lagebild if kandidat is None else kandidat


def korrigiere_rechtschreibung(lagebild: str, config: dict, lang: str = "de") -> tuple[str, int]:
    """Kurzer Korrekturdurchgang für H1, Punkt-Titel und „Warum es zählt". → (md, n)

    Ein kleiner Aufruf über den schon konfigurierten Provider (nur diese paar
    Zeilen, ~300 Tokens Antwort) — kein neuer Dienst. Das Modell bekommt die
    Zeilen ohne Markdown, Quelle und Link und gibt eine JSON-Liste gleicher
    Länge zurück. Übernommen wird je Zeile nur eine kleine Korrektur ohne
    veränderte Zahlen (qualitaet.korrektur_zulaessig). Abschaltbar mit
    `rechtschreib_check: false`; ohne Provider oder bei Fehlern: no-op.
    """
    import json as _json

    from . import qualitaet

    if lang != "de" or not config.get("rechtschreib_check", True) or not _provider_configured(config):
        return lagebild, 0
    zeilen = qualitaet.korrektur_zeilen(lagebild)
    if not zeilen:
        return lagebild, 0
    texte = [text for _, _, text, _ in zeilen]
    prompt = (
        "Du bist Korrektor:in bei auf-stand. Korrigiere in jeder der folgenden Zeilen "
        "ausschließlich Rechtschreib-, Tipp- und Grammatikfehler (z. B. Kongruenz von "
        "Subjekt und Verb). Ändere NICHT Inhalt, Wortwahl, Stil, Namen oder Zahlen; "
        "fehlerfreie Zeilen bleiben exakt gleich. Österreichische Standardsprache.\n"
        "Antworte ausschließlich mit einer JSON-Liste von Strings, gleiche Länge und "
        "Reihenfolge wie die Eingabe, ohne Kommentar.\n\n"
        + _json.dumps(texte, ensure_ascii=False)
    )
    try:
        antwort = _complete(prompt, config, max_tokens=int(config.get("korrektur_max_tokens", 800)))
        m = re.search(r"\[.*\]", antwort, re.DOTALL)
        korrigiert = _json.loads(m.group(0)) if m else None
    except Exception as exc:  # best-effort: nie an der Korrektur scheitern
        print(f"Korrekturdurchgang übersprungen ({exc}).")
        return lagebild, 0
    return qualitaet.setze_korrekturen(lagebild, zeilen, korrigiert)


def repariere_struktur(lagebild: str, punkte: list[int], config: dict, lang: str = "de") -> str:
    """Neuversuch per Schlussredaktion: fehlende „Was ist neu"/„Warum es zählt" ergänzen.

    Das Modell gliedert nur den vorhandenen Text der betroffenen Punkte in beide
    Teile (keine neuen Fakten). Übernommen wird das Ergebnis nur, wenn danach
    weniger Punkte unvollständig sind und Überschriften wie Links gleich bleiben.
    Ohne konfigurierten Provider: no-op.
    """
    from . import qualitaet

    if not punkte or not _provider_configured(config):
        return lagebild
    neu, warum = ("What's new:", "Why it matters:") if lang == "en" else ("Was ist neu:", "Warum es zählt:")
    nummern = ", ".join(str(n) for n in punkte)
    prompt = (
        "Du bist Schlussredakteur:in bei auf-stand. Im folgenden Lagebild fehlt bei "
        f"Punkt {nummern} die Gliederung in **{neu}** und **{warum}**.\n"
        f"Gliedere genau diese Punkte in beide Teile: **{neu}** = die Änderung, "
        f"**{warum}** = die konkrete Folge. Verwende ausschließlich Inhalt, der im "
        "Punkt schon steht — keine neuen Fakten, Zahlen oder Namen. Quelle und Link "
        "bleiben am Ende. Ändere sonst NICHTS am Lagebild. Gib ausschließlich das "
        f"vollständige Lagebild aus, ohne Kommentar.\n\n{lagebild}"
    )
    kandidat = _nachbessern(lagebild, prompt, config)
    if kandidat is None:
        return lagebild
    if len(qualitaet.fehlende_struktur(kandidat, lang)) >= len(punkte):
        print("Struktur-Reparatur verworfen: keine Verbesserung — Original bleibt.")
        return lagebild
    return kandidat


def _nachbessern(lagebild: str, prompt: str, config: dict) -> str | None:
    """Ein Schlussredaktions-Aufruf; None, wenn er scheitert oder Struktur/Links bricht."""
    try:
        neu = _complete(prompt, config, max_tokens=int(config.get("max_tokens", 1500)))
    except Exception as exc:  # best-effort: Lagebild nie an der Nachbesserung scheitern lassen
        print(f"Nachbesserung fehlgeschlagen ({exc}) — Original bleibt.")
        return None
    links = lambda t: re.findall(r"\]\(([^)]+)\)", t)  # noqa: E731
    koepfe = lambda t: len(re.findall(r"(?m)^## ", t))  # noqa: E731
    if not neu.strip() or koepfe(neu) != koepfe(lagebild) or links(neu) != links(lagebild):
        print("Nachbesserung verworfen: Überschriften oder Links verändert — Original bleibt.")
        return None
    return neu.strip() + ("\n" if lagebild.endswith("\n") else "")


# ---------------------------------------------------------------------------
# Provider-Abstraktion: anthropic (Claude, Default) oder glm (OpenRouter,
# OpenAI-kompatibel via httpx — kein zusätzliches SDK, CLAUDE.md-Konvention).
# ---------------------------------------------------------------------------

class _TransientError(Exception):
    """API-Fehler, bei dem sich ein Wiederholungsversuch lohnt (Rate-Limit/Überlast)."""


_RETRY_STATUS = {408, 429, 500, 502, 503, 529}


def _provider_configured(config: dict) -> bool:
    if config.get("provider", "anthropic") == "glm":
        return bool(os.environ.get("ZAI_API_KEY"))
    return bool(os.environ.get("ANTHROPIC_API_KEY"))


def _complete(prompt: str, config: dict, max_tokens: int, anthropic_model: str | None = None) -> str:
    """Ein Prompt → Text. Transiente Fehler werden bis zu 2× mit Backoff wiederholt."""
    import time

    if config.get("provider", "anthropic") == "glm":
        call = lambda: _complete_glm(prompt, config, max_tokens)  # noqa: E731
    else:
        model = anthropic_model or config.get("model", "claude-sonnet-4-6")
        call = lambda: _complete_anthropic(prompt, model, max_tokens)  # noqa: E731

    for attempt in range(3):
        try:
            return call()
        except _TransientError as exc:
            if attempt == 2:
                raise RuntimeError(f"Synthese nach 3 Versuchen fehlgeschlagen: {exc}") from exc
            wait = 2 ** (attempt + 1)
            print(f"Synthese-Fehler (transient): {exc} — neuer Versuch in {wait}s.")
            time.sleep(wait)
    raise AssertionError("unreachable")


def _complete_anthropic(prompt: str, model: str, max_tokens: int) -> str:
    import anthropic

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        raise SystemExit(
            "ANTHROPIC_API_KEY fehlt. .env anlegen (siehe .env.example) "
            "oder mit --dry-run ohne API testen."
        )
    client = anthropic.Anthropic(api_key=api_key)
    try:
        response = client.messages.create(
            model=model,
            max_tokens=max_tokens,
            messages=[{"role": "user", "content": prompt}],
        )
    except anthropic.APIConnectionError as exc:
        raise _TransientError(str(exc)) from exc
    except anthropic.APIStatusError as exc:
        if exc.status_code in _RETRY_STATUS:
            raise _TransientError(f"HTTP {exc.status_code}") from exc
        raise
    return "".join(block.text for block in response.content if block.type == "text").strip()


def _complete_glm(prompt: str, config: dict, max_tokens: int) -> str:
    import httpx

    api_key = os.environ.get("ZAI_API_KEY")
    if not api_key:
        raise SystemExit(
            "ZAI_API_KEY fehlt (provider: glm in config.yaml). .env anlegen "
            "(siehe .env.example) oder mit --dry-run ohne API testen."
        )
    glm_cfg = config.get("glm", {})
    base_url = glm_cfg.get("base_url", "https://openrouter.ai/api/v1").rstrip("/")
    try:
        resp = httpx.post(
            f"{base_url}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": glm_cfg.get("model", "z-ai/glm-5.2"),
                "max_tokens": max_tokens,
                # GLM ist ein Reasoning-Modell und denkt per Default. OpenRouter
                # zählt die Reasoning-Tokens gegen max_tokens — bei langem Denken
                # ist das Budget aufgebraucht, bevor Inhalt kommt (finish_reason=
                # length, content leer). Fürs Lagebild reicht die direkte Antwort.
                "reasoning": {"enabled": False},
                "messages": [{"role": "user", "content": prompt}],
            },
            timeout=180,
        )
    except httpx.HTTPError as exc:
        raise _TransientError(str(exc)) from exc
    if resp.status_code in _RETRY_STATUS:
        raise _TransientError(f"HTTP {resp.status_code}: {resp.text[:200]}")
    if resp.status_code != 200:
        raise RuntimeError(f"GLM-Fehler (HTTP {resp.status_code}): {resp.text[:300]}")
    data = resp.json()
    content = (data.get("choices") or [{}])[0].get("message", {}).get("content", "")
    if not content or not content.strip():
        # Passiert v. a., wenn ein Upstream-Provider das reasoning-Flag ignoriert
        # und das Denken das Token-Budget frisst — nicht deterministisch, ein
        # neuer Versuch (ggf. anderer Provider) hat gute Chancen.
        raise _TransientError(f"GLM-Antwort ohne Inhalt: {str(data)[:300]}")
    return content.strip()
