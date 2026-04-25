"""
Live 24h shopper simulation with:
  1. crowding (cells repel)
  2. variable walking speed by archetype
  3. dwell time at shelves (decision-difficulty proportional)
  4. checkout queues with service time
  8. day-of-week spawn modulation

Run:
  python3 live_sim.py --start 7.5 --speed 30
  python3 live_sim.py --save day.gif --speed 60 --fps 15
"""

from __future__ import annotations

import argparse
import os
import random
from collections import deque
from dataclasses import dataclass, field

import numpy as np

from agents import Zone, load_zones
from archetypes import ARCHETYPES, Archetype
from pathfinding import (
    CHECKOUT, ENTRANCE, EXIT, astar, find_cells, is_passable, load_grid, manhattan,
)
from tick_agent import Agent, persona_from_archetype, _choose_target, _set_leg

GRID_PATH = os.path.join(os.path.dirname(__file__), "trader_joes_union_square.json")

OPEN_HOUR = 8.0
CLOSE_HOUR = 22.0

# One logical agent tick = this many sim minutes. Agent speed/dwell/service
# are calibrated against this, independent of render frame rate.
TICK_SIM_MIN = 0.5
# Hard cap so a single frame can't run an absurd number of agent ticks
# at very high --speed settings (just clamps the playback, not the sim).
MAX_TICKS_PER_FRAME = 12

ARCHETYPE_COLORS = {
    "quick_trip": "#e74c3c",
    "stock_up":   "#27ae60",
    "browser":    "#9b59b6",
}

# Cells/tick by archetype (continuous accumulator).
SPEED = {"quick_trip": 1.30, "stock_up": 1.00, "browser": 0.80}

# Hourly spawn rate (agents/min) and archetype mix on a Thursday baseline.
HOUR_PROFILE: dict[int, tuple[float, dict[str, float]]] = {
    8:  (0.6, {"quick_trip": 0.55, "stock_up": 0.30, "browser": 0.15}),
    9:  (1.0, {"quick_trip": 0.30, "stock_up": 0.55, "browser": 0.15}),
    10: (1.4, {"quick_trip": 0.20, "stock_up": 0.60, "browser": 0.20}),
    11: (1.6, {"quick_trip": 0.25, "stock_up": 0.50, "browser": 0.25}),
    12: (2.4, {"quick_trip": 0.55, "stock_up": 0.20, "browser": 0.25}),
    13: (2.2, {"quick_trip": 0.55, "stock_up": 0.20, "browser": 0.25}),
    14: (1.5, {"quick_trip": 0.30, "stock_up": 0.40, "browser": 0.30}),
    15: (1.6, {"quick_trip": 0.25, "stock_up": 0.45, "browser": 0.30}),
    16: (2.0, {"quick_trip": 0.25, "stock_up": 0.50, "browser": 0.25}),
    17: (3.2, {"quick_trip": 0.35, "stock_up": 0.50, "browser": 0.15}),
    18: (3.6, {"quick_trip": 0.35, "stock_up": 0.50, "browser": 0.15}),
    19: (2.8, {"quick_trip": 0.30, "stock_up": 0.45, "browser": 0.25}),
    20: (1.8, {"quick_trip": 0.35, "stock_up": 0.30, "browser": 0.35}),
    21: (1.0, {"quick_trip": 0.65, "stock_up": 0.15, "browser": 0.20}),
}

DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DAY_RATE_MULT = {0: 0.90, 1: 0.85, 2: 0.90, 3: 1.00, 4: 1.20, 5: 1.55, 6: 1.30}

# Zones whose names hint at high decision difficulty -> longer dwell.
LONG_DWELL_HINTS = ("wine", "cheese", "bakery", "frozen", "produce", "flower", "snack")


def profile_at(hour_float: float, day_idx: int) -> tuple[float, dict[str, float]]:
    h = int(hour_float)
    if h not in HOUR_PROFILE:
        return 0.0, {"quick_trip": 1.0, "stock_up": 0.0, "browser": 0.0}
    rate, mix = HOUR_PROFILE[h]
    return rate * DAY_RATE_MULT.get(day_idx, 1.0), mix


