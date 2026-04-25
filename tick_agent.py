"""
Tick-based shopper agent with bounded-rational decisions.

Per tick the agent:
  1. perceives nearby zones within an attention radius
  2. scores unacquired list items + visible impulse candidates
  3. picks a target with softmax over utility (satisfice, don't optimize)
  4. moves 1 step along the cached A* leg toward that target's approach cell
  5. decrements patience; checks out early if patience runs out

Run: python tick_agent.py
"""

from __future__ import annotations

import math
import os
import random
from dataclasses import dataclass, field

import numpy as np

from agents import Zone, load_zones, render_heatmap
from archetypes import ARCHETYPES, Archetype, sample_archetype
from pathfinding import CHECKOUT, ENTRANCE, astar, find_cells, load_grid, manhattan

GRID_PATH = os.path.join(os.path.dirname(__file__), "trader_joes_union_square.json")


@dataclass
class Persona:
    """Behavioral knobs derived from an archetype."""
    attention_radius: int        # cells within which impulse zones are noticed
    impulse_rate: float          # base prob/tick of considering an impulse zone
    distance_weight: float       # alpha on walking cost in utility
    novelty_weight: float        # bonus for unvisited zones
    softmax_temp: float          # higher = more random; lower = more greedy
    patience_ticks: int          # max ticks before bailing to checkout


def persona_from_archetype(arc: Archetype, rng: random.Random) -> Persona:
    """Map an archetype to per-agent behavioral parameters with jitter."""
    j = lambda mu, sd: max(0.0, rng.gauss(mu, sd))
    if arc.name == "quick_trip":
        return Persona(
            attention_radius=int(j(6, 1.5)),
            impulse_rate=j(0.05, 0.02),
            distance_weight=j(0.20, 0.04),
            novelty_weight=j(0.10, 0.05),
            softmax_temp=j(1.0, 0.15),
            patience_ticks=int(j(160, 30)),
        )
    if arc.name == "stock_up":
        return Persona(
            attention_radius=int(j(10, 2)),
            impulse_rate=j(0.18, 0.05),
            distance_weight=j(0.06, 0.02),
            novelty_weight=j(0.30, 0.08),
            softmax_temp=j(1.7, 0.25),
            patience_ticks=int(j(600, 80)),
        )
    # browser
    return Persona(
        attention_radius=int(j(12, 2)),
        impulse_rate=j(0.30, 0.08),
        distance_weight=j(0.04, 0.02),
        novelty_weight=j(0.45, 0.10),
        softmax_temp=j(2.2, 0.3),
        patience_ticks=int(j(450, 70)),
    )


@dataclass
class Agent:
    archetype: Archetype
    persona: Persona
    pos: tuple[int, int]
    list_zones: list[Zone]                           # planned shopping list
    acquired: set[str] = field(default_factory=set)  # zone names already visited
    visited_counts: dict[str, int] = field(default_factory=dict)
    target: Zone | None = None
    leg: list[tuple[int, int]] = field(default_factory=list)  # cached path to target
    leg_idx: int = 0
    patience: int = 0
    bailed: bool = False


def _approach_distance(grid: np.ndarray, pos: tuple[int, int], zone: Zone) -> int:
    return min(manhattan(pos, c) for c in zone.approach_cells)


def _utility(agent: Agent, zone: Zone, grid: np.ndarray, on_list: bool) -> float:
    p = agent.persona
    base = 1.0 if on_list else 0.4
    novelty = p.novelty_weight if zone.name not in agent.visited_counts else 0.0
    dist = _approach_distance(grid, agent.pos, zone)
    return base + novelty - p.distance_weight * dist


def _softmax_pick(items: list[tuple[Zone, float]], temp: float, rng: random.Random) -> Zone:
    if not items:
        raise ValueError("nothing to pick")
    m = max(s for _, s in items)
    weights = [math.exp((s - m) / max(1e-3, temp)) for _, s in items]
    total = sum(weights)
    r = rng.random() * total
    acc = 0.0
    for (z, _), w in zip(items, weights):
        acc += w
        if r <= acc:
            return z
    return items[-1][0]


def _visible_impulse_zones(agent: Agent, all_zones: list[Zone]) -> list[Zone]:
    r = agent.persona.attention_radius
    out = []
    for z in all_zones:
        if z.name in agent.acquired or z in agent.list_zones:
            continue
        if any(manhattan(agent.pos, c) <= r for c in z.approach_cells):
            out.append(z)
    return out


