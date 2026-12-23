import numpy as np

MAX_RADIUS_METERS = 1500
# One byte for each distance: 10 m steps up to 1500 m, and one code past the
# largest radius for "too far". The ±5 m error is small next to a 66 m hex.
DISTANCE_STEP_METERS = 10
TOO_FAR_CODE = MAX_RADIUS_METERS // DISTANCE_STEP_METERS + 1


def meters_to_codes(meters: np.ndarray) -> np.ndarray:
    capped = np.minimum(meters, TOO_FAR_CODE * DISTANCE_STEP_METERS)
    return np.rint(capped / DISTANCE_STEP_METERS).astype(np.uint8)


def median_by_cell(
    cell_index: np.ndarray, codes: np.ndarray, cell_count: int
) -> tuple[np.ndarray, np.ndarray]:
    """The median code of the addresses in each cell, and which cells have one.

    With an even count this takes the lower middle value, so at least half of
    the addresses in the hex are at or under the value shown.
    """
    order = np.lexsort((codes, cell_index))
    counts = np.bincount(cell_index, minlength=cell_count)
    starts = np.concatenate(([0], np.cumsum(counts)[:-1]))
    has_address = counts > 0
    medians = np.full(cell_count, TOO_FAR_CODE, dtype=np.uint8)
    middle = starts[has_address] + (counts[has_address] - 1) // 2
    medians[has_address] = codes[order][middle]
    return medians, has_address


def cell_positions(cell_ids: np.ndarray, sorted_cells: np.ndarray) -> np.ndarray:
    """The index of each id in the sorted cell list, or -1 if it is not there."""
    if len(sorted_cells) == 0:
        return np.full(len(cell_ids), -1)
    position = np.searchsorted(sorted_cells, cell_ids)
    clipped = np.minimum(position, len(sorted_cells) - 1)
    return np.where(sorted_cells[clipped] == cell_ids, clipped, -1)
