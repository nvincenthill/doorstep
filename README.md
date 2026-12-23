# Doorstep — SF Bay Area

**Pick the places you want near home from 19 types, such as a grocery store, a gym, a coffee shop and a park. Set a walk distance, and a stricter or looser one for any single place. The map shows every part of the Bay Area where all of them are within reach.**

Live app: https://nvincenthill.github.io/doorstep/

## Why this idea
When you look for a place to live, the question is rarely "is this a good neighborhood?" It is "can I walk to the things that I use every week?" Listing sites show one address at a time, and walk scores give one opaque number. This app turns the question around. You state your needs one time, and the map shows all the areas that meet them.

Overture Maps is a good fit for this. Its `places` theme has consistent categories and confidence scores across nine counties. Its `buildings` theme tells us where people can live.

## How to use it
1. "Amenities" lists the selected places (grocery, park, gym and coffee by default). Click "Add" to choose from 19 amenities in four groups. Click × on a row to remove it.
2. Move the "Walk up to" slider (200–1500 m). The panel shows the walk time.
3. To give one place its own distance, click its row and move the slider in the row, for example coffee within 250 m and the rest within 800 m. "Use default" removes it.
4. Open "Places to avoid" and select the places you want to avoid. Set the minimum distance (200 m to 5 km). The map removes the hexagons that are too close. If you avoid schools, the app removes both school types from "Amenities".
5. Click "Share" at the bottom of the panel, or copy the page URL, to share the search. It holds the places, their distances and the places to avoid, but not the work address.
6. Open "Commute" and type a work address. Choose walk, drive or transit, and set the longest commute (10 to 90 min). The map removes the hexagons with a longer commute.
7. Green hexagons match all your filters. Blue hexagons match some of them. Click "Show results" for the area, address estimate and map key. Click "Hide results" to close the summary.
8. Click a hexagon to see the walk distance to each type, with the name of the nearest place. With a work address, the details also show the commute and its parts, for example a walk, a wait, a BART ride and a walk.
9. Zoom in to street level (zoom 15). Each address is a dot in the same colors. Click a dot for the walk distances of that address.
10. Or type an address in "Find an address". The map flies to it and selects it. If the number does not exist, the app shows the nearest number on that street.
11. Click "View this address", "For rent" or "For sale" to open Zillow in a new tab. The rent and sale links use a rectangle around the hexagon, so the area is a little larger than the hexagon.

## How it works
```
Overture S3 (GeoParquet) ──DuckDB──► scripts/extract_places.py ──► web/public/data/places.json       (30k places)
   segments + addresses ─DuckDB──► scripts/build_hexes.py    ──► web/public/data/hexes.bin.gz     (382k 66 m hexes)
                                                               ──► web/public/data/addresses/       (3.2M addresses, 798 chunks)
                                                               ──► web/public/data/hexes-r9.bin.gz  (92k 175 m hexes)
                         ──DuckDB──► scripts/build_avoid.py    ──► web/public/data/avoid*.bin.gz    (distances to places to avoid)
   segments + 8 GTFS feeds ─────► scripts/build_commute.py  ──► web/public/data/commute*        (street graph + average transit)
                                                                         │
                                       static site (Vite + MapLibre) ◄───┘
```
- **Precompute, then compare.** For each H3 hexagon that contains at least one building, the pipeline stores the walk distance to the nearest place of each amenity type. In the browser, a filter is only `distance <= radius` for each selected type.
- **Walk distance on the street network.** The pipeline builds a graph from the 1.2M walkable Overture road segments (all classes except motorways, and no segments that deny foot access), with a node every 25 m. For each amenity type, one Dijkstra run from all its places at the same time gives the walk distance to every node, up to 1500 m. This takes about 2 minutes for the whole Bay Area.
- **Each address counts.** The pipeline groups the Overture addresses by number, street and city (the units of a building become one address), which gives 3.2M addresses. It snaps each one to the street and gets its walk distance. The value of a hexagon is the median of its addresses: at least half of the addresses in the hexagon are at that distance or nearer. A hexagon with no addresses uses its center.
- **Addresses load by area.** Each address is 23 bytes: a 16-bit position in its H3 resolution-6 cell (about 0.1 m) and one byte for each amenity. The names are in a JSON file next to each chunk. From zoom 14.5 the app loads only the chunks in view (the largest, central SF, is 1.4 MB gzip) and keeps the last 12. The 0.8 MB street index for the search loads only when you click the search box. An address takes its avoid distances from its 66 m hexagon.
- **Two grids.** The main grid is H3 resolution 10 (edge of about 66 m, 382k hexagons). When you zoom out, the map draws resolution 9 (about 175 m, 92k hexagons). At that zoom a 66 m hexagon is only a few pixels wide, and 382k polygons would need about 950 MB of browser memory. From zoom 13, the map draws 66 m hexagons for the visible area only. The summary always uses the 66 m data.
- **Compact data.** Each hexagon is 27 bytes: an 8-byte H3 id and one byte for each of the 19 amenities, in 10 m steps. The file is gzipped by the pipeline, because GitHub Pages does not compress binary files. The amenity data is 3.7 MB gzip in total, and the avoid data adds 2.2 MB. The place names (1.6 MB, mostly 54k restaurants) are only for the details, so they load after the map shows.
- **An own distance is one more comparison.** Each selected place compares its byte with its own limit, in the summary loop and in the map style expression, so the cost does not change.
- **Distance to the edge, not to a point.** A large airport is not a point. For the places to avoid, the pipeline measures to the edge of the shape in the Overture `base` and `transportation` themes. Schools and bars are points. The browser does not have the shapes, so each hexagon also stores the name of the nearest site.
- **The commute needs no server.** The first work address loads a street graph (422k nodes) and the average transit network of eight agencies (18k line stops), 4.4 MB gzip in total. A web worker runs one shortest-path search from work backward, which gives the time from every hexagon. A new address or mode takes less than one second, and the commute slider is only a color update.
- **Average transit, not a trip plan.** Each line stop has an average wait (half of the time between vehicles from 7:00 to 9:00, at most 15 min) and an average ride to the next stop. The browser needs no timetable.
- **The GPU does the coloring.** The fill color is one MapLibre `match` expression over the hex properties. A change to a toggle or to the slider is one `setPaintProperty` call.
- **No backend and no keys.** The basemap is OpenFreeMap. The site runs on GitHub Pages for free.

