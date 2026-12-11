"""test_a2ui_canvas_parity.py — L3 parity tests for the A2UI pilot (plan section 8.9).

The demo's Settings screen (ts/src/standalone/a2ui_demo/ui/settings.json: Shoal's Settings panel
plus Controls and Reduced motion, so every input kind is covered) is drawn once by the DOM
renderer and once by the canvas adapter, each alone in a headless Chromium page of the same
size, from the built demo (npm run build:a2ui_demo -> ts/dist-a2ui_demo):

    ?solo=dom&device=<d>&open=1      DOM renderer, Settings open
    ?solo=canvas&device=<d>&open=1   canvas adapter, publishes window.__a2uiCanvasRects

test_a2ui_canvas_parity_layout: every component's DOM box (by data-a2ui-id, measured with the
demo's own domRects) against the canvas adapter's layout rect, within 2px or 2% of the DOM
size, at 390x844 (phone), 820x1180 (tablet) and 1280x800 (desktop), Modal open and closed.

test_a2ui_canvas_parity_actions: the same clicks and keys at the same page coordinates (taken
from the DOM page) give the same data model and the same actions from both renderers.

Marked `slow` and `e2e`. Needs Playwright's Chromium (`uv run playwright install chromium`);
skipped, with that reason, when no Chromium executable is installed.
"""

from __future__ import annotations

import functools
import http.server
import json
import shutil
import subprocess
import threading
from pathlib import Path

import pytest
from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import Page, sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
TS_DIR = REPO_ROOT / "ts"
DIST_DIR = TS_DIR / "dist-a2ui_demo"

# Same viewports and device classes as the demo's DEMO_FRAMES.
VIEWPORTS = {
    "phone": (390, 844),
    "tablet": (820, 1180),
    "desktop": (1280, 800),
}
TOLERANCE_PX = 2.0
TOLERANCE_PCT = 0.02

# Worst layout delta per case, reported at the end of the run (pytest -s shows it).
WORST: dict[str, float] = {}


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


@pytest.fixture(scope="module")
def demo_url():
    """Build the demo and serve ts/dist-a2ui_demo on a free local port."""
    npm = shutil.which("npm")
    if npm is None:
        pytest.skip("npm is not on PATH; cannot build the A2UI demo")
    subprocess.run(
        [npm, "run", "build:a2ui_demo"],
        cwd=str(TS_DIR),
        check=True,
        capture_output=True,
    )
    assert (DIST_DIR / "index.html").exists(), (
        "build:a2ui_demo did not write ts/dist-a2ui_demo/index.html"
    )
    handler = functools.partial(_QuietHandler, directory=str(DIST_DIR))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_address[1]}/index.html"
    finally:
        server.shutdown()
        server.server_close()


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        try:
            b = p.chromium.launch()
        except PlaywrightError as exc:
            if "Executable doesn't exist" in str(exc):
                pytest.skip(
                    "Playwright's Chromium is not installed: run `uv run playwright install chromium`"
                )
            raise
        try:
            yield b
        finally:
            b.close()


def _open(browser, url: str, w: int, h: int) -> Page:
    page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
    errors: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(url, wait_until="load", timeout=30000)
    page.wait_for_function(
        "() => window.__a2uiDemo && window.__a2uiParity", timeout=15000
    )
    _settle(page)
    assert not errors, f"page errors on {url}: {errors}"
    return page


def _settle(page: Page) -> None:
    """Fonts loaded (or failed), the canvas adapter's re-measure done, a few frames painted."""
    page.evaluate(
        """async () => {
            await document.fonts.ready;
            for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
            await new Promise((r) => setTimeout(r, 150));
        }"""
    )


def _url(base: str, solo: str, device: str, open_: bool) -> str:
    return f"{base}?solo={solo}&device={device}" + ("&open=1" if open_ else "")


def _within(d: float, size: float) -> bool:
    return abs(d) <= max(TOLERANCE_PX, TOLERANCE_PCT * abs(size))


def _compare(dom: dict, canvas: dict) -> list[dict]:
    rows = []
    for cid in sorted(set(dom) | set(canvas)):
        a, b = dom.get(cid), canvas.get(cid)
        if a is None or b is None:
            rows.append(
                {"id": cid, "dom": a, "canvas": b, "worst": float("inf"), "ok": False}
            )
            continue
        dx, dy, dw, dh = (
            b["x"] - a["x"],
            b["y"] - a["y"],
            b["w"] - a["w"],
            b["h"] - a["h"],
        )
        ok = (
            _within(dx, a["w"])
            and _within(dy, a["h"])
            and _within(dw, a["w"])
            and _within(dh, a["h"])
        )
        rows.append(
            {
                "id": cid,
                "dom": a,
                "canvas": b,
                "worst": max(map(abs, (dx, dy, dw, dh))),
                "ok": ok,
            }
        )
    return rows


def _fmt(r: dict | None) -> str:
    return (
        "missing"
        if r is None
        else f"{r['x']:.1f},{r['y']:.1f} {r['w']:.1f}x{r['h']:.1f}"
    )


