# Doorstep — SF Bay Area

## Goal
Show a person which parts of the SF Bay Area put all the amenities that they select (for example a grocery store, a gym, a coffee shop and a park) within a radius that they set.

## Requirements
- The user selects one or more amenity types from a fixed list.
- The user can also select places to avoid from a fixed list, with a separate minimum distance (200–5000 m, 1000 m by default). See `plans/avoid-places.md`.
- The user sets a radius with a slider (200–1500 m, 500 m by default).
- The popup and the phone panel use the same layout. Each group shows how many types meet its distance rule.
- The map shows a hex heat map. Hexes that meet all the selected amenities are bright. Hexes that meet only some of them are dim, in steps.
- The map updates in less than 100 ms after a change to a toggle or to the radius.
- A click on a hex shows the median walk distance of its addresses to each selected type, and the name of the nearest place. See `plans/walk-distance.md`.
- From zoom 15, each address is a dot. A click on a dot shows the walk distances of that address. A search box finds an address.
- The app runs fully in the browser. It has no backend and no API keys, and it costs zero to deploy.
- The repo contains the data-extraction scripts, and anyone can run them again.
- The app has a clean, elegant design and is usable at phone width.
- The README has the one-sentence pitch, the reason for the idea, and the key trade-offs and cuts.

## Non-Goals
- Rent prices, opening hours, ratings and reviews.
- User accounts and saved searches.
- Areas outside the SF Bay Area.

