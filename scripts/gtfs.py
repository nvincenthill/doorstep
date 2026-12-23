import csv
import io
import urllib.request
import zipfile
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path
from statistics import mean, median

Row = dict[str, str]
LineKey = tuple[str, str]
Call = tuple[int, str, int, int]
Hop = tuple[LineKey, str, str]

SHARED_LINE: LineKey = ("shared", "")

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

WINDOW_START_SECONDS = 7 * 3600
WINDOW_END_SECONDS = 9 * 3600
# People plan for a vehicle that comes one time each hour. They do not wait at
# the stop for 30 minutes.
MAX_WAIT_SECONDS = 15 * 60
WEDNESDAY = 2


@dataclass(frozen=True)
class LineStop:
    line: str
    direction: str
    stop_id: str
    lon: float
    lat: float
    wait_seconds: float


@dataclass(frozen=True)
class Ride:
    """The average ride between two consecutive stops, as line stop indexes."""

    start: int
    end: int
    seconds: float


@dataclass(frozen=True)
class AverageService:
    stops: list[LineStop]
    rides: list[Ride]
    trip_count: int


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


def read_table(feed: zipfile.ZipFile, name: str) -> list[Row]:
    if name not in feed.namelist():
        return []
    with feed.open(name) as raw:
        rows = csv.DictReader(io.TextIOWrapper(raw, "utf-8-sig"), skipinitialspace=True)
        return [{key: (row[key] or "").strip() for key in row if key} for row in rows]


def parse_seconds(text: str) -> int:
    # GTFS counts past 24:00 for a trip that starts on the day before.
    hours, minutes, seconds = text.split(":")
    return int(hours) * 3600 + int(minutes) * 60 + int(seconds)


def active_services(calendar: list[Row], exceptions: list[Row], day: date) -> set[str]:
    key = day.strftime("%Y%m%d")
    weekday = day.strftime("%A").lower()
    active = {
        row["service_id"]
        for row in calendar
        if row[weekday] == "1" and row["start_date"] <= key <= row["end_date"]
    }
    today = [row for row in exceptions if row["date"] == key]
    added = {row["service_id"] for row in today if row["exception_type"] == "1"}
    removed = {row["service_id"] for row in today if row["exception_type"] == "2"}
    return (active | added) - removed


def typical_wednesday(
    calendar: list[Row], exceptions: list[Row], trips: list[Row], first_day: date
) -> date:
    """The first Wednesday with a normal number of trips.

    The feeds do not share one valid day, and a holiday week has fewer trips.
    """
    trips_of: dict[str, int] = defaultdict(int)
    for trip in trips:
        trips_of[trip["service_id"]] += 1
    start = first_day + timedelta((WEDNESDAY - first_day.weekday()) % 7)
    counts = {}
    for week in range(26):
        day = start + timedelta(weeks=week)
        services = active_services(calendar, exceptions, day)
        counts[day] = sum(trips_of[service] for service in services)
    busy = [count for count in counts.values() if count > 0]
    if not busy:
        raise ValueError("The feed has no Wednesday service")
    normal = 0.9 * median(busy)
    return next(day for day, count in counts.items() if count >= normal)


def calls_by_trip(stop_times: list[Row], trip_ids: set[str]) -> dict[str, list[Call]]:
    calls: dict[str, list[Call]] = defaultdict(list)
    for row in stop_times:
        # A stop with no time is only a guess between two timed stops.
        if row["trip_id"] not in trip_ids or not row["arrival_time"]:
            continue
        arrival = parse_seconds(row["arrival_time"])
        departure = parse_seconds(row["departure_time"] or row["arrival_time"])
        call = (int(row["stop_sequence"]), row["stop_id"], arrival, departure)
        calls[row["trip_id"]].append(call)
    return {trip_id: sorted(trip_calls) for trip_id, trip_calls in calls.items()}


def line_name(agency: str, route: Row) -> str:
    name = route.get("route_short_name") or route.get("route_long_name") or ""
    # BART gives each direction its own route: "Yellow-N" and "Yellow-S".
    for suffix in ("-N", "-S"):
        name = name.removesuffix(suffix)
    return f"{agency} {name}".strip()


