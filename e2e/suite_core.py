import json, sys, os, subprocess, time
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch

BASE = os.environ.get("IRONMIND_URL", "http://localhost:3125")
OUT = os.environ.get("OUT", ".")
fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

# a realistic app state via the real onboarding path is Phase 4; seed localStorage directly in the persisted shape
def seed(days=40):
    from datetime import date, timedelta
    start = date.today() - timedelta(days=days)
    hab = [("cybersecurity","Cybersecurity","shield"),("dsa","DSA","code"),("workout","Workout","dumbbell"),("tech-news","Tech News","newspaper")]
    entries = [{"date": (start+timedelta(days=i)).isoformat(), "completedHabitIds": ["cybersecurity","dsa","workout"]} for i in range(days)]
    kv = {
      "ironmind_user": {"name":"Asha","createdAt":start.isoformat()},
      "ironmind_habits":[{"id":i,"name":n,"icon":ic,"isDefault":True,"createdOn":start.isoformat()} for i,n,ic in hab],
      "ironmind_daily_entries": entries,
      "ironmind_challenge":{"starts":[{"tier":100,"startedOn":start.isoformat()}]},
      "ironmind_milestones":{"milestonesSeen":[],"challengesSeen":[]},
      "ironmind_restores":{"history":[]}, "ironmind_pauses":{"history":[]},
      "ironmind_settings":{"notifications":False,"weather":False,"location":None,"latitude":None,"longitude":None},
      "ironmind_news_preferences":{"AI":True,"Cybersecurity":True,"Programming":True,"Cloud":True,"Startups":True},
      "ironmind_meta":{"schemaVersion":1,"updatedAt":"2026-01-01T00:00:00Z"},
    }
    return {k: json.dumps(v) for k,v in kv.items()}

