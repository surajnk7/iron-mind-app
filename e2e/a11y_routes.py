import json, os, sys
from datetime import date, timedelta
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
from helpers import BASE, OUT, check, seed, load_seed, mock_network
import helpers
AXE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "node_modules", "axe-core", "axe.min.js")).read()
TAGS = ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa","best-practice"]

def audit(page, label, results):
    page.evaluate(AXE)
    res = page.evaluate("tags => axe.run(document, { runOnly: { type: 'tag', values: tags } })", TAGS)
    for v in res["violations"]:
        nodes = [n["target"] for n in v["nodes"]][:4]
        results.append((label, v["id"], v["impact"], len(v["nodes"]), nodes, v["help"]))
    check(f"axe {label}: no violations", not res["violations"])
    return len(res["violations"])

def ctxp(p, w):
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":w,"height":844}, device_scale_factor=1, service_workers="block")
    pg = ctx.new_page(); mock_network(pg)
    pg.route("**/api/news?category=*", lambda r: r.fulfill(status=503, json={"ok":False,"code":"not-configured"}))
    return b, ctx, pg

ROUTES = ["/","/challenge","/challenge/current","/journey","/journey/calendar","/news","/settings","/settings/profile","/settings/notifications","/settings/habits","/settings/location","/settings/recovery","/settings/backup","/pause","/offline"]
results = []
today = date.today()
with sync_playwright() as p:
    for w in (320, 390, 768):
        b, ctx, page = ctxp(p, w)
        kv = seed(12, {-i: (4 if i>1 else 2) for i in range(1,12)} | {0:1})
        load_seed(page, kv)
        for r in ROUTES:
            page.goto(BASE + r); page.wait_for_timeout(1200)
            audit(page, f"{r} @{w}", results)
        # restore needs a missed yesterday
        kv2 = seed(12, {-i: 4 for i in range(2,12)} | {0:1})
        load_seed(page, kv2, url="/restore"); page.wait_for_timeout(1200)
        audit(page, f"/restore @{w}", results)
        # onboarding
        page.goto(BASE + "/settings/backup"); page.evaluate("localStorage.clear()")
        page.goto(BASE + "/onboarding"); page.wait_for_timeout(1200)
        audit(page, f"/onboarding @{w}", results)
        b.close()
seen = {}
for label, id_, imp, n, nodes, help_ in results:
    seen.setdefault((id_, imp, help_), []).append((label, n, nodes))
for (id_, imp, help_), rows in sorted(seen.items(), key=lambda kv: kv[0][1] or ""):
    print(f"\n[{imp}] {id_}: {help_}  ({len(rows)} page-views)")
    for label, n, nodes in rows[:3]: print("   ", label, n, nodes)
print("\nTOTAL violation kinds:", len(seen))
raise SystemExit(1 if helpers.fails else 0)
json.dump(results, open(f"{OUT}/a11y_routes.json","w"))
