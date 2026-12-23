import gzip
import json

import h3
import numpy as np

from build_addresses import (
    QUANT_MAX,
    cell_bbox,
    chunk_order,
    chunk_text,
    display_city,
    display_street,
    encode_chunk,
    street_index,
    write_chunk,
)


def test_display_street_keeps_ordinals_lowercase() -> None:
    assert display_street("21ST ST") == "21st St"
    assert display_street("MISSION BAY BLVD N") == "Mission Bay Blvd N"
    assert display_street("O'FARRELL  ST") == "O'Farrell St"
    assert display_street("KING'S CT") == "King's Ct"
    assert display_street("") == ""


def test_display_street_drops_leading_zeros_of_ordinals() -> None:
    assert display_street("01ST ST") == "1st St"
    assert display_street("0 ST") == "0 St"


def test_display_city_normalizes_case_and_drops_area_codes() -> None:
    assert display_city("SAN JOSE") == "San Jose"
    assert display_city("Oakland") == "Oakland"
    assert display_city("32") == ""


def test_chunk_order_sorts_numbers_as_numbers() -> None:
    numbers = ["100", "9", "9A", "20"]
    streets = ["A St"] * 4
    cities = ["X"] * 4
    order = chunk_order(numbers, streets, cities)
    assert [numbers[i] for i in order] == ["9", "9A", "20", "100"]


def test_chunk_order_groups_by_city_then_street() -> None:
    order = chunk_order(["1", "1", "1"], ["B St", "A St", "A St"], ["Y", "Y", "X"])
    assert order == [2, 1, 0]


def test_encode_chunk_layout_and_quantization() -> None:
    bbox = (-122.0, 37.0, -121.0, 38.0)
    lon = np.array([-122.0, -121.5, -121.0])
    lat = np.array([37.0, 37.25, 38.0])
    codes = np.arange(8 * 3, dtype=np.uint8).reshape(8, 3)
    payload = encode_chunk(lon, lat, codes, bbox)
    assert len(payload) == 3 * (2 + 2 + 8)
    lon_q = np.frombuffer(payload[:6], "<u2")
    lat_q = np.frombuffer(payload[6:12], "<u2")
    assert lon_q.tolist() == [0, 32768, QUANT_MAX]
    assert lat_q.tolist() == [0, 16384, QUANT_MAX]
    assert np.frombuffer(payload[12:], np.uint8).reshape(8, 3).tolist() == (
        codes.tolist()
    )


def test_encode_chunk_clamps_points_outside_the_box() -> None:
    payload = encode_chunk(
        np.array([-123.0]), np.array([39.0]), np.zeros((8, 1)), (-122, 37, -121, 38)
    )
    assert np.frombuffer(payload[:4], "<u2").tolist() == [0, QUANT_MAX]


def test_chunk_text_stores_each_name_once() -> None:
    text = chunk_text(["1", "2", "3"], ["A St", "B St", "A St"], ["X", "X", "X"])
    assert text == {
        "streets": ["A St", "B St"],
        "cities": ["X"],
        "number": ["1", "2", "3"],
        "street": [0, 1, 0],
        "city": [0, 0, 0],
    }


def test_street_index_lists_every_chunk_of_a_street() -> None:
    index = street_index(
        [(["A St", "B St"], ["X", "X"]), (["A St", "A St"], ["X", "Y"])]
    )
    assert index == {
        "cities": ["X", "Y"],
        "streets": [["A St", 0, [0, 1]], ["A St", 1, [1]], ["B St", 0, [0]]],
    }


def test_street_index_with_no_chunks() -> None:
    assert street_index([]) == {"cities": [], "streets": []}


def test_cell_bbox_contains_the_cell_center() -> None:
    cell = h3.latlng_to_cell(37.76, -122.41, 6)
    west, south, east, north = cell_bbox(cell)
    lat, lon = h3.cell_to_latlng(cell)
    assert west < lon < east
    assert south < lat < north


def test_write_chunk_sorts_binary_and_text_the_same_way(tmp_path) -> None:
    cell = h3.latlng_to_cell(37.76, -122.41, 6)
    lat, lon = h3.cell_to_latlng(cell)
    codes = np.zeros((8, 2), dtype=np.uint8)
    codes[0] = [50, 7]
    summary = write_chunk(
        tmp_path,
        cell,
        np.array([lon, lon]),
        np.array([lat, lat]),
        codes,
        (["20", "3"], ["A St", "A St"], ["X", "X"]),
    )
    assert summary["count"] == 2
    text = json.loads((tmp_path / f"{cell}.json").read_text())
    assert text["number"] == ["3", "20"]
    payload = gzip.decompress((tmp_path / f"{cell}.bin.gz").read_bytes())
    assert np.frombuffer(payload[8:], np.uint8)[:2].tolist() == [7, 50]
