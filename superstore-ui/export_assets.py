"""
Export the simulation inputs the browser engine needs into superstore-ui/app/src/data/.

  personas.json         the 50 cached LLM shopper plans, with zones mapped to product categories
                        so the same shoppers can walk any store blueprint
  products.json         the product catalog (+ a small floral set the personas ask for)
  tj_union_square.json  the Trader Joe's Union Square grid and shelf zones

Run after products.json, the grid, or genagents/agent_plans_cache.json change:
  python3 superstore-ui/export_assets.py
"""
from __future__ import annotations

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "superstore-ui", "app", "src", "data")

ZONE_TO_CATEGORY = {
    "Z01_FROZEN_BACK_WALL": "FROZEN",
    "Z02_DAIRY_WEST_WALL": "DAIRY",
    "Z03_BEVERAGE_EAST_WALL": "BEVERAGES",
    "Z04_AISLE_A_SNACKS": "SNACKS",
    "Z05_AISLE_B_CANNED_PASTA": "PANTRY",
    "Z06_AISLE_C_INTL_CONDIMENTS": "INTERNATIONAL",
    "Z07_AISLE_D_COFFEE_BREAKFAST": "BREAKFAST_COFFEE",
    "Z08_AISLE_E_HOUSEHOLD_PAPER": "PANTRY",
    "Z14_WINE_END_CAP": "WINE_CHEESE",
    "Z15_CHEESE_ISLAND": "WINE_CHEESE",
    "Z17_PRODUCE_TABLE_1": "PRODUCE",
    "Z18_PRODUCE_TABLE_2": "PRODUCE",
    "Z19_PRODUCE_TABLE_3": "PRODUCE",
    "Z21_BAKERY": "BAKERY",
    "Z22_FLOWERS_SEASONAL": "FLORAL",
    "Z23_IMPULSE_QUEUE": "SNACKS",
}

AFFINITY_TO_CATEGORY = {
    "snacks": "SNACKS",
    "produce": "PRODUCE",
    "beverage": "BEVERAGES",
    "dairy": "DAIRY",
    "flowers": "FLORAL",
    "frozen": "FROZEN",
    "bakery": "BAKERY",
    "cheese": "WINE_CHEESE",
    "wine": "WINE_CHEESE",
}

# (name, price, margin, destination score, impulse score), kept inside the
# ranges the rest of the catalog uses.
FLORAL = [
    ("Mixed Bouquet", 5.99, 0.45, 0.35, 0.70),
    ("Tulips Bunch", 4.99, 0.42, 0.30, 0.65),
    ("Dozen Roses", 9.99, 0.48, 0.45, 0.55),
    ("Potted Orchid", 12.99, 0.46, 0.40, 0.45),
    ("Sunflowers", 3.99, 0.40, 0.25, 0.65),
    ("Hydrangea Stems", 7.99, 0.44, 0.30, 0.55),
    ("Eucalyptus Bundle", 3.49, 0.42, 0.20, 0.60),
    ("Seasonal Wreath", 14.99, 0.50, 0.30, 0.40),
]


def export_personas() -> list[dict]:
    with open(os.path.join(ROOT, "genagents", "agent_plans_cache.json")) as f:
        plans = json.load(f)
    out = []
    for p in plans:
        items = [
            {"item": it["item"], "cat": ZONE_TO_CATEGORY[it["zone"]], "p": it["priority"]}
            for it in p["shopping_list"]
            if it["zone"] in ZONE_TO_CATEGORY
        ]
        aff: dict[str, int] = {}
        for k, v in p["impulse_affinities"].items():
            cat = AFFINITY_TO_CATEGORY.get(k)
            if cat:
                aff[cat] = max(aff.get(cat, 0), int(v))
        out.append({
            "id": p["agent_id"],
            "name": p["persona"].split(",", 1)[0].strip(),
            "intent": p["trip_intent"],
            "archetype": p["archetype"],
            "route": p["route_style"],
            "minutes": int(p["budget_minutes"]),
            "list": items,
            "aff": aff,
        })
    return out


def export_products() -> list[dict]:
    with open(os.path.join(ROOT, "products.json")) as f:
        data = json.load(f)
    products = [
        {
            "name": p["name"],
            "cat": p["category"],
            "price": p["price"],
            "margin": p["margin_pct"],
            "dest": p["destination_score"],
            "imp": p["impulse_score"],
        }
        for p in data["products"]
    ]
    products += [
        {"name": n, "cat": "FLORAL", "price": price, "margin": m, "dest": d, "imp": i}
        for n, price, m, d, i in FLORAL
    ]
    return products


def export_grid() -> dict:
    with open(os.path.join(ROOT, "trader_joes_union_square.json")) as f:
        g = json.load(f)
    return {
        "rows": [" ".join(str(v) for v in row).replace(" ", "") for row in g["grid"]],
        "zones": [{"name": z["name"], "boxes": z["boxes"]} for z in g["shelf_zones"]],
    }


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    outputs = {
        "personas.json": export_personas(),
        "products.json": export_products(),
        "tj_union_square.json": export_grid(),
    }
    for name, payload in outputs.items():
        path = os.path.join(OUT_DIR, name)
        with open(path, "w") as f:
            json.dump(payload, f, separators=(",", ":"))
        print(f"wrote {path} ({os.path.getsize(path) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
