# RetailSim Output Schema

The simulation pipeline produces two static JSON files that the frontend reads:

- `baseline.json` — reconstructed Trader Joe's Union Square layout
- `recommendation.json` — the layout the placement algorithm picked as best

Both conform to `recommendation.schema.json`. See `recommendation.example.json` for a minimal valid sample.

## Cell encoding

Floor plan cells are integers:

| Value | Meaning   |
| ----- | --------- |
| 0     | WALKABLE  |
| 1     | SHELF     |
| 2     | ENTRANCE  |
| 3     | CHECKOUT  |
| 4     | BLOCKED   |

Grid is `[height=50][width=100]`, indexed `cells[y][x]`. Each cell is 2 sq ft.

## Heatmaps

Three 2D arrays of floats, same dimensions as the floor plan. Frontend normalizes per-heatmap before rendering.

- `traffic` — count of agents that visited the cell
- `dwell` — total seconds spent in the cell across all agents
- `revenue` — dollars attributed to the cell (revenue from items purchased while standing here)

## Trajectories

`sample_trajectories` is a small handful (5–10) of agent traces for the "Trace One Agent" feature. Don't dump all 500.

## Schema is the contract

Frontend will mock against `recommendation.example.json` from hour 1. Don't change field names without telling everyone.
