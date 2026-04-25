"""
Step 5: shopper archetypes + path biases.

Three archetypes (Larson/Bradlow/Fader inspired):
  - quick_trip:  short basket, time-pressured, tight CCW arc near entrance
  - stock_up:    long basket, full-store sweep, strong counterclockwise bias
  - browser:     medium basket, weakest bias, longer dwell, more impulse

Path biases applied:
  - Counterclockwise zone ordering: sort visited zones by angle around
    store centroid, starting from the entrance side and rotating CCW.
  - Partial aisle traversal: ~60% chance an "aisle" zone gets entered from
    one side and exited at an interior point rather than fully traversed.
"""

from __future__ import annotations

import math
import os
import random
from dataclasses import dataclass

import numpy as np

from agents import Zone, load_zones
from pathfinding import (
    CHECKOUT,
    ENTRANCE,
    PASSABLE,
    astar,
    find_cells,
    load_grid,
)


@dataclass(frozen=True)
class Archetype:
    name: str
    n_visits_range: tuple[int, int]
    budget_mean: float
    time_pressure: float          # 0..1, higher = more direct paths
    ccw_bias: float               # 0..1, weight on counterclockwise ordering
    partial_aisle_prob: float     # P(exit aisle early)


ARCHETYPES: dict[str, Archetype] = {
    "quick_trip": Archetype("quick_trip", (2, 4), budget_mean=18, time_pressure=0.85, ccw_bias=0.55, partial_aisle_prob=0.75),
    "stock_up":   Archetype("stock_up",   (7, 11), budget_mean=60, time_pressure=0.30, ccw_bias=0.85, partial_aisle_prob=0.50),
    "browser":    Archetype("browser",    (4, 7), budget_mean=30, time_pressure=0.15, ccw_bias=0.40, partial_aisle_prob=0.65),
}

DEFAULT_MIX = {"quick_trip": 0.35, "stock_up": 0.45, "browser": 0.20}


def _store_center(grid: np.ndarray) -> tuple[float, float]:
    ys, xs = np.where(np.isin(grid, list(PASSABLE)))
    return float(ys.mean()), float(xs.mean())


def _ccw_angle(cell: tuple[int, int], center: tuple[float, float], entrance: tuple[int, int]) -> float:
    """Angle of `cell` around `center`, with entrance at angle 0, increasing CCW."""
    cy, cx = center
    base = math.atan2(entrance[0] - cy, entrance[1] - cx)
    a = math.atan2(cell[0] - cy, cell[1] - cx) - base
    while a < 0:
        a += 2 * math.pi
    return a


def _zone_centroid(zone: Zone) -> tuple[float, float]:
    ys = [y for y, _ in zone.shelf_cells]
    xs = [x for _, x in zone.shelf_cells]
    return sum(ys) / len(ys), sum(xs) / len(xs)


def _pick_approach_with_partial(zone: Zone, rng: random.Random, partial_prob: float) -> tuple[int, int]:
    """If aisle-like (long, narrow), exit early with probability partial_prob; else random."""
    if not zone.approach_cells:
        raise ValueError("zone has no approach cells")
    is_aisle = "aisle" in zone.name.lower()
    if is_aisle and rng.random() < partial_prob:
        sorted_by_x = sorted(zone.approach_cells, key=lambda c: c[1])
        cutoff = max(2, len(sorted_by_x) // 3)
        if rng.random() < 0.5:
            return rng.choice(sorted_by_x[:cutoff])
        return rng.choice(sorted_by_x[-cutoff:])
    return rng.choice(zone.approach_cells)


def walk_archetype_agent(
    grid: np.ndarray,
    zones: list[Zone],
    entrances: list[tuple[int, int]],
    checkouts: list[tuple[int, int]],
    archetype: Archetype,
    rng: random.Random,
) -> list[tuple[int, int]]:
    start = rng.choice(entrances)
    path: list[tuple[int, int]] = [start]
    current = start

    n_visits = rng.randint(*archetype.n_visits_range)
    chosen = rng.sample(zones, k=min(n_visits, len(zones)))

    if rng.random() < archetype.ccw_bias:
        center = _store_center(grid)
        chosen.sort(key=lambda z: _ccw_angle(_zone_centroid(z), center, start))
    else:
        rng.shuffle(chosen)

    for zone in chosen:
        target = _pick_approach_with_partial(zone, rng, archetype.partial_aisle_prob)
        leg = astar(grid, current, target)
        if leg is None:
            continue
        path.extend(leg[1:])
        current = target

    checkout = min(checkouts, key=lambda c: abs(c[0] - current[0]) + abs(c[1] - current[1]))
    leg = astar(grid, current, checkout)
    if leg is not None:
        path.extend(leg[1:])
    return path


def sample_archetype(rng: random.Random, mix: dict[str, float] = DEFAULT_MIX) -> Archetype:
    r = rng.random()
    cum = 0.0
    for name, p in mix.items():
        cum += p
        if r <= cum:
            return ARCHETYPES[name]
    return ARCHETYPES[next(iter(mix))]


def run_simulation(
    grid: np.ndarray,
    n_agents: int = 500,
    seed: int = 42,
    mix: dict[str, float] = DEFAULT_MIX,
) -> tuple[np.ndarray, list[tuple[Archetype, list[tuple[int, int]]]]]:
    rng = random.Random(seed)
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    traffic = np.zeros(grid.shape, dtype=np.int32)
    runs: list[tuple[Archetype, list[tuple[int, int]]]] = []

    for _ in range(n_agents):
        arc = sample_archetype(rng, mix)
        path = walk_archetype_agent(grid, zones, entrances, checkouts, arc, rng)
        runs.append((arc, path))
        for y, x in path:
            traffic[y, x] += 1

    return traffic, runs


if __name__ == "__main__":
    from agents import render_heatmap

    here = os.path.dirname(__file__)
    grid = load_grid(os.path.join(here, "trader_joes_union_square.json"))
    traffic, runs = run_simulation(grid, n_agents=500, seed=42)

    by_arc: dict[str, list[int]] = {}
    for arc, path in runs:
        by_arc.setdefault(arc.name, []).append(len(path))

    print(f"Agents: {len(runs)}")
    for name, lens in sorted(by_arc.items()):
        print(f"  {name:11s} n={len(lens):3d}  mean_path={sum(lens)/len(lens):6.1f}")

    out_png = os.path.join(here, "traffic_heatmap_archetypes.png")
    render_heatmap(grid, traffic, out_png)
    print(f"\nWrote {out_png}")
