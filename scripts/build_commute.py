import gzip
import json
import urllib.request
import zipfile
from datetime import date
from pathlib import Path

import numpy as np

from build_avoid import read_cells
from build_hexes import cell_centers
from commute_streets import (
    ROAD_SPEEDS_KMH,
    StreetGraph,
    load_street_graph,
)
from geo import project
from gtfs import AverageService, LineStop, Ride, load_average_service
from network import Snapper
from overture import BAY_AREA_BBOX, DATA_DIR, OVERTURE_RELEASE

WALK_METERS_PER_MINUTE = 80

# The AC Transit and 511.org (SamTrans) links need a key. The Mobility Database
# publishes the same files without one.
MIRROR = "https://files.mobilitydatabase.org"
FEEDS = {
    "BART": "https://www.bart.gov/dev/schedules/google_transit.zip",
    "Muni": "https://muni-gtfs.apps.sfmta.com/data/muni_gtfs-current.zip",
    "AC Transit": f"{MIRROR}/mdb-2455/latest.zip",
    "VTA": "https://gtfs.vta.org/gtfs_vta.zip",
    "Caltrain": "https://data.trilliumtransit.com/gtfs/caltrain-ca-us/caltrain-ca-us.zip",
    "SamTrans": f"{MIRROR}/mdb-2708/latest.zip",
    "Golden Gate Transit": "https://realtime.goldengate.org/gtfsstatic/GTFSTransitData.zip",
    "SF Bay Ferry": "https://gtfs.sanfranciscobayferry.com/gtfs.zip",
}
FEED_DIR = Path(__file__).resolve().parent.parent / "build" / "gtfs"

HEX_FILES = {"hexes": "commute-hexes", "hexes-r9": "commute-hexes-r9"}

QUANT_MAX = 65535
UINT16_MAX = 65535
SPEED_CLASS_BITS = 4
WALKABLE_FLAG = 1 << SPEED_CLASS_BITS
ONE_WAY_FLAG = 2 << SPEED_CLASS_BITS


