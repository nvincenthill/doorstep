from dataclasses import dataclass

import numpy as np
import shapely
from scipy.sparse import csr_matrix

from network import (
    Edges,
    Piece,
    Snapper,
    build_graph,
    is_walkable,
    largest_component_mask,
    segment_pieces,
)
from overture import bbox_where_clause, connect, theme_path

Bbox = tuple[float, float, float, float]


@dataclass(frozen=True)
class Network:
    graph: csr_matrix
    node_xy: np.ndarray
    snapper: Snapper


def query_segments(bbox: Bbox) -> list[tuple]:
    segments = theme_path("transportation", "segment")
    # A restriction that denies foot access on the whole segment removes it. A
    # restriction on part of a segment ("between") is rare, and we keep it.
    query = f"""
        SELECT
            class,
            len(list_filter(access_restrictions, lambda r:
                r.access_type = 'denied'
                AND r."between" IS NULL
                AND list_contains(r."when"."mode", 'foot'))) > 0 AS foot_denied,
            list_transform(connectors, lambda c: c.connector_id) AS connector_ids,
            list_transform(connectors, lambda c: c."at") AS connector_at,
            ST_AsWKB(geometry) AS wkb
        FROM read_parquet('{segments}', hive_partitioning = 1)
        WHERE subtype = 'road' AND {bbox_where_clause(bbox)}
    """
    return connect().sql(query).fetchall()


def node_index(connector_ids: list[list[str]]) -> dict[str, int]:
    unique = sorted({connector for ids in connector_ids for connector in ids})
    return {connector: index for index, connector in enumerate(unique)}


def piece_node_ids(
    piece: Piece, connector_nodes: list[int], next_id: int
) -> np.ndarray:
    interior = np.arange(next_id, next_id + len(piece.offsets) - 2)
    start = connector_nodes[piece.first_connector]
    end = connector_nodes[piece.first_connector + 1]
    return np.concatenate(([start], interior, [end]))


def build_network(rows: list[tuple]) -> Network:
    walkable = [row for row in rows if is_walkable(row[0], row[1])]
    connectors = node_index([row[2] for row in walkable])
    lines = shapely.from_wkb([bytes(row[4]) for row in walkable])
    next_id = len(connectors)
    edge_parts: list[np.ndarray] = []
    node_parts: list[np.ndarray] = []
    for row, line in zip(walkable, lines, strict=True):
        connector_nodes = [connectors[connector] for connector in row[2]]
        coordinates = shapely.get_coordinates(line)
        for piece in segment_pieces(coordinates, list(row[3])):
            ids = piece_node_ids(piece, connector_nodes, next_id)
            next_id += len(ids) - 2
            lengths = np.diff(piece.offsets)
            edge_parts.append(np.column_stack((ids[:-1], ids[1:], lengths)))
            node_parts.append(np.column_stack((ids, piece.xy)))
    return assemble(edge_parts, node_parts, next_id)


def assemble(
    edge_parts: list[np.ndarray], node_parts: list[np.ndarray], node_count: int
) -> Network:
    edges = np.vstack(edge_parts) if edge_parts else np.zeros((0, 3))
    nodes = np.vstack(node_parts) if node_parts else np.zeros((0, 3))
    graph = build_graph(
        Edges(
            start=edges[:, 0].astype(np.int64),
            end=edges[:, 1].astype(np.int64),
            length=edges[:, 2],
        ),
        node_count,
    )
    node_xy = np.zeros((node_count, 2))
    node_xy[nodes[:, 0].astype(np.int64)] = nodes[:, 1:]
    # Snap only to the largest connected part, so a place or an address never
    # snaps to a small piece of path with no link to the rest of the network.
    snapper = Snapper(node_xy, largest_component_mask(graph))
    return Network(graph=graph, node_xy=node_xy, snapper=snapper)