## Key trade-offs and cuts
- **Walk distance has gaps.** A walk is only as good as the road data. A missing footpath makes a place look farther than it is. A large park is one point, so the walk ends at that point, not at the nearest gate. On average, a walk is about 1.5 times the straight-line distance, so about half as many hexagons are within 500 m as with a straight line.
- **The panel names the nearest place in a straight line.** The walk distance of a hexagon is a median over its addresses, so no single place owns it. The name is the nearest place in a straight line, and it is usually the same place.
- **Places to avoid use a straight line.** Noise and smell from a freeway or an airport do not follow the streets.
- **The category mapping is a judgment call.** It is in `scripts/amenities.py`, and it has tests. Two findings from the real data:
  - Trader Joe's and Whole Foods are mostly tagged `specialty_foods_store`. Because of this, grocery stores also use a brand allowlist inside the food store category.
  - "Doctor or urgent care" uses primary care, urgent care, emergency care, hospitals and children's clinics. It leaves out 5,740 `doctors_office` places, because most of them are specialists. Middle schools count as elementary schools, because many Bay Area schools teach kindergarten to grade 8.
  - Overture tags freight railroads and rail yards as `train_station`, so the pipeline removes them by name. Overture has no bus stops, so "transit" means rail stations only (BART, Caltrain, Muni Metro, VTA, ACE, Capitol Corridor).
  - Overture has no place for some BART stations (for example Rockridge and Fruitvale), and it has BART stations that do not exist. The 132 entrances of the 50 BART stations come from the BART schedule file, and the pipeline drops the Overture places that claim to be BART (`scripts/bart.py`). The other agencies still use Overture, so some of their stations are missing.
- **What counts as a place to avoid is also a judgment call.** It is in `scripts/avoid.py`. Most mapped power plants are solar panels, so solar, battery, wind and hydro plants do not count. Freeway ramps, tunnels, heliports and former landfills do not count. Homeless shelters and similar services are not an option, because that filter targets a group of people.
- **Commute times are averages.** Transit is within 14 % of a trip planner (median of eight trips, range 1 to 40 %). A line with few vehicles has the largest error. Drive times are within 3 minutes of OSRM for six trips, but both have no traffic, so a rush-hour drive takes longer. The walk uses streets for cars only, so it misses footpaths.
- **Transit schedules expire.** The feeds are from December 2026. Run `build_commute.py` again after a large service change.
- **The work address stays in the browser.** It is not in the URL or in storage.
- **Distance is not noise.** The app does not know flight paths, wind or sound walls.
- **Data quality filter:** the pipeline drops places with confidence below 0.5 and places that are permanently closed. Some noise remains (a few places are in the wrong category).
- **"Where can I live" means "where there are buildings".** Hexagons with no buildings (water, open space) are removed. The data has no rent, no zoning and no info about which buildings are homes.
- **The address total is an estimate.** It adds the addresses of each hexagon whose median passes, so a hexagon at the edge of the radius counts all or none of its addresses.
- **The address data is large for a repo.** The chunks are 44 MB gzip in 1,600 files. It is fine for GitHub Pages, but a real product would put them in object storage.
- **The data grows with each amenity.** 19 amenities made the hex file 75 % larger and the address chunks 50 % larger. More types would need files for each amenity, so that the app loads only the selected ones.
- **Cut for time:** park polygons (a large park is one point today), a list of the best neighborhoods, and files for each amenity.

## Run it locally
Requirements: Python 3.12, Node 24, pnpm.

```bash
# Data (optional: the generated files are committed). build_hexes.py takes about
# 2.5 min and 6 GB of memory, because it builds the walk graph for the whole area.
python3.12 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
cd scripts
../.venv/bin/python extract_places.py
../.venv/bin/python build_hexes.py
../.venv/bin/python build_avoid.py   # reads the output of the two scripts before it
../.venv/bin/python build_commute.py # reads the hexagons, and keeps the schedule files in build/gtfs
../.venv/bin/pytest -q
cd ..

# App
cd web
pnpm install
pnpm dev          # http://localhost:5173
pnpm test && pnpm lint && pnpm typecheck
```

The Overture release is pinned in `scripts/overture.py` (`2026-12-16.0`), so two runs give the same data.

## Transit data
The schedules come from BART, SFMTA (Muni), AC Transit, VTA, Caltrain, SamTrans, Golden Gate Transit and San Francisco Bay Ferry. The AC Transit and SamTrans files come from the Mobility Database. The repo has only averages that the pipeline makes from the schedules, not the schedule files. The agencies do not endorse this app and do not guarantee the data.

## Deploy
The workflow `.github/workflows/deploy.yml` lints, tests, builds and deploys `web/dist` to GitHub Pages on each push to `main`. In the repo settings, set **Pages → Source** to **GitHub Actions**.

## Repo layout
- `scripts/` — the data pipeline (Python, DuckDB, h3, SciPy) and its tests
- `web/` — the static app (TypeScript, Vite, MapLibre GL, h3-js) and its tests
- `docs/` — the plan, the decision log and the session recap
