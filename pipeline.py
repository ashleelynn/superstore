"""
Step 9: pipeline runner.

End-to-end:
  1. Load cached archetype mix from profile_parser.
  2. Build the BASELINE layout (category-keyword default placement).
  3. Build the RECOMMENDATION layout (best of N optimizer candidates).
  4. Simulate both with the same seed and the parsed archetype mix.
  5. Emit schemas-compliant JSON files for the frontend.

Output:
  public/baseline.json
  public/recommendation.json

Both conform to schemas/recommendation.schema.json.
"""

from __future__ import annotations

import json
import os
import random
from typing import Any

import numpy as np

from agents import Zone, load_zones
from archetypes import ARCHETYPES, DEFAULT_MIX
from optimizer import antipattern_placement, generate_candidates
from pathfinding import load_grid
from placement import load_products
from profile_parser import CACHE_PATH as ARCHETYPE_CACHE
from simulate import run_full_simulation as _run_full_simulation_softmax

# Toggle: set USE_GENAGENTS=1 (env) to drive the sim from cached LLM plans.
USE_GENAGENTS = os.environ.get("USE_GENAGENTS") == "1"
if USE_GENAGENTS:
    from genagents.sim_adapter import run_full_simulation
else:
    run_full_simulation = _run_full_simulation_softmax


HERE = os.path.dirname(__file__)
GRID_PATH = os.path.join(HERE, "trader_joes_union_square.json")
PRODUCTS_PATH = os.path.join(HERE, "products.json")
OUT_DIR = os.path.join(HERE, "public")

N_AGENTS = 50
SEED = 42
N_TRAJECTORIES = 8


def load_archetype_mix() -> dict[str, float]:
    if os.path.exists(ARCHETYPE_CACHE):
        with open(ARCHETYPE_CACHE) as f:
            data = json.load(f)
        mix = data.get("archetype_mix")
        if mix and abs(sum(mix.values()) - 1.0) < 0.02:
            return mix
    return DEFAULT_MIX


def _zones_to_schema(zones: list[Zone], placement: dict[str, list[dict]]) -> list[dict]:
    out: list[dict] = []
    for i, zone in enumerate(zones):
        items = placement.get(zone.name, [])
        category = items[0]["category"].lower() if items else "uncategorized"
        out.append({
            "id": i + 1,
            "name": zone.name,
            "category": category,
            "cells": [[y, x] for y, x in zone.shelf_cells],
            "products": [p["sku"] for p in items],
        })
    return out


def _pick_sample_trajectories(results: list, k: int = N_TRAJECTORIES) -> list[dict]:
    by_arc: dict[str, list] = {}
    for r in results:
        by_arc.setdefault(r.archetype, []).append(r)

    picked = []
    archetype_names = list(by_arc.keys())
    i = 0
    while len(picked) < k and any(by_arc.values()):
        name = archetype_names[i % len(archetype_names)]
        if by_arc[name]:
            picked.append(by_arc[name].pop(0))
        i += 1

    out = []
    for idx, r in enumerate(picked):
        out.append({
            "agent_id": idx + 1,
            "archetype": r.archetype,
            "path": [[y, x] for y, x in r.path],
            "basket": list(r.basket),
            "spend": r.spend,
            "dwell_sec": r.dwell_sec,
        })
    return out


def _build_layout_json(
    layout_name: str,
    label: str,
    grid: np.ndarray,
    zones: list[Zone],
    products: list[dict],
    placement: dict[str, list[dict]],
    sim: dict,
    mix: dict[str, float],
) -> dict:
    return {
        "layout_name": layout_name,
        "label": label,
        "floor_plan": {
            "width": int(grid.shape[1]),
            "height": int(grid.shape[0]),
            "cell_size_sqft": 2,
            "cells": grid.tolist(),
        },
        "shelf_zones": _zones_to_schema(zones, placement),
        "products": [
            {
                "sku": p["sku"],
                "name": p["name"],
                "category": p["category"],
                "price": p["price"],
                "margin_pct": p["margin_pct"],
                "demand_weight": p.get("demand_weight", 0.5),
                "destination_score": p["destination_score"],
                "impulse_score": p["impulse_score"],
            }
            for p in products
        ],
        "heatmaps": {
            "traffic": sim["traffic"].astype(int).tolist(),
            "dwell":   np.round(sim["dwell"], 2).tolist(),
            "revenue": np.round(sim["revenue"], 2).tolist(),
        },
        "metrics": sim["metrics"],
        "sample_trajectories": _pick_sample_trajectories(sim["results"]),
        "archetype_mix": mix,
    }


def main() -> None:
    grid = load_grid(GRID_PATH)
    products = load_products(PRODUCTS_PATH)
    zones = load_zones(grid)
    mix = load_archetype_mix()

    print(f"Archetype mix: {mix}")
    print(f"Products: {len(products)} | Zones: {len(zones)} | Agents: {N_AGENTS}")
    print(f"Sim engine:    {'genagents (LLM plans)' if USE_GENAGENTS else 'softmax (legacy)'}")

    print("\n[1/2] Baseline layout (anti-pattern: deliberate misplacement)...")
    baseline_placement = antipattern_placement(products, zones, grid)
    baseline_sim = run_full_simulation(
        grid, products, baseline_placement,
        n_agents=N_AGENTS, seed=SEED, mix=mix,
    )
    print(f"  revenue=${baseline_sim['metrics']['revenue']:.2f}  "
          f"basket=${baseline_sim['metrics']['avg_basket']:.2f}  "
          f"conv={baseline_sim['metrics']['conversion']*100:.1f}%")

    print("\n[2/2] Recommendation layout (heuristic optimizer)...")
    candidates = generate_candidates(
        products, zones, grid, n_agents=N_AGENTS, seed=SEED,
        mix=mix, simulate_fn=run_full_simulation,
    )
    best = candidates[0]
    print(f"  weights={best.weights}  "
          f"revenue=${best.metrics['revenue']:.2f}  "
          f"basket=${best.metrics['avg_basket']:.2f}  "
          f"conv={best.metrics['conversion']*100:.1f}%")

    delta = best.metrics["revenue"] - baseline_sim["metrics"]["revenue"]
    pct = (delta / baseline_sim["metrics"]["revenue"]) * 100
    print(f"\nRevenue delta: ${delta:+.2f} ({pct:+.1f}%)")

    os.makedirs(OUT_DIR, exist_ok=True)

    baseline_json = _build_layout_json(
        "baseline", "Naive Default Placement",
        grid, zones, products, baseline_placement, baseline_sim, mix,
    )
    rec_json = _build_layout_json(
        "recommendation", "RetailSim Recommendation",
        grid, zones, products, best.placement, best.sim, mix,
    )

    with open(os.path.join(OUT_DIR, "baseline.json"), "w") as f:
        json.dump(baseline_json, f)
    with open(os.path.join(OUT_DIR, "recommendation.json"), "w") as f:
        json.dump(rec_json, f)

    print(f"\nWrote:")
    print(f"  {os.path.join(OUT_DIR, 'baseline.json')}")
    print(f"  {os.path.join(OUT_DIR, 'recommendation.json')}")


if __name__ == "__main__":
    main()
