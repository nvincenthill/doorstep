import numpy as np
import pytest

from build_commute import (
    ONE_WAY_FLAG,
    WALKABLE_FLAG,
    encode_homes,
    encode_streets,
    encode_transit,
    join_services,
)
from commute_streets import StreetGraph
from geo import project
from gtfs import AverageService, LineStop, Ride
from network import Snapper

NODES = np.array([(-122.0, 37.9), (-122.0, 37.901)])


def make_graph(ends: list[int]) -> StreetGraph:
    count = len(ends)
    return StreetGraph(
        lon_lat=NODES,
        start=np.zeros(count, dtype=np.int64),
        end=np.array(ends),
        meters=np.full(count, 110.6),
        speed_class=np.full(count, 3, dtype=np.uint8),
        walkable=np.ones(count, dtype=bool),
        one_way=np.ones(count, dtype=bool),
    )


def make_stop(lon: float) -> LineStop:
    return LineStop("BART", "", "A", lon, 37.9, 300.0)


def snapper() -> Snapper:
    return Snapper(project(NODES), np.array([True, True]))


def test_street_layout() -> None:
    payload = encode_streets(make_graph([1]))
    assert len(payload) == 2 * 5 + 1 * 7
    assert list(payload[8:10]) == [1, 0]
    assert np.frombuffer(payload[10:14], "<i4")[0] == 1
    assert np.frombuffer(payload[14:16], "<u2")[0] == 111
    assert payload[16] == 3 + WALKABLE_FLAG + ONE_WAY_FLAG


def test_too_many_streets_at_a_junction_is_an_error() -> None:
    with pytest.raises(ValueError, match="too many streets"):
        encode_streets(make_graph([1] * 256))


def test_transit_layout() -> None:
    stops = [make_stop(-122.0), make_stop(-122.0)]
    payload = encode_transit(stops, [Ride(0, 1, 90.4)], [0, 0], snapper())
    assert len(payload) == 2 * 10 + 1 * 10
    assert np.frombuffer(payload[12:16], "<u2").tolist() == [300, 300]
    assert np.frombuffer(payload[-2:], "<u2")[0] == 90


def test_no_homes() -> None:
    assert encode_homes([], snapper()) == b""


def test_join_renumbers_and_drops_stops_outside_the_area() -> None:
    first = AverageService([make_stop(-122.0)], [], 1)
    second = AverageService(
        [make_stop(-119.0), make_stop(-122.1), make_stop(-122.2)],
        [Ride(0, 1, 10), Ride(1, 2, 20)],
        1,
    )
    stops, rides = join_services([first, second])
    assert [stop.lon for stop in stops] == [-122.0, -122.1, -122.2]
    assert rides == [Ride(1, 2, 20)]
