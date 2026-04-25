"""
floor_plan.py
Hand-built floor plan for Trader Joe's, 142 E 14th St, New York, NY (Union Square).

Reference: Google Maps / Street View, plus public photos of the store interior.
Approximation of the basement-level ~11,000 sq ft selling floor:
  - South-side entrance (stairs/escalator down from 14th St)
  - Famous serpentine checkout queue along the front
  - Produce up front, bakery & flowers near entrance
  - Frozen along the back (north) wall
  - Refrigerated dairy along the west wall
  - Beverage coolers along the east wall
  - Four parallel east-west center aisles of dry goods

Grid: shape (50, 100). rows = north(0) -> south(49). cols = west(0) -> east(99).

Cell enum:
  WALKABLE = 0
  SHELF    = 1
  ENTRANCE = 2
  CHECKOUT = 3
  BLOCKED  = 4

Run: python floor_plan.py
Outputs:
  trader_joes_union_square.json   -- grid + shelf-zone metadata
  trader_joes_union_square.png    -- matplotlib render
"""

import json
import numpy as np
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap, BoundaryNorm

# --- Cell enum ---
WALKABLE = 0
SHELF    = 1
ENTRANCE = 2
CHECKOUT = 3
BLOCKED  = 4

ROWS, COLS = 50, 100

# Start fully walkable
grid = np.zeros((ROWS, COLS), dtype=np.int8)

# --- Outer walls ---
grid[0, :] = BLOCKED
grid[ROWS - 1, :] = BLOCKED
grid[:, 0] = BLOCKED
grid[:, COLS - 1] = BLOCKED

# --- Entrance: south wall, slightly east of center (stair landing) ---
ENTRANCE_COLS = slice(58, 66)
grid[ROWS - 1, ENTRANCE_COLS] = ENTRANCE
grid[ROWS - 2, ENTRANCE_COLS] = ENTRANCE  # landing pad just inside
grid[ROWS - 3, ENTRANCE_COLS] = WALKABLE  # ensure connection inward

# ------------------------------------------------------------------
# 15 hand-placed shelf zones
# Each zone is a labeled rectangle (or list of rectangles) of SHELF cells.
# ------------------------------------------------------------------
shelf_zones = [
    # name, list of (r0, c0, r1, c1) inclusive-exclusive boxes
    ("Z01_FROZEN_BACK_WALL",        [(1, 2, 3, 98)]),                                  # north wall freezers
    ("Z02_DAIRY_WEST_WALL",         [(3, 1, 38, 3)]),                                  # west wall refrigerated
    ("Z03_BEVERAGE_EAST_WALL",      [(5, 97, 38, 99)]),                                # east wall coolers
    ("Z04_AISLE_A_SNACKS",          [(6, 6, 8, 46), (6, 50, 8, 87)]),                  # dry aisle A (split by mid-aisle gap)
    ("Z05_AISLE_B_CANNED_PASTA",    [(12, 6, 14, 46), (12, 50, 14, 87)]),
    ("Z06_AISLE_C_INTL_CONDIMENTS", [(18, 6, 20, 46), (18, 50, 20, 87)]),
    ("Z07_AISLE_D_COFFEE_BREAKFAST",[(24, 6, 26, 46), (24, 50, 26, 87)]),
    ("Z08_PRODUCE_TABLE_1",         [(38, 4, 48, 12)]),
    ("Z09_PRODUCE_TABLE_2",         [(38, 14, 48, 22)]),
    ("Z10_PRODUCE_TABLE_3",         [(38, 24, 48, 32)]),
    ("Z11_BAKERY",                  [(40, 38, 47, 54)]),
    ("Z12_FLOWERS_SEASONAL",        [(44, 68, 47, 78)]),
    ("Z13_WINE_END_CAP",            [(32, 4, 36, 8)]),                                 # small end-cap near produce
    ("Z14_CHEESE_ISLAND",           [(32, 38, 36, 48)]),                               # specialty cheese island mid-store
    ("Z15_IMPULSE_CANDY_NEAR_QUEUE",[(30, 56, 32, 86)]),                               # candy/impulse along queue side
]

for name, boxes in shelf_zones:
    for (r0, c0, r1, c1) in boxes:
        grid[r0:r1, c0:c1] = SHELF

# --- Cross-aisle walking corridor between dry-goods and front-of-store ---
grid[28:30, 4:87] = WALKABLE

# Re-clear the impulse-candy strip's walking lane in front of it
grid[32, 56:87] = WALKABLE

# ------------------------------------------------------------------
# Checkout: 7 cashier stations + serpentine queue on the east-front
# ------------------------------------------------------------------
station_cols = [56, 62, 68, 74, 80, 86, 92]
for sc in station_cols:
    grid[42:45, sc:sc + 3] = BLOCKED   # cashier counter
    grid[45, sc:sc + 3]    = CHECKOUT  # transaction cell

