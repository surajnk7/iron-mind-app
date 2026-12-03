"""Run the browser suites against a production build.

    npm run build && python3 e2e/run_all.py            # everything
    python3 e2e/run_all.py a11y                        # only suites whose name contains "a11y"
    python3 e2e/run_all.py pwa journey                 # several filters
    IRONMIND_URL=http://localhost:4000 python3 e2e/run_all.py   # another port

If nothing answers at the app address it starts `next start` on that port and stops it afterwards.
A suite fails if it exits non-zero or prints a line starting with "FAIL ".
Screenshots and reports go to e2e/out (or $OUT).
"""
import os, subprocess, sys, time
import helpers
from helpers import BASE, HERE, OUT, PORT, ROOT, server_start, server_stop, server_up

SUITES = [
    ("suite_core", "onboarding, Home, habit ticking, persistence"),
    ("suite_home", "Home states, banners, weather"),
    ("suite_celebrate", "Day Complete, milestones, challenge completion"),
    ("suite_challenge", "Challenge screens"),
    ("suite_journey", "Journey and Calendar"),
    ("suite_recovery", "Restore, Pause, weekend sessions"),
    ("suite_settings", "Settings, habits, backup"),
    ("suite_location", "device location is named by city, repaired when saved by an older build"),
    ("suite_news", "News and its server route"),
    ("suite_pwa", "Install, offline, updates, reminders"),
    ("a11y_routes", "axe on every screen at 320, 390 and 768 px"),
    ("a11y_states", "axe + focus handling in sheets, dialogs and celebrations"),
    ("a11y_keyboard", "tab order, focus rings, touch targets, reduced motion, text size"),
    ("perf_budget", "first-load weight budgets"),
]

def main(filters):
    chosen = [s for s in SUITES if not filters or any(f in s[0] for f in filters)]
    if not chosen:
        print("no suite matches", filters); return 2
    if not os.path.isdir(os.path.join(ROOT, ".next")):
        print("No production build found. Run `npm run build` first."); return 2
    started = False
    if not server_up():
        print(f"starting the app on port {PORT} ..."); server_start(); started = True
    results = []
    try:
        for name, what in chosen:
            t = time.time()
            env = dict(os.environ, OUT=OUT)
            proc = subprocess.run([sys.executable, os.path.join(HERE, name + ".py")], cwd=HERE, env=env, capture_output=True, text=True, timeout=900)
            lines = (proc.stdout + proc.stderr).splitlines()
            failed = [l for l in lines if l.startswith("FAIL ")]
            passed = sum(1 for l in lines if l.startswith("PASS"))
            ok = proc.returncode == 0 and not failed
            if not server_up():
                server_start()  # a suite that stops the server (offline test) must leave it running
            open(os.path.join(OUT, name + ".log"), "w").write(proc.stdout + proc.stderr)
            results.append((name, ok, passed, failed))
            print(f"{'ok  ' if ok else 'FAIL'} {name:16} {passed:4} checks  {time.time()-t:5.0f}s   {what}")
            for l in failed[:10]: print("       ", l)
            if not ok and not failed: print("        exit", proc.returncode, "-", (lines[-1] if lines else ""))
    finally:
        if started: server_stop()
    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)}/{len(results)} suites passed, {sum(r[2] for r in results)} checks")
    return 1 if bad else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
