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

H3_RESOLUTION = 9
MAX_RADIUS_METERS = 1500
# One meter past the largest radius that the UI offers, so "too far" is a
# single sentinel value and the file stays small.
DISTANCE_CAP_METERS = MAX_RADIUS_METERS + 1

Place = tuple[str, str, float, float]
HexRow = list[str | int]


def query_building_cells() -> list[str]:
    connection = connect()
    connection.sql("INSTALL h3 FROM community; LOAD h3;")
    buildings = theme_path("buildings", "building")
    query = f"""
        SELECT DISTINCT h3_h3_to_string(h3_latlng_to_cell(
            (bbox.ymin + bbox.ymax) / 2, (bbox.xmin + bbox.xmax) / 2, {H3_RESOLUTION}))
        FROM read_parquet('{buildings}', hive_partitioning = 1)
        WHERE {bbox_where_clause(BAY_AREA_BBOX)}
    """
    return sorted(cell for (cell,) in connection.sql(query).fetchall())


def cell_centers(cells: list[str]) -> np.ndarray:
    centers = [h3.cell_to_latlng(cell) for cell in cells]
    return np.array([(lon, lat) for lat, lon in centers]).reshape(-1, 2)


def build_hex_rows(cells: list[str], places: list[Place]) -> list[HexRow]:
    origins = cell_centers(cells)
    distance_columns = [
        nearest_distances(
            origins,
            np.array(
                [(lon, lat) for _, kind, lon, lat in places if kind == amenity]
            ).reshape(-1, 2),
            DISTANCE_CAP_METERS,
        )
        for amenity in AMENITY_TYPES
    ]
    return [
        [cell, *(int(column[index]) for column in distance_columns)]
        for index, cell in enumerate(cells)
    ]


def main() -> None:
    places_file = json.loads((DATA_DIR / "places.json").read_text())
    places = [tuple(place) for place in places_file["places"]]
    cells = query_building_cells()
    rows = build_hex_rows(cells, places)
    output = {
        "release": OVERTURE_RELEASE,
        "resolution": H3_RESOLUTION,
        "amenities": list(AMENITY_TYPES),
        "distanceCap": DISTANCE_CAP_METERS,
        "hexes": rows,
    }
    path = DATA_DIR / "hexes.json"
    path.write_text(json.dumps(output, separators=(",", ":")))
    print(f"Wrote {len(rows):,} hexes to {path} ({path.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
