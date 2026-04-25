"""
Generative-agent tick loop: drives shoppers from cached LLM plans, no LLM
calls per tick.

Per tick:
  1. PERCEIVE   — log saw_zone events for any zone within attention radius
  2. RETRIEVE   — score open list items + recently-perceived zones
  3. PICK       — argmax score (deterministic given identical perception)
  4. MOVE       — one A* step toward target's approach cell
  5. ACQUIRE    — when adjacent, mark item done, append acquired event
  6. CHECKOUT   — when list weighted-completion >= 0.85 OR budget <= 0

Run:
    python -m genagents.tick_loop --n 5
"""

from __future__ import annotations

import argparse
import json
import os
import random
from dataclasses import dataclass, field

import numpy as np

from agents import Zone, load_zones
from genagents.memory_stream import (
    MemoryEvent,
    MemoryStream,
    importance_threshold_fired,
    recency,
    score_candidate,
)
from genagents.plan_generator import load_or_generate
from genagents.schema import ListItem, RouteStyle, ShoppingPlan
from pathfinding import CHECKOUT, ENTRANCE, astar, find_cells, load_grid, manhattan

HERE = os.path.dirname(__file__)
ROOT = os.path.dirname(HERE)
GRID_PATH = os.path.join(ROOT, "trader_joes_union_square.json")

# tick = ~1 sandbox second; 60 ticks ≈ 1 minute. Keep simple: 1 tick = 1 step.
TICKS_PER_MINUTE = 30
ATTENTION_RADIUS = 8


@dataclass
class Agent:
    plan: ShoppingPlan
    pos: tuple[int, int]
    memory: MemoryStream = field(default_factory=MemoryStream)
    leg: list[tuple[int, int]] = field(default_factory=list)
    leg_idx: int = 0
    target_zone: str | None = None
    target_kind: str = "list"   # "list" or "impulse"
    bailed: bool = False
    tick: int = 0


def _plan_from_dict(d: dict) -> ShoppingPlan:
    items = [ListItem(**it) for it in d["shopping_list"]]
    return ShoppingPlan(
        agent_id=d["agent_id"],
        persona=d["persona"],
        trip_intent=d["trip_intent"],
        archetype=d["archetype"],
        shopping_list=items,
        impulse_affinities=d["impulse_affinities"],
        budget_minutes=int(d["budget_minutes"]),
        route_style=d["route_style"],
    )


def _zone_index(zones: list[Zone], grid_json: dict) -> tuple[dict[str, Zone], dict[str, str]]:
    by_name = {z.name: z for z in zones}
    cat_by_name = {e["name"]: e.get("category", "") for e in grid_json["shelf_zones"]}
    return by_name, cat_by_name


def _approach_distance(pos: tuple[int, int], zone: Zone) -> int:
    return min(manhattan(pos, c) for c in zone.approach_cells)


def _open_items(plan: ShoppingPlan, acquired: set[str]) -> list[ListItem]:
    return [it for it in plan.shopping_list if it.zone not in acquired]


def _weighted_completion(plan: ShoppingPlan, acquired: set[str]) -> float:
    total = sum(it.priority for it in plan.shopping_list)
    if total == 0:
        return 1.0
    got = sum(it.priority for it in plan.shopping_list if it.zone in acquired)
    return got / total


def _perceive(agent: Agent, zones: list[Zone], cat_by_name: dict[str, str]) -> None:
    for z in zones:
        if z.name in agent.memory.acquired_zones():
            continue
        d = _approach_distance(agent.pos, z)
        if d <= ATTENTION_RADIUS:
            cat = cat_by_name.get(z.name, "")
            imp = agent.plan.impulse_affinities.get(cat, 0)
            agent.memory.append(MemoryEvent(
                tick=agent.tick, kind="saw_zone", zone=z.name,
                category=cat, importance=imp,
            ))


def _pick_target(
    agent: Agent, zones_by_name: dict[str, Zone], cat_by_name: dict[str, str]
) -> Zone | None:
    acquired = agent.memory.acquired_zones()
    open_items = _open_items(agent.plan, acquired)
    if not open_items:
        return None

    # route_style nudges list ordering when distances tie
    if agent.plan.route_style == "list_order":
        open_items = sorted(open_items, key=lambda it: agent.plan.shopping_list.index(it))

    best: tuple[float, Zone] | None = None

    # list candidates
    for it in open_items:
        z = zones_by_name.get(it.zone)
        if z is None:
            continue
        d = _approach_distance(agent.pos, z)
        cat = cat_by_name.get(z.name, "")
        rec = recency(agent.tick, agent.memory.last_seen_tick(z.name))
        s = score_candidate(
            list_priority=it.priority,
            impulse_affinity=agent.plan.impulse_affinities.get(cat, 0),
            recency_score=rec,
            distance=d,
        )
        if best is None or s > best[0]:
            best = (s, z)

    # impulse candidates: zones not on list, recently perceived, high affinity
    seen = {ev.zone for ev in agent.memory.events if ev.kind == "saw_zone"}
    list_zones = {it.zone for it in agent.plan.shopping_list}
    for name in seen - list_zones - acquired:
        z = zones_by_name.get(name)
        if z is None:
            continue
        cat = cat_by_name.get(name, "")
        affinity = agent.plan.impulse_affinities.get(cat, 0)
        d = _approach_distance(agent.pos, z)
        if not importance_threshold_fired(impulse_affinity=affinity, distance=d):
            continue
        rec = recency(agent.tick, agent.memory.last_seen_tick(name))
        s = score_candidate(
            list_priority=0, impulse_affinity=affinity,
            recency_score=rec, distance=d,
        )
        if best is None or s > best[0]:
            best = (s, z)

    return best[1] if best else None


