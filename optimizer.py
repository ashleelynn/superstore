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
        v["proximity_to_back"] = v["d_entrance"] / max_de       # 1 = farthest from entrance
        v["proximity_to_checkout"] = 1.0 - (v["d_checkout"] / max_dc)
    return raw


def _refrigerated_zones_for(category: str, zones: list[Zone]) -> list[Zone]:
    keywords = CATEGORY_TO_ZONE_KEYWORDS.get(category, ())
    return [z for z in zones if any(k in z.name.lower() for k in keywords)]


def heuristic_placement(
    products: list[dict],
    zones: list[Zone],
    grid: np.ndarray,
    weights: tuple[float, float, float],
    capacity: int = ZONE_CAPACITY_DEFAULT,
) -> dict[str, list[dict]]:
    """Greedy assignment of products to zones using a weighted score."""
    w_dest, w_imp, w_margin = weights
    features = _zone_features(grid, zones)
    placement: dict[str, list[dict]] = {z.name: [] for z in zones}

    sorted_products = sorted(
        products,
        key=lambda p: (p["destination_score"] + p["impulse_score"] + p["margin_pct"]),
        reverse=True,
    )

    for product in sorted_products:
        candidates: list[Zone]
        if product["category"] in REFRIGERATED:
            candidates = _refrigerated_zones_for(product["category"], zones) or list(zones)
        else:
            candidates = [z for z in zones if not any(
                k in z.name.lower()
                for cat in REFRIGERATED
                for k in CATEGORY_TO_ZONE_KEYWORDS[cat]
            )]
            if not candidates:
                candidates = list(zones)

        candidates = [z for z in candidates if len(placement[z.name]) < capacity]
        if not candidates:
            candidates = sorted(zones, key=lambda z: len(placement[z.name]))[:1]

        def score(zone: Zone) -> float:
            f = features[zone.name]
            endcap = 1.0 if f["is_endcap"] else 0.0
            return (
                w_dest   * product["destination_score"] * f["proximity_to_back"]
                + w_imp  * product["impulse_score"]     * f["proximity_to_checkout"]
                + w_margin * product["margin_pct"]      * endcap
            )

        best = max(candidates, key=score)
        placement[best.name].append(product)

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
    n_agents: int = 500,
    seed: int = 42,
) -> list[Candidate]:
    candidates: list[Candidate] = []
    for i, weights in enumerate(weight_grid):
        placement = heuristic_placement(products, zones, grid, weights)
        sim = run_full_simulation(grid, products, placement, n_agents=n_agents, seed=seed + i)
        candidates.append(Candidate(weights=weights, placement=placement, metrics=sim["metrics"], sim=sim))
    candidates.sort(key=lambda c: c.metrics["revenue"], reverse=True)
    return candidates


if __name__ == "__main__":
    here = os.path.dirname(__file__)
    grid = load_grid(os.path.join(here, "trader_joes_union_square.json"))
    products = load_products(os.path.join(here, "products.json"))
    zones = load_zones(grid)

    print(f"Generating {len(DEFAULT_WEIGHT_GRID)} candidates...")
    candidates = generate_candidates(products, zones, grid, n_agents=300, seed=42)

    print(f"\n{'rank':<5}{'weights':<22}{'revenue':>11}{'basket':>10}{'conv':>8}")
    for i, c in enumerate(candidates):
        m = c.metrics
        w = "(" + ",".join(f"{x:.1f}" for x in c.weights) + ")"
        print(f"{i+1:<5}{w:<22}${m['revenue']:>9.2f}${m['avg_basket']:>8.2f}{m['conversion']*100:>7.1f}%")

    best = candidates[0]
    print(f"\nWinner: weights={best.weights}, revenue=${best.metrics['revenue']}")
