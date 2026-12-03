"""Optional: Lighthouse (mobile) on the main screens with seeded data. Needs `npm i -D lighthouse` or `npx`.

    python3 e2e/lighthouse.py            # all screens
    python3 e2e/lighthouse.py / /journey # some

Prints category scores and the failing audits. The goal numbers are in docs/PERFORMANCE.md.
"""
import json, os, shutil, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
from helpers import BASE, OUT, seed, launch, ROOT

PORT = 9333
LH = shutil.which("lighthouse") or os.path.join(ROOT, "node_modules", ".bin", "lighthouse")
urls = sys.argv[1:] or ["/", "/journey", "/challenge", "/news", "/settings", "/onboarding"]
kv = seed(12, {-i: 4 for i in range(2, 12)} | {0: 1})
os.makedirs(f"{OUT}/lh", exist_ok=True)

# Lighthouse attaches to a Chrome we start, so the data we seed is the data it sees.
chrome = None
with sync_playwright() as p:
    chrome = p.chromium.executable_path
for path in urls:
    prof = tempfile.mkdtemp(prefix="ironmind-lh-")
    proc = subprocess.Popen([os.environ.get("CHROMIUM_PATH") or chrome, "--headless=new", "--no-sandbox", f"--remote-debugging-port={PORT}", f"--user-data-dir={prof}", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(2.5)
    with sync_playwright() as p:
        b = p.chromium.connect_over_cdp(f"http://localhost:{PORT}")
        pg = b.contexts[0].pages[0] if b.contexts[0].pages else b.contexts[0].new_page()
        pg.goto(BASE + "/settings/backup")
        pg.evaluate("kv => { localStorage.clear(); for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v) }", {} if path == "/onboarding" else kv)
        b.close()
    out = f"{OUT}/lh/{path.strip('/').replace('/', '_') or 'home'}.json"
    subprocess.run([LH, BASE + path, f"--port={PORT}", "--disable-storage-reset", "--output=json", f"--output-path={out}", "--only-categories=performance,accessibility,best-practices,seo", "--quiet", "--chrome-flags=--no-sandbox"], capture_output=True, timeout=240)
    proc.terminate(); time.sleep(1); shutil.rmtree(prof, ignore_errors=True)
    try:
        r = json.load(open(out)); a = r["audits"]
        print(path, {k: round(v["score"] * 100) for k, v in r["categories"].items()},
              {k: a[k]["displayValue"].replace("\xa0", " ") for k in ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift"] if k in a})
        for k, v in a.items():
            if v.get("score") is not None and v["score"] < 0.9 and v.get("scoreDisplayMode") in ("numeric", "binary"):
                print("    -", v["title"])
    except Exception as e:
        print(path, "no result:", e)
