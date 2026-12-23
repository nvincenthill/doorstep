import math

import numpy as np

from geo import project


def haversine_meters(a: tuple[float, float], b: tuple[float, float]) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * 6_371_008 * math.asin(math.sqrt(h))


def test_projection_matches_haversine_within_half_a_percent() -> None:
    origin = (-122.4194, 37.7749)
    target = (-122.4094, 37.7800)
    xy = project(np.array([origin, target]))
    result = float(np.hypot(*(xy[1] - xy[0])))
    expected = haversine_meters(origin, target)
    assert abs(result - expected) / expected < 0.005


def test_projection_of_no_points() -> None:
    assert project(np.zeros((0, 2))).shape == (0, 2)
