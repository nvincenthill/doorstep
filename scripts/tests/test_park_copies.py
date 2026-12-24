from park_copies import (
    drop_distant_park_copies,
    is_large_park_name,
    name_start_groups,
    normalize_name,
    park_name_groups,
)

# About 0.009 degrees of latitude is 1 km.
REDWOOD = (-122.165, 37.811)


def park(name: str, lon: float, lat: float) -> tuple[str, str, float, float]:
    return (name, "park", lon, lat)


def redwood_records() -> list[tuple[str, str, float, float]]:
    lon, lat = REDWOOD
    return [
        park("Redwood Regional Park", lon, lat),
        park("Redwood Regional Park", lon + 0.004, lat + 0.002),
        park("Stream Trail Redwood Regional Park", lon - 0.02, lat - 0.02),
    ]


def test_normalize_name_drops_punctuation_and_case():
    assert normalize_name("Peña Adobe  Regional-Park!") == "pe a adobe regional park"


def test_is_large_park_name_needs_a_large_park_word_and_three_words():
    assert is_large_park_name("redwood regional park")
    assert not is_large_park_name("central park")
    assert not is_large_park_name("lake elizabeth park")


def test_park_name_groups_put_a_longer_name_in_the_group_of_its_part():
    names = ["Redwood Regional Park", "Redwood Regional Park Oakland", "Mosswood Park"]
    assert park_name_groups(names) == {
        "redwood regional park": [0, 1],
        "redwood regional park oakland": [1],
    }


def test_drops_a_copy_far_from_the_park():
    copy = park("Redwood Regional Park Oakland", -122.2721, 37.8027)
    kept = drop_distant_park_copies([*redwood_records(), copy])
    assert copy not in kept
    assert kept == redwood_records()


def test_keeps_a_record_inside_the_distance_limit():
    lon, lat = REDWOOD
    entrance = park("Redwood Regional Park Skyline Gate", lon, lat + 0.045)
    places = [*redwood_records(), entrance]
    assert drop_distant_park_copies(places) == places


def test_keeps_all_records_of_a_name_with_two_clusters():
    places = [
        park("Spring Lake Regional Park", -122.65, 38.45),
        park("Spring Lake Regional Park", -122.651, 38.451),
        park("Spring Lake Regional Park", -121.90, 37.30),
        park("Spring Lake Regional Park", -121.901, 37.301),
    ]
    assert drop_distant_park_copies(places) == places


def test_keeps_a_group_with_fewer_than_three_records():
    places = [
        park("Coyote Hills Regional Park", -122.09, 37.55),
        park("Coyote Hills Regional Park", -122.40, 37.80),
    ]
    assert drop_distant_park_copies(places) == places


def test_keeps_other_amenities_with_the_same_name():
    cafe = ("Redwood Regional Park Cafe", "coffee", -122.2721, 37.8027)
    places = [*redwood_records(), cafe]
    assert drop_distant_park_copies(places) == places


def test_empty_list():
    assert drop_distant_park_copies([]) == []


GOLDEN_GATE = (-122.4862, 37.7694)


def golden_gate_records(count: int) -> list[tuple[str, str, float, float]]:
    lon, lat = GOLDEN_GATE
    return [park("Golden Gate Park", lon + i * 0.003, lat) for i in range(count)]


def test_name_start_groups_use_only_the_start_of_a_name():
    names = ["Laguna Park", "Rancho Laguna Park", "Laguna Park Oakland"]
    assert name_start_groups(names) == {
        "laguna park": [0, 2],
        "rancho laguna park": [1],
        "laguna park oakland": [2],
    }


def test_drops_a_far_copy_of_a_park_with_most_records_in_one_place():
    copy = park("Golden Gate Park San Francisco", -122.2708, 37.8044)
    kept = drop_distant_park_copies([*golden_gate_records(4), copy])
    assert copy not in kept
    assert len(kept) == 4


def test_keeps_a_common_name_with_records_in_many_towns():
    places = [
        park("Veterans Park", -122.0, 37.0),
        park("Veterans Park", -122.3, 37.5),
        park("Veterans Park", -121.9, 37.9),
        park("Veterans Park", -122.6, 38.2),
    ]
    assert drop_distant_park_copies(places) == places


def test_keeps_a_name_with_a_core_that_is_too_small():
    copy = park("Golden Gate Park San Francisco", -122.2708, 37.8044)
    places = [*golden_gate_records(3), copy]
    assert drop_distant_park_copies(places) == places
