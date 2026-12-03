"""Device location: the place is named by its city or locality, never "Current location"."""
import json
from playwright.sync_api import sync_playwright
from helpers import launch as helpers_launch
import helpers
from helpers import BASE, OUT, check, seed, load_seed, mock_network

UDUPI = {"latitude": 13.3409, "longitude": 74.7421}

def make(p, geo=True):
    b = helpers_launch(p)
    kw = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, timezone_id="UTC", service_workers="block")
    if geo: kw.update(geolocation=UDUPI, permissions=["geolocation"])
    ctx = b.new_context(**kw)
    page = ctx.new_page(); mock_network(page)
    return b, page

def settings(page):
    return json.loads(page.evaluate("localStorage.getItem('ironmind_settings')") or "null")

with sync_playwright() as p:
    # 1. Settings: permission granted -> the city, in the picker and in storage
    b, page = make(p)
    load_seed(page, seed(10, {-i: 4 for i in range(1, 10)}, location=False), url="/settings/location")
    page.get_by_role("button", name="Use my current location").click()
    page.get_by_test_id("selected-place").wait_for()
    sel = page.get_by_test_id("selected-place").inner_text()
    check("settings: picker shows the city, not 'Current location'", "Udupi" in sel and "Current location" not in sel)
    page.wait_for_timeout(300)
    s = settings(page)
    check("settings: saved name is the city", s["location"] == "Udupi")
    check("settings: coordinates saved", abs(s["latitude"] - UDUPI["latitude"]) < 1e-3 and abs(s["longitude"] - UDUPI["longitude"]) < 1e-3)
    page.goto(BASE + "/"); page.wait_for_selector("text=Today's Habits")
    check("home: location line shows the city", page.get_by_text("Udupi").count() >= 1 and page.get_by_text("Current location").count() == 0)
    page.screenshot(path=f"{OUT}/loc-home.png")
    b.close()

    # 2. Onboarding path uses the same picker
    b, page = make(p)
    page.goto(BASE + "/settings/backup"); page.evaluate("localStorage.clear()")
    page.goto(BASE + "/onboarding"); page.wait_for_selector("text=Get started")
    page.get_by_role("button", name="Get started").click()
    for _ in range(6):
        if page.get_by_role("button", name="Use my current location").count(): break
        # name step, then continue through steps until the location step
        nm = page.get_by_label("Your name")
        if nm.count() and not nm.input_value(): nm.fill("Saanvi")
        btn = page.get_by_role("button", name="Continue")
        if btn.count() and btn.first.is_enabled(): btn.first.click()
        else:
            nn = page.get_by_role("button", name="Not now")
            if nn.count(): nn.click()
        page.wait_for_timeout(300)
    if page.get_by_role("button", name="Use my current location").count():
        page.get_by_role("button", name="Use my current location").click()
        page.get_by_test_id("selected-place").wait_for()
        check("onboarding: picker shows the city", "Udupi" in page.get_by_test_id("selected-place").inner_text() and "Current location" not in page.get_by_test_id("selected-place").inner_text())
    else:
        check("onboarding: reached the location step", False)
    b.close()

    # 3. Lookup unavailable (offline / service down): coordinates, never the generic label; the name is filled in when it works
    b, page = make(p)
    page.unroute("**/api.bigdatacloud.net/**")
    page.route("**/api.bigdatacloud.net/**", lambda r: r.abort())
    load_seed(page, seed(10, {-i: 4 for i in range(1, 10)}, location=False), url="/settings/location")
    page.get_by_role("button", name="Use my current location").click()
    page.get_by_test_id("selected-place").wait_for()
    sel = page.get_by_test_id("selected-place").inner_text()
    check("lookup down: shows coordinates, not 'Current location'", "13.34°N, 74.74°E" in sel and "Current location" not in sel)
    check("lookup down: still saved so weather works", settings(page)["latitude"] is not None and settings(page)["location"] == "13.34°N, 74.74°E")
    # the service comes back: reopening the app fills in the real name
    page.unroute("**/api.bigdatacloud.net/**")
    page.route("**/api.bigdatacloud.net/**", lambda r: r.fulfill(json=helpers.REVERSE, headers={"access-control-allow-origin": "*"}))
    page.goto(BASE + "/settings/location"); page.wait_for_timeout(1200)
    check("lookup back: coordinates are replaced by the city", settings(page)["location"] == "Udupi")
    page.get_by_test_id("selected-place").wait_for()
    check("lookup back: picker shows the city", "Udupi" in page.get_by_test_id("selected-place").inner_text())
    b.close()

    # 4. A place saved by the old build ("Current location") is repaired on open
    b, page = make(p, geo=False)
    kv = seed(10, {-i: 4 for i in range(1, 10)})
    st = json.loads(kv["ironmind_settings"]); st.update(location="Current location", latitude=UDUPI["latitude"], longitude=UDUPI["longitude"], weather=True)
    kv["ironmind_settings"] = json.dumps(st)
    load_seed(page, kv, url="/settings"); page.wait_for_timeout(1500)
    check("legacy: saved 'Current location' becomes the city", settings(page)["location"] == "Udupi")
    check("legacy: Settings row shows the city", "Udupi" in page.locator('main a[href="/settings/location"]').inner_text())
    b.close()

    # 5. A place the person picked by search is never touched
    b, page = make(p, geo=False)
    load_seed(page, seed(10, {-i: 4 for i in range(1, 10)}), url="/settings"); page.wait_for_timeout(1000)
    check("search-picked place untouched", settings(page)["location"] == "Udupi")
    b.close()

    # 6. Permission denied: a calm message, nothing saved
    b, page = make(p, geo=False)
    # the browser's own "Block" answer, delivered at once instead of waiting on a prompt that headless Chrome never shows
    page.add_init_script("navigator.geolocation.getCurrentPosition = (_ok, err) => setTimeout(() => err({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'denied' }), 50);")
    load_seed(page, seed(10, {-i: 4 for i in range(1, 10)}, location=False), url="/settings/location")
    page.get_by_role("button", name="Use my current location").click()
    page.get_by_text("Location access is blocked").wait_for(timeout=5000)
    check("denied: calm message", page.get_by_text("Search for your city instead").count() >= 1)
    check("denied: nothing saved", settings(page)["location"] is None)
    b.close()

print("FAILS:", helpers.fails)
raise SystemExit(1 if helpers.fails else 0)
