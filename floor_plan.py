"""
floor_plan.py
Realistic floor plan for Trader Joe's, 142 E 14th St, New York, NY (Union Square).

Top-down "game map" rendering. Layout features:
  - North-west back-of-house (receiving / freight elevator) walled off
  - Frozen along the back (north) wall (3-deep coffins)
  - Refrigerated dairy along the west wall
  - Beverage / impulse coolers along the east wall
  - Five parallel east-west center aisles of dry goods, with end-caps
  - Cheese / sample / wine end-cap islands in the cross-aisle
  - Flowers, produce islands, bakery in the front-of-store bay
  - 8-lane checkout (conveyor belts + cashiers) along the south
  - Separate entrance (south-west) and exit doors (south-center, post-checkout)

Cell enum (kept compatible with downstream pipeline):
  WALKABLE = 0
  SHELF    = 1
  ENTRANCE = 2
  CHECKOUT = 3
  BLOCKED  = 4
  EXIT     = 5
"""

import json
import os

import numpy as np
import matplotlib.pyplot as plt
from matplotlib.patches import Patch, Circle, FancyBboxPatch, Rectangle, FancyArrowPatch

# --- Cell enum ---
WALKABLE = 0
SHELF    = 1
ENTRANCE = 2
CHECKOUT = 3
BLOCKED  = 4
EXIT     = 5

ROWS, COLS = 50, 100
HERE = os.path.dirname(os.path.abspath(__file__))

grid = np.zeros((ROWS, COLS), dtype=np.int8)

# ------------------------------------------------------------------
# Outer walls
# ------------------------------------------------------------------
grid[0, :] = BLOCKED
grid[ROWS - 1, :] = BLOCKED
grid[:, 0] = BLOCKED
grid[:, COLS - 1] = BLOCKED

# ------------------------------------------------------------------
# Back-of-house (NW corner): receiving / freight elevator / staff
# ------------------------------------------------------------------
grid[1:7, 1:14] = BLOCKED

# ------------------------------------------------------------------
# Shelf zones
# ------------------------------------------------------------------
shelf_zones = [
    # Perimeter cold chain
    ("Z01_FROZEN_BACK_WALL",        "frozen",   [(1, 14, 4, 98)]),
    ("Z02_DAIRY_WEST_WALL",         "dairy",    [(8, 1, 38, 3)]),
    ("Z03_BEVERAGE_EAST_WALL",      "beverage", [(4, 96, 38, 99)]),

    # Five dry-goods aisles (mid-aisle break at cols 50..52)
    ("Z04_AISLE_A_SNACKS",          "dry", [(7,  16, 9,  50), (7,  53, 9,  93)]),
    ("Z05_AISLE_B_CANNED_PASTA",    "dry", [(12, 16, 14, 50), (12, 53, 14, 93)]),
    ("Z06_AISLE_C_INTL_CONDIMENTS", "dry", [(17, 16, 19, 50), (17, 53, 19, 93)]),
    ("Z07_AISLE_D_COFFEE_BREAKFAST","dry", [(22, 16, 24, 50), (22, 53, 24, 93)]),
    ("Z08_AISLE_E_HOUSEHOLD_PAPER", "dry", [(27, 16, 29, 50), (27, 53, 29, 93)]),

    # West end-caps for each aisle
    ("Z09_ENDCAP_WEST_A", "endcap", [(7,  9,  9,  13)]),
    ("Z10_ENDCAP_WEST_B", "endcap", [(12, 9,  14, 13)]),
    ("Z11_ENDCAP_WEST_C", "endcap", [(17, 9,  19, 13)]),
    ("Z12_ENDCAP_WEST_D", "endcap", [(22, 9,  24, 13)]),
    ("Z13_ENDCAP_WEST_E", "endcap", [(27, 9,  29, 13)]),

    # Cross-aisle features (between dry goods and front-of-store)
    ("Z14_WINE_END_CAP",   "wine",   [(32, 4,  36, 10)]),
    ("Z15_CHEESE_ISLAND",  "cheese", [(32, 14, 35, 30)]),
    ("Z16_SAMPLE_STATION", "sample", [(32, 36, 34, 44)]),
    ("Z23_IMPULSE_QUEUE",  "impulse",[(33, 52, 34, 92)]),

    # Front-of-store bay
    ("Z22_FLOWERS_SEASONAL", "flowers", [(36, 4,  43, 13)]),
    ("Z17_PRODUCE_TABLE_1",  "produce", [(36, 16, 44, 22)]),
    ("Z18_PRODUCE_TABLE_2",  "produce", [(36, 24, 44, 30)]),
    ("Z19_PRODUCE_TABLE_3",  "produce", [(36, 32, 44, 38)]),
    ("Z21_BAKERY",           "bakery",  [(36, 41, 45, 50)]),
]

