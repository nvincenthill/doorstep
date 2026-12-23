from collections import Counter
from dataclasses import dataclass

import h3
import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

from geo import METERS_PER_DEGREE_LAT, METERS_PER_DEGREE_LON, project
from network import cumulative_length, split_positions
from overture import BAY_AREA_BBOX, bbox_where_clause, connect, theme_path

# Average speeds in km/h, with normal stops and no heavy traffic. Overture has a
# speed limit for few streets, and a limit is not an average.
ROAD_SPEEDS_KMH: dict[str, float] = {
    "motorway": 90,
    "trunk": 65,
    "ramp": 45,
    "primary": 34,
    "secondary": 30,
    "tertiary": 27,
    "residential": 20,
    "unclassified": 20,
    "living_street": 20,
}
SPEED_CLASSES = tuple(ROAD_SPEEDS_KMH)
FAST_CLASSES = {"motorway", "trunk"}

# A long rural road can have no junction for kilometers. Extra nodes keep a
# hexagon next to such a road close to a node.
MAX_EDGE_METERS = 300.0
NODE_ORDER_RESOLUTION = 12
# Treasure Island has no walk link to the city, but it has homes and a bus. A
# smaller part is mostly a mistake in the data.
MIN_WALK_NODES = 20


@dataclass(frozen=True)
class StreetGraph:
    lon_lat: np.ndarray
    start: np.ndarray
    end: np.ndarray
    meters: np.ndarray
    speed_class: np.ndarray
    walkable: np.ndarray
    one_way: np.ndarray


@dataclass(frozen=True)
class StreetSegment:
    road_class: str
    is_ramp: bool
    one_way: bool
    foot_denied: bool
    connector_ids: list[str]
    connector_at: list[float]
    lon_lat: np.ndarray


def query_street_segments() -> list[StreetSegment]:
    segments = theme_path("transportation", "segment")
    classes = ", ".join(f"'{name}'" for name in ROAD_SPEEDS_KMH if name != "ramp")
    # Most streets have no restriction list, and a filter of NULL gives NULL.
    restrictions = "coalesce(access_restrictions, [])"
    whole_denial = "r.access_type = 'denied' AND r.\"between\" IS NULL"
    for_all = 'r."when"."mode" IS NULL AND r."when".vehicle IS NULL'
    query = f"""
        SELECT
            class,
            subclass IS NOT DISTINCT FROM 'link',
            len(list_filter({restrictions}, lambda r: {whole_denial}
                AND {for_all} AND r."when".heading = 'backward')) > 0,
            len(list_filter({restrictions}, lambda r: {whole_denial}
                AND list_contains(r."when"."mode", 'foot'))) > 0,
            list_transform(connectors, lambda c: c.connector_id),
            list_transform(connectors, lambda c: c."at"),
            ST_AsWKB(geometry)
        FROM read_parquet('{segments}', hive_partitioning = 1)
        WHERE subtype = 'road' AND class IN ({classes})
            AND {bbox_where_clause(BAY_AREA_BBOX)}
            AND len(list_filter({restrictions}, lambda r:
                {whole_denial} AND {for_all} AND r."when".heading IS NULL)) = 0
    """
    rows = connect().sql(query).fetchall()
    lines = shapely.from_wkb([bytes(row[6]) for row in rows])
    return [
        StreetSegment(*row[:6], shapely.get_coordinates(line))
        for row, line in zip(rows, lines, strict=True)
    ]


def speed_class_name(segment: StreetSegment) -> str:
    if segment.is_ramp and segment.road_class in FAST_CLASSES:
        return "ramp"
    return segment.road_class


def is_walkable(segment: StreetSegment) -> bool:
    return segment.road_class != "motorway" and not segment.foot_denied


def junction_ids(segments: list[StreetSegment]) -> set[str]:
    """Connectors where drivable streets meet or end.

    Most connectors join a street to a footway or a driveway. The search does
    not need a node there.
    """
    uses = Counter(
        connector for segment in segments for connector in set(segment.connector_ids)
    )
    ends = {
        connector
        for segment in segments
        for connector in (segment.connector_ids[0], segment.connector_ids[-1])
    }
    return ends | {connector for connector, count in uses.items() if count > 1}


def unproject(xy: np.ndarray) -> np.ndarray:
    return xy / np.array([METERS_PER_DEGREE_LON, METERS_PER_DEGREE_LAT])


