import json, os, shutil
from datetime import date, datetime, timezone
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
import helpers
from helpers import BASE, OUT, check, seed, load_seed, mock_network

from helpers import ROOT, server_stop, server_start
SW_PATH = os.path.join(ROOT, "public", "sw.js")
NOTE_HOOK = """
window.__notes = [];
if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = function (title, opts) { window.__notes.push({ title, body: opts && opts.body, tag: opts && opts.tag }); return Promise.resolve(); };
window.__hidden = false;
Object.defineProperty(document, 'visibilityState', { get: () => window.__hidden ? 'hidden' : 'visible', configurable: true });
"""

def make(p, perms=None, viewport=(390,844), ua=None, init=None, fixed=None, no_sw=False):
    b = helpers_launch(p)
    kw = dict(viewport={"width":viewport[0],"height":viewport[1]}, device_scale_factor=2, timezone_id="UTC", permissions=perms or [])
    if ua: kw["user_agent"] = ua
    if no_sw: kw["service_workers"] = "block"
    ctx = b.new_context(**kw)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" and "Failed to load resource" not in m.text and "ERR_INTERNET_DISCONNECTED" not in m.text and "Falling back to browser navigation" not in m.text else None)
    mock_network(page)
    page.route("**/api/news?category=*", lambda r: r.fulfill(status=503, json={"ok":False,"code":"not-configured"}))
    if init: page.add_init_script(init)
    if fixed: page.clock.set_fixed_time(fixed)
    return b, ctx, page, errors

def sw_ready(page):
    page.wait_for_function("() => navigator.serviceWorker && navigator.serviceWorker.controller !== null || false", timeout=20000) if False else None
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")

def kv_today(today, ticks_today=0, notifications=False, pause_today=False):
    t = {off: 2 for off in range(-9, 0)}
    if ticks_today: t[0] = ticks_today
    k = seed(10, t, today=today, pause_dates=[today] if pause_today else (), location=False)
    s = json.loads(k["ironmind_settings"]); s["notifications"] = notifications; k["ironmind_settings"] = json.dumps(s)
    return k

