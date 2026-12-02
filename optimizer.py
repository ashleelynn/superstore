"""
Step 7: heuristic placement optimizer.

For each (product, zone) pair, score:
  + destination_score * proximity_to_back   (destination items deep in store)
  + impulse_score     * proximity_to_checkout (impulse within reach of checkout)
  + margin_pct        * endcap_bonus        (high-margin items get endcaps)

Hard constraint: refrigerated categories (FROZEN, DAIRY, BEVERAGES) must
stay in their dedicated refrigerated zones. Everything else is fair game.

Generate K candidate layouts by perturbing the three weights, simulate each,
return them sorted by total revenue.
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
    find_cells,
    load_grid,
)
from placement import CATEGORY_TO_ZONE_KEYWORDS, load_products
from simulate import run_full_simulation


REFRIGERATED = {"FROZEN", "DAIRY", "BEVERAGES"}
ZONE_CAPACITY_DEFAULT = 30
ENDCAP_KEYWORDS = ("end_cap", "impulse", "cheese_island", "flowers")


@dataclass
class Candidate:
    weights: tuple[float, float, float]
    placement: dict[str, list[dict]]
    metrics: dict
    sim: dict


def _zone_centroid(zone: Zone) -> tuple[float, float]:
    ys = [y for y, _ in zone.shelf_cells]
    xs = [x for _, x in zone.shelf_cells]
    return sum(ys) / len(ys), sum(xs) / len(xs)


def _euclid(a: tuple[float, float], b: tuple[float, float]) -> float:
    return math.hypot(a[0] - b[0], a[1] - b[1])


def _zone_features(grid: np.ndarray, zones: list[Zone]) -> dict[str, dict]:
    """Compute per-zone proximity features in [0, 1]."""
    entrances = find_cells(grid, ENTRANCE)
    checkouts = find_cells(grid, CHECKOUT)
    ent = (sum(y for y, _ in entrances) / len(entrances), sum(x for _, x in entrances) / len(entrances))
    chk = (sum(y for y, _ in checkouts) / len(checkouts), sum(x for _, x in checkouts) / len(checkouts))

    raw: dict[str, dict] = {}
    for z in zones:
        c = _zone_centroid(z)
        raw[z.name] = {
            "centroid": c,
            "d_entrance": _euclid(c, ent),
            "d_checkout": _euclid(c, chk),
            "size": len(z.shelf_cells),
            "is_endcap": any(k in z.name.lower() for k in ENDCAP_KEYWORDS),
        }

    max_de = max(v["d_entrance"] for v in raw.values()) or 1.0
    max_dc = max(v["d_checkout"] for v in raw.values()) or 1.0
    for v in raw.values():
        # proximity_to_entrance: 1 at entrance, 0 at the far back. Destination
        # items belong here because shoppers hit these zones with full budgets;
        # placing them deep starves stock-up baskets.
        v["proximity_to_entrance"] = 1.0 - (v["d_entrance"] / max_de)
        v["proximity_to_checkout"] = 1.0 - (v["d_checkout"] / max_dc)
    return raw


def _category_zones_for(category: str, zones: list[Zone]) -> list[Zone]:
    keywords = CATEGORY_TO_ZONE_KEYWORDS.get(category, ())
    return [z for z in zones if any(k in z.name.lower() for k in keywords)]


def _pair_score(product: dict, zone: Zone, features: dict, weights: tuple[float, float, float]) -> float:
    w_dest, w_imp, w_margin = weights
    f = features[zone.name]
    endcap = 1.0 if f["is_endcap"] else 0.0
    return (
        w_dest   * product["destination_score"] * f["proximity_to_entrance"]
        + w_imp  * product["impulse_score"]     * f["proximity_to_checkout"]
        + w_margin * product["margin_pct"]      * endcap
    )


def heuristic_placement(
    products: list[dict],
    zones: list[Zone],
    grid: np.ndarray,
    weights: tuple[float, float, float],
    capacity: int = ZONE_CAPACITY_DEFAULT,
) -> dict[str, list[dict]]:
    """Stratified placement: every zone in a category keeps a roughly equal
    item count, but strategic zones (e.g. checkout-adjacent for impulse) get
    the best item in each quality tier.

    For each category we:
      1. Rank zones by strategic value (using the placement weights).
      2. Rank products by composite score.
      3. Assign with snake/round-robin so the strategic zone receives the
         best item from every tier and the worst zone receives the worst
         item from every tier. Counts stay balanced; quality stays mixed.

    Category coherence is a HARD constraint.
    """
    w_dest, w_imp, w_margin = weights
    features = _zone_features(grid, zones)
    placement: dict[str, list[dict]] = {z.name: [] for z in zones}

    by_category: dict[str, list[dict]] = {}
    for p in products:
        by_category.setdefault(p["category"], []).append(p)

    def zone_strategic_value(z: Zone) -> float:
        f = features[z.name]
        endcap = 1.0 if f["is_endcap"] else 0.0
        return (
            w_dest * f["proximity_to_entrance"]
            + w_imp * f["proximity_to_checkout"]
            + w_margin * endcap
        )

    def product_composite(p: dict) -> float:
        return (
            w_dest * p["destination_score"]
            + w_imp * p["impulse_score"]
            + w_margin * p["margin_pct"]
        )

    for category, items in by_category.items():
        cat_zones = _category_zones_for(category, zones) or list(zones)
        if len(cat_zones) == 1:
            placement[cat_zones[0].name].extend(items)
            continue

        sorted_zones = sorted(cat_zones, key=zone_strategic_value, reverse=True)
        sorted_products = sorted(items, key=product_composite, reverse=True)

        for i, product in enumerate(sorted_products):
            target = sorted_zones[i % len(sorted_zones)]
            placement[target.name].append(product)

    return {k: v for k, v in placement.items() if v}


def antipattern_placement(
    products: list[dict],
    zones: list[Zone],
    grid: np.ndarray,
    capacity: int = ZONE_CAPACITY_DEFAULT,
) -> dict[str, list[dict]]:
    """The 'bad consultant' baseline: deliberately maximize misalignment.

    High-impulse items get buried deep, destination items get crammed by the
    entrance where buyers already know what they want, low-margin items hog
    the endcaps. Category coherence is still respected -- the misplacement
    happens *within* category, choosing the worst-fit zone for each product.
    """
    features = _zone_features(grid, zones)
    placement: dict[str, list[dict]] = {z.name: [] for z in zones}

    by_category: dict[str, list[dict]] = {}
    for p in products:
        by_category.setdefault(p["category"], []).append(p)

    weights = (1.0, 1.0, 1.0)
    for category, items in by_category.items():
        cat_zones = _category_zones_for(category, zones) or list(zones)
        if len(cat_zones) == 1:
            placement[cat_zones[0].name].extend(items)
            continue

        target_per_zone = max(1, len(items) // len(cat_zones))
        # NEGATE the score so the worst-fit zone wins.
        pairs = [
            (-_pair_score(p, z, features, weights), p["sku"], p, z)
            for p in items
            for z in cat_zones
        ]
        pairs.sort(key=lambda t: t[0], reverse=True)

        assigned: set[str] = set()
        zone_load: dict[str, int] = {z.name: 0 for z in cat_zones}
        for _, sku, product, zone in pairs:
            if sku in assigned or zone_load[zone.name] >= target_per_zone:
                continue
            placement[zone.name].append(product)
            zone_load[zone.name] += 1
            assigned.add(sku)

        leftover = [p for p in items if p["sku"] not in assigned]
        for product in leftover:
            target = min(cat_zones, key=lambda z: zone_load[z.name])
            placement[target.name].append(product)
            zone_load[target.name] += 1

    return {k: v for k, v in placement.items() if v}


DEFAULT_WEIGHT_GRID: list[tuple[float, float, float]] = [
    (1.0, 1.0, 0.5),
    (1.4, 0.7, 0.5),
    (0.7, 1.4, 0.5),
    (1.0, 1.0, 1.2),
    (1.6, 0.6, 0.8),
    (0.6, 1.6, 0.8),
    (1.0, 1.0, 0.0),
]


def generate_candidates(
    products: list[dict],
    zones: list[Zone],
    grid: np.ndarray,
    weight_grid: list[tuple[float, float, float]] = DEFAULT_WEIGHT_GRID,
    n_agents: int = 50,
    seed: int = 42,
    mix: dict[str, float] | None = None,
    simulate_fn=run_full_simulation,
) -> list[Candidate]:
    candidates: list[Candidate] = []
    sim_kwargs = {"mix": mix} if mix is not None else {}
    for weights in weight_grid:
        placement = heuristic_placement(products, zones, grid, weights)
        sim = simulate_fn(grid, products, placement, n_agents=n_agents, seed=seed, **sim_kwargs)
        candidates.append(Candidate(weights=weights, placement=placement, metrics=sim["metrics"], sim=sim))
    candidates.sort(key=lambda c: c.metrics["revenue"], reverse=True)
    return candidates


if __name__ == "__main__":
    here = os.path.dirname(__file__)
    grid = load_grid(os.path.join(here, "trader_joes_union_square.json"))
    products = load_products(os.path.join(here, "products.json"))
    zones = load_zones(grid)

    print(f"Generating {len(DEFAULT_WEIGHT_GRID)} candidates...")
    candidates = generate_candidates(products, zones, grid, n_agents=50, seed=42)

    print(f"\n{'rank':<5}{'weights':<22}{'revenue':>11}{'basket':>10}{'conv':>8}")
    for i, c in enumerate(candidates):
        m = c.metrics
        w = "(" + ",".join(f"{x:.1f}" for x in c.weights) + ")"
        print(f"{i+1:<5}{w:<22}${m['revenue']:>9.2f}${m['avg_basket']:>8.2f}{m['conversion']*100:>7.1f}%")

    best = candidates[0]
    print(f"\nWinner: weights={best.weights}, revenue=${best.metrics['revenue']}")
