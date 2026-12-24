# Commute Limit

## Overview
The user enters a work address, selects a way to travel (walk, drive or transit) and sets a maximum commute time. The map then removes each hexagon with a longer commute. This adds the question "Can I get to work from here?" to the amenities and the places to avoid.

## Goals
- A "Commute" group in the panel with a work address, three modes (one at a time) and a slider (10–90 minutes, 30 by default).
- A hexagon with a commute longer than the limit has no color, and the summary does not count it.
- Transit is one trip from door to door: the walk to the stop, the wait, the ride, each transfer and the walk to work.
- A slider change is only a paint update. A new address or mode shows a result in less than 2 s after the data loads.
- A user who does not enter a work address downloads no commute data.
- A click on a hexagon or an address shows its total commute time. For transit, it also shows each leg in order, for example "10 min walk · 5 min wait · 20 min BART · 10 min walk".

## Non-Goals
- Live traffic, rush-hour traffic or live delays.
- Exact departure times. The times are averages.
- Park and ride, bicycle, taxi, or a separate limit for each leg. (Changed: [transit-drive.md](./transit-drive.md) adds park and ride: a drive from home to a BART or Caltrain station.)
- Directions or a route line on the map.
- More than one work address.
- Fares, tolls and parking.

## Depends On
- [walk-distance.md](./walk-distance.md) — step 5 (address dots) and step 6 (address search). Step 6 gives the search box that this feature uses. Do not start the steps that edit the web app before both are committed.
- [avoid-places.md](./avoid-places.md) — the same "remove the hexagon" rule and the same cell order.

## Decisions (from your answers)
1. Transit agencies: all the major ones. See the table of feeds.
2. Keep it simple: use average speeds and average waits, not traffic or timetables.
3. The transit averages come from weekday service between 7:00 and 9:00.
4. The limit removes hexagons. You did not answer this question, so the recommendation applies.
5. A transit trip joins its legs, for example a walk to BART, a 20-minute train ride and a 10-minute walk. The user selects one mode at a time.
6. You accept the AC Transit terms. You will review the terms of the other seven agencies before the deploy.
7. The details show each leg of a transit trip. The slider limits only the total time, and there is no limit for a single leg.

## Codebase Findings
- All the current filters use distances from the pipeline (`scripts/build_hexes.py`, `scripts/build_avoid.py`). A work address can be anywhere, so the browser must calculate the times.
- `scripts/build_network.py` makes a walk graph with 7.84M nodes, one every 25 m. That is too large for a browser.
- Overture has 249,757 connectors where three or more drivable segment ends meet. A graph of only these junctions is about 30 times smaller.
- Speed limits exist for 41 % of the motorway segments and 9 % of the residential segments. This is one more reason to use an average speed for each road class.
- One-way streets are in `access_restrictions` as `denied` with the heading `backward`. `query_segments` does not read this field now.
- `fillColorExpression` in `web/src/scoring.ts` reads its values from the feature properties, and `hexProperties` in `web/src/hex-features.ts` sets them.
- `walkMinutes` in `web/src/geo.ts` uses 80 m each minute. The commute uses the same speed.
- `docs/plan.md` still lists walk distance and address results as non-goals. The walk distance plan must correct this.

### Feeds (checked on 2026-12-23)
| Agency | Source | Wednesdays with service in the feed |
|---|---|---|
| BART | bart.gov | 2027-01-13 to after 2027-05-19 |
| AC Transit | Mobility Database mirror, because the agency link needs a token | to 2027-03-31 |
| Muni | muni-gtfs.apps.sfmta.com | to 2027-01-13 |
| VTA | gtfs.vta.org | to 2027-01-06 |
| Caltrain | data.trilliumtransit.com | to 2027-01-27 |
| SamTrans | Mobility Database mirror, because 511.org needs a key | to after 2027-05-19 |
| Golden Gate Transit | realtime.goldengate.org | to 2027-01-06 |
| SF Bay Ferry | gtfs.sanfranciscobayferry.com | to 2027-02-24 |

- No single day is valid in all the feeds. The pipeline must select one typical Wednesday for each agency.
- The dates of AC Transit come from the agency file. I did not download the mirror copy of AC Transit yet.
- The Caltrain feed has only 15 trips between 7:00 and 9:00 on 2027-01-27. This looks low, so step 2 must check it.
- Small agencies (County Connection, Marin Transit, SMART, ACE, Capitol Corridor, Wheels) are not in the first version.

## Architecture

### One graph, three modes
The browser runs one shortest-path search (Dijkstra) from the work address backward to all the junctions. The mode decides which edges it can use:

| Mode | Edges | Cost |
|---|---|---|
| Walk | streets, no motorways, both directions | length ÷ 80 m/min |
| Drive | drivable streets, one-way rules | average time from the road class |
| Transit | the walk edges, plus wait, ride and exit edges | see below |

