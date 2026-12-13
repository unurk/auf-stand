"""Remove legacy counter settings from existing German archive exports before publishing."""
from pathlib import Path
import re


def clean(folder):
    for path in folder.glob("*.html"):
        html = path.read_text(encoding="utf-8")
        updated = re.sub(r"<script>window\.__ZAEHLER__=.*?</script>", "", html, flags=re.S)
        if updated != html:
            path.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    clean(Path("site/archiv"))
