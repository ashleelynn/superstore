"""
Step 6: utility-based decision model + full simulation run.

Each agent walks entrance -> shelf approaches -> checkout. At each shelf
encounter it samples a few products from the zone and applies a per-archetype
utility function. If utility > threshold AND price <= remaining budget AND
the SKU isn't already in basket, the agent buys it.

Outputs traffic, dwell, and revenue heatmaps; per-agent baskets and spend;
aggregate metrics matching schemas/recommendation.schema.json.
"""

from __future__ import annotations

import os
import random
from dataclasses import dataclass, field

import numpy as np

from agents import Zone, load_zones
from archetypes import (
    ARCHETYPES,
    DEFAULT_MIX,
    Archetype,
    _pick_approach_with_partial,
    _store_center,
    _ccw_angle,
    _zone_centroid,
    sample_archetype,
)
from pathfinding import (
    CHECKOUT,
    ENTRANCE,
    PASSABLE,
    astar,
    find_cells,
    load_grid,
)
from placement import default_placement, load_products


# Per-archetype utility weights:
# (w_destination, w_impulse, w_margin, w_price_penalty, threshold, n_sample)
# Thresholds intentionally tight so most items are *almost* bought; strategic
# placement (position bonus) is what pushes marginal items across.
UTILITY_PARAMS: dict[str, tuple[float, float, float, float, float, int]] = {
    "quick_trip": (0.30, 0.95, 0.10, 0.40, 1.05, 2),
    "stock_up":   (0.95, 0.25, 0.15, 0.20, 0.95, 3),
    "browser":    (0.45, 0.85, 0.20, 0.25, 1.00, 3),
}

# Zone-name keywords that grant a shelf-position bonus to items placed there.
# The simulator gives small utility boosts when (zone, product) match -- this
# is the signal the placement optimizer can actually exploit.
ENDCAP_ZONE_KEYWORDS = ("end_cap", "impulse", "cheese_island")
CHECKOUT_ADJACENT_KEYWORDS = ("impulse", "near_queue", "checkout")
POSITION_BONUS_IMPULSE = 0.55
POSITION_BONUS_MARGIN = 0.40

DWELL_PER_CELL = 1.5  # seconds per cell traversed (rough)
DWELL_PER_PURCHASE = 8.0


@dataclass
class AgentResult:
    archetype: str
    path: list[tuple[int, int]]
    basket: list[str] = field(default_factory=list)
    spend: float = 0.0
    dwell_sec: float = 0.0


def utility(product: dict, archetype: Archetype, budget_remaining: float, rng: random.Random) -> float:
    w_dest, w_imp, w_margin, w_price, _thresh, _n = UTILITY_PARAMS[archetype.name]
    price = product["price"]
    affordability = max(0.0, 1.0 - (price / max(budget_remaining, 1e-3)))
    noise = rng.gauss(0, 0.1)
    return (
        w_dest * product["destination_score"]
        + w_imp * product["impulse_score"]
        + w_margin * product["margin_pct"]
        - w_price * (1.0 - affordability)
        + noise
    )


def shelf_encounter(
    zone: Zone,
    placement: dict[str, list[dict]],
    archetype: Archetype,
    basket_skus: set[str],
    budget_remaining: float,
    rng: random.Random,
) -> list[dict]:
    """Return list of products purchased at this shelf encounter."""
    items = placement.get(zone.name, [])
    if not items:
        return []
    _, _, _, _, threshold, n_sample = UTILITY_PARAMS[archetype.name]

    zname = zone.name.lower()
    is_endcap = any(k in zname for k in ENDCAP_ZONE_KEYWORDS)
    is_checkout_adjacent = any(k in zname for k in CHECKOUT_ADJACENT_KEYWORDS)

    sampled = rng.sample(items, k=min(n_sample, len(items)))
    bought: list[dict] = []
    for product in sampled:
        if product["sku"] in basket_skus or product["price"] > budget_remaining:
            continue
        position_bonus = 0.0
        if is_checkout_adjacent:
            position_bonus += POSITION_BONUS_IMPULSE * product["impulse_score"]
        if is_endcap:
            position_bonus += POSITION_BONUS_MARGIN * product["margin_pct"]
        if utility(product, archetype, budget_remaining, rng) + position_bonus > threshold:
            bought.append(product)
            basket_skus.add(product["sku"])
            budget_remaining -= product["price"]
    return bought


