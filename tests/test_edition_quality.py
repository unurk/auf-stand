"""Regression cases for selection, public summaries, offline behaviour and player continuity."""
from datetime import date
from pathlib import Path
import shutil
import subprocess

import pytest

from copilot import international, prepare_archive, webview


def test_public_summary():
    day = date(2026, 12, 12)
    text = "Ab Montag verkehren die Züge wieder im Viertelstundentakt."
    xml = f"""<rss><channel><item><title>Neue Verbindungen</title>
    <link>https://wien.orf.at/stories/123/</link>
    <description>&lt;b&gt;{text}&lt;/b&gt; Zweiter Satz.</description>
    <pubDate>Sat, 12 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>"""
    rows = international.parse_feed("ORF Wien", xml.encode(), day)
    assert international.shortlist(rows, day)[0]["fact"] == text
    assert "fact" not in international._row("Reuters", "https://news.google.com/rss/articles/ABC",
                                             "New connections", day, day, text)


def test_archive_export(tmp_path):
    p = tmp_path / "edition.html"
    p.write_text('<script>window.__ZAEHLER__={"base":"https://example.org"};</script><p>News</p>')
    prepare_archive.clean(tmp_path)
    assert p.read_text() == "<p>News</p>"
    assert "const LEGACY = ['nyt-briefing-v1']" in webview._NYT_SERVICE_WORKER


@pytest.mark.skipif(not shutil.which("node"), reason="Node fehlt")
def test_reader_and_offline():
    subprocess.run(["node", "tests/edition_quality.cjs"],
                   cwd=Path(__file__).resolve().parents[1], check=True)