ZONE_CATEGORY = {name: cat for name, cat, _ in shelf_zones}

for name, _, boxes in shelf_zones:
    for (r0, c0, r1, c1) in boxes:
        grid[r0:r1, c0:c1] = SHELF

# Cross-aisle walking corridor between dry goods and the front bay
grid[30:32, 4:94] = WALKABLE
# Walking lane just south of the impulse strip
grid[35, 52:93] = WALKABLE

# ------------------------------------------------------------------
# 8-lane checkout near the south exit
# Each lane: 3-col customer aisle + 2-col conveyor counter.
# Cashier stands at the south end of the counter.
# Customers come from the north (post-shopping) and leave south through EXIT.
# ------------------------------------------------------------------
LANE_R0 = 36          # north end (queue feed)
LANE_R1 = 45          # south end (cashier sits here)
LANE_C0 = 52          # west edge of checkout zone
LANE_PITCH = 5        # 3 aisle + 2 counter
N_LANES = 8

checkout_lanes = []
for i in range(N_LANES):
    base = LANE_C0 + i * LANE_PITCH
    aisle_c0, aisle_c1     = base,     base + 3
    counter_c0, counter_c1 = base + 3, base + 5
    # Customer aisle (CHECKOUT cells — pathfinding-relevant)
    grid[LANE_R0:LANE_R1, aisle_c0:aisle_c1] = CHECKOUT
    # Conveyor belt counter (BLOCKED so shoppers can't walk through it)
    grid[LANE_R0:LANE_R1 - 1, counter_c0:counter_c1] = BLOCKED
    # Cashier transaction cell at south end of counter
    grid[LANE_R1 - 1, counter_c0:counter_c1] = CHECKOUT
    checkout_lanes.append({
        "index": i + 1,
        "aisle": (aisle_c0, aisle_c1),
        "counter": (counter_c0, counter_c1),
    })

# Final exit aisle east of the last counter
final_aisle_c = LANE_C0 + N_LANES * LANE_PITCH
grid[LANE_R0:LANE_R1, final_aisle_c:final_aisle_c + 2] = CHECKOUT

# Post-checkout walking corridor south of all lanes
grid[LANE_R1:LANE_R1 + 3, LANE_C0:final_aisle_c + 2] = CHECKOUT

# ------------------------------------------------------------------
# Entrance (south-west) and Exit doors (south of the checkouts)
# ------------------------------------------------------------------
ENTRANCE_C0, ENTRANCE_C1 = 6, 18
grid[ROWS - 1, ENTRANCE_C0:ENTRANCE_C1] = ENTRANCE
grid[ROWS - 2, ENTRANCE_C0:ENTRANCE_C1] = ENTRANCE
grid[ROWS - 3, ENTRANCE_C0:ENTRANCE_C1] = WALKABLE  # vestibule

EXIT_C0 = LANE_C0 + 2
EXIT_C1 = final_aisle_c + 2
grid[ROWS - 1, EXIT_C0:EXIT_C1] = EXIT
grid[ROWS - 2, EXIT_C0:EXIT_C1] = EXIT

# Front cross-corridor open from entrance toward produce / bakery
grid[ROWS - 4, 6:LANE_C0] = WALKABLE
grid[ROWS - 5, 6:LANE_C0] = WALKABLE

# ------------------------------------------------------------------
# Structural columns
# ------------------------------------------------------------------
columns = []
for r in (10, 19, 28):
    for c in (25, 45, 65, 85):
        columns.append((r, c))
for r, c in columns:
    if grid[r, c] == WALKABLE:
        grid[r, c] = BLOCKED

