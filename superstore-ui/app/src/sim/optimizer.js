// Search for a better merchandising plan by letting the shopper swarm walk
// each candidate. Same shoppers + seeds for every layout (common random
// numbers) so differences come from the layout, and final numbers are
// re-measured on a fresh holdout crowd so the lift is not overfit.
import { hashSeed } from './rng.js';
import { MOVABLE_CATS, QUEUE_CATS } from './categories.js';
import { sampleShoppers, simulate, emptyStats, summarize } from './engine.js';

const FLEX_CATS = ['SNACKS', 'PANTRY', 'INTERNATIONAL', 'BREAKFAST_COFFEE', 'BAKERY', 'FLORAL', 'WINE_CHEESE', 'BEVERAGES'];
const FLEX_STOCK = 6;
const QUEUE_STOCK = 10;
const QUEUE_MAX_PRICE = 6;
const SHOPPERS_PER_CROWD = 80;
const CROWDS = 5;
const MIN_GAIN = 0.005;
const MIN_REACH = 0.05;

export const WEIGHTS = [
  { dest: 1.0, imp: 1.0, margin: 0.5, price: 0.15 },
  { dest: 1.4, imp: 0.7, margin: 0.5, price: 0.15 },
  { dest: 0.7, imp: 1.4, margin: 0.5, price: 0.15 },
  { dest: 1.0, imp: 1.0, margin: 1.2, price: 0.15 },
  { dest: 1.6, imp: 0.6, margin: 0.8, price: 0.15 },
  { dest: 0.6, imp: 1.6, margin: 0.8, price: 0.15 },
  { dest: 1.0, imp: 1.0, margin: 0.0, price: 0.15 },
  { dest: 0.4, imp: 1.2, margin: 1.4, price: 0.15 },
  { dest: 1.0, imp: 1.0, margin: 0.5, price: 0.6 },
  { dest: 0.6, imp: 1.4, margin: 0.8, price: 0.9 },
];
const RACK_WEIGHTS = [WEIGHTS[0], WEIGHTS[2], WEIGHTS[7], WEIGHTS[9]];

