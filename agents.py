"""
Step 4: dumb agent loop.

Each agent: ENTRANCE -> N random shelf zones -> nearest CHECKOUT.
Aggregate cell visits across all agents -> traffic heatmap.

Run: python agents.py
Outputs: traffic_heatmap.png, prints aggregate stats.
"""

from __future__ import annotations

import json
import os
import random
from dataclasses import dataclass, field

import numpy as np

from pathfinding import (
    BLOCKED,
    CHECKOUT,
    ENTRANCE,
    SHELF,
    WALKABLE,
    PASSABLE,
    astar,
    find_cells,
    load_grid,
    neighbors,
)

GRID_PATH = os.path.join(os.path.dirname(__file__), "trader_joes_union_square.json")


@dataclass
class Zone:
    name: str
    shelf_cells: list[tuple[int, int]]
    approach_cells: list[tuple[int, int]] = field(default_factory=list)


def load_zones(grid: np.ndarray, json_path: str = GRID_PATH) -> list[Zone]:
    """Load shelf zones and compute the walkable cells adjacent to each."""
    with open(json_path) as f:
        data = json.load(f)

    zones: list[Zone] = []
    for entry in data["shelf_zones"]:
        cells: list[tuple[int, int]] = []
        for r0, c0, r1, c1 in entry["boxes"]:
            for y in range(r0, r1):
                for x in range(c0, c1):
                    if 0 <= y < grid.shape[0] and 0 <= x < grid.shape[1]:
                        cells.append((y, x))
        approach = []
        seen = set()
        for y, x in cells:
            for ny, nx in neighbors(grid, y, x):
                if (ny, nx) not in seen:
                    seen.add((ny, nx))
                    approach.append((ny, nx))
        zones.append(Zone(name=entry["name"], shelf_cells=cells, approach_cells=approach))
    return [z for z in zones if z.approach_cells]


def walk_agent(
    grid: np.ndarray,
    zones: list[Zone],
    entrances: list[tuple[int, int]],
    checkouts: list[tuple[int, int]],
    n_visits: int,
    rng: random.Random,
) -> list[tuple[int, int]]:
    """One agent: entrance -> n_visits random shelf approaches -> nearest checkout."""
    start = rng.choice(entrances)
    full_path: list[tuple[int, int]] = [start]
    current = start

    targets = rng.sample(zones, k=min(n_visits, len(zones)))
    for zone in targets:
        approach = rng.choice(zone.approach_cells)
        leg = astar(grid, current, approach)
        if leg is None:
            continue
        full_path.extend(leg[1:])
        current = approach

    checkout = min(checkouts, key=lambda c: abs(c[0] - current[0]) + abs(c[1] - current[1]))
    leg = astar(grid, current, checkout)
    if leg is not None:
        full_path.extend(leg[1:])

    return full_path


def run_simulation(
    grid: np.ndarray,
    n_agents: int = 500,
    seed: int = 42,
) -> tuple[np.ndarray, list[list[tuple[int, int]]]]:
    rng = random.Random(seed)
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)
    if not entrances or not checkouts:
        raise RuntimeError("Floor plan needs ENTRANCE and CHECKOUT cells.")

    traffic = np.zeros(grid.shape, dtype=np.int32)
    all_paths: list[list[tuple[int, int]]] = []

    for _ in range(n_agents):
        n_visits = rng.randint(3, 8)
        path = walk_agent(grid, zones, entrances, checkouts, n_visits, rng)
        all_paths.append(path)
        for y, x in path:
            traffic[y, x] += 1

    return traffic, all_paths


def render_heatmap(grid: np.ndarray, traffic: np.ndarray, out_path: str) -> None:
    import matplotlib.pyplot as plt
    from matplotlib.colors import ListedColormap

    base_colors = ListedColormap(["#f7f4ec", "#8b5a2b", "#2ecc71", "#3498db", "#2c3e50"])
    fig, ax = plt.subplots(figsize=(16, 8))
    ax.imshow(grid, cmap=base_colors, vmin=0, vmax=4, interpolation="nearest", aspect="equal")

    norm = traffic.astype(float)
    if norm.max() > 0:
        norm = norm / norm.max()
    overlay = np.zeros((*grid.shape, 4), dtype=float)
    overlay[..., 0] = 1.0
    overlay[..., 1] = 0.2
    overlay[..., 2] = 0.0
    overlay[..., 3] = norm * 0.85

    ax.imshow(overlay, interpolation="nearest", aspect="equal")
    ax.set_title("Traffic heatmap (Step 4: dumb agents, single archetype)")
    ax.set_xlabel("col (west -> east)")
    ax.set_ylabel("row (north -> south)")
    plt.tight_layout()
    plt.savefig(out_path, dpi=140, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    grid = load_grid(GRID_PATH)
    traffic, paths = run_simulation(grid, n_agents=500, seed=42)

    visited = int((traffic > 0).sum())
    walkable = int(np.isin(grid, list(PASSABLE)).sum())
    avg_path = sum(len(p) for p in paths) / len(paths)

    print(f"Agents: {len(paths)}")
    print(f"Mean path length (cells): {avg_path:.1f}")
    print(f"Cells visited at least once: {visited} / {walkable} walkable")
    print(f"Hottest cell traffic: {int(traffic.max())}")
    top = np.dstack(np.unravel_index(np.argsort(traffic.ravel())[::-1][:5], traffic.shape))[0]
    print("Top 5 hottest cells (y, x, count):")
    for y, x in top:
        print(f"  ({int(y):2d}, {int(x):2d})  {int(traffic[y, x])}")

    out_png = os.path.join(os.path.dirname(__file__), "traffic_heatmap.png")
    render_heatmap(grid, traffic, out_png)
    print(f"\nWrote {out_png}")
