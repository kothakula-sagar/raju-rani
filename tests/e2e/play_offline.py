"""Plays full games of the built app in headless Chrome at phone size and saves screenshots."""
import sys, time, json
from playwright.sync_api import sync_playwright

URL = "http://localhost:4173/raju-rani/royal/"
OUT = "/home/claude/tests/shots"
import os; os.makedirs(OUT, exist_ok=True)

errors = []

def shot(page, name):
    page.screenshot(path=f"{OUT}/{name}.png")

def has(page, text):
    return page.get_by_text(text, exact=False).first.is_visible() if page.get_by_text(text, exact=False).count() else False

def onboard(page):
    page.goto(URL)
    page.wait_for_timeout(600)
    shot(page, "01-splash")
    page.get_by_role("button", name="Continue").click()  # skip splash
    page.wait_for_timeout(900)
    shot(page, "02-welcome")
    page.get_by_role("button", name="Get Started").click()
    page.fill("#pname", "Sagar")
    page.get_by_role("button", name="3").click()
    shot(page, "03-profile")
    page.get_by_role("button", name="Enter the Kingdom").click()
    page.wait_for_timeout(500)
    shot(page, "04-home")

def play_vs_computer(page, players, rounds, timer, tag, shots=False, let_timeout_round=None):
    page.get_by_role("button", name="Play with Computer").click()
    page.get_by_role("group", name="Players").get_by_role("button", name=str(players)).click()
    page.get_by_role("group", name="Rounds").get_by_role("button", name=str(rounds), exact=True).click()
    page.get_by_role("group", name="Guessing timer").get_by_role("button", name=f"{timer} s").click()
    page.get_by_role("group", name="Bot difficulty").get_by_role("button", name="Hard").click()
    if shots: shot(page, f"{tag}-setup")
    page.get_by_role("button", name="Start Game").click()
    seen = set(); deadline = time.time() + 60 * rounds
    rounds_done = 0
    while time.time() < deadline:
        page.wait_for_timeout(250)
        if page.get_by_text("Final Result").count():
            page.wait_for_timeout(800)
            shot(page, f"{tag}-winner")
            return page.locator("table.score").inner_text()
        cards = page.locator("button.card:not([disabled])")
        if page.get_by_text("Pick a card").count() and cards.count():
            if shots and "pick" not in seen: seen.add("pick"); shot(page, f"{tag}-pick")
            cards.first.click(); continue
        if page.get_by_role("button", name="OK").count():
            if shots and "reveal" not in seen: seen.add("reveal"); shot(page, f"{tag}-reveal")
            page.get_by_role("button", name="OK").click(); continue
        if page.get_by_text("Royal Announcement").count():
            if shots and "announce" not in seen: page.wait_for_timeout(700); seen.add("announce"); shot(page, f"{tag}-announce")
            continue
        radios = page.get_by_role("radio")
        if radios.count():
            if let_timeout_round is not None and rounds_done + 1 == let_timeout_round:
                continue  # let the timer run out
            if shots and "guess" not in seen: seen.add("guess"); shot(page, f"{tag}-guess-empty")
            radios.first.click()
            if shots and "guess2" not in seen: seen.add("guess2"); shot(page, f"{tag}-guess-selected")
            page.get_by_role("button", name="Confirm Guess").click(); continue
        if page.locator(".result-flash").count():
            if shots and "outcome" not in seen: page.wait_for_timeout(1200); seen.add("outcome"); shot(page, f"{tag}-outcome")
            continue
        if page.get_by_text("Round Result").count():
            rounds_done = len(page.get_by_text("Round Result").all()) and rounds_done
            if shots and "scores" not in seen: seen.add("scores"); shot(page, f"{tag}-scores")
            btn = page.get_by_role("button", name="Next Round")
            fin = page.get_by_role("button", name="Crown the Winner")
            rounds_done += 1
            (fin if fin.count() else btn).first.click(); continue
    raise RuntimeError(f"{tag}: game did not finish")