The search goes backward because the user travels from home to work. This matters for one-way streets and for transit lines.

### Average transit
- Each stop of a line in one direction is a node. A line is a GTFS route and direction.
- **Wait:** half of the average time between vehicles at that stop from 7:00 to 9:00, with a maximum of 15 minutes. People plan for a line that comes only one time each hour.
- **Ride:** the average scheduled time between two consecutive stops, from the same trips.
- **Exit:** no cost. A transfer is an exit, a walk (possibly zero) and a new wait.
- A walk has no separate limit. If a walk is faster than the bus, the result is the walk.
- This model needs no timetable in the browser, and all three modes use the same search code.

Lines of one agency that share the same two stops also get one shared line with a short wait. A person who goes to a branch still waits for one line.

### Average drive speeds
These values are my first estimate, not measured data. They include normal stops, but not heavy traffic. Step 1 compares them with real trips.

| Road class | km/h |
|---|---|
| motorway | 90 |
| trunk | 65 |
| motorway or trunk ramp | 45 |
| primary | 34 |
| secondary | 30 |
| tertiary | 27 |
| residential, unclassified, living street | 20 |

### From junctions to the map
1. The pipeline stores the nearest junction and the walk to it for each hexagon, in the cell order of `hexes.bin.gz` and `hexes-r9.bin.gz`.
2. A web worker loads the graph, runs the search and returns one byte (minutes, 91 = too long) for each hexagon in both grids.
3. The app writes the byte as a `commute` property and calls `setData` one time. A slider change after that is only a paint update.
4. An address dot takes the commute time of its 66 m hexagon, as it does for the places to avoid.

5. The worker keeps the next node on the way to work for each node from the last search. When the user selects a hexagon, the app asks the worker for the legs. The worker follows the path from the hexagon to work and joins consecutive edges of the same kind. This needs no extra data for the other hexagons.

I considered `setFeatureState` for step 3. It needs one call for each hexagon, and the current code already builds its features from tables. Thus `setData` is the smaller change.

### Privacy
The work address stays in the browser. The app does not put it in the URL or in storage. The search loads address chunks from our own site, so the host can see which area the browser loads.

## API / Interface
```ts
// web/src/commute.ts
export const COMMUTE_MODES = ['walk', 'drive', 'transit'] as const
export type CommuteMode = (typeof COMMUTE_MODES)[number]

export interface Workplace {
  readonly label: string
  readonly lon: number
  readonly lat: number
}

export interface CommuteFilter {
  readonly workplace: Workplace
  readonly mode: CommuteMode
  readonly maxMinutes: number
}

// One byte for each hexagon, in the cell order of each grid.
export interface CommuteTimes {
  readonly overview: Uint8Array
  readonly detail: Uint8Array
}

export type CommuteLegKind = 'walk' | 'wait' | 'ride' | 'drive'

export interface CommuteLeg {
  readonly kind: CommuteLegKind
  readonly minutes: number
  // The line, for example "BART Yellow" or "AC Transit 51B". Null if the leg is not a wait or a ride.
  readonly line: string | null
}

// web/src/commute-search.ts — pure, runs in the worker
export interface CommuteSearch {
  readonly minutes: Float32Array
  // The next node on the way to work, or -1.
  readonly next: Int32Array
}

export function searchFromWork(graph: CommuteGraph, mode: CommuteMode, workNode: number, limit: number): CommuteSearch
export function legsToWork(graph: CommuteGraph, search: CommuteSearch, homeNode: number): ReadonlyArray<CommuteLeg>
```
`Selection` in `web/src/scoring.ts` gets `readonly maxCommute: number | null`. The value is `null` when there is no work address or the times are not ready.

## Data Model
New files in `web/public/data/`, loaded only after the user enters a work address:
- `commute.json`: the release, the counts, the feed name, version and service day of each agency, and the line names.
- `commute-streets.bin.gz`: a position for each junction. For each edge: two junctions, the length, the drive time, and flags for "walk" and "one-way".
- `commute-transit.bin.gz`: the line stops with their junction, the walk to it and the wait, and the ride edges with their times.
- `commute-hexes.bin.gz` and `commute-hexes-r9.bin.gz`: the nearest junction and the walk to it.

Budget: 6 MB gzip for all of them together. This is a target, not a measurement. Step 1 measures it.

## File Changes
- `scripts/commute_streets.py`, `scripts/gtfs.py`, `scripts/build_commute.py` and tests — created — junction graph, average transit, output
- `web/src/commute.ts`, `commute-binary.ts`, `commute-search.ts`, `commute-worker.ts` and tests — created — types, decoder, search, worker
- `web/src/scoring.ts`, `hex-features.ts`, `hex-detail.ts` and tests — modified — the commute rule and value
- `web/src/address-features.ts` — modified — the commute time of an address dot (this file is not committed yet)
- `web/src/main.ts`, `map.ts`, `panel.ts`, `web/index.html`, `web/src/styles.css` — modified — the panel group, the work marker, the loading state
- `README.md`, `docs/plan.md`, `docs/log.md` — modified — documentation, limits and credits for the agencies

