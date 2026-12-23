# Decision Log

- 2026-12-23 11:55 — Scoped: a static app that shows where in the SF Bay Area all the selected amenities are within a radius. The script precomputes the nearest distance for each amenity type for each H3 res-9 hex, so the browser does only fast comparisons and the app needs no backend.
- 2026-12-23 11:55 — Area is the SF Bay Area, distance is straight-line, and the grain is a hex. The user chose these three options.
- 2026-12-23 11:55 — Keep only hexes that contain a building, because a hex with no buildings is not a place to live, and this keeps the data small.
- 2026-12-23 12:20 — Data probe on release 2026-12-16.0: 664k places and 3.68M buildings in 92k res-9 cells. The JSON is about 1.4 MB gzip in total, so a binary format is not necessary.
- 2026-12-23 12:20 — Grocery uses taxonomy values plus a brand allowlist, because Trader Joe's and Whole Foods are mostly tagged `specialty_foods_store`.
- 2026-12-23 12:20 — Transit means rail stations only, because Overture places has no bus stops.
- 2026-12-23 12:20 — Host is GitHub Pages with an Actions workflow: free, no extra account, and the repo is a deliverable anyway.
- 2026-12-23 12:02 — Slice 1 done: 30,540 amenity places (grocery 4,304; transit 574 is the smallest set). The classification runs in Python, not SQL, so that tests can cover it.
- 2026-12-23 12:10 — Slice 2 done: 91,991 hexes, hexes.json is 5.3 MB raw and 1.0 MB gzip. Spot checks match: Palo Alto University Ave is 514 m from Caltrain, Point Reyes has no rail, and Mt Diablo summit has only a park.
- 2026-12-23 12:10 — Commit the generated data files, because the static site serves them directly and they are small.
