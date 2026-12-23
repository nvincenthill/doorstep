# Avoid Places

## Overview
The user selects places that they do not want to live near, for example an airport or a freeway, and sets a minimum distance. The map then removes each hexagon that is too close to one of them. This completes the question that Doorstep answers: "Where can I live, near the things that I want and away from the things that I do not want?"

## Goals
- A second row of chips, "I do not want to live near", with eight types.
- A separate slider for the minimum distance (200–5000 m, 1000 m by default).
- A hexagon that is too close to a selected type has no color, and the summary does not count it.
- A click on a hexagon shows the nearest site of each selected avoid type, with its distance.
- A filter change stays a paint update with no loop over the features on the map.

## Non-Goals
- Custom entries (a typed address or a pin).
- One slider for each type.
- Noise, smell, air quality or flight path models.
- Homeless shelters and similar services. That filter targets a group of people.

## Codebase Findings
- `scripts/geo.py` measures only to points. Airports, plants and industrial areas are polygons in the `base` theme, and freeways and tracks are lines in the `transportation` theme.
- The amenity distances stop at 1500 m. That is too small for an airport.
- During this work, a different session changed the grid to H3 resolution 10 (382k cells) and the data to `hexes.bin.gz`. This plan does not change that format.
- `school` is already an amenity type.

## Architecture
- `scripts/build_avoid.py` reads the cell ids from `hexes.bin.gz`, so the two files always have the same cell order. It writes one pair of files for resolution 10 (`avoid`) and one pair for resolution 9 (`avoid-r9`).
- The distance goes from the hexagon center to the edge of the shape. It is zero inside the shape. A Shapely `STRtree` finds the nearest shape in the metric projection of `geo.py`.
- The browser does not have the shapes. Thus the pipeline also stores the name of the nearest site for each hexagon and type.
- In the browser, a hexagon passes if each selected avoid distance is equal to or more than the slider value. The style expression checks this first, then it uses the amenity score.

### Sources and filters
| Type | Source | Filter |
|---|---|---|
| `airport` | `base/infrastructure`, `*_airport` and `airport` | no heliports, no seaplane bases |
| `power_plant` | `base/infrastructure`, `plant` | not only solar, battery, wind or hydro |
| `freeway` | `transportation/segment`, `motorway` | no ramps, no tunnel parts |
| `rail_track` | `transportation/segment`, `standard_gauge`, `light_rail`, `subway` | no tunnel parts |
| `industrial` | `base/land_use`, `industrial` | none |
| `landfill` | `base/land_use`, `landfill` and `quarry` | no former or disused sites |
| `school` | schools in `places.json` | same as the amenity |
| `nightlife` | `places`, `bar` and `dance_club` | same confidence rule as the amenities |

## Data Model
- `avoid.json`: `release`, `types`, `count`, `distanceStep` (50 m), `tooFarCode` (101), `names`.
- `avoid.bin.gz`: one byte for each distance, in one block for each type. Then one little-endian 16-bit name index for each hexagon, in one block for each type. The code 101 means "more than 5000 m".

## File Changes
- `scripts/avoid.py`, `scripts/build_avoid.py` and their tests — created — types, filters and pipeline
- `scripts/requirements.txt` — modified — adds `shapely`
- `web/public/data/avoid.*`, `web/public/data/avoid-r9.*` — created — generated data
- `web/src/avoid.ts`, `web/src/avoid-binary.ts`, `web/src/selection.ts` and their tests — created — types, decoder and selection rules
- `web/src/scoring.ts`, `hex-features.ts`, `hex-detail.ts`, `panel.ts`, `main.ts` and their tests — modified — filter and UI
- `web/index.html`, `web/src/styles.css` — modified — chips and slider
- `README.md`, `docs/plan.md`, `docs/log.md` — modified — documentation

## Implementation Plan
- [x] 1. Add the types and the filters in `avoid.py`, with tests.
- [x] 2. Add `build_avoid.py`, with tests. Run it. Record the size and spot checks.
- [x] 3. Add the browser types and the decoder, with tests.
- [x] 4. Add the avoid rule to the score, the style expression and the hexagon detail, with tests.
- [x] 5. Add the chips, the slider, the summary and the detail rows.
- [x] 6. Check the app in a browser at desktop and phone width.
- [x] 7. Update the README and the docs.

## Assumptions
- The user ran `/implement` after the list of questions and did not change an item. Thus all the recommendations apply.
- No avoid type is selected by default, so the first view does not change.
- A selection of only avoid types shows all the hexagons that pass.
- A type that is selected in one row is cleared in the other row. This applies only to schools.

## Status
Done

The app has a second row of eight chips and a slider for the minimum distance. The map, the summary and the detail panel use the avoid rule on both grids. All Python and TypeScript tests pass. A headless browser check at 1280 px and 375 px width found no errors.
