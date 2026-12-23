import h3

from amenities import AMENITY_TYPES
from build_hexes import DISTANCE_CAP_METERS, build_hex_rows

MISSION_LAT, MISSION_LON = 37.7599, -122.4148


def test_row_has_cell_and_one_distance_per_amenity() -> None:
    cell = h3.latlng_to_cell(MISSION_LAT, MISSION_LON, 9)
    lat, lon = h3.cell_to_latlng(cell)
    places = [("Cafe At Center", "coffee", lon, lat)]
    [row] = build_hex_rows([cell], places)
    assert row[0] == cell
    assert len(row) == 1 + len(AMENITY_TYPES)
    coffee_index = 1 + AMENITY_TYPES.index("coffee")
    assert row[coffee_index] == 0


def test_missing_amenity_gets_the_cap() -> None:
    cell = h3.latlng_to_cell(MISSION_LAT, MISSION_LON, 9)
    [row] = build_hex_rows([cell], [])
    assert row[1:] == [DISTANCE_CAP_METERS] * len(AMENITY_TYPES)


def test_no_cells_gives_no_rows() -> None:
    assert build_hex_rows([], [("Gym", "gym", MISSION_LON, MISSION_LAT)]) == []
