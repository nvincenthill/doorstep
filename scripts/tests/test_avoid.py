from shapely import LineString

from amenities import AMENITY_TYPES
from avoid import (
    freeway_name,
    is_active_site,
    is_airport,
    is_nightlife,
    is_unpleasant_plant,
    surface_parts,
)
from build_avoid import SCHOOL_AMENITIES

LINE = LineString([(0, 0), (100, 0)])


def test_airports_without_heliports_and_seaplane_bases() -> None:
    assert is_airport("international_airport", "San Francisco International Airport")
    assert is_airport("airport", None)
    assert not is_airport("military_airport", "Q Area Heliport")
    assert not is_airport("seaplane_airport", "Lost Isle")
    assert not is_airport("runway", None)


def test_quiet_plants_are_left_out() -> None:
    assert is_unpleasant_plant("gas")
    assert is_unpleasant_plant("solar;gas")
    assert is_unpleasant_plant(None)
    assert not is_unpleasant_plant("solar")
    assert not is_unpleasant_plant("solar;battery")


def test_former_sites_are_left_out() -> None:
    assert is_active_site("Altamont Landfill")
    assert is_active_site(None)
    assert not is_active_site("UC Davis Former Landfill")
    assert not is_active_site("Kalkar Quarry (disused)")


def test_nightlife_uses_the_place_quality_rules() -> None:
    assert is_nightlife("bar", 0.5, "open")
    assert not is_nightlife("bar", 0.49, "open")
    assert not is_nightlife("bar", 0.9, "permanently_closed")
    assert not is_nightlife("cafe", 0.9, "open")


def test_freeway_name_prefers_the_interstate_number() -> None:
    state = {"network": "US:CA", "ref": "1"}
    interstate = {"network": "US:I", "ref": "280"}
    scenic = {"network": "US:CA:Scenic", "ref": None}
    assert freeway_name([scenic, state, interstate], "Serra Freeway") == "I-280"
    assert freeway_name([scenic], "Serra Freeway") == "Serra Freeway"
    assert freeway_name(None, None) is None


def test_surface_parts_without_flags_is_the_full_line() -> None:
    assert [part.length for part in surface_parts(LINE, None)] == [100]


def test_surface_parts_cuts_the_tunnel() -> None:
    flags = [
        {"values": ["is_bridge"], "between": [0.0, 0.1]},
        {"values": ["is_tunnel"], "between": [0.25, 0.75]},
    ]
    parts = surface_parts(LINE, flags)
    assert [part.bounds[0::2] for part in parts] == [(0, 25), (75, 100)]


def test_surface_parts_of_a_full_tunnel_is_empty() -> None:
    assert surface_parts(LINE, [{"values": ["is_tunnel"], "between": None}]) == []


def test_avoid_schools_cover_both_school_amenities() -> None:
    assert SCHOOL_AMENITIES <= set(AMENITY_TYPES)
    assert "school" not in AMENITY_TYPES
