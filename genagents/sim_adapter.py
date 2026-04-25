"""
Drop-in replacement for simulate.run_full_simulation that uses
LLM-generated shopper plans + the genagents tick loop instead of the
softmax/utility random-list sim.

Signature is identical so pipeline.py can swap implementations behind
a flag. We reuse the existing shelf_encounter utility model from
simulate.py for the purchase decision, so revenue/basket math stays
consistent with the rest of the system.
"""

from __future__ import annotations

import json
import os
import random

import numpy as np

from agents import Zone, load_zones
from archetypes import ARCHETYPES, DEFAULT_MIX, Archetype
from genagents.plan_generator import load_or_generate
from genagents.schema import ListItem, ShoppingPlan
from genagents.tick_loop import (
    GRID_PATH,
    _plan_from_dict,
    simulate_one as _simulate_movement,
)
from pathfinding import CHECKOUT, ENTRANCE, find_cells, load_grid
from simulate import (
    DWELL_PER_CELL,
    DWELL_PER_PURCHASE,
    AgentResult,
    shelf_encounter,
)


def _archetype_by_name(name: str) -> Archetype:
    if name in ARCHETYPES:
        return ARCHETYPES[name]
    return next(iter(ARCHETYPES.values()))


def run_full_simulation(
    grid: np.ndarray,
    products: list[dict],
    placement_map: dict[str, list[dict]],
    n_agents: int = 50,
    seed: int = 42,
    mix: dict[str, float] = DEFAULT_MIX,   # ignored: cached plans already encode diversity
) -> dict:
    rng = random.Random(seed)
    grid_json = json.load(open(GRID_PATH))
    zones = load_zones(grid)
    zones_by_name = {z.name: z for z in zones}
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    plans_raw = load_or_generate(n_agents)
    plans = [_plan_from_dict(d) for d in plans_raw]

    traffic = np.zeros(grid.shape, dtype=np.int32)
    dwell = np.zeros(grid.shape, dtype=np.float32)
    revenue = np.zeros(grid.shape, dtype=np.float32)

    results: list[AgentResult] = []
    for plan in plans:
        path, mem = _simulate_movement(
            grid, grid_json, zones, entrances, checkouts, plan, rng,
        )
        archetype = _archetype_by_name(plan.archetype)
        budget = max(5.0, rng.gauss(archetype.budget_mean, archetype.budget_mean * 0.25))

        basket_skus: set[str] = set()
        basket: list[dict] = []
        spend = 0.0
        purchase_dwell = 0.0

        # Each acquired zone in the memory stream becomes a shelf encounter.
        for ev in mem.events:
            if ev.kind != "acquired":
                continue
            zone = zones_by_name.get(ev.zone)
            if zone is None:
                continue
            bought = shelf_encounter(
                zone, placement_map, archetype, basket_skus, budget - spend, rng,
            )
            if bought:
                # Attribute revenue to the zone's first shelf cell (close enough
                # for a heatmap).
                y, x = zone.shelf_cells[0]
                for product in bought:
                    spend += product["price"]
                    revenue[y, x] += product["price"]
                basket.extend(bought)
                purchase_dwell += DWELL_PER_PURCHASE * len(bought)

        for y, x in path:
            traffic[y, x] += 1
            dwell[y, x] += DWELL_PER_CELL

        total_dwell = len(path) * DWELL_PER_CELL + purchase_dwell
        results.append(AgentResult(
            archetype=plan.archetype,
            path=path,
            basket=[p["sku"] for p in basket],
            spend=round(spend, 2),
            dwell_sec=round(total_dwell, 1),
        ))

    total_revenue = sum(r.spend for r in results)
    converted = sum(1 for r in results if r.basket)
    avg_basket = total_revenue / converted if converted else 0.0
    avg_dwell = sum(r.dwell_sec for r in results) / len(results)

    return {
        "traffic": traffic,
        "dwell": dwell,
        "revenue": revenue,
        "results": results,
        "metrics": {
            "revenue": round(total_revenue, 2),
            "avg_basket": round(avg_basket, 2),
            "conversion": round(converted / n_agents, 3),
            "avg_dwell_sec": round(avg_dwell, 1),
            "n_agents": n_agents,
        },
    }


if __name__ == "__main__":
    from placement import default_placement, load_products

    here = os.path.dirname(os.path.dirname(__file__))
    grid = load_grid(GRID_PATH)
    products = load_products(os.path.join(here, "products.json"))
    zones = load_zones(grid)
    placement = default_placement(products, zones)

    out = run_full_simulation(grid, products, placement, n_agents=10, seed=42)
    m = out["metrics"]
    print(f"Agents:        {m['n_agents']}")
    print(f"Total revenue: ${m['revenue']:.2f}")
    print(f"Avg basket:    ${m['avg_basket']:.2f}")
    print(f"Conversion:    {m['conversion']*100:.1f}%")
    print(f"Avg dwell:     {m['avg_dwell_sec']:.1f}s")
