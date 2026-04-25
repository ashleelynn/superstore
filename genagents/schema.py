"""
ShoppingPlan: the per-agent JSON blob produced offline by the LLM.

One blob per simulated shopper. The tick loop in genagents/tick_loop.py
consumes these and never calls the LLM itself.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal


RouteStyle = Literal["perimeter_first", "list_order", "wander"]


@dataclass
class ListItem:
    item: str                # human-readable item name ("burrata", "bananas")
    zone: str                # must match a zone.name in the floor plan
    priority: int            # 1-10; weights importance in retrieval
    substitutable: bool      # if true, agent will skip when zone is far/crowded


@dataclass
class ShoppingPlan:
    agent_id: str
    persona: str             # one-paragraph identity (Smallville-style seed memory)
    trip_intent: str         # "Friday dinner party for 4", "weekday top-up", etc.
    archetype: str           # quick_trip | stock_up | browser
    shopping_list: list[ListItem]
    impulse_affinities: dict[str, int]   # category (lowercase) -> 1-10 importance
    budget_minutes: int      # patience in sandbox minutes
    route_style: RouteStyle


# JSON schema string embedded directly in the LLM prompt. Kept here so the
# prompt and the dataclass cannot drift.
PLAN_JSON_SCHEMA = """{
  "agent_id":   "<string, e.g. 'a07'>",
  "persona":    "<one-paragraph identity: name, age, neighborhood, household, dietary notes, why they're shopping today>",
  "trip_intent": "<short phrase describing the goal of this trip>",
  "archetype":  "quick_trip" | "stock_up" | "browser",
  "shopping_list": [
    {
      "item": "<lowercase item name>",
      "zone": "<EXACT zone name from the provided list>",
      "priority": <int 1-10>,
      "substitutable": <true|false>
    }
  ],
  "impulse_affinities": {
    "<category lowercase>": <int 1-10>
  },
  "budget_minutes": <int 8-45>,
  "route_style": "perimeter_first" | "list_order" | "wander"
}"""