def is_open(hour_float: float) -> bool:
    return OPEN_HOUR <= hour_float < CLOSE_HOUR


def fmt_clock(hour_float: float) -> str:
    h = int(hour_float) % 24
    m = int((hour_float - int(hour_float)) * 60)
    suffix = "AM" if h < 12 else "PM"
    return f"{h % 12 or 12:2d}:{m:02d} {suffix}"


def sample_archetype_mix(rng: random.Random, mix: dict[str, float]) -> Archetype:
    r, cum = rng.random(), 0.0
    for name, p in mix.items():
        cum += p
        if r <= cum:
            return ARCHETYPES[name]
    return ARCHETYPES[next(iter(mix))]


def dwell_for(zone: Zone, archetype: Archetype, rng: random.Random) -> int:
    base = 3
    if any(h in zone.name.lower() for h in LONG_DWELL_HINTS):
        base *= 2
    mult = {"quick_trip": 0.5, "stock_up": 1.0, "browser": 1.7}[archetype.name]
    return max(1, int(rng.gauss(base * mult, base * mult * 0.3)))


# --- Checkout lanes ----------------------------------------------------------

@dataclass
class CheckoutLane:
    pos: tuple[int, int]
    queue_cells: list[tuple[int, int]]            # cells where queueing agents stand
    serving: "LiveAgent | None" = None
    service_remaining: int = 0
    queue: list["LiveAgent"] = field(default_factory=list)