function dominant(store, stock) {
  const counts = {};
  for (const pi of stock) {
    const c = store.products[pi].cat;
    counts[c] = (counts[c] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

const centerOf = (z) => [(z.r0 + z.r1) / 2, (z.c0 + z.c1) / 2];

function clone(layout) {
  return { cats: layout.cats.slice(), theme: layout.theme.slice(), stock: layout.stock.map((s) => s.slice()) };
}

function queuePool(store, cats = QUEUE_CATS) {
  return cats.flatMap((c) => store.byCat[c] || []).filter((pi) => store.products[pi].price <= QUEUE_MAX_PRICE);
}

export function baselineLayout(store) {
  const { zones, byCat } = store;
  const cats = zones.map((z) => z.cat || null);
  const stock = zones.map(() => []);
  const theme = cats.slice();
  const catZones = {};
  for (const z of zones) if (z.cat) (catZones[z.cat] ||= []).push(z.idx);
  for (const [cat, zs] of Object.entries(catZones)) {
    (byCat[cat] || []).forEach((pi, i) => stock[zs[i % zs.length]].push(pi));
  }
  // Today's store: each endcap shows the best-sellers of the shelf beside it,
  // and the checkout rack carries the best-selling snacks and drinks.
  const bestSellers = (list) => list.slice().sort((a, b) => store.products[b].dest - store.products[a].dest);
  const anchors = zones.filter((z) => z.cat && FLEX_CATS.includes(z.cat));
  const anchorUse = {};
  for (const z of zones) {
    if (z.kind !== 'flex') continue;
    const [r, c] = centerOf(z);
    let near = anchors[0], best = Infinity;
    for (const a of anchors) {
      const [ar, ac] = centerOf(a);
      const d = Math.hypot(ar - r, ac - c);
      if (d < best) { best = d; near = a; }
    }
    const round = anchorUse[near.cat] = (anchorUse[near.cat] ?? -1) + 1;
    stock[z.idx] = bestSellers(byCat[near.cat]).slice(round * FLEX_STOCK, (round + 1) * FLEX_STOCK);
    theme[z.idx] = near.cat;
  }
  const rack = bestSellers(queuePool(store, ['SNACKS', 'BEVERAGES'])).slice(0, QUEUE_STOCK);
  for (const q of store.queues) {
    stock[q] = rack.slice();
    theme[q] = dominant(store, stock[q]);
  }
  return { cats, theme, stock };
}

function catStats(store) {
  const out = {};
  for (const [cat, list] of Object.entries(store.byCat)) {
    const s = { dest: 0, imp: 0, margin: 0 };
    for (const pi of list) {
      const p = store.products[pi];
      s.dest += p.dest; s.imp += p.imp; s.margin += p.margin;
    }
    out[cat] = { dest: s.dest / list.length, imp: s.imp / list.length, margin: s.margin / list.length };
  }
  return out;
}

const pickScore = (p, w) => w.imp * p.imp + w.margin * p.margin + w.price * Math.log1p(p.price);

function stockFlex(store, cat, w, round) {
  const list = (store.byCat[cat] || []).slice().sort((a, b) => pickScore(store.products[b], w) - pickScore(store.products[a], w));
  const out = [];
  for (let i = 0; i < Math.min(FLEX_STOCK, list.length); i++) out.push(list[(round * FLEX_STOCK + i) % list.length]);
  return out;
}

export function candidateLayout(store, w, exposure) {
  const { zones, products } = store;
  const S = catStats(store);
  const cats = zones.map((z) => z.cat || null);
  const theme = cats.slice();
  const stock = zones.map(() => []);

  const movable = zones.filter((z) => z.kind === 'gondola' && MOVABLE_CATS.includes(z.cat));
  const fit = (cat, z) => w.dest * S[cat].dest * z.depth + w.imp * S[cat].imp * z.proxChk + w.margin * S[cat].margin * z.proxEnt;
  const left = {};
  for (const z of movable) left[z.cat] = (left[z.cat] || 0) + 1;
  const pairs = [];
  for (const z of movable) for (const cat of Object.keys(left)) pairs.push([fit(cat, z), cat, z.idx]);
  pairs.sort((a, b) => b[0] - a[0]);
  const assigned = new Map();
  for (const [, cat, zi] of pairs) {
    if (assigned.has(zi) || !left[cat]) continue;
    assigned.set(zi, cat);
    left[cat]--;
  }
  for (let improved = true; improved;) {
    improved = false;
    for (let i = 0; i < movable.length; i++) {
      for (let j = i + 1; j < movable.length; j++) {
        const a = movable[i], b = movable[j];
        const ca = assigned.get(a.idx), cb = assigned.get(b.idx);
        if (ca === cb) continue;
        if (fit(cb, a) + fit(ca, b) > fit(ca, a) + fit(cb, b) + 1e-9) {
          assigned.set(a.idx, cb); assigned.set(b.idx, ca); improved = true;
        }
      }
    }
  }
  for (const [zi, cat] of assigned) { cats[zi] = cat; theme[zi] = cat; }

  const value = (z) => w.imp * z.proxChk + w.dest * z.depth + w.margin * z.proxEnt;
  const comp = (pi) => w.dest * products[pi].dest + w.imp * products[pi].imp + w.margin * products[pi].margin;
  const catZones = {};
  for (const z of zones) if (cats[z.idx] && z.kind !== 'flex' && z.kind !== 'queue') (catZones[cats[z.idx]] ||= []).push(z);
  for (const [cat, zs] of Object.entries(catZones)) {
    zs.sort((a, b) => value(b) - value(a));
    const list = (store.byCat[cat] || []).slice().sort((a, b) => comp(b) - comp(a));
    list.forEach((pi, i) => {
      const round = Math.floor(i / zs.length);
      const k = round % 2 === 0 ? i % zs.length : zs.length - 1 - (i % zs.length);
      stock[zs[k].idx].push(pi);
    });
  }

  const flex = zones.filter((z) => z.kind === 'flex').sort((a, b) =>
    (exposure ? exposure[b.idx] - exposure[a.idx] : 0) || (b.proxEnt + b.proxChk) - (a.proxEnt + a.proxChk));
  const catScore = {};
  for (const c of FLEX_CATS) {
    const top = stockFlex(store, c, w, 0);
    catScore[c] = top.reduce((s, pi) => s + pickScore(products[pi], w), 0) / (top.length || 1);
  }
  const used = {};
  for (const z of flex) {
    let best = FLEX_CATS[0], bestScore = -Infinity;
    for (const c of FLEX_CATS) {
      const s = catScore[c] * 0.85 ** (used[c] || 0);
      if (s > bestScore) { bestScore = s; best = c; }
    }
    stock[z.idx] = stockFlex(store, best, w, used[best] || 0);
    theme[z.idx] = best;
    used[best] = (used[best] || 0) + 1;
  }

  const picks = rackPicks(store, w);
  for (const q of store.queues) {
    stock[q] = picks.slice();
    theme[q] = dominant(store, picks);
  }
  return { cats, theme, stock };
}

function rackPicks(store, w) {
  const score = (pi) => pickScore(store.products[pi], w);
  return queuePool(store).sort((a, b) => score(b) - score(a)).slice(0, QUEUE_STOCK);
}

function withFeature(store, layout, z, cat, w) {
  const L = clone(layout);
  let round = 0;
  for (const o of store.zones) if (o.kind === 'flex' && o.idx !== z && L.theme[o.idx] === cat) round++;
  L.stock[z] = stockFlex(store, cat, w, round);
  L.theme[z] = cat;
  return L;
}

function withSwap(layout, a, b) {
  const L = clone(layout);
  [L.cats[a], L.cats[b]] = [L.cats[b], L.cats[a]];
  [L.theme[a], L.theme[b]] = [L.theme[b], L.theme[a]];
  [L.stock[a], L.stock[b]] = [L.stock[b], L.stock[a]];
  return L;
}

function withRack(store, layout, w) {
  const L = clone(layout);
  const picks = rackPicks(store, w);
  for (const q of store.queues) {
    L.stock[q] = picks.slice();
    L.theme[q] = dominant(store, picks);
  }
  return L;
}

function evaluate(store, layout, crowds, record = false) {
  const acc = emptyStats(store);
  let agents = null;
  crowds.forEach((shoppers, i) => {
    const r = simulate(store, layout, shoppers, acc, record && i === 0);
    if (r.agents) agents = r.agents;
  });
  return { acc, summary: summarize(acc), agents };
}

const sameStock = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// Each change is valued by what undoing it alone would cost on the holdout crowd.
function describeChanges(store, base, rec, hold) {
  const changes = [];
  const moves = [];
  const shelves = [];
  for (const z of store.zones) {
    const i = z.idx;
    const restocked = !sameStock(base.stock[i], rec.stock[i]);
    if (z.kind === 'flex') {
      if (base.theme[i] !== rec.theme[i] || restocked) changes.push({ type: 'feature', zones: [i], from: base.theme[i], to: rec.theme[i] });
    } else if (z.kind === 'queue') {
      if (restocked) changes.push({ type: 'rack', zones: [i], from: base.theme[i], to: rec.theme[i] });
    } else {
      if (base.cats[i] !== rec.cats[i]) moves.push({ zone: i, from: base.cats[i], to: rec.cats[i] });
      if (base.cats[i] !== rec.cats[i] || restocked) shelves.push(i);
    }
  }
  // Aisle swaps only make sense together, so they are one change.
  if (shelves.length) changes.push({ type: 'aisles', zones: moves.length ? moves.map((m) => m.zone) : shelves, revert: shelves, moves });

  const recRev = evaluate(store, rec, hold).summary.revenuePer100;
  for (const ch of changes) {
    const undone = clone(rec);
    for (const i of ch.revert || ch.zones) {
      undone.cats[i] = base.cats[i];
      undone.theme[i] = base.theme[i];
      undone.stock[i] = base.stock[i].slice();
    }
    ch.impact = recRev - evaluate(store, undone, hold).summary.revenuePer100;
    delete ch.revert;
  }
  return changes.sort((a, b) => b.impact - a.impact);
}

function heatmap(store, acc) {
  const t = acc.traffic;
  let max = 0;
  for (let i = 0; i < t.length; i++) if (t[i] > max) max = t[i];
  const out = new Float32Array(t.length);
  if (max > 0) for (let i = 0; i < t.length; i++) out[i] = t[i] / max;
  return out;
}

function zoneReport(store, acc) {
  const n = acc.shoppers || 1;
  return store.zones.map((z) => ({
    revenue: (acc.zoneRev[z.idx] / n) * 100,
    items: (acc.zoneItems[z.idx] / n) * 100,
    reach: Math.min(1, (acc.zonePasses[z.idx] + acc.zoneStops[z.idx]) / n),
  }));
}

function crowdFor(store, personas, mix, tag, i) {
  return sampleShoppers(personas, mix, SHOPPERS_PER_CROWD, hashSeed(store.id, tag, i, mix.quick_trip, mix.stock_up));
}

// The first holdout crowd walking today's layout: shown while the search runs,
// and the same people walk both layouts in the results.
export function previewCrowd(store, personas, mix) {
  return simulate(store, baselineLayout(store), crowdFor(store, personas, mix, 'hold', 0), emptyStats(store), true).agents;
}

export function optimize(store, personas, mix, onProgress = () => {}) {
  const crowd = (tag, i) => crowdFor(store, personas, mix, tag, i);
  const train = Array.from({ length: CROWDS }, (_, i) => crowd('train', i));
  const hold = Array.from({ length: CROWDS }, (_, i) => crowd('hold', i));
  const base = baselineLayout(store);
  const baseTrain = evaluate(store, base, train);
  const baseRev = baseTrain.summary.revenuePer100;
  const reach = zoneReport(store, baseTrain.acc).map((z) => z.reach);

  // Endcaps nobody walks past are reported as dead zones, not restocked.
  const features = store.zones.filter((z) => z.kind === 'flex' && reach[z.idx] >= MIN_REACH).sort((a, b) => reach[b.idx] - reach[a.idx]);
  const movable = store.zones.filter((z) => z.kind === 'gondola' && MOVABLE_CATS.includes(z.cat)).map((z) => z.idx);
  const pairs = [];
  for (let i = 0; i < movable.length; i++) for (let j = i + 1; j < movable.length; j++) pairs.push([movable[i], movable[j]]);
  const rackWeights = store.queues.length ? RACK_WEIGHTS : [];

  const total = 1 + WEIGHTS.length + features.length * FLEX_CATS.length + pairs.length + rackWeights.length + 3;
  let done = 0, tried = 1;
  const tick = (phase, best) => onProgress({ phase, done: ++done, total, best });
  tick('baseline', baseRev);

  let best = base, bestRev = baseRev, bestW = WEIGHTS[0];
  for (const w of WEIGHTS) {
    const layout = candidateLayout(store, w, baseTrain.acc.zonePasses);
    const rev = evaluate(store, layout, train).summary.revenuePer100;
    tried++;
    if (rev > bestRev) { best = layout; bestRev = rev; bestW = w; }
    tick('candidates', bestRev);
  }

  const attempt = (layout) => {
    const rev = evaluate(store, layout, train).summary.revenuePer100;
    tried++;
    if (rev > bestRev * 1.002) { best = layout; bestRev = rev; }
  };
  for (const z of features) {
    for (const cat of FLEX_CATS) {
      const next = withFeature(store, best, z.idx, cat, bestW);
      if (!sameStock(next.stock[z.idx], best.stock[z.idx])) attempt(next);
      tick('refine', bestRev);
    }
  }
  for (const [a, b] of pairs) {
    if (best.cats[a] !== best.cats[b]) attempt(withSwap(best, a, b));
    tick('refine', bestRev);
  }
  for (const w of rackWeights) {
    attempt(withRack(store, best, w));
    tick('refine', bestRev);
  }

  // Only ask a store to move things that pay. Each group of changes must
  // still earn MIN_GAIN on a crowd the search never saw, or it is put back.
  const check = Array.from({ length: CROWDS * 2 }, (_, i) => crowd('check', i));
  let bestCheck = evaluate(store, best, check).summary.revenuePer100;
  const groups = [
    // Re-shelving aisles is a weekend of labour, so it must clear a higher bar.
    [store.zones.filter((z) => z.kind === 'gondola' || z.kind === 'cold' || z.kind === 'table').map((z) => z.idx), MIN_GAIN * 4],
    ...store.zones.filter((z) => z.kind === 'flex' || z.kind === 'queue').map((z) => [[z.idx], MIN_GAIN]),
  ];
  for (const [group, bar] of groups) {
    if (group.every((i) => best.theme[i] === base.theme[i] && sameStock(best.stock[i], base.stock[i]))) continue;
    const reverted = clone(best);
    for (const i of group) {
      reverted.cats[i] = base.cats[i];
      reverted.theme[i] = base.theme[i];
      reverted.stock[i] = base.stock[i].slice();
    }
    const rev = evaluate(store, reverted, check).summary.revenuePer100;
    if (rev >= bestCheck * (1 - bar)) { best = reverted; bestCheck = rev; }
  }
  tick('prune', bestRev);

  const baseHold = evaluate(store, base, hold, true);
  tick('verify', bestRev);
  const recHold = evaluate(store, best, hold, true);
  tick('verify', bestRev);

  const pack = (layout, ev) => ({
    layout,
    summary: ev.summary,
    zones: zoneReport(store, ev.acc),
    heat: heatmap(store, ev.acc),
    agents: ev.agents,
  });
  return {
    storeId: store.id,
    shoppers: CROWDS * SHOPPERS_PER_CROWD,
    layoutsTried: tried,
    baseline: pack(base, baseHold),
    recommended: pack(best, recHold),
    changes: describeChanges(store, base, best, hold),
  };
}