def download_feed(agency: str) -> Path:
    FEED_DIR.mkdir(parents=True, exist_ok=True)
    path = FEED_DIR / f"{agency.lower().replace(' ', '-')}.zip"
    if not path.exists():
        request = urllib.request.Request(
            FEEDS[agency], headers={"User-Agent": "gtfs-download/1.0"}
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            path.write_bytes(response.read())
    return path


def to_uint16(values: np.ndarray) -> np.ndarray:
    return np.clip(np.rint(values), 0, UINT16_MAX).astype("<u2")


def quantize_positions(lon_lat: np.ndarray) -> bytes:
    west, south, east, north = BAY_AREA_BBOX
    share = (lon_lat - [west, south]) / [east - west, north - south]
    steps = to_uint16(share * QUANT_MAX)
    return steps[:, 0].tobytes() + steps[:, 1].tobytes()


def encode_streets(graph: StreetGraph) -> bytes:
    """Node positions, then the number of edges that start at each node, then
    the edges in that order: end minus start, length in meters, and flags."""
    edges_at = np.bincount(graph.start, minlength=len(graph.lon_lat))
    if len(edges_at) and edges_at.max() > 255:
        raise ValueError("A junction has too many streets for one byte")
    flags = (
        graph.speed_class.astype(np.uint8)
        + graph.walkable * np.uint8(WALKABLE_FLAG)
        + graph.one_way * np.uint8(ONE_WAY_FLAG)
    )
    return b"".join(
        (
            quantize_positions(graph.lon_lat),
            edges_at.astype(np.uint8).tobytes(),
            (graph.end - graph.start).astype("<i4").tobytes(),
            to_uint16(np.maximum(graph.meters, 1)).tobytes(),
            flags.astype(np.uint8).tobytes(),
        )
    )


def snap_to_streets(lon_lat: np.ndarray, snapper: Snapper) -> tuple:
    meters, nodes = snapper.snap(project(lon_lat))
    return nodes.astype("<u4"), to_uint16(meters)


def encode_transit(
    stops: list[LineStop], rides: list[Ride], line_ids: list[int], snapper: Snapper
) -> bytes:
    """Line stops: street node, walk in meters, wait in seconds and line. Then
    rides: start and end line stop, and seconds."""
    points = np.array([(stop.lon, stop.lat) for stop in stops]).reshape(-1, 2)
    nodes, meters = snap_to_streets(points, snapper)
    return b"".join(
        (
            nodes.tobytes(),
            meters.tobytes(),
            to_uint16(np.array([stop.wait_seconds for stop in stops])).tobytes(),
            np.array(line_ids, dtype="<u2").tobytes(),
            np.array([ride.start for ride in rides], dtype="<u4").tobytes(),
            np.array([ride.end for ride in rides], dtype="<u4").tobytes(),
            to_uint16(np.array([ride.seconds for ride in rides])).tobytes(),
        )
    )


def encode_homes(cells: list[str], snapper: Snapper) -> bytes:
    nodes, meters = snap_to_streets(cell_centers(cells), snapper)
    return nodes.tobytes() + meters.tobytes()


def inside_area(stop: LineStop) -> bool:
    west, south, east, north = BAY_AREA_BBOX
    return west <= stop.lon <= east and south <= stop.lat <= north


def join_services(services: list[AverageService]) -> tuple[list[LineStop], list[Ride]]:
    """All agencies in one list, without the stops outside the area."""
    stops: list[LineStop] = []
    rides: list[Ride] = []
    for service in services:
        new_ids: dict[int, int] = {}
        for old_id, stop in enumerate(service.stops):
            if inside_area(stop):
                new_ids[old_id] = len(stops)
                stops.append(stop)
        rides.extend(
            Ride(new_ids[ride.start], new_ids[ride.end], ride.seconds)
            for ride in service.rides
            if ride.start in new_ids and ride.end in new_ids
        )
    return stops, rides


def write_gzip(name: str, payload: bytes) -> None:
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    (DATA_DIR / f"{name}.bin.gz").write_bytes(compressed)
    print(f"{name}: {len(compressed) / 1e6:.2f} MB gzip")


def main() -> None:
    services = {}
    days = {}
    for agency in FEEDS:
        with zipfile.ZipFile(download_feed(agency)) as feed:
            services[agency], day = load_average_service(agency, feed, date.today())
        days[agency] = day.isoformat()
        print(f"{agency}: {services[agency].trip_count} trips on {day}")
    stops, rides = join_services(list(services.values()))
    lines = sorted({stop.line for stop in stops})
    line_ids = [lines.index(stop.line) for stop in stops]

    graph, homes = load_street_graph()
    snapper = Snapper(project(graph.lon_lat), homes)
    write_gzip("commute-streets", encode_streets(graph))
    write_gzip("commute-transit", encode_transit(stops, rides, line_ids, snapper))
    home_counts = {}
    for hex_file, output in HEX_FILES.items():
        cells = read_cells(hex_file)
        home_counts[output] = len(cells)
        write_gzip(output, encode_homes(cells, snapper))
    meta = {
        "release": OVERTURE_RELEASE,
        "bounds": list(BAY_AREA_BBOX),
        "walkMetersPerMinute": WALK_METERS_PER_MINUTE,
        "speedsKmh": list(ROAD_SPEEDS_KMH.values()),
        "nodeCount": len(graph.lon_lat),
        "edgeCount": len(graph.start),
        "stopCount": len(stops),
        "rideCount": len(rides),
        "detailCount": home_counts["commute-hexes"],
        "overviewCount": home_counts["commute-hexes-r9"],
        "lines": lines,
        "serviceDays": days,
    }
    text = json.dumps(meta, separators=(",", ":"), ensure_ascii=False)
    (DATA_DIR / "commute.json").write_text(text)
    print(f"{len(graph.lon_lat):,} junctions, {len(stops):,} line stops")


if __name__ == "__main__":
    main()