# ------------------------------------------------------------------
# Export JSON
# ------------------------------------------------------------------
out = {
    "store": "Trader Joe's - 142 E 14th St, New York, NY 10003 (Union Square)",
    "shape": [ROWS, COLS],
    "orientation": {
        "rows": "north(0) -> south(49); south wall faces 14th St",
        "cols": "west(0) -> east(99)",
    },
    "cell_enum": {
        "WALKABLE": WALKABLE, "SHELF": SHELF, "ENTRANCE": ENTRANCE,
        "CHECKOUT": CHECKOUT, "BLOCKED": BLOCKED, "EXIT": EXIT,
    },
    "shelf_zones": [
        {"name": name, "category": cat, "boxes": [list(b) for b in boxes]}
        for name, cat, boxes in shelf_zones
    ],
    "grid": grid.tolist(),
}

json_path = os.path.join(HERE, "trader_joes_union_square.json")
with open(json_path, "w") as f:
    json.dump(out, f)

# ------------------------------------------------------------------
# Render — top-down game-map aesthetic
# ------------------------------------------------------------------
CATEGORY_COLORS = {
    "frozen":   "#9ec9e8",
    "dairy":    "#cfe7f5",
    "beverage": "#7fb6d6",
    "dry":      "#b88556",
    "endcap":   "#d4a373",
    "wine":     "#7a2c3a",
    "cheese":   "#f4d35e",
    "sample":   "#f6b26b",
    "produce":  "#7cb342",
    "bakery":   "#c98a5b",
    "flowers":  "#d77fa1",
    "impulse":  "#e07a5f",
}

GRASS_LIGHT = "#9ed27a"
GRASS_DARK  = "#7bb85f"
PATH_TAN    = "#f1e3b3"
FLOOR_TILE  = "#f7efd9"
FLOOR_TILE2 = "#efe4c4"
WALL_OUTER  = "#3b2a1a"
WALL_DARK   = "#5a3a22"

PAD = 6


def draw_base(ax) -> None:
    """Draw the in-store floor plan (tiles, walls, shelves, doors, counters,
    columns) onto an existing matplotlib Axes. Used by live_sim.py to use the
    same artwork as the static PNG. Skips trees, labels, legend, title."""
    ax.set_xlim(-0.5, COLS - 0.5)
    ax.set_ylim(ROWS - 0.5, -0.5)
    ax.set_aspect("equal")
    ax.set_facecolor(FLOOR_TILE)

    # Floor tiles
    for r in range(ROWS):
        for c in range(COLS):
            if grid[r, c] in (WALKABLE, CHECKOUT, ENTRANCE, EXIT):
                tile = FLOOR_TILE if ((r // 2 + c // 2) % 2 == 0) else FLOOR_TILE2
                ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                       facecolor=tile, edgecolor="none", zorder=2))
    # Walls
    for r in range(ROWS):
        for c in range(COLS):
            if grid[r, c] == BLOCKED:
                on_outer = (r in (0, ROWS - 1)) or (c in (0, COLS - 1))
                color = WALL_OUTER if on_outer else WALL_DARK
                ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                       facecolor=color, edgecolor="#241608",
                                       linewidth=0.2, zorder=3))
    # Doors
    for r in range(ROWS):
        for c in range(COLS):
            if grid[r, c] == ENTRANCE:
                ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                       facecolor="#a8d8a0", edgecolor="#5d8a55",
                                       linewidth=0.3, zorder=3.5))
            elif grid[r, c] == EXIT:
                ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                       facecolor="#f0b86e", edgecolor="#a87635",
                                       linewidth=0.3, zorder=3.5))
    # Checkout floor tint
    for r in range(ROWS):
        for c in range(COLS):
            if grid[r, c] == CHECKOUT:
                ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                       facecolor="#e6eef2", edgecolor="none",
                                       zorder=3.1))
    # Shelves
    for name, cat, boxes in shelf_zones:
        base_hex = CATEGORY_COLORS[cat]
        base_rgb = np.array([int(base_hex[i:i+2], 16) for i in (1, 3, 5)]) / 255.0
        light = np.clip(base_rgb * 1.18 + 0.04, 0, 1)
        dark  = np.clip(base_rgb * 0.7,  0, 1)
        for (r0, c0, r1, c1) in boxes:
            for r in range(r0, r1):
                for c in range(c0, c1):
                    if grid[r, c] != SHELF:
                        continue
                    ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                           facecolor=base_rgb, edgecolor="none", zorder=4))
                    ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 0.18,
                                           facecolor=light, edgecolor="none", zorder=4.1))
                    ax.add_patch(Rectangle((c - 0.5, r + 0.32), 1, 0.18,
                                           facecolor=dark, edgecolor="none", zorder=4.1))
    # Checkout counters
    for lane in checkout_lanes:
        cc0, cc1 = lane["counter"]
        counter_w = cc1 - cc0
        counter_h = LANE_R1 - LANE_R0
        ax.add_patch(FancyBboxPatch(
            (cc0 - 0.45, LANE_R0 - 0.45), counter_w - 0.1, counter_h - 0.1,
            boxstyle="round,pad=0.02,rounding_size=0.25",
            facecolor=COUNTER_DARK, edgecolor="none", zorder=5))
        ax.add_patch(FancyBboxPatch(
            (cc0 - 0.4, LANE_R0 - 0.4), counter_w - 0.2, counter_h - 0.5,
            boxstyle="round,pad=0.02,rounding_size=0.25",
            facecolor=COUNTER_BODY, edgecolor="#6e6757", linewidth=0.7, zorder=5.1))
    # Columns
    for r, c in columns:
        if grid[r, c] == BLOCKED:
            ax.add_patch(Circle((c, r), 0.55, facecolor="#1a1208",
                                edgecolor="#f7efd9", linewidth=0.6, zorder=5))
    ax.set_xticks([]); ax.set_yticks([])
    for spine in ax.spines.values():
        spine.set_visible(False)


