# superstore — web app

Pick a store blueprint and a shopper mix. A crowd of generative shoppers walks
the store, the optimizer tests alternative layouts on that same crowd, and the
page shows what to change and what it is worth.

Everything runs in the browser: no backend, no API key.

## Run

```bash
cd superstore-ui/app
npm install
npm run dev        # http://localhost:5173
```

## How it works

- **Shoppers.** `src/data/personas.json` holds the 50 shopper plans written by
  Claude (`genagents/plan_generator.py`): persona, shopping list, impulse
  weaknesses, patience. List items are mapped to product categories so the
  same people can walk any blueprint.
- **Swarm.** `src/sim/engine.js` is a port of `genagents/tick_loop.py` plus the
  purchase model in `simulate.py`. Each tick a shopper perceives nearby
  shelves, picks the best target (list priority + impulse pull − distance),
  walks one A* step, and buys on arrival or while walking past a display.
- **Optimizer.** `src/sim/optimizer.js` starts from today's layout (endcaps and
  the checkout rack carry best-sellers), builds candidate layouts, then tries
  every category on every endcap shoppers actually pass, every aisle swap and
  every checkout-rack strategy. Each change must still pay on a crowd the search
  never saw, and the reported numbers come from a third, fresh crowd.
- **Worker.** The search runs in `src/sim/worker.js`, so the 3D view
  (`src/scene/StoreScene.js`, three.js) stays smooth.

## Blueprints

`src/sim/blueprints.js` defines five stores on a 2 ft grid: Trader Joe's Union
Square (from `trader_joes_union_square.json`), a corner bodega, a station
express, a market hall and a family supermarket. Add one by describing its
shelves with `Plan.zone(label, kind, category, ...boxes)`.

## Regenerating data

After editing `products.json`, the grid, or the cached plans:

```bash
python3 superstore-ui/export_assets.py
```