with sync_playwright() as p:
    # ---------------- installability
    b, ctx, page, errors = make(p)
    page.goto(BASE + "/")
    page.wait_for_selector("h1, main")
    man = page.evaluate("fetch('/manifest.webmanifest').then(r => r.json())")
    check("manifest: standalone, start_url, scope, name", man["display"]=="standalone" and man["start_url"]=="/" and man["scope"]=="/" and man["name"]=="Iron Mind")
    sizes = {(i["sizes"], i["purpose"]) for i in man["icons"]}
    check("manifest: 192, 512 and maskable icons", ("192x192","any") in sizes and ("512x512","any") in sizes and ("512x512","maskable") in sizes)
    check("manifest: every icon loads", all(page.evaluate("u => fetch(u).then(r => r.ok && r.headers.get('content-type').startsWith('image/'))", i["src"]) for i in man["icons"]))
    check("page links the manifest and has theme colour + apple icon", page.locator('link[rel=manifest]').count()==1 and page.locator('meta[name=theme-color]').count()>=1 and page.locator('link[rel=apple-touch-icon]').count()==1)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    reg = page.evaluate("navigator.serviceWorker.getRegistration().then(r => ({scope: r.scope, active: !!r.active, script: r.active && r.active.scriptURL}))")
    check("service worker registered with root scope", reg["active"] and reg["scope"]==BASE+"/" and reg["script"].endswith("/sw.js"))
    caches_info = page.evaluate("caches.keys().then(async ks => Object.fromEntries(await Promise.all(ks.map(async k => [k, (await (await caches.open(k)).keys()).length]))))")
    st = [v for k,v in caches_info.items() if "static" in k]; pg = [v for k,v in caches_info.items() if "pages" in k]
    check("precache: all built files saved (60+)", bool(st) and st[0]>=60)
    check("precache: every page saved (17+ routes)", bool(pg) and pg[0]>=17)
    b.close()

    # ---------------- fully offline: cold start and every screen
    b, ctx, page, errors = make(p)
    load_seed(page, kv_today(date.today()), url="/")
    page.wait_for_selector("text=Today's Habits")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.reload(); page.wait_for_selector("text=Today's Habits")   # now controlled by the worker
    check("page is controlled by the service worker", page.evaluate("navigator.serviceWorker.controller !== null"))
    ctx.set_offline(True); server_stop()
    page.reload(); page.wait_for_selector("text=Today's Habits")
    check("offline cold start: Home opens with the saved habits", page.get_by_text("Cybersecurity").count()>=1)
    page.get_by_test_id("offline-notice").wait_for()
    check("offline: calm notice shown", "progress is saved on this device" in page.get_by_test_id("offline-notice").inner_text())
    page.screenshot(path=f"{OUT}/p1-offline-home.png")
    imgok = page.evaluate("() => [...document.images].filter(i => i.src.includes('/art/')).every(i => i.complete && i.naturalWidth > 0)")
    check("offline: art and scene images come from the cache", imgok)
    # tick offline, it persists
    before = len(json.loads(page.evaluate("localStorage.getItem('ironmind_daily_entries')")))
    page.get_by_role("checkbox").first.click() if page.get_by_role("checkbox").count() else page.get_by_text("Cybersecurity").first.click()
    page.wait_for_timeout(300)
    today_iso = date.today().isoformat()
    ent = json.loads(page.evaluate("localStorage.getItem('ironmind_daily_entries')"))
    check("offline: ticking a habit is saved", any(e["date"]==today_iso and "cybersecurity" in e["completedHabitIds"] for e in ent))
    # every tab and some deep routes, by tapping (soft navigation falls back to a full load)
    for label, url, marker in [("Challenge","/challenge","Challenge"),("News","/news","Latest News"),("Journey","/journey","Journey")]:
        page.get_by_role("navigation").get_by_role("link", name=label).click()
        page.wait_for_url("**"+url); page.wait_for_selector(f"text={marker}")
        check(f"offline: {label} tab opens", True)
    for url, marker in [("/settings","Settings"),("/settings/habits","Add a habit"),("/journey/calendar","Calendar"),("/challenge/current","Current Challenge"),("/settings/backup","Backup")]:
        page.goto(BASE+url); page.wait_for_selector(f"text={marker}", timeout=15000)
        check(f"offline: {url} opens", True)
    page.goto(BASE + "/news"); page.get_by_test_id("news-empty").wait_for()
    check("offline: News shows the calm empty state, no crash", "No news available" in page.get_by_test_id("news-empty").inner_text())
    page.goto(BASE + "/no-such-page-xyz"); page.wait_for_timeout(2500); 0 and print("DBGC", page.evaluate("""async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); const ks = await c.keys(); out.push([k, ks.filter(r => r.url.includes("no-such") || r.url.endsWith("/offline")).map(r => r.url), ks.length]); } return out; }"""))
    page.get_by_role("heading", name="You're offline").wait_for(); check("offline: unknown URL lands on /offline", page.url.endswith("/offline"))
    check("offline: a never-visited URL shows the offline page", page.get_by_role("link", name="Go to Home").count()==1)
    server_start(); ctx.set_offline(False)
    page.goto(BASE + "/"); page.wait_for_selector("text=Today's Habits")
    page.wait_for_function("() => !document.querySelector('[data-testid=offline-notice]')")
    check("back online: the notice goes away", page.get_by_test_id("offline-notice").count()==0)
    check("no console/page errors", not errors)
    if errors: print(errors[:5])
    b.close()

    # ---------------- first launch offline: one online visit (no reload, so nothing has run under the worker yet), then no connection
    b, ctx, page, errors = make(p)
    load_seed(page, kv_today(date.today()), url="/")
    page.wait_for_selector("text=Today's Habits")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")   # an active worker means its install saved everything
    saved = page.evaluate("""async () => { const out = {}; for (const k of await caches.keys()) { const c = await caches.open(k); out[k] = (await c.keys()).map(r => new URL(r.url).pathname) } return out }""")
    pg = next((v for k, v in saved.items() if "pages" in k), [])
    check("first launch: '/' and '/offline' are saved as soon as the worker is active", "/" in pg and "/offline" in pg)
    ctx.set_offline(True); server_stop()
    start = ctx.new_page()   # the installed app's start URL, opened with no connection
    start.goto(BASE + "/", wait_until="load")
    start.get_by_test_id("offline-notice").wait_for()
    start.wait_for_selector("text=Today's Habits")   # the saved habits render once the page has hydrated
    check("first launch offline: Home opens from the saved copy, not the browser's error page", start.title()=="Iron Mind" and start.get_by_text("Cybersecurity").count()>=1)
    dpl = start.evaluate("""async () => {
      const urls = [...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(e => e.src || e.href).filter(u => u.includes('/_next/static/'));
      const ok = [];
      for (const u of urls) ok.push(await fetch(u + (u.includes('?') ? '&' : '?') + 'dpl=dpl_e2e', { cache: 'no-store' }).then(r => r.ok, () => false));
      return ok;
    }""")
    check("first launch offline: saved scripts and styles are found even with a ?dpl= query (as on Vercel)", len(dpl)>=3 and all(dpl))
    start.goto(BASE + "/offline", wait_until="load")
    check("first launch offline: the /offline page itself opens", start.get_by_role("heading", name="You're offline").count()==1)
    server_start(); ctx.set_offline(False)
    b.close()

    # ---------------- update flow
    orig = open(SW_PATH).read()
    try:
        b, ctx, page, errors = make(p)
        load_seed(page, kv_today(date.today()), url="/"); page.wait_for_selector("text=Today's Habits")
        page.evaluate("navigator.serviceWorker.ready.then(() => true)")
        page.reload(); page.wait_for_selector("text=Today's Habits")
        check("update: no notice before a new version exists", page.get_by_test_id("update-notice").count()==0)
        open(SW_PATH, "w").write(orig + "\n// next version\n")
        page.evaluate("window.__marker = 'before-update'")
        page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
        page.get_by_test_id("update-notice").wait_for(timeout=20000)
        check("update: 'A new version' notice appears and waits for the person", "new version" in page.get_by_test_id("update-notice").inner_text() and page.evaluate("window.__marker")=="before-update")
        page.screenshot(path=f"{OUT}/p2-update.png")
        page.get_by_role("button", name="Update").click()
        page.wait_for_function("() => window.__marker === undefined", timeout=20000)
        page.wait_for_selector("text=Today's Habits")
        check("update: Update reloads into the new version and the notice is gone", page.get_by_test_id("update-notice").count()==0)
        b.close()
    finally:
        open(SW_PATH, "w").write(orig)

    # ---------------- install row
    b, ctx, page, errors = make(p)
    load_seed(page, kv_today(date.today()), url="/settings")
    page.wait_for_selector("[data-testid=settings-profile]")
    check("install: hidden when the browser offers nothing to install", page.get_by_test_id("install-row").count()==0)
    page.evaluate("""() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; return Promise.resolve(); }; e.userChoice = Promise.resolve({outcome:'accepted'}); window.dispatchEvent(e); }""")
    page.get_by_test_id("install-row").wait_for()
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_function("() => document.querySelector('[data-testid=install-row]').innerText.includes('Works offline')", timeout=20000)
    check("install: says 'Works offline' once the worker is active and the pages are saved", True)
    page.screenshot(path=f"{OUT}/p3-install.png", full_page=True)
    page.get_by_test_id("install-row").click()
    page.wait_for_function("() => window.__prompted === true")
    page.wait_for_function("() => !document.querySelector('[data-testid=install-row]')")
    check("install: row opens the browser's prompt, then goes away once accepted", True)
    b.close()
    # no worker (blocked): installing may still be offered, but nothing promises offline use
    b, ctx, page, errors = make(p, no_sw=True)
    load_seed(page, kv_today(date.today()), url="/settings")
    page.wait_for_selector("[data-testid=settings-profile]")
    page.evaluate("""() => { const e = new Event('beforeinstallprompt'); e.prompt = () => Promise.resolve(); e.userChoice = Promise.resolve({outcome:'dismissed'}); window.dispatchEvent(e); }""")
    page.get_by_test_id("install-row").wait_for(); page.wait_for_timeout(1500)
    txt = page.get_by_test_id("install-row").inner_text()
    check("install: no 'Works offline' promise while no worker is active", "home screen" in txt and "offline" not in txt.lower())
    b.close()
    b, ctx, page, errors = make(p, ua="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    load_seed(page, kv_today(date.today()), url="/settings")
    page.get_by_test_id("install-row").wait_for()
    page.get_by_test_id("install-row").click()
    page.wait_for_selector("dialog[open]")
    check("install (iPhone): shows the Add to Home Screen steps", "Add to Home Screen" in page.locator("dialog[open]").inner_text() and "Share" in page.locator("dialog[open]").inner_text())
    page.screenshot(path=f"{OUT}/p4-install-ios.png")
    b.close()
    b, ctx, page, errors = make(p, init="window.matchMedia = (q) => ({ matches: q.includes('standalone'), media: q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){}, onchange: null, dispatchEvent(){ return false } });")
    load_seed(page, kv_today(date.today()), url="/settings")
    page.wait_for_selector("[data-testid=settings-profile]")
    page.evaluate("window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), {prompt: () => Promise.resolve(), userChoice: Promise.resolve({outcome:'dismissed'})}))")
    page.wait_for_timeout(300)
    check("install: hidden when already running as an installed app", page.get_by_test_id("install-row").count()==0)
    b.close()

    # ---------------- reminders
    def hide(page, hidden):
        page.evaluate("h => { window.__hidden = h; document.dispatchEvent(new Event('visibilitychange')); }", hidden)
    def run_case(name, day, hhmm, ticks=0, enabled=True, paused=False, hidden=True, perms=("notifications",), expect=None, after_hide_minutes=11):
        y,m,d = map(int, day.split("-")); hh, mm = map(int, hhmm.split(":"))
        t0 = datetime(y,m,d,hh,mm,tzinfo=timezone.utc)
        b, ctx, page, errors = make(p, perms=list(perms), init=NOTE_HOOK, fixed=t0)
        load_seed(page, kv_today(date(y,m,d), ticks_today=ticks, notifications=enabled, pause_today=paused), url="/")
        page.wait_for_selector("text=Today's Habits")
        page.evaluate("navigator.serviceWorker.ready.then(() => true)")
        if hidden:
            hide(page, True)
            page.wait_for_timeout(200)
            check(f"{name}: nothing the moment you step away (grace period)", page.evaluate("window.__notes.length")==0)
            page.clock.set_fixed_time(datetime(y,m,d,hh,mm,tzinfo=timezone.utc).replace(minute=mm) if False else datetime.fromtimestamp(t0.timestamp()+after_hide_minutes*60, tz=timezone.utc))
            hide(page, True)
        else:
            page.clock.set_fixed_time(datetime.fromtimestamp(t0.timestamp()+after_hide_minutes*60, tz=timezone.utc))
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(500)
        notes = page.evaluate("window.__notes")
        if expect is None: check(f"{name}: no reminder", notes==[])
        else:
            check(f"{name}: shows exactly '{expect}'", len(notes)==1 and notes[0]["body"]==expect and notes[0]["title"]=="Iron Mind")
            hide(page, True); hide(page, True); page.wait_for_timeout(300)
            check(f"{name}: not repeated", page.evaluate("window.__notes.length")==1)
            led = json.loads(page.evaluate("localStorage.getItem('ironmind_reminders_sent')"))
            check(f"{name}: remembered for the day", led["date"]==day)
        b.close()

    run_case("morning", "2026-10-14", "09:00", expect="Keep the streak alive today.")
    run_case("evening, 2 to go", "2026-10-14", "19:30", expect="You're close to maintaining today's streak.")
    run_case("evening, 1 to go", "2026-10-14", "19:30", ticks=1, expect="You're 1 task away from maintaining your streak.")
    run_case("outside the windows (2 pm)", "2026-10-14", "14:00", expect=None)
    run_case("already secured", "2026-10-14", "09:00", ticks=2, expect=None)
    run_case("paused today", "2026-10-14", "09:00", paused=True, expect=None)
    run_case("setting off", "2026-10-14", "09:00", enabled=False, expect=None)
    run_case("permission not granted", "2026-10-14", "09:00", perms=(), expect=None)
    run_case("looking at the app", "2026-10-14", "09:00", hidden=False, expect=None)

    # notifications screen: test reminder + honest copy
    b, ctx, page, errors = make(p, perms=["notifications"], init=NOTE_HOOK)
    load_seed(page, kv_today(date.today()), url="/settings/notifications")
    sw = page.get_by_role("switch", name="Reminders"); sw.wait_for()
    check("notifications screen: no test button while off", page.get_by_role("button", name="Show a test reminder").count()==0)
    sw.click()
    page.get_by_role("button", name="Show a test reminder").wait_for()
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.get_by_role("button", name="Show a test reminder").click()
    page.wait_for_function("() => window.__notes.length === 1")
    check("notifications screen: test reminder shown", page.evaluate("window.__notes[0].body").startswith("Reminders are on"))
    t = page.inner_text("main")
    check("notifications screen: states when reminders appear, and the limit", "Morning reminder" in t and "Evening reminder" in t and "open or running in the background" in t)
    page.screenshot(path=f"{OUT}/p5-notifications.png", full_page=True)
    b.close()

    # ---------------- 320px
    b, ctx, page, errors = make(p, viewport=(320,640))
    load_seed(page, kv_today(date.today()), url="/offline")
    page.wait_for_selector("text=You're offline")
    w = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
    check("320px: offline page has no horizontal overflow", w[0]<=w[1])
    page.screenshot(path=f"{OUT}/p6-offline-page.png")
    b.close()

print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
