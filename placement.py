"""
Default product placement: assign each product to a shelf zone by category match.
Step 7 will replace this with a heuristic optimizer; step 6 needs *some*
placement to run the decision model against.
"""

from __future__ import annotations

import json
import os
from collections import defaultdict

from agents import Zone, load_zones


CATEGORY_TO_ZONE_KEYWORDS: dict[str, tuple[str, ...]] = {
    "FROZEN":           ("frozen",),
    "DAIRY":            ("dairy",),
    "BEVERAGES":        ("beverage",),
    "SNACKS":           ("snacks", "impulse_candy"),
    "PANTRY":           ("canned_pasta", "pantry"),
    "INTERNATIONAL":    ("intl_condiments", "international"),
    "BREAKFAST_COFFEE": ("coffee_breakfast", "breakfast"),
    "PRODUCE":          ("produce",),
    "BAKERY":           ("bakery", "flowers_seasonal"),
    "WINE_CHEESE":      ("wine_end_cap", "cheese_island"),
}


def load_products(path: str) -> list[dict]:
    with open(path) as f:
        data = json.load(f)
    products = data["products"] if isinstance(data, dict) else data
    out: list[dict] = []
    for i, p in enumerate(products):
        record = dict(p)
        record.setdefault("sku", f"sku_{i+1:04d}")
        record.setdefault("demand_weight", round((p.get("destination_score", 0.5) + p.get("impulse_score", 0.5)) / 2, 3))
        out.append(record)
    return out


def default_placement(products: list[dict], zones: list[Zone]) -> dict[str, list[dict]]:
    """Map zone.name -> list of products assigned there."""
    by_zone: dict[str, list[dict]] = defaultdict(list)

    zone_buckets: dict[str, list[Zone]] = defaultdict(list)
    for zone in zones:
        zname = zone.name.lower()
        for category, keywords in CATEGORY_TO_ZONE_KEYWORDS.items():
            if any(k in zname for k in keywords):
                zone_buckets[category].append(zone)
                break

    for product in products:
        cat = product["category"]
        candidates = zone_buckets.get(cat, [])
        if not candidates:
            continue
        target = min(candidates, key=lambda z: len(by_zone[z.name]))
        by_zone[target.name].append(product)

    return dict(by_zone)


if __name__ == "__main__":
    import numpy as np

    from pathfinding import load_grid

    here = os.path.dirname(__file__)
    grid = load_grid(os.path.join(here, "trader_joes_union_square.json"))
    zones = load_zones(grid)
    products = load_products(os.path.join(here, "products.json"))
    placement = default_placement(products, zones)

    print(f"Products: {len(products)}, Zones: {len(zones)}")
    placed = sum(len(v) for v in placement.values())
    print(f"Placed: {placed}/{len(products)}")
    for zone in zones:
        items = placement.get(zone.name, [])
        if items:
            print(f"  {zone.name:35s} {len(items):3d} items")