def _choose_target(agent: Agent, all_zones: list[Zone], grid: np.ndarray, rng: random.Random) -> Zone | None:
    candidates: list[tuple[Zone, float]] = []
    for z in agent.list_zones:
        if z.name not in agent.acquired:
            candidates.append((z, _utility(agent, z, grid, on_list=True)))

    if rng.random() < agent.persona.impulse_rate:
        for z in _visible_impulse_zones(agent, all_zones):
            candidates.append((z, _utility(agent, z, grid, on_list=False)))

    if not candidates:
        return None
    return _softmax_pick(candidates, agent.persona.softmax_temp, rng)


def _set_leg(agent: Agent, grid: np.ndarray, target: Zone, rng: random.Random | None = None) -> bool:
    # Pick a random nearby approach cell (not always the closest) so groups of
    # shoppers heading to the same zone don't converge on the exact same spot.
    cells = sorted(target.approach_cells, key=lambda c: manhattan(agent.pos, c))
    k = max(1, min(4, len(cells)))
    approach = (rng.choice(cells[:k]) if rng is not None else cells[0])
    leg = astar(grid, agent.pos, approach)
    if leg is None or len(leg) < 1:
        return False
    agent.target = target
    agent.leg = leg
    agent.leg_idx = 0
    return True


def simulate_one(
    grid: np.ndarray,
    zones: list[Zone],
    entrances: list[tuple[int, int]],
    checkouts: list[tuple[int, int]],
    archetype: Archetype,
    rng: random.Random,
) -> list[tuple[int, int]]:
    persona = persona_from_archetype(archetype, rng)
    n_list = rng.randint(*archetype.n_visits_range)
    list_zones = rng.sample(zones, k=min(n_list, len(zones)))

    start = rng.choice(entrances)
    agent = Agent(
        archetype=archetype,
        persona=persona,
        pos=start,
        list_zones=list_zones,
        patience=persona.patience_ticks,
    )
    path: list[tuple[int, int]] = [start]

    while True:
        list_done = all(z.name in agent.acquired for z in agent.list_zones)
        if list_done or agent.patience <= 0:
            break

        if agent.target is None or agent.leg_idx >= len(agent.leg) - 1:
            if agent.target is not None:
                agent.acquired.add(agent.target.name)
                agent.visited_counts[agent.target.name] = agent.visited_counts.get(agent.target.name, 0) + 1
            target = _choose_target(agent, zones, grid, rng)
            if target is None or not _set_leg(agent, grid, target, rng):
                break
            if len(agent.leg) <= 1:
                # already adjacent to target: acquire on next loop iteration
                continue

        # reconsider mid-leg if a juicy impulse appears
        if (
            rng.random() < agent.persona.impulse_rate * 0.25
            and agent.leg_idx < len(agent.leg) - 2
        ):
            alt = _choose_target(agent, zones, grid, rng)
            if alt is not None and alt is not agent.target:
                _set_leg(agent, grid, alt, rng)

        if agent.leg_idx + 1 >= len(agent.leg):
            continue
        agent.leg_idx += 1
        agent.pos = agent.leg[agent.leg_idx]
        path.append(agent.pos)
        agent.patience -= 1

    if agent.patience <= 0 and not all(z.name in agent.acquired for z in agent.list_zones):
        agent.bailed = True

    checkout = min(checkouts, key=lambda c: manhattan(agent.pos, c))
    leg = astar(grid, agent.pos, checkout)
    if leg is not None:
        path.extend(leg[1:])
    return path


def run_simulation(
    grid: np.ndarray,
    n_agents: int = 50,
    seed: int = 42,
) -> tuple[np.ndarray, list[tuple[Archetype, list[tuple[int, int]]]]]:
    rng = random.Random(seed)
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    traffic = np.zeros(grid.shape, dtype=np.int32)
    runs: list[tuple[Archetype, list[tuple[int, int]]]] = []
    for _ in range(n_agents):
        arc = sample_archetype(rng)
        path = simulate_one(grid, zones, entrances, checkouts, arc, rng)
        runs.append((arc, path))
        for y, x in path:
            traffic[y, x] += 1
    return traffic, runs


if __name__ == "__main__":
    grid = load_grid(GRID_PATH)
    traffic, runs = run_simulation(grid, n_agents=50, seed=42)

    by_arc: dict[str, list[int]] = {}
    for arc, path in runs:
        by_arc.setdefault(arc.name, []).append(len(path))

    print(f"Agents: {len(runs)}")
    for name, lens in sorted(by_arc.items()):
        print(f"  {name:11s} n={len(lens):3d}  mean_path={sum(lens)/len(lens):6.1f}")

    out_png = os.path.join(os.path.dirname(__file__), "traffic_heatmap_tick.png")
    render_heatmap(grid, traffic, out_png)
    print(f"\nWrote {out_png}")