# Final approach lane in front of all registers
grid[40:42, 56:97] = CHECKOUT

# Serpentine queue lanes (the famous TJ's rope-line zig-zag)
queue_lanes = [33, 35, 37, 39]
for r in queue_lanes:
    grid[r, 56:97] = CHECKOUT

# Connectors at alternating ends to make it serpentine
grid[33:36, 95:97] = CHECKOUT  # right side connector
grid[35:38, 56:58] = CHECKOUT  # left side connector
grid[37:40, 95:97] = CHECKOUT  # right side connector

# Rope rails (BLOCKED) between queue lanes
for r in (34, 36, 38):
    grid[r, 58:95] = BLOCKED

# ------------------------------------------------------------------
# Structural columns (basement support)
# ------------------------------------------------------------------
columns = [(10, 30), (10, 60), (20, 30), (20, 60), (28, 30), (28, 60), (36, 30), (36, 60)]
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
        "WALKABLE": WALKABLE,
        "SHELF":    SHELF,
        "ENTRANCE": ENTRANCE,
        "CHECKOUT": CHECKOUT,
        "BLOCKED":  BLOCKED,
    },
    "shelf_zones": [
        {"name": name, "boxes": [list(b) for b in boxes]}
        for name, boxes in shelf_zones
    ],
    "grid": grid.tolist(),
}

json_path = "/Users/audreychan/Desktop/claudestrophobic/trader_joes_union_square.json"
with open(json_path, "w") as f:
    json.dump(out, f)

# ------------------------------------------------------------------
# Matplotlib render
# ------------------------------------------------------------------
# Color per cell type
colors = {
    WALKABLE: "#f7f4ec",  # cream floor
    SHELF:    "#8b5a2b",  # wood-brown shelving
    ENTRANCE: "#2ecc71",  # green entrance
    CHECKOUT: "#3498db",  # blue checkout
    BLOCKED:  "#2c3e50",  # dark walls
}
cmap = ListedColormap([colors[i] for i in range(5)])
norm = BoundaryNorm([-0.5, 0.5, 1.5, 2.5, 3.5, 4.5], cmap.N)

fig, ax = plt.subplots(figsize=(16, 8))
ax.imshow(grid, cmap=cmap, norm=norm, interpolation="nearest", aspect="equal")

# Annotate each shelf zone with its name at the centroid of its first box
for name, boxes in shelf_zones:
    r0, c0, r1, c1 = boxes[0]
    cy = (r0 + r1) / 2 - 0.5
    cx = (c0 + c1) / 2 - 0.5
    label = name.split("_", 1)[1].replace("_", " ").title()
    ax.text(cx, cy, label, ha="center", va="center",
            fontsize=6, color="white", weight="bold",
            bbox=dict(facecolor="black", alpha=0.45, pad=1, edgecolor="none"))

# Legend
from matplotlib.patches import Patch
legend_handles = [
    Patch(facecolor=colors[WALKABLE], edgecolor="k", label="Walkable"),
    Patch(facecolor=colors[SHELF],    edgecolor="k", label="Shelf"),
    Patch(facecolor=colors[ENTRANCE], edgecolor="k", label="Entrance"),
    Patch(facecolor=colors[CHECKOUT], edgecolor="k", label="Checkout"),
    Patch(facecolor=colors[BLOCKED],  edgecolor="k", label="Blocked / Wall"),
]
ax.legend(handles=legend_handles, loc="lower left", bbox_to_anchor=(0.0, -0.18),
          ncol=5, fontsize=9, frameon=False)

ax.set_title("Trader Joe's Union Square — 142 E 14th St — 100x50 floor plan", fontsize=12)
ax.set_xlabel("col (west -> east)")
ax.set_ylabel("row (north -> south)")
ax.set_xticks(range(0, COLS + 1, 10))
ax.set_yticks(range(0, ROWS + 1, 10))
ax.grid(which="both", color="white", linewidth=0.2, alpha=0.3)

png_path = "/Users/audreychan/Desktop/claudestrophobic/trader_joes_union_square.png"
plt.tight_layout()
plt.savefig(png_path, dpi=140, bbox_inches="tight")
plt.close(fig)

# ------------------------------------------------------------------
# Console summary
# ------------------------------------------------------------------
unique, counts = np.unique(grid, return_counts=True)
names = {WALKABLE: "WALKABLE", SHELF: "SHELF", ENTRANCE: "ENTRANCE",
         CHECKOUT: "CHECKOUT", BLOCKED: "BLOCKED"}
print("Cell counts:")
for v, c in zip(unique, counts):
    print(f"  {names[int(v)]:9s} {c}")
print(f"\nShelf zones: {len(shelf_zones)}")
print(f"JSON: {json_path}")
print(f"PNG : {png_path}")
