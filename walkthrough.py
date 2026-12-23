import runpy
import sys

from playwright.sync_api import expect, sync_playwright

fixture = runpy.run_path("tests/test_ardie.py")["fixture"]
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    page = b.new_page()
    page.goto(sys.argv[1])
    page.set_default_timeout(15000)

    def click(t):
        page.get_by_text(t, exact=True).first.click()

    click("Dataset Studio")
    page.get_by_label("Dataset", exact=True).set_input_files(
        dict(name="unknown.csv", mimeType="text/csv", buffer=fixture().encode())
    )
    for k, v in zip(
        ["User", "Item", "Time", "Title", "Price", "Event ID"],
        ["reader", "sku", "moment", "words", "pounds", "eid"],
    ):
        page.locator("label").filter(has_text=k).last.locator("select").select_option(v)
    click("Validate")
    click("Train models")
    page.get_by_text("Open in Discover").wait_for(timeout=90000)
    click("Open in Discover")
    expect(page.get_by_text("Private catalogue · 12 items")).to_be_visible()
    click("Model Lab")
    expect(page.get_by_text("ItemKNN", exact=True)).to_be_visible()
    click("Dataset Studio")
    click("Delete dataset")
    expect(page.get_by_text("UCI Online Retail II · 600 items")).to_be_visible()
    b.close()
