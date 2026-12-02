// Generative-agent shopper swarm, ported from genagents/tick_loop.py and the
// purchase model in simulate.py so it runs on any blueprint in the browser.
// Each shopper follows an LLM-written plan: perceive nearby shelves, pick the
// most attractive target (list priority + impulse pull - distance), walk one
// A* step per tick, buy on arrival, and head to checkout when the list is
// 85% done or patience runs out.
import { ENTRANCE, CHECKOUT, EXIT } from './blueprints.js';
import { mulberry32, hashSeed } from './rng.js';
import { ARCHETYPE_KEYS } from './categories.js';

export const ARCH_PARAMS = {
  //           budget  util: [dest, impulse, margin, price penalty, threshold, items sampled]  browse = P(stop at a shelf while walking past)
  quick_trip: { budget: 18, util: [0.30, 0.95, 0.10, 0.40, 1.05, 2], browse: 0.12 },
  stock_up:   { budget: 60, util: [0.95, 0.25, 0.15, 0.20, 0.95, 3], browse: 0.2 },
  browser:    { budget: 30, util: [0.45, 0.85, 0.20, 0.25, 1.00, 3], browse: 0.4 },
};

const TICKS_PER_MINUTE = 30;
export const SECONDS_PER_TICK = 2;
const SECONDS_PER_ITEM = 8;
const ATTENTION_RADIUS = 8;
const RECENCY_DECAY = 0.995;
const IMPULSE_AFFINITY = 7;
const IMPULSE_RADIUS = 6;
const DISTANCE_WEIGHT = 0.05;
const DONE_AT = 0.85;
const AISLE_BROWSE_FACTOR = 0.35;
const QUEUE_REACH = 4;
const BONUS_IMPULSE = 0.35;
const BONUS_MARGIN = 0.25;

export function prepareStore(bp, products) {
  const { rows, cols, grid } = bp;
  const n = rows * cols;
  const pass = new Uint8Array(n);
  const entrances = [], checkouts = [], exits = [];
  for (let i = 0; i < n; i++) {
    const v = grid[i];
    pass[i] = v === 0 || v === ENTRANCE || v === CHECKOUT || v === EXIT ? 1 : 0;
    if (v === ENTRANCE) entrances.push(i);
    else if (v === CHECKOUT) checkouts.push(i);
    else if (v === EXIT) exits.push(i);
  }

  const zones = bp.zones.map((z, idx) => {
    const cells = [];
    let r0 = Infinity, c0 = Infinity, r1 = -Infinity, c1 = -Infinity;
    for (const [a, b, c, d] of z.boxes) {
      r0 = Math.min(r0, a); c0 = Math.min(c0, b); r1 = Math.max(r1, c); c1 = Math.max(c1, d);
      for (let r = a; r < c; r++) for (let col = b; col < d; col++) cells.push(r * cols + col);
    }
    const approach = new Set();
    for (const i of cells) {
      const r = Math.floor(i / cols), c = i % cols;
      if (r > 0 && pass[i - cols]) approach.add(i - cols);
      if (r < rows - 1 && pass[i + cols]) approach.add(i + cols);
      if (c > 0 && pass[i - 1]) approach.add(i - 1);
      if (c < cols - 1 && pass[i + 1]) approach.add(i + 1);
    }
    return { ...z, idx, cells, approach: [...approach], r0, c0, r1, c1, size: cells.length };
  });

  const distEnt = bfs(rows, cols, pass, entrances);
  const distChk = bfs(rows, cols, pass, checkouts);
  for (const z of zones) {
    z.dEnt = Math.min(...z.approach.map((i) => distEnt[i]));
    z.dChk = Math.min(...z.approach.map((i) => distChk[i]));
  }
  const maxEnt = Math.max(...zones.map((z) => z.dEnt)) || 1;
  const maxChk = Math.max(...zones.map((z) => z.dChk)) || 1;
  for (const z of zones) {
    z.proxEnt = 1 - z.dEnt / maxEnt;
    z.proxChk = 1 - z.dChk / maxChk;
    z.depth = 1 - z.proxEnt;
  }

  // Cells where a shopper walking by can see a shelf they did not come for.
  const adjacency = new Map();
  for (const z of zones) {
    if (z.kind === 'queue') continue;
    for (const i of z.approach) {
      const list = adjacency.get(i);
      if (list) list.push(z.idx);
      else adjacency.set(i, [z.idx]);
    }
  }

  const byCat = {};
  products.forEach((p, i) => (byCat[p.cat] ||= []).push(i));

  return {
    id: bp.id, rows, cols, grid, pass, zones, products, byCat,
    entrances, checkouts, exits: exits.length ? exits : entrances,
    queues: zones.filter((z) => z.kind === 'queue').map((z) => z.idx),
    adjacency,
    astar: makeAstar(rows, cols, pass),
  };
}