with sync_playwright() as p:
    b = helpers_launch(p)
    ctx = b.new_context(viewport={"width":390,"height":844}, device_scale_factor=2, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    page.goto(BASE + "/settings/backup")
    page.wait_for_selector("text=Backup & Restore")
    check("fresh install: no export button, restore enabled", page.locator("text=Export backup").count()==0 and page.get_by_role("button", name="Restore from backup").is_enabled())

    # seed data like an existing user, reload
    kv = seed()
    page.evaluate("kv => { for (const [k,v] of Object.entries(kv)) localStorage.setItem(k,v); }", kv)
    page.reload(); page.wait_for_selector("text=Export backup")
    page.screenshot(path=f"{OUT}/s1-settings.png")

    # export
    with page.expect_download() as dl:
        page.get_by_role("button", name="Export backup").click()
    d = dl.value
    path = f"{OUT}/exported.json"; d.save_as(path)
    exp = json.load(open(path))
    check("export filename", d.suggested_filename.startswith("iron-mind-backup-") and d.suggested_filename.endswith(".json"))
    check("export envelope", exp["format"]=="iron-mind-backup" and exp["schemaVersion"]==1 and exp["summary"]["currentStreak"]==40 and len(exp["checksum"]["value"])==64)

    # erase with undo
    page.get_by_role("button", name="Erase all data").first.click()
    page.wait_for_selector("dialog[open]")
    check("erase needs confirmation", page.locator("dialog[open] button:has-text('Erase all data')").is_disabled())
    page.screenshot(path=f"{OUT}/s2-erase.png")
    page.locator("dialog[open] input[type=checkbox]").nth(1).check()
    page.locator("dialog[open] button:has-text('Erase all data')").click()
    page.wait_for_selector("text=All data erased")
    check("data gone", page.evaluate("localStorage.getItem('ironmind_user')") is None)
    check("undo offered", page.get_by_role("button", name="Undo").count()==1)
    page.get_by_role("button", name="Undo").click()
    page.wait_for_selector("text=Undone")
    check("undo restores data", page.evaluate("JSON.parse(localStorage.getItem('ironmind_user')).name")=="Asha")

    # restore from the exported file: preview shows, restore disabled until confirmed
    page.set_input_files("input[type=file]", path)
    page.wait_for_selector("dialog[open]")
    page.wait_for_selector("text=Restore this backup?")
    check("preview shows streak", page.locator("dialog[open]").inner_text().count("40 days")>=1)
    check("restore blocked until confirmed", page.locator("dialog[open] button:has-text('Restore backup')").is_disabled())
    page.screenshot(path=f"{OUT}/s3-preview.png")
    page.locator("dialog[open] input[type=checkbox]").check()
    page.locator("dialog[open] button:has-text('Restore backup')").click()
    page.wait_for_selector("text=Backup restored")
    check("restored ok", page.evaluate("JSON.parse(localStorage.getItem('ironmind_user')).name")=="Asha")

    # tampered file -> warning but allowed
    t = json.load(open(path)); t["data"]["user"]["name"]="Edited"
    tp = f"{OUT}/tampered.json"; json.dump(t, open(tp,"w"))
    page.set_input_files("input[type=file]", tp)
    page.wait_for_selector("text=changed after it was exported")
    page.screenshot(path=f"{OUT}/s4-tampered.png")
    page.keyboard.press("Escape")
    page.wait_for_selector("dialog[open]", state="detached")
    check("Esc closes the sheet, data untouched", page.evaluate("JSON.parse(localStorage.getItem('ironmind_user')).name")=="Asha")

    # garbage and wrong-app files are rejected without touching data
    for name, content, needle in [("bad.json","hello","valid JSON"),("other.json",'{"hello":1}',"doesn't look like an Iron Mind backup")]:
        fp = f"{OUT}/{name}"; open(fp,"w").write(content)
        page.set_input_files("input[type=file]", fp)
        page.wait_for_selector(f"dialog[open] >> text={needle}")
        check(f"rejects {name}", page.locator("dialog[open] button:has-text('Restore backup')").count()==0)
        if name=="bad.json": page.screenshot(path=f"{OUT}/s5-rejected.png")
        page.locator("dialog[open] button:has-text('Close')").click()
        page.wait_for_selector("dialog[open]", state="detached")
    check("data untouched after rejections", page.evaluate("JSON.parse(localStorage.getItem('ironmind_user')).name")=="Asha")

    # newer-version file
    n = json.load(open(path)); n["schemaVersion"]=99
    np_ = f"{OUT}/newer.json"; json.dump(n, open(np_,"w"))
    page.set_input_files("input[type=file]", np_)
    page.wait_for_selector("text=newer version of Iron Mind")
    page.locator("dialog[open] button:has-text('Close')").click()

    # corrupt storage -> banner + raw export + recovery by import
    page.evaluate("localStorage.setItem('ironmind_daily_entries','{broken')")
    page.reload(); page.wait_for_selector("text=Your saved data can't be read")
    page.screenshot(path=f"{OUT}/s6-corrupt.png")
    with page.expect_download() as dl2:
        page.get_by_role("button", name="Export raw data").click()
    raw = json.load(open(dl2.value.path()))
    check("raw dump has corrupt key", raw["keys"]["ironmind_daily_entries"]=="{broken")
    page.set_input_files("input[type=file]", path)
    page.wait_for_selector("text=Restore this backup?")
    page.locator("dialog[open] input[type=checkbox]").check()
    page.locator("dialog[open] button:has-text('Restore backup')").click()
    page.wait_for_selector("text=Backup restored")
    check("recovered from corrupt", page.locator("text=Your saved data can't be read").count()==0)

    # layout: no horizontal overflow at 320 and 390
    for w in (320, 390):
        page.set_viewport_size({"width":w,"height":800})
        ow = page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check(f"no horizontal overflow at {w}px", ow<=0)

    # other tabs show the settings entry
    page.goto(BASE + "/journey"); page.wait_for_selector("h1")
    check("settings link on other screens", page.get_by_role("link", name="Settings").count()==1)
    check("no console/page errors", not errors)
    if errors: print(errors[:5])
    b.close()
print("FAILED:", fails) if fails else print("ALL PASS")
sys.exit(1 if fails else 0)
