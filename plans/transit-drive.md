# Car + Train Commute Mode (Park and Ride)

## Overview
A fourth commute mode, "Car + train". The trip goes from home by car to a BART or Caltrain station (20 minutes or less), then by train and other transit, then on foot to work. Many homes in the suburbs are far from transit, for example 43504 Southerland Way in Fremont: the nearest regular bus is a 2 km walk, and BART is a 4.2 km walk, but Warm Springs BART is a 10-minute drive. With transit only, such a home has almost no commute in 60 minutes. With a car to the station, it has a normal BART commute.

## Goals
- A fourth button "Car + train" in the "Commute" group, after Walk, Drive and Transit. The four buttons fit on one line on a 320 px phone.
- A trip in this mode is: a drive from home to a BART or Caltrain station, 3 minutes to park, a walk to the platform, the wait, the rides (with transfers), and a walk to work.
- The drive is 20 minutes or less.
- Each hexagon gets the shorter of two trips: the car trip or the normal transit trip. So this mode is never slower than Transit.
- The details show each leg, for example "Drive 10 min · Walk 4 min · Wait 5 min · BART Green 35 min · Walk 3 min". The walk after the drive includes the 3 minutes to park.
- A new address or mode shows a result in less than 2 s after the data loads, as the Transit mode does now.

## Non-Goals
- A car from the station to work (a ride-hail car or a shuttle at the work end).
- A drive to a bus stop, a Muni Metro or VTA light rail stop, or a ferry terminal.
- Parking capacity, parking prices, fares or a parking time that changes with the station.
- A setting for the parking time or for the limit of the drive.
- Changes to the data pipeline or to the data files.

## Depends On
- [commute.md](./commute.md) — the commute graph, the backward search and the details of each leg. That plan has "park and ride" as a non-goal. This plan adds it, for BART and Caltrain only.

## Codebase Findings
- `searchFromWork` in `web/src/commute-search.ts` searches backward from the work node. One search gives the time from every node to work. It starts with `minutes[workNode] = 0` and one queue entry.
- In the transit search, `visitLineStop` reaches the street node of a stop with "walk to the platform + wait + time on the vehicle". So after the transit search, the time of a station street node is the time from that street node to work by transit. A home can drive to that street node.
- Each stop has a street node (`transit.stopNode`) that a car can reach, because the pipeline snaps stops to the same nodes as the homes (`usable_nodes` in `scripts/commute_streets.py`).
- The drive search follows one-way streets correctly for a trip from home to work, because it uses each edge from its end to its start (`reachByStreet` with `againstTraffic`). A drive from home to a station is a trip in the same direction.
- `meta.lines` in `commute.json` has the line names. The rail lines are "BART", "BART Blue", "BART Green", "BART Grey", "BART Orange", "BART Red", "BART Yellow", "Caltrain", "Caltrain Express", "Caltrain Limited", "Caltrain Local Weekday" and "Caltrain South County". `transit.line[stop]` gives the line of each stop.
- `legsToWork` follows `next` from the home node until it is `-1` (the work node). `hopLegs` makes the legs of each step. `homeMinutes` uses the slowest road speed for the way from a hexagon center to its node in the Drive mode, and the walk speed in the other modes.
- `gridMinutes` makes one byte of minutes for each hexagon from one search.
- `visitStreetNode` returns before the stops when `mode !== 'transit'`.
- `COMMUTE_MODES`, `COMMUTE_MODE_LABELS` and `COMMUTE_MODE_HINTS` in `web/src/commute.ts` list the modes. `createModeSwitch` in `web/src/main.ts` makes one button for each mode. `.commute-modes label` in `web/src/styles.css` styles the buttons.
- `legText` in `web/src/panel.ts` writes a `drive` leg as "Drive N min", so the new legs need no new text.
- The URL does not keep the work address or the mode (`web/src/url-state.ts`), so the URL needs no change.

## Architecture
### Two searches
1. **Transit search** from the work node, as in the Transit mode. This gives the transit time to work from every street node and every line stop.
2. **Drive search** that starts at all the rail stations at the same time. Each rail stop starts with: its transit time from step 1 (from its street node, with the walk to the platform and the wait) plus `PARK_MINUTES`. The search drives from there toward the homes, with the one-way rules of a trip from home to the station. It stores two values for each node: the total time to work, and the drive time. It drops a step when the drive time is more than `MAX_DRIVE_MINUTES`.

For each hexagon, the result is the shorter of the two searches. In the drive search, the way from the hexagon center to its node uses the slowest road speed, as in the Drive mode.

### The limit of the drive is an approximation
The drive search keeps one best total for each node. Suppose a node has the best total by a drive of 19 minutes from station A, and a slower total by a drive of 5 minutes from station B. Then a node one more minute away cannot use station B through that node. An exact search would need one drive search for each station (about 80). The approximation can only make a trip slower, never faster, and the normal transit trip is still a lower limit. A test documents this case.

### Legs
The drive search has its own `next` array. A node that a station starts has `next = -1` in that array, and the transit search continues from that station. `legsToWork` for the new mode: if the car trip of the home is shorter, it gives the drive legs to the station, then a walk leg (3 minutes to park plus the walk to the platform), then the legs of the transit search from that station. Otherwise it gives the legs of the transit trip.

### Constants
- `PARK_MINUTES = 3`
- `MAX_DRIVE_MINUTES = 20`
- The rail lines are the lines whose name starts with "BART" or "Caltrain".

