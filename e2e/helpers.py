"""Shared pieces for the browser suites: the app address, a seeded-data builder, network mocks, and server control."""
import json, os, subprocess, sys, time, urllib.request
from datetime import date, timedelta
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)  # the app
BASE = os.environ.get("IRONMIND_URL", "http://localhost:3125")
PORT = urlparse(BASE).port or 80
OUT = os.environ.get("OUT", os.path.join(HERE, "out"))
os.makedirs(OUT, exist_ok=True)


def launch(p):
    """Chromium for the suites. Set CHROMIUM_PATH to use a specific binary; otherwise Playwright's own is used."""
    path = os.environ.get("CHROMIUM_PATH")
    kw = {"executable_path": path} if path else {}
    return p.chromium.launch(args=["--no-sandbox"], **kw)


def server_up():
    try:
        urllib.request.urlopen(BASE + "/", timeout=2)
        return True
    except Exception:
        return False


def server_stop():
    """Stop whatever serves the app. Used for a genuinely offline test: Playwright's set_offline does not reach service-worker fetches."""
    subprocess.run(["fuser", "-k", f"{PORT}/tcp"], capture_output=True)
    for _ in range(40):
        if not server_up():
            return
        time.sleep(0.25)
    raise RuntimeError("server did not stop")


def server_start():
    subprocess.Popen(["npx", "next", "start", "-p", str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    for _ in range(120):
        if server_up():
            return
        time.sleep(0.25)
    raise RuntimeError("server did not start")

fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

GEO = {"results":[{"id":1277333,"name":"Udupi","admin1":"Karnataka","country":"India","latitude":13.34,"longitude":74.74},{"id":2,"name":"Udupi Town","admin1":"Karnataka","country":"India","latitude":13.3,"longitude":74.7}]}
REVERSE = {"city":"Udupi","locality":"Manipal","principalSubdivision":"Karnataka","countryName":"India"}
WEATHER = {"current":{"temperature_2m":27.6,"weather_code":0,"is_day":1}}

def mock_network(page):
    page.route("**/geocoding-api.open-meteo.com/**", lambda r: r.fulfill(json=GEO, headers={"access-control-allow-origin":"*"}))
    page.route("**/api.bigdatacloud.net/**", lambda r: r.fulfill(json=REVERSE, headers={"access-control-allow-origin":"*"}))
    page.route("**/api.open-meteo.com/**", lambda r: r.fulfill(json=WEATHER, headers={"access-control-allow-origin":"*"}))

def seed(days_ago_start, ticks, pause_dates=(), challenge=True, habits=("cybersecurity","dsa","workout","tech-news"), name="Saanvi", location=True, today=None, restores=()):
    """ticks: dict offset_from_today -> count (offset 0 = today)."""
    today = today or date.today()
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
      "ironmind_restores":{"history":list(restores)},"ironmind_pauses":{"history":pauses},
      "ironmind_settings":{"notifications":False,"weather":location,"location":"Udupi" if location else None,"latitude":13.34 if location else None,"longitude":74.74 if location else None},
      "ironmind_news_preferences":{"AI":True,"Cybersecurity":True,"Programming":True,"Cloud":True,"Startups":True},
      "ironmind_meta":{"schemaVersion":1,"updatedAt":"2026-01-01T00:00:00Z"},
    }
    return {k: json.dumps(v) for k,v in kv.items()}

def load_seed(page, kv, url="/"):
    page.goto(BASE + "/settings/backup"); page.wait_for_selector("text=Backup")
    page.evaluate("kv => { localStorage.clear(); for (const [k,v] of Object.entries(kv)) localStorage.setItem(k,v); }", kv)
    page.goto(BASE + url)

