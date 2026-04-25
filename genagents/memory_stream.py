"""
Smallville-style memory stream, scoped to a single shopping trip.

Each event carries an importance score. Retrieval combines
  recency  : exp decay (factor 0.995 per tick) since the event happened
  importance: 1-10, set when the event was created
  relevance: caller supplies via `query` (e.g. distance penalty)

We don't embed and cosine-search like the paper does — at this scale a
direct attribute match (zone name / category) is sufficient and cheap.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Literal

EventKind = Literal["saw_zone", "acquired", "skipped", "diverted"]
RECENCY_DECAY = 0.995


@dataclass
class MemoryEvent:
    tick: int
    kind: EventKind
    zone: str           # zone.name
    category: str       # zone.category
    importance: int     # 1-10


@dataclass
class MemoryStream:
    events: list[MemoryEvent] = field(default_factory=list)

    def append(self, ev: MemoryEvent) -> None:
        self.events.append(ev)

    def last_seen_tick(self, zone: str) -> int | None:
        for ev in reversed(self.events):
            if ev.kind == "saw_zone" and ev.zone == zone:
                return ev.tick
        return None

    def acquired_zones(self) -> set[str]:
        return {ev.zone for ev in self.events if ev.kind == "acquired"}


def recency(now: int, then: int | None) -> float:
    """1.0 if just observed; decays over ticks. 0.0 if never seen."""
    if then is None:
        return 0.0
    return RECENCY_DECAY ** max(0, now - then)


def score_candidate(
    *,
    list_priority: int,             # 0 if not on the list
    impulse_affinity: int,          # 0-10 from plan.impulse_affinities
    recency_score: float,           # 0..1 from recency()
    distance: int,
    distance_weight: float = 0.05,
) -> float:
    """
    Higher = more attractive target. Combines:
      - hard list priority (always considered, distance-discounted)
      - impulse pull (only kicks in if recently observed AND high affinity)
      - distance penalty
    """
    on_list_term = float(list_priority)
    impulse_term = impulse_affinity * recency_score
    return on_list_term + impulse_term - distance_weight * distance


def importance_threshold_fired(
    *, impulse_affinity: int, distance: int, threshold: int = 7, max_distance: int = 6
) -> bool:
    """True when an impulse should hijack the current plan."""
    return impulse_affinity >= threshold and distance <= max_distance
