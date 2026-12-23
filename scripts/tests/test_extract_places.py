from extract_places import to_amenity_places


def test_keeps_amenities_and_rounds_coordinates() -> None:
    rows = [
        (
            "Blue Bottle",
            0.9,
            "open",
            "coffee_shop",
            "coffee_shop",
            None,
            -122.4194155,
            37.7749295,
        ),
    ]
    assert to_amenity_places(rows) == [("Blue Bottle", "coffee", -122.41942, 37.77493)]


def test_drops_low_confidence_closed_and_non_amenities() -> None:
    rows = [
        ("Ghost Cafe", 0.2, "open", "cafe", "cafe", None, -122.4, 37.7),
        ("Old Gym", 0.9, "permanently_closed", "gym", "gym", None, -122.4, 37.7),
        (
            "Corner Liquor",
            0.9,
            "open",
            "food_and_beverage_store",
            "liquor_store",
            None,
            -122.4,
            37.7,
        ),
    ]
    assert to_amenity_places(rows) == []


def test_unnamed_place_gets_a_label() -> None:
    rows = [(None, 0.8, None, "park", "park", None, -122.0, 37.0)]
    assert to_amenity_places(rows) == [("Unnamed", "park", -122.0, 37.0)]


def test_empty_input() -> None:
    assert to_amenity_places([]) == []