function bfs(rows, cols, pass, sources) {
  const n = rows * cols;
  const dist = new Int32Array(n).fill(1e9);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  for (const s of sources) { dist[s] = 0; queue[tail++] = s; }
  while (head < tail) {
    const i = queue[head++];
    const r = Math.floor(i / cols), c = i % cols;
    const d = dist[i] + 1;
    const visit = (j) => { if (pass[j] && dist[j] > d) { dist[j] = d; queue[tail++] = j; } };
    if (r > 0) visit(i - cols);
    if (r < rows - 1) visit(i + cols);
    if (c > 0) visit(i - 1);
    if (c < cols - 1) visit(i + 1);
  }
  return dist;
}

function makeAstar(rows, cols, pass) {
  const n = rows * cols;
  const g = new Int32Array(n);
  const came = new Int32Array(n);
  const seen = new Int32Array(n);
  const closed = new Int32Array(n);
  let gen = 0;
  let heapNode = new Int32Array(1024), heapKey = new Float64Array(1024), size = 0;
  const cache = new Map();

  const push = (node, key) => {
    if (size === heapNode.length) {
      const nn = new Int32Array(size * 2); nn.set(heapNode); heapNode = nn;
      const nk = new Float64Array(size * 2); nk.set(heapKey); heapKey = nk;
    }
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapKey[p] <= key) break;
      heapNode[i] = heapNode[p]; heapKey[i] = heapKey[p]; i = p;
    }
    heapNode[i] = node; heapKey[i] = key;
  };
  const pop = () => {
    const top = heapNode[0];
    const lastNode = heapNode[--size], lastKey = heapKey[size];
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= size) break;
      if (child + 1 < size && heapKey[child + 1] < heapKey[child]) child++;
      if (heapKey[child] >= lastKey) break;
      heapNode[i] = heapNode[child]; heapKey[i] = heapKey[child]; i = child;
    }
    heapNode[i] = lastNode; heapKey[i] = lastKey;
    return top;
  };

  return function astar(start, goal) {
    if (!pass[start] || !pass[goal]) return null;
    if (start === goal) return [start];
    const key = start * n + goal;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;

    gen++;
    size = 0;
    const gr = Math.floor(goal / cols), gc = goal % cols;
    const h = (i) => Math.abs(Math.floor(i / cols) - gr) + Math.abs((i % cols) - gc);
    g[start] = 0; seen[start] = gen; came[start] = -1;
    // Ties go to the deeper node so the search runs straight at the goal.
    push(start, h(start));
    let found = false;
    while (size) {
      const cur = pop();
      if (cur === goal) { found = true; break; }
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      const r = Math.floor(cur / cols), c = cur % cols;
      const ng = g[cur] + 1;
      const relax = (j) => {
        if (!pass[j] || closed[j] === gen) return;
        if (seen[j] !== gen || ng < g[j]) {
          seen[j] = gen; g[j] = ng; came[j] = cur;
          push(j, ng + h(j) - ng * 1e-6);
        }
      };
      if (r > 0) relax(cur - cols);
      if (r < rows - 1) relax(cur + cols);
      if (c > 0) relax(cur - 1);
      if (c < cols - 1) relax(cur + 1);
    }
    let path = null;
    if (found) {
      path = [];
      for (let cur = goal; cur !== -1; cur = came[cur]) path.push(cur);
      path.reverse();
    }
    if (cache.size > 300000) cache.clear();
    cache.set(key, path);
    return path;
  };
}

