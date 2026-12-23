# Zillow Links

## Overview
When the user selects a hexagon, the detail panel shows two links: "For rent" and "For sale". Each link opens Zillow in a new tab, with the Zillow map set to the area of that hexagon. Doorstep shows where the user can live. These links are the next step: they show the homes that are available there.

## Goals
- A selected hexagon always shows the two links, also when no amenity is selected.
- Each link opens the Zillow map at the rectangle around the hexagon, with the correct listing type.
- The links work for the small hexagons (resolution 10) and the large hexagons (resolution 9).
- Doorstep sends no request to Zillow. Only a click on a link opens Zillow.

## Non-Goals
- Listings, prices or listing counts inside Doorstep.
- A Zillow API, a backend, an API key or scraping.
- Filters for price, bedrooms or home type.
- Other listing sites.
- An exact match to the hexagon shape.

## Depends On
- [avoid-places.md](./avoid-places.md) — changes `panel.ts` and `styles.css` too. That work is committed (`7734fbd`), and the grid change is committed (`b46d662`).

## Codebase Findings
- `renderDetail` in `web/src/panel.ts` builds the detail panel. It hides the panel when no amenity and no avoid type is selected, so a selected hexagon can have an outline but no panel.
- `HexDetail` in `web/src/hex-detail.ts` already contains `cell`. Thus `renderDetail` can build the links, and `main.ts` does not need a change.
- `web/src/hex-viewport.ts` already has the `Bounds` type (`west`, `south`, `east`, `north`). These are the same four names that Zillow uses in `mapBounds`.
- `cellPolygon` in `web/src/hex-features.ts` returns the hexagon corners in `[lng, lat]` order.
- `element` in `web/src/dom.ts` sets attributes, so it can make the links. The links in `web/index.html` use `target="_blank"` and `rel="noreferrer"`.
- The Vitest environment is `node`, so there are no DOM tests. The URL and the bounds are pure functions, and tests can cover them.
- A resolution-10 hexagon has a rectangle of about 150 m × 150 m. A resolution-9 hexagon has one of about 410 m × 370 m. About one third of the rectangle is outside the hexagon.

## Architecture
```
selected cell ──cellBounds──► Bounds ──zillowUrl(bounds, listingType)──► href of each link
```
- **Links, not data.** Zillow has no open public listings API, and the app has no backend. A link needs no key and costs nothing.
- **One module for the URL.** The Zillow URL format is not official and can change. Only `web/src/zillow.ts` knows it.
- **Exact rectangle.** The bounds have no margin, because the user asked for homes in the hexagon. The label says "near", because the rectangle is larger than the hexagon.

### URL format (to confirm in step 1)
`https://www.zillow.com/homes/for_rent/?searchQueryState=<encoded JSON>`, or `for_sale` in the path. The JSON is:
```json
{ "isMapVisible": true, "mapBounds": { "west": -122.431, "east": -122.429, "south": 37.759, "north": 37.761 } }
```

## API / Interface
```ts
// web/src/hex-viewport.ts
export function cellBounds(cell: string): Bounds

// web/src/zillow.ts
export type ListingType = 'rent' | 'sale'
export function zillowUrl(bounds: Bounds, listingType: ListingType): string
```
The signature of `renderDetail` does not change because of this plan.

### Panel content
- Below the amenity rows: the label "Homes near this hexagon on Zillow" and the links "For rent" and "For sale".
- If no amenity and no avoid type is selected: the heading is "This hexagon", the same as for a selection of only avoid types, and the panel does not show the "Nearest of each" text or the list.

## File Changes
- `web/src/zillow.ts` — created — builds the Zillow URL
- `web/src/zillow.test.ts` — created — tests for the URL
- `web/src/hex-viewport.ts` — modified — adds `cellBounds`
- `web/src/hex-viewport.test.ts` — created, or modified if it exists then — tests for `cellBounds`
- `web/src/panel.ts` — modified — adds the links and shows the panel with no amenities
- `web/src/styles.css` — modified — adds the link row (flex and `gap`) and a focus style
- `README.md` — modified — adds the links to "How to use it"
- `docs/plan.md`, `docs/log.md` — modified — add the slice and the decisions

## Implementation Plan
- [x] 1. Make sure that the avoid-places work and the grid change are committed.
- [ ] 2. Open a rent URL and a sale URL by hand in a normal browser, for one hexagon of each size in San Francisco. Confirm the map area and the listing type. If a URL fails, copy the format from the Zillow address bar and update this plan.
- [x] 3. Add `cellBounds` with tests: all the corners are inside the bounds, the bounds touch the corners, and both resolutions work.
- [x] 4. Add `zillow.ts` with tests: the path for each listing type, and a decoded `searchQueryState` that has the same bounds as the input.
- [x] 5. Run typecheck, lint and tests.
- [x] 6. Change `renderDetail` and `styles.css` to show the links and the state with no amenities.
- [x] 7. Run typecheck, lint and tests.
- [x] 8. Check the app at desktop width and at 375 px. Click both links for each hexagon size. Select a hexagon with no amenity selected. Close the panel.
- [x] 9. Update the README, `docs/plan.md` and `docs/log.md`. Then commit.

## Assumptions
- The user replied "proceed" to the list of questions. Thus all the recommendations apply.
- Links that open Zillow are sufficient. Doorstep does not show the listings.
- Zillow accepts `mapBounds` with no region or search term. The source is third-party documents, and nobody has tested it for this plan. Step 2 tests it.
- Many small hexagons will have no listings. The user can zoom out on the Zillow map.
- The "Rent prices" non-goal in `docs/plan.md` stays, because Doorstep only links to Zillow.

## Open Questions
- Does Zillow keep a very small map area (about 150 m), or does it zoom out? Step 2 gives the answer.
- Does the rent URL also need a `filterState` value in the JSON? Step 2 gives the answer.

## Status
Done, except step 2. The user told us to add the links but did not report a result for the four test URLs. Thus nobody has confirmed the Zillow URL format in a real browser.

## Summary
- `zillow.ts` builds the URL, and `cellBounds` gives the rectangle around a hexagon.
- The detail panel shows "For rent" and "For sale" for each selected hexagon, also when no amenity and no avoid type is selected.
- A headless check at 1280 px and 375 px confirmed the links, the bounds for both hexagon sizes, and no request to Zillow before a click. The check blocked the Zillow pages.
