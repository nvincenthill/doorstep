from amenities import AMENITY_TYPES, classify_place, is_usable_place


def test_grocery_from_taxonomy() -> None:
    assert classify_place("food_and_beverage_store", "grocery_store", None) == "grocery"
    assert (
        classify_place("food_and_beverage_store", "asian_grocery_store", None)
        == "grocery"
    )
    assert classify_place("shopping", "warehouse_club_store", "Costco") == "grocery"


def test_grocery_brand_only_counts_inside_food_stores() -> None:
    assert (
        classify_place(
            "food_and_beverage_store", "specialty_foods_store", "Trader Joe's"
        )
        == "grocery"
    )
    assert (
        classify_place("pharmacy_and_drug_store", "pharmacy", "Safeway") == "pharmacy"
    )
    assert classify_place("gas_station", "gas_station", "Safeway") is None


def test_liquor_store_is_not_grocery() -> None:
    assert classify_place("food_and_beverage_store", "liquor_store", None) is None


def test_other_amenities() -> None:
    assert classify_place("gym", "gym", "Planet Fitness") == "gym"
    assert classify_place("sport_or_fitness_facility", "cycle_studio", None) == "gym"
    assert classify_place("cafe", "cafe", None) == "coffee"
    assert classify_place("dog_park", "dog_park", None) == "park"
    assert classify_place("high_school", "high_school", None) == "school"
    assert classify_place("train_station", "train_station", None) == "transit"
    assert (
        classify_place(
            "public_transit_facility_or_service", "light_rail_and_subway_station", None
        )
        == "transit"
    )
    assert classify_place("library", "library", None) == "library"


def test_unknown_and_missing_categories() -> None:
    assert classify_place(None, None, None) is None
    assert classify_place("dance_studio", "dance_studio", None) is None
    assert (
        classify_place("public_transit_facility_or_service", "bus_station", None)
        is None
    )


def test_every_mapped_amenity_is_a_known_type() -> None:
    samples = [
        classify_place(category, category, None)
        for category in ["gym", "cafe", "park", "pharmacy_and_drug_store", "library"]
    ]
    assert all(sample in AMENITY_TYPES for sample in samples)


def test_usable_place_confidence_boundary() -> None:
    assert is_usable_place(0.5, "open")
    assert not is_usable_place(0.49, "open")
    assert not is_usable_place(None, "open")


def test_usable_place_excludes_closed() -> None:
    assert is_usable_place(0.9, None)
    assert is_usable_place(0.9, "temporarily_closed")
    assert not is_usable_place(0.9, "permanently_closed")


def test_freight_rail_is_not_a_station() -> None:
    for name in [
        "Union Pacific Railroad Company",
        "BNSF Richmond Yard",
        "Niles Canyon Railway",
        "Union Pacific Benicia Railyard",
    ]:
        assert classify_place("train_station", "train_station", None, name) is None


def test_real_stations_are_kept() -> None:
    for name in ["Glen Park", "Daly City BART station", "Ashby", "Palo Alto", None]:
        assert classify_place("train_station", "train_station", None, name) == "transit"
