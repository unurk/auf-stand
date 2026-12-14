"""Einmalige Nachkontrolle von #56 und #59 vor dem Messungs-Diff."""
import subprocess
from pathlib import Path


def test_morgen_14_dezember():
    assert Path("site/archiv/2026-12-14-morgen.html").is_file()
    result = subprocess.run(
        ["python", "-m", "copilot.main", "pruefen", "--datum", "2026-12-14", "--ausgabe", "morgen"],
        check=True, capture_output=True, text=True,
    )
    assert "Qualitätscheck morgen 2026-12-14: keine Befunde." in result.stdout, result.stdout
