// Floor plan + product catalog are loaded from tj_layout.json (precomputed by
// superstore-ui/build_tj_assets.py from public/baseline.json + products.json).
// SHELVES_BASELINE / PRODUCTS are mutable export arrays; mutated in place by
// the fetch below before the app renders (main.jsx awaits productsReady).
//
// The legacy in-file SHELVES_BASELINE that follows is kept only as a safe
// fallback for when tj_layout.json fails to load.

const SHELVES_BASELINE_FALLBACK = [
  // Top row: produce islands across top
  { id: 'p1', cat: 'produce',  x: 18, y: 4,  w: 16, h: 4, label: 'Produce' },
  { id: 'p2', cat: 'produce',  x: 36, y: 4,  w: 16, h: 4, label: 'Produce' },
  { id: 'p3', cat: 'produce',  x: 54, y: 4,  w: 16, h: 4, label: 'Produce' },

  // Left wall: pharmacy + dairy + meat (vertical labels)
  { id: 'pharm', cat: 'pharmacy', x: 2, y: 4,  w: 4, h: 14, label: 'Pharmacy', vertical: true },
  { id: 'dairy', cat: 'dairy',    x: 2, y: 22, w: 4, h: 16, label: 'Dairy', vertical: true },
  { id: 'meat',  cat: 'meat',     x: 2, y: 42, w: 4, h: 16, label: 'Meat & Seafood', vertical: true },

  // Toiletries blocks
  { id: 't1', cat: 'toiletries', x: 12, y: 11, w: 14, h: 3, label: 'Toiletries' },
  { id: 't2', cat: 'toiletries', x: 12, y: 16, w: 14, h: 3, label: 'Toiletries' },

  // 3 vertical produce islands (the small rotated cards)
  { id: 'pv1', cat: 'produce', x: 30, y: 11, w: 5, h: 8, label: 'Produce', vertical: true },
  { id: 'pv2', cat: 'produce', x: 38, y: 11, w: 5, h: 8, label: 'Produce', vertical: true },
  { id: 'pv3', cat: 'produce', x: 46, y: 11, w: 5, h: 8, label: 'Produce', vertical: true },

  // Center long aisles — each splits into 4 segments so users can scan
  // horizontally across what's adjacent. seg sub-labels are merchandising bays.
  { id: 'a1', cat: 'baking',    x: 12, y: 22, w: 50, h: 2.5, label: 'Baking Needs',
    segs: ['Flour & Sugar', 'Mixes & Extracts', 'Spices & Salt', 'Oils & Vinegars'] },
  { id: 'a2', cat: 'canned',    x: 12, y: 26, w: 50, h: 2.5, label: 'Canned Foods',
    segs: ['Pasta Sauce', 'Beans & Legumes', 'Tomatoes', 'Soups'] },
  { id: 'a3', cat: 'snacks',    x: 12, y: 30, w: 50, h: 2.5, label: 'Snack Foods',
    segs: ['Chips & Crackers', 'Pretzels & Popcorn', 'Trail Mix & Nuts', 'Chocolate'] },
  { id: 'a4', cat: 'frozen',    x: 12, y: 34, w: 50, h: 2.5, label: 'Frozen Foods',
    segs: ['Frozen Pizza', 'Frozen Meals', 'Frozen Vegetables', 'Dumplings'] },
  { id: 'a5', cat: 'frozen',    x: 12, y: 38, w: 50, h: 2.5, label: 'Frozen Foods',
    segs: ['Ice Cream', 'Frozen Berries', 'Frozen Pastry', 'Novelties'] },
  { id: 'a6', cat: 'paper',     x: 12, y: 42, w: 50, h: 2.5, label: 'Paper & Cleaning',
    segs: ['Paper Towels', 'Toilet Paper', 'Dish & Laundry', 'Cleaning Sprays'] },
  { id: 'a7', cat: 'beverage',  x: 12, y: 46, w: 50, h: 2.5, label: 'Beverages',
    segs: ['Sparkling', 'Cold Brew & Coffee', 'Juice & Smoothies', 'Plant Milks'] },
  { id: 'a8', cat: 'wine',      x: 12, y: 50, w: 50, h: 2.5, label: 'Wine & Spirits',
    segs: ['Reds', 'Whites', 'Sparkling', 'Beer & Cider'] },

  // Salad bar + endcaps
  { id: 'e1', cat: 'endcap', x: 14, y: 55, w: 4, h: 3, label: '' },
  { id: 'e2', cat: 'endcap', x: 20, y: 55, w: 4, h: 3, label: '' },
  { id: 'salad', cat: 'salad', x: 32, y: 55, w: 12, h: 3, label: 'Salad Bar' },

  // Bottom row: bakery + deli
  { id: 'bakery', cat: 'bakery', x: 12, y: 60, w: 22, h: 3.5, label: 'Bakery',
    segs: ['Loaves', 'Pastries', 'Cakes'] },
  { id: 'deli',   cat: 'deli',   x: 38, y: 60, w: 26, h: 3.5, label: 'Deli',
    segs: ['Sliced Meats', 'Cheeses', 'Prepared Foods', 'Dips & Spreads'] },

  // Right side: floral + open endcaps + magazine + photo
  { id: 'storeLabel', cat: 'label', x: 70, y: 4, w: 12, h: 3, label: 'Grocery Store' },
  { id: 'floral', cat: 'floral', x: 84, y: 4, w: 14, h: 8, label: 'Floral' },

  { id: 'r1', cat: 'endcap', x: 78, y: 16, w: 12, h: 3, label: '' },
  { id: 'r2', cat: 'endcap', x: 78, y: 21, w: 12, h: 3, label: '' },
  { id: 'r3', cat: 'endcap', x: 78, y: 26, w: 12, h: 3, label: '' },
  { id: 'r4', cat: 'endcap', x: 78, y: 31, w: 12, h: 3, label: '' },
  { id: 'r5', cat: 'endcap', x: 78, y: 36, w: 12, h: 3, label: '' },
  { id: 'r6', cat: 'endcap', x: 78, y: 41, w: 12, h: 3, label: '' },

  { id: 'mag',   cat: 'magazine', x: 78, y: 49, w: 4, h: 9, label: 'Magazines', vertical: true },
  { id: 'photo', cat: 'photo',    x: 84, y: 51, w: 12, h: 7, label: 'Photo Kiosk' },
];

