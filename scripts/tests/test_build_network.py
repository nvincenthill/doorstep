import numpy as np
import shapely

from build_network import build_network, node_index
from geo import METERS_PER_DEGREE_LAT, project
from network import distances_from_sources

DEG = 1 / METERS_PER_DEGREE_LAT


def row(road_class, foot_denied, connectors, from_m, to_m, lon=-122.0):
    line = shapely.LineString([(lon, 37.0 + from_m * DEG), (lon, 37.0 + to_m * DEG)])
    return (road_class, foot_denied, connectors, [0.0, 1.0], shapely.to_wkb(line))


def walk_from_start(network, to_m: float) -> float:
    start = project(np.array([[-122.0, 37.0]]))
    snap_distance, nodes = network.snapper.snap(start)
    distances = distances_from_sources(network.graph, snap_distance, nodes, 1500)
    _, target = network.snapper.snap(project(np.array([[-122.0, 37.0 + to_m * DEG]])))
    return float(distances[target[0]])


def test_node_index_is_stable_and_unique() -> None:
    assert node_index([["b", "a"], ["a", "c"]]) == {"a": 0, "b": 1, "c": 2}


def test_segments_join_at_shared_connectors() -> None:
    network = build_network(
        [
            row("residential", False, ["a", "b"], 0, 100),
            row("footway", False, ["b", "c"], 100, 200),
        ]
    )
    assert round(walk_from_start(network, 200)) == 200


def test_mid_block_point_snaps_to_a_node_near_it() -> None:
    network = build_network([row("residential", False, ["a", "b"], 0, 200)])
    assert abs(walk_from_start(network, 110) - 110) <= 12.5


def test_motorways_and_foot_bans_are_not_walkable() -> None:
    network = build_network(
        [
            row("residential", False, ["a", "b"], 0, 100),
            row("motorway", False, ["b", "c"], 100, 200),
            row("service", True, ["b", "d"], 100, 200),
        ]
    )
    assert round(walk_from_start(network, 200)) == 100


def test_disconnected_island_is_never_a_snap_target() -> None:
    network = build_network(
        [
            row("residential", False, ["a", "b"], 0, 100),
            row("residential", False, ["b", "c"], 100, 200),
            row("path", False, ["x", "y"], 0, 30, lon=-121.0),
        ]
    )
    _, nodes = network.snapper.snap(project(np.array([[-121.0, 37.0]])))
    assert network.node_xy[nodes[0], 0] < project(np.array([[-121.5, 37.0]]))[0, 0]


def test_no_walkable_rows_gives_an_empty_network() -> None:
    network = build_network([row("motorway", False, ["a", "b"], 0, 100)])
    assert network.graph.shape == (0, 0)
