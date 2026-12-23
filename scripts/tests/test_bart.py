import io
import zipfile

import pytest

from bart import read_bart_stations, use_official_bart_stations

ROCKRIDGE = ("Rockridge BART", "transit", -122.25124, 37.84475)


def make_feed(rows: str) -> zipfile.ZipFile:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as feed:
        header = "stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station\n"
        feed.writestr("stops.txt", header + rows)
    return zipfile.ZipFile(buffer)


def test_reads_each_entrance_with_the_name_of_its_station() -> None:
    feed = make_feed(
        "ROCK,Rockridge,37.8449,-122.2513,1,\n"
        "ROCK-1,Rockridge,37.8449,-122.2513,0,ROCK\n"
        "ROCK-E,Main Entrance,37.84475,-122.25124,2,ROCK\n"
        "ROCK-W,West Entrance,37.8444,-122.252,2,ROCK\n"
    )
    west = ("Rockridge BART", "transit", -122.252, 37.8444)
    assert read_bart_stations(feed) == [ROCKRIDGE, west]


def test_a_station_with_no_entrance_is_an_error() -> None:
    with pytest.raises(ValueError, match="ROCK"):
        read_bart_stations(make_feed("ROCK,Rockridge,37.8449,-122.2513,1,\n"))


def test_a_feed_with_no_stations_is_an_error() -> None:
    with pytest.raises(ValueError, match="no entrance"):
        read_bart_stations(make_feed(""))


def test_adds_a_station_that_overture_does_not_have() -> None:
    assert use_official_bart_stations([], [ROCKRIDGE]) == [ROCKRIDGE]


def test_removes_false_bart_stations_and_second_points() -> None:
    places = [
        ("Santana Row BART Station", "transit", -121.948, 37.32),
        ("Bay Area Rapid Transit-Rockridge", "transit", -122.2512, 37.8447),
        ("Rockridge Station", "transit", -122.2512, 37.8462),
    ]
    assert use_official_bart_stations(places, [ROCKRIDGE]) == [ROCKRIDGE]


def test_keeps_other_rail_stations_and_other_places() -> None:
    places = [
        ("Millbrae Caltrain Station", "transit", -122.3868, 37.6),
        # The same name as a BART station, but in a different city.
        ("Rockridge", "transit", -121.9, 37.3),
        ("BART Cafe", "coffee", -122.2512, 37.8447),
    ]
    assert use_official_bart_stations(places, [ROCKRIDGE]) == [*places, ROCKRIDGE]