def walk_and_shop(
    grid: np.ndarray,
    zones: list[Zone],
    placement: dict[str, list[dict]],
    entrances: list[tuple[int, int]],
    checkouts: list[tuple[int, int]],
    archetype: Archetype,
    rng: random.Random,
    traffic: np.ndarray,
    dwell: np.ndarray,
    revenue: np.ndarray,
) -> AgentResult:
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

    budget = max(5.0, rng.gauss(archetype.budget_mean, archetype.budget_mean * 0.25))
    basket_skus: set[str] = set()
    basket: list[dict] = []
    spend = 0.0
    purchase_dwell = 0.0

    for zone in chosen:
        target = _pick_approach_with_partial(zone, rng, archetype.partial_aisle_prob)
        leg = astar(grid, current, target)
        if leg is None:
            continue
        path.extend(leg[1:])
        current = target

        bought = shelf_encounter(zone, placement, archetype, basket_skus, budget - spend, rng)
        if bought:
            for product in bought:
                spend += product["price"]
                revenue[target[0], target[1]] += product["price"]
            basket.extend(bought)
            purchase_dwell += DWELL_PER_PURCHASE * len(bought)

    checkout = min(checkouts, key=lambda c: abs(c[0] - current[0]) + abs(c[1] - current[1]))
    leg = astar(grid, current, checkout)
    if leg is not None:
        path.extend(leg[1:])

    for y, x in path:
        traffic[y, x] += 1
        dwell[y, x] += DWELL_PER_CELL
    if basket:
        for product in basket:
            pass

    total_dwell = len(path) * DWELL_PER_CELL + purchase_dwell

    return AgentResult(
        archetype=archetype.name,
        path=path,
        basket=[p["sku"] for p in basket],
        spend=round(spend, 2),
        dwell_sec=round(total_dwell, 1),
    )


def run_full_simulation(
    grid: np.ndarray,
    products: list[dict],
    placement_map: dict[str, list[dict]],
    n_agents: int = 50,
    seed: int = 42,
    mix: dict[str, float] = DEFAULT_MIX,
) -> dict:
    rng = random.Random(seed)
    zones = load_zones(grid)
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)

    traffic = np.zeros(grid.shape, dtype=np.int32)
    dwell = np.zeros(grid.shape, dtype=np.float32)
    revenue = np.zeros(grid.shape, dtype=np.float32)

    results: list[AgentResult] = []
    for _ in range(n_agents):
        arc = sample_archetype(rng, mix)
        res = walk_and_shop(
            grid, zones, placement_map, entrances, checkouts, arc, rng,
            traffic, dwell, revenue,
        )
        results.append(res)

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
    here = os.path.dirname(__file__)
    grid = load_grid(os.path.join(here, "trader_joes_union_square.json"))
    products = load_products(os.path.join(here, "products.json"))
    zones = load_zones(grid)
    placement_map = default_placement(products, zones)

    out = run_full_simulation(grid, products, placement_map, n_agents=50, seed=42)
    m = out["metrics"]

    print(f"Agents:        {m['n_agents']}")
    print(f"Total revenue: ${m['revenue']:.2f}")
    print(f"Avg basket:    ${m['avg_basket']:.2f}")
    print(f"Conversion:    {m['conversion']*100:.1f}%")
    print(f"Avg dwell:     {m['avg_dwell_sec']:.1f}s")

    by_arc: dict[str, list[float]] = {}
    for r in out["results"]:
        by_arc.setdefault(r.archetype, []).append(r.spend)
    print("\nBy archetype:")
    for name, spends in sorted(by_arc.items()):
        non_zero = [s for s in spends if s > 0]
        conv = len(non_zero) / len(spends)
        avg = sum(non_zero) / len(non_zero) if non_zero else 0
        print(f"  {name:11s} n={len(spends):3d}  conv={conv*100:5.1f}%  avg_basket=${avg:6.2f}")
