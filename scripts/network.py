from dataclasses import dataclass

import numpy as np
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

from geo import project

# A graph node every 25 m along each street, not only at intersections. An
# address in the middle of a block then snaps to the street in front of it, and
# two points on the same block walk along the block, not out to the corner and
# back. The along-street error is at most half of this spacing.
NODE_SPACING_METERS = 25.0

NOT_WALKABLE_CLASSES = {"motorway"}


@dataclass(frozen=True)
class Edges:
    start: np.ndarray
    end: np.ndarray
    length: np.ndarray


@dataclass(frozen=True)
class Piece:
    """The part of a segment between two consecutive connectors."""

    first_connector: int
    xy: np.ndarray
    offsets: np.ndarray


def is_walkable(road_class: str | None, foot_denied: bool) -> bool:
    return road_class not in NOT_WALKABLE_CLASSES and not foot_denied


def cumulative_length(xy: np.ndarray) -> np.ndarray:
    steps = np.hypot(*np.diff(xy, axis=0).T)
    return np.concatenate(([0.0], np.cumsum(steps)))


def split_positions(
    lengths_along: np.ndarray, connector_at: list[float]
) -> list[tuple[int, float, float]]:
    """Pairs of consecutive connectors as (index of first, start m, end m)."""
    total = float(lengths_along[-1])
    positions = [at * total for at in connector_at]
    return [
        (index, positions[index], positions[index + 1])
        for index in range(len(positions) - 1)
        if positions[index + 1] > positions[index]
    ]


def node_offsets(start: float, end: float) -> np.ndarray:
    count = max(2, int(np.ceil((end - start) / NODE_SPACING_METERS)) + 1)
    return np.linspace(start, end, count)


def segment_pieces(lon_lat: np.ndarray, connector_at: list[float]) -> list[Piece]:
    xy = project(lon_lat)
    along = cumulative_length(xy)
    pieces = []
    for index, start_m, end_m in split_positions(along, connector_at):
        offsets = node_offsets(start_m, end_m)
        points = np.column_stack(
            (np.interp(offsets, along, xy[:, 0]), np.interp(offsets, along, xy[:, 1]))
        )
        pieces.append(Piece(index, points, offsets - start_m))
    return pieces


def build_graph(edges: Edges, node_count: int) -> csr_matrix:
    # The data can hold two edges between the same pair of nodes. A sparse
    # matrix adds duplicates together, so keep only the shortest one first.
    order = np.lexsort((edges.length, edges.end, edges.start))
    start, end, length = edges.start[order], edges.end[order], edges.length[order]
    first = np.ones(len(start), dtype=bool)
    first[1:] = (start[1:] != start[:-1]) | (end[1:] != end[:-1])
    keep = first & (start != end)
    matrix = coo_matrix(
        (np.maximum(length[keep], 1e-6), (start[keep], end[keep])),
        shape=(node_count, node_count),
    )
    return matrix.tocsr()


def largest_component_mask(graph: csr_matrix) -> np.ndarray:
    if graph.shape[0] == 0:
        return np.zeros(0, dtype=bool)
    _, labels = connected_components(graph, directed=False)
    return labels == np.bincount(labels).argmax()


class Snapper:
    """Finds the nearest graph node of the main network for each point."""

    def __init__(self, node_xy: np.ndarray, allowed: np.ndarray) -> None:
        self.node_ids = np.flatnonzero(allowed)
        self.tree = cKDTree(node_xy[self.node_ids])

    def snap(self, points_xy: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        if len(points_xy) == 0:
            return np.zeros(0), np.zeros(0, dtype=np.int64)
        distance, nearest = self.tree.query(points_xy)
        return distance, self.node_ids[nearest]


def distances_from_sources(
    graph: csr_matrix, snap_distance: np.ndarray, source_nodes: np.ndarray, limit: float
) -> np.ndarray:
    """Walk distance from every node to the nearest source, up to the limit.

    A virtual node joins all sources, so one Dijkstra run covers all of them.
    """
    node_count = graph.shape[0]
    if len(source_nodes) == 0:
        return np.full(node_count, np.inf)
    virtual = node_count
    base = graph.tocoo()
    combined = build_graph(
        Edges(
            start=np.concatenate((base.row, np.full(len(source_nodes), virtual))),
            end=np.concatenate((base.col, source_nodes)),
            length=np.concatenate((base.data, snap_distance)),
        ),
        node_count + 1,
    )
    result = dijkstra(combined, directed=False, indices=virtual, limit=limit)
    return result[:node_count]
