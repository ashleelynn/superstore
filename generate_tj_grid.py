"""
Generate a 100x50 grid representing Trader Joe's at 142 E 14th St (Union Square), NYC.

Approximation based on:
- ~11,000 sq ft selling floor in a basement
- Long rectangular footprint along 14th St
- Single south-side entrance via stairs/escalator
- Notoriously long serpentine checkout queue along east side
- Produce up front by entrance
- Frozen along the far (north) wall
- Refrigerated dairy along the west wall
- Parallel center aisles running east-west

Grid shape: (50 rows, 100 cols)
  - rows 0..49 :: north (back) -> south (front/14th St entrance)
  - cols 0..99 :: west -> east

Cell legend (integers):
  0  BLOCKED       (walls, fixtures, columns)
  1  WALKABLE      (open floor / aisles)
  2  ENTRANCE      (stair/escalator landing)
  3  CHECKOUT      (cashier stations + queue lane)
  10 SHELF_ZONE_1  Produce
  11 SHELF_ZONE_2  Bread / Bakery
  12 SHELF_ZONE_3  Dry Goods Aisle A (snacks/cereal)
  13 SHELF_ZONE_4  Dry Goods Aisle B (canned/pasta)
  14 SHELF_ZONE_5  Dry Goods Aisle C (international/condiments)
  15 SHELF_ZONE_6  Dry Goods Aisle D (coffee/tea/breakfast)
  16 SHELF_ZONE_7  Frozen (north wall)
  17 SHELF_ZONE_8  Refrigerated Dairy (west wall)
  18 SHELF_ZONE_9  Beverages / Cold Drinks (impulse near checkout)
  19 SHELF_ZONE_10 Flowers / Seasonal (front entrance display)
"""

import json
import numpy as np

ROWS, COLS = 50, 100

# Legend
LEGEND = {
    0:  "BLOCKED",
    1:  "WALKABLE",
    2:  "ENTRANCE",
    3:  "CHECKOUT",
    10: "SHELF_ZONE_1_PRODUCE",
    11: "SHELF_ZONE_2_BAKERY",
    12: "SHELF_ZONE_3_DRY_A_SNACKS",
    13: "SHELF_ZONE_4_DRY_B_CANNED_PASTA",
    14: "SHELF_ZONE_5_DRY_C_INTL_CONDIMENTS",
    15: "SHELF_ZONE_6_DRY_D_COFFEE_BREAKFAST",
    16: "SHELF_ZONE_7_FROZEN",
    17: "SHELF_ZONE_8_DAIRY_REFRIGERATED",
    18: "SHELF_ZONE_9_BEVERAGES",
    19: "SHELF_ZONE_10_FLOWERS_SEASONAL",
}

# Start everything walkable
grid = np.ones((ROWS, COLS), dtype=np.int16)

# --- Outer walls ---
grid[0, :] = 0          # north wall
grid[ROWS - 1, :] = 0   # south wall
grid[:, 0] = 0          # west wall
grid[:, COLS - 1] = 0   # east wall

# --- Entrance (stairs/escalator landing on the south wall, slightly east of center) ---
# A double-wide stair landing punching through the south wall.
ENTRANCE_COLS = slice(58, 66)
grid[ROWS - 1, ENTRANCE_COLS] = 2
grid[ROWS - 2, ENTRANCE_COLS] = 2  # landing pad just inside

# --- Frozen along north wall (back of store) ---
# Two rows of frozen coffins / wall freezers
grid[1:3, 2:COLS - 2] = 16

# --- Refrigerated dairy along west wall ---
grid[3:38, 1:3] = 17

# --- Produce zone: front-left as you enter, occupies a sizable bay ---
# Tables of produce with walkways between them
# Layout: produce tables in 10x4 blocks
produce_blocks = [
    (38, 4, 10, 8),   # (row_start, col_start, height, width)
    (38, 14, 10, 8),
    (38, 24, 10, 8),
]
for r, c, h, w in produce_blocks:
    grid[r:r + h, c:c + w] = 10

# --- Bakery / Bread bay: front-center, between produce and checkout queue ---
grid[40:47, 38:54] = 11

# --- Flowers / Seasonal display: just inside entrance, east side ---
grid[44:47, 68:78] = 19

