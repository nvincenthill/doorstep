import re
from collections import defaultdict

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from geo import project

Place = tuple[str, str, float, float]

# People check in at a well-known park from far away, so Overture has copies of
# such a park at the wrong place (for example "Redwood Regional Park Oakland" in
# downtown Oakland, 8.7 km from the park). Neighborhood parks share common names
# ("Central Park") in many towns, so a far record is dropped only when the name
# is a large-park name, or when most records of the name are at one place.
LARGE_PARK_WORDS = re.compile(
    r"\b(regional|state|national|county|open space|preserve|monument"
    r"|recreation area|seashore|shoreline|wilderness)\b"
)
MIN_NAME_WORDS = 3
MIN_COPIES = 3
# Records of one park less than this far apart are one cluster.
CLUSTER_METERS = 1500.0
# A large park can be several kilometers wide, and its entrances are records too.
FAR_METERS = 6000.0
# A famous park has many records in one place: "Golden Gate Park" has 16 of its
# 22 records in the park. Its center is the record with the most records near it.
NEIGHBOR_METERS = 2000.0
CORE_METERS = 3000.0
MIN_CORE_RECORDS = 4
MIN_CORE_SHARE = 0.6


def normalize_name(name: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", name.lower()).split())


def is_large_park_name(name: str) -> bool:
    return (
        len(name.split()) >= MIN_NAME_WORDS
        and LARGE_PARK_WORDS.search(name) is not None
    )


def park_name_groups(names: list[str]) -> dict[str, list[int]]:
    """For each large-park name, the parks whose name contains it.

    "Redwood Regional Park Oakland" is in the group of "redwood regional park",
    when a park has exactly that name.
    """
    words = [normalize_name(name).split() for name in names]
    exact = {" ".join(name_words) for name_words in words}
    groups: dict[str, set[int]] = defaultdict(set)
    for index, name_words in enumerate(words):
        for start in range(len(name_words)):
            for end in range(start + MIN_NAME_WORDS, len(name_words) + 1):
                part = " ".join(name_words[start:end])
                if part in exact and is_large_park_name(part):
                    groups[part].add(index)
    return {name: sorted(members) for name, members in groups.items()}


def name_start_groups(names: list[str]) -> dict[str, list[int]]:
    """For each park name, the parks whose name starts with it.

    "Golden Gate Park San Francisco" is in the group of "golden gate park". Only
    the start counts, so "Rancho Laguna Park" is not in the group of "laguna
    park".
    """
    words = [normalize_name(name).split() for name in names]
    exact = {" ".join(name_words) for name_words in words}
    groups: dict[str, list[int]] = defaultdict(list)
    for index, name_words in enumerate(words):
        for end in range(2, len(name_words) + 1):
            start = " ".join(name_words[:end])
            if start in exact and "park" in name_words[:end]:
                groups[start].append(index)
    return dict(groups)


def far_from_core(xy: np.ndarray) -> np.ndarray:
    """A mask of the points far from the core of the group.

    The core is the points near the densest point. A group with a small core
    is a common name of many parks, and gives no point.
    """
    neighbors = cKDTree(xy).query_ball_point(xy, NEIGHBOR_METERS, return_length=True)
    center = xy[int(np.argmax(neighbors))]
    core = np.hypot(*(xy - center).T) <= CORE_METERS
    if core.sum() < MIN_CORE_RECORDS or core.mean() < MIN_CORE_SHARE:
        return np.zeros(len(xy), dtype=bool)
    meters, _ = cKDTree(xy[core]).query(xy)
    return meters > FAR_METERS


def far_from_cluster(xy: np.ndarray) -> np.ndarray:
    """A mask of the points far from the one cluster of the group.

    A group with no cluster, or with two or more, gives no point: it is not
    clear where the park is.
    """
    pairs = cKDTree(xy).query_pairs(CLUSTER_METERS, output_type="ndarray")
    links = coo_matrix(
        (np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), (len(xy), len(xy))
    )
    _, labels = connected_components(links, directed=False)
    clusters = np.flatnonzero(np.bincount(labels) >= 2)
    if len(clusters) != 1:
        return np.zeros(len(xy), dtype=bool)
    meters, _ = cKDTree(xy[labels == clusters[0]]).query(xy)
    return meters > FAR_METERS


def drop_distant_park_copies(places: list[Place]) -> list[Place]:
    parks = [index for index, place in enumerate(places) if place[1] == "park"]
    if not parks:
        return places
    xy = project(np.array([[places[i][2], places[i][3]] for i in parks]))
    names = [places[i][0] for i in parks]
    checks = [
        (park_name_groups(names), far_from_cluster),
        (name_start_groups(names), far_from_core),
    ]
    dropped: set[int] = set()
    for groups, find_far in checks:
        for members in groups.values():
            if len(members) < MIN_COPIES:
                continue
            far = find_far(xy[members])
            dropped.update(parks[members[i]] for i in np.flatnonzero(far))
    return [place for index, place in enumerate(places) if index not in dropped]
