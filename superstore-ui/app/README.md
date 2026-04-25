# mili — Vite app

React + Vite port of the single-file `superstore-ui/mili-hifi.html` prototype,
wired to the live shopper sim.

## One-time data bake

The Inputs screen (profile + product catalog) and the Sim screen
(shelf overlay) are populated from a single precomputed file:
`public/tj_layout.json`. Regenerate it whenever `public/baseline.json` or
`products.json` (project root) change:

```bash
python3 superstore-ui/build_tj_assets.py
```

This writes `superstore-ui/app/public/tj_layout.json` containing:
- `profile`: the default Trader Joe's narrative
- `shelves`: shelf bounding boxes in the UI's 100×65 viewBox
- `products`: full SKU list with name/category/price/margin
- `archetype_mix`: shopper-archetype mix used by `live_sim.py`

## Run

Three processes — UI, bridge, sim:

```bash
# 1. UI (terminal 1)
cd superstore-ui/app
npm install
npm run dev                                            # http://localhost:5173

# 2. Sim feed bridge (terminal 2)
python3 superstore-ui/sim_bridge.py                    # http://127.0.0.1:8765

# 3. Live simulation writing snapshots (terminal 3)
python3 -m genagents.snapshot --out superstore-ui/live_state.json \
                              --n 50 --fps 15 --speed 4
```

Vite proxies `/api/*` to the bridge, so the UI just calls `/api/sim_state`.
If the snapshot file is missing, the bridge falls back to a synthetic
30-agent stub so the UI still renders.

## How it's wired

- `python3 -m genagents.snapshot --out PATH` precomputes LLM-planned
  shopper paths via `genagents` (cached in `agent_plans_cache.json`) and
  walks a frame counter forward, writing the agent state to `PATH` every
  frame (atomic replace). Coords are normalized to the UI floor viewBox
  (100 × 65).
- `superstore-ui/sim_bridge.py` reads that file on each `GET /api/sim_state`
  and returns it (with `source: "live"` or `source: "stub"`).
- `src/useSimFeed.js` polls `/api/sim_state` every 250 ms while the
  simulation step is active.
- `src/App.jsx` prefers `feed.agents` over the synthetic `makeAgents`
  output when the feed has data.

## Files

- `src/App.jsx` — main app (was `mili-hifi.jsx`)
- `src/TweaksPanel.jsx` — tweaks-panel components (was `tweaks-panel.jsx`)
- `src/data.js` — shelves, colors, default profile (was `mili-data.jsx`)
- `src/useSimFeed.js` — polling hook for the sim bridge
- `src/index.css` — extracted styles from `mili-hifi.html`
- `public/mili-products.json` — product catalog (loaded by `data.js`)
