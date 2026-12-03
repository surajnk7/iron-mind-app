import base64, json
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
import helpers
from helpers import BASE, OUT, check, seed, load_seed, mock_network

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
T0 = datetime(2026,10,12,10,0,tzinfo=timezone.utc)
TODAY = date(2026,10,12)
CATS = ["AI","Cybersecurity","Programming","Cloud","Startups"]
COUNTS = {"AI":4,"Cybersecurity":3,"Programming":2,"Cloud":3,"Startups":2}  # 14 stories

def articles(cat, n):
    out=[]
    for i in range(n):
        mins = 10 + CATS.index(cat)*7 + i*53
        out.append({"title": f"{cat} story {i+1}", "url": f"https://news.example.com/{cat.lower()}/{i+1}",
          "image": ("https://img.example.com/p.png" if i%3==0 else "https://broken.example.com/x.png" if i%3==1 else None),
          "publishedAt": (T0 - timedelta(minutes=mins)).strftime("%Y-%m-%dT%H:%M:%SZ"), "source": {"name": f"Source {cat[:2]}"}})
    return out

def kv(prefs=None, weather=True):
    ticks = {off: 2 for off in range(-9, 1)}
    k = seed(10, ticks, today=TODAY, location=weather)
    if prefs: k["ironmind_news_preferences"] = json.dumps(prefs)
    return k

def make(p, mode="ok", offline=False, viewport=(390,844), now=T0):
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":viewport[0],"height":viewport[1]}, device_scale_factor=2, timezone_id="UTC")
    page = ctx.new_page()
    errors=[]; hits=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" and "Failed to load resource" not in m.text else None)
    mock_network(page)
    state = {"mode": mode}
    def news(route):
        cat = route.request.url.split("category=")[1]
        hits.append(cat)
        if state["mode"]=="ok": route.fulfill(json={"ok":True,"category":cat,"articles":articles(cat, COUNTS[cat])})
        elif state["mode"]=="unconfigured": route.fulfill(status=503, json={"ok":False,"code":"not-configured"})
        else: route.abort()
    page.route("**/api/news?category=*", news)
    page.route("**/img.example.com/**", lambda r: r.fulfill(body=PNG, content_type="image/png"))
    page.route("**/broken.example.com/**", lambda r: r.fulfill(status=404, body=""))
    page.clock.set_fixed_time(now)
    return b, ctx, page, errors, hits, state

