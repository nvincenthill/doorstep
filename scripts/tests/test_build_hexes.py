import h3
import numpy as np

from amenities import AMENITY_TYPES
from build_hexes import TOO_FAR_CODE, distance_codes, encode_hexes

MISSION_LAT, MISSION_LON = 37.7599, -122.4148
COFFEE = AMENITY_TYPES.index("coffee")


def mission_cell() -> str:
    return h3.latlng_to_cell(MISSION_LAT, MISSION_LON, 10)


def test_codes_have_one_row_for_each_amenity() -> None:
    cell = mission_cell()
    lat, lon = h3.cell_to_latlng(cell)
    codes = distance_codes([cell], [("Cafe At Center", "coffee", lon, lat)])
    assert codes.shape == (len(AMENITY_TYPES), 1)
    assert codes[COFFEE, 0] == 0


def test_codes_use_ten_meter_steps() -> None:
    cell = mission_cell()
    lat, lon = h3.cell_to_latlng(cell)
    # About 111 m north of the center.
    codes = distance_codes([cell], [("Cafe", "coffee", lon, lat + 0.001)])
    assert codes[COFFEE, 0] == 11


def test_missing_amenity_gets_the_too_far_code() -> None:
    codes = distance_codes([mission_cell()], [])
    assert codes[:, 0].tolist() == [TOO_FAR_CODE] * len(AMENITY_TYPES)


def test_encode_layout_round_trips() -> None:
    cells = sorted([mission_cell(), h3.latlng_to_cell(37.8, -122.27, 10)])
    codes = np.arange(len(AMENITY_TYPES) * 2, dtype=np.uint8).reshape(-1, 2)
    payload = encode_hexes(cells, codes)
    count = len(cells)
    assert len(payload) == count * (8 + len(AMENITY_TYPES))
    low = np.frombuffer(payload[: 4 * count], dtype="<u4")
    high = np.frombuffer(payload[4 * count : 8 * count], dtype="<u4")
    ids = (high.astype(np.uint64) << np.uint64(32)) | low.astype(np.uint64)
    assert [h3.int_to_str(int(cell_id)) for cell_id in ids] == cells
    decoded = np.frombuffer(payload[8 * count :], dtype=np.uint8).reshape(-1, count)
    assert decoded.tolist() == codes.tolist()


def test_encode_no_cells() -> None:
    empty = np.zeros((len(AMENITY_TYPES), 0), dtype=np.uint8)
    assert encode_hexes([], empty) == b""
