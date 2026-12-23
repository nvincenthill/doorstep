import math

import numpy as np

# An equirectangular projection centered on the Bay Area. Across the area the
# scale error stays under 0.5 %, which is far below the hex size, and it lets a
# plain KD-tree and the street graph work in meters.
REFERENCE_LATITUDE = 37.9
METERS_PER_DEGREE_LAT = 110_540.0
METERS_PER_DEGREE_LON = 111_320.0 * math.cos(math.radians(REFERENCE_LATITUDE))


def project(lon_lat: np.ndarray) -> np.ndarray:
    return np.column_stack(
        (lon_lat[:, 0] * METERS_PER_DEGREE_LON, lon_lat[:, 1] * METERS_PER_DEGREE_LAT)
    )
