"""
Bake the precomputed Trader Joe's layout + product catalog into a single
JSON file the React UI consumes (`superstore-ui/app/public/tj_layout.json`).

Inputs (already in repo):
  - public/baseline.json          — floor plan grid, shelf zones, archetype mix
  - products.json                 — product catalog

Output shape (matches what data.js expects):
  {
    "profile":   "...",
    "shelves":   [{id, cat, x, y, w, h, label}, ...]   # 100x65 viewBox
    "products":  [{name, brand, cat, price, margin}, ...]
    "archetype_mix": {...}
  }

Run once after data changes:
  python3 superstore-ui/build_tj_assets.py
"""
from __future__ import annotations

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASELINE = os.path.join(ROOT, "public", "baseline.json")
PRODUCTS = os.path.join(ROOT, "products.json")
OUT = os.path.join(ROOT, "superstore-ui", "app", "public", "tj_layout.json")

UI_W, UI_H = 100.0, 65.0

# Generic Trader Joe's profile — store-name agnostic per request.
PROFILE = (
    "Trader Joe's is a neighborhood grocery chain known for private-label "
    "frozen meals, snacks, and seasonal items at sharp prices. The store "
    "draws a dense urban customer base of students, young professionals, "
    "and downtown residents. Most shoppers are time-pressured and trip-"
    "oriented: a large share do quick top-ups, a meaningful share do "
    "weekly stock-up runs, and a smaller share browse for what's new. "
    "Customers are highly brand-loyal and conversion-rate is driven more "
    "by basket-size on must-have categories (frozen, dairy, produce, "
    "snacks) than by foot traffic alone."
)

# Map full zone name → short display label.
LABEL_OVERRIDES = {
    "Z01_FROZEN_BACK_WALL":      "Frozen Back",
    "Z02_FROZEN_AISLE_2":        "Frozen 2",
    "Z03_FROZEN_AISLE_3":        "Frozen 3",
    "Z04_DAIRY_RIGHT_WALL":      "Dairy",
    "Z05_PRODUCE_FRONT":         "Produce",
    "Z06_BAKERY_FRONT":          "Bakery",
    "Z07_FLOWERS_ENTRY":         "Flowers",
    "Z08_WINE_LEFT_WALL":        "Wine",
    "Z09_BEER_LEFT_WALL":        "Beer",
    "Z10_SNACKS_CENTER":         "Snacks",
    "Z11_PANTRY_CENTER":         "Pantry",
    "Z12_BEVERAGES_CENTER":      "Beverages",
    "Z13_BREAD_CENTER":          "Bread",
    "Z14_CHEESE_DELI":           "Cheese & Deli",
    "Z15_PREPARED_FOODS":        "Prepared",
    "Z16_BREAKFAST":             "Breakfast",
    "Z17_HOUSEHOLD":             "Household",
    "Z18_PERSONAL_CARE":         "Personal Care",
    "Z19_ENDCAP_ENTRY":          "Endcap",
    "Z20_ENDCAP_CHECKOUT":       "Checkout Endcap",
    "Z21_GRAB_AND_GO":           "Grab & Go",
    "Z22_SEASONAL":              "Seasonal",
}


def bbox(cells: list[list[int]]) -> tuple[int, int, int, int]:
    rows = [r for r, _ in cells]
    cols = [c for _, c in cells]
    r0, r1 = min(rows), max(rows) + 1
    c0, c1 = min(cols), max(cols) + 1
    return r0, c0, r1, c1


def main() -> None:
    with open(BASELINE) as f:
        baseline = json.load(f)
    with open(PRODUCTS) as f:
        prods = json.load(f)

    fp = baseline["floor_plan"]
    grid_h, grid_w = fp["height"], fp["width"]
    sx = UI_W / grid_w
    sy = UI_H / grid_h

    shelves = []
    for z in baseline["shelf_zones"]:
        r0, c0, r1, c1 = bbox(z["cells"])
        shelves.append({
            "id": f"z{z['id']:02d}",
            "cat": z["category"].lower(),
            "x": round(c0 * sx, 2),
            "y": round(r0 * sy, 2),
            "w": round((c1 - c0) * sx, 2),
            "h": round((r1 - r0) * sy, 2),
            "label": LABEL_OVERRIDES.get(z["name"], z["name"]),
        })

    products = [
        {
            "name": p["name"],
            "brand": "Trader Joe's",
            "cat": p["category"].lower(),
            "price": p["price"],
            "margin": round(p["margin_pct"] * 100),
        }
        for p in prods["products"]
    ]

    out = {
        "profile": PROFILE,
        "shelves": shelves,
        "products": products,
        "archetype_mix": baseline.get("archetype_mix", {}),
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(out, f, indent=2)
    print(f"wrote {OUT}: {len(shelves)} shelves, {len(products)} products")


if __name__ == "__main__":
    main()
