import numpy as np

from commute_streets import (
    SPEED_CLASSES,
    StreetSegment,
    build_street_graph,
    junction_ids,
    select_nodes,
    usable_nodes,
)

LAT = 37.9
METER = 1 / 110_540


def street(ids, at, meters, road_class="residential", one_way=False, **options):
    return StreetSegment(
        road_class=road_class,
        is_ramp=options.get("is_ramp", False),
        one_way=one_way,
        foot_denied=options.get("foot_denied", False),
        connector_ids=ids,
        connector_at=at,
        lon_lat=np.array(
            [(-122.0, LAT + options.get("south", 0) * METER)]
            + [(-122.0, LAT + (options.get("south", 0) + meters) * METER)]
        ),
    )


def test_a_footway_connector_is_not_a_junction() -> None:
    segments = [
        street(["a", "path", "b"], [0, 0.5, 1], 100),
        street(["b", "c"], [0, 1], 100, south=100),
    ]
    assert junction_ids(segments) == {"a", "b", "c"}


def test_edges_join_across_a_skipped_connector() -> None:
    graph = build_street_graph([street(["a", "path", "b"], [0, 0.5, 1], 100)])
    assert len(graph.lon_lat) == 2
    assert np.allclose(graph.meters, [100], atol=0.5)


def test_a_street_splits_where_a_different_street_meets_it() -> None:
    segments = [
        street(["a", "m", "b"], [0, 0.25, 1], 200),
        street(["m", "c"], [0, 1], 50, south=50),
    ]
    graph = build_street_graph(segments)
    assert sorted(np.rint(graph.meters)) == [50, 50, 150]


def test_long_streets_get_extra_nodes() -> None:
    graph = build_street_graph([street(["a", "b"], [0, 1], 900.0)])
    assert len(graph.lon_lat) == len(graph.meters) + 1
    assert graph.meters.max() <= 300
    assert np.isclose(graph.meters.sum(), 900, atol=1)


def test_speed_class_and_walk_rules() -> None:
    segments = [
        street(["a", "b"], [0, 1], 100, "motorway", one_way=True),
        street(["b", "c"], [0, 1], 100, "motorway", is_ramp=True, south=100),
        street(["c", "d"], [0, 1], 100, "primary", foot_denied=True, south=200),
        street(["d", "e"], [0, 1], 100, "primary", south=300),
    ]
    graph = build_street_graph(segments)
    names = [SPEED_CLASSES[i] for i in graph.speed_class]
    assert names == ["motorway", "ramp", "primary", "primary"]
    assert graph.walkable.tolist() == [False, False, False, True]
    assert graph.one_way.tolist() == [True, False, False, False]


def test_a_dead_end_one_way_street_is_not_a_home_node() -> None:
    segments = [
        street(["a", "b"], [0, 1], 100),
        street(["b", "c"], [0, 1], 100, one_way=True, south=100),
    ]
    keep, home = usable_nodes(build_street_graph(segments), min_walk_nodes=2)
    assert keep.tolist() == home.tolist() == [True, True, False]


def test_a_node_with_no_walk_link_is_not_a_home_node() -> None:
    segments = [
        street(["a", "b"], [0, 1], 100),
        street(["b", "c"], [0, 1], 100, "motorway", south=100),
    ]
    keep, home = usable_nodes(build_street_graph(segments), min_walk_nodes=2)
    assert keep.tolist() == [True, True, True]
    assert home.tolist() == [True, True, False]


def test_select_nodes_drops_edges_of_removed_nodes() -> None:
    segments = [
        street(["a", "b"], [0, 1], 100),
        street(["b", "c"], [0, 1], 100, south=100),
    ]
    graph = build_street_graph(segments)
    selected = select_nodes(graph, np.array([True, True, False]))
    assert len(selected.lon_lat) == 2
    assert len(selected.start) == 1
    assert {int(selected.start[0]), int(selected.end[0])} == {0, 1}


def test_no_segments() -> None:
    graph = build_street_graph([])
    keep, home = usable_nodes(graph)
    assert len(graph.start) == len(keep) == len(home) == 0
