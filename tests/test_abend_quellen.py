from types import SimpleNamespace

from copilot import main, titelcheck


def test_tag_mit_monat_streichen_oder_erhalten():
    titel = "Neues Mietrecht und Pensionsreform zum 1. Jänner"
    assert titelcheck.streiche_zahlen(titel, set()) == "Neues Mietrecht und Pensionsreform"
    assert titelcheck.streiche_zahlen(titel, {"1"}) == titel


def test_quellenloser_punkt_und_sein_highlight_entfallen():
    a = SimpleNamespace(link="https://www.diepresse.com/41588747")
    md = f"""# Autoverbot
**Heute wichtig:**
Autoverbot
Neues Mietrecht
---
## 1️⃣ Autoverbot
[→ Artikel]({a.link})
## 2️⃣ Neues Mietrecht
**Was ist neu:** Nicht belegt.
---
"""
    out = main._nur_mit_quelle(md, [a])
    assert "Mietrecht" not in out and a.link in out
    assert main._nur_mit_quelle(md, []) == ""
    out = main._nur_mit_quelle(md.replace(f"[→ Artikel]({a.link})", "").replace(
        "Nicht belegt.", f"Mit Beleg. [→ Artikel]({a.link})"), [a])
    assert out.startswith("# Neues Mietrecht") and "## 1️⃣ Neues Mietrecht" in out
    assert "Autoverbot" not in out
