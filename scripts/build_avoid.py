import gzip
import json
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

import h3
import numpy as np
import shapely
from shapely.geometry.base import BaseGeometry

from avoid import (
    AVOID_TYPES,
    freeway_name,
    is_active_site,
    is_airport,
    is_nightlife,
    is_unpleasant_plant,
    surface_parts,
)
from build_hexes import cell_centers
from geo import project
from overture import (
    BAY_AREA_BBOX,
    DATA_DIR,
    OVERTURE_RELEASE,
    bbox_where_clause,
    connect,
    theme_path,
)

MAX_AVOID_METERS = 5000
# One byte for each distance: 50 m steps up to 5000 m, and one code for "too far".
# A finer step makes the file much larger, and the hexagon itself is 66 m.
DISTANCE_STEP_METERS = 50
TOO_FAR_CODE = MAX_AVOID_METERS // DISTANCE_STEP_METERS + 1
UNNAMED = ""

AVOID_FILE_FOR_HEX_FILE = {"hexes": "avoid", "hexes-r9": "avoid-r9"}

# A site just outside the area can still be too close to a hexagon inside it.
# 0.06 degrees is more than 5 km in both directions.
SEARCH_MARGIN_DEGREES = 0.06

# A name and a shape in projected meters.
Site = tuple[str | None, BaseGeometry]


def search_area() -> str:
    west, south, east, north = BAY_AREA_BBOX
    margin = SEARCH_MARGIN_DEGREES
    return bbox_where_clause(
        (west - margin, south - margin, east + margin, north + margin)
    )


def fetch(theme: str, feature_type: str, columns: str, condition: str) -> list[tuple]:
    query = f"""
        SELECT ST_AsWKB(geometry), names.primary, {columns}
        FROM read_parquet('{theme_path(theme, feature_type)}', hive_partitioning = 1)
        WHERE {search_area()} AND {condition}
    """
    return connect().sql(query).fetchall()


def project_wkb(wkb: bytes) -> BaseGeometry:
    return shapely.transform(shapely.from_wkb(bytes(wkb)), project)


def query_airports() -> list[Site]:
    rows = fetch("base", "infrastructure", "class", "subtype = 'airport'")
    return [
        (name, project_wkb(wkb)) for wkb, name, kind in rows if is_airport(kind, name)
    ]


def query_power_plants() -> list[Site]:
    source = "element_at(source_tags, 'plant:source')[1]"
    if_plant = "subtype = 'power' AND class = 'plant'"
    rows = fetch("base", "infrastructure", source, if_plant)
    return [
        (name, project_wkb(wkb))
        for wkb, name, source in rows
        if is_unpleasant_plant(source)
    ]


def query_freeways() -> list[Site]:
    condition = "class = 'motorway' AND subclass IS DISTINCT FROM 'link'"
    rows = fetch("transportation", "segment", "routes, road_flags", condition)
    return [
        (freeway_name(routes, name), part)
        for wkb, name, routes, flags in rows
        for part in surface_parts(project_wkb(wkb), flags)
    ]


def query_rail_tracks() -> list[Site]:
    condition = (
        "subtype = 'rail' AND class IN ('standard_gauge', 'light_rail', 'subway')"
    )
    rows = fetch("transportation", "segment", "rail_flags", condition)
    return [
        (name, part)
        for wkb, name, flags in rows
        for part in surface_parts(project_wkb(wkb), flags)
    ]


def query_land_use(classes: str) -> list[Site]:
    rows = fetch("base", "land_use", "class", f"class IN ({classes})")
    return [(name, project_wkb(wkb)) for wkb, name, _ in rows if is_active_site(name)]


def query_nightlife() -> list[Site]:
    columns = "basic_category, confidence, operating_status"
    rows = fetch("places", "place", columns, "basic_category IN ('bar', 'dance_club')")
    return [
        (name, project_wkb(wkb))
        for wkb, name, category, confidence, status in rows
        if is_nightlife(category, confidence, status)
    ]


SCHOOL_AMENITIES = {"elementary_school", "high_school"}


def read_schools() -> list[Site]:
    places = json.loads((DATA_DIR / "places.json").read_text())["places"]
    schools = [
        (name, lon, lat) for name, kind, lon, lat in places if kind in SCHOOL_AMENITIES
    ]
    points = shapely.points(project(np.array([place[1:] for place in schools])))
    return [(place[0], point) for place, point in zip(schools, points, strict=True)]