## API / Interface
```ts
// web/src/commute.ts
export const COMMUTE_MODES = ['walk', 'drive', 'transit', 'car-train'] as const
// COMMUTE_MODE_LABELS['car-train'] = 'Car + train'
// COMMUTE_MODE_HINTS['car-train'] = 'Drive to BART or Caltrain'

// web/src/commute-search.ts
export function isRailLine(name: string): boolean

export interface ParkAndRideSearch {
  // The time from each street node to work by car and train.
  readonly minutes: Float32Array
  // The drive time from each street node to its station.
  readonly driveMinutes: Float32Array
  // The next node on the drive, or -1 at the station.
  readonly next: Int32Array
  // The rail stop where the drive ends, for each street node, or -1.
  readonly station: Int32Array
}

// The drive to the rail stations, after a transit search from work.
export function searchParkAndRide(graph: CommuteGraph, transit: CommuteSearch, limit: number): ParkAndRideSearch
```
`findTimes` in `web/src/commute-engine.ts` runs both searches in the new mode and keeps both for the legs. `gridMinutes` and `legsToWork` get the park-and-ride search as an optional parameter.

## Data Model
No change to the data files. `CommuteMode` gets the value `'car-train'`.

## File Changes
- `web/src/commute.ts` — modified — the new mode, its label and its hint.
- `web/src/commute-search.ts` — modified — `isRailLine`, `searchParkAndRide`, the stops in the new mode, the shorter of two trips in `gridMinutes`, and the car legs in `legsToWork`.
- `web/src/commute-engine.ts` — modified — two searches in the new mode, and both kept for the legs.
- `web/src/commute-fixture.ts` — modified — a rail line and a bus line in the fixture.
- `web/src/commute-search.test.ts` — modified — tests of the drive limit, the parking time, the legs, the approximation and the rule "never slower than Transit".
- `web/src/commute-engine.test.ts` — modified — a test of the new mode.
- `web/src/commute-binary.test.ts` — modified — a test that the real `commute.json` has BART and Caltrain lines.
- `web/src/styles.css` — modified — only if four buttons do not fit at 320 px.
- `web/index.html` — modified — the info text about commute modes.
- `README.md`, `docs/log.md`, `plans/commute.md`, `plans/README.md` — modified — the new mode and a note on the changed non-goal.

## Implementation Plan
1. [x] Add `'car-train'`, its label and its hint to `web/src/commute.ts`. Run `pnpm typecheck` and fix each place that lists all the modes.
2. [x] Add `isRailLine` and a test with the real line names. Add a test that the real `commute.json` has at least one BART line and one Caltrain line.
3. [x] Add `searchParkAndRide` with tests on the fixture: a home 10 minutes by car from a rail station gets drive + parking + the transit time of the station; a home more than 20 minutes away gets nothing; a bus stop starts no drive; a one-way street is used in the direction of travel. Add a test that documents the approximation. Run `pnpm typecheck`.
4. [x] Make `gridMinutes` take the shorter of the two trips in the new mode. Test that the new mode is never slower than Transit. Run `pnpm typecheck`.
5. [x] Add the car legs to `legsToWork`. Test that the legs of a car trip are in order (drive, walk, wait, ride, walk) and that `roundLegs` makes them add up to the total. Run `pnpm typecheck`.
6. [x] Run both searches in `findTimes` for the new mode, and keep both for the legs. Add a test to `web/src/commute-engine.test.ts`. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`.
7. [x] Check the mode buttons in a browser at 320 px and at desktop width, in both themes. If the labels do not fit, change the CSS. Run `pnpm lint`.
8. [x] In a browser, set the work address 1 Market St, San Francisco, select "Car + train" and 75 min. Check that the hexagon of 43504 Southerland Way, Fremont has a commute, with the legs "Drive · Walk · Wait · BART · Walk". Compare with Transit: the Southerland Way hexagon must be slower there or have no commute. Check that one search takes less than 2 s, and that the console has no errors.
9. [x] Update the info text in `web/index.html`, the README, `docs/log.md`, `plans/commute.md` (a note at the non-goal) and `plans/README.md`. Commit.

## Assumptions
- Parking takes 3 minutes at every station, and a space is always free.
- The car uses the drive speeds of the Drive mode (no traffic).
- The drive ends at the street node of the station. The walk from there to the platform is the walk that the Transit mode already uses.
- The line names in `commute.json` start with "BART" or "Caltrain" for the rail lines. A test checks the real file.
- Two searches take less than twice the time of one Transit search, because the drive search stops at 20 minutes of driving.

## Open Questions
- None.

## Status
Done

## Summary
- `searchParkAndRide` in `web/src/commute-search.ts` drives from all BART and Caltrain stops at the same time, after the transit search. Each stop starts with its transit time, the walk to the platform, the wait and 3 min to park. The drive stops at 20 min.
- `gridMinutes` and `legsToWork` take the shorter of the car trip and the transit trip. The engine runs the second search only in the "Car + train" mode.
- A stop where the best transit trip is to step off at once starts no drive, so a car trip always has a ride.
- At 320 px, the four buttons take the width of their labels, so "Car + train" stays on one line.
- In a browser: 43504 Southerland Way to 1 Market St, San Francisco is 72 min (Drive 10 · Walk 4 · Wait 5 · BART 50 · Walk 3). By transit it is more than 90 min. The search took 0.34 s.
