import numpy as np
from shapely import Point, box

from avoid import AVOID_TYPES
from build_avoid import (
    SITE_QUERIES,
    TOO_FAR_CODE,
    index_names,
    nearest_sites,
)


def test_every_type_has_a_query() -> None:
    assert tuple(SITE_QUERIES) == AVOID_TYPES


def test_distance_goes_to_the_edge_of_the_shape() -> None:
    airport = box(0, 0, 2000, 2000)
    origins = np.array([(1000.0, 1000.0), (2100.0, 1000.0)])
    codes, names = nearest_sites(origins, [("Airport", airport)])
    assert codes.tolist() == [0, 2]
    assert names == ["Airport", "Airport"]


def test_nearest_site_wins_and_distance_rounds_down() -> None:
    sites = [("Far", Point(500, 0)), ("Near", Point(0, 149))]
    codes, names = nearest_sites(np.array([(0.0, 0.0)]), sites)
    assert codes.tolist() == [2]
    assert names == ["Near"]


def test_limit_of_five_kilometers() -> None:
    origins = np.array([(5000.0, 0.0), (5001.0, 0.0)])
    codes, names = nearest_sites(origins, [("Plant", Point(0, 0))])
    assert codes.tolist() == [100, TOO_FAR_CODE]
    assert names == ["Plant", ""]


def test_no_sites_gives_the_too_far_code() -> None:
    codes, names = nearest_sites(np.array([(0.0, 0.0)]), [])
    assert codes.tolist() == [TOO_FAR_CODE]
    assert names == [""]


def test_index_names_round_trips() -> None:
    columns = [["B", ""], ["A", "B"]]
    names, indexes = index_names(columns)
    assert [[names[index] for index in row] for row in indexes] == columns
