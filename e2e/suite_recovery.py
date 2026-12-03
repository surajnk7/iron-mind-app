import json, os
from datetime import date, datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
import helpers
from helpers import BASE, OUT, check, seed, load_seed, mock_network

def run_at(p, iso, fn, viewport=(390,844)):
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":viewport[0],"height":viewport[1]}, device_scale_factor=2, timezone_id="UTC")
    page = ctx.new_page()
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    mock_network(page)
    page.clock.set_fixed_time(datetime.fromisoformat(iso).replace(tzinfo=timezone.utc))
    fn(page)
    check(f"[{iso}] no console errors", not errors)
    if errors: print(errors)
    b.close()

def st(page, key):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", key) or "null")

WED = date(2026,10,14)
def streak_seed(today, missed_yesterday=True, **kw):
    ticks = {off: 2 for off in range(-29, 1)}
    if missed_yesterday: ticks.pop(-1); ticks.pop(0)
    return seed(30, ticks, today=today, **kw)

with sync_playwright() as p:
    # ---------------- 1. restore flow from the Home banner
    def t1(page):
        load_seed(page, streak_seed(WED))
        page.wait_for_selector("main [role=alert]")
        banner = page.locator("main [role=alert]")
        check("home: at-risk banner offers Restore streak", banner.get_by_role("link", name="Restore streak").count()==1)
        page.screenshot(path=f"{OUT}/r1-home-banner.png")
        banner.get_by_role("link", name="Restore streak").click()
        page.wait_for_url("**/restore")
        page.wait_for_selector("text=Time remaining")
        check("restore: heading", page.get_by_role("heading", name="Restore Streak").count()==1)
        check("restore: time remaining counts to local midnight (5h 30m)", page.get_by_test_id("time-remaining").inner_text().strip()=="5h 30m")
        check("restore: names the missed day", "Tue 13 Oct" in page.inner_text("main") or "Tuesday" in page.inner_text("main"))
        btn = page.get_by_role("button", name="Restore Streak")
        check("restore: button disabled until a reason is chosen", btn.is_disabled())
        check("restore: hint shown", page.get_by_text("Choose a reason to continue.").count()==1)
        page.screenshot(path=f"{OUT}/r2-restore.png", full_page=True)
        page.get_by_text("Exam", exact=True).click()
        check("restore: enabled after choosing a reason", btn.is_enabled())
        btn.click()
        page.wait_for_selector("text=Streak restored")
        r = st(page, "ironmind_restores")["history"]
        check("restore: stored once with missed date, reason, and a pending compensation", len(r)==1 and r[0]["missedDate"]=="2026-10-13" and r[0]["reason"]=="Exam" and r[0]["usedOn"]=="2026-10-14" and "completedOn" not in (r[0].get("compensation") or {}))
        check("restore: success mentions the weekend session", "Saturday" in page.inner_text("main"))
        page.screenshot(path=f"{OUT}/r3-restore-done.png", full_page=True)
        page.get_by_role("link", name="Continue").click()
        page.wait_for_url(BASE + "/")
        page.wait_for_selector("text=Today")  # home rendered
        check("home: at-risk banner gone after restoring", page.locator("main [role=alert]").count()==0)
        page.goto(BASE + "/settings/recovery"); page.wait_for_selector("#recovery")
        check("settings: restore quota now 0/1", page.get_by_test_id("restore-quota").inner_text().replace(" ","")=="Restore:0/1")
        check("settings: restore row says used and resets", "Resets" in page.get_by_test_id("restore-line").inner_text())
        sess = page.get_by_test_id("weekend-session")
        check("settings: one weekend session listed", sess.count()==1)
        check("settings: can't be completed midweek", sess.get_by_role("button", name="Mark done").count()==0 and "Saturday or Sunday" in sess.inner_text())
        page.screenshot(path=f"{OUT}/r4-settings-recovery.png", full_page=True)
        page.goto(BASE + "/restore"); page.wait_for_selector("h1")
        check("restore again: unavailable, explains and offers Back", page.get_by_text("Time remaining").count()==0 and page.get_by_role("button", name="Back").count()==1)
    run_at(p, "2026-10-14T18:30:00", t1)

    # ---------------- 2. quota already used
    def t2(page):
        used = [{"missedDate":"2026-10-02","usedOn":"2026-10-03","reason":"Travel","compensation":{"dueDate":"2026-10-10"}}]
        kv = streak_seed(WED, restores=used)
        # keep the streak alive across the earlier restored gap
        load_seed(page, kv)
        page.wait_for_selector("main [role=alert]")
        check("home: quota-used banner has no restore button", page.locator("main [role=alert]").get_by_role("link", name="Restore streak").count()==0)
        page.goto(BASE + "/restore"); page.wait_for_selector("h1")
        check("restore (quota used): no timer, Back offered", page.get_by_text("Time remaining").count()==0 and page.get_by_role("button", name="Back").count()==1)
    run_at(p, "2026-10-14T18:30:00", t2)

    # ---------------- 3. nothing to restore + onboarding gate
    def t3(page):
        load_seed(page, streak_seed(WED, missed_yesterday=False))
        page.goto(BASE + "/restore"); page.wait_for_selector("h1")
        check("restore (healthy day): says nothing to restore", "nothing to restore" in page.inner_text("main"))
        page.get_by_role("button", name="Back").click()
        page.wait_for_url(BASE + "/")
        page.evaluate("localStorage.clear()")
        page.goto(BASE + "/restore")
        page.wait_for_url("**/onboarding")
        check("restore before onboarding: gated to /onboarding", True)
        page.goto(BASE + "/pause")
        page.wait_for_url("**/onboarding")
        check("pause before onboarding: gated to /onboarding", True)
    run_at(p, "2026-10-14T18:30:00", t3)

    # ---------------- 4. pause flow from Settings
    def t4(page):
        load_seed(page, streak_seed(WED, missed_yesterday=False), url="/settings/recovery")
        page.wait_for_selector("#recovery")
        check("settings: pause available 1/1", page.get_by_test_id("pause-quota").inner_text().replace(" ","")=="Pause:1/1")
        page.get_by_role("link", name="Pause", exact=True).click()
        page.wait_for_url("**/pause")
        page.wait_for_selector("text=Pause Challenge")
        check("pause: names tomorrow", "Thu 15 Oct" in page.inner_text("main"))
        btn = page.get_by_role("button", name="Activate Pause")
        check("pause: disabled until reason", btn.is_disabled())
        page.screenshot(path=f"{OUT}/p1-pause.png", full_page=True)
        page.get_by_text("Travel", exact=True).click()
        btn.click()
        page.wait_for_selector("text=Pause scheduled")
        pa = st(page, "ironmind_pauses")["history"]
        check("pause: stored for tomorrow with reason", len(pa)==1 and pa[0]["date"]=="2026-10-15" and pa[0]["reason"]=="Travel" and pa[0]["createdOn"]=="2026-10-14")
        page.screenshot(path=f"{OUT}/p2-pause-done.png", full_page=True)
        page.get_by_role("link", name="Return Home").click()
        page.wait_for_url(BASE + "/")
        page.wait_for_selector("main [role=status]")
        check("home: pause-tomorrow banner", "Pause scheduled for tomorrow" in page.inner_text("main"))
        page.goto(BASE + "/settings/recovery"); page.wait_for_selector("#recovery")
        check("settings: pause scheduled line", "Scheduled for Thu 15 Oct" in page.get_by_test_id("pause-line").inner_text())
        check("settings: pause quota 0/1 and no Pause button", page.get_by_test_id("pause-quota").inner_text().replace(" ","")=="Pause:0/1" and page.get_by_role("link", name="Pause", exact=True).count()==0)
        page.goto(BASE + "/pause"); page.wait_for_selector("h1")
        check("pause again: already paused, Back offered", "already paused" in page.inner_text("main") and page.get_by_role("button", name="Activate Pause").count()==0)
        page.screenshot(path=f"{OUT}/p3-pause-already.png", full_page=True)
    run_at(p, "2026-10-14T09:00:00", t4)

    # ---------------- 5. pause limit reached (spec 5.11)
    def t5(page):
        kv = streak_seed(WED, missed_yesterday=False, pause_dates=[date(2026,10,5)])
        load_seed(page, kv, url="/pause")
        page.wait_for_selector("h1")
        check("pause (used): Pause limit reached", page.get_by_role("heading", name="Pause limit reached").count()==1)
        page.screenshot(path=f"{OUT}/p4-pause-limit.png", full_page=True)
        page.get_by_role("button", name="Back").click()
        page.wait_for_url("**/settings/**")  # came from /settings in this session: Back returns there
        check("pause: Back returns to the previous screen", True)
        page.goto(BASE + "/pause"); page.wait_for_selector("h1")
        page.evaluate("history.replaceState(null,'',location.href)")
    run_at(p, "2026-10-14T09:00:00", t5)

    # ---------------- 6. cancel + X navigation
    def t6(page):
        load_seed(page, streak_seed(WED), url="/settings/recovery")
        page.wait_for_selector("#recovery")
        page.get_by_role("link", name="Restore", exact=True).click()
        page.wait_for_url("**/restore"); page.wait_for_selector("text=Time remaining")
        page.get_by_role("button", name="Cancel").click()
        page.wait_for_url("**/settings/**")
        check("restore: Cancel returns to where we came from", True)
        page.get_by_role("link", name="Restore", exact=True).click()
        page.wait_for_url("**/restore"); page.wait_for_selector("text=Time remaining")
        page.get_by_role("button", name="Close").click()
        page.wait_for_url("**/settings/**")
        check("restore: X returns to where we came from", True)
        check("restore: nothing was written by cancelling", st(page, "ironmind_restores")["history"]==[])
    run_at(p, "2026-10-14T18:30:00", t6)

    # ---------------- 7. weekend compensation on Home + Settings
    SAT = date(2026,10,17)
    def comp_seed(today):
        ticks = {off: 2 for off in range(-29, 1)}
        restores = [{"missedDate":"2026-10-12","usedOn":"2026-10-13","reason":"Illness","compensation":{"dueDate":"2026-10-17"}}]
        return seed(40, {(d-today).days: 2 for d in [today - timedelta(days=i) for i in range(0, 40)] if not (d.isoformat()=="2026-10-12")}, today=today, restores=restores)
    def t7(page):
        load_seed(page, comp_seed(SAT))
        page.get_by_text("Weekend session today").wait_for()
        check("saturday home: weekend-session banner", "Weekend session today" in page.inner_text("main"))
        page.screenshot(path=f"{OUT}/c1-home-weekend.png")
        page.get_by_role("button", name="Mark as done").click()
        page.get_by_text("Weekend session today").wait_for(state="detached")
        r = st(page, "ironmind_restores")["history"][0]
        check("saturday: completion stored with today's date", r["compensation"].get("completedOn")=="2026-10-17")
        page.goto(BASE + "/settings/recovery"); page.wait_for_selector("#recovery")
        check("settings: session shows Done", "Done on Sat 17 Oct" in page.get_by_test_id("weekend-session").inner_text())
    run_at(p, "2026-10-17T10:00:00", t7)

    def t8(page):  # Sunday still works from Settings, weekday does not
        load_seed(page, comp_seed(date(2026,10,18)), url="/settings/recovery")
        page.wait_for_selector("#recovery")
        check("sunday: Mark done available", page.get_by_role("button", name="Mark done").count()==1)
        page.get_by_role("button", name="Mark done").click()
        page.wait_for_selector("text=Done on Sun 18 Oct")
        check("sunday: completion stored", st(page, "ironmind_restores")["history"][0]["compensation"].get("completedOn")=="2026-10-18")
    run_at(p, "2026-10-18T10:00:00", t8)

    def t9(page):
        load_seed(page, comp_seed(date(2026,10,15)), url="/settings/recovery")
        page.wait_for_selector("#recovery")
        row = page.get_by_test_id("weekend-session")
        check("thursday: pending, not completable, tells when", row.get_by_role("button").count()==0 and "Due Sat 17 Oct" in row.inner_text())
        page.goto(BASE + "/"); page.wait_for_selector("text=Today")
        check("thursday: no weekend banner on Home", "Weekend session" not in page.inner_text("main"))
    run_at(p, "2026-10-15T10:00:00", t9)

    # ---------------- 8. no horizontal overflow on narrow screens
    def t10(page):
        for url, ready in [("/restore","text=Time remaining"),("/settings/recovery","#recovery")]:
            load_seed(page, streak_seed(WED), url=url)
            page.wait_for_selector(ready)
            w = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
            check(f"320px {url}: no horizontal overflow", w[0]<=w[1])
        page.screenshot(path=f"{OUT}/n1-settings-320.png", full_page=True)
        load_seed(page, streak_seed(WED), url="/pause"); page.wait_for_selector("text=Pause Challenge")
        w = page.evaluate("[document.documentElement.scrollWidth, document.documentElement.clientWidth]")
        check("320px /pause: no horizontal overflow", w[0]<=w[1])
    run_at(p, "2026-10-14T18:30:00", t10, viewport=(320,640))

print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