def play_local(page, players, rounds, tag, shots=False):
    page.get_by_role("button", name="Local Multiplayer").click()
    page.get_by_role("group", name="Players").get_by_role("button", name=str(players)).click()
    page.get_by_role("group", name="Rounds").get_by_role("button", name=str(rounds), exact=True).click()
    names = ["Sagar", "Anu", "Kiran", "Priya", "Ravi", "Meena", "Suresh"]
    for i in range(players):
        page.get_by_label(f"Player {i+1}", exact=True).fill(names[i])
    if shots: shot(page, f"{tag}-setup")
    page.get_by_role("button", name="Start Game").click()
    seen = set(); deadline = time.time() + 60 * rounds
    while time.time() < deadline:
        page.wait_for_timeout(250)
        if page.get_by_text("Final Result").count():
            page.wait_for_timeout(800); shot(page, f"{tag}-winner")
            return page.locator("table.score").inner_text()
        iam = page.get_by_role("button", name="I am")
        if iam.count():
            if shots and "handoff" not in seen: seen.add("handoff"); shot(page, f"{tag}-handoff")
            iam.first.click(); continue
        cards = page.locator("button.card:not([disabled])")
        if page.get_by_text("pick your card").count() and cards.count():
            if shots and "pick" not in seen: seen.add("pick"); shot(page, f"{tag}-pick")
            cards.last.click(); continue
        if page.get_by_role("button", name="Hide my card").count():
            if shots and "card" not in seen: seen.add("card"); shot(page, f"{tag}-card")
            page.get_by_role("button", name="Hide my card").click(); continue
        if page.get_by_role("button", name="Open the Royal Court").count():
            page.get_by_role("button", name="Open the Royal Court").click(); continue
        radios = page.get_by_role("radio")
        if radios.count():
            if shots and "guess" not in seen: seen.add("guess"); shot(page, f"{tag}-guess")
            radios.last.click(); page.get_by_role("button", name="Confirm Guess").click(); continue
        if page.get_by_text("Round Result").count():
            if shots and "scores" not in seen: seen.add("scores"); shot(page, f"{tag}-scores")
            fin = page.get_by_role("button", name="Crown the Winner")
            (fin if fin.count() else page.get_by_role("button", name="Next Round")).first.click(); continue
    raise RuntimeError(f"{tag}: local game did not finish")

def main():
    results = {}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        onboard(page)
        results["computer-4p"] = play_vs_computer(page, 4, 5, 10, "c4", shots=True, let_timeout_round=2)
        page.get_by_role("button", name="Home").click()
        # speed up remaining runs
        page.evaluate("""() => { const s = JSON.parse(localStorage.getItem('rrm.v1')); s.settings.reducedMotion = true; s.settings.sound = false; localStorage.setItem('rrm.v1', JSON.stringify(s)); }""")
        page.reload(); page.get_by_role("button", name="Continue").click(); page.wait_for_timeout(400)
        for n in (5, 6, 7):
            results[f"computer-{n}p"] = play_vs_computer(page, n, 5, 10, f"c{n}", shots=(n == 7))
            page.get_by_role("button", name="Home").click()
        results["local-5p"] = play_local(page, 5, 5, "l5", shots=True)
        page.get_by_role("button", name="Home").click()
        shot(page, "05-home-after")
        # other screens
        page.get_by_role("button", name="How to Play").click(); page.wait_for_timeout(400); shot(page, "06-howto"); page.get_by_role("button", name="Back").first.click()
        page.get_by_role("button", name="Characters").click(); page.wait_for_timeout(300); shot(page, "07-characters"); page.get_by_role("button", name="Back").first.click()
        page.get_by_role("button", name="Settings").first.click(); page.wait_for_timeout(300)
        page.get_by_role("button", name="తెలుగు").click(); page.wait_for_timeout(300); shot(page, "08-settings-telugu")
        page.get_by_role("button", name="వెనుకకు").first.click(); page.wait_for_timeout(300); shot(page, "09-home-telugu")
        # desktop size
        page.set_viewport_size({"width": 1280, "height": 800}); page.wait_for_timeout(300); shot(page, "10-desktop")
        # overflow check on narrow phone
        page.set_viewport_size({"width": 360, "height": 740}); page.wait_for_timeout(300)
        results["overflow360"] = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        b.close()
    print(json.dumps(results, indent=1, ensure_ascii=False))
    print("ERRORS:", errors)

main()
