"""
A* pathfinding on the store grid.

Walkable cells are WALKABLE, ENTRANCE, and CHECKOUT.
SHELF and BLOCKED cells cannot be traversed; agents stand adjacent to them.

Coordinates are (y, x) where y is the row (north->south) and x is the column (west->east).
"""

from __future__ import annotations

import heapq
import json
from typing import Iterable

import numpy as np

WALKABLE = 0
SHELF = 1
ENTRANCE = 2
CHECKOUT = 3
BLOCKED = 4
EXIT = 5

PASSABLE = {WALKABLE, ENTRANCE, CHECKOUT, EXIT}


def is_passable(grid: np.ndarray, y: int, x: int) -> bool:
    h, w = grid.shape
    if y < 0 or y >= h or x < 0 or x >= w:
        return False
    return int(grid[y, x]) in PASSABLE


def neighbors(grid: np.ndarray, y: int, x: int) -> Iterable[tuple[int, int]]:
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny, nx = y + dy, x + dx
        if is_passable(grid, ny, nx):
            yield ny, nx


def manhattan(a: tuple[int, int], b: tuple[int, int]) -> int:
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def astar(
    grid: np.ndarray,
    start: tuple[int, int],
    goal: tuple[int, int],
) -> list[tuple[int, int]] | None:
    """Return shortest path from start to goal as a list of (y, x) cells, or None."""
    if not is_passable(grid, *start) or not is_passable(grid, *goal):
        return None
    if start == goal:
        return [start]

    open_heap: list[tuple[int, int, tuple[int, int]]] = []
    heapq.heappush(open_heap, (manhattan(start, goal), 0, start))
    came_from: dict[tuple[int, int], tuple[int, int]] = {}
    g_score: dict[tuple[int, int], int] = {start: 0}

    while open_heap:
        _, cost, current = heapq.heappop(open_heap)
        if current == goal:
            path = [current]
            while current in came_from:
                current = came_from[current]
                path.append(current)
            path.reverse()
            return path

        for nb in neighbors(grid, *current):
            tentative = cost + 1
            if tentative < g_score.get(nb, 1 << 30):
                came_from[nb] = current
                g_score[nb] = tentative
                f = tentative + manhattan(nb, goal)
                heapq.heappush(open_heap, (f, tentative, nb))

    return None


def adjacent_walkable_cells(grid: np.ndarray, y: int, x: int) -> list[tuple[int, int]]:
    """Walkable cells touching a given cell (used to stand next to a shelf)."""
    return [(ny, nx) for ny, nx in neighbors(grid, y, x)]


def find_cells(grid: np.ndarray, value: int) -> list[tuple[int, int]]:
    ys, xs = np.where(grid == value)
    return list(zip(ys.tolist(), xs.tolist()))


def load_grid(path: str) -> np.ndarray:
    with open(path) as f:
        data = json.load(f)
    return np.array(data["grid"], dtype=np.int8)


if __name__ == "__main__":
    import os
    import sys

    json_path = os.path.join(os.path.dirname(__file__), "trader_joes_union_square.json")
    if not os.path.exists(json_path):
        print(f"Floor plan not found at {json_path}", file=sys.stderr)
        sys.exit(1)

    grid = load_grid(json_path)

    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)
    if not entrances or not checkouts:
        print("Need at least one ENTRANCE and one CHECKOUT cell.", file=sys.stderr)
        sys.exit(1)

    start = entrances[0]
    goal = checkouts[len(checkouts) // 2]

    path = astar(grid, start, goal)
    if path is None:
        print(f"No path from {start} to {goal}")
        sys.exit(2)

    print(f"Path from entrance {start} to checkout {goal}: {len(path)} cells")
    print(f"First 5: {path[:5]}")
    print(f"Last 5:  {path[-5:]}")