# Color constants used by both the static render and draw_base()
COUNTER_BODY  = "#d9d4c7"
COUNTER_DARK  = "#8a8275"
BELT_COLOR    = "#3b3b3b"
REGISTER_BG   = "#2c3e50"
REGISTER_KEY  = "#34495e"
SCREEN_COLOR  = "#5dade2"
DIVIDER_COLOR = "#c0392b"


fig, ax = plt.subplots(figsize=(20, 11))
ax.set_xlim(-PAD - 0.5, COLS + PAD - 0.5)
ax.set_ylim(ROWS + PAD - 0.5, -PAD - 0.5)
ax.set_aspect("equal")
ax.set_facecolor(GRASS_LIGHT)

# Grass background with checkerboard
for r in range(-PAD, ROWS + PAD):
    for c in range(-PAD, COLS + PAD):
        if 0 <= r < ROWS and 0 <= c < COLS:
            continue
        color = GRASS_DARK if ((r + c) % 2 == 0) else GRASS_LIGHT
        ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                               facecolor=color, edgecolor="none", zorder=0))

# Tree tufts
rng = np.random.default_rng(7)
for _ in range(140):
    side = rng.choice(["top", "bottom", "left", "right"])
    if side == "top":
        r = rng.integers(-PAD, -1); c = rng.integers(-PAD, COLS + PAD)
    elif side == "bottom":
        r = rng.integers(ROWS + 1, ROWS + PAD); c = rng.integers(-PAD, COLS + PAD)
    elif side == "left":
        r = rng.integers(-PAD, ROWS + PAD); c = rng.integers(-PAD, -1)
    else:
        r = rng.integers(-PAD, ROWS + PAD); c = rng.integers(COLS + 1, COLS + PAD)
    ax.add_patch(Circle((c, r), 0.55, facecolor="#3b7d3f",
                        edgecolor="#264d28", linewidth=0.3, zorder=1))
    ax.add_patch(Circle((c - 0.25, r - 0.25), 0.22,
                        facecolor="#5fa363", edgecolor="none", zorder=1.1))

# Floor tiles
for r in range(ROWS):
    for c in range(COLS):
        if grid[r, c] in (WALKABLE, CHECKOUT, ENTRANCE, EXIT):
            tile = FLOOR_TILE if ((r // 2 + c // 2) % 2 == 0) else FLOOR_TILE2
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor=tile, edgecolor="none", zorder=2))

# Walls
for r in range(ROWS):
    for c in range(COLS):
        if grid[r, c] == BLOCKED:
            on_outer = (r in (0, ROWS - 1)) or (c in (0, COLS - 1))
            color = WALL_OUTER if on_outer else WALL_DARK
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor=color, edgecolor="#241608",
                                   linewidth=0.2, zorder=3))

