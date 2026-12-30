import statistics
import sys
import time

from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    page = b.new_page(viewport={"width": 1360, "height": 940})
    page.set_default_timeout(6000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    start = time.perf_counter()
    page.goto(url)
    page.locator("article").first.wait_for()
    load = (time.perf_counter() - start) * 1000

    def click(t):
        page.get_by_text(t, exact=True).first.click()

    def snap(name):
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.screenshot(path="docs/" + name + ".png")

    snap("desktop")
    page.set_viewport_size({"width": 390, "height": 844})
    snap("mobile")
    page.set_viewport_size({"width": 1360, "height": 940})
    page.locator("article button").first.click()
    click("Why this?")
    expect(page.get_by_text("Collaborative similarity")).to_be_visible()
    click("Preference Studio")
    click("Reset preferences")
    click("Discover")
    box = page.get_by_label("Search products")
    box.fill("Find decorative gifts under £30, excluding candles")
    assert all(
        "candle" not in t.lower()
        for t in page.locator("article h3").all_text_contents()
    )
    click("Build a basket")
    expect(page.get_by_text("Optimal", exact=False).first).to_be_visible()
    page.get_by_label("Budget (£)").fill("0")
    expect(page.get_by_role("alert")).to_be_visible()
    click("Model Lab")
    expect(page.locator(".metric").get_by_text("ItemKNN", exact=True)).to_be_visible()
    snap("models")
    click("Cold start")
    expect(page.get_by_text("611 of 611", exact=False)).to_be_visible()
    click("Returning")
    page.get_by_label("Seed", exact=True).select_option("59")
    expect(page.get_by_text("Offline research · Seed 59")).to_be_visible()
    click("Seed variation and paired comparisons")
    expect(page.get_by_text("Hybrid minus ItemKNN")).to_be_visible()
    click("Policy Lab")
    expect(page.get_by_text("SNIPS")).to_be_visible()
    page.get_by_label("Preference pattern").select_option("Stationary")
    expect(page.get_by_text("No change, so recovery", exact=False)).to_be_visible()
    page.get_by_label("Preference pattern").select_option("Repeated")
    expect(page.get_by_text("Preference changes at 250", exact=False)).to_be_visible()
    click("Dataset Studio")
    click("System Overview")
    click("Dark theme")
    click("Discover")
    click("Clear")
    samples = []
    for j in range(35):
        start = time.perf_counter()
        page.locator("article button").first.click()
        page.evaluate("new Promise(r=>requestAnimationFrame(()=>r()))")
        samples.append((time.perf_counter() - start) * 1000)
    assert not errors, errors
    print(dict(load=load, median=statistics.median(samples), p95=sorted(samples)[33]))
    b.close()
