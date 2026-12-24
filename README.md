# Doorstep — SF Bay Area

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![Deploy](https://github.com/nvincenthill/doorstep/actions/workflows/deploy.yml/badge.svg)](https://github.com/nvincenthill/doorstep/actions/workflows/deploy.yml)

**Find where you can live in the SF Bay Area with your everyday places within a walk.** Pick the places that you want near home from 19 types, such as a grocery store, a gym, a coffee shop and a park. Set how far you will walk, for all of them or for each one. The map shows every part of the Bay Area that matches, down to the street address.

**Live app:** https://nvincenthill.github.io/doorstep/

![Doorstep shows the matching areas of the Bay Area in green, with the filters in a panel on the left](docs/screenshot.png)

## Features
- **19 amenity types** in four groups: daily needs, health and family, outdoors and fitness, and going out.
- **Real walk distances** on the Overture street network, not straight lines.
- **A walk limit for each amenity**, for example coffee within 250 m and the rest within 800 m.
- **Places to avoid**, such as freeways, airports and industrial areas, with a minimum distance.
- **A commute limit** by walk, drive, transit, or car + train (park and ride at BART or Caltrain) to a work address, calculated in the browser.
- **Results for each address** at street level, and an address search for 3.2 million addresses.
- **Shareable searches**: the page URL holds the filters.
- **Links to homes for rent and for sale** on Zillow for a hexagon or an address.
- **No server, no account and no keys.** The site is static and costs nothing to run.

## How to use it
1. "Amenities" lists the selected places (grocery, park, gym and coffee by default). Click "Add" to choose from 19 amenities in four groups. Click × on a row to remove it.
2. Move the "Walk up to" slider (200–1500 m). The panel shows the walk time.
3. To give one place its own distance, click its row and move the slider in the row. "Use default" removes it.
4. Open "Places to avoid" and select the places that you want to avoid. Set the minimum distance (200 m to 5 km). The map removes the hexagons that are too close. If you avoid schools, the app removes both school types from "Amenities".
5. Open "Commute" and type a work address. Choose walk, drive, transit, or car + train, and set the longest commute (10 to 90 min). The map removes the hexagons with a longer commute.
6. Green hexagons match all your filters. Blue hexagons match some of them. Click "Show results" for the matching area, an address estimate and the map key.
7. Click a hexagon to see the walk distance to each type, with the name of the nearest place. With a work address, the details also show the commute and its parts, for example a walk, a wait, a BART ride and a walk.
8. Zoom in to street level (zoom 15). Each address is a dot in the same colors. Click a dot for the walk distances of that address. Or type an address in "Find an address".
9. Click "View this address", "For rent" or "For sale" to open Zillow in a new tab.
10. Click "Share" to send the search to a person. The link holds the places, their distances and the places to avoid, but not the work address.

## The four questions

### Product sense — would someone use it?
**The user** is a person who chooses where to rent or buy in the Bay Area and wants a walkable daily life. Examples are a household with one car or no car, a person who moves to the area and does not know it, and a family that wants a school and a park near home.

**The job** is to make a short list of neighborhoods before the search for a home starts. Today that takes many tabs:
- Listing sites show one home at a time, and they cannot filter by "a grocery store within a 10-minute walk".
- Walk scores give one number for each address, with weights that the user cannot change.
- A map app finds one place at a time, around one address at a time.

Doorstep turns the question around. You state your needs one time, and the map shows all the areas that meet them. The steps after that are in the app too: the Zillow links open the homes in an area, and the Share link sends the search to a partner.

**What makes it worth a visit:**
- It answers a question that people already ask in words ("near a park and a coffee shop, not near the freeway").
- It is specific to each person: the 19 types, a limit for each type, places to avoid and a commute.
- It is honest about the result. Each number is a walk on streets, and the details show the nearest place by name.

**What is not proven:** no one outside the project has used it yet. The next step is to watch five people who look for a rental use it, and to measure if it changes their short list. The app also has no prices, no rent data and no zoning, and it covers only the Bay Area.

### UX and craft — would they know how to use it?
- **The first screen shows a result.** The four most common amenities at 500 m are selected, so the map is colored before the user does anything. There is no empty state to explain.
- **One rule is one control.** Each amenity is a row with its distance. A click on the row opens its own slider. The map updates on each slider step.
- **Less on the screen until it is needed.** "Places to avoid", "Commute" and the results fold away, and each title shows its state, for example "1 selected · 1.0 km". The notes are in an info sheet.
- **Each number has a unit and a meaning.** Distances show a walk time ("~6 min"). The map key gives the count of hexagons for each color. A detail row says "None within a 1.5 km walk" when there is no place.
- **Mistakes have a way out.** An address search with a wrong number shows the nearest number on that street. A shared link with a bad value keeps its good parts.
- **It works on a phone.** On a narrow screen the panel is a bottom sheet, and the "Add" sheet fills the screen. The layout was checked at 320 px.
- **Accessibility:** native dialogs keep the focus inside and close on Escape, the keyboard focus stays in place when rows change, and the results are in an `aria-live` region. There is a light theme and a dark theme.

### Engineering quality — when used, does it work?
- **Tests:** 241 web tests (Vitest) and 108 pipeline tests (pytest). Each push to `main` runs the lint, the tests and the build before it deploys, so a failed check stops the deploy.
- **Tests on the real data, not only on fixtures:**
  - The generated files are decoded in the tests, and known places are checked. For example, 3246 21st St in San Francisco has a grocery store within 600 m, and Palo Alto University Ave is a 500 to 900 m walk from Caltrain.
  - A test checks that a hexagon at the edge of the limit uses the walk distance, not the straight line.
  - Transit times are within 14 % of a trip planner (median of eight trips). Drive times are within 3 minutes of OSRM for six trips.
- **Strict types:** TypeScript with no `any` and no `as` casts. Outside data (JSON and binary files) is checked when it loads. The app also checks that the data files and the app agree on the amenity order, and it shows an error if they do not.
- **Speed:** on the live site the map is ready in about 4 s. In headless Chromium, a slider frame takes 36 to 44 ms, and this includes a count over 382k hexagons. A commute search takes 5 to 100 ms after the data loads.
- **A known weak point:** the first load downloads about 9 MB. The place names load after the map shows, but the hex data is still 3.7 MB. Files for each amenity are the next step.
- **Repeatable data:** the Overture release is pinned (`2026-12-16.0`), so two runs give the same files.

### Judgment
These are the decisions that shaped the app, and the reason for each one:
- **Precompute, then compare.** All hard work is in the data pipeline. In the browser a filter is only `distance <= limit`. This gives a free static site that answers each change at once.
- **Walk distance, after a first version with straight lines.** A straight line made areas across a freeway or a hill look near. The pipeline now builds a walk graph from 1.2 million road segments. The value of a hexagon is the median walk of its addresses, so one far corner does not decide it.
- **Places to avoid stay as straight lines.** Noise and smell from a freeway or an airport do not follow the streets.
- **Fix the data where it is wrong, and say where it is still wrong.** Overture tags freight rail yards as train stations, tags Trader Joe's as a specialty store, and has no place for some BART stations. The pipeline corrects each of these with tests. The README lists what is still not correct.
- **No filter that targets a group of people.** "Places to avoid" has no option for homeless shelters or similar services.
- **Privacy:** the work address stays in the browser. It is not in the URL, in storage or in a request to a server.
- **What was cut, and why:**
  - Park shapes: a large park is one point today.
  - A ranked list of the best neighborhoods.
  - Files for each amenity.
  - Accounts and saved searches: the URL already shares a search.

  Each one is less important than a correct walk distance.
- **How AI was used.** Claude Code and Cursor wrote most of the code. Each feature started as a written plan in `plans/` with its open questions, and a person answered them. Each step was tested, checked in a browser and committed on its own. `docs/log.md` records each decision and its reason. When the data showed a problem (for example, the missing BART stations), the fix came from the data, not from a guess.

## How it works
```
Overture S3 (GeoParquet) ──DuckDB──► scripts/extract_places.py ──► web/public/data/places.json       (107k places)
   segments + addresses ─DuckDB──► scripts/build_hexes.py    ──► web/public/data/hexes.bin.gz     (382k 66 m hexes)
                                                               ──► web/public/data/addresses/       (3.2M addresses, 798 chunks)
                                                               ──► web/public/data/hexes-r9.bin.gz  (92k 175 m hexes)
                         ──DuckDB──► scripts/build_avoid.py    ──► web/public/data/avoid*.bin.gz    (distances to places to avoid)
   segments + 8 GTFS feeds ─────► scripts/build_commute.py  ──► web/public/data/commute*        (street graph + average transit)
                                                                         │
                                       static site (Vite + MapLibre) ◄───┘
```
- **Walk distance on the street network.** The pipeline builds a graph from the 1.2M walkable Overture road segments (all classes except motorways, and no segments that deny foot access), with a node every 25 m. For each amenity type, one Dijkstra run from all its places at the same time gives the walk distance to every node, up to 1500 m. This takes about 2 minutes for the whole Bay Area.
- **Each address counts.** The pipeline groups the Overture addresses by number, street and city, which gives 3.2M addresses. It snaps each one to the street and gets its walk distance. The value of a hexagon is the median of its addresses. A hexagon with no addresses uses its center.
- **Addresses load by area.** Each address is 23 bytes: a 16-bit position in its H3 resolution-6 cell (about 0.1 m) and one byte for each amenity. From zoom 14.5 the app loads only the chunks in view and keeps the last 12. The 0.8 MB street index for the search loads only when you click the search box.
- **Two grids.** The main grid is H3 resolution 10 (edge of about 66 m, 382k hexagons). When you zoom out, the map draws resolution 9 (about 175 m, 92k hexagons), because 382k polygons would need about 950 MB of browser memory. The summary always uses the 66 m data.
- **Compact data.** Each hexagon is 27 bytes: an 8-byte H3 id and one byte for each of the 19 amenities, in 10 m steps. The pipeline gzips the files, because GitHub Pages does not compress binary files.
- **Distance to the edge, not to a point.** For the places to avoid, the pipeline measures to the edge of the shape in the Overture `base` and `transportation` themes. Schools and bars are points.
- **The commute needs no server.** The first work address loads a street graph (422k nodes) and the average transit network of eight agencies (18k line stops), 4.4 MB gzip in total. A web worker runs one shortest-path search from work backward, which gives the time from every hexagon. Each line stop has an average wait (half of the time between vehicles from 7:00 to 9:00, at most 15 min) and an average ride to the next stop.
- **The GPU does the coloring.** The fill color is one MapLibre `match` expression over the hex properties. A change to a toggle or to a slider is one `setPaintProperty` call.

## Trade-offs and limits
- **Walk distance has gaps.** A missing footpath makes a place look farther than it is. A large park is one point, so the walk ends at that point, not at the nearest gate.
- **The panel names the nearest place in a straight line.** The walk distance of a hexagon is a median over its addresses, so no single place owns it. The name is usually the same place.
- **The category mapping is a judgment call.** It is in `scripts/amenities.py`, and it has tests:
  - Trader Joe's and Whole Foods are mostly tagged `specialty_foods_store`, so grocery stores also use a brand allowlist inside the food store category.
  - "Doctor or urgent care" uses primary care, urgent care, emergency care, hospitals and children's clinics. It leaves out 5,740 `doctors_office` places, because most of them are specialists. Middle schools count as elementary schools, because many Bay Area schools teach kindergarten to grade 8.
  - Overture tags freight railroads and rail yards as `train_station`, so the pipeline removes them by name. Overture has no bus stops, so "transit" means rail stations only.
  - The 132 entrances of the 50 BART stations come from the BART schedule file (`scripts/bart.py`), because Overture misses some stations. The other agencies still use Overture, so some of their stations are missing.
  - Overture has copies of well-known parks at the wrong place, for example "Redwood Regional Park Oakland" in downtown Oakland, 8.7 km from the park. `scripts/park_copies.py` drops a park record that is more than 6 km from the main group of records with the same name (39 records, many of them Yosemite). Common names such as "Veterans Park" are not checked, because many towns have a real park with that name. A famous park outside the Bay Area with two copies close together can still pass.
- **What counts as a place to avoid is also a judgment call.** It is in `scripts/avoid.py`. Solar, battery, wind and hydro plants do not count. Freeway ramps, tunnels, heliports and former landfills do not count.
- **Commute times are averages.** A line with few vehicles has the largest error. Drive times have no traffic, so a rush-hour drive takes longer. The walk uses streets for cars only, so it misses footpaths.
- **Car + train is park and ride at BART and Caltrain only.** A second search drives from all the stations at the same time (at most 20 min, plus 3 min to park). Each node keeps only its best total, so in rare cases a home misses a slower station that is a shorter drive. One search for each station would be exact, but about 80 times slower. Parking is always free in the model.
- **Transit schedules expire.** The feeds are from December 2026. Run `build_commute.py` again after a large service change.
- **Distance is not noise.** The app does not know flight paths, wind or sound walls.
- **"Where can I live" means "where there are buildings".** The data has no rent, no zoning and no info about which buildings are homes.
- **The address total is an estimate.** A hexagon at the edge of the limit counts all or none of its addresses.
- **The data is large for a repo.** The address chunks are 44 MB gzip in 1,600 files. GitHub Pages serves them well, but a larger product would use object storage.

## Getting started

### Requirements
- Node 24 and pnpm, for the app
- Python 3.12, for the data pipeline (optional, because the generated files are committed)

### Run the app
```bash
cd web
pnpm install
pnpm dev          # http://localhost:5173
```

### Run the checks
```bash
cd web
pnpm typecheck && pnpm lint && pnpm test

cd ../scripts
../.venv/bin/ruff check . && ../.venv/bin/pytest -q
```

### Build the data
`build_hexes.py` takes about 2.5 minutes and 6 GB of memory, because it builds the walk graph for the whole area. Run the scripts in this order:

```bash
python3.12 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
cd scripts
../.venv/bin/python extract_places.py
../.venv/bin/python build_hexes.py
../.venv/bin/python build_avoid.py   # reads the output of the two scripts before it
../.venv/bin/python build_commute.py # reads the hexagons, and keeps the schedule files in build/gtfs
```

If the hex cell order changes, run `build_commute.py` again, because the commute data uses the same row order.

## Project structure
```
scripts/            data pipeline (Python, DuckDB, h3, SciPy)
  amenities.py      Overture categories → 19 amenity types
  avoid.py          rules for the places to avoid
  network.py        walk graph and multi-source shortest paths
  build_*.py        one script for each output file
  tests/            pytest tests
web/                static app (TypeScript, Vite, MapLibre GL, h3-js)
  src/main.ts       app state and wiring
  src/scoring.ts    filter logic and the map color expression
  src/*-binary.ts   decoders for the data files
  src/commute-*.ts  commute search in a web worker
  public/data/      generated data (committed)
plans/              one plan for each feature, with its decisions
docs/               project plan, decision log and screenshot
.github/workflows/  lint, test, build and deploy to GitHub Pages
```

## Deploy
The workflow `.github/workflows/deploy.yml` lints, tests, builds and deploys `web/dist` to GitHub Pages on each push to `main`. In the repo settings, set **Pages → Source** to **GitHub Actions**.

## Contributing
Issues and pull requests are welcome.
1. Read `AGENTS.md` and the rules in `.claude/rules/`. Examples: TypeScript has no `any` and no `as` casts, Python uses f-strings, and all text uses ASD-STE100 Simplified Technical English.
2. For a new feature, write a short plan in `plans/` first.
3. Make sure that the typecheck, the lint and the tests pass.
4. Write each commit message in the imperative ("Add …", "Fix …").

## Data and attribution
- **Map data:** [Overture Maps Foundation](https://overturemaps.org), release `2026-12-16.0` (places, buildings, addresses, transportation and base themes). Each Overture theme has its own license. See the [Overture attribution page](https://docs.overturemaps.org/attribution/).
- **Basemap:** [OpenFreeMap](https://openfreemap.org), with [OpenMapTiles](https://openmaptiles.org) and data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- **Transit schedules:** BART, SFMTA (Muni), AC Transit, VTA, Caltrain, SamTrans, Golden Gate Transit and San Francisco Bay Ferry. The AC Transit and SamTrans files come from the Mobility Database. The repo has only averages that the pipeline makes from the schedules, not the schedule files. The agencies do not endorse this app and do not guarantee the data.
- **Zillow:** the links open zillow.com. This project is not affiliated with Zillow.

## License
The code is under the [MIT License](LICENSE). The data keeps the licenses of its sources (see "Data and attribution").
