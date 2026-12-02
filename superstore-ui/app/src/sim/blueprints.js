// Store blueprints on a 2 ft cell grid. Rows run back (0) to front (rows-1),
// columns run west to east. Shoppers enter on the front wall.
export const WALK = 0, SHELF = 1, ENTRANCE = 2, CHECKOUT = 3, BLOCKED = 4, EXIT = 5;
export const SQFT_PER_CELL = 4;

class Plan {
  constructor(rows, cols) {
    this.rows = rows;
    this.cols = cols;
    this.grid = new Uint8Array(rows * cols);
    this.zones = [];
    this.fill(0, 0, 1, cols, BLOCKED);
    this.fill(rows - 1, 0, rows, cols, BLOCKED);
    this.fill(0, 0, rows, 1, BLOCKED);
    this.fill(0, cols - 1, rows, cols, BLOCKED);
  }

  fill(r0, c0, r1, c1, v) {
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) this.grid[r * this.cols + c] = v;
    return this;
  }

  zone(label, kind, cat, ...boxes) {
    for (const b of boxes) this.fill(b[0], b[1], b[2], b[3], SHELF);
    this.zones.push({ label, kind, cat: cat || null, boxes });
    return this;
  }

  // Checkout lanes: three cells of standing room, then a two-cell register.
  lanes(r0, c0, r1, c1) {
    for (let c = c0; c < c1; c++) this.fill(r0, c, r1, c + 1, (c - c0) % 5 < 3 ? CHECKOUT : BLOCKED);
    return this;
  }
}

function finish(plan, meta) {
  return { ...meta, rows: plan.rows, cols: plan.cols, grid: plan.grid, zones: plan.zones };
}

const TJ_ZONES = {
  Z01_FROZEN_BACK_WALL:          ['Back wall', 'cold', 'FROZEN'],
  Z02_DAIRY_WEST_WALL:           ['West wall', 'cold', 'DAIRY'],
  Z03_BEVERAGE_EAST_WALL:        ['East wall', 'cold', 'BEVERAGES'],
  Z04_AISLE_A_SNACKS:            ['Aisle A', 'gondola', 'SNACKS'],
  Z05_AISLE_B_CANNED_PASTA:      ['Aisle B', 'gondola', 'PANTRY'],
  Z06_AISLE_C_INTL_CONDIMENTS:   ['Aisle C', 'gondola', 'INTERNATIONAL'],
  Z07_AISLE_D_COFFEE_BREAKFAST:  ['Aisle D', 'gondola', 'BREAKFAST_COFFEE'],
  Z08_AISLE_E_HOUSEHOLD_PAPER:   ['Aisle E', 'gondola', 'PANTRY'],
  Z09_ENDCAP_WEST_A:             ['Endcap 1', 'flex'],
  Z10_ENDCAP_WEST_B:             ['Endcap 2', 'flex'],
  Z11_ENDCAP_WEST_C:             ['Endcap 3', 'flex'],
  Z12_ENDCAP_WEST_D:             ['Endcap 4', 'flex'],
  Z13_ENDCAP_WEST_E:             ['Endcap 5', 'flex'],
  Z14_WINE_END_CAP:              ['Wine nook', 'table', 'WINE_CHEESE'],
  Z15_CHEESE_ISLAND:             ['Cheese island', 'table', 'WINE_CHEESE'],
  Z16_SAMPLE_STATION:            ['Sample station', 'flex'],
  Z17_PRODUCE_TABLE_1:           ['Produce 1', 'table', 'PRODUCE'],
  Z18_PRODUCE_TABLE_2:           ['Produce 2', 'table', 'PRODUCE'],
  Z19_PRODUCE_TABLE_3:           ['Produce 3', 'table', 'PRODUCE'],
  Z21_BAKERY:                    ['Bakery', 'table', 'BAKERY'],
  Z22_FLOWERS_SEASONAL:          ['Flowers', 'table', 'FLORAL'],
  Z23_IMPULSE_QUEUE:             ['Checkout rack', 'queue'],
};

function traderJoes(tj) {
  const rows = tj.rows.length;
  const cols = tj.rows[0].length;
  const plan = new Plan(rows, cols);
  tj.rows.forEach((line, r) => {
    for (let c = 0; c < cols; c++) plan.grid[r * cols + c] = Number(line[c]);
  });
  for (const z of tj.zones) {
    const [label, kind, cat] = TJ_ZONES[z.name];
    plan.zones.push({ label, kind, cat: cat || null, boxes: z.boxes });
  }
  return finish(plan, {
    id: 'tj-union-square',
    name: "Trader Joe's",
    kind: 'Neighborhood grocer',
    mix: { quick_trip: 0.3, stock_up: 0.55, browser: 0.15 },
    dailyShoppers: 3500,
  });
}

