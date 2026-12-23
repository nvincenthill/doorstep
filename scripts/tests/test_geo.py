import math

import numpy as np

from geo import nearest_distances


def haversine_meters(a: tuple[float, float], b: tuple[float, float]) -> float:
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * 6_371_008 * math.asin(math.sqrt(h))


def test_distance_matches_haversine_within_half_a_percent() -> None:
    origin = (-122.4194, 37.7749)
    target = (-122.4094, 37.7800)
    result = nearest_distances(np.array([origin]), np.array([target]), 10_000)
    expected = haversine_meters(origin, target)
    assert abs(result[0] - expected) / expected < 0.005


def test_picks_the_nearest_target() -> None:
    origins = np.array([[-122.0, 37.0]])
    targets = np.array([[-122.0, 37.01], [-122.0, 37.001]])
    assert 100 < nearest_distances(origins, targets, 10_000)[0] < 120


def test_caps_long_distances() -> None:
    origins = np.array([[-122.0, 37.0]])
    targets = np.array([[-121.0, 38.0]])
    assert nearest_distances(origins, targets, 1501)[0] == 1501


def test_no_targets_gives_the_cap() -> None:
    origins = np.array([[-122.0, 37.0], [-122.1, 37.1]])
    result = nearest_distances(origins, np.zeros((0, 2)), 1501)
    assert result.tolist() == [1501, 1501]


def test_no_origins_gives_empty_result() -> None:
    result = nearest_distances(np.zeros((0, 2)), np.array([[-122.0, 37.0]]), 1501)
    assert result.tolist() == []
