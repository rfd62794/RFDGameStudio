"""Screenshot the shape kit contact sheets and measure baked PNG sizes.

Usage (any Python with Playwright and its Chromium):
    python ts/tools/shape_kit_bake.py <build dir> <png dir> [sheet name ...]

<build dir> is what ts/tools/shape-kit-showcase.ts wrote: sheets/*.html and,
optionally, bake.json (a list of {key, width, height, svg}). PNG sheets go to
<png dir>; measured byte sizes and draw times go to <build dir>/bytes.json.
Naming sheets limits the run to those sheets and skips the byte measurement.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

# Report any text that leaves the SVG component that owns it.
OVERFLOW_JS = """
() => {
  const out = [];
  for (const text of document.querySelectorAll('svg[data-component] text')) {
    const owner = text.closest('svg[data-component]');
    const a = text.getBoundingClientRect();
    const b = owner.getBoundingClientRect();
    if (a.left < b.left - 1 || a.right > b.right + 1 || a.top < b.top - 2 || a.bottom > b.bottom + 2) {
      out.push(owner.dataset.component + ': ' + text.textContent);
    }
  }
  return out;
}
"""


def sheets(page, build: Path, out: Path, only: list[str]) -> None:
    for html in sorted((build / "sheets").glob("*.html")):
        if only and html.stem not in only:
            continue
        page.set_viewport_size({"width": 1320, "height": 600})
        page.goto(html.resolve().as_uri(), wait_until="networkidle")
        width = int(page.evaluate("() => document.body.dataset.width || 1320"))
        page.set_viewport_size({"width": width, "height": 600})
        page.evaluate("() => document.fonts.ready")
        target = out / f"{html.stem}.png"
        page.screenshot(path=str(target), full_page=True)
        overflow = page.evaluate(OVERFLOW_JS)
        note = f"  TEXT OVERFLOW {len(overflow)}: {overflow[:10]}" if overflow else ""
        print(f"sheet {target.name}{note}")


def bake(page, build: Path) -> None:
    jobs_file = build / "bake.json"
    if not jobs_file.exists():
        return
    jobs = json.loads(jobs_file.read_text(encoding="utf-8"))
    page.goto("about:blank")
    page.set_viewport_size({"width": 700, "height": 700})
    page.set_content(
        "<body style='margin:0;background:transparent'>"
        "<div id='stage' style='display:inline-block;line-height:0'></div></body>"
    )
    result = {}
    for job in jobs:
        started = time.perf_counter()
        page.evaluate(
            "async svg => { document.getElementById('stage').innerHTML = svg;"
            " await new Promise(r => requestAnimationFrame(() => r())); }",
            job["svg"],
        )
        drawn = time.perf_counter()
        png = page.screenshot(
            omit_background=True,
            clip={"x": 0, "y": 0, "width": job["width"], "height": job["height"]},
        )
        result[job["key"]] = {"png": len(png), "ms": round((drawn - started) * 1000, 1)}
    (build / "bytes.json").write_text(json.dumps(result), encoding="utf-8")
    print(f"baked {len(result)} images")


def main(argv: list[str]) -> int:
    if len(argv) < 3:
        print(__doc__)
        return 2
    build, out = Path(argv[1]), Path(argv[2])
    only = argv[3:]
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        sheets(page, build, out, only)
        if not only:
            bake(page, build)
        browser.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