// Recommendation = same shelves but reassigned categories.
// We swap label/category strings on existing shelves to demonstrate a smarter layout.
const recommendationOverrides = {
  // Pull "destination" categories deeper, place "impulse" near entry
  // Swaps applied:
  'a1': { cat: 'snacks',   label: 'Snacks (impulse)',
          segs: ['Chips & Crackers', 'Pretzels & Popcorn', 'Trail Mix & Nuts', 'Chocolate'] },
  'a2': { cat: 'beverage', label: 'Beverages',
          segs: ['Sparkling', 'Cold Brew & Coffee', 'Juice & Smoothies', 'Plant Milks'] },
  'a3': { cat: 'baking',   label: 'Baking',
          segs: ['Flour & Sugar', 'Mixes & Extracts', 'Spices & Salt', 'Oils & Vinegars'] },
  'a4': { cat: 'canned',   label: 'Canned Goods',
          segs: ['Pasta Sauce', 'Beans & Legumes', 'Tomatoes', 'Soups'] },
  'a5': { cat: 'paper',    label: 'Paper & Cleaning',
          segs: ['Paper Towels', 'Toilet Paper', 'Dish & Laundry', 'Cleaning Sprays'] },
  'a6': { cat: 'frozen',   label: 'Frozen',
          segs: ['Frozen Pizza', 'Frozen Meals', 'Frozen Vegetables', 'Dumplings'] },
  'a7': { cat: 'frozen',   label: 'Frozen',
          segs: ['Ice Cream', 'Frozen Berries', 'Frozen Pastry', 'Novelties'] },
  'a8': { cat: 'wine',     label: 'Wine & Spirits',
          segs: ['Reds', 'Whites', 'Sparkling', 'Beer & Cider'] },
  // Swap toiletries deeper, put endcap promos in
  't1': { cat: 'endcap',     label: 'Featured: Wine pairings' },
  't2': { cat: 'endcap',     label: 'Featured: Seasonal' },
  // Right wall endcaps loaded with high-margin impulse items
  'r1': { cat: 'flowers',  label: 'Bouquets' },
  'r2': { cat: 'snacks',   label: 'Chocolate' },
  'r3': { cat: 'beverage', label: 'Cold Brew' },
  'r4': { cat: 'snacks',   label: 'Chips' },
  'r5': { cat: 'bakery',   label: 'Pastries' },
  'r6': { cat: 'deli',     label: 'Grab & Go' },
};

