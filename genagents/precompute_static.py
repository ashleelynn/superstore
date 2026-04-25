"""
Precompute every frame of the genagents replay into a single static JSON
the React UI can load directly (no Python bridge needed at runtime).

Run once whenever plans/layout change:
  python3 -m genagents.precompute_static \
      --out superstore-ui/app/public/sim_frames.json --n 50

The UI reads this via fetch('/sim_frames.json') and animates locally.
"""
from __future__ import annotations

import argparse
import json
import os

from genagents.live_view import _build_replays
from genagents.snapshot import (
    CLOSE_HOUR,
    GRID_COLS,
    GRID_ROWS,
    OPEN_HOUR,
    UI_H,
    UI_W,
    _short_name,
)


def build(n_agents: int, seed: int, speed: int, stagger: int, fps: int) -> dict:
    replays = _build_replays(n_agents, seed, stagger)
    last_frame = max(r.end_frame for r in replays) + 30
    sx = UI_W / GRID_COLS
    sy = UI_H / GRID_ROWS

    # Stable per-replay metadata (one entry per agent).
    agents_meta = [
        {
            "id": idx,
            "color": r.color,
            "name": _short_name(r.plan.persona),
            "archetype": r.plan.archetype,
        }
        for idx, r in enumerate(replays)
    ]

    frames = []
    f = 0
    while f < last_frame:
        active = []
        for idx, r in enumerate(replays):
            pos = r.pos_at(f)
            if pos is None:
                continue
            row, col = pos
            active.append([idx, round(col * sx, 2), round(row * sy, 2)])
        frac = f / max(1, last_frame)
        hour = OPEN_HOUR + frac * (CLOSE_HOUR - OPEN_HOUR)
        frames.append({"f": f, "h": round(hour, 3), "a": active})
        f += speed

    return {
        "fps": fps,
        "speed": speed,
        "total_frames": last_frame,
        "open_hour": OPEN_HOUR,
        "close_hour": CLOSE_HOUR,
        "agents": agents_meta,
        "frames": frames,
    }


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    p.add_argument("--n", type=int, default=50)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--fps", type=int, default=10)
    p.add_argument("--speed", type=int, default=2)
    p.add_argument("--stagger", type=int, default=8)
    args = p.parse_args()

    payload = build(args.n, args.seed, args.speed, args.stagger, args.fps)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    size_kb = os.path.getsize(args.out) / 1024
    print(f"wrote {args.out}  ({len(payload['frames'])} frames, "
          f"{len(payload['agents'])} agents, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
