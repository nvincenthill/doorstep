# More amenities, a distance for each, and a calmer sidebar

## Facts from the code and the data
- There are 8 amenities in a fixed order (`AMENITY_TYPES` and `AMENITIES`). The hex, address and meta files store one byte for each amenity in that order. Each new amenity adds 1 byte to each hex and to each address (about +0.2 MB gzip for the hexes and +1.5 MB for the address chunks).
- `Selection` has one `radius`, and `thresholds()` and `metExpression()` use it for every amenity. A distance for each amenity is a small change there.
- The sidebar has 5 stacked blocks: search, an 8-chip grid with a slider, an 8-checkbox avoid grid with a slider, the summary, and the footnote. Each new amenity adds a chip.
- Candidates in Overture (Bay Area, confidence ≥ 0.5): restaurant 41.6k, bank 4.3k, convenience store 2.7k, preschool 2.4k, hospital 1.3k, community center 650, swimming pool 645, farmers market 615, dog park 301 (counted as "park" now), playground 452 (too few to trust).

## Amenities (your choice): 19 in total
- Keep: grocery, gym, coffee, park, pharmacy, rail station, library.
- Split "school" into "elementary school" and "high school". Middle schools go with elementary schools, because many Bay Area schools are K–8.
- Add: restaurant, bank, convenience store, childcare and preschool, doctor or urgent care, farmers market, swimming pool, dog park (split from park), movie theater, bar.
- The pipeline rules go in `scripts/amenities.py` with tests. Then a full data rebuild: about 3 min.
- Size: an address grows from 12 to 23 bytes. The address chunks grow from about 24 MB to about 40 MB gzip, and the largest chunk from 0.8 MB to about 1.4 MB. If that is too slow on a phone, the step after this plan is to load only the bytes of the selected amenities.

## The same place in both lists
- Today a click on "School" in one list removes it from the other list. After the split, the avoid type "school" pairs with both school amenities, and the avoid type "bar or nightclub" pairs with "bar".
- A map `AVOID_PAIRS` in `selection.ts` holds these pairs, and `selectAmenity` and `selectAvoidType` use it. Tests cover each pair.

## Distance for each amenity
- The "Walk up to" slider stays as the default for all amenities.
- Each selected amenity can have its own distance, which replaces the default for that amenity only. A "Reset" link removes it.
- `Selection.radiusOverrides: Readonly<Partial<Record<Amenity, number>>>` and `radiusFor(selection, amenity)`. The scoring, the GPU expression and the detail rows all use `radiusFor`.

## Sidebar layout
- Selected amenities show as a list of rows: an icon, a name and a distance ("500 m", or "300 m" in the accent color when it has its own distance). A click on a row opens a small slider in the row. Only one row is open at a time.
- An "+ Add amenity" button opens a sheet with all 19 amenities in 4 groups: Daily needs, Health and family, Outdoors and fitness, Going out (restaurant, coffee, bar, movie theater). The selected ones have a check mark.
- "Places to avoid" becomes one collapsed row with a count ("2 selected · 1 km"). It opens when you click it.
- The summary sticks to the bottom of the sidebar, so the result is always in view.
- The footnote and "How distances work" move into an "i" button in the header.
- Phone: the same rows in the bottom sheet. The "Add" sheet fills the screen.

## Shareable URL (your answer 2)
- The page URL holds the selection: the amenities, the default distance, each amenity's own distance, the avoid types and their distance, for example `#a=grocery,coffee:300,park&r=500&x=freeway&xr=1000`.
- The app reads the URL on load and updates it with `history.replaceState` on each change, so the back button does not fill with slider steps. A bad or unknown value falls back to the defaults.

## Order (your answer 3)
- I start only after the commute session tells me that its work is committed. It edits the same files (amenities, scoring, panel, sidebar markup).

## Steps (each one verified and committed)
- [x] 1. Pipeline: the new and split amenities, their tests, a full rebuild, and `build_avoid.py` again.
  - Prepared (not committed): the rules in `scripts/amenities.py` and their tests (pytest: 101 passed). A dry run gives grocery 4,304, convenience 2,682, pharmacy 1,456, bank 4,260, farmers market 615, rail station 544, doctor 5,576, childcare 4,198, elementary school 3,218, high school 819, library 818, park 6,660, dog park 301, gym 5,795, swimming pool 476, restaurant 54,184, coffee 6,595, bar 3,967, movie theater 399.
  - Doctor: primary care, urgent care, emergency care, hospitals and pediatric clinics. The 5,740 "doctors_office" places are left out, because most are specialists.
  - Rebuilt after the commute commit. The cell order did not change, so the commute data did not need a rebuild. `build_avoid.py` now reads both school amenities, and its files did not change.
  - Size: `hexes.bin.gz` grew from 1.76 MB to 3.1 MB gzip, and the address chunks from 24 MB to 37 MB. The estimate in this plan was too low. To keep the first load fast, `places.json` (1.6 MB gzip, 54k restaurants) now loads after the map shows.
- [x] 2. App data: the new amenities in `amenities.ts`, their icons and labels, the `AVOID_PAIRS` rule, and the format tests.
- [x] 3. A distance for each amenity in `Selection`, the scoring and the detail panel, with tests.
  - `radiusOverrides` and `radiusFor` in `scoring.ts`, and `setAmenityRadius` in `selection.ts`. A removed amenity forgets its limit. The detail row shows "Coffee · up to 300 m" for an own limit.
  - The test fixture now takes named distances, so the tests do not depend on the amenity order.
- [x] 4. Sidebar: amenity rows, the "Add" sheet, the collapsed avoid row, the sticky summary and the info button.
  - `amenity-list.ts` builds the rows again only when the list or the open row changes, so a slider keeps its drag. An own limit shows as an accent pill, and the default slider hint says "The others".
  - "Places to avoid" and "Commute" are `<details>` sections with a short state in the title ("1 selected · 1.0 km", "Transit · 30 min").
  - The "Add" sheet and the info sheet are native `<dialog>` elements (focus stays inside, Escape closes). On a phone they fill the screen.
  - Change from the plan: on a phone the summary is not sticky. It goes first, under the header, because a sticky summary covered most of the short bottom sheet.
  - The Overture credit is now also in the map credit line, because the footer moved into the info sheet.
- [x] 5. The selection in the URL, with tests for the parse and the write.
  - `url-state.ts`: `selectionToHash` and `selectionFromHash`. A bad part of a link falls back to its default, and the good parts stay. A place to avoid wins over its paired amenity. The work address is never in the URL.
  - Checked in a browser: a link opens its rows, own limits and the avoid section, and four changes added no history steps.
  - A change of only the `#` part in an open tab does not apply the new link. A new tab or a reload does.
- [x] 6. A check at desktop and phone width in both themes, then the README and the docs.
  - Checked with screenshots at 1400 × 900 and 390 × 844 in both themes: the rows, an open row with its own limit, the "Add" sheet, the info sheet, a shared link and the address search. No errors in the console.
  - The README and `docs/plan.md` describe the 19 amenities, the own limits and the shared URL.


## Status
Done. Nothing is pushed.

Summary: there are 19 amenities. "School" is now elementary and high school, dog parks are their own type, and 10 types are new. Each selected amenity is a row in "Near home", and a click on a row sets its own walk limit. An "Add" sheet in four groups adds the others. "Places to avoid" and "Commute" fold away. On a desktop the result stays in view at the bottom, and on a phone it sits at the top of the sheet. The page URL holds the filters, so a search can be shared. The data grew: the hex file is 3.1 MB gzip and the address chunks 37 MB, so the place names now load after the map shows.
