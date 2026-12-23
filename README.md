# Livable Radius — SF Bay Area

**Pick the places you want near home, such as a grocery store, a gym, a coffee shop and a park. Set a walk radius. The map shows every part of the Bay Area where all of them are within reach.**

Live app: _add the GitHub Pages URL after the first deploy_

## Why this idea
When you look for a place to live, the question is rarely "is this a good neighborhood?" It is "can I walk to the things that I use every week?" Listing sites show one address at a time, and walk scores give one opaque number. This app turns the question around. You state your needs one time, and the map shows all the areas that meet them.

Overture Maps is a good fit for this. Its `places` theme has consistent categories and confidence scores across nine counties. Its `buildings` theme tells us where people can live.

## How to use it
1. Select amenities in "I want to live near" (grocery, gym, coffee and park are selected by default).
2. Move the radius slider (200–1500 m). The panel shows the walk time.
3. Dark blue hexagons have everything. Light blue hexagons have some of it. The summary gives the total area that matches.
4. Click a hexagon to see the nearest place of each type, with its name, distance and walk time.

## How it works
```
Overture S3 (GeoParquet) ──DuckDB──► scripts/extract_places.py ──► web/public/data/places.json  (30k places)
                         ──DuckDB──► scripts/build_hexes.py    ──► web/public/data/hexes.json   (92k hexes)
                                                                         │
                                       static site (Vite + MapLibre) ◄───┘
```
- **Precompute, then compare.** For each H3 resolution-9 hexagon (about 175 m) that contains at least one building, the pipeline stores the distance to the nearest place of each amenity type. In the browser, a filter is only `distance <= radius` for each selected type.
- **The GPU does the scoring.** The fill color is one MapLibre `match` expression over the hex properties. A change to a toggle or to the slider is one `setPaintProperty` call. It takes about 13 ms, with no loop over 92k features in JavaScript.
- **No backend and no keys.** The data is 1.4 MB gzip in total. The basemap is OpenFreeMap. The site runs on GitHub Pages for free.

## Key trade-offs and cuts
- **Straight-line distance, not walk distance.** 500 m across a freeway or a hill is not 500 m on foot. Walk distance on the Overture road network is the obvious next step, but it changes the pipeline from a KD-tree query to a graph search for each hex.
- **Hex center, not each address.** Distances are measured from the center of the hexagon, so the error is up to about 175 m. Results for each address would be more precise, but the data would be many times larger.
- **The category mapping is a judgment call.** It is in `scripts/amenities.py`, and it has tests. Two findings from the real data:
  - Trader Joe's and Whole Foods are mostly tagged `specialty_foods_store`. Because of this, grocery stores also use a brand allowlist inside the food store category.
  - Overture tags freight railroads and rail yards as `train_station`, so the pipeline removes them by name. Overture has no bus stops, so "transit" means rail stations only (BART, Caltrain, Muni Metro, VTA, ACE, Capitol Corridor).
- **Data quality filter:** the pipeline drops places with confidence below 0.5 and places that are permanently closed. Some noise remains (a few places are in the wrong category).
- **"Where can I live" means "where there are buildings".** Hexagons with no buildings (water, open space) are removed. The data has no rent, no zoning and no info about which buildings are homes.
- **Cut for time:** address search, park polygons (a large park is one point today), a list of the best neighborhoods, and shareable URLs.

## Run it locally
Requirements: Python 3.12, Node 24, pnpm.

```bash
# Data (optional: the generated files are committed). This takes about 20 s.
python3.12 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
cd scripts
../.venv/bin/python extract_places.py
../.venv/bin/python build_hexes.py
../.venv/bin/pytest -q
cd ..

# App
cd web
pnpm install
pnpm dev          # http://localhost:5173
pnpm test && pnpm lint && pnpm typecheck
```

The Overture release is pinned in `scripts/overture.py` (`2026-12-16.0`), so two runs give the same data.

## Deploy
The workflow `.github/workflows/deploy.yml` lints, tests, builds and deploys `web/dist` to GitHub Pages on each push to `main`. In the repo settings, set **Pages → Source** to **GitHub Actions**.

## Repo layout
- `scripts/` — the data pipeline (Python, DuckDB, h3, SciPy) and its tests
- `web/` — the static app (TypeScript, Vite, MapLibre GL, h3-js) and its tests
- `docs/` — the plan, the decision log and the session recap