def wait_seconds(departures: int) -> float:
    window = WINDOW_END_SECONDS - WINDOW_START_SECONDS
    return min(window / departures / 2, MAX_WAIT_SECONDS)


def trip_hops(
    trips: list[Row], calls: dict[str, list[Call]]
) -> tuple[dict[Hop, list[int]], int]:
    """The ride times between consecutive stops for the trips in the window."""
    hops: dict[Hop, list[int]] = defaultdict(list)
    used_trips = set()
    for trip in trips:
        line = (trip["route_id"], trip.get("direction_id", ""))
        trip_calls = calls.get(trip["trip_id"], [])
        for (_, start, _, leave), (_, end, arrive, _) in zip(
            trip_calls[:-1], trip_calls[1:], strict=True
        ):
            in_window = WINDOW_START_SECONDS <= leave < WINDOW_END_SECONDS
            if in_window and start != end:
                hops[(line, start, end)].append(max(0, arrive - leave))
                used_trips.add(trip["trip_id"])
    return hops, len(used_trips)


def shared_hops(hops: dict[Hop, list[int]]) -> dict[Hop, list[int]]:
    """The hops that two or more lines serve, joined into one shared line.

    Four BART lines use the tube below the bay. A person who stays on the
    shared part takes the first train, so the wait is short. A person who goes
    to a branch still waits for one line.
    """
    lines_of: dict[tuple[str, str], list[list[int]]] = defaultdict(list)
    for (_, start, end), seconds in hops.items():
        lines_of[(start, end)].append(seconds)
    return {
        (SHARED_LINE, start, end): [value for seconds in lines for value in seconds]
        for (start, end), lines in lines_of.items()
        if len(lines) > 1
    }


def departures_by_stop(hops: dict[Hop, list[int]]) -> dict[tuple[LineKey, str], int]:
    """Departures to the busiest next stop, so two directions do not add up."""
    departures: dict[tuple[LineKey, str], int] = defaultdict(int)
    for (line, start, _), seconds in hops.items():
        departures[(line, start)] = max(departures[(line, start)], len(seconds))
    return departures


def average_service(
    agency: str,
    routes: list[Row],
    trips: list[Row],
    stops: list[Row],
    calls: dict[str, list[Call]],
) -> AverageService:
    line_hops, trip_count = trip_hops(trips, calls)
    hops = line_hops | shared_hops(line_hops)
    departures = departures_by_stop(hops)
    names = {route["route_id"]: line_name(agency, route) for route in routes}
    names[SHARED_LINE[0]] = agency
    places = {stop["stop_id"]: stop for stop in stops}
    keys = sorted({(line, stop) for line, *ends in hops for stop in ends})
    index = {key: i for i, key in enumerate(keys)}
    line_stops = [
        LineStop(
            line=names[line[0]],
            direction=line[1],
            stop_id=stop,
            lon=float(places[stop]["stop_lon"]),
            lat=float(places[stop]["stop_lat"]),
            # Nobody boards at the last stop, so its wait has no effect.
            wait_seconds=wait_seconds(max(1, departures[(line, stop)])),
        )
        for line, stop in keys
    ]
    rides = [
        Ride(index[(line, start)], index[(line, end)], mean(seconds))
        for (line, start, end), seconds in sorted(hops.items())
    ]
    return AverageService(line_stops, rides, trip_count)


def load_average_service(
    agency: str, feed: zipfile.ZipFile, first_day: date
) -> tuple[AverageService, date]:
    calendar = read_table(feed, "calendar.txt")
    exceptions = read_table(feed, "calendar_dates.txt")
    trips = read_table(feed, "trips.txt")
    day = typical_wednesday(calendar, exceptions, trips, first_day)
    services = active_services(calendar, exceptions, day)
    day_trips = [trip for trip in trips if trip["service_id"] in services]
    trip_ids = {trip["trip_id"] for trip in day_trips}
    service = average_service(
        agency,
        read_table(feed, "routes.txt"),
        day_trips,
        read_table(feed, "stops.txt"),
        calls_by_trip(read_table(feed, "stop_times.txt"), trip_ids),
    )
    return service, day
