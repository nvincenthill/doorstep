# Assignment: build a product on Overture Maps data

Overture Maps publishes free, open map data for the entire planet — places, buildings, roads, addresses, boundaries.

Build a web app product on top of this data. Anything you want.

That's the whole prompt — the vagueness is the point. The map behind this card is our example: San Francisco's 43k places, extracted once and shipped as one small file. Yours should be your own idea, for a real user problem.

## Requirements
- A deployed web app we can open in a browser — Render's free tier works; any free host is fine.
- Meaningfully uses Overture data and is interesting to you or others.
- Any stack, AI tools included.
- No deadline.

## Getting the data
- Browse it first at explore.overturemaps.org — no account, no key.
- Grab a slice: `pip install overturemaps`, then download a bounding box as GeoJSON.
- Or query the cloud-hosted GeoParquet directly with DuckDB. Docs: docs.overturemaps.org.

## Deliverables
- The deployed URL.
- The repo, including any data-extraction scripts.
- A short README: the one-sentence pitch, why you chose it, key trade-offs and cuts.

## Evaluation
- Product sense — Would someone use it?
- UX & craft — Would they know how to use it?
- Engineering quality — When used, does it work?
- Judgment — Don't just tell Claude to build something cool.

If something is ambiguous or truly blocked: email michael@valid.co
