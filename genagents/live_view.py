"""
Real-time visual replay of generative-agent shoppers.

Precomputes each agent's path via the genagents tick loop, staggers their
arrival into the store, and animates everyone moving simultaneously on the
floor plan. Hover/legend shows persona + current target.

Run:
  python3 -m genagents.live_view                 # interactive window
  python3 -m genagents.live_view --save trip.gif # save to disk
  python3 -m genagents.live_view --n 25 --speed 6
"""

from __future__ import annotations

import argparse
import json
import os
import random
from dataclasses import dataclass

import numpy as np

from agents import load_zones
from genagents.plan_generator import load_or_generate
from genagents.schema import ShoppingPlan
from genagents.tick_loop import GRID_PATH, _plan_from_dict, simulate_one
from pathfinding import CHECKOUT, ENTRANCE, find_cells, load_grid

ARCHETYPE_COLORS = {
    "quick_trip": "#e74c3c",
    "stock_up":   "#27ae60",
    "browser":    "#9b59b6",
}


@dataclass
class Replay:
    plan: ShoppingPlan
    path: list[tuple[int, int]]
    start_frame: int    # frame at which this agent enters the store
    color: str

    def pos_at(self, frame: int) -> tuple[int, int] | None:
        i = frame - self.start_frame
        if i < 0 or i >= len(self.path):
            return None
        return self.path[i]

    @property
    def end_frame(self) -> int:
        return self.start_frame + len(self.path) - 1


def _short_name(persona: str) -> str:
    return persona.split(",", 1)[0].strip()


def _build_replays(n_agents: int, seed: int, stagger: int) -> list[Replay]:
    rng = random.Random(seed)
    grid = load_grid(GRID_PATH)
    grid_json = json.load(open(GRID_PATH))
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    plans = [_plan_from_dict(d) for d in load_or_generate(n_agents)]
    rng.shuffle(plans)

    replays: list[Replay] = []
    for i, plan in enumerate(plans):
        path, _mem = simulate_one(grid, grid_json, zones, entrances, checkouts, plan, rng)
        replays.append(Replay(
            plan=plan,
            path=path,
            start_frame=i * stagger + rng.randint(0, stagger // 2),
            color=ARCHETYPE_COLORS.get(plan.archetype, "#888"),
        ))
    return replays


def run(n_agents: int = 50, seed: int = 42, fps: int = 20,
        speed: int = 4, stagger: int = 8, save_path: str | None = None) -> None:
    """speed = path-cells advanced per displayed frame."""
    import matplotlib.pyplot as plt
    from matplotlib.animation import FuncAnimation

    from floor_plan import draw_base

    replays = _build_replays(n_agents, seed, stagger)
    last_frame = max(r.end_frame for r in replays) + 30

    fig, ax = plt.subplots(figsize=(16, 8.7))
    draw_base(ax)

    scatter = ax.scatter([], [], s=70, c=[], edgecolors="black", linewidths=0.5, zorder=5)
    label_artists: list = []

    title_txt = ax.text(0.01, 1.05, "", transform=ax.transAxes, fontsize=16,
                        fontweight="bold", va="bottom", ha="left")
    status_txt = ax.text(0.99, 1.05, "", transform=ax.transAxes, fontsize=11,
                         va="bottom", ha="right")
    legend_txt = ax.text(0.01, -0.03,
                         "● quick_trip   ● stock_up   ● browser     "
                         "(LLM-generated personas, paths from genagents tick loop)",
                         transform=ax.transAxes, fontsize=10, va="top", color="#444")

    def update(frame_idx: int):
        # advance "speed" cells per drawn frame so animation feels alive
        f = frame_idx * speed
        active = []
        xs, ys, cs = [], [], []
        for r in replays:
            pos = r.pos_at(f)
            if pos is None:
                continue
            ys.append(pos[0])
            xs.append(pos[1])
            cs.append(r.color)
            active.append(r)

        scatter.set_offsets(np.c_[xs, ys] if xs else np.empty((0, 2)))
        scatter.set_color(cs)

        # refresh labels: show name above each dot
        for art in label_artists:
            art.remove()
        label_artists.clear()
        for r, x, y in zip(active, xs, ys):
            t = ax.text(x, y - 1.1, _short_name(r.plan.persona),
                        fontsize=6, ha="center", va="bottom",
                        color="#222", zorder=6)
            label_artists.append(t)

        done = sum(1 for r in replays if f > r.end_frame)
        title_txt.set_text(f"Generative Shoppers — frame {f}")
        status_txt.set_text(f"in store: {len(active):3d}   "
                            f"finished: {done:3d}/{len(replays)}")
        return scatter, title_txt, status_txt

    n_frames = (last_frame // speed) + 5
    anim = FuncAnimation(fig, update, frames=n_frames,
                         interval=int(1000 / fps), blit=False)
    if save_path:
        anim.save(save_path, fps=fps, dpi=140)
        print(f"Wrote {save_path}")
    else:
        plt.show()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--n", type=int, default=50)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--fps", type=int, default=20)
    p.add_argument("--speed", type=int, default=4, help="cells advanced per frame")
    p.add_argument("--stagger", type=int, default=8, help="frames between agent entries")
    p.add_argument("--save", type=str, default=None)
    args = p.parse_args()
    run(args.n, args.seed, args.fps, args.speed, args.stagger, args.save)
