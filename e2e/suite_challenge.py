import re
import json, os
from datetime import date, timedelta
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
from helpers import *

def run(n, k=2): return {i: k for i in range(-n+1, 1)}   # n days ending today
def S(page, name): page.screenshot(path=f"{OUT}/ch-{name}.png", full_page=True)

with sync_playwright() as p:
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2)
    page = ctx.new_page()
    errors=[]
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    mock_network(page)
    seen = lambda *d: json.dumps({"milestonesSeen": list(d), "challengesSeen": []})

    # ---- active 24/100
    kv = seed(30, run(24)); kv["ironmind_milestones"]=seen(7)
    load_seed(page, kv, "/challenge"); page.wait_for_selector("text=Next Challenges")
    t = page.inner_text("main")
    check("list: intro copy", "Take on bigger goals, one step at a time." in t and "unlock the next level" in t)
    check("list: current card", "Current Challenge" in t and "100 Days Challenge" in t and "24 / 100 Days" in t and "Build habits. Create change." in t)
    check("list: ring shows 24%", "24%" in t)
    check("list: three locked rows visible with taglines", all(x in t for x in ["200 Days Challenge","365 Days Challenge","1000 Days Challenge","Deeper habits. Stronger you.","Make it a lifestyle.","The ultimate transformation."]))
    check("list: motivating unlock hints", "Unlocks in 76 days" in t and "Unlocks after the 200 Day Challenge" in t and "Unlocks after the 365 Day Challenge" in t)
    check("list: locked rows have no Start button", page.get_by_role("button", name="Start 200 Day Challenge").count()==0)
    check("list: bottom nav marks Challenge", page.locator("nav a[aria-current=page]").inner_text().strip()=="Challenge")
    check("list: no overflow", page.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    S(page, "list-active")
    page.get_by_role("link", name=re.compile("Current Challenge.*100 Days Challenge")).click()
    page.wait_for_url("**/challenge/current"); page.wait_for_selector("text=100 Day Wall")
    t = page.inner_text("main")
    check("detail: title + tagline", "Current Challenge" in t and "Small steps. Big changes." in t)
    check("detail: gauge 24 / 100", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext")=="24 of 100 days")
    check("detail: four stats", all(x in t for x in ["Current Streak","24 Days","Perfect Days","Restores Used","Pauses Used"]))
    wall = page.get_by_test_id("day-wall")
    check("detail: wall has 100 circles, 24 done", wall.locator("span").count()==100 and wall.locator("[data-state=done]").count()==24)
    check("detail: today's circle is 24", wall.locator("[data-today=true]").inner_text()=="24")
    check("detail: wall is one labelled image", "24 of 100 days completed" in wall.get_attribute("aria-label"))
    check("detail: completed meta", "24 / 100 completed" in t)
    check("detail: upcoming milestones use spec titles", all(x in t for x in ["Day 30","Momentum Builder","Day 50","Momentum Master","Day 100","Century Champion"]))
    check("detail: tab stays Challenge", page.locator("nav a[aria-current=page]").inner_text().strip()=="Challenge")
    check("detail: no overflow", page.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    S(page, "detail")
    page.get_by_role("link", name="Back to challenges").click(); page.wait_for_url("**/challenge")
    page.get_by_role("link", name=re.compile("Current Challenge.*100 Days Challenge")).click(); page.wait_for_selector("text=100 Day Wall")
    page.get_by_role("link", name="Continue Journey").click(); page.wait_for_url(BASE+"/")
    check("detail: Continue Journey goes Home", True)

    # ---- today not ticked yet: today's circle is the next one
    kv = seed(30, {i:2 for i in range(-23,0)}); kv["ironmind_milestones"]=seen(7)
    load_seed(page, kv, "/challenge/current"); page.wait_for_selector("text=100 Day Wall")
    wall = page.get_by_test_id("day-wall")
    check("detail: before ticking, today is the next circle (24) and 23 done", wall.locator("[data-state=done]").count()==23 and wall.locator("[data-today=true]").inner_text()=="24")

    # ---- no challenge selected -> start
    kv = seed(5, run(3), challenge=False)
    load_seed(page, kv, "/challenge"); page.wait_for_selector("text=No challenge selected")
    t = page.inner_text("main")
    check("empty: message + CTA", "Start the 100 Day Challenge" in t and page.get_by_role("button", name="Start 100 Day Challenge").count()==1)
    check("empty: 100 is startable in the list, others locked", page.get_by_role("button", name="Start 100 Day Challenge").count()==1 and "Unlocks after the 100 Day Challenge" in t)
    S(page, "list-empty")
    page.get_by_role("button", name="Start 100 Day Challenge").first.click()
    page.wait_for_url("**/challenge/current"); page.wait_for_selector("text=100 Day Wall")
    check("empty: started, stored, wall shows the 3 days already earned", any(s["tier"]==100 for s in json.loads(page.evaluate("localStorage.getItem('ironmind_challenge')"))["starts"]) and page.get_by_test_id("day-wall").locator("[data-state=done]").count()==3)

    # ---- no active challenge: detail redirects
    kv = seed(5, run(3), challenge=False)
    load_seed(page, kv, "/challenge/current"); page.wait_for_url("**/challenge")
    check("detail redirects to the list when nothing is active", True)

    # ---- completed 100 -> start 200 (continuity)
    kv = seed(105, run(100)); kv["ironmind_milestones"]=seen(7,30,50,100); kv["ironmind_milestones"]=json.dumps({"milestonesSeen":[7,30,50,100],"challengesSeen":[100]})
    load_seed(page, kv, "/challenge"); page.wait_for_selector("text=Next Challenges")
    t = page.inner_text("main")
    check("after 100: completed section", "Completed" in t and "Completed on" in t and "100 Days Challenge" in t)
    check("after 100: nothing active, 200 ready", "Ready for the next level" in t and page.get_by_role("button", name="Start 200 Day Challenge").count()>=1)
    S(page, "list-completed")
    page.get_by_role("button", name="Start 200 Day Challenge").first.click()
    page.wait_for_url("**/challenge/current"); page.wait_for_selector("text=200 Day Wall")
    t = page.inner_text("main")
    check("after 100: 200 challenge reads 100 / 200 (streak carries over)", page.get_by_role("progressbar", name="Challenge progress").get_attribute("aria-valuetext")=="100 of 200 days" and "200 Days Challenge" in t)
    check("wall pager: Days 1–100 first, 100 done", "Days 1–100" in t and page.get_by_test_id("day-wall").locator("[data-state=done]").count()==100)
    page.get_by_role("button", name="Next 100 days").click()
    t = page.inner_text("main")
    check("wall pager: Days 101–200, none done, 100 circles", "Days 101–200" in t and page.get_by_test_id("day-wall").locator("[data-state=done]").count()==0 and page.get_by_test_id("day-wall").locator("span").count()==100)
    check("wall pager: Next disabled on the last block", page.get_by_role("button", name="Next 100 days").is_disabled())
    S(page, "detail-200")

    # ---- 320px
    ctx2 = b.new_context(viewport={"width":320,"height":568}, device_scale_factor=2)
    p2 = ctx2.new_page(); mock_network(p2)
    kv = seed(30, run(24)); kv["ironmind_milestones"]=seen(7)
    load_seed(p2, kv, "/challenge"); p2.wait_for_selector("text=Next Challenges")
    check("320px list: no overflow", p2.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    p2.screenshot(path=f"{OUT}/ch-320-list.png", full_page=True)
    p2.goto(BASE+"/challenge/current"); p2.wait_for_selector("text=100 Day Wall")
    check("320px detail: no overflow", p2.evaluate("document.documentElement.scrollWidth<=window.innerWidth"))
    p2.screenshot(path=f"{OUT}/ch-320-detail.png", full_page=True)
    ctx2.close()

    # ---- Home link
    kv = seed(105, run(100)); kv["ironmind_milestones"]=json.dumps({"milestonesSeen":[7,30,50,100],"challengesSeen":[100]})
    load_seed(page, kv, "/"); page.wait_for_selector("text=Today's Habits")
    page.get_by_role("link", name="Start the 200 Day Challenge").click(); page.wait_for_url("**/challenge")
    check("home offer link lands on Challenges", True)

    check("no console errors", not errors)
    if errors: print(errors[:5])
    b.close()
print("\nALL PASS" if not fails else f"\nFAILED: {fails}")
