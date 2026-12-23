import re
import zipfile

import numpy as np

from geo import project
from gtfs import read_table

Place = tuple[str, str, float, float]

CLAIMS_TO_BE_BART = re.compile(r"\bbart\b|bay area rapid transit", re.IGNORECASE)
STATION = "1"
ENTRANCE = "2"
COORDINATE_DECIMALS = 5

# Overture often has a second point for a station, some of them 200 m away.
SAME_STATION_METERS = 500


def read_bart_stations(feed: zipfile.ZipFile) -> list[Place]:
    """One place for each entrance, with the name of its station.

    Some platforms are in the middle of a freeway. A walk to the platform
    would end on the wrong side of it.
    """
    stops = read_table(feed, "stops.txt")
    names = {
        stop["stop_id"]: stop["stop_name"]
        for stop in stops
        if stop["location_type"] == STATION
    }
    entrances = [stop for stop in stops if stop["location_type"] == ENTRANCE]
    without_entrance = names.keys() - {stop["parent_station"] for stop in entrances}
    if not names or without_entrance:
        raise ValueError(f"BART stations with no entrance: {sorted(without_entrance)}")
    return [
        (
            f"{names[stop['parent_station']]} BART",
            "transit",
            round(float(stop["stop_lon"]), COORDINATE_DECIMALS),
            round(float(stop["stop_lat"]), COORDINATE_DECIMALS),
        )
        for stop in entrances
    ]


def station_key(name: str) -> str:
    words = re.sub(r"\bbart\b|\bstation\b", "", name.lower())
    return re.sub(r"[^a-z0-9]", "", words)


def is_same_station(place: Place, station: Place) -> bool:
    if station_key(place[0]) != station_key(station[0]):
        return False
    start, end = project(np.array([place[2:], station[2:]]))
    return float(np.hypot(*(end - start))) <= SAME_STATION_METERS


def use_official_bart_stations(
    places: list[Place], stations: list[Place]
) -> list[Place]:
    """Overture has no place for some BART stations, and it has BART stations
    that do not exist. The schedule of BART has the correct list."""
    kept = [
        place
        for place in places
        if place[1] != "transit"
        or not (
            CLAIMS_TO_BE_BART.search(place[0])
            or any(is_same_station(place, station) for station in stations)
        )
    ]
    return kept + stations