# --- Beverages / impulse coolers along the east wall near checkout ---
grid[5:38, COLS - 3:COLS - 1] = 18

# --- Center aisles: 4 parallel east-west shelf runs ---
# Each shelf run is 2 rows tall, with walkable aisles between.
# Spans roughly cols 6..86 to leave room for dairy on west and beverages on east.
aisle_specs = [
    # (row_start, label_value)
    (6,  12),   # Aisle A
    (12, 13),   # Aisle B
    (18, 14),   # Aisle C
    (24, 15),   # Aisle D
]
for r_start, label in aisle_specs:
    grid[r_start:r_start + 2, 6:87] = label
    # Punch a mid-aisle gap so shoppers can cut across
    grid[r_start:r_start + 2, 46:50] = 1

# Cap the aisles short of the east wall to leave a circulation lane
# (already implicit since shelves stop at col 86, beverages at col 97)

# --- Cross-aisle walking corridor between dry goods and produce ---
grid[28:32, 4:87] = 1

# --- Checkout zone: cashier stations + serpentine queue ---
# 8 cashier stations along the south-front area, east of the bakery
# Each station is a 2x3 BLOCKED counter with a CHECKOUT cell at the front
station_cols = [56, 62, 68, 74, 80, 86, 92]
for sc in station_cols:
    # Counter (blocked) so shoppers can't walk through
    grid[42:45, sc:sc + 3] = 0
    # Cashier-facing CHECKOUT cell (where transaction happens)
    grid[45, sc:sc + 3] = 3

# Serpentine queue lane snaking from the back toward the registers.
# Famous TJ's queue: a zig-zag rope line.
# Lane segments alternate direction; rails are BLOCKED, lanes are CHECKOUT.
queue_segments = [
    # (row, col_start, col_end) horizontal lane segments
    (33, 56, 96),
    (35, 56, 96),
    (37, 56, 96),
    (39, 56, 96),
]
for r, c0, c1 in queue_segments:
    grid[r, c0:c1] = 3

# Vertical connectors that turn the queue into a true serpentine.
# Connect end-of-lane to start-of-next-lane on alternating sides.
grid[33:36, 95:97] = 3   # right side connector (rows 33-35)
grid[35:38, 56:58] = 3   # left side connector (rows 35-37)
grid[37:40, 95:97] = 3   # right side connector (rows 37-39)

# Rope rails between queue lanes (BLOCKED so shoppers stay in line)
for r in (34, 36, 38):
    grid[r, 58:95] = 0

# Final approach from end of queue to the cashier line
grid[40:42, 56:97] = 3

# --- Structural columns scattered through the floor (basement support) ---
columns = [(8, 30), (8, 60), (16, 30), (16, 60), (24, 30), (24, 60), (32, 30), (32, 60)]
for r, c in columns:
    # Only place a column if the cell is currently walkable (don't blow holes in shelves)
    if grid[r, c] == 1:
        grid[r, c] = 0

# --- Sanity: ensure entrance landing connects to walkable interior ---
grid[ROWS - 3, ENTRANCE_COLS] = 1

# ------------------------------------------------------------------
# Save
# ------------------------------------------------------------------
out = {
    "store": "Trader Joe's - 142 E 14th St, New York, NY 10003 (Union Square)",
    "shape": [ROWS, COLS],
    "orientation": {
        "rows": "north(0) -> south(49); south wall faces 14th St",
        "cols": "west(0) -> east(99)",
    },
    "legend": LEGEND,
    "grid": grid.tolist(),
}

with open("/Users/audreychan/Desktop/claudestrophobic/trader_joes_union_square.json", "w") as f:
    json.dump(out, f)

# Quick stats + ascii preview
unique, counts = np.unique(grid, return_counts=True)
print("Cell counts:")
for v, c in zip(unique, counts):
    print(f"  {v:>3} {LEGEND.get(int(v), '?'):35s} {c}")

print("\nASCII preview (downsampled 2x):")
char_map = {
    0: "#", 1: ".", 2: "E", 3: "$",
    10: "P", 11: "B", 12: "a", 13: "b", 14: "c", 15: "d",
    16: "F", 17: "D", 18: "V", 19: "f",
}
for r in range(0, ROWS, 1):
    print("".join(char_map.get(int(grid[r, c]), "?") for c in range(0, COLS, 1)))
