"""Test the countdown and expiration screen via the Vite fixture."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM_EXECUTABLE") or None, args=["--no-sandbox"])
    page = b.new_page(viewport={"width":320,"height":720})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    root = os.getenv("LOBBY_TEST_URL", "http://127.0.0.1:8813/raju-rani/royal/tests/lobby-preview.html")
    for lang in ("en", "te"):
        page.goto(root + "?lang=" + lang)
        assert page.locator(".lobby-clock time").inner_text() == "05:00"
        page.locator("#last-minute").click()
        assert page.locator(".lobby-clock.urgent time").inner_text() == "00:59"
        page.locator("#expire").click()
        page.locator(".expired-hero").wait_for()
        assert page.locator(".expired-time").inner_text() == "00:00"
        for width in (320, 360, 412, 768):
            page.set_viewport_size({"width":width,"height":720})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), (lang,width)
            assert page.evaluate("Array.from(document.querySelectorAll('.expired-screen,.expired-hero,.expired-actions,.expired-actions button')).every(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1})"), (lang,width)
        page.set_viewport_size({"width":360,"height":720})
        if lang == "en":
            page.screenshot(path="/tmp/rrm-expired-screen.png")
        page.locator(".expired-actions button").first.click()
        assert page.locator(".lobby-clock time").inner_text() == "05:00"
    assert not errors, errors
    b.close()
print("PASS 5:00 countdown, final-minute warning, expiration, create again; EN/TE at 320–768px")