function manhattan(a, b, cols) {
  return Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
}

// Distance from a cell to the ring of floor around a zone's bounding box.
function zoneDist(pos, z, cols) {
  const r = Math.floor(pos / cols), c = pos % cols;
  const dr = r < z.r0 - 1 ? z.r0 - 1 - r : r > z.r1 ? r - z.r1 : 0;
  const dc = c < z.c0 - 1 ? z.c0 - 1 - c : c > z.c1 ? c - z.c1 : 0;
  return dr + dc;
}

export function sampleShoppers(personas, mix, count, seed, stagger = 5) {
  const rng = mulberry32(seed);
  const pools = { quick_trip: [], stock_up: [], browser: [] };
  for (const p of personas) pools[p.archetype].push(p);
  const total = ARCHETYPE_KEYS.reduce((s, k) => s + (mix[k] || 0), 0) || 1;
  const counts = ARCHETYPE_KEYS.map((k) => Math.floor(((mix[k] || 0) / total) * count));
  let left = count - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % 3, left--) counts[i]++;
  const archs = [];
  ARCHETYPE_KEYS.forEach((k, i) => { for (let j = 0; j < counts[i]; j++) archs.push(k); });
  for (let i = archs.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [archs[i], archs[j]] = [archs[j], archs[i]];
  }
  return archs.map((arch, i) => ({
    persona: rng.pick(pools[arch]),
    seed: hashSeed(seed, i),
    start: i * stagger + rng.int(stagger),
  }));
}

export function catZonesOf(store, layout) {
  const out = {};
  for (const z of store.zones) {
    if (z.kind === 'flex' || z.kind === 'queue') continue;
    const cat = layout.cats[z.idx];
    if (cat) (out[cat] ||= []).push(z.idx);
  }
  return out;
}

