import json, os
from datetime import date
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
from helpers import BASE, OUT, check, seed, load_seed, mock_network
import helpers
AXE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "node_modules", "axe-core", "axe.min.js")).read()
TAGS = ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa","best-practice"]
viol = []

def axe(page, label):
    page.evaluate(AXE)
    res = page.evaluate("tags => axe.run(document, { runOnly: { type: 'tag', values: tags } })", TAGS)
    for v in res["violations"]:
        viol.append((label, v["id"], v["impact"], [n["target"] for n in v["nodes"]][:3], v["help"]))
    return res["violations"]

def newpage(p, w=390, **kw):
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":w,"height":844}, service_workers="block", **kw)
    pg = ctx.new_page(); mock_network(pg)
    pg.route("**/api/news?category=*", lambda r: r.fulfill(status=503, json={"ok":False,"code":"not-configured"}))
    return b, ctx, pg

def dialog_case(page, label, trigger, close_with="Escape"):
    """Open from `trigger` (a locator), audit it, then check focus handling."""
    trigger.focus()
    before = page.evaluate("document.activeElement.outerHTML.slice(0,120)")
    trigger.click()
    page.wait_for_selector("dialog[open]"); page.wait_for_timeout(400)
    d = page.locator("dialog[open]").first
    name = page.evaluate("d => { const id = d.getAttribute('aria-labelledby'); const t = id && document.getElementById(id); return t ? t.textContent : null }", d.element_handle())
    check(f"{label}: dialog has an accessible name ({name})", bool(name))
    inside = page.evaluate("() => document.querySelector('dialog[open]').contains(document.activeElement)")
    check(f"{label}: focus moves inside", inside)
    # Tab through: focus must stay inside the dialog
    stay = True
    for _ in range(12):
        page.keyboard.press("Tab")
        if not page.evaluate("() => { const d = document.querySelector('dialog[open]'); const a = document.activeElement; return d.contains(a) || a === document.body || a === document.documentElement }"): stay = False
    check(f"{label}: Tab stays inside (trapped)", stay)
    axe(page, label)
    page.screenshot(path=f"{OUT}/a11y-{label.replace(' ','_').replace('/','_')}.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(400)
    closed = page.locator("dialog[open]").count() == 0
    check(f"{label}: Esc closes", closed)
    after = page.evaluate("document.activeElement.outerHTML.slice(0,120)")
    check(f"{label}: focus returns to the trigger", before == after or "BODY" not in after.upper()[:6] and before[:60] == after[:60])
    if before != after: print("   before:", before, "\n   after: ", after)

today = date.today()
with sync_playwright() as p:
    b, ctx, page = newpage(p)
    healthy = seed(12, {-i: 4 for i in range(1,12)} | {0:1})
    load_seed(page, healthy, url="/journey"); page.wait_for_timeout(1200)
    cell = page.get_by_role("grid", name="Contribution calendar").locator("button:not([disabled])").nth(-3)
    dialog_case(page, "journey day sheet", cell)
    load_seed(page, healthy, url="/settings/habits"); page.wait_for_timeout(1200)
    dialog_case(page, "edit habit sheet", page.get_by_role("button", name="Edit DSA"))
    load_seed(page, healthy, url="/settings/backup"); page.wait_for_timeout(1200)
    dialog_case(page, "erase sheet", page.get_by_role("button", name="Erase all data").first)
    load_seed(page, healthy, url="/news"); page.wait_for_timeout(1200)
    see = page.get_by_role("button", name="See All")
    if see.count(): dialog_case(page, "news categories sheet", see.first)
    else: print("news See All not shown with no data (expected)")
    b.close()
    # iOS install sheet
    b, ctx, page = newpage(p, user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1")
    load_seed(page, healthy, url="/settings"); page.wait_for_timeout(1200)
    dialog_case(page, "ios install sheet", page.get_by_role("button", name="Install Iron Mind"))
    b.close()
    # Other states
    b, ctx, page = newpage(p)
    load_seed(page, seed(12, {-i: 4 for i in range(1,12)} | {0:4}), url="/"); page.wait_for_timeout(1500)
    axe(page, "home complete"); page.screenshot(path=f"{OUT}/a11y-home-complete.png")
    load_seed(page, seed(12, {-i: 4 for i in range(2,12)} | {0:1}), url="/restore"); page.wait_for_timeout(1200)
    axe(page, "restore form (nothing chosen)")
    r = page.get_by_role("radio")
    if r.count(): r.first.check(force=True); page.wait_for_timeout(300); axe(page, "restore form (reason chosen)")
    load_seed(page, healthy, url="/pause"); page.wait_for_timeout(1200)
    axe(page, "pause form (nothing chosen)")
    r = page.get_by_role("radio")
    if r.count(): r.first.check(force=True); page.wait_for_timeout(300); axe(page, "pause form (reason chosen)")
    b.close()
    # Celebrations: day complete -> and milestone (day 7)
    b, ctx, page = newpage(p)
    load_seed(page, seed(6, {-i: 4 for i in range(1,7)} | {0:2}), url="/"); page.wait_for_timeout(1500)
    # The 7-day milestone is already waiting on load; audit it, dismiss with Esc, then complete the day for the other celebration.
    page.wait_for_selector("dialog[open]", timeout=8000); page.wait_for_timeout(1800)
    def audit_celebration(tag):
        d = page.locator("dialog[open]").first
        check(f"{tag}: dialog has an accessible name", bool(d.get_attribute("aria-labelledby") or d.get_attribute("aria-label")))
        check(f"{tag}: focus inside", page.evaluate("() => document.querySelector('dialog[open]').contains(document.activeElement)"))
        axe(page, tag); page.screenshot(path=f"{OUT}/a11y-{tag.replace(' ','_')}.png")
    audit_celebration("milestone celebration")
    page.keyboard.press("Escape"); page.wait_for_timeout(700)
    check("milestone celebration: Esc closes", page.locator("dialog[open]").count() == 0)
    page.get_by_text("Healthy Body").first.click(); page.wait_for_timeout(300)
    page.get_by_text("Tech News").first.click()
    page.wait_for_selector("dialog[open]", timeout=8000); page.wait_for_timeout(1800)
    audit_celebration("day complete celebration")
    page.keyboard.press("Escape"); page.wait_for_timeout(700)
    check("day complete celebration: Esc closes", page.locator("dialog[open]").count() == 0)
    check("celebration: focus not lost to the page top", page.evaluate("document.activeElement !== document.body"))
    b.close()

seen = {}
for label,id_,imp,nodes,h in viol: seen.setdefault((id_,imp,h),[]).append((label,nodes))
for k,rows in seen.items():
    print(f"\n[{k[1]}] {k[0]}: {k[2]} ({len(rows)})")
    for r in rows[:4]: print("  ", r)
print("violation kinds:", len(seen))
check("axe: no violations in any sheet, form or celebration", not viol)
print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