# Entrance / exit door tiles (different colors)
for r in range(ROWS):
    for c in range(COLS):
        if grid[r, c] == ENTRANCE:
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor="#a8d8a0", edgecolor="#5d8a55",
                                   linewidth=0.3, zorder=3.5))
        elif grid[r, c] == EXIT:
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor="#f0b86e", edgecolor="#a87635",
                                   linewidth=0.3, zorder=3.5))

# Yellow paths to/from doors
for r in range(ROWS - 1, ROWS + PAD):
    for c in range(ENTRANCE_C0, ENTRANCE_C1):
        ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                               facecolor=PATH_TAN, edgecolor="none", zorder=1.5))
    for c in range(EXIT_C0, EXIT_C1):
        ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                               facecolor=PATH_TAN, edgecolor="none", zorder=1.5))

# Checkout floor tint (light blue runner)
for r in range(ROWS):
    for c in range(COLS):
        if grid[r, c] == CHECKOUT:
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor="#e6eef2", edgecolor="none",
                                   zorder=3.1))

# Shelves drawn as 3D-ish blocks per zone
def draw_shelf_block(r0, c0, r1, c1, base_hex):
    base = np.array([int(base_hex[i:i+2], 16) for i in (1, 3, 5)]) / 255.0
    light = np.clip(base * 1.18 + 0.04, 0, 1)
    dark  = np.clip(base * 0.7,  0, 1)
    for r in range(r0, r1):
        for c in range(c0, c1):
            if grid[r, c] != SHELF:
                continue
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 1,
                                   facecolor=base, edgecolor="none", zorder=4))
            ax.add_patch(Rectangle((c - 0.5, r - 0.5), 1, 0.18,
                                   facecolor=light, edgecolor="none", zorder=4.1))
            ax.add_patch(Rectangle((c - 0.5, r + 0.32), 1, 0.18,
                                   facecolor=dark, edgecolor="none", zorder=4.1))

for name, cat, boxes in shelf_zones:
    for (r0, c0, r1, c1) in boxes:
        draw_shelf_block(r0, c0, r1, c1, CATEGORY_COLORS[cat])

# ------------------------------------------------------------------
# Checkout counter graphics drawn on top: belt, register, cashier, lane #
# ------------------------------------------------------------------
COUNTER_BODY  = "#d9d4c7"
COUNTER_DARK  = "#8a8275"
BELT_COLOR    = "#3b3b3b"
REGISTER_BG   = "#2c3e50"
REGISTER_KEY  = "#34495e"
SCREEN_COLOR  = "#5dade2"
DIVIDER_COLOR = "#c0392b"