## Implementation Plan
Run the checks for the language after each step (typecheck, lint and tests, or ruff and pytest).

- [x] 1. Build the junction graph from Overture, with tests for one-way streets and joined edges. Measure the size. Compare 5 drive times and 3 walk times with a map service.
  - Result: 421,711 junctions and extra nodes (at most 300 m apart), 22 s. Six drive times are within 3 minutes of OSRM, a route service that also has no traffic. I lowered the city speeds after the first comparison. I did not compare walk times with a map service, because the walk graph uses the same lengths.
- [x] 2. Read the feeds and make the average transit network, with tests on a small fixture feed: service days, exceptions, times after 24:00, waits and rides. Check the trip count of each agency.
  - Result: 18,455 line stops from eight feeds. Caltrain has 29 trips in the window, so the low number in the findings was a mistake in my first check.
  - Change: stops that two or more lines of an agency serve also get one shared line. Without it, the wait for a train below the bay was about 7 minutes too long.
  - Change: AC Transit has 765 trips on the selected day, because the school lines do not run in the holiday.
- [x] 3. Write the files. Test that the cell order matches the hexagon files. Check the total size against the budget.
  - Result: 4.4 MB gzip in total, below the budget.
- [x] 4. Add the decoder and the search in TypeScript, with tests on a small graph for each mode, a one-way street, a transfer and an address with no route. Test that the legs of a trip add up to its total.
  - Result: one search takes 5 to 100 ms in Node, and the decode takes 55 ms.
- [x] 5. Compare 5 transit trips with a trip planner. Include one with a transfer and one that starts with a walk to BART. If the median error is more than 25 %, stop and review the model.
  - Result: eight trips against the Transitous planner, from "ready to leave" to the arrival, for four or six start times between 7:00 and 8:45. The median error is 14 %, and the range is 1 to 40 %.
  - The largest error is San Mateo to Palo Alto (model 43 min, planner 31 min). The planner samples were 30 minutes apart, the same as the trains, so they all had the same short wait. The model uses the average wait of 15 minutes.
  - The planner has no BART trains on January 13, so the comparison uses January 6.
- [x] 6. Add the worker and the loading and error states. Discard an old result if the user changes the address or the mode during a search.
- [x] 7. Add the commute rule to the score, the paint expression and the summary, with tests for a time equal to the limit.
- [x] 8. Add the panel group, the work marker, and the commute total and legs in the details. Round the legs so that they add up to the total.
- [x] 9. Check the app at desktop and phone width. Measure the time for a new address, the slider and the memory.
  - Result (headless Chromium, 1280 and 375 px): the first address takes about 0.75 s from the local server, a new mode 0.2 to 0.7 s, and a slider step 25 to 28 ms in most runs (one was 376 ms). The JavaScript heap goes from 84 to 161 MB. This includes the street index of the address search, but not the memory of the worker. A failed download shows a message, and the next try works.
- [x] 10. Update the README and the docs. Add the credits that the agencies require. Before the deploy, get the result of the terms review from the user.
  - The terms review is still open. The user must give its result before the deploy.

Steps 1–5 use only new files, so they can start now. Steps 6–10 wait for the walk distance session.

## Assumptions
- Transit without the small agencies is good enough for the first version. The app names the agencies that it includes.
- The work address must be in the Overture address data for the Bay Area.
- The commute goes from home to work in the morning. The return trip can be different.
- Walk times use drivable streets only, so they miss footpaths and stairs.
- The hexagon uses the time from its center.
- The label for the drive mode says "average, without traffic".

## Risks
- **Schedules expire.** Two feeds have no weekday service after January 6. The averages stay useful, but someone must run the pipeline again after a big service change.
- **Drive times look too good at rush hour.** One speed for each road class cannot show the Bay Bridge at 8:00. The label must be clear.
- **More panel content on a phone.** The commute group must stay small until the user enters an address.

## Open Questions
None that block the build. The review of the agency terms must be complete before the deploy.

## Status
Done. Not deployed.

A person can enter a work address, choose walk, drive or transit, and set the longest total commute. The map, the summary and the address dots use the limit, and the details show the parts of the commute. All the work is in the browser, with 4.4 MB of data that loads only after the first work address.

Differences from the plan: the address search moved to `web/src/address-box.ts`, because two boxes use it. The logic of the worker is in `commute-engine.ts` and `commute-client.ts`, so that tests can run it. The address search also got a fix for county short forms such as "Av".

Before a push: the user must give the result of the terms review for the seven agencies other than AC Transit, because a push deploys the site.
