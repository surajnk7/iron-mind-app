"""First-load weight per screen, measured in a real browser with the service worker off (a cold visit).

Budgets are the measured sizes rounded up with some headroom, so a change that quietly adds a heavy
dependency fails here instead of showing up later as a slow first open. Sizes are compressed bytes.
"""
import json
from playwright.sync_api import sync_playwright
from helpers import BASE, OUT, check, seed, mock_network, launch
import helpers

KB = 1024
BUDGET = {"js": 320 * KB, "css": 16 * KB, "images": 40 * KB, "total": 400 * KB}
LIGHT = {"/pause": 240 * KB, "/restore": 240 * KB}  # the smallest screens should stay small
ROUTES = ["/", "/challenge", "/challenge/current", "/journey", "/journey/calendar", "/news", "/settings", "/settings/habits", "/settings/backup", "/pause", "/restore", "/onboarding"]

with sync_playwright() as p:
    b = launch(p)
    rows = {}
    for r in ROUTES:
        ctx = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        pg = ctx.new_page(); mock_network(pg)
        pg.route("**/api/news?category=*", lambda route: route.fulfill(status=503, json={"ok": False}))
        pg.goto(BASE + "/settings/backup")
        pg.evaluate("kv => { localStorage.clear(); for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v) }", {} if r == "/onboarding" else seed(12, {-i: 4 for i in range(2, 12)} | {0: 1}))
        pg.goto(BASE + r); pg.wait_for_timeout(1500)
        rows[r] = pg.evaluate("""() => {
          const e = performance.getEntriesByType('resource');
          const sum = (a) => a.reduce((s, x) => s + x.encodedBodySize, 0);
          return { js: sum(e.filter((x) => x.name.endsWith('.js'))), css: sum(e.filter((x) => x.name.endsWith('.css'))),
                   images: sum(e.filter((x) => /\\.(png|webp|svg|jpg|avif)/.test(x.name))), total: sum(e) };
        }""")
        ctx.close()
    b.close()

print(f"{'route':22}{'js':>9}{'css':>8}{'images':>9}{'total':>9}  (KB, compressed)")
for r, v in rows.items():
    print(f"{r:22}{v['js']/KB:9.1f}{v['css']/KB:8.1f}{v['images']/KB:9.1f}{v['total']/KB:9.1f}")
    for k, limit in BUDGET.items():
        check(f"budget {r} {k} <= {limit//KB} KB", v[k] <= limit)
    if r in LIGHT:
        check(f"budget {r} js <= {LIGHT[r]//KB} KB (light screen)", v["js"] <= LIGHT[r])
json.dump(rows, open(f"{OUT}/perf_budget.json", "w"), indent=2)
print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
