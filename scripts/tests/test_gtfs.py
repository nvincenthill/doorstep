import io
import zipfile
from datetime import date

import pytest

from gtfs import (
    active_services,
    line_name,
    load_average_service,
    parse_seconds,
    shared_hops,
    typical_wednesday,
    wait_seconds,
)

WEEKDAYS = "monday,tuesday,wednesday,thursday,friday,saturday,sunday"
CALENDAR = f"""service_id,{WEEKDAYS},start_date,end_date
WK,1,1,1,1,1,0,0,20270101,20270331
SA,0,0,0,0,0,1,0,20270101,20270331"""
# January 6 has no weekday service, as in a holiday week.
EXCEPTIONS = "service_id,date,exception_type\nWK,20270106,2\nSA,20270106,1"
ROUTES = "route_id,route_short_name,route_long_name\n1,Yellow-N,Long"
TRIPS = """route_id,service_id,trip_id,direction_id
1,WK,t1,0
1,WK,t2,0
1,WK,late,0
1,SA,sat,0"""
STOPS = "stop_id,stop_lat,stop_lon\nA,37.80,-122.27\nB,37.81,-122.27\nC,37.82,-122.27"
STOP_TIMES = """trip_id,arrival_time,departure_time,stop_id,stop_sequence
t1,07:10:00,07:11:00,B,2
t1,07:00:00,07:00:00,A,1
t1,07:20:00,07:20:00,C,3
t2,08:00:00,08:00:00,A,1
t2,08:12:00,08:12:00,B,2
t2,08:19:00,08:19:00,C,3
late,24:10:00,24:10:00,A,1
late,24:15:00,24:15:00,B,2
sat,08:00:00,08:00:00,A,1
sat,08:01:00,08:01:00,B,2"""


def make_feed() -> zipfile.ZipFile:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as feed:
        feed.writestr("calendar.txt", "\ufeff" + CALENDAR)
        feed.writestr("calendar_dates.txt", EXCEPTIONS)
        feed.writestr("routes.txt", ROUTES)
        feed.writestr("trips.txt", TRIPS)
        feed.writestr("stops.txt", STOPS)
        feed.writestr("stop_times.txt", STOP_TIMES)
    return zipfile.ZipFile(buffer)


def test_average_service_of_a_feed() -> None:
    service, day = load_average_service("BART", make_feed(), date(2027, 1, 1))
    assert day == date(2027, 1, 13)
    assert service.trip_count == 2
    assert [stop.stop_id for stop in service.stops] == ["A", "B", "C"]
    assert {stop.line for stop in service.stops} == {"BART Yellow"}
    assert [(ride.start, ride.end, ride.seconds) for ride in service.rides] == [
        (0, 1, (600 + 720) / 2),
        (1, 2, (540 + 420) / 2),
    ]


def test_calendar_exceptions() -> None:
    row = dict.fromkeys(WEEKDAYS.split(","), "1")
    calendar = [
        {"service_id": "WK", "start_date": "20270101", "end_date": "20270131", **row}
    ]
    removed = [{"service_id": "WK", "date": "20270106", "exception_type": "2"}]
    assert active_services(calendar, [], date(2027, 1, 6)) == {"WK"}
    assert active_services(calendar, removed, date(2027, 1, 6)) == set()
    assert active_services(calendar, [], date(2027, 2, 1)) == set()


def test_a_feed_with_no_service_is_an_error() -> None:
    with pytest.raises(ValueError, match="no Wednesday service"):
        typical_wednesday([], [], [], date(2027, 1, 1))


def test_times_after_midnight() -> None:
    assert parse_seconds("24:10:05") == 87005
    assert parse_seconds("7:00:00") == 25200


def test_wait_is_half_the_headway_with_a_limit() -> None:
    assert wait_seconds(12) == 300
    assert wait_seconds(1) == 900


def test_line_names() -> None:
    assert line_name("AC Transit", {"route_short_name": "51B"}) == "AC Transit 51B"
    route = {"route_short_name": "", "route_long_name": "Vallejo"}
    assert line_name("SF Bay Ferry", route) == "SF Bay Ferry Vallejo"


def test_lines_on_the_same_track_share_a_wait() -> None:
    red, blue = ("red", "0"), ("blue", "0")
    hops = {
        (red, "tube", "city"): [400, 420],
        (blue, "tube", "city"): [410],
        (blue, "branch", "tube"): [300],
    }
    assert shared_hops(hops) == {(("shared", ""), "tube", "city"): [400, 420, 410]}
