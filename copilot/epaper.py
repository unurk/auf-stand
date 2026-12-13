"""Verweis auf Today's Paper für die separate NYT-Ausgabe."""
from __future__ import annotations

from . import i18n

_DEFAULT_URL = "https://www.nytimes.com/section/todayspaper"


def get_epaper_url(config: dict | None = None) -> str:
    if config and config.get("epaper_url"):
        return str(config["epaper_url"])
    return _DEFAULT_URL


def epaper_section(url: str, lang: str = "de") -> str:
    """Gibt den Markdown-Block für den E-Paper-Link zurück."""
    if lang != "en":
        return ""
    label = i18n.t(lang, "epaper_label")
    link_text = i18n.t(lang, "epaper_link_text")
    return f"\n---\n\n📰 **{label}** · [{link_text}]({url})"
