import re
from typing import Any

from shapely import LineString
from shapely.ops import substring

from amenities import is_usable_place

AVOID_TYPES: tuple[str, ...] = (
    "airport",
    "power_plant",
    "freeway",
    "rail_track",
    "industrial",
    "landfill",
    "school",
    "nightlife",
)

LinearFlag = dict[str, Any]
Route = dict[str, Any]

NOT_AN_AIRPORT = re.compile(r"heliport|helipad|seaplane", re.IGNORECASE)
CLOSED_SITE = re.compile(r"\b(former|disused|abandoned|closed)\b", re.IGNORECASE)

# Most mapped plants are solar panels on a roof or a field. They have no smoke
# and no noise, so they are not a reason to live somewhere else.
QUIET_PLANT_SOURCES = {"solar", "battery", "wind", "hydro"}

NIGHTLIFE_CATEGORIES = {"bar", "dance_club"}

NETWORK_PREFIXES = {"US:I": "I-", "US:US": "US ", "US:CA": "CA "}


def is_airport(infrastructure_class: str, name: str | None) -> bool:
    if infrastructure_class == "seaplane_airport":
        return False
    if not infrastructure_class.endswith("airport"):
        return False
    return name is None or NOT_AN_AIRPORT.search(name) is None


def is_unpleasant_plant(source: str | None) -> bool:
    if source is None:
        return True
    return not set(source.split(";")) <= QUIET_PLANT_SOURCES


def is_active_site(name: str | None) -> bool:
    return name is None or CLOSED_SITE.search(name) is None


def is_nightlife(
    basic_category: str | None, confidence: float | None, status: str | None
) -> bool:
    return basic_category in NIGHTLIFE_CATEGORIES and is_usable_place(
        confidence, status
    )


def freeway_name(routes: list[Route] | None, road_name: str | None) -> str | None:
    # People know a freeway by its number, not by its memorial name.
    for prefix_network, prefix in NETWORK_PREFIXES.items():
        for route in routes or []:
            if route["network"] == prefix_network and route["ref"]:
                return f"{prefix}{route['ref']}"
    return road_name


def tunnel_ranges(flags: list[LinearFlag] | None) -> list[tuple[float, float]]:
    ranges = [
        tuple(flag["between"] or (0.0, 1.0))
        for flag in flags or []
        if "is_tunnel" in (flag["values"] or [])
    ]
    return sorted(ranges)


def surface_parts(line: LineString, flags: list[LinearFlag] | None) -> list[LineString]:
    parts = []
    position = 0.0
    for start, end in tunnel_ranges(flags):
        if start > position:
            parts.append(substring(line, position, start, normalized=True))
        position = max(position, end)
    if position < 1.0:
        parts.append(substring(line, position, 1.0, normalized=True))
    return parts