with sync_playwright() as p:
    # ---------------- online
    b, ctx, page, errors, hits, st = make(p)
    load_seed(page, kv(), url="/news")
    page.wait_for_selector("[data-testid=article]")
    t = page.inner_text("main")
    check("header: greeting, name, place and temperature", "Saanvi" in t and "Udupi" in t and "28°C" in t and ("Good Morning" in t))
    check("digest: title and per-category counts", "Today's Tech Digest" in t and page.get_by_test_id("count-AI").inner_text()=="4 Updates" and page.get_by_test_id("count-Cybersecurity").inner_text()=="3 Updates" and page.get_by_test_id("count-Programming").inner_text()=="2 Updates")
    check("one request per enabled category", sorted(hits)==sorted(CATS))
    check("five category chips, full names", all(page.get_by_role("button", name=n).count()>=1 for n in ["Artificial Intelligence","Cybersecurity","Programming","Cloud Computing","Startups"]))
    arts = page.get_by_test_id("article")
    check("first page shows 10 of 14, Show more offered", arts.count()==10 and page.get_by_role("button", name="Show more").count()==1)
    first = arts.first
    check("newest story first", "AI story 1" in first.inner_text())
    check("links open the original safely in a new tab", first.get_attribute("href").startswith("https://news.example.com/") and first.get_attribute("target")=="_blank" and "noopener" in first.get_attribute("rel") and "noreferrer" in first.get_attribute("rel"))
    check("source and age shown", "Source AI" in first.inner_text() and "10m ago" in first.inner_text())
    page.wait_for_timeout(500)
    imgs = page.locator("[data-testid=article] img")
    check("broken pictures fall back to the category icon (no broken image left)", page.evaluate("() => [...document.querySelectorAll('[data-testid=article] img')].every(i => i.complete && i.naturalWidth > 0)"))
    page.screenshot(path=f"{OUT}/n1-news.png", full_page=True)
    page.get_by_role("button", name="Show more").click()
    check("show more reveals the rest", arts.count()==14 and page.get_by_role("button", name="Show more").count()==0)
    check("no console errors", not errors)

    # filtering by chip and by digest tile
    page.get_by_role("list", name="Categories").get_by_role("button", name="Cybersecurity").click()
    check("chip filters the feed", arts.count()==3 and all("Cybersecurity" in arts.nth(i).inner_text() for i in range(3)))
    check("chip is marked pressed", page.get_by_role("list", name="Categories").get_by_role("button", name="Cybersecurity").get_attribute("aria-pressed")=="true")
    page.screenshot(path=f"{OUT}/n2-filtered.png", full_page=True)
    page.get_by_role("list", name="Categories").get_by_role("button", name="Cybersecurity").click()
    check("tapping again clears the filter", arts.count()==10)
    page.get_by_role("list", name="Updates by category").get_by_role("button", name="AI").click()
    check("digest tile filters too", arts.count()==4)
    page.get_by_role("list", name="Updates by category").get_by_role("button", name="AI").click()

    # preferences via See All
    page.get_by_role("button", name="See All").click()
    page.wait_for_selector("dialog[open]")
    page.screenshot(path=f"{OUT}/n3-categories.png")
    page.get_by_role("dialog").get_by_role("switch", name="Programming").click()
    page.get_by_role("dialog").get_by_role("button", name="Close").click()
    prefs = json.loads(page.evaluate("localStorage.getItem('ironmind_news_preferences')"))
    check("preference stored", prefs["Programming"] is False and prefs["AI"] is True)
    check("category gone from chips and feed", page.get_by_role("list", name="Categories").get_by_role("button", name="Programming").count()==0 and all("Programming" not in a for a in [arts.nth(i).inner_text() for i in range(arts.count())]))
    # down to one category: the last switch is locked
    page.get_by_role("button", name="See All").click(); page.wait_for_selector("dialog[open]")
    for c in ["Cybersecurity","Artificial Intelligence","Cloud Computing"]:
        page.get_by_role("dialog").get_by_role("switch", name=c).click()
    last = page.get_by_role("dialog").get_by_role("switch", name="Startups")
    check("last category can't be switched off", last.is_disabled() and last.get_attribute("aria-checked")=="true")
    page.get_by_role("dialog").get_by_role("button", name="Close").click()
    page.wait_for_function("() => document.querySelectorAll('[data-testid=article]').length === 2")
    check("feed now only that category", arts.count()==2)
    page.reload(); page.wait_for_selector("[data-testid=article]")
    check("preferences survive a reload", arts.count()==2)
    # weather is cached for offline cold starts (polish)
    wc = json.loads(page.evaluate("localStorage.getItem('ironmind_weather_cache')") or "null")
    check("weather reading saved on the device", wc is not None and wc["weather"]["temperatureC"]==28)
    check("news cache saved", json.loads(page.evaluate("localStorage.getItem('ironmind_news_cache')")).get("Startups") is not None)
    check("no console errors after interactions", not errors)
    b.close()

    # ---------------- offline: saved news and weather survive a cold start
    b, ctx, page, errors, hits, st = make(p)
    load_seed(page, kv(), url="/news"); page.wait_for_selector("[data-testid=article]")
    page.screenshot(path=f"{OUT}/n4-online.png")
    st["mode"]="down"
    page.route("**/api.open-meteo.com/**", lambda r: r.abort())  # the services are unreachable (the page itself still loads: no service worker until Phase 11)
    page.clock.set_fixed_time(T0 + timedelta(hours=1))
    page.reload(); page.wait_for_selector("[data-testid=article]")
    check("1h later offline: saved news shown with no error note", page.get_by_test_id("article").count()==10 and page.get_by_test_id("stale-note").count()==0)
    check("offline cold start still shows the temperature", "28°C" in page.inner_text("main"))
    page.clock.set_fixed_time(T0 + timedelta(hours=3))
    page.reload(); page.wait_for_selector("[data-testid=article]")
    page.get_by_test_id("stale-note").wait_for()
    check("3h later offline: saved news marked as saved", "Showing saved news from 3h ago" in page.get_by_test_id("stale-note").inner_text())
    check("stale feed ages are measured from now", "3h ago" in page.get_by_test_id("article").first.inner_text() or "4h ago" in page.get_by_test_id("article").first.inner_text())
    check("at 3h the saved temperature is still shown", "28°C" in page.inner_text("main"))
    page.screenshot(path=f"{OUT}/n5-offline.png", full_page=True)
    page.clock.set_fixed_time(T0 + timedelta(hours=4))
    page.reload(); page.wait_for_selector("[data-testid=article]"); page.wait_for_timeout(500)
    check("beyond 3h the saved temperature is no longer shown", "28°C" not in page.inner_text("main"))
    check("offline: no page errors", not errors)
    b.close()

    # ---------------- nothing available, then it recovers
    b, ctx, page, errors, hits, st = make(p, mode="unconfigured")
    load_seed(page, kv(), url="/news")
    page.get_by_test_id("news-empty").wait_for()
    check("no news: calm empty state, not an error", "No news available" in page.get_by_test_id("news-empty").inner_text() and page.get_by_test_id("article").count()==0)
    check("digest counts still render (0 Updates)", page.get_by_test_id("count-AI").inner_text()=="0 Updates")
    page.screenshot(path=f"{OUT}/n6-empty.png", full_page=True)
    st["mode"]="ok"
    page.get_by_role("button", name="Try again").click()
    page.wait_for_selector("[data-testid=article]")
    check("Try again recovers", page.get_by_test_id("article").count()==10)
    check("no console errors in the failure path", not errors)
    b.close()

    # ---------------- erase wipes the disposable caches
    b, ctx, page, errors, hits, st = make(p)
    load_seed(page, kv(), url="/news"); page.wait_for_selector("[data-testid=article]")
    check("caches present before erase", page.evaluate("localStorage.getItem('ironmind_news_cache')") is not None)
    page.goto(BASE + "/settings/backup"); page.get_by_role("button", name="Erase all data").first.click()
    page.wait_for_selector("dialog[open]")
    page.locator("dialog[open] input[type=checkbox]").nth(1).check() if page.locator("dialog[open] input[type=checkbox]").count()>1 else page.locator("dialog[open] input[type=checkbox]").first.check()
    page.locator("dialog[open] button:has-text('Erase all data')").click()
    page.wait_for_selector("text=All data erased")
    check("erase removes news and weather caches", page.evaluate("localStorage.getItem('ironmind_news_cache')") is None and page.evaluate("localStorage.getItem('ironmind_weather_cache')") is None)
    b.close()

    # ---------------- narrow screens
    b, ctx, page, errors, hits, st = make(p, viewport=(320,640))
    load_seed(page, kv(), url="/news"); page.wait_for_selector("[data-testid=article]")
    w = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    check("320px: no horizontal page overflow", w[0]<=w[1])
    page.screenshot(path=f"{OUT}/n7-320.png", full_page=True)
    b.close()

print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
