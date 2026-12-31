"""Logs `claude agents --json` for ~/turnboard-lab every 2 s, only when it changes. Stops after 3 hours."""
import json, os, subprocess, time
home = os.path.expanduser("~"); lab = home + "/turnboard-lab"; last = None; end = time.time() + 3 * 3600
with open(home + "/.turnboard-lab/poll.jsonl", "a", buffering=1) as f:
    while time.time() < end:
        try:
            r = subprocess.run(["claude", "agents", "--json"], capture_output=True, timeout=10, stdin=subprocess.DEVNULL)
            rows = sorted(([s["sessionId"], s.get("name"), s.get("status"), s.get("kind")] for s in json.loads(r.stdout) if s["cwd"].startswith(lab)), key=str)
        except Exception as e: rows = ["error", type(e).__name__]
        if rows != last: f.write(json.dumps({"at": time.time(), "rows": rows}, ensure_ascii=False) + "\n"); last = rows
        time.sleep(2)
