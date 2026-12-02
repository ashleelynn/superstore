export const CATEGORIES = {
  PRODUCE:          { label: 'Produce',          short: 'Produce',   color: '#3FD39B' },
  BAKERY:           { label: 'Bakery',           short: 'Bakery',    color: '#FFB27A' },
  FLORAL:           { label: 'Flowers',          short: 'Flowers',   color: '#FF7FB0' },
  WINE_CHEESE:      { label: 'Wine & cheese',    short: 'Wine',      color: '#E8436A' },
  DAIRY:            { label: 'Dairy',            short: 'Dairy',     color: '#FFD45E' },
  FROZEN:           { label: 'Frozen',           short: 'Frozen',    color: '#56C8F5' },
  BEVERAGES:        { label: 'Beverages',        short: 'Drinks',    color: '#6E8BFF' },
  SNACKS:           { label: 'Snacks',           short: 'Snacks',    color: '#FF8A3D' },
  PANTRY:           { label: 'Pantry',           short: 'Pantry',    color: '#E9B97C' },
  INTERNATIONAL:    { label: 'International',    short: 'Global',    color: '#B48CFF' },
  BREAKFAST_COFFEE: { label: 'Breakfast & coffee', short: 'Coffee', color: '#C98A5E' },
};

// Shelf categories the optimizer may move between gondolas. Everything else
// (refrigeration, produce tables, bakery) stays where the building puts it.
export const MOVABLE_CATS = ['SNACKS', 'PANTRY', 'INTERNATIONAL', 'BREAKFAST_COFFEE'];

// What can sit on a checkout rack.
export const QUEUE_CATS = ['SNACKS', 'BEVERAGES', 'BAKERY', 'FLORAL', 'BREAKFAST_COFFEE'];

export const ARCHETYPES = {
  quick_trip: { label: 'Quick trip', color: '#FF5C8A' },
  stock_up:   { label: 'Stock-up',   color: '#16B88A' },
  browser:    { label: 'Browser',    color: '#3E9BFF' },
};

export const ARCHETYPE_KEYS = ['quick_trip', 'stock_up', 'browser'];
