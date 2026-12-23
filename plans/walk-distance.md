# Walk distance on the street network, down to each address

## Depends On
- [avoid-places.md](./avoid-places.md) — the avoid distances and the hex cell order
- [zillow-links.md](./zillow-links.md) — the Zillow links in the detail panel

## Decisions (from your answers)
- Amenities use walk distance only. Straight-line distance for amenities goes away, with no toggle.
- A hex gets the median walk distance of its addresses.
- Address search is in scope.
- Avoid places stay straight-line (center or point to the edge of the shape), as now.
- The address view includes avoid places and Zillow links.

## Facts from the data (release 2026-12-16.0, Bay Area box)
- Addresses: 3.98M rows, 3.17M distinct addresses (782k rows are units), 3.51M distinct points, 121k street + city names.
- Network: 1.9M connectors and about 1.2M walkable segments. Motorway (10k) and rail are not walkable. Each segment lists its connectors with a position `at` (0–1).

## Pipeline (scripts/)
1. `build_network.py`: split the walkable segments at their connectors into an undirected graph, with lengths in meters. Drop motorways and segments with foot access denied. Keep the largest connected component.
2. Snap each amenity place to its nearest node. Run one multi-source Dijkstra for each amenity type, with a 1500 m limit (`scipy.sparse.csgraph`).
3. Snap each address to its nearest node. Walk distance = snap distance + node distance, in 10 m steps.
4. Hexes: the median of the address walk distances for each amenity. A hex with no addresses uses its snapped center. Same file format and cell order. Then run `build_avoid.py` again, because the avoid files follow the hex cell order.
5. Address avoid distances: reuse the shape search in `scripts/avoid.py` (STRtree, 50 m steps) for each address point.
6. Address chunks by H3 resolution-6 parent (about 36 km²). Each address is a 4-byte offset position, 8 walk bytes and the avoid bytes (one for each avoid type). The text (number, street, unit, city) goes in a JSON list for each chunk.
7. Street index: one small file with the 121k street + city names and the chunks that each name uses.

## App (web/src)
- Address dots at zoom 15 and closer, loaded by chunk for the visible area, in the same colors and with the same avoid rule as the hexes.
- A click on a dot shows the address, the walk distance to the nearest place of each selected amenity, and the straight-line distance to each selected avoid type. The avoid site names come from the containing resolution-10 hex, so the address files stay small.
- Zillow: "this address" links to the Zillow search for the address. The hex links ("For rent" and "For sale" near this hexagon) stay. Only `zillow.ts` knows the Zillow URL format.
- Search box: type an address, and the app suggests matches from the street index. The app loads one chunk, flies to the address and selects it.
- Summary: "N addresses have all of these". The pipeline stores an address count for each hex, so the count is approximate at the edge of the radius.
- Text: the footnote and README say "walk distance on the Overture street network".

## Steps (each one verified and committed)
- [x] 1. Spike: graph for SF only. Check the walk distances for 3 known addresses by hand. Measure the build time and memory.
  - Result: 64,706 segments, 254k nodes (a node every 25 m), 234k addresses. Query 5.5 s, graph 2.4 s, all snaps and 4 Dijkstra runs 0.7 s. Peak memory 2.4 GB, mostly DuckDB.
  - Address snap distance: median 19 m, 95th percentile 30 m. No address has a walk distance shorter than its straight-line distance.
  - Walk ÷ straight line, median: grocery 1.44, coffee 1.45, park 1.50, rail 1.33.
  - Too far (more than 1500 m): grocery 1.7 %, coffee 0.7 %, park 0.1 %, rail 22.5 % (the Richmond and the Sunset have no rail station in the data).
  - 3000 24th St: grocery 70 m (63 m straight), park 219 m (156 m), BART 24th St 653 m (608 m). 500 Divisadero St: park 174 m (106 m), grocery 106 m (67 m).
  - Change: the graph has a node every 25 m along each street, and points snap to the nearest node. This is simpler than a snap to an edge position, and the error is at most 12.5 m.
- [x] 2. Full graph and node distances, with pytest tests on a small fixture graph (split, snap, Dijkstra, limit).
  - Result: 1.24M segments, 7.84M nodes, 99.1 % in the main part. Query 14 s, graph 50 s, peak memory 4.9 GB.