def _set_leg(agent: Agent, grid: np.ndarray, target: Zone, rng: random.Random) -> bool:
    cells = sorted(target.approach_cells, key=lambda c: manhattan(agent.pos, c))
    approach = rng.choice(cells[: max(1, min(3, len(cells)))])
    leg = astar(grid, agent.pos, approach)
    if leg is None or len(leg) < 1:
        return False
    agent.target_zone = target.name
    agent.leg = leg
    agent.leg_idx = 0
    return True


def simulate_one(
    grid: np.ndarray,
    grid_json: dict,
    zones: list[Zone],
    entrances: list[tuple[int, int]],
    checkouts: list[tuple[int, int]],
    plan: ShoppingPlan,
    rng: random.Random,
) -> tuple[list[tuple[int, int]], MemoryStream]:
    zones_by_name, cat_by_name = _zone_index(zones, grid_json)
    start = rng.choice(entrances)
    agent = Agent(plan=plan, pos=start)
    path: list[tuple[int, int]] = [start]
    budget_ticks = plan.budget_minutes * TICKS_PER_MINUTE

    while agent.tick < budget_ticks:
        if _weighted_completion(plan, agent.memory.acquired_zones()) >= 0.85:
            break

        _perceive(agent, zones, cat_by_name)

        # pick / re-pick target if needed
        if agent.target_zone is None or agent.leg_idx >= len(agent.leg) - 1:
            if agent.target_zone is not None:
                # arrived at previous target
                z = zones_by_name[agent.target_zone]
                cat = cat_by_name.get(z.name, "")
                agent.memory.append(MemoryEvent(
                    tick=agent.tick, kind="acquired", zone=z.name,
                    category=cat, importance=agent.plan.impulse_affinities.get(cat, 0),
                ))
            target = _pick_target(agent, zones_by_name, cat_by_name)
            if target is None:
                break
            if not _set_leg(agent, grid, target, rng):
                break
            if len(agent.leg) <= 1:
                continue

        agent.leg_idx += 1
        agent.pos = agent.leg[agent.leg_idx]
        path.append(agent.pos)
        agent.tick += 1

    if _weighted_completion(plan, agent.memory.acquired_zones()) < 0.85:
        agent.bailed = True

    checkout = min(checkouts, key=lambda c: manhattan(agent.pos, c))
    leg = astar(grid, agent.pos, checkout)
    if leg is not None:
        path.extend(leg[1:])
    return path, agent.memory


def run_simulation(
    n_agents: int = 50, seed: int = 42
) -> tuple[np.ndarray, list[tuple[ShoppingPlan, list[tuple[int, int]], MemoryStream, bool]]]:
    rng = random.Random(seed)
    grid = load_grid(GRID_PATH)
    grid_json = json.load(open(GRID_PATH))
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    plans = [_plan_from_dict(d) for d in load_or_generate(n_agents)]
    traffic = np.zeros(grid.shape, dtype=np.int32)
    runs = []
    for plan in plans:
        path, mem = simulate_one(grid, grid_json, zones, entrances, checkouts, plan, rng)
        bailed = _weighted_completion(plan, mem.acquired_zones()) < 0.85
        runs.append((plan, path, mem, bailed))
        for y, x in path:
            traffic[y, x] += 1
    return traffic, runs


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=5)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--render", action="store_true")
    args = ap.parse_args()

    traffic, runs = run_simulation(args.n, args.seed)
    print(f"Agents: {len(runs)}")
    bailed = sum(1 for *_, b in runs if b)
    print(f"Bailed: {bailed}/{len(runs)}")
    for plan, path, mem, b in runs[:5]:
        acquired = mem.acquired_zones()
        impulses = [e.zone for e in mem.events if e.kind == "acquired"
                    and e.zone not in {it.zone for it in plan.shopping_list}]
        print(f"  {plan.agent_id} {plan.archetype:9s} steps={len(path):4d} "
              f"acquired={len(acquired)}/{len(plan.shopping_list)} "
              f"impulses={impulses or '-'} bailed={b}")

    if args.render:
        from agents import render_heatmap
        out = os.path.join(HERE, "traffic_genagents.png")
        render_heatmap(load_grid(GRID_PATH), traffic, out)
        print(f"\nWrote {out}")
