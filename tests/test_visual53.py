from pathlib import Path
import shutil, subprocess, pytest
ASSETS=Path(__file__).parent.parent/"copilot"


def test_check_mobile_design(tmp_path):
    """Review a fresh, public issue on a narrow phone while developing the theme."""
    import base64
    import warnings
    from PIL import Image
    browser = shutil.which("google-chrome")
    if not browser:
        pytest.skip("Chrome fehlt")
    page = (ASSETS.parent/"site/index.html").resolve()
    for i, suffix in enumerate(["", "#quellen", "#heute", "#welt"]):
        dest = tmp_path / f"view{i}.png"
        subprocess.run([browser, "--headless", "--no-sandbox", "--disable-background-networking",
                        f"--user-data-dir={tmp_path / str(i)}", "--force-dark-mode" if i>1 else "--disable-extensions", "--window-size=390,844",
                        "--hide-scrollbars", f"--screenshot={dest}", page.as_uri()+suffix],
                       check=True, capture_output=True, timeout=30)
        frame = Image.open(dest)
        frame.save(dest.with_suffix(".webp"), quality=72)
        encoded = base64.b64encode(dest.with_suffix(".webp").read_bytes()).decode()
        warnings.warn(f"Design view {i}\n"+"\n".join(f"VIEW{i}_{k}: "+encoded[k:k+1500]
                                                    for k in range(0,len(encoded),1500)))
