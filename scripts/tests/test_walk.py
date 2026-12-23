import numpy as np

from walk import TOO_FAR_CODE, cell_positions, median_by_cell, meters_to_codes


def test_meters_to_codes_rounds_to_ten_meter_steps() -> None:
    codes = meters_to_codes(np.array([0.0, 14.9, 15.1, 1500.0]))
    assert codes.tolist() == [0, 1, 2, 150]


def test_meters_past_the_radius_and_infinity_are_too_far() -> None:
    codes = meters_to_codes(np.array([1600.0, 99_999.0, np.inf]))
    assert codes.tolist() == [TOO_FAR_CODE] * 3


def test_median_by_cell_takes_the_lower_middle() -> None:
    cells = np.array([0, 0, 0, 2, 2, 2, 2])
    codes = np.array([9, 1, 5, 40, 10, 30, 20], dtype=np.uint8)
    medians, has_address = median_by_cell(cells, codes, 3)
    assert medians.tolist() == [5, TOO_FAR_CODE, 20]
    assert has_address.tolist() == [True, False, True]


def test_median_by_cell_with_no_addresses() -> None:
    medians, has_address = median_by_cell(
        np.zeros(0, dtype=np.int64), np.zeros(0, dtype=np.uint8), 2
    )
    assert medians.tolist() == [TOO_FAR_CODE, TOO_FAR_CODE]
    assert not has_address.any()


def test_cell_positions_marks_missing_ids() -> None:
    cells = np.array([10, 20, 30], dtype=np.uint64)
    ids = np.array([20, 5, 30, 99], dtype=np.uint64)
    assert cell_positions(ids, cells).tolist() == [1, -1, 2, -1]


def test_cell_positions_with_no_cells() -> None:
    ids = np.array([1], dtype=np.uint64)
    assert cell_positions(ids, np.zeros(0, dtype=np.uint64)).tolist() == [-1]
