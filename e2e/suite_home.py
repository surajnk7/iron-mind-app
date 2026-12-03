import json, os, sys
from datetime import date, timedelta
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch

BASE = os.environ.get("IRONMIND_URL", "http://localhost:3125")
OUT = os.environ.get("OUT", ".")
fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

GEO = {"results":[{"id":1277333,"name":"Udupi","admin1":"Karnataka","country":"India","latitude":13.34,"longitude":74.74},{"id":2,"name":"Udupi Town","admin1":"Karnataka","country":"India","latitude":13.3,"longitude":74.7}]}
WEATHER = {"current":{"temperature_2m":27.6,"weather_code":0,"is_day":1}}

def mock_network(page):
    page.route("**/geocoding-api.open-meteo.com/**", lambda r: r.fulfill(json=GEO, headers={"access-control-allow-origin":"*"}))
    page.route("**/api.open-meteo.com/**", lambda r: r.fulfill(json=WEATHER, headers={"access-control-allow-origin":"*"}))

def seed(days_ago_start, ticks, pause_dates=(), challenge=True, habits=("cybersecurity","dsa","workout","tech-news"), name="Saanvi", location=True):
    """ticks: dict offset_from_today -> count (offset 0 = today)."""
    today = date.today()
    start = today - timedelta(days=days_ago_start)
    names = {"cybersecurity":("Cybersecurity","shield"),"dsa":("DSA","code"),"workout":("Workout","dumbbell"),"tech-news":("Tech News","newspaper")}
    entries=[]
    for off,n in sorted(ticks.items()):
        entries.append({"date":(today+timedelta(days=off)).isoformat(),"completedHabitIds":list(habits[:n])})
    pauses=[{"date":d.isoformat(),"reason":"Travel","createdOn":(d-timedelta(days=1)).isoformat()} for d in pause_dates]
    kv={
      "ironmind_user":{"name":name,"createdAt":start.isoformat()},
      "ironmind_habits":[{"id":h,"name":names[h][0],"icon":names[h][1],"isDefault":True,"createdOn":start.isoformat()} for h in habits],
      "ironmind_daily_entries":[e for e in entries if e["completedHabitIds"]],
      "ironmind_challenge":{"starts":[{"tier":100,"startedOn":start.isoformat()}] if challenge else []},
      "ironmind_milestones":{"milestonesSeen":[],"challengesSeen":[]},
      "ironmind_restores":{"history":[]},"ironmind_pauses":{"history":pauses},
      "ironmind_settings":{"notifications":False,"weather":location,"location":"Udupi" if location else None,"latitude":13.34 if location else None,"longitude":74.74 if location else None},
      "ironmind_news_preferences":{"AI":True,"Cybersecurity":True,"Programming":True,"Cloud":True,"Startups":True},
      "ironmind_meta":{"schemaVersion":1,"updatedAt":"2026-01-01T00:00:00Z"},
    }
    return {k: json.dumps(v) for k,v in kv.items()}

def load_seed(page, kv, url="/"):
    page.goto(BASE + "/settings/backup"); page.wait_for_selector("text=Backup")
    page.evaluate("kv => { localStorage.clear(); for (const [k,v] of Object.entries(kv)) localStorage.setItem(k,v); }", kv)
    page.goto(BASE + url)

