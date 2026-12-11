"""Regressionsschutz für die gemeinsame Karten-Vorlage beider Ausgaben."""

import pytest

from copilot.webview import _render_nyt_page, _render_page


@pytest.mark.parametrize("render", [_render_page, _render_nyt_page])
def test_story_toggle_accessibility(render):
    # Die alte Version versteckte Links nur optisch (max-height und opacity).
    content = (
        '<h2>Meldung</h2><p><a href="#quelle">Quelle</a></p><hr>'
        '<h2 class="pruef-head">Geprüft</h2><p>Weitere Themen</p>'
    )
    page = render("Test", content, "lagebild")
    assert "toggle=document.createElement('button')" in page
    assert "toggle.setAttribute('aria-controls',body.id)" in page
    assert "toggle.setAttribute('aria-expanded',String(open))" in page
    assert "body.hidden=!open" in page
    assert "setOpen(!zu)" in page
    assert "setOpen(body.hidden)" in page
    assert "max-height: 2000px" not in page