@pytest.mark.slow
@pytest.mark.e2e
@pytest.mark.parametrize("open_", [True, False], ids=["modal-open", "modal-closed"])
@pytest.mark.parametrize("device", list(VIEWPORTS))
def test_a2ui_canvas_parity_layout(
    browser, demo_url: str, device: str, open_: bool
) -> None:
    w, h = VIEWPORTS[device]
    dom_page = _open(browser, _url(demo_url, "dom", device, open_), w, h)
    canvas_page = _open(browser, _url(demo_url, "canvas", device, open_), w, h)
    try:
        dom_rects = dom_page.evaluate("() => window.__a2uiParity.domRects(document)")
        canvas_rects = canvas_page.evaluate("() => window.__a2uiCanvasRects ?? {}")
        assert dom_rects, "the DOM page reported no components"
        if open_:
            assert {"sound", "volume", "controls", "reducedMotion", "close"} <= set(
                dom_rects
            )
        rows = _compare(dom_rects, canvas_rects)
        worst = max(r["worst"] for r in rows)
        WORST[f"{device} {w}x{h} {'open' if open_ else 'closed'}"] = worst
        table = "\n".join(
            f"{'ok  ' if r['ok'] else 'FAIL'} {r['id']:<18} dom {_fmt(r['dom']):<28} canvas {_fmt(r['canvas']):<28} worst {r['worst']:.2f}px"
            for r in rows
        )
        print(
            f"\nA2UI layout parity {device} {w}x{h} ({'open' if open_ else 'closed'}): worst delta {worst:.2f}px\n{table}"
        )
        failing = [r["id"] for r in rows if not r["ok"]]
        assert not failing, (
            f"{device} {w}x{h}: boxes off by more than 2px/2%: {failing}\n{table}"
        )
    finally:
        dom_page.close()
        canvas_page.close()


def _state(page: Page) -> dict:
    return page.evaluate(
        """() => ({
            data: window.__a2uiDemo.core.snapshot(),
            actions: window.__a2uiDemo.actions.map((a) => [a.name, a.sourceComponentId, a.context]),
        })"""
    )


def _centre(r: dict) -> tuple[float, float]:
    return r["x"] + r["w"] / 2, r["y"] + r["h"] / 2


@pytest.mark.slow
@pytest.mark.e2e
@pytest.mark.parametrize("device", list(VIEWPORTS))
def test_a2ui_canvas_parity_actions(browser, demo_url: str, device: str) -> None:
    w, h = VIEWPORTS[device]
    dom_page = _open(browser, _url(demo_url, "dom", device, False), w, h)
    canvas_page = _open(browser, _url(demo_url, "canvas", device, False), w, h)
    pages = {"dom": dom_page, "canvas": canvas_page}

    def dom_rect(selector_js: str) -> dict:
        return dom_page.evaluate(
            f"""() => {{ const el = {selector_js}; const r = el.getBoundingClientRect();
                return {{ x: r.left, y: r.top, w: r.width, h: r.height }}; }}"""
        )

    def by_id(cid: str) -> str:
        return f"document.querySelector('.a2ui-root [data-a2ui-id=\"{cid}\"]')"

    def click_at(x: float, y: float) -> None:
        for p in pages.values():
            p.mouse.click(x, y)

    def click_id(cid: str) -> None:
        click_at(*_centre(dom_rect(by_id(cid))))

    def slider_to(value: float) -> None:
        r = dom_rect(f"{by_id('volume')}.querySelector('input[type=range]')")
        thumb = float(
            dom_page.evaluate(
                "() => parseFloat(getComputedStyle(document.querySelector('.a2ui-root')).getPropertyValue('--a2ui-control-thumb'))"
            )
        )
        x = r["x"] + thumb / 2 + (r["w"] - thumb) * value / 100
        click_at(x, r["y"] + r["h"] / 2)

    def chip(value: str) -> None:
        r = dom_rect(
            f"{by_id('controls')}.querySelector('input[value=\"{value}\"]').closest('label')"
        )
        click_at(*_centre(r))

    def escape() -> None:
        for p in pages.values():
            p.keyboard.press("Escape")

    steps = [
        ("open", lambda: click_id("openSettings")),
        ("toggle sound", lambda: click_id("sound")),
        ("volume 25", lambda: slider_to(25)),
        ("controls touch", lambda: chip("touch")),
        ("controls mouse", lambda: chip("mouse")),
        ("toggle reduced motion", lambda: click_id("reducedMotion")),
        ("close button", lambda: click_id("close")),
        ("reopen", lambda: click_id("openSettings")),
        ("toggle sound again", lambda: click_id("sound")),
        ("escape", escape),
        ("reopen again", lambda: click_id("openSettings")),
        ("backdrop", lambda: click_at(4, 4)),
    ]
    try:
        assert _state(canvas_page) == _state(dom_page)
        for name, step in steps:
            step()
            for p in pages.values():
                _settle(p)
            dom_state, canvas_state = _state(dom_page), _state(canvas_page)
            print(f"\n{device} after {name}: {json.dumps(dom_state['data'])}")
            assert canvas_state["data"] == dom_state["data"], (
                f"{device}: data model differs after '{name}'"
            )
            assert canvas_state["actions"] == dom_state["actions"], (
                f"{device}: actions differ after '{name}'"
            )
        final = _state(dom_page)
        assert final["data"]["settings"]["sound"] is True
        assert final["data"]["settings"]["controls"] == ["mouse"]
        assert final["data"]["settings"]["reducedMotion"] is True
        assert [a[0] for a in final["actions"]] == [
            "open",
            "close",
            "open",
            "close",
            "open",
            "close",
        ]
    finally:
        dom_page.close()
        canvas_page.close()


def teardown_module(module) -> None:
    if WORST:
        print("\nA2UI layout parity, worst delta per case:")
        for case, worst in WORST.items():
            print(f"  {case}: {worst:.2f}px")
