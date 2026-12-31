from copilot import prepare_archive, webview


def test_auslieferung_ist_keine_leseserie(tmp_path):
    for n in (32, 31):
        html = f'<div class="done">Du bist informiert — {n}. Tag in Folge — Lesezeit ca. 75 Sekunden.</div>'
        path = tmp_path / f"{n}.html"
        path.write_text(html)
        prepare_archive.clean(tmp_path)
        assert "Du bist informiert — Lesezeit" in path.read_text()
        assert "Tag in Folge" not in webview._enhance_content(html)
    assert prepare_archive.remove_streak("You&#x27;re informed — day 31 in a row") == "You&#x27;re informed"
    news = "Die Börse steigt den 31. Tag in Folge"
    assert prepare_archive.remove_streak(news) == news