for lane in checkout_lanes:
    cc0, cc1 = lane["counter"]
    counter_w = cc1 - cc0
    counter_h = LANE_R1 - LANE_R0
    # Counter base (shadow)
    ax.add_patch(FancyBboxPatch(
        (cc0 - 0.45, LANE_R0 - 0.45),
        counter_w - 0.1, counter_h - 0.1,
        boxstyle="round,pad=0.02,rounding_size=0.25",
        facecolor=COUNTER_DARK, edgecolor="none", zorder=5))
    # Counter top
    ax.add_patch(FancyBboxPatch(
        (cc0 - 0.4, LANE_R0 - 0.4),
        counter_w - 0.2, counter_h - 0.5,
        boxstyle="round,pad=0.02,rounding_size=0.25",
        facecolor=COUNTER_BODY, edgecolor="#6e6757", linewidth=0.7, zorder=5.1))
    # Conveyor belt
    belt_x = (cc0 + cc1) / 2 - 0.5
    belt_top = LANE_R0 - 0.2
    belt_bot = LANE_R1 - 1.6
    ax.add_patch(Rectangle((belt_x - 0.3, belt_top), 0.6, belt_bot - belt_top,
                           facecolor=BELT_COLOR, edgecolor="#1a1a1a",
                           linewidth=0.4, zorder=5.2))
    # Belt rollers
    for rr in np.linspace(belt_top, belt_bot, 5):
        ax.add_patch(Rectangle((belt_x - 0.3, rr - 0.05), 0.6, 0.08,
                               facecolor="#1a1a1a", edgecolor="none", zorder=5.25))
    # Order divider stick
    ax.add_patch(Rectangle((belt_x - 0.25, LANE_R0 + 0.4), 0.5, 0.18,
                           facecolor=DIVIDER_COLOR, edgecolor="#7a1f17",
                           linewidth=0.3, zorder=5.3))
    # Cash register at south end
    reg_y = LANE_R1 - 1.5
    ax.add_patch(FancyBboxPatch(
        (cc0 - 0.15, reg_y - 0.1),
        counter_w - 0.7, 0.95,
        boxstyle="round,pad=0.02,rounding_size=0.15",
        facecolor=REGISTER_BG, edgecolor="#1a252f", linewidth=0.6, zorder=5.4))
    # Register screen
    ax.add_patch(Rectangle((cc0 + 0.05, reg_y - 0.45),
                           counter_w - 1.0, 0.35,
                           facecolor=SCREEN_COLOR, edgecolor="#1f6391",
                           linewidth=0.4, zorder=5.45))
    # Keypad dots
    for kx in np.linspace(cc0 + 0.1, cc1 - 0.85, 3):
        for ky in np.linspace(reg_y + 0.15, reg_y + 0.65, 3):
            ax.add_patch(Circle((kx, ky), 0.08,
                                facecolor=REGISTER_KEY, edgecolor="#1a252f",
                                linewidth=0.2, zorder=5.5))
    # Cashier figure (Hawaiian shirt)
    cashier_x = (cc0 + cc1) / 2 - 0.5
    cashier_y = LANE_R1 - 0.25
    ax.add_patch(FancyBboxPatch(
        (cashier_x - 0.4, cashier_y - 0.05), 0.8, 0.6,
        boxstyle="round,pad=0.02,rounding_size=0.18",
        facecolor="#c0392b", edgecolor="#7a1f17", linewidth=0.4, zorder=5.55))
    ax.add_patch(Circle((cashier_x, cashier_y - 0.3), 0.28,
                        facecolor="#f4c19a", edgecolor="#7a4f30",
                        linewidth=0.4, zorder=5.6))
    # Lane number badge above the counter
    ax.text(cashier_x, LANE_R0 - 1.6, str(lane["index"]),
            ha="center", va="center", fontsize=11, weight="bold", color="white",
            bbox=dict(boxstyle="circle,pad=0.28", facecolor="#c0392b",
                      edgecolor="white", linewidth=1.3),
            zorder=6)

# Customer dots queued in a few lanes
for li in (0, 2, 4, 6):
    lane = checkout_lanes[li]
    ac0, ac1 = lane["aisle"]
    aisle_x = (ac0 + ac1) / 2 - 0.5
    for offset in (0.2, 1.7, 3.2, 4.7):
        ax.add_patch(Circle((aisle_x, LANE_R0 + 1 + offset), 0.32,
                            facecolor="#5dade2", edgecolor="#1f4e79",
                            linewidth=0.4, zorder=5.6))

# Structural columns
for r, c in columns:
    if grid[r, c] == BLOCKED:
        ax.add_patch(Circle((c, r), 0.55, facecolor="#1a1208",
                            edgecolor="#f7efd9", linewidth=0.6, zorder=5))

# ------------------------------------------------------------------
# Rounded label boxes pointing to zones
# ------------------------------------------------------------------
LABEL_STYLE = dict(
    boxstyle="round,pad=0.45,rounding_size=0.6",
    linewidth=1.6, facecolor="#e9f1f7", edgecolor="#5b8aa8",
)

ZONE_LABELS = [
    ("Z01_FROZEN_BACK_WALL",        "Frozen",         (50,  -4)),
    ("Z02_DAIRY_WEST_WALL",         "Dairy",          (-4,  22)),
    ("Z03_BEVERAGE_EAST_WALL",      "Beverages",      (104, 20)),
    ("Z04_AISLE_A_SNACKS",          "Snacks",         (-4,   8)),
    ("Z05_AISLE_B_CANNED_PASTA",    "Canned & Pasta", (-4,  13)),
    ("Z07_AISLE_D_COFFEE_BREAKFAST","Coffee",         (-4,  23)),
    ("Z08_AISLE_E_HOUSEHOLD_PAPER", "Household",      (-4,  28)),
    ("Z14_WINE_END_CAP",            "Wine",           (-4,  34)),
    ("Z15_CHEESE_ISLAND",           "Cheese Island",  (22,  27)),
    ("Z22_FLOWERS_SEASONAL",        "Flowers",        (8,   53)),
    ("Z17_PRODUCE_TABLE_1",         "Produce",        (25,  53)),
    ("Z21_BAKERY",                  "Bakery",         (45,  53)),
    ("Z23_IMPULSE_QUEUE",           "Impulse",        (104, 33)),
]