def build_lanes(grid: np.ndarray, checkouts: list[tuple[int, int]]) -> list[CheckoutLane]:
    # Front-facing CHECKOUT cells (with WALKABLE directly above) are queue heads.
    from pathfinding import WALKABLE
    front = [(y, x) for y, x in checkouts
             if y > 0 and int(grid[y - 1, x]) == WALKABLE]
    if not front:
        front = checkouts
    front.sort()
    top_row = min(y for y, _ in front)
    xs = sorted(x for y, x in front if y == top_row)
    # Group adjacent xs into runs (each run = one lane aisle); pick middle x.
    lane_positions: list[tuple[int, int]] = []
    if xs:
        run = [xs[0]]
        for x in xs[1:]:
            if x == run[-1] + 1:
                run.append(x)
            else:
                lane_positions.append((top_row, run[len(run) // 2]))
                run = [x]
        lane_positions.append((top_row, run[len(run) // 2]))

    lanes = []
    for c in lane_positions:
        # BFS outward through walkable cells to lay out a queue line.
        seen = {c}
        order = [c]
        q = deque([c])
        while q and len(order) < 15:
            y, x = q.popleft()
            for dy, dx in ((-1, 0), (0, -1), (0, 1), (1, 0)):
                ny, nx = y + dy, x + dx
                if (ny, nx) in seen or not is_passable(grid, ny, nx):
                    continue
                seen.add((ny, nx))
                order.append((ny, nx))
                q.append((ny, nx))
        lanes.append(CheckoutLane(pos=c, queue_cells=order))
    return lanes


def pick_lane(la: "LiveAgent", lanes: list[CheckoutLane]) -> CheckoutLane:
    return min(lanes, key=lambda L: manhattan(la.inner.pos, L.pos) + 4 * len(L.queue))


# --- Live agent --------------------------------------------------------------

@dataclass
class LiveAgent:
    inner: Agent
    color: str
    speed: float
    state: str = "shopping"        # shopping | dwelling | to_checkout | queueing | served | leaving | done
    step_budget: float = 0.0
    dwell_remaining: int = 0
    lane: CheckoutLane | None = None
    queue_pos: int = -1
    stuck_ticks: int = 0           # consecutive ticks blocked by occupancy


def _spawn(grid, zones, entrances, rng, mix, hour_float: float) -> LiveAgent:
    arc = sample_archetype_mix(rng, mix)
    persona = persona_from_archetype(arc, rng)
    if hour_float >= CLOSE_HOUR - 1:
        persona.patience_ticks = int(persona.patience_ticks * 0.55)
    n_list = rng.randint(*arc.n_visits_range)
    if hour_float >= CLOSE_HOUR - 1:
        n_list = max(1, n_list - 2)
    list_zones = rng.sample(zones, k=min(n_list, len(zones)))
    start = rng.choice(entrances)
    inner = Agent(archetype=arc, persona=persona, pos=start,
                  list_zones=list_zones, patience=persona.patience_ticks)
    speed = max(0.4, rng.gauss(SPEED[arc.name], 0.12))
    return LiveAgent(inner=inner, color=ARCHETYPE_COLORS[arc.name], speed=speed)


# --- Per-tick logic ----------------------------------------------------------

def _start_checkout(la: LiveAgent, lanes: list[CheckoutLane], grid) -> None:
    la.lane = pick_lane(la, lanes)
    leg = astar(grid, la.inner.pos, la.lane.pos)
    la.inner.leg = leg or [la.inner.pos]
    la.inner.leg_idx = 0
    la.state = "to_checkout"


def _try_advance(la: LiveAgent, occupied: set[tuple[int, int]], rng) -> None:
    """Move along leg by floor(step_budget) cells, respecting occupancy."""
    a = la.inner
    moved = False
    while la.step_budget >= 1.0:
        if a.leg_idx + 1 >= len(a.leg):
            break
        nxt = a.leg[a.leg_idx + 1]
        if nxt in occupied and nxt != a.leg[-1]:
            # blocked: wait one step's worth of budget
            la.step_budget -= 1.0
            la.stuck_ticks += 1
            return
        occupied.discard(a.pos)
        a.pos = nxt
        a.leg_idx += 1
        occupied.add(a.pos)
        a.patience -= 1
        la.step_budget -= 1.0
        moved = True
    if moved:
        la.stuck_ticks = 0


def _step_shopping(la, grid, zones, checkouts, lanes, occupied, rng, closing: bool) -> None:
    a = la.inner
    list_done = all(z.name in a.acquired for z in a.list_zones)
    if list_done or a.patience <= 0 or closing:
        _start_checkout(la, lanes, grid)
        return
    # Stuck too long behind a crowded cell — replan a fresh route.
    if la.stuck_ticks >= 20:
        la.stuck_ticks = 0
        a.target = None
        a.leg = []
        a.leg_idx = 0

    # need a target?
    if a.target is None or a.leg_idx >= len(a.leg) - 1:
        if a.target is not None:
            # arrived: enter dwell
            la.state = "dwelling"
            la.dwell_remaining = dwell_for(a.target, a.archetype, rng)
            return
        target = _choose_target(a, zones, grid, rng)
        if target is None or not _set_leg(a, grid, target, rng):
            _start_checkout(la, lanes, grid)
            return
        if len(a.leg) <= 1:
            return

    # mid-leg impulse reconsideration
    if rng.random() < a.persona.impulse_rate * 0.25 and a.leg_idx < len(a.leg) - 2:
        alt = _choose_target(a, zones, grid, rng)
        if alt is not None and alt is not a.target:
            _set_leg(a, grid, alt, rng)

    la.step_budget += la.speed
    _try_advance(la, occupied, rng)


def _step_dwelling(la, grid, zones, lanes, rng, closing: bool) -> None:
    la.dwell_remaining -= 1
    if la.dwell_remaining > 0 and not closing:
        return
    a = la.inner
    if a.target is not None:
        a.acquired.add(a.target.name)
        a.visited_counts[a.target.name] = a.visited_counts.get(a.target.name, 0) + 1
    a.target = None
    a.leg = []
    a.leg_idx = 0
    la.state = "shopping"


def _step_to_checkout(la, occupied, lanes, grid, rng) -> None:
    a = la.inner
    la.step_budget += la.speed
    _try_advance(la, occupied, rng)
    if la.stuck_ticks >= 20:
        # repath to (possibly different) lane
        la.stuck_ticks = 0
        _start_checkout(la, lanes, grid)
        return
    # Join the queue as soon as we reach any of the lane's queue cells, not
    # just the head — the head is usually blocked by the agent being served.
    if a.pos in la.lane.queue_cells or a.leg_idx >= len(a.leg) - 1:
        la.lane.queue.append(la)
        la.queue_pos = len(la.lane.queue) - 1
        la.state = "queueing"


def _update_queue_positions(lane: CheckoutLane, occupied: set) -> None:
    """Place queueing agents at their queue cells (visual)."""
    cells = lane.queue_cells
    members = ([lane.serving] if lane.serving else []) + lane.queue
    for i, la in enumerate(members):
        if la is None:
            continue
        target_cell = cells[min(i, len(cells) - 1)]
        if la.inner.pos != target_cell:
            occupied.discard(la.inner.pos)
            la.inner.pos = target_cell
            occupied.add(la.inner.pos)


def _step_lanes(lanes: list[CheckoutLane], occupied: set, grid, exits) -> None:
    for lane in lanes:
        if lane.serving is None and lane.queue:
            lane.serving = lane.queue.pop(0)
            lane.serving.state = "served"
            n_items = max(1, len(lane.serving.inner.acquired))
            lane.service_remaining = 2 + int(0.15 * n_items)
        if lane.serving is not None:
            lane.service_remaining -= 1
            if lane.service_remaining <= 0:
                # Hand the customer off into the open lobby south of the
                # checkout strip, then path them out the exit door so they
                # don't have to thread back through the queue cells.
                la = lane.serving
                lobby_y = 46
                lobby_cell = (lobby_y, lane.pos[1])
                if not is_passable(grid, *lobby_cell):
                    lobby_cell = la.inner.pos
                occupied.discard(la.inner.pos)
                la.inner.pos = lobby_cell
                occupied.add(la.inner.pos)
                exit_cell = min(exits, key=lambda e: manhattan(la.inner.pos, e))
                leg = astar(grid, la.inner.pos, exit_cell)
                la.inner.leg = leg or [la.inner.pos]
                la.inner.leg_idx = 0
                la.state = "leaving"
                la.lane = None
                la.step_budget = 0.0
                la.stuck_ticks = 0
                lane.serving = None
        _update_queue_positions(lane, occupied)


def _step_leaving(la: LiveAgent, occupied: set, rng) -> None:
    a = la.inner
    la.step_budget += la.speed
    _try_advance(la, occupied, rng)
    if a.leg_idx >= len(a.leg) - 1:
        la.state = "done"


# --- Main loop ---------------------------------------------------------------

def run_live(start_hour: float = 7.5, sim_min_per_sec: float = 30.0,
             fps: int = 25, days: float = 1.0, seed: int = 7,
             save_path: str | None = None) -> None:
    import matplotlib.pyplot as plt
    from matplotlib.animation import FuncAnimation

    rng = random.Random(seed)
    grid = load_grid(GRID_PATH)
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)
    exits = find_cells(grid, EXIT) or entrances  # fall back to entrance if no exit drawn
    lanes = build_lanes(grid, checkouts)

    # Per-frame sim minutes. Agent logic runs in fixed-size sim-time ticks
    # (TICK_SIM_MIN), so behavior is independent of fps / playback speed.
    sim_min_per_frame = sim_min_per_sec / fps
    total_frames = int(days * 24 * 60 / sim_min_per_frame)
    tick_carry = {"v": 0.0}

    agents: list[LiveAgent] = []
    occupied: set[tuple[int, int]] = set()
    completed = {"n": 0}
    spawn_carry = {"v": 0.0}
    sim_minutes = {"v": start_hour * 60.0}

    # Use the rich floor_plan rendering (tiles, walls, shelves, counters) as
    # the static background so the live sim matches trader_joes_union_square.png.
    from floor_plan import draw_base
    fig, ax = plt.subplots(figsize=(16, 8.7))
    draw_base(ax)

    # mark checkout lanes
    for L in lanes:
        ax.scatter([L.pos[1]], [L.pos[0]], s=70, marker="s",
                   facecolors="none", edgecolors="#1f6feb", linewidths=1.2, zorder=3)

    scatter = ax.scatter([], [], s=30, c=[], edgecolors="black", linewidths=0.4, zorder=5)

    clock_txt = ax.text(0.01, 1.05, "", transform=ax.transAxes, fontsize=18,
                        fontweight="bold", va="bottom", ha="left")
    status_txt = ax.text(0.99, 1.05, "", transform=ax.transAxes, fontsize=11,
                         va="bottom", ha="right")
    queue_txt = ax.text(0.99, 1.01, "", transform=ax.transAxes, fontsize=10,
                        va="top", ha="right", color="#1f6feb")
    legend_txt = ax.text(0.01, -0.03,
                         "● quick_trip   ● stock_up   ● browser   □ checkout   ▮ entrance(green) / exit(orange)",
                         transform=ax.transAxes, fontsize=10, va="top", color="#444")

    def update(_):
        sim_minutes["v"] += sim_min_per_frame
        total_min = sim_minutes["v"]
        day_idx = int(total_min // (24 * 60)) % 7
        hour_float = (total_min / 60.0) % 24

        rate_per_min, mix = profile_at(hour_float, day_idx)
        if is_open(hour_float):
            spawn_carry["v"] += rate_per_min * sim_min_per_frame
            while spawn_carry["v"] >= 1.0:
                la = _spawn(grid, zones, entrances, rng, mix, hour_float)
                agents.append(la)
                occupied.add(la.inner.pos)
                spawn_carry["v"] -= 1.0

        # Run agent logic in fixed sim-time ticks, regardless of frame rate.
        tick_carry["v"] += sim_min_per_frame / TICK_SIM_MIN
        n_ticks = min(MAX_TICKS_PER_FRAME, int(tick_carry["v"]))
        tick_carry["v"] -= n_ticks
        closing = not is_open(hour_float)

        for _ in range(n_ticks):
            rng.shuffle(agents)
            for la in agents:
                if la.state == "shopping":
                    _step_shopping(la, grid, zones, checkouts, lanes, occupied, rng, closing)
                elif la.state == "dwelling":
                    _step_dwelling(la, grid, zones, lanes, rng, closing)
                elif la.state == "to_checkout":
                    _step_to_checkout(la, occupied, lanes, grid, rng)
                elif la.state == "leaving":
                    _step_leaving(la, occupied, rng)
                # queueing/served handled by _step_lanes

            _step_lanes(lanes, occupied, grid, exits)

            # collect done
            still: list[LiveAgent] = []
            for la in agents:
                if la.state == "done":
                    completed["n"] += 1
                    occupied.discard(la.inner.pos)
                else:
                    still.append(la)
            agents[:] = still

        if agents:
            xs = [la.inner.pos[1] for la in agents]
            ys = [la.inner.pos[0] for la in agents]
            cs = [la.color for la in agents]
            scatter.set_offsets(np.c_[xs, ys])
            scatter.set_color(cs)
        else:
            scatter.set_offsets(np.empty((0, 2)))

        open_str = "OPEN" if is_open(hour_float) else "CLOSED"
        clock_txt.set_text(f"{DAY_NAMES[day_idx]}  {fmt_clock(hour_float)}   {open_str}")
        clock_txt.set_color("#222" if is_open(hour_float) else "#999")
        max_q = max((len(L.queue) + (1 if L.serving else 0)) for L in lanes)
        queue_txt.set_text(f"longest checkout queue: {max_q}")
        if is_open(hour_float):
            status_txt.set_text(
                f"active {len(agents):3d}   completed {completed['n']:4d}   "
                f"spawn {rate_per_min:.1f}/min  ({DAY_RATE_MULT[day_idx]:.2f}× day)"
            )
        else:
            status_txt.set_text(f"active {len(agents):3d}   completed {completed['n']:4d}")
        return scatter, clock_txt, status_txt, queue_txt

    anim = FuncAnimation(fig, update, frames=total_frames,
                         interval=int(1000 / fps), blit=False)
    if save_path:
        anim.save(save_path, fps=fps, dpi=140)
        print(f"Wrote {save_path}")
    else:
        plt.show()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--start", type=float, default=7.5)
    p.add_argument("--speed", type=float, default=30.0, help="sim minutes per real second")
    p.add_argument("--fps", type=int, default=25)
    p.add_argument("--days", type=float, default=1.0)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--save", type=str, default=None)
    args = p.parse_args()
    run_live(args.start, args.speed, args.fps, args.days, args.seed, args.save)
