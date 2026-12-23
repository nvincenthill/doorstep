import h3
import numpy as np
import shapely

from amenities import AMENITY_TYPES
from build_hexes import encode_address_counts, encode_hexes, hex_codes, walk_codes
from build_network import build_network
from geo import METERS_PER_DEGREE_LAT
from walk import TOO_FAR_CODE

MISSION_LAT, MISSION_LON = 37.7599, -122.4148
COFFEE = AMENITY_TYPES.index("coffee")
GROCERY = AMENITY_TYPES.index("grocery")
DEG = 1 / METERS_PER_DEGREE_LAT


def mission_cell() -> str:
    return h3.latlng_to_cell(MISSION_LAT, MISSION_LON, 10)


def street_network():
    """One street north from the Mission cell center, 300 m long."""
    lat, lon = h3.cell_to_latlng(mission_cell())
    line = shapely.LineString([(lon, lat), (lon, lat + 300 * DEG)])
    rows = [("residential", False, ["a", "b"], [0.0, 1.0], shapely.to_wkb(line))]
    return build_network(rows), lat, lon


def test_walk_codes_have_one_row_for_each_amenity() -> None:
    network, lat, lon = street_network()
    places = [("Cafe", "coffee", lon, lat + 200 * DEG)]
    [codes] = walk_codes(network, places, [np.array([[lon, lat]])])
    assert codes.shape == (len(AMENITY_TYPES), 1)
    assert codes[COFFEE, 0] == 20
    assert codes[GROCERY, 0] == TOO_FAR_CODE


def test_walk_codes_for_several_point_sets() -> None:
    network, lat, lon = street_network()
    places = [("Cafe", "coffee", lon, lat)]
    near, far = walk_codes(
        network,
        places,
        [np.array([[lon, lat]]), np.array([[lon, lat + 100 * DEG]] * 2)],
    )
    assert near[COFFEE].tolist() == [0]
    assert far[COFFEE].tolist() == [10, 10]


def test_hex_codes_use_the_address_median() -> None:
    address_cells = np.array([0, 0, 0, -1])
    address_codes = np.array([[5, 50, 9, 0]], dtype=np.uint8)
    center_codes = np.array([[70, 80]], dtype=np.uint8)
    result = hex_codes(address_cells, address_codes, center_codes)
    assert result.tolist() == [[9, 80]]


def test_hex_codes_with_no_addresses_keep_the_centers() -> None:
    center_codes = np.array([[1, 2], [3, 4]], dtype=np.uint8)
    no_cells = np.zeros(0, dtype=np.int64)
    no_codes = np.zeros((2, 0), dtype=np.uint8)
    assert hex_codes(no_cells, no_codes, center_codes).tolist() == [[1, 2], [3, 4]]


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


def test_address_counts_skip_addresses_outside_the_grid() -> None:
    payload = encode_address_counts(np.array([0, 2, 2, -1, 2]), 4)
    assert np.frombuffer(payload, "<u2").tolist() == [1, 0, 3, 0]


def test_address_counts_saturate_at_the_16_bit_limit() -> None:
    payload = encode_address_counts(np.zeros(70_000, dtype=np.int64), 1)
    assert np.frombuffer(payload, "<u2").tolist() == [65535]
