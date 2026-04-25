"""
Headless snapshot loop for the React UI.

Same role live_sim.py used to play, but driven by genagents:
  - load_or_generate(N) gives N LLM-planned ShoppingPlan objects
  - simulate_one(...) precomputes each agent's full path
  - we step a frame counter forward and write the active agents'
    positions to `--out` every frame as JSON (atomic replace)

The bridge (superstore-ui/sim_bridge.py) reads that file and serves it
to the UI; useSimFeed.js polls /api/sim_state at 250 ms.

Run:
  python3 -m genagents.snapshot --out superstore-ui/live_state.json \
                                --n 50 --fps 15 --speed 4
"""
from __future__ import annotations

import argparse
import json
import os
import tempfile
import time

from genagents.live_view import _build_replays

# UI floor viewBox (matches the precomputed shelf layout in tj_layout.json).
UI_W, UI_H = 100.0, 65.0
# Source grid is 50 rows × 100 cols (trader_joes_union_square.json).
GRID_ROWS, GRID_COLS = 50, 100
# Store hours used to map frames → sim clock.
OPEN_HOUR = 8.0
CLOSE_HOUR = 22.0


def _short_name(persona: str) -> str:
    return persona.split(",", 1)[0].strip()


def _atomic_write(path: str, payload: dict) -> None:
    d = os.path.dirname(path) or "."
    with tempfile.NamedTemporaryFile("w", dir=d, delete=False, suffix=".tmp") as f:
        json.dump(payload, f)
        tmp = f.name
    os.replace(tmp, path)


def run(out_path: str, n_agents: int, seed: int, fps: int,
        speed: int, stagger: int, loop: bool = False) -> None:
    print(f"genagents.snapshot: precomputing {n_agents} replays …", flush=True)
    replays = _build_replays(n_agents, seed, stagger)
    last_frame = max(r.end_frame for r in replays) + 30
    sx = UI_W / GRID_COLS
    sy = UI_H / GRID_ROWS

    print(f"snapshot loop → {out_path} ({fps} fps, speed={speed} cells/frame, "
          f"{len(replays)} agents, loop={loop})", flush=True)
    frame_interval = 1.0 / fps
    next_tick = time.time()
    cycle = 0
    while True:
        f = 0
        while f < last_frame:
            agents = []
            for r in replays:
                pos = r.pos_at(f)
                if pos is None:
                    continue
                row, col = pos
                agents.append({
                    "id": id(r),
                    "x": round(col * sx, 3),
                    "y": round(row * sy, 3),
                    "color": r.color,
                    "name": _short_name(r.plan.persona),
                    "archetype": r.plan.archetype,
                })
            # Map frame to a sim clock spread across open hours.
            frac = f / max(1, last_frame)
            hour = OPEN_HOUR + frac * (CLOSE_HOUR - OPEN_HOUR)
            _atomic_write(out_path, {
                "t": f,
                "frame": f,
                "total_frames": last_frame,
                "cycle": cycle,
                "hour": round(hour, 4),
                "open_hour": OPEN_HOUR,
                "close_hour": CLOSE_HOUR,
                "agents": agents,
            })
            f += speed
            next_tick += frame_interval
            sleep_for = next_tick - time.time()
            if sleep_for > 0:
                time.sleep(sleep_for)
            else:
                next_tick = time.time()

        if not loop:
            _atomic_write(out_path, {"t": f, "frame": f,
                                     "total_frames": last_frame,
                                     "cycle": cycle, "agents": []})
            print("done.", flush=True)
            return
        cycle += 1
        print(f"cycle {cycle} restarting…", flush=True)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True,
                   help="path to live_state.json the bridge reads")
    p.add_argument("--n", type=int, default=50)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--fps", type=int, default=10)
    p.add_argument("--speed", type=int, default=2,
                   help="path cells advanced per emitted frame "
                        "(lower = slower visible motion)")
    p.add_argument("--stagger", type=int, default=8,
                   help="frames between agent entries into the store")
    p.add_argument("--loop", action="store_true",
                   help="restart the replay when it finishes (keeps feeding the UI)")
    args = p.parse_args()
    run(args.out, args.n, args.seed, args.fps, args.speed, args.stagger,
        loop=args.loop)


if __name__ == "__main__":
    main()
