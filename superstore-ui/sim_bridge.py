"""
Sim feed bridge for the React UI.

Serves GET /api/sim_state on http://127.0.0.1:8765 with the shape
useSimFeed.js expects:

  { "t": <sim minutes>, "agents": [{ "id", "x", "y", "color" }, ...] }

The bridge reads `live_state.json` (configurable via --state) which
genagents.snapshot writes each frame:

  python3 -m genagents.snapshot --out superstore-ui/live_state.json --n 50

If the file isn't present yet, the bridge falls back to a synthetic
30-walker stub so the UI can render without the sim running.

Run:
  python3 superstore-ui/sim_bridge.py
"""
from __future__ import annotations

import argparse
import json
import math
import os
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8765
START = time.time()
COLORS = ["#e74c3c", "#27ae60", "#9b59b6"]

STATE_PATH = os.path.join(os.path.dirname(__file__), "live_state.json")


def _stub_state() -> dict:
    """Synthetic 30-walker demo (used when live_state.json is missing)."""
    elapsed = time.time() - START
    agents = []
    for i in range(30):
        phase = (elapsed * 0.05 + i * 0.31) % 1.0
        if phase < 0.25:
            x, y = 12 + 76 * (phase / 0.25), 8
        elif phase < 0.5:
            x, y = 88, 8 + 49 * ((phase - 0.25) / 0.25)
        elif phase < 0.75:
            x, y = 88 - 76 * ((phase - 0.5) / 0.25), 57
        else:
            x, y = 12, 57 - 49 * ((phase - 0.75) / 0.25)
        wobble = math.sin(elapsed * 1.7 + i) * 1.5
        agents.append({
            "id": i,
            "x": round(x + wobble, 2),
            "y": round(y + wobble * 0.4, 2),
            "color": COLORS[i % len(COLORS)],
        })
    return {"t": elapsed, "agents": agents, "source": "stub"}


def _live_state() -> dict | None:
    try:
        with open(STATE_PATH, "rb") as f:
            data = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return None
    data["source"] = "live"
    return data


class Handler(BaseHTTPRequestHandler):
    def _cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")

    def do_GET(self) -> None:  # noqa: N802
        if self.path != "/api/sim_state":
            self.send_response(404); self._cors(); self.end_headers(); return
        state = _live_state() or _stub_state()
        body = json.dumps(state).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_a, **_kw):  # silence default access logging
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--state", default=STATE_PATH,
                    help="path to live_state.json written by live_sim.py --snapshot")
    ap.add_argument("--port", type=int, default=PORT)
    args = ap.parse_args()
    STATE_PATH = args.state  # type: ignore[assignment]
    print(f"sim_bridge: http://127.0.0.1:{args.port}/api/sim_state  "
          f"(state={STATE_PATH})")
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
