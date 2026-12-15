"""Render the top of each PDF's first page in notes/ to a card thumbnail in media/notes/.

Usage: python3 generate_pdf_thumbs.py [--force]   (requires poppler's pdftoppm and Pillow)
"""

import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent
NOTES_DIR, OUT_DIR = ROOT / "notes", ROOT / "media" / "notes"
WIDTH, HEIGHT = 1200, 901  # same aspect as the other card thumbnails


def render_thumb(pdf, out):
    with tempfile.TemporaryDirectory() as tmp:
        prefix = Path(tmp) / "page"
        subprocess.run(
            [
                "pdftoppm",
                "-f",
                "1",
                "-l",
                "1",
                "-singlefile",
                "-png",
                "-scale-to-x",
                str(WIDTH),
                "-scale-to-y",
                "-1",
                str(pdf),
                str(prefix),
            ],
            check=True,
        )
        page = Image.open(prefix.with_suffix(".png")).convert("RGB")
    page.crop((0, 0, WIDTH, min(HEIGHT, page.height))).save(
        out, "WEBP", quality=90, method=6
    )


def main():
    force = "--force" in sys.argv
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for pdf in sorted(NOTES_DIR.glob("*.pdf")):
        out = OUT_DIR / f"{pdf.stem}.webp"
        if force or not out.exists() or out.stat().st_mtime < pdf.stat().st_mtime:
            render_thumb(pdf, out)
            print(f"{pdf.name} -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
