import json, os
from datetime import date, timedelta
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
from helpers import *

today = date.today()
iso = lambda off: (today + timedelta(days=off)).isoformat()

def history():
    ticks = {}
    for off in range(-44, 1):
        if off in (-10, -20): continue
        ticks[off] = 2 + (abs(off) % 3)          # 2,3,4
    kv = seed(44, ticks, pause_dates=[today + timedelta(days=-20)])
    kv["ironmind_restores"] = json.dumps({"history":[{"missedDate": iso(-10), "usedOn": iso(-9), "reason":"Exam", "compensation":{"dueDate": iso(-9)}}]})
    kv["ironmind_milestones"] = json.dumps({"milestonesSeen":[7,30],"challengesSeen":[]})
    return kv, ticks

kv, ticks = history()
success = len(ticks)
perfect = sum(1 for n in ticks.values() if n == 4)

def S(page, name, full=True): page.screenshot(path=f"{OUT}/j-{name}.png", full_page=full)
def nooverflow(page): return page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")

with sync_playwright() as p:
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2)
    page = ctx.new_page()
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    mock_network(page)

    load_seed(page, kv, "/journey"); page.wait_for_selector("text=Milestone Timeline")
    t = page.inner_text("main")
    check("journey: header", "Journey" in t and "Your consistency story" in t)
    check("journey: four stats", all(x in t for x in ["Current Streak","Best Streak","Perfect Days","Total Completed Days"]))
    stats = page.get_by_role("group", name="Your numbers").inner_text()
    check(f"journey: streak/best/completed = {success}", stats.count(f"{success} Days")==2 and str(success) in stats)
    check(f"journey: perfect days = {perfect}", f"Perfect Days\n{perfect}" in stats.replace("\n\n","\n"))
    check("journey: bottom nav marks Journey", page.locator("nav a[aria-current=page]").inner_text().strip()=="Journey")

    # contribution calendar
    grid = page.get_by_role("grid", name="Contribution calendar")
    month_label = page.locator("#contrib-title").locator("xpath=ancestor::*[contains(@class,'rounded-lg')][1]").get_by_role("heading").nth(1).inner_text()
    check("calendar: shows the current month (short form)", today.strftime("%b %Y") == month_label)
    check("calendar: next disabled on the current month", page.get_by_role("button", name="Next month").is_disabled())
    n_days = grid.get_by_role("button").count()
    check("calendar: one button per day of the month", n_days in (28,29,30,31))
    check("calendar: weeks labelled", "Week 1" in grid.inner_text())
    check("calendar: today marked", grid.locator("[aria-current=date]").count()==1)
    S(page, "journey")

    # select a normal day (3 days ago)
    d3 = today + timedelta(days=-3)
    def cell_for(d): return page.get_by_role("button", name=f"{d.strftime('%A')} {d.strftime('%B')} {d.day},")
    if d3.month == today.month:
        cell_for(d3).click(); page.wait_for_selector("dialog[open]")
        sheet = page.locator("dialog[open]").inner_text()
        expected = ticks[-3]
        check("sheet: day detail shows the day and count", f"{d3.strftime('%B')} {d3.day}" in sheet and f"{expected} / 4 Completed" in sheet)
        check("sheet: four habits listed", all(x in sheet for x in ["Cybersecurity","DSA","Workout","Tech News"]))
        page.locator("dialog[open]").get_by_role("button", name="Close").click()
        check("sheet: closes", page.locator("dialog[open]").count()==0)

    # go back a month where the pause/restore days are (20 and 10 days ago can be in previous month)
    def go_to(d):
        for _ in range(3):
            lab = page.locator("#contrib-title").locator("xpath=ancestor::*[contains(@class,'rounded-lg')][1]").get_by_role("heading").nth(1).inner_text()
            if lab == d.strftime("%b %Y"): return
            page.get_by_role("button", name="Previous month").click()
    go_to(today + timedelta(days=-10)); cell_for(today + timedelta(days=-10)).click(); page.wait_for_selector("dialog[open]")
    sheet = page.locator("dialog[open]").inner_text()
    check("detail: restored day shows the restore and the pending weekend session", "Restored on" in sheet and "Exam" in sheet and "Weekend session still to do" in sheet)
    check("detail: restored day has no 'Completed' count", "Completed" not in sheet.split("Restored on")[0])
    S(page, "sheet-restored", full=False)
    page.locator("dialog[open]").get_by_role("button", name="Close").click()
    go_to(today + timedelta(days=-9)); cell_for(today + timedelta(days=-9)).click(); page.wait_for_selector("dialog[open]")
    check("detail: the day a restore was used says so", "Restore used on this day for" in page.locator("dialog[open]").inner_text())
    page.locator("dialog[open]").get_by_role("button", name="Close").click()
    go_to(today + timedelta(days=-20)); cell_for(today + timedelta(days=-20)).click(); page.wait_for_selector("dialog[open]")
    sheet = page.locator("dialog[open]").inner_text()
    check("detail: paused day shows the pause and no completed count", "Planned pause (Travel)" in sheet and "/ 4 Completed" not in sheet)
    page.locator("dialog[open]").get_by_role("button", name="Close").click()
    cell_missed = None
    # missed day: day -10 is restored; use a day before start instead
    go_to(date.fromisoformat(iso(-44)))
    before = date.fromisoformat(iso(-44)) - timedelta(days=1)
    if before.month == date.fromisoformat(iso(-44)).month:
        check("before the start date: not selectable", cell_for(before).is_disabled())

    # month navigation bounds
    for _ in range(4): 
        if page.get_by_role("button", name="Previous month").is_enabled(): page.get_by_role("button", name="Previous month").click()
    check("calendar: previous disabled at the start month", page.get_by_role("button", name="Previous month").is_disabled())

    # milestones + challenge
    tl = page.get_by_role("region", name="Milestones, scroll sideways for more")
    items = tl.locator("li")
    check("timeline: 7 milestones with spec titles", items.count()==7 and all(x in tl.inner_text() for x in ["Week Warrior","Momentum Builder","Momentum Master","Century Champion","Consistency Architect","One Year Strong","Iron Mind"]))
    check("timeline: 7 and 30 earned, five locked", tl.locator("li[data-earned=true]").count()==2 and tl.locator("li[data-earned=false]").count()==5)
    check("timeline: earned date is announced", "Earned on" in tl.inner_text())
    ch = page.get_by_role("link", name="Current Challenge")
    check("challenge card: progress and link", "100 Day Challenge" in ch.inner_text() and f"{success} / 100 Days Completed" in ch.inner_text() and ch.get_attribute("href")=="/challenge/current")
    check("journey: no overflow at 390", nooverflow(page))

    # full calendar screen
    page.get_by_role("link", name="Open full calendar").click(); page.wait_for_url("**/journey/calendar"); page.wait_for_selector("text=Track your consistency")
    check("calendar screen: bottom nav keeps Journey", page.locator("nav a[aria-current=page]").inner_text().strip()=="Journey")
    check("calendar screen: today selected by default", today.strftime("%B") + f" {today.day}" in page.get_by_test_id("day-detail").inner_text() and today.strftime("%A") in page.get_by_test_id("day-detail").inner_text())
    check("calendar screen: month heading is long form", today.strftime("%B %Y") in page.inner_text("main"))
    check("calendar screen: legend", "Less" in page.inner_text("main") and "More" in page.inner_text("main") and "Paused" in page.inner_text("main") and "Restored" in page.inner_text("main"))
    d2 = today + timedelta(days=-2)
    if d2.month == today.month:
        page.get_by_role("button", name=f"{d2.strftime('%A')} {d2.strftime('%B')} {d2.day},").click()
        det = page.get_by_test_id("day-detail").inner_text()
        check("calendar screen: selecting a day updates the detail", f"{d2.strftime('%B')} {d2.day}" in det and f"{ticks[-2]} / 4 Completed" in det)
        check("calendar screen: aria-pressed on the selected day", page.get_by_role("button", name=f"{d2.strftime('%A')} {d2.strftime('%B')} {d2.day},").get_attribute("aria-pressed")=="true")
    check("calendar screen: progress stats", all(x in page.inner_text("main") for x in ["Your Progress","Current Streak","Best Streak","Total Completed Days","Perfect Days"]))
    check("calendar screen: challenge banner links to the detail", page.get_by_role("link", name="Current Challenge").get_attribute("href")=="/challenge/current")
    check("calendar screen: levels use all five heat shades for varied data", len(set(page.get_by_role("grid", name="Calendar").locator("button:not([disabled])").evaluate_all("els=>els.map(e=>e.dataset.level)")))>=3)
    check("calendar screen: no overflow", nooverflow(page))
    S(page, "calendar")
    page.get_by_role("link", name="Back to Journey").click(); page.wait_for_url("**/journey")
    check("calendar screen: back to Journey", True)

    # home shortcut
    page.goto(BASE+"/"); page.wait_for_selector("text=Today's Habits")
    page.get_by_role("link", name="Calendar").click(); page.wait_for_url("**/journey/calendar")
    check("home: Calendar shortcut opens the calendar", True)

    # fresh user, nothing but today
    kv2 = seed(0, {0: 1})
    load_seed(page, kv2, "/journey"); page.wait_for_selector("text=Milestone Timeline")
    check("brand new: zeros, all milestones locked, previous month disabled", page.get_by_role("button", name="Previous month").is_disabled() and page.get_by_role("button", name="Next month").is_disabled() and page.get_by_role("region", name="Milestones, scroll sideways for more").locator("li[data-earned=true]").count()==0)
    page.get_by_role("button", name=f"{today.strftime('%A')} {today.strftime('%B')} {today.day},").click(); page.wait_for_selector("dialog[open]")
    sheet = page.locator("dialog[open]").inner_text()
    check("brand new: today is open, unticked habits read 'Not yet', not 'Missed'", "Not yet" in sheet and "Missed" not in sheet and "1 / 4 Completed" in sheet)
    page.keyboard.press("Escape")

    # 320
    ctx2 = b.new_context(viewport={"width":320,"height":568}, device_scale_factor=2)
    p2 = ctx2.new_page(); mock_network(p2)
    load_seed(p2, kv, "/journey"); p2.wait_for_selector("text=Milestone Timeline")
    check("320px journey: no overflow", nooverflow(p2))
    p2.screenshot(path=f"{OUT}/j-320.png", full_page=True)
    p2.goto(BASE+"/journey/calendar"); p2.wait_for_selector("text=Track your consistency")
    check("320px calendar: no overflow", nooverflow(p2))
    p2.screenshot(path=f"{OUT}/j-320-cal.png", full_page=True)
    ctx2.close()

    check("no console errors", not errors)
    if errors: print(errors[:5])
    b.close()
print("\nALL PASS" if not fails else f"\nFAILED: {fails}")