function runShopper(store, layout, catZones, shopper, acc, record) {
  const { zones, products, cols, astar } = store;
  const P = shopper.persona;
  const A = ARCH_PARAMS[P.archetype];
  const [wD, wI, wM, wP, threshold, nSample] = A.util;
  const rngMove = mulberry32(shopper.seed);
  const rngBuy = mulberry32(shopper.seed ^ 0x5bd1e995);

  const start = rngMove.pick(store.entrances);
  let pos = start;
  const path = [start];
  let tick = 0;
  const budgetTicks = P.minutes * TICKS_PER_MINUTE;
  const money = Math.max(5, rngBuy.gauss(A.budget, A.budget * 0.25));

  const need = new Map();   // category -> summed priority, for completion
  const pull = new Map();   // category -> highest item priority, for targeting
  let totalPri = 0;
  for (const it of P.list) {
    if (!catZones[it.cat]) continue;
    need.set(it.cat, (need.get(it.cat) || 0) + it.p);
    pull.set(it.cat, Math.max(pull.get(it.cat) || 0, it.p));
    totalPri += it.p;
  }
  const acquired = new Set();
  let gotPri = 0;
  const visited = new Set();
  const seen = new Map();
  const passed = new Set();
  const basket = new Set();
  let spend = 0, items = 0, planned = 0, impulse = 0;
  const buys = record ? [] : null;

  const buy = (pi, z, isPlanned) => {
    const price = products[pi].price;
    basket.add(pi);
    spend += price;
    items++;
    if (isPlanned) planned += price; else impulse += price;
    acc.zoneRev[z] += price;
    acc.zoneItems[z]++;
    if (buys) buys.push([path.length - 1, z, price]);
  };

  const encounter = (z) => {
    const stock = layout.stock[z];
    if (!stock.length) return;
    acc.zoneStops[z]++;
    const kind = zones[z].kind;
    for (const pi of rngBuy.sample(stock, nSample)) {
      const p = products[pi];
      const left = money - spend;
      if (basket.has(pi) || p.price > left) continue;
      const afford = Math.max(0, 1 - p.price / Math.max(left, 1e-3));
      let u = wD * p.dest + wI * p.imp + wM * p.margin - wP * (1 - afford) + rngBuy.gauss(0, 0.1);
      if (kind === 'queue') u += BONUS_IMPULSE * p.imp;
      else if (kind === 'flex') u += BONUS_MARGIN * p.margin;
      if (u > threshold) buy(pi, z, false);
    }
  };

  const plannedBuy = (z) => {
    const stock = layout.stock[z];
    if (!stock.length) return;
    let best = -1;
    for (const pi of rngBuy.sample(stock, 3)) {
      if (basket.has(pi) || products[pi].price > money - spend) continue;
      if (best < 0 || products[pi].dest > products[best].dest) best = pi;
    }
    if (best >= 0) buy(best, z, true);
  };

  const arrive = (z) => {
    visited.add(z);
    const theme = layout.theme[z];
    const kind = zones[z].kind;
    if (kind !== 'flex' && need.has(theme) && !acquired.has(theme)) {
      acquired.add(theme);
      gotPri += need.get(theme);
      plannedBuy(z);
    }
    encounter(z);
  };

  const pickTarget = () => {
    let best = -1, bestScore = -Infinity;
    for (const [cat, pri] of pull) {
      if (acquired.has(cat)) continue;
      let zi = -1, dmin = Infinity;
      for (const z of catZones[cat]) {
        if (visited.has(z)) continue;
        const d = zoneDist(pos, zones[z], cols);
        if (d < dmin) { dmin = d; zi = z; }
      }
      if (zi < 0) continue;
      const t = seen.get(zi);
      const rec = t === undefined ? 0 : RECENCY_DECAY ** (tick - t);
      const s = pri + (P.aff[cat] || 0) * rec - DISTANCE_WEIGHT * dmin;
      if (s > bestScore) { bestScore = s; best = zi; }
    }
    for (const [z, t] of seen) {
      if (visited.has(z)) continue;
      const theme = layout.theme[z];
      if (!theme || (zones[z].kind !== 'flex' && need.has(theme))) continue;
      const aff = P.aff[theme] || 0;
      if (aff < IMPULSE_AFFINITY) continue;
      const d = zoneDist(pos, zones[z], cols);
      if (d > IMPULSE_RADIUS) continue;
      const s = aff * RECENCY_DECAY ** (tick - t) - DISTANCE_WEIGHT * d;
      if (s > bestScore) { bestScore = s; best = z; }
    }
    return best;
  };

  const legTo = (z) => {
    const cells = zones[z].approach;
    let choices;
    if (cells.length <= 3) choices = cells;
    else {
      const scored = cells.map((c) => [manhattan(pos, c, cols), c]).sort((a, b) => a[0] - b[0]);
      choices = scored.slice(0, 3).map((x) => x[1]);
    }
    return astar(pos, rngMove.pick(choices));
  };

  let target = -1, leg = null, legIdx = 0;
  while (tick < budgetTicks) {
    if (totalPri > 0 && gotPri / totalPri >= DONE_AT) break;

    for (const z of zones) {
      if (z.kind === 'queue' || visited.has(z.idx)) continue;
      if (zoneDist(pos, z, cols) <= ATTENTION_RADIUS) seen.set(z.idx, tick);
    }

    if (target < 0 || legIdx >= leg.length - 1) {
      if (target >= 0) arrive(target);
      target = pickTarget();
      if (target < 0) break;
      leg = legTo(target);
      legIdx = 0;
      if (!leg) { visited.add(target); target = -1; continue; }
      if (leg.length <= 1) continue;
    }

    pos = leg[++legIdx];
    path.push(pos);
    tick++;

    const near = store.adjacency.get(pos);
    if (near) {
      for (const z of near) {
        if (z === target || passed.has(z) || visited.has(z)) continue;
        passed.add(z);
        acc.zonePasses[z]++;
        const p = zones[z].kind === 'flex' ? A.browse : A.browse * AISLE_BROWSE_FACTOR;
        if (rngBuy() < p) encounter(z);
      }
    }
  }

  let till = store.checkouts[0], best = Infinity;
  for (const c of store.checkouts) {
    const d = manhattan(pos, c, cols);
    if (d < best) { best = d; till = c; }
  }
  const toTill = astar(pos, till);
  if (toTill) for (let i = 1; i < toTill.length; i++) path.push(toTill[i]);
  let rack = -1, rackDist = Infinity;
  for (const q of store.queues) {
    const d = zoneDist(till, zones[q], cols);
    if (d < rackDist) { rackDist = d; rack = q; }
  }
  if (rack >= 0 && rackDist <= QUEUE_REACH) {
    acc.zonePasses[rack]++;
    encounter(rack);
  }
  const checkoutAt = path.length - 1;

  let door = store.exits[0];
  best = Infinity;
  for (const e of store.exits) {
    const d = manhattan(till, e, cols);
    if (d < best) { best = d; door = e; }
  }
  const out = astar(till, door);
  if (out) for (let i = 1; i < out.length; i++) path.push(out[i]);

  for (let i = 0; i <= checkoutAt; i++) acc.traffic[path[i]]++;

  return {
    archetype: P.archetype,
    spend, items, planned, impulse,
    dwell: checkoutAt * SECONDS_PER_TICK + items * SECONDS_PER_ITEM,
    agent: record ? {
      name: P.name, intent: P.intent, archetype: P.archetype,
      start: shopper.start, path, checkoutAt, buys, spend,
    } : null,
  };
}

