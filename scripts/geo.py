import math

import numpy as np
from scipy.spatial import cKDTree

# An equirectangular projection centered on the Bay Area. Across the area the
# scale error stays under 0.5 %, which is far below the hex size, and it lets a
# plain KD-tree work in meters.
REFERENCE_LATITUDE = 37.9
METERS_PER_DEGREE_LAT = 110_540.0
METERS_PER_DEGREE_LON = 111_320.0 * math.cos(math.radians(REFERENCE_LATITUDE))


def project(lon_lat: np.ndarray) -> np.ndarray:
    return np.column_stack(
        (lon_lat[:, 0] * METERS_PER_DEGREE_LON, lon_lat[:, 1] * METERS_PER_DEGREE_LAT)
    )


def nearest_distances(
    origins: np.ndarray, targets: np.ndarray, cap_meters: int
) -> np.ndarray:
    if len(origins) == 0:
        return np.zeros(0, dtype=np.int32)
    if len(targets) == 0:
        return np.full(len(origins), cap_meters, dtype=np.int32)
    distances, _ = cKDTree(project(targets)).query(project(origins))
    return np.minimum(np.rint(distances), cap_meters).astype(np.int32)
