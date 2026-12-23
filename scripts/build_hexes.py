import gzip
import json

import h3
import numpy as np

from amenities import AMENITY_TYPES
from geo import nearest_distances
from overture import (
    BAY_AREA_BBOX,
    DATA_DIR,
    OVERTURE_RELEASE,
    bbox_where_clause,
    connect,
    theme_path,
)

# Resolution 10 (edge of about 66 m) is the detail grid. Resolution 9 (about
# 175 m) is the grid for the zoomed-out map, where a 66 m hex is only a few
# pixels wide and 382k of them would use too much browser memory.
DETAIL_RESOLUTION = 10
OVERVIEW_RESOLUTION = 9
# The detail file keeps its original name, so files aligned to its cell order
# stay valid.
OUTPUT_NAMES = {DETAIL_RESOLUTION: "hexes", OVERVIEW_RESOLUTION: "hexes-r9"}
MAX_RADIUS_METERS = 1500
# One byte for each distance: 10 m steps up to 1500 m, and one code past the
# largest radius for "too far". The ±5 m error is small next to a 66 m hex.
DISTANCE_STEP_METERS = 10
TOO_FAR_CODE = MAX_RADIUS_METERS // DISTANCE_STEP_METERS + 1

Place = tuple[str, str, float, float]


def query_building_cells() -> dict[int, list[str]]:
    connection = connect()
    connection.sql("INSTALL h3 FROM community; LOAD h3;")
    buildings = theme_path("buildings", "building")
    query = f"""
        WITH centroids AS (
            SELECT
                (bbox.ymin + bbox.ymax) / 2 AS lat,
                (bbox.xmin + bbox.xmax) / 2 AS lon
            FROM read_parquet('{buildings}', hive_partitioning = 1)
            WHERE {bbox_where_clause(BAY_AREA_BBOX)}
        )
        SELECT DISTINCT
            h3_h3_to_string(h3_latlng_to_cell(lat, lon, {DETAIL_RESOLUTION})),
            h3_h3_to_string(h3_latlng_to_cell(lat, lon, {OVERVIEW_RESOLUTION}))
        FROM centroids
    """
    rows = connection.sql(query).fetchall()
    return {
        DETAIL_RESOLUTION: sorted({detail for detail, _ in rows}),
        OVERVIEW_RESOLUTION: sorted({overview for _, overview in rows}),
    }


def cell_centers(cells: list[str]) -> np.ndarray:
    centers = [h3.cell_to_latlng(cell) for cell in cells]
    return np.array([(lon, lat) for lat, lon in centers]).reshape(-1, 2)


def distance_codes(cells: list[str], places: list[Place]) -> np.ndarray:
    origins = cell_centers(cells)
    cap = TOO_FAR_CODE * DISTANCE_STEP_METERS
    columns = [
        nearest_distances(
            origins,
            np.array(
                [(lon, lat) for _, kind, lon, lat in places if kind == amenity]
            ).reshape(-1, 2),
            cap,
        )
        for amenity in AMENITY_TYPES
    ]
    meters = np.array(columns).reshape(len(AMENITY_TYPES), len(cells))
    return np.rint(meters / DISTANCE_STEP_METERS).astype(np.uint8)


def encode_hexes(cells: list[str], codes: np.ndarray) -> bytes:
    # Column layout (all cell ids, then one block for each amenity) compresses
    # far better than rows, because sorted ids and nearby distances repeat.
    ids = np.array([h3.str_to_int(cell) for cell in cells], dtype=np.uint64)
    low = (ids & np.uint64(0xFFFFFFFF)).astype("<u4")
    high = (ids >> np.uint64(32)).astype("<u4")
    return low.tobytes() + high.tobytes() + codes.astype(np.uint8).tobytes()


def write_resolution(resolution: int, cells: list[str], places: list[Place]) -> None:
    payload = encode_hexes(cells, distance_codes(cells, places))
    # Static hosts such as GitHub Pages do not compress binary files, so ship it
    # compressed. mtime=0 keeps the output the same from one run to the next.
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    name = OUTPUT_NAMES[resolution]
    (DATA_DIR / f"{name}.bin.gz").write_bytes(compressed)
    meta = {
        "release": OVERTURE_RELEASE,
        "resolution": resolution,
        "amenities": list(AMENITY_TYPES),
        "count": len(cells),
        "distanceStep": DISTANCE_STEP_METERS,
        "tooFarCode": TOO_FAR_CODE,
    }
    (DATA_DIR / f"{name}.json").write_text(json.dumps(meta, indent=2))
    print(
        f"Resolution {resolution}: {len(cells):,} hexes "
        f"({len(payload) / 1e6:.1f} MB raw, {len(compressed) / 1e6:.2f} MB gzip)"
    )


def main() -> None:
    places_file = json.loads((DATA_DIR / "places.json").read_text())
    places = [tuple(place) for place in places_file["places"]]
    for resolution, cells in query_building_cells().items():
        write_resolution(resolution, cells, places)


if __name__ == "__main__":
    main()
