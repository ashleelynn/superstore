"""
Step 8: profile parser.

Single Claude API call. Free-text company profile -> structured archetype
mix and overrides used by the simulator. Result is cached on disk so the
pipeline is rerunnable offline (matches the PRD's pre-computed demo flow).

Usage:
    export ANTHROPIC_API_KEY=...
    python profile_parser.py            # parses TJ's profile, writes cache
    python profile_parser.py --force    # ignore cache, hit API again
"""

from __future__ import annotations

import argparse
import json
import os
import sys

CACHE_PATH = os.path.join(os.path.dirname(__file__), "archetype_cache.json")
MODEL = "claude-sonnet-4-6"

TJ_PROFILE = (
    "Trader Joe's is a neighborhood grocery chain known for unique private-label "
    "products, competitive pricing, and a quirky brand identity. Our Union Square "
    "location serves a dense urban customer base: NYU students, young professionals, "
    "downtown residents. Most shoppers do weekly stock-up trips; a significant share "
    "do quick top-ups on the way home. Customers are time-pressured, value-conscious, "
    "and loyal to the brand."
)

SYSTEM_PROMPT = """You translate retail company profiles into structured shopper-archetype parameters for an agent-based simulation.

Output STRICT JSON ONLY (no prose, no code fences) matching this schema:

{
  "archetype_mix": {
    "quick_trip": <float 0-1>,
    "stock_up":   <float 0-1>,
    "browser":    <float 0-1>
  },
  "archetype_overrides": {
    "quick_trip": {"budget_mean": <float>, "basket_size_mean": <int>, "time_pressure": "low"|"medium"|"high"},
    "stock_up":   {"budget_mean": <float>, "basket_size_mean": <int>, "brand_loyalty": <float 0-1>},
    "browser":    {"budget_mean": <float>, "basket_size_mean": <int>, "promotion_sensitivity": <float 0-1>}
  },
  "category_affinities": {
    "<category_name_lowercase>": <float 0-1>,
    ...
  }
}

Rules:
- archetype_mix values must sum to 1.0 (within 0.01)
- All numeric values must be plausible for a real retailer
- Use the profile's hints (urban density, time pressure, basket habits) to set values
- Categories should be lowercase strings like "produce", "frozen", "wine", "prepared_foods"
- Output ONLY the JSON object. No explanation."""


def parse_profile(profile_text: str, model: str = MODEL) -> dict:
    """Single API call. Returns the parsed structured response."""
    try:
        from anthropic import Anthropic
    except ImportError as e:
        raise RuntimeError("anthropic SDK not installed. Run: pip install anthropic") from e

    client = Anthropic()
    resp = client.messages.create(
        model=model,
        max_tokens=1024,
        system=SYSTEM_PROMPT,
        messages=[{"role": "user", "content": profile_text}],
    )
    text = "".join(block.text for block in resp.content if getattr(block, "type", None) == "text").strip()
    if text.startswith("```"):
        text = text.split("```", 2)[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.rsplit("```", 1)[0].strip()
    return json.loads(text)


def load_or_parse(profile_text: str = TJ_PROFILE, force: bool = False) -> dict:
    if not force and os.path.exists(CACHE_PATH):
        with open(CACHE_PATH) as f:
            return json.load(f)

    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise RuntimeError(
            "ANTHROPIC_API_KEY not set. Either export it and re-run, or run with "
            "--cache-from <file> to seed the cache from a known-good response."
        )

    parsed = parse_profile(profile_text)
    with open(CACHE_PATH, "w") as f:
        json.dump(parsed, f, indent=2)
    return parsed


def _validate(parsed: dict) -> None:
    mix = parsed.get("archetype_mix", {})
    s = sum(mix.values())
    if not (0.99 <= s <= 1.01):
        raise ValueError(f"archetype_mix sums to {s:.3f}, expected 1.0")
    for name in ("quick_trip", "stock_up", "browser"):
        if name not in mix:
            raise ValueError(f"missing archetype: {name}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="ignore cache, hit API again")
    ap.add_argument("--cache-from", help="seed cache from a JSON file (no API call)")
    args = ap.parse_args()

    if args.cache_from:
        with open(args.cache_from) as f:
            data = json.load(f)
        _validate(data)
        with open(CACHE_PATH, "w") as f:
            json.dump(data, f, indent=2)
        print(f"Seeded cache from {args.cache_from}")
        sys.exit(0)

    try:
        parsed = load_or_parse(force=args.force)
    except RuntimeError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        sys.exit(2)

    _validate(parsed)
    print(json.dumps(parsed, indent=2))
    print(f"\nCached at: {CACHE_PATH}")