## Assumptions
- Area: the nine Bay Area counties, in a bounding box of about -123.1, 36.9 to -121.2, 38.9.
- Overture release: `2026-12-16.0`, pinned in one constant in the scripts.
- Grid: H3 resolution 10 (edge of about 66 m, 382k cells) for detail and the summary, and H3 resolution 9 (about 175 m, 92k cells) for the zoomed-out map. The script keeps all cells that contain at least one building, because a cell with no buildings is not a place to live. This also removes water and empty hills.
- Distance is measured from the hex center, in 10 m steps. The error is about 66 m or less when zoomed in. The UI tells the user this.
- Amenity types and their Overture source (`basic_category` or `taxonomy.primary`; the old `categories` column does not exist now):
  - grocery: `taxonomy.primary` like `%grocery_store`, `wholesale_grocer`, `warehouse_club_store`, plus a brand allowlist (Trader Joe's and Whole Foods are mostly `specialty_foods_store`).
  - gym: `gym`, `fitness_studio`, `cycle_studio`. coffee: `coffee_shop`, `cafe`. park: `park`. dog park: `dog_park`.
  - pharmacy: `pharmacy_and_drug_store`. elementary school: elementary and middle school. high school: `high_school`. library: `library`.
  - convenience store, bank (`bank_or_credit_union`), farmers market, movie theater and bar: their `basic_category`. restaurant: `restaurant`, `casual_eatery`, `fast_food_restaurant`.
  - childcare: `preschool`, `day_care_preschool`, `child_care_and_day_care`. swimming pool: `taxonomy.primary` `swimming_pool` (not swimming teachers).
  - doctor or urgent care: primary care, urgent care, emergency care (not ambulances), hospitals and pediatric clinics. See `plans/amenities-and-sidebar.md`.
  - transit: `train_station`, `light_rail_and_subway_station`, `metro_station`. Overture has no bus stops, so the UI label is "Rail station".
- The script drops places with confidence below 0.5 and places that are `permanently_closed`. Duplicates do not change the nearest distance, so the script keeps them.
- Distances use a local equirectangular projection at latitude 37.9 (error < 0.5 % in the area).
- Parks come from `places` points in the first version. Park polygons from the `base` theme are a later slice.
- Stack: Vite + TypeScript + MapLibre GL + h3-js for the app. Python 3.12 + DuckDB (with the spatial and h3 extensions) + a KD-tree for the extraction.
- Basemap: OpenFreeMap vector tiles (free, no API key).
- Hosting: GitHub Pages through a GitHub Actions workflow on push to `main`. The repo must be public. The user does the `git push`.

## Design
**Main idea:** move all the hard work into the extraction step. For each hex, the script precomputes the distance in meters to the nearest place of each amenity type. In the browser, a filter is then only a comparison: `distance[type] <= radius` for each selected type. Any combination of toggles and any radius up to the maximum is instant, with no server.

**Data pipeline (`scripts/`, Python 3.12):**
1. `extract_places.py` — query Overture `places` on S3 with DuckDB for the bounding box. Map the Overture categories to our amenity types and filter by confidence. Write `web/public/data/places.json` (name, amenity type, lon, lat).
2. `build_hexes.py` — query Overture `buildings` for the bounding box. Convert each building centroid to an H3 res-9 cell and keep the distinct cells. For each cell center, find the nearest place of each type with a KD-tree in a local metric projection. Store each distance as an integer in meters, capped at the maximum radius + 1. Write `web/public/data/hexes.bin.gz` (res 10) and `hexes-r9.bin.gz` (res 9): the H3 ids, then one byte for each distance. `hexes.json` and `hexes-r9.json` hold the metadata.
- Pure functions (category mapping, distance, projection) have pytest tests. The S3 queries do not have tests.

**Web app (`web/`, TypeScript):**
- `src/data.ts` — load and validate the two data files at the boundary.
- `src/filter.ts` — pure functions: the score for each hex (the count of selected types within the radius) and the nearest places for a hex. Vitest tests.
- `src/map.ts` — MapLibre setup. h3-js converts the H3 ids into polygons one time at load. The hex layer uses a data-driven style expression on the distance properties, so a filter change is one `setPaintProperty` call and the GPU does the work.
- `src/panel.ts` — the amenity toggles, the radius slider, the legend and the hex detail panel.

**Why this shape:** the extraction runs one time, and the browser does only cheap comparisons. This makes the app fast and free to host. It also keeps the code that we can test (mapping, distance, scoring) separate from the I/O.

## Slices
Each slice is end-to-end, demoable, and verifiable. Slice 1 is the thinnest thing that works.

- [x] Slice 1: Place extraction — `extract_places.py` writes `places.json` for the Bay Area with the category mapping — done when: the script runs, it prints a plausible count for each amenity type, and the pytest tests for the mapping pass.
- [x] Slice 2: Hex precompute — `build_hexes.py` writes `hexes.json` with the nearest distance for each type — done when: the script runs, the hex count and the file size are recorded in `docs/log.md`, a spot check of 3 known locations gives correct distances, and the pytest tests pass.
- [x] Slice 3: Map shell — Vite + TS + MapLibre app that loads `hexes.json` and draws all the hexes on the OpenFreeMap basemap — done when: typecheck, lint and tests pass, and the map shows the hexes in a browser.
- [x] Slice 4: Filters — amenity toggles and a radius slider drive the hex style through a paint expression, with a legend — done when: the Vitest tests for scoring pass, and a toggle or slider change updates the map in less than 100 ms in the browser.
- [x] Slice 5: Hex details — a click on a hex shows the nearest place of each selected type, with the name and the distance — done when: the Vitest tests for the nearest-place lookup pass, and a click on a hex in SF shows correct places.
- [x] Slice 6: Deploy and README — build, deploy to a free static host, and write the README — done when: the public URL loads and works in a new browser profile.
- [x] Slice 8: Smaller hexagons — 66 m hexagons when zoomed in, 175 m when zoomed out, compact binary data — done when: tests pass, the zoomed-in map shows 66 m hexagons, and the heap stays near 250 MB or less.
- [x] Slice 7: Design polish and performance — layout at phone width, empty and loading states, a check of the data size and load time — done when: the first load is less than 3 s on a fast connection and the layout works at 375 px width.
- [x] Slice 9: Places to avoid — a second row of chips and a distance slider remove the hexagons that are too close — done when: tests pass, and the map, the summary and the detail panel use the avoid rule in a browser at desktop and phone width.
- [x] Slice 10: Zillow links — a selected hexagon shows links to homes for rent and for sale on Zillow — done when: tests pass, and both links open the Zillow URL for the hexagon at desktop and phone width.
- [x] Slice 11: Commute — a work address and a maximum commute by walk, drive or transit (plan: `plans/commute.md`) — done when: tests pass, the transit times are near those of a trip planner, and the limit works at desktop and phone width
- [x] Popup design — separate the two distance rules, keep full place names visible and put estimates below distances. Check mixed, single and empty selections on desktop and phone.
- [x] Sidebar design — group each slider with its filters. Use clear results, a map key and a short explanation. Check both layouts and keep the data credit visible.
- [x] Appearance — start in dark mode. Let the user choose light or dark for the map and both panels. Keep the choice in this browser if storage is available.
- [x] Map contrast — use green for full matches and blue for partial matches in both themes. Check labels and roads at Bay Area and street scale.
- [x] Amenity icons — use the same icons in the filters and the popup. Keep each result mark visible.
- [x] Zillow buttons — give the address link its own row. Keep the rent and sale links side by side in both layouts.
- [x] Sidebar search — make the search field easier to see in both themes and keep the filters in reach on phones.
- [x] Search results — keep the selected address clear of the panel and let the zoom finish before the popup adjusts the map.
- [x] Amenity layout — use the selected rows and grouped picker from `plans/amenities-and-sidebar.md`. Keep all 19 names on one line at desktop and phone widths, including 320 px.
- [x] Map results — keep the summary and key closed by default. Let a button show and hide the latest results.
- [x] Sidebar polish — reduce repeated labels and dividers. Keep active limits visible. Give Share and the coffee action separate buttons and check both dialogs on desktop and phone.
- [x] Address search — check a street that spans several files, similar city names, pasted addresses and a failed download.
- [x] Shared filters — check bad links, changes in the same tab, slider limits and conflicts between filters.
- [x] Commute and map details — check a change of address or mode, late results and the phone layout.
- [x] Map startup — block form submission until the app is ready. Check recovery from failed map and address downloads.

## Stretch
- Park polygons from the `base` land-use theme, with the distance measured to the park edge.
- A list of the top neighborhoods (divisions) that meet all the requirements.
- H3 resolution 10 in the dense urban core for more precision.
- Walk distance on the Overture road network.

## Open Questions
- ~~Category mapping~~ — resolved from the real data; see Assumptions.
- ~~Data size~~ — resolved: hexes.json is about 0.96 MB gzip and places.json is about 0.44 MB gzip, so JSON is sufficient.
- ~~Host~~ — resolved: GitHub Pages. The user must do the `git push`.
