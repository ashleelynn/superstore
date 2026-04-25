"""
Generate N ShoppingPlans in a single batched LLM call. Result is cached.

Top-down: the prompt asks the model to first pick a persona + trip intent,
then derive meals/needs, then map needs to specific zones from the floor
plan's actual zone list. This is the Smallville-style "recursive top-down
plan" applied to a shopping basket.

Usage:
    export ANTHROPIC_API_KEY=...
    python -m genagents.plan_generator              # 50 plans, cached
    python -m genagents.plan_generator --n 5        # smoke test
    python -m genagents.plan_generator --force      # ignore cache
"""

from __future__ import annotations

import argparse
import json
import os
import sys

from genagents.schema import PLAN_JSON_SCHEMA

HERE = os.path.dirname(__file__)
ROOT = os.path.dirname(HERE)
GRID_PATH = os.path.join(ROOT, "trader_joes_union_square.json")
CACHE_PATH = os.path.join(HERE, "agent_plans_cache.json")
PROFILE_CACHE = os.path.join(ROOT, "archetype_cache.json")
MODEL = "claude-sonnet-4-6"


SYSTEM_PROMPT_TEMPLATE = """You generate diverse, realistic shopper plans for an agent-based grocery simulation at a Trader Joe's in Union Square, NYC.

You will produce a JSON array of exactly {n} shopper plans. Each plan must match this schema:

{schema}

Hard constraints:
- Every "zone" value MUST be one of these exact zone names (copy verbatim):
{zone_list}
- Every "category" key in impulse_affinities should be lowercase (e.g. "wine", "frozen", "produce", "snacks", "cheese", "flowers", "bakery", "dairy", "beverage", "prepared_foods").
- Mix archetypes roughly: {mix}.
- agent_id values: a00, a01, ... a{last:02d}.

Generation method (think top-down for each agent):
1. Invent a believable persona (name, age, household, neighborhood, dietary patterns, why they're at TJ's right now).
2. From the persona, derive the trip_intent (party? top-up? weekly stock-up? browsing after work?).
3. From the intent, derive 3-15 specific shopping list items. Each item maps to ONE zone from the list above.
4. Set priority 8-10 for must-haves, 4-7 for nice-to-haves, 1-3 for vague wants.
5. Set substitutable=true for generic items (bread, snacks); false for specific must-haves (the dinner-party cheese).
6. impulse_affinities: 6-10 categories with scores reflecting THIS persona's weaknesses (e.g. a wine-lover -> wine: 9).
7. budget_minutes: quick_trip 8-15, stock_up 25-45, browser 18-30.
8. route_style: quick_trip usually "list_order", stock_up usually "perimeter_first", browser usually "wander".

Make the 50 personas genuinely diverse (ages 18-75, varied diets, varied life situations). Avoid repetition.

Output STRICT JSON ARRAY ONLY. No prose, no code fences, no commentary."""


def _zone_lines(grid_path: str) -> tuple[list[str], list[str]]:
    g = json.load(open(grid_path))
    zones = g["shelf_zones"]
    names = [z["name"] for z in zones]
    cats = sorted({z.get("category", "") for z in zones if z.get("category")})
    return names, cats


def _mix_string() -> str:
    """Read archetype mix from the profile parser cache if present."""
    if os.path.exists(PROFILE_CACHE):
        try:
            mix = json.load(open(PROFILE_CACHE))["archetype_mix"]
            return ", ".join(f"{k}={v:.0%}" for k, v in mix.items())
        except Exception:
            pass
    return "quick_trip=40%, stock_up=40%, browser=20%"


def build_prompt(n: int) -> str:
    names, _cats = _zone_lines(GRID_PATH)
    zone_list = "\n".join(f"  - {n}" for n in names)
    return SYSTEM_PROMPT_TEMPLATE.format(
        n=n,
        schema=PLAN_JSON_SCHEMA,
        zone_list=zone_list,
        mix=_mix_string(),
        last=n - 1,
    )


def generate_plans(n: int, model: str = MODEL) -> list[dict]:
    try:
        from anthropic import Anthropic
    except ImportError as e:
        raise RuntimeError("anthropic SDK not installed. Run: pip install anthropic") from e

    client = Anthropic()
    system = build_prompt(n)
    chunks: list[str] = []
    with client.messages.stream(
        model=model,
        max_tokens=32000,
        system=system,
        messages=[{"role": "user", "content": f"Generate the {n} shopper plans now."}],
    ) as stream:
        for delta in stream.text_stream:
            chunks.append(delta)
    text = "".join(chunks).strip()
    if text.startswith("```"):
        text = text.split("```", 2)[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.rsplit("```", 1)[0].strip()
    plans = json.loads(text)
    if not isinstance(plans, list):
        raise ValueError(f"expected JSON array, got {type(plans).__name__}")
    return plans


def _validate(plans: list[dict]) -> None:
    valid_zones = set(_zone_lines(GRID_PATH)[0])
    for p in plans:
        for k in ("agent_id", "persona", "trip_intent", "archetype",
                  "shopping_list", "impulse_affinities", "budget_minutes", "route_style"):
            if k not in p:
                raise ValueError(f"plan {p.get('agent_id', '?')} missing key {k}")
        for it in p["shopping_list"]:
            if it["zone"] not in valid_zones:
                raise ValueError(f"plan {p['agent_id']}: unknown zone {it['zone']}")
            if not 1 <= it["priority"] <= 10:
                raise ValueError(f"plan {p['agent_id']}: priority out of range")


def load_or_generate(n: int = 50, force: bool = False) -> list[dict]:
    if not force and os.path.exists(CACHE_PATH):
        cached = json.load(open(CACHE_PATH))
        if len(cached) >= n:
            return cached[:n]
    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise RuntimeError("ANTHROPIC_API_KEY not set")
    plans = generate_plans(n)
    _validate(plans)
    with open(CACHE_PATH, "w") as f:
        json.dump(plans, f, indent=2)
    return plans


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=50)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry-run", action="store_true", help="print prompt and exit")
    args = ap.parse_args()

    if args.dry_run:
        print(build_prompt(args.n))
        sys.exit(0)

    try:
        plans = load_or_generate(args.n, force=args.force)
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(2)

    print(f"Got {len(plans)} plans. Cache: {CACHE_PATH}\n")
    print("Sample plan (agent 0):")
    print(json.dumps(plans[0], indent=2))