SITE_QUERIES: dict[str, Callable[[], list[Site]]] = {
    "airport": query_airports,
    "power_plant": query_power_plants,
    "freeway": query_freeways,
    "rail_track": query_rail_tracks,
    "industrial": lambda: query_land_use("'industrial'"),
    "landfill": lambda: query_land_use("'landfill', 'quarry'"),
    "school": read_schools,
    "nightlife": query_nightlife,
}


def nearest_sites(
    origins: np.ndarray, sites: list[Site]
) -> tuple[np.ndarray, list[str]]:
    codes = np.full(len(origins), TOO_FAR_CODE, dtype=np.uint8)
    names = [UNNAMED] * len(origins)
    if len(origins) == 0 or len(sites) == 0:
        return codes, names
    tree = shapely.STRtree([shape for _, shape in sites])
    (origin_indexes, site_indexes), distances = tree.query_nearest(
        shapely.points(origins),
        max_distance=MAX_AVOID_METERS,
        return_distance=True,
        all_matches=False,
    )
    # Round down: a hexagon must never look farther from a site than it is.
    codes[origin_indexes] = np.floor(distances / DISTANCE_STEP_METERS)
    for origin_index, site_index in zip(origin_indexes, site_indexes, strict=True):
        names[origin_index] = sites[site_index][0] or UNNAMED
    return codes, names


def index_names(columns: list[list[str]]) -> tuple[list[str], np.ndarray]:
    unique = sorted({name for column in columns for name in column} | {UNNAMED})
    positions = {name: index for index, name in enumerate(unique)}
    indexes = [[positions[name] for name in column] for column in columns]
    return unique, np.array(indexes, dtype="<u2")


def read_cells(hex_file: str) -> list[str]:
    # Take the ids from the hexagon file, so both files have the same cell order.
    count = json.loads((DATA_DIR / f"{hex_file}.json").read_text())["count"]
    payload = gzip.decompress((DATA_DIR / f"{hex_file}.bin.gz").read_bytes())
    halves = np.frombuffer(payload[: 8 * count], dtype="<u4").astype(np.uint64)
    ids = (halves[count:] << np.uint64(32)) | halves[:count]
    return [h3.int_to_str(int(cell_id)) for cell_id in ids]


def query_all_sites() -> dict[str, list[Site]]:
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {kind: executor.submit(SITE_QUERIES[kind]) for kind in AVOID_TYPES}
        return {kind: future.result() for kind, future in futures.items()}


def write_avoid_file(
    avoid_file: str, cells: list[str], sites: dict[str, list[Site]]
) -> None:
    origins = project(cell_centers(cells))
    results = [nearest_sites(origins, sites[kind]) for kind in AVOID_TYPES]
    names, name_indexes = index_names([column for _, column in results])
    payload = b"".join(codes.tobytes() for codes, _ in results) + name_indexes.tobytes()
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    (DATA_DIR / f"{avoid_file}.bin.gz").write_bytes(compressed)
    meta = {
        "release": OVERTURE_RELEASE,
        "types": list(AVOID_TYPES),
        "count": len(cells),
        "distanceStep": DISTANCE_STEP_METERS,
        "tooFarCode": TOO_FAR_CODE,
        "names": names,
    }
    text = json.dumps(meta, separators=(",", ":"), ensure_ascii=False)
    (DATA_DIR / f"{avoid_file}.json").write_text(text)
    size = len(compressed) / 1e6
    print(f"Wrote {len(cells):,} hexes to {avoid_file} ({size:.2f} MB gzip)")
    for kind, (codes, _) in zip(AVOID_TYPES, results, strict=True):
        near = np.count_nonzero(codes < 1000 // DISTANCE_STEP_METERS)
        print(f"{kind:>12}: {len(sites[kind]):>6,} sites, {near:,} hexes within 1 km")


def main() -> None:
    sites = query_all_sites()
    for hex_file, avoid_file in AVOID_FILE_FOR_HEX_FILE.items():
        write_avoid_file(avoid_file, read_cells(hex_file), sites)


if __name__ == "__main__":
    main()