function bodega() {
  const p = new Plan(20, 30);
  p.zone('Back cooler', 'cold', 'BEVERAGES', [1, 1, 3, 18])
    .zone('Dairy cooler', 'cold', 'DAIRY', [1, 18, 3, 29])
    .zone('Freezer', 'cold', 'FROZEN', [4, 1, 12, 3])
    .zone('Aisle 1', 'gondola', 'SNACKS', [5, 6, 7, 19])
    .zone('Aisle 2', 'gondola', 'PANTRY', [9, 6, 11, 19])
    .zone('Aisle 3', 'gondola', 'BREAKFAST_COFFEE', [13, 6, 15, 19])
    .zone('Endcap 1', 'flex', null, [5, 19, 7, 21])
    .zone('Endcap 2', 'flex', null, [9, 19, 11, 21])
    .zone('Endcap 3', 'flex', null, [13, 19, 15, 21])
    .zone('Side shelf', 'gondola', 'INTERNATIONAL', [4, 27, 9, 29])
    .zone('Beer & wine', 'cold', 'WINE_CHEESE', [10, 27, 14, 29])
    .zone('Fruit stand', 'table', 'PRODUCE', [16, 2, 18, 7])
    .zone('Bread rack', 'table', 'BAKERY', [16, 9, 18, 13])
    .zone('Flowers', 'table', 'FLORAL', [17, 15, 19, 17])
    .zone('Counter rack', 'queue', null, [15, 22, 18, 23]);
  p.fill(15, 25, 19, 29, BLOCKED).fill(15, 24, 19, 25, CHECKOUT).fill(19, 18, 20, 22, ENTRANCE);
  return finish(p, {
    id: 'corner-bodega',
    name: 'Corner bodega',
    kind: 'Convenience',
    mix: { quick_trip: 0.65, stock_up: 0.1, browser: 0.25 },
    dailyShoppers: 600,
  });
}

function express() {
  const p = new Plan(24, 56);
  p.zone('Drinks wall', 'cold', 'BEVERAGES', [1, 2, 3, 26])
    .zone('Dairy wall', 'cold', 'DAIRY', [1, 27, 3, 40])
    .zone('Freezer wall', 'cold', 'FROZEN', [1, 41, 3, 54])
    .zone('Aisle 1', 'gondola', 'SNACKS', [7, 8, 9, 26])
    .zone('Aisle 2', 'gondola', 'BREAKFAST_COFFEE', [12, 8, 14, 26])
    .zone('Aisle 3', 'gondola', 'INTERNATIONAL', [7, 31, 9, 47])
    .zone('Aisle 4', 'gondola', 'PANTRY', [12, 31, 14, 47])
    .zone('Endcap 1', 'flex', null, [7, 6, 9, 8])
    .zone('Endcap 2', 'flex', null, [12, 6, 14, 8])
    .zone('Endcap 3', 'flex', null, [7, 47, 9, 49])
    .zone('Endcap 4', 'flex', null, [12, 47, 14, 49])
    .zone('Wine & cheese', 'cold', 'WINE_CHEESE', [5, 53, 15, 55])
    .zone('Fruit cups', 'table', 'PRODUCE', [17, 3, 20, 10])
    .zone('Pastries', 'table', 'BAKERY', [17, 13, 20, 20])
    .zone('Flowers', 'table', 'FLORAL', [17, 23, 20, 26])
    .zone('Grab rack', 'queue', null, [16, 33, 17, 50]);
  p.lanes(18, 33, 22, 51).fill(22, 34, 24, 50, EXIT).fill(23, 3, 24, 10, ENTRANCE);
  return finish(p, {
    id: 'commuter-express',
    name: 'Station express',
    kind: 'Grab & go',
    mix: { quick_trip: 0.7, stock_up: 0.05, browser: 0.25 },
    dailyShoppers: 1800,
  });
}