with sync_playwright() as p:
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2)
    page = ctx.new_page()
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    mock_network(page)

    # ---------- ONBOARDING
    page.goto(BASE + "/")
    page.wait_for_url("**/onboarding")
    page.wait_for_selector("text=Welcome to Iron Mind")
    page.screenshot(path=f"{OUT}/o1-welcome.png")
    check("welcome: restore link goes to settings", page.get_by_role("link", name="Restore from a backup").get_attribute("href")=="/settings")
    page.get_by_role("button", name="Get started").click()

    page.wait_for_selector("text=What should we call you?")
    cont = page.get_by_role("button", name="Continue")
    check("name: continue disabled when empty", cont.is_disabled())
    check("name: heading has focus", page.evaluate("document.activeElement.tagName")=="INPUT" or page.evaluate("document.activeElement.tagName")=="H1")
    page.fill("#name", "  Saanvi  ")
    page.screenshot(path=f"{OUT}/o2-name.png")
    cont.click()

    page.wait_for_selector("text=Enable notifications?")
    page.screenshot(path=f"{OUT}/o3-notifications.png")
    page.get_by_role("button", name="Not now").click()

    page.wait_for_selector("text=Enable location & weather?")
    check("location: skip label", page.get_by_role("button", name="Continue without weather").count()==1)
    page.fill("input[type=search]", "Udupi")
    page.wait_for_selector("text=Karnataka, India")
    page.screenshot(path=f"{OUT}/o4-location.png")
    page.get_by_role("button", name="Udupi Karnataka, India").first.click()
    page.wait_for_selector("[data-testid=selected-place]")
    check("location: place chosen", "Udupi" in page.locator("[data-testid=selected-place]").inner_text())
    page.get_by_role("button", name="Continue").click()

    page.wait_for_selector("text=Choose your habits")
    page.screenshot(path=f"{OUT}/o5-habits.png")
    check("habits: 4 selected by default", "4 selected" in page.inner_text("body"))
    for h in ["Cybersecurity","DSA","Workout"]:
        page.get_by_role("checkbox", name=h).click()
    check("habits: 1 selected blocks continue", page.get_by_role("button", name="Continue").is_disabled() and "Pick at least 2" in page.inner_text("body"))
    page.fill("#custom-habit", "dsa")
    page.get_by_role("button", name="Add habit").click()
    check("habits: duplicate name refused", "already have a habit" in page.inner_text("body"))
    page.fill("#custom-habit", "Reading")
    page.get_by_role("radio", name="Book").click()
    page.get_by_role("button", name="Add habit").click()
    check("habits: custom added, 2 selected, continue enabled", "2 selected" in page.inner_text("body") and page.get_by_role("button", name="Continue").is_enabled())
    page.get_by_role("checkbox", name="Cybersecurity").click()
    page.get_by_role("checkbox", name="DSA").click()   # 4 again
    page.screenshot(path=f"{OUT}/o5b-habits-custom.png", full_page=True)
    page.get_by_role("button", name="Continue").click()

    page.wait_for_selector("text=Start the 100 Day Challenge?")
    check("challenge: needs a choice", page.get_by_role("button", name="Continue").is_disabled())
    page.get_by_role("radio", name="Start now").click()
    page.screenshot(path=f"{OUT}/o6-challenge.png")
    page.get_by_role("button", name="Continue").click()

    page.wait_for_selector("text=You're all set, Saanvi")
    page.screenshot(path=f"{OUT}/o7-ready.png")
    page.get_by_role("button", name="Go to Home").click()
    page.wait_for_url(BASE + "/")
    page.wait_for_selector("text=Today's Habits")

    # ---------- HOME (fresh)
    st = page.evaluate("({u: JSON.parse(localStorage.getItem('ironmind_user')), h: JSON.parse(localStorage.getItem('ironmind_habits')), s: JSON.parse(localStorage.getItem('ironmind_settings')), c: JSON.parse(localStorage.getItem('ironmind_challenge'))})")
    check("stored: user name trimmed", st["u"]["name"]=="Saanvi")
    check("stored: 4 habits start today", len(st["h"])==4 and all(h["createdOn"]==st["u"]["createdAt"] for h in st["h"]))
    check("stored: settings from onboarding", st["s"]["location"]=="Udupi" and st["s"]["weather"] is True and st["s"]["notifications"] is False)
    check("stored: 100 challenge started", st["c"]["starts"][0]["tier"]==100)
    page.wait_for_selector("text=28°C")
    check("home: location + weather line", "Udupi" in page.inner_text("header") and "28°C" in page.inner_text("header"))
    check("home: greeting + name", "Saanvi" in page.inner_text("header") and ("Good" in page.inner_text("header")))
    pills = page.locator("[aria-label='This week'] > div")
    check("home: 7 week days, exactly one today", pills.count()==7 and page.locator("[aria-label='This week'] [aria-current=date]").count()==1)
    first = pills.nth(0).get_attribute("aria-label")
    check("home: week starts Monday", first.startswith("Monday"))
    check("home: streak 0, 0 / 100", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext")=="0 day streak, 0 of 100 days")
    check("home: requirement message", "2 more habits keep your streak today." in page.inner_text("body"))
    page.screenshot(path=f"{OUT}/h1-fresh.png", full_page=True)

    cb = page.get_by_role("checkbox")
    check("home: 4 habit cards, Reading custom one", page.get_by_role("checkbox", name="Reading").count()==1 and cb.count()==4)
    page.get_by_role("checkbox", name="Reading").click()
    check("home: 1 of 4, message updates", "0 / 4" not in page.inner_text("body") and "1 / 4 completed" in page.inner_text("body") and "1 more habit keeps" in page.inner_text("body"))
    page.get_by_role("checkbox", name="Tech News").click()
    page.wait_for_selector("text=streak is secured")
    check("home: second tick -> streak 1", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext")=="1 day streak, 1 of 100 days")
    page.screenshot(path=f"{OUT}/h2-met.png", full_page=True)
    page.get_by_role("checkbox", name="Tech News").click()   # un-tick
    check("home: un-tick allowed, streak back to 0", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext")=="0 day streak, 0 of 100 days")
    page.get_by_role("checkbox", name="Tech News").click()
    page.reload(); page.wait_for_selector("text=Today's Habits")
    check("home: survives reload", page.get_by_role("checkbox", name="Tech News").get_attribute("aria-checked")=="true" and "1 day streak" in page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext"))
    check("onboarded user visiting /onboarding goes Home", (page.goto(BASE+"/onboarding"), page.wait_for_url(BASE+"/"), True)[2])

    # ---------- states
    def banner_state(name, kv, needle, shot=None):
        load_seed(page, kv)
        page.wait_for_selector("text=Today's Habits")
        txt = page.inner_text("body")
        check(name, needle in txt)
        if shot: page.screenshot(path=f"{OUT}/{shot}.png", full_page=True)

    # at risk: 12-day streak ending day before yesterday, yesterday missed
    banner_state("at-risk banner", seed(20, {i:3 for i in range(-13,-1)}), "You missed yesterday", "h3-at-risk")
    page.evaluate("1")
    check("at-risk: streak held at 12", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext").startswith("12 day streak"))
    # paused today
    banner_state("paused banner + disabled habits", seed(20, {i:3 for i in range(-13,0)}, pause_dates=[date.today()]), "Planned pause today", "h4-paused")
    check("paused: habits disabled", page.get_by_role("checkbox").first.get_attribute("aria-disabled")=="true")
    before = page.evaluate("localStorage.getItem('ironmind_daily_entries')")
    page.get_by_role("checkbox").first.click(force=True)
    check("paused: click does not record a tick", page.evaluate("localStorage.getItem('ironmind_daily_entries')")==before)
    # pause scheduled for tomorrow
    banner_state("pause-tomorrow banner", seed(20, {i:3 for i in range(-13,0)}, pause_dates=[date.today()+timedelta(days=1)]), "Pause scheduled for tomorrow")
    # healthy streak: no banner
    load_seed(page, seed(20, {i:3 for i in range(-13,0)})); page.wait_for_selector("text=Today's Habits")
    check("no banner on a healthy day", page.locator("main [role=alert], main [role=status]:has-text('missed'), main [role=status]:has-text('Planned pause'), main [role=status]:has-text('Pause scheduled')").count()==0)
    page.screenshot(path=f"{OUT}/h5-streak13.png", full_page=True)
    # no location -> no location/weather in header, quick link says Add place
    load_seed(page, seed(5, {-1:3}, location=False)); page.wait_for_selector("text=Today's Habits")
    check("no location: header has no pin line", "Udupi" not in page.inner_text("header"))
    check("no location: quick link invites adding", "Add place" in page.inner_text("body"))
    # completed 100: offered 200
    load_seed(page, seed(100, {i:3 for i in range(-100,0)})); page.wait_for_selector("text=Today's Habits")
    txt=page.inner_text("body")
    check("100 done: gauge shows next tier offer", "Start the 200 Day Challenge" in txt)
    page.screenshot(path=f"{OUT}/h6-tier-done.png", full_page=True)

    # ---------- scenes
    for hour, scene, white in [(8,"morning",False),(14,"afternoon",False),(19,"evening",False),(23,"night",True)]:
        c2 = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2)
        pg = c2.new_page(); mock_network(pg)
        pg.clock.set_fixed_time(date.today().isoformat()+f"T{hour:02d}:30:00")
        load_seed(pg, seed(20, {i:3 for i in range(-5,0)}))
        pg.wait_for_selector("text=Today's Habits")
        src = pg.locator("header img").first.get_attribute("src")
        greet = pg.inner_text("header")
        check(f"scene {scene}: image + greeting", scene in src and ("Good "+scene.capitalize() if scene!="night" else "Good Night") in greet)
        col = pg.evaluate("getComputedStyle(document.querySelector('header h1').parentElement.parentElement).color")
        check(f"scene {scene}: text colour {'white' if white else 'navy'}", (col=="rgb(255, 255, 255)")==white)
        pg.screenshot(path=f"{OUT}/sc-{scene}.png", clip={"x":0,"y":0,"width":390,"height":330})
        c2.close()

    # ---------- shortcuts + settings location
    load_seed(page, seed(20, {i:3 for i in range(-5,0)})); page.wait_for_selector("text=Today's Habits")
    page.get_by_role("link", name="Location").click()
    page.wait_for_selector("text=Location & Weather")
    check("shortcut: location -> settings location card", "/settings/location" in page.url and page.locator("#location").count()==1)
    page.get_by_role("button", name="Change").click()
    page.fill("input[type=search]", "Udupi")
    page.wait_for_selector("text=Udupi Town")
    page.get_by_role("button", name="Udupi Town Karnataka, India").click()
    check("settings: place saved", json.loads(page.evaluate("localStorage.getItem('ironmind_settings')"))["location"]=="Udupi Town")

    # ---------- layout
    for w in (320, 360, 390, 430):
        page.set_viewport_size({"width":w,"height":800})
        for path in ("/", "/onboarding", "/settings", "/settings/habits", "/settings/location", "/settings/recovery", "/settings/notifications", "/settings/profile", "/settings/backup"):
            page.goto(BASE+path); page.wait_for_selector("h1")
            ow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
            if ow>0: check(f"no overflow {path} @ {w}", False)
    check("no horizontal overflow anywhere", not [f for f in fails if f.startswith("no overflow")])
    page.set_viewport_size({"width":320,"height":700}); load_seed(page, seed(20, {i:3 for i in range(-13,-1)})); page.wait_for_selector("text=Today's Habits")
    page.screenshot(path=f"{OUT}/h7-320.png", full_page=True)

    real = [e for e in errors if "Failed to load resource" not in e]
    check("no console/page errors", not real)
    if real: print(real[:6])
    b.close()
print("FAILED:", fails) if fails else print("ALL PASS")
sys.exit(1 if fails else 0)