- [x] 3. Hex files with walk distances, then `build_avoid.py` again. The app works unchanged.
  - Result: the full build takes 126 s and 5.0 GB peak memory. The cell order is the same, so the avoid files did not change. Gzip size: 1.76 MB (66 m) and 0.34 MB (175 m), smaller than before.
  - Walk ÷ straight line, median 1.4 to 1.6. The share of 66 m hexes within 500 m of a grocery store went from 23.1 % to 11.1 %.
  - Change: the panel must also use the walk distance, or it disagrees with the map. It now reads the walk distance from the hex table. The place name stays the nearest place in a straight line.
- [x] 4. Address chunks and the street index, with a format test that Python and TypeScript agree on.
  - Result: 3,194,252 addresses (the units of a building become one address) in 798 chunks. Biggest chunk (central SF, 92k addresses): 676 kB binary and 147 kB text, gzip. All chunks: 24 MB binary and 7 MB text, gzip. Street index: 147k streets in 328 cities, 0.8 MB gzip. The full build takes 140 s and 5.7 GB peak memory.
  - Each address is 12 bytes: a 16-bit longitude and latitude step across its chunk box (about 0.1 m) and 8 walk bytes.
  - Change: the avoid distance of an address comes from its 66 m hex in the browser, not from a new search for each address. The error is about the size of the 50 m avoid step, and the address files stay 40 % smaller.
  - Data: the city is the second `address_levels` value (`postal_city` is empty). Some Contra Costa addresses have a numeric code there; they show no city. Street names are upper case in some sources, so the pipeline changes them to "21st St" form.
  - The hex value is now the median of these grouped addresses, so 5 % of the hex values changed by a few meters.
- [x] 5. Address dots and the address detail panel, with avoid distances and Zillow links.
  - Result: from zoom 15, the map shows a dot for each address in the view, in the same colors as the hexes. The hexes fade under the dots. A click on a dot shows the address, its walk distances, its avoid distances (from its 66 m hex) and a "This address" Zillow link. Checked in a browser at 21st St in the Mission: 9 chunk files load, no errors, heap 239 MB.
  - The app loads only the chunks that touch the view, and keeps the last 12 in memory. Only the addresses in the view plus a margin go to the map.
  - The Zillow address URL (`/homes/<address>_rb/`) is not checked in a real browser yet, the same as the hex links.
  - Coordination: a dark theme is in progress in the same files. At the user's choice, this commit has only my changes, plus `theme.ts` and the `themeColor` calls on my new lines.
- [x] 6. Address search.
  - Result: a search box under the header. The street index (0.8 MB gzip) loads when the box gets focus. Suggestions come from a `<datalist>`: each word must start a word of the street or the city, and "street" matches "St". Enter or a pick flies to the address and selects it. Checked in a browser: "3246 21st st san f" gives one suggestion and the address in 0.7 s. A number that does not exist gives the nearest number with a note, and a street with no match gives a message.
  - Fix found by a test: "21st" starts with a digit, but it is a street word, not a house number.
- [x] 7. Summary in addresses, README, deploy.
  - Result: the summary shows "About 180,000 addresses" under the matching area (500 m, four amenities). The pipeline writes `address-counts.bin.gz` (250 kB), one 16-bit count for each 66 m hexagon. One scoring pass gives the area and the address total, so a slider step stays at 30–150 ms in software rendering.
  - The README and `docs/plan.md` describe walk distance, the address dots and the search.
  - Deploy: the commits are ready. A push to `main` deploys the site, and I push only when the user asks.

## Risks
- Gaps in the network data give "too far" for some addresses. The spike measures how often this happens.
- Data size: about 3.2M × 22 bytes, plus the text. Each chunk must stay under about 1 MB gzip. The spike checks the sizes.
- A big park is one point, so the walk ends at that point, not at the park edge.

## Coordination
- The Zillow session edits `panel.ts`, `styles.css`, `zillow.ts` and the docs now. Steps 1–4 do not touch those files. Steps 5–7 wait for its commit.
- `7734fbd` (avoid places) is on main and not pushed. My next push includes it, so I will push only when you ask.

## Status
Done, except the deploy, which waits for the user to ask for a push.

Summary: amenity distances are now walks on a graph of the Overture road segments, with a node every 25 m. Each of the 3.2M addresses has its own walk distance, and each hexagon shows the median of its addresses. From zoom 15 the map shows the addresses as dots, and a click shows the walk distances, the avoid distances of its hexagon and Zillow links. A search box finds an address from a street index. Places to avoid still use a straight line.
