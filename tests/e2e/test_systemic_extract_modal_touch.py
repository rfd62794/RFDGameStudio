# Copyright (c) 2026 Robert Floyd Dugger (RFD IT Services)
"""test_systemic_extract_modal_touch.py: Systemic Extract's touch controls must not act through its modals.

Builds examples/systemic-extract, serves the build on a free local port and, at 390x844 (phone) and
820x1180 (tablet) with touch:

- with no modal open, a tap on the kit's CHARGE button uses a disruptor charge (the controls work);
- with the "Controls & GDD Rules" modal open, document.elementFromPoint at the centre of the move pad and of
  the CHARGE button lands inside the modal, and a touch tap on CHARGE leaves the DISRUPTOR count unchanged;
- after the modal closes, the controls are back and CHARGE works again.

Marked `slow` and `e2e`. Needs npm and Playwright's Chromium.
"""

from __future__ import annotations

import functools
import http.server
import shutil
import subprocess
import threading
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
EXAMPLE = REPO_ROOT / "examples" / "systemic-extract"
DIST = EXAMPLE / "dist"
BASE = "/arcade/systemic_extract/"

VIEWPORTS = {"phone": (390, 844), "tablet": (820, 1180)}

pytestmark = [pytest.mark.slow, pytest.mark.e2e]


class _Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.startswith(BASE):
            rel = clean[len(BASE):] or "index.html"
            target = DIST / rel
            if not target.exists():
                target = DIST / "index.html"
            return str(target)
        return str(DIST / "index.html")


@pytest.fixture(scope="module")
def app_url():
    npm = shutil.which("npm")
    assert npm is not None, "npm is not on PATH; cannot build Systemic Extract"
    if not (EXAMPLE / "node_modules").exists():
        subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=str(EXAMPLE), check=True, capture_output=True)
    subprocess.run([npm, "run", "build"], cwd=str(EXAMPLE), check=True, capture_output=True)
    assert (DIST / "index.html").exists(), "vite build did not write examples/systemic-extract/dist/index.html"
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}{BASE}"
    finally:
        server.shutdown()
        server.server_close()


DISRUPTOR = """() => { const b = [...document.querySelectorAll('button')].find(b => /DISRUPTOR/.test(b.innerText));
  return b ? b.innerText.replace(/\\s+/g, ' ') : null; }"""

TOP = """(sel) => { const el = document.querySelector(sel); if (!el) return null;
  const r = el.getBoundingClientRect();
  const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const m = e && e.closest('[data-sx-modal]');
  return m ? m.getAttribute('data-sx-modal') : (e ? e.className.toString() : null); }"""

CHARGE_CENTRE = """() => { const r = document.querySelector('.mk-action[data-action=charge]').getBoundingClientRect();
  return {x: r.x + r.width / 2, y: r.y + r.height / 2}; }"""

HELP_OPEN = "() => /TACTICAL RULES/.test(document.body.innerText)"


@pytest.mark.parametrize("device", sorted(VIEWPORTS))
def test_charge_does_nothing_while_help_modal_is_open(app_url, device):
    w, h = VIEWPORTS[device]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True)
            page = ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(app_url)
            page.wait_for_selector(".mk-action[data-action=charge]", timeout=15000)
            page.wait_for_timeout(1500)
            centre = page.evaluate(CHARGE_CENTRE)

            # controls work with no modal
            d0 = page.evaluate(DISRUPTOR)
            page.touchscreen.tap(centre["x"], centre["y"])
            page.wait_for_timeout(700)
            d1 = page.evaluate(DISRUPTOR)
            assert d0 != d1, f"{device}: CHARGE did not use a disruptor with no modal open ({d0!r})"

            # open "Controls & GDD Rules"
            page.evaluate("() => [...document.querySelectorAll('button')].find(b => /Controls & GDD/.test(b.title || '')).click()")
            page.wait_for_timeout(700)
            assert page.evaluate(HELP_OPEN), f"{device}: help modal did not open"
            assert page.evaluate(TOP, ".mk-pad") == "help", f"{device}: move pad is on top of the help modal"
            assert page.evaluate(TOP, ".mk-action[data-action=charge]") == "help", f"{device}: CHARGE is on top of the help modal"

            before = page.evaluate(DISRUPTOR)
            page.touchscreen.tap(centre["x"], centre["y"])
            page.wait_for_timeout(700)
            after = page.evaluate(DISRUPTOR)
            assert before == after, f"{device}: tap on CHARGE through the help modal changed {before!r} -> {after!r}"

            # close: controls come back
            page.evaluate("() => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'CLOSE')?.click()")
            page.wait_for_timeout(700)
            assert not page.evaluate(HELP_OPEN), f"{device}: help modal did not close"
            assert page.evaluate(TOP, ".mk-action[data-action=charge]") != "help"
            c0 = page.evaluate(DISRUPTOR)
            page.touchscreen.tap(centre["x"], centre["y"])
            page.wait_for_timeout(700)
            assert page.evaluate(DISRUPTOR) != c0, f"{device}: CHARGE did not work again after closing the modal"
            assert not errors, f"{device}: page errors {errors}"
        finally:
            browser.close()
