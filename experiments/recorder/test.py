"""Checks the recorder scripts in a temporary HOME and measures the slim hook."""
import json, os, stat, subprocess, tempfile, time
here = os.path.dirname(os.path.abspath(__file__))
home = tempfile.mkdtemp()
env = {"HOME": home, "PATH": "/usr/bin:/bin"}
raw, slim = (os.path.join(here, "hooks", n) for n in ("record-raw.sh", "record-slim.sh"))
def run(script, data):
    t = time.perf_counter()
    p = subprocess.run(["sh", script], input=data, env=env, capture_output=True)
    ms = (time.perf_counter() - t) * 1000
    assert p.returncode == 0 and p.stdout == b"" and p.stderr == b"", (script, p)
    return ms
def ev(cwd, **k): return json.dumps({"session_id": "s", "cwd": cwd, "hook_event_name": "Stop", **k}).encode()
lab, events, spool = home + "/turnboard-lab", home + "/.turnboard-lab/events", home + "/.turnboard/spool"
run(raw, ev(lab)); run(slim, ev(lab))                     # folders missing: silent
os.makedirs(events); os.makedirs(spool)
run(raw, ev(lab)); run(raw, ev(lab + "/sub dir", x="câu\\n?"))
run(raw, ev(home + "/other", secret="no")); run(raw, ev(lab + "-other")); run(raw, b"{broken"); run(raw, b"")
files = os.listdir(events)
assert len(files) == 2 and all(f.endswith(".json") for f in files), files
for f in files:
    json.load(open(events + "/" + f)); assert stat.S_IMODE(os.stat(events + "/" + f).st_mode) == 0o600
big = ev(lab, tool_input={"secret": "x" * 1_000_000}, last_assistant_message="ế" * 900)
ms = sorted(run(slim, big) for _ in range(100))
files = os.listdir(spool); assert len(files) == 100
d = json.load(open(spool + "/" + files[0])); assert "tool_input" not in d and len(d["last_assistant_message"]) == 500
run(slim, b"{broken"); assert len(os.listdir(spool)) == 100
print("recorder ok; slim hook 1 MB payload: p50 %.0f ms, p95 %.0f ms, max %.0f ms" % (ms[49], ms[94], ms[99]))