function supermarket() {
  const p = new Plan(52, 84);
  p.zone('Back wall', 'cold', 'DAIRY', [1, 2, 3, 42])
    .zone('Back wall east', 'cold', 'BEVERAGES', [1, 44, 3, 82])
    .zone('West wall', 'cold', 'WINE_CHEESE', [5, 1, 36, 3])
    .zone('East wall', 'cold', 'FROZEN', [5, 81, 36, 83]);
  const aisles = [
    ['cold', 'FROZEN'], ['cold', 'FROZEN'], ['gondola', 'SNACKS'], ['gondola', 'SNACKS'],
    ['gondola', 'BREAKFAST_COFFEE'], ['gondola', 'INTERNATIONAL'], ['gondola', 'INTERNATIONAL'],
    ['gondola', 'PANTRY'], ['gondola', 'PANTRY'], ['gondola', 'BREAKFAST_COFFEE'],
  ];
  aisles.forEach(([kind, cat], i) => {
    const c = 9 + i * 7;
    p.zone(`Aisle ${i + 1}`, kind, cat, [7, c, 19, c + 2], [21, c, 33, c + 2]);
  });
  aisles.forEach((_, i) => {
    const c = 9 + i * 7;
    p.zone(`Endcap ${i + 1}`, 'flex', null, [33, c, 35, c + 2]);
  });
  p.zone('Produce 1', 'table', 'PRODUCE', [39, 5, 43, 13])
    .zone('Produce 2', 'table', 'PRODUCE', [39, 16, 43, 24])
    .zone('Produce 3', 'table', 'PRODUCE', [45, 16, 48, 24])
    .zone('Flowers', 'table', 'FLORAL', [45, 5, 48, 11])
    .zone('Bakery', 'table', 'BAKERY', [39, 28, 44, 38])
    .zone('Front table', 'flex', null, [39, 41, 42, 46])
    .zone('Checkout racks', 'queue', null, [39, 51, 40, 79]);
  p.lanes(42, 51, 49, 80).fill(50, 52, 52, 79, EXIT).fill(50, 4, 52, 13, ENTRANCE);
  return finish(p, {
    id: 'family-supermarket',
    name: 'Family supermarket',
    kind: 'Full-size grocery',
    mix: { quick_trip: 0.25, stock_up: 0.6, browser: 0.15 },
    dailyShoppers: 4500,
  });
}

function marketHall() {
  const p = new Plan(40, 70);
  p.zone('Dairy wall', 'cold', 'DAIRY', [1, 2, 3, 24])
    .zone('Freezer wall', 'cold', 'FROZEN', [1, 26, 3, 46])
    .zone('Drinks wall', 'cold', 'BEVERAGES', [1, 48, 3, 68])
    .zone('Wine cellar', 'cold', 'WINE_CHEESE', [5, 1, 27, 3])
    .zone('Specialty shelf', 'gondola', 'INTERNATIONAL', [5, 67, 23, 69])
    .zone('Produce 1', 'table', 'PRODUCE', [7, 8, 11, 18])
    .zone('Produce 2', 'table', 'PRODUCE', [7, 22, 11, 32])
    .zone('Produce 3', 'table', 'PRODUCE', [14, 8, 18, 18])
    .zone('Cheese counter', 'table', 'WINE_CHEESE', [14, 22, 18, 32])
    .zone('Bakery', 'table', 'BAKERY', [7, 37, 11, 48])
    .zone('Feature 1', 'flex', null, [14, 37, 17, 43])
    .zone('Feature 2', 'flex', null, [7, 53, 10, 60])
    .zone('Feature 3', 'flex', null, [14, 53, 17, 60])
    .zone('Feature 4', 'flex', null, [21, 7, 24, 13])
    .zone('Aisle 1', 'gondola', 'SNACKS', [21, 18, 23, 34])
    .zone('Aisle 2', 'gondola', 'PANTRY', [21, 38, 23, 54])
    .zone('Aisle 3', 'gondola', 'BREAKFAST_COFFEE', [26, 18, 28, 34])
    .zone('Aisle 4', 'gondola', 'PANTRY', [26, 38, 28, 54])
    .zone('Flower stall', 'table', 'FLORAL', [31, 4, 35, 10])
    .zone('Checkout racks', 'queue', null, [30, 42, 31, 64]);
  p.lanes(33, 42, 37, 65).fill(37, 43, 40, 64, EXIT).fill(39, 8, 40, 19, ENTRANCE);
  return finish(p, {
    id: 'market-hall',
    name: 'Market hall',
    kind: 'Open-plan fresh market',
    mix: { quick_trip: 0.2, stock_up: 0.3, browser: 0.5 },
    dailyShoppers: 2500,
  });
}

export function makeBlueprints(tjData) {
  return [traderJoes(tjData), bodega(), express(), marketHall(), supermarket()].map((b) => {
    let floor = 0;
    for (const v of b.grid) if (v !== BLOCKED) floor++;
    return { ...b, sqft: Math.round((floor * SQFT_PER_CELL) / 100) * 100 };
  });
}