const SHELVES_RECOMMEND_FALLBACK = SHELVES_BASELINE_FALLBACK.map(s => {
  const ov = recommendationOverrides[s.id];
  return ov ? { ...s, ...ov } : s;
});

// Live arrays the app imports. Filled by the tj_layout.json loader below;
// fall back to the legacy in-file shelves if the fetch fails.
export const SHELVES_BASELINE = [...SHELVES_BASELINE_FALLBACK];
export const SHELVES_RECOMMEND = [...SHELVES_RECOMMEND_FALLBACK];

// Color palette per category — museum-wayfinding inspired (saturated, signage-bold)
export const CAT_COLORS = {
  // Trader Joe's categories (from tj_layout.json)
  beverages:        '#2A4D8C',
  breakfast_coffee: '#A86B3F',
  pantry:           '#8E6B3F',
  international:    '#9C5BA8',
  wine_cheese:      '#6B1E3F',
  uncategorized:    '#7C8B95',
  // Legacy + shared
  produce:    '#7FB539',  // forest green
  pharmacy:   '#5A6C7D',  // slate gray
  dairy:      '#F2C94C',  // mustard yellow
  meat:       '#C4392E',  // brick red
  toiletries: '#E8A89A',  // salmon
  baking:     '#E89B5C',  // burnt orange
  canned:     '#8E6B3F',  // umber
  snacks:     '#F4A53E',  // amber
  frozen:     '#3E78C2',  // cobalt blue
  paper:      '#A0A6AC',  // light gray
  beverage:   '#2A4D8C',  // navy
  wine:       '#6B1E3F',  // deep wine
  endcap:     '#2C7A4A',  // jewel green
  salad:      '#9DC23B',  // chartreuse
  bakery:     '#D2691E',  // bakery brown
  deli:       '#B8443A',  // tomato red
  floral:     '#E879A6',  // hot pink
  label:      'transparent',
  magazine:   '#7C8B95',  // blue-gray
  photo:      '#4A4F55',  // charcoal
  flowers:    '#E879A6',
};

// Product catalog mutated in place by the tj_layout.json loader. main.jsx
// awaits productsReady before rendering, so consumers see the real data.
export const PRODUCTS = [];

// Mutable holder so consumers always read the latest profile after load.
// (Direct re-export of `let` is fine for primitives but we keep an object
// to give existing `import { DEFAULT_PROFILE }` callers a stable reference.)
let _profile = "Trader Joe's neighborhood grocery store.";
export const PROFILE_REF = { get text() { return _profile; } };
// Kept for backwards compat with App.jsx.
export let DEFAULT_PROFILE = _profile;

export const productsReady = fetch('/tj_layout.json')
  .then(r => r.json())
  .then(data => {
    if (Array.isArray(data.products)) {
      PRODUCTS.length = 0;
      data.products.forEach(p => PRODUCTS.push(p));
    }
    if (Array.isArray(data.shelves) && data.shelves.length) {
      SHELVES_BASELINE.length = 0;
      data.shelves.forEach(s => SHELVES_BASELINE.push(s));
      // No precomputed recommendation layout for TJ yet — mirror baseline.
      SHELVES_RECOMMEND.length = 0;
      data.shelves.forEach(s => SHELVES_RECOMMEND.push(s));
    }
    if (typeof data.profile === 'string' && data.profile.trim()) {
      _profile = data.profile;
      DEFAULT_PROFILE = data.profile;
    }
    return PRODUCTS;
  })
  .catch(err => {
    console.error('[mili-data] failed to load tj_layout.json', err);
    return PRODUCTS;
  });
