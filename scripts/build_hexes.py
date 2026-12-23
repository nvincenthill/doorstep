import gzip
import json

import h3
import numpy as np

from amenities import AMENITY_TYPES
from build_addresses import CHUNK_RESOLUTION, write_address_chunks
from build_network import Network, build_network, query_segments
from geo import project
from network import distances_from_sources
from overture import (
    BAY_AREA_BBOX,
    DATA_DIR,
    OVERTURE_RELEASE,
    bbox_where_clause,
    connect,
    theme_path,
)
from walk import (
    DISTANCE_STEP_METERS,
    MAX_RADIUS_METERS,
    TOO_FAR_CODE,
    cell_positions,
    median_by_cell,
    meters_to_codes,
)

# Resolution 10 (edge of about 66 m) is the detail grid. Resolution 9 (about
# 175 m) is the grid for the zoomed-out map, where a 66 m hex is only a few
# pixels wide and 382k of them would use too much browser memory.
DETAIL_RESOLUTION = 10
OVERVIEW_RESOLUTION = 9
# The detail file keeps its original name, so files aligned to its cell order
# stay valid.
OUTPUT_NAMES = {DETAIL_RESOLUTION: "hexes", OVERVIEW_RESOLUTION: "hexes-r9"}
Place = tuple[str, str, float, float]


def h3_connection():
    connection = connect()
    connection.sql("INSTALL h3 FROM community; LOAD h3;")
    return connection


def query_building_cells() -> dict[int, list[str]]:
    connection = h3_connection()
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


def query_addresses() -> dict[str, np.ndarray]:
    """Each address once, with its text and its cell at each resolution.

    The units of one building share a number and a street, so they become one
    address at the mean of their points.
    """
    addresses = theme_path("addresses", "address")
    query = f"""
        WITH grouped AS (
            SELECT
                number,
                street,
                address_levels[2].value AS city,
                avg(ST_X(geometry)) AS lon,
                avg(ST_Y(geometry)) AS lat
            FROM read_parquet('{addresses}', hive_partitioning = 1)
            WHERE {bbox_where_clause(BAY_AREA_BBOX)}
                AND number IS NOT NULL
                AND street IS NOT NULL
                AND address_levels[2].value IS NOT NULL
            GROUP BY ALL
        )
        SELECT
            number,
            street,
            city,
            lon,
            lat,
            h3_latlng_to_cell(lat, lon, {DETAIL_RESOLUTION})
                AS cell_{DETAIL_RESOLUTION},
            h3_latlng_to_cell(lat, lon, {OVERVIEW_RESOLUTION})
                AS cell_{OVERVIEW_RESOLUTION},
            h3_latlng_to_cell(lat, lon, {CHUNK_RESOLUTION}) AS cell_{CHUNK_RESOLUTION}
        FROM grouped
        ORDER BY cell_{DETAIL_RESOLUTION}, lon, lat
    """
    return h3_connection().sql(query).fetchnumpy()


def place_points(places: list[Place], amenity: str) -> np.ndarray:
    points = [(lon, lat) for _, kind, lon, lat in places if kind == amenity]
    return np.array(points).reshape(-1, 2)


def walk_codes(
    network: Network, places: list[Place], point_sets: list[np.ndarray]
) -> list[np.ndarray]:
    """Walk distance codes (one row for each amenity) for each set of points."""
    snaps = [network.snapper.snap(project(points)) for points in point_sets]
    rows: list[list[np.ndarray]] = [[] for _ in point_sets]
    for amenity in AMENITY_TYPES:
        place_distance, place_nodes = network.snapper.snap(
            project(place_points(places, amenity))
        )
        node_distance = distances_from_sources(
            network.graph, place_distance, place_nodes, MAX_RADIUS_METERS
        )
        for row, (snap_distance, nodes) in zip(rows, snaps, strict=True):
            row.append(meters_to_codes(snap_distance + node_distance[nodes]))
    return [np.array(row).reshape(len(AMENITY_TYPES), -1) for row in rows]


def hex_codes(
    address_cells: np.ndarray, address_codes: np.ndarray, center_codes: np.ndarray
) -> np.ndarray:
    """The median address code in each hex, or the center code with no address."""
    inside = address_cells >= 0
    result = center_codes.copy()
    for amenity, codes in enumerate(address_codes):
        medians, has_address = median_by_cell(
            address_cells[inside], codes[inside], center_codes.shape[1]
        )
        result[amenity, has_address] = medians[has_address]
    return result


def encode_hexes(cells: list[str], codes: np.ndarray) -> bytes:
    # Column layout (all cell ids, then one block for each amenity) compresses
    # far better than rows, because sorted ids and nearby distances repeat.
    ids = np.array([h3.str_to_int(cell) for cell in cells], dtype=np.uint64)
    low = (ids & np.uint64(0xFFFFFFFF)).astype("<u4")
    high = (ids >> np.uint64(32)).astype("<u4")
    return low.tobytes() + high.tobytes() + codes.astype(np.uint8).tobytes()


def encode_address_counts(address_cells: np.ndarray, cell_count: int) -> bytes:
    """The number of addresses in each hex, as 16-bit counts in cell order."""
    counts = np.bincount(address_cells[address_cells >= 0], minlength=cell_count)
    return np.minimum(counts, np.iinfo(np.uint16).max).astype("<u2").tobytes()


def write_address_counts(address_cells: np.ndarray, cell_count: int) -> None:
    payload = encode_address_counts(address_cells, cell_count)
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    (DATA_DIR / "address-counts.bin.gz").write_bytes(compressed)


def write_resolution(resolution: int, cells: list[str], codes: np.ndarray) -> None:
    payload = encode_hexes(cells, codes)
    # Static hosts such as GitHub Pages do not compress binary files, so ship it
    # compressed. mtime=0 keeps the output the same from one run to the next.
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    name = OUTPUT_NAMES[resolution]
    (DATA_DIR / f"{name}.bin.gz").write_bytes(compressed)
    meta = {
        "release": OVERTURE_RELEASE,
        "resolution": resolution,
        "distance": "walk",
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
    cells = query_building_cells()
    addresses = query_addresses()
    network = build_network(query_segments(BAY_AREA_BBOX))
    address_points = np.column_stack((addresses["lon"], addresses["lat"]))
    resolutions = list(cells)
    address_codes, *center_codes = walk_codes(
        network,
        places,
        [address_points, *(cell_centers(cells[r]) for r in resolutions)],
    )
    for resolution, centers in zip(resolutions, center_codes, strict=True):
        sorted_ids = np.array([h3.str_to_int(c) for c in cells[resolution]], np.uint64)
        address_cells = cell_positions(
            addresses[f"cell_{resolution}"].astype(np.uint64), sorted_ids
        )
        codes = hex_codes(address_cells, address_codes, centers)
        write_resolution(resolution, cells[resolution], codes)
        if resolution == DETAIL_RESOLUTION:
            write_address_counts(address_cells, len(cells[resolution]))
    write_address_chunks(addresses, address_codes)


if __name__ == "__main__":
    main()
