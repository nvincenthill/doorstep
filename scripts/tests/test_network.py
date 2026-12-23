import numpy as np
import pytest

from geo import METERS_PER_DEGREE_LAT, METERS_PER_DEGREE_LON, project
from network import (
    NODE_SPACING_METERS,
    Edges,
    Snapper,
    build_graph,
    distances_from_sources,
    is_walkable,
    largest_component_mask,
    segment_pieces,
    split_positions,
)

DEG_LAT = 1 / METERS_PER_DEGREE_LAT
DEG_LON = 1 / METERS_PER_DEGREE_LON


def north_line(meters: float) -> np.ndarray:
    return np.array([[-122.0, 37.0], [-122.0, 37.0 + meters * DEG_LAT]])


def test_walkable_classes() -> None:
    assert is_walkable("residential", False)
    assert is_walkable("footway", False)
    assert is_walkable(None, False)
    assert not is_walkable("motorway", False)
    assert not is_walkable("residential", True)


def test_split_positions_skips_zero_length_pieces() -> None:
    along = np.array([0.0, 50.0, 100.0])
    assert split_positions(along, [0.0, 0.5, 0.5, 1.0]) == [
        (0, 0.0, 50.0),
        (2, 50.0, 100.0),
    ]


def test_segment_pieces_split_at_connectors_with_dense_nodes() -> None:
    pieces = segment_pieces(north_line(200), [0.0, 0.25, 1.0])
    assert [piece.first_connector for piece in pieces] == [0, 1]
    assert [round(piece.offsets[-1]) for piece in pieces] == [50, 150]
    assert pieces[1].offsets[0] == 0
    assert np.all(np.diff(pieces[1].offsets) <= NODE_SPACING_METERS + 1e-6)


def test_short_piece_has_only_its_two_ends() -> None:
    [piece] = segment_pieces(north_line(10), [0.0, 1.0])
    assert len(piece.offsets) == 2


def test_build_graph_keeps_the_shortest_duplicate_and_drops_loops() -> None:
    edges = Edges(
        start=np.array([0, 0, 1]),
        end=np.array([1, 1, 1]),
        length=np.array([100.0, 40.0, 5.0]),
    )
    graph = build_graph(edges, 2)
    assert graph[0, 1] == 40
    assert graph[1, 1] == 0


def chain() -> tuple:
    """Nodes 0-1-2 on a line, 100 m apart, and node 3 alone."""
    edges = Edges(
        start=np.array([0, 1]), end=np.array([1, 2]), length=np.array([100.0, 100.0])
    )
    graph = build_graph(edges, 4)
    node_xy = project(
        np.array(
            [
                [-122.0, 37.0],
                [-122.0, 37.0 + 100 * DEG_LAT],
                [-122.0, 37.0 + 200 * DEG_LAT],
                [-121.0, 37.0],
            ]
        )
    )
    return graph, Snapper(node_xy, largest_component_mask(graph))


def east_of(lat_meters: float, east_meters: float) -> np.ndarray:
    point = [[-122.0 + east_meters * DEG_LON, 37.0 + lat_meters * DEG_LAT]]
    return project(np.array(point))


def test_largest_component_excludes_the_island() -> None:
    graph, _ = chain()
    assert largest_component_mask(graph).tolist() == [True, True, True, False]


def test_snap_never_picks_the_island() -> None:
    _, snapper = chain()
    distance, node = snapper.snap(project(np.array([[-121.0, 37.0]])))
    assert node.tolist() == [0]
    assert distance[0] > 80_000


def test_walk_distance_from_a_source() -> None:
    graph, snapper = chain()
    snap_distance, nodes = snapper.snap(east_of(200, 10))
    distances = distances_from_sources(graph, snap_distance, nodes, 1500)
    assert distances[0] == pytest.approx(210, abs=1)
    assert np.isinf(distances[3])


def test_limit_gives_infinity_past_the_radius() -> None:
    graph, snapper = chain()
    snap_distance, nodes = snapper.snap(east_of(200, 0))
    distances = distances_from_sources(graph, snap_distance, nodes, 150)
    assert distances[1] == pytest.approx(100, abs=1)
    assert np.isinf(distances[0])


def test_two_sources_on_one_node_use_the_nearest() -> None:
    graph, snapper = chain()
    points = np.vstack((east_of(200, 5), east_of(200, 80)))
    snap_distance, nodes = snapper.snap(points)
    distances = distances_from_sources(graph, snap_distance, nodes, 1500)
    assert distances[2] == pytest.approx(5, abs=1)


def test_no_sources_gives_infinity_everywhere() -> None:
    graph, snapper = chain()
    snap_distance, nodes = snapper.snap(np.zeros((0, 2)))
    distances = distances_from_sources(graph, snap_distance, nodes, 1500)
    assert np.all(np.isinf(distances))
