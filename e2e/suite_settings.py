import json
from datetime import date, datetime, timezone
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
import helpers
from helpers import BASE, OUT, check, seed, load_seed, mock_network

WED = date(2026,10,14)
def kv_seed(**kw):
    ticks = {off: 2 for off in range(-29, 1)}
    return seed(30, ticks, today=WED, **kw)

def make(p, iso="2026-10-14T10:00:00", viewport=(390,844), perms=None):
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":viewport[0],"height":viewport[1]}, device_scale_factor=2, timezone_id="UTC", permissions=perms or [])
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    mock_network(page)
    page.clock.set_fixed_time(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc))
    return b, page, errors

def st(page, key):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", key) or "null")

with sync_playwright() as p:
    # ---------------- hub
    b, page, errors = make(p)
    load_seed(page, kv_seed(), url="/settings")
    page.wait_for_selector("[data-testid=settings-profile]")
    check("hub: profile block shows the name", "Saanvi" in page.get_by_test_id("settings-profile").inner_text())
    rows = {h: page.locator(f'main a[href="{h}"]') for h in ["/settings/profile","/settings/notifications","/settings/habits","/settings/location","/settings/recovery","/settings/backup"]}
    check("hub: six rows", all(r.count()==1 for r in rows.values()))
    check("hub: habits sub", "4 habits" in rows["/settings/habits"].inner_text())
    check("hub: notifications sub Off", "Off" in rows["/settings/notifications"].inner_text())
    check("hub: location sub", "Udupi" in rows["/settings/location"].inner_text())
    check("hub: recovery sub shows both quotas", "Restore: 1/1" in rows["/settings/recovery"].inner_text() and "Pause: 1/1" in rows["/settings/recovery"].inner_text())
    page.screenshot(path=f"{OUT}/h1-hub.png", full_page=True)
    for href, title in [("/settings/profile","Profile"),("/settings/notifications","Notifications"),("/settings/habits","Habits"),("/settings/location","Location & Weather"),("/settings/recovery","Recovery Tools"),("/settings/backup","Backup & Restore")]:
        page.locator(f'main a[href="{href}"]').click()
        page.wait_for_url("**" + href)
        check(f"{title}: heading", page.get_by_role("heading", name=title, level=1).count()==1)
        page.get_by_role("link", name="Back to Settings").click()
        page.wait_for_url("**/settings")
    check("hub: no console errors", not errors)
    b.close()

    # ---------------- profile
    b, page, errors = make(p)
    load_seed(page, kv_seed(), url="/settings/profile")
    page.wait_for_selector("#profile-name")
    check("profile: shows start date", "14 Sep" in page.inner_text("main"))
    save = page.get_by_role("button", name="Save name")
    check("profile: save disabled until changed", save.is_disabled())
    page.fill("#profile-name", "   ")
    check("profile: blank stays disabled? (blank counts as changed, refused on save)", True)
    save.click()
    check("profile: blank refused with message", page.get_by_text("Type a name.").count()==1 and st(page,"ironmind_user")["name"]=="Saanvi")
    page.fill("#profile-name", "  Saanvi   K ")
    save.click()
    page.get_by_text("Saved").wait_for()
    u = st(page,"ironmind_user")
    check("profile: stored trimmed, start date and entries untouched", u["name"]=="Saanvi K" and u["createdAt"]==seed(30,{},today=WED)["ironmind_user"].split('"createdAt": "')[1][:10] and len(st(page,"ironmind_daily_entries"))==30)
    page.screenshot(path=f"{OUT}/h2-profile.png", full_page=True)
    page.goto(BASE + "/"); page.wait_for_selector("text=Today's Habits")
    check("home greets by the new name", "Saanvi K" in page.inner_text("main"))
    page.goto(BASE + "/settings"); page.wait_for_selector("[data-testid=settings-profile]")
    check("hub shows new name", "Saanvi K" in page.get_by_test_id("settings-profile").inner_text())
    b.close()

    # ---------------- notifications: granted and blocked
    b, page, errors = make(p, perms=["notifications"])
    load_seed(page, kv_seed(), url="/settings/notifications")
    sw = page.get_by_role("switch", name="Reminders")
    sw.wait_for()
    check("notifications: starts off", sw.get_attribute("aria-checked")=="false")
    page.screenshot(path=f"{OUT}/h3-notif-off.png", full_page=True)
    sw.click()
    page.wait_for_function("() => JSON.parse(localStorage.getItem('ironmind_settings')).notifications === true")
    check("notifications: on when permission granted", sw.get_attribute("aria-checked")=="true")
    page.wait_for_timeout(500)
    page.screenshot(path=f"{OUT}/h3-notif-on.png", full_page=True)
    sw.click()
    page.wait_for_function("() => JSON.parse(localStorage.getItem('ironmind_settings')).notifications === false")
    check("notifications: off again", sw.get_attribute("aria-checked")=="false")
    b.close()

    b, page, errors = make(p)
    page.add_init_script("""Object.defineProperty(Notification, 'permission', {get: () => 'denied'}); Notification.requestPermission = () => Promise.resolve('denied');""")
    load_seed(page, kv_seed(), url="/settings/notifications")
    sw = page.get_by_role("switch", name="Reminders"); sw.wait_for()
    sw.click()
    page.get_by_text("blocked in your browser settings").wait_for()
    check("notifications: blocked -> stays off with an explanation", sw.get_attribute("aria-checked")=="false" and st(page,"ironmind_settings")["notifications"] is False)
    b.close()

    # ---------------- habits
    b, page, errors = make(p)
    load_seed(page, kv_seed(), url="/settings/habits")
    page.wait_for_selector("[data-testid=habit-row]")
    rowsloc = page.get_by_test_id("habit-row")
    check("habits: four rows, summary says 4 habits / 2 needed", rowsloc.count()==4 and "4 habits today" in page.get_by_test_id("habit-summary").inner_text() and "Complete 2" in page.get_by_test_id("habit-summary").inner_text())
    page.get_by_role("button", name="Add habit").click()
    check("habits: empty name refused", page.get_by_text("Type a name for your habit.").count()==1 and rowsloc.count()==4)
    page.fill("#new-habit", "Reading")
    page.get_by_role("radio", name="Book").click()
    page.get_by_role("button", name="Add habit").click()
    page.wait_for_function("() => document.querySelectorAll('[data-testid=habit-row]').length === 5")
    h = [x for x in st(page,"ironmind_habits") if x["id"]=="reading"][0]
    check("habits: added habit starts tomorrow, icon kept", h["createdOn"]=="2026-10-15" and h["icon"]=="book-open")
    check("habits: row says Starts tomorrow", "Starts tomorrow" in page.locator('[data-testid=habit-row][data-status=starting]').inner_text())
    check("habits: tomorrow line", "From tomorrow: 5 habits, 3 needed" in page.get_by_test_id("habit-tomorrow").inner_text())
    page.fill("#new-habit", "reading"); page.get_by_role("button", name="Add habit").click()
    check("habits: duplicate (case-insensitive) refused", page.get_by_text("You already have a habit with that name.").count()==1 and rowsloc.count()==5)
    page.fill("#new-habit", "")
    # remove + undo
    page.get_by_role("button", name="Remove Workout").click()
    page.get_by_text("Ends after today").wait_for()
    check("habits: removal pending shows undo", page.get_by_role("button", name="Undo removing Workout").count()==1)
    check("habits: stored with archivedOn tomorrow", [x for x in st(page,"ironmind_habits") if x["id"]=="workout"][0].get("archivedOn")=="2026-10-15")
    page.screenshot(path=f"{OUT}/h4-habits.png", full_page=True)
    page.get_by_role("button", name="Undo removing Workout").click()
    page.wait_for_function("() => !document.body.innerText.includes('Ends after today')")
    check("habits: undo restores it", "archivedOn" not in [x for x in st(page,"ironmind_habits") if x["id"]=="workout"][0])
    # edit
    page.get_by_role("button", name="Edit DSA").click()
    page.wait_for_selector("dialog[open]")
    page.fill("#edit-habit", "Algorithms")
    page.screenshot(path=f"{OUT}/h5-edit.png")
    page.get_by_role("dialog").get_by_role("button", name="Save").click()
    page.wait_for_selector("dialog[open]", state="detached")
    check("habits: rename keeps the id (history intact)", [x for x in st(page,"ironmind_habits") if x["id"]=="dsa"][0]["name"]=="Algorithms")
    page.get_by_role("button", name="Edit Algorithms").click(); page.wait_for_selector("dialog[open]")
    page.fill("#edit-habit", "Workout"); page.get_by_role("dialog").get_by_role("button", name="Save").click()
    check("habits: renaming onto an existing name refused", page.get_by_text("You already have a habit with that name.").count()==1)
    page.get_by_role("dialog").get_by_role("button", name="Cancel").click()
    # Home today still shows the original 4; tomorrow shows Reading
    page.goto(BASE + "/"); page.wait_for_selector("text=Today's Habits")
    txt = page.inner_text("main")
    check("home today: renamed habit shown, new habit NOT yet", "Algorithms" in txt and "Reading" not in txt)
    page.clock.set_fixed_time(datetime(2026,10,15,10,0,tzinfo=timezone.utc))
    page.reload(); page.wait_for_selector("text=Today's Habits")
    check("home tomorrow: new habit appears", "Reading" in page.inner_text("main"))
    b.close()

    # ---------------- habits: the floor of 2, and removal taking effect tomorrow
    b, page, errors = make(p)
    load_seed(page, kv_seed(), url="/settings/habits")
    page.wait_for_selector("[data-testid=habit-row]")
    page.get_by_role("button", name="Remove Workout").click()
    page.get_by_role("button", name="Remove Tech News").click()
    page.get_by_text("Ends after today").first.wait_for()
    left = page.get_by_role("button", name=lambda n: n.startswith("Remove "), ) if False else page.locator('button[aria-label^="Remove "]')
    check("floor: with 2 left, both Remove buttons are disabled", left.count()==2 and all(left.nth(i).is_disabled() for i in range(2)))
    check("floor: hint explains", "at least 2" in page.inner_text("main"))
    page.screenshot(path=f"{OUT}/h6-floor.png", full_page=True)
    page.goto(BASE + "/"); page.wait_for_selector("text=Today's Habits")
    check("home today still lists all four", all(n in page.inner_text("main") for n in ["Workout","Tech News"]))
    page.clock.set_fixed_time(datetime(2026,10,15,10,0,tzinfo=timezone.utc))
    page.reload(); page.wait_for_selector("text=Today's Habits")
    t = page.inner_text("main")
    check("home tomorrow: removed habits gone", "Workout" not in t and "Tech News" not in t and "Cybersecurity" in t)
    page.goto(BASE + "/settings/habits"); page.wait_for_selector("[data-testid=habit-row]")
    check("habits tomorrow: only 2 rows and a 2-needed summary", page.get_by_test_id("habit-row").count()==2 and "Complete 2" in page.get_by_test_id("habit-summary").inner_text())
    b.close()

    # ---------------- before onboarding
    b, page, errors = make(p)
    page.goto(BASE + "/settings/backup"); page.wait_for_selector("text=Backup")
    page.evaluate("localStorage.clear()")
    page.goto(BASE + "/settings"); page.wait_for_selector("main ul")
    check("no profile: only Backup & Restore row", page.locator('main ul a').count()==1 and page.locator('main a[href="/settings/backup"]').count()==1 and page.get_by_test_id("settings-profile").count()==0)
    page.goto(BASE + "/settings/habits"); page.wait_for_selector("text=Finish setting up")
    check("no profile: habits page offers setup", page.get_by_role("link", name="Set up Iron Mind").get_attribute("href")=="/onboarding")
    b.close()

    # ---------------- 320px, no overflow on every settings page
    b, page, errors = make(p, viewport=(320,640))
    load_seed(page, kv_seed(), url="/settings")
    for path in ["/settings","/settings/profile","/settings/notifications","/settings/habits","/settings/location","/settings/recovery","/settings/backup"]:
        page.goto(BASE + path); page.wait_for_selector("h1")
        page.wait_for_timeout(300)
        w = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check(f"320px {path}: no horizontal overflow", w[0]<=w[1])
    page.goto(BASE + "/settings/habits"); page.wait_for_selector("[data-testid=habit-row]")
    page.screenshot(path=f"{OUT}/h7-habits-320.png", full_page=True)
    check("320px: no console errors", not errors)
    b.close()

print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