def build_street_graph(segments: list[StreetSegment]) -> StreetGraph:
    junctions = {name: i for i, name in enumerate(sorted(junction_ids(segments)))}
    next_id = len(junctions)
    positions: dict[int, np.ndarray] = {}
    edges: list[tuple[int, int, float, int, bool, bool]] = []
    for segment in segments:
        kept = [
            (junctions[connector], at)
            for connector, at in zip(
                segment.connector_ids, segment.connector_at, strict=True
            )
            if connector in junctions
        ]
        xy = project(segment.lon_lat)
        along = cumulative_length(xy)
        speed = SPEED_CLASSES.index(speed_class_name(segment))
        for index, start_m, end_m in split_positions(along, [at for _, at in kept]):
            parts = int(np.ceil((end_m - start_m) / MAX_EDGE_METERS))
            interior = range(next_id, next_id + parts - 1)
            next_id += parts - 1
            nodes = [kept[index][0], *interior, kept[index + 1][0]]
            offsets = np.linspace(start_m, end_m, parts + 1)
            x = np.interp(offsets, along, xy[:, 0])
            y = np.interp(offsets, along, xy[:, 1])
            positions.update(zip(nodes, np.column_stack((x, y)), strict=True))
            length = (end_m - start_m) / parts
            edges.extend(
                (a, b, length, speed, is_walkable(segment), segment.one_way)
                for a, b in zip(nodes[:-1], nodes[1:], strict=True)
                if a != b
            )
    # A junction of a segment with no length has no edge and no position.
    used = np.array(sorted(positions), dtype=np.int64)
    table = np.array(edges, dtype=float).reshape(-1, 6)
    return StreetGraph(
        lon_lat=unproject(np.array([positions[i] for i in used]).reshape(-1, 2)),
        start=np.searchsorted(used, table[:, 0].astype(np.int64)),
        end=np.searchsorted(used, table[:, 1].astype(np.int64)),
        meters=table[:, 2],
        speed_class=table[:, 3].astype(np.uint8),
        walkable=table[:, 4].astype(bool),
        one_way=table[:, 5].astype(bool),
    )


def component_sizes(
    start: np.ndarray, end: np.ndarray, node_count: int, connection: str
) -> np.ndarray:
    """For each node, the number of nodes in its connected part."""
    matrix = coo_matrix((np.ones(len(start)), (start, end)), (node_count, node_count))
    _, labels = connected_components(matrix, directed=True, connection=connection)
    return np.bincount(labels)[labels]


def usable_nodes(
    graph: StreetGraph, min_walk_nodes: int = MIN_WALK_NODES
) -> tuple[np.ndarray, np.ndarray]:
    """Masks of the nodes to keep, and of the nodes that a home can use.

    A home needs a node that a car can both reach and leave, and that a person
    can walk from. Without this check, a hexagon could snap to a freeway.
    """
    count = len(graph.lon_lat)
    if count == 0:
        return np.zeros(0, dtype=bool), np.zeros(0, dtype=bool)
    two_way = ~graph.one_way
    drive_sizes = component_sizes(
        np.concatenate((graph.start, graph.end[two_way])),
        np.concatenate((graph.end, graph.start[two_way])),
        count,
        "strong",
    )
    walkable = graph.walkable
    walk_sizes = component_sizes(
        graph.start[walkable], graph.end[walkable], count, "weak"
    )
    drive = drive_sizes == drive_sizes.max()
    return drive, drive & (walk_sizes >= min_walk_nodes)


def select_nodes(graph: StreetGraph, keep: np.ndarray) -> StreetGraph:
    """The graph of the kept nodes, in an order that puts near nodes together.

    Near nodes with near numbers make the file compress well.
    """
    cells = np.array(
        [
            h3.str_to_int(h3.latlng_to_cell(lat, lon, NODE_ORDER_RESOLUTION))
            for lon, lat in graph.lon_lat
        ],
        dtype=np.uint64,
    )
    old_ids = np.flatnonzero(keep)
    order = old_ids[np.argsort(cells[old_ids], kind="stable")]
    new_ids = np.full(len(keep), -1)
    new_ids[order] = np.arange(len(order))
    start, end = new_ids[graph.start], new_ids[graph.end]
    inside = np.flatnonzero((start >= 0) & (end >= 0))
    edges = inside[np.lexsort((end[inside], start[inside]))]
    return StreetGraph(
        lon_lat=graph.lon_lat[order],
        start=start[edges],
        end=end[edges],
        meters=graph.meters[edges],
        speed_class=graph.speed_class[edges],
        walkable=graph.walkable[edges],
        one_way=graph.one_way[edges],
    )


def load_street_graph() -> tuple[StreetGraph, np.ndarray]:
    """The street graph, and a mask of the nodes that a home or a stop can use."""
    graph = build_street_graph(query_street_segments())
    keep, _ = usable_nodes(graph)
    selected = select_nodes(graph, keep)
    _, home = usable_nodes(selected)
    return selected, home