for zone_name, text, (lx, ly) in ZONE_LABELS:
    boxes = next(b for n, _, b in shelf_zones if n == zone_name)
    r0, c0, r1, c1 = boxes[0]
    cy = (r0 + r1) / 2 - 0.5
    cx = (c0 + c1) / 2 - 0.5
    ax.add_patch(FancyArrowPatch((lx, ly), (cx, cy),
                                 arrowstyle="-", color="#5b8aa8", lw=1.2, zorder=8))
    ax.text(lx, ly, text, ha="center", va="center",
            fontsize=10, color="#1f3b4d", weight="bold",
            bbox=LABEL_STYLE, zorder=9)

# Big landmark callouts
def landmark(text, xy, fc="#e9f1f7"):
    ax.text(xy[0], xy[1], text, ha="center", va="center",
            fontsize=11, color="#1f3b4d", weight="bold",
            bbox=dict(boxstyle="round,pad=0.5,rounding_size=0.7",
                      facecolor=fc, edgecolor="#5b8aa8", linewidth=1.8),
            zorder=10)

landmark("Back of\nHouse",     (7,    -3))
landmark("Entrance",           (12,   53), fc="#dceaf3")
landmark("Exit",               (74,   53), fc="#fce5c5")
landmark("Checkout — 8 lanes", (74,   -4), fc="#dceaf3")

ax.add_patch(FancyArrowPatch((74, -2.5), (74, LANE_R0 - 2.5),
                             arrowstyle="->", color="#5b8aa8", lw=1.4, zorder=10))

# Compass
ax.annotate("", xy=(-3, -3), xytext=(-3, 1),
            arrowprops=dict(arrowstyle="->", color="#1f3b4d", lw=2), zorder=11)
ax.text(-3, -4, "N", ha="center", va="center", fontsize=12,
        color="#1f3b4d", weight="bold", zorder=11)

# Legend
legend_handles = []
for cat, hexc in CATEGORY_COLORS.items():
    legend_handles.append(Patch(facecolor=hexc, edgecolor="#3b2a1a", label=cat.title()))
legend_handles += [
    Patch(facecolor="#e6eef2",    edgecolor="#7aa9c4", label="Checkout zone"),
    Patch(facecolor=COUNTER_BODY, edgecolor="#6e6757", label="Cashier counter"),
    Patch(facecolor="#a8d8a0",    edgecolor="#5d8a55", label="Entrance"),
    Patch(facecolor="#f0b86e",    edgecolor="#a87635", label="Exit"),
    Patch(facecolor=WALL_OUTER,   edgecolor="k",       label="Wall"),
    Patch(facecolor=FLOOR_TILE,   edgecolor="#b9a76a", label="Walkable Floor"),
]
ax.legend(handles=legend_handles, loc="lower center", bbox_to_anchor=(0.5, -0.08),
          ncol=9, fontsize=9, frameon=False)

ax.set_title("Trader Joe's Union Square — 142 E 14th St — top-down floor plan",
             fontsize=15, weight="bold", color="#1f3b4d", pad=14)
ax.set_xticks([]); ax.set_yticks([])
for spine in ax.spines.values():
    spine.set_visible(False)

png_path = os.path.join(HERE, "trader_joes_union_square.png")
plt.tight_layout()
plt.savefig(png_path, dpi=170, bbox_inches="tight", facecolor=GRASS_LIGHT)
plt.close(fig)

# ------------------------------------------------------------------
# Console summary
# ------------------------------------------------------------------
unique, counts = np.unique(grid, return_counts=True)
names = {WALKABLE: "WALKABLE", SHELF: "SHELF", ENTRANCE: "ENTRANCE",
         CHECKOUT: "CHECKOUT", BLOCKED: "BLOCKED", EXIT: "EXIT"}
print("Cell counts:")
for v, c in zip(unique, counts):
    print(f"  {names[int(v)]:9s} {c}")
print(f"\nShelf zones:   {len(shelf_zones)}")
print(f"Checkout lanes: {len(checkout_lanes)}")
print(f"JSON: {json_path}")
print(f"PNG : {png_path}")