export function emptyStats(store) {
  const z = store.zones.length;
  return {
    shoppers: 0, revenue: 0, items: 0, converted: 0, planned: 0, impulse: 0, dwell: 0,
    byArch: Object.fromEntries(ARCHETYPE_KEYS.map((k) => [k, { shoppers: 0, revenue: 0, items: 0 }])),
    zoneRev: new Float64Array(z), zoneItems: new Int32Array(z),
    zoneStops: new Int32Array(z), zonePasses: new Int32Array(z),
    traffic: new Float32Array(store.rows * store.cols),
  };
}

export function simulate(store, layout, shoppers, acc = emptyStats(store), record = false) {
  const catZones = catZonesOf(store, layout);
  const agents = record ? [] : null;
  for (const s of shoppers) {
    const r = runShopper(store, layout, catZones, s, acc, record);
    acc.shoppers++;
    acc.revenue += r.spend;
    acc.items += r.items;
    acc.planned += r.planned;
    acc.impulse += r.impulse;
    acc.dwell += r.dwell;
    if (r.items) acc.converted++;
    const a = acc.byArch[r.archetype];
    a.shoppers++; a.revenue += r.spend; a.items += r.items;
    if (agents) agents.push(r.agent);
  }
  return { acc, agents };
}

export function summarize(acc) {
  const n = acc.shoppers || 1;
  return {
    shoppers: acc.shoppers,
    revenuePer100: (acc.revenue / n) * 100,
    basket: acc.converted ? acc.revenue / acc.converted : 0,
    itemsPerTrip: acc.items / n,
    conversion: acc.converted / n,
    impulseShare: acc.revenue ? acc.impulse / acc.revenue : 0,
    dwellMin: acc.dwell / n / 60,
    byArch: Object.fromEntries(Object.entries(acc.byArch).map(([k, v]) => [k, {
      shoppers: v.shoppers,
      spend: v.shoppers ? v.revenue / v.shoppers : 0,
      items: v.shoppers ? v.items / v.shoppers : 0,
    }])),
  };
}
