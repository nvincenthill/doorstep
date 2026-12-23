import re

AMENITY_TYPES: tuple[str, ...] = (
    "grocery",
    "gym",
    "coffee",
    "park",
    "pharmacy",
    "school",
    "transit",
    "library",
)

MIN_CONFIDENCE = 0.5

GROCERY_TAXONOMY = {"wholesale_grocer", "warehouse_club_store", "supermarket"}

# Overture tags several large grocery chains as specialty or health food stores.
# We trust the brand only inside the food store category, so a chain's gas
# station or pharmacy does not count as a grocery store.
GROCERY_BRANDS = {
    "Trader Joe's",
    "Whole Foods Market",
    "Sprouts Farmers Market",
    "Safeway",
    "Lucky Supermarkets",
    "Costco",
    "Grocery Outlet",
    "Grocery Outlet Bargain Market",
    "Raley's",
    "Nob Hill Foods",
    "Mollie Stone's Markets",
    "Smart & Final",
    "99 Ranch Market",
    "Berkeley Bowl",
}

# Overture tags freight railroads, rail yards and tourist railways as train
# stations. A resident cannot commute from any of them.
NOT_A_STATION = re.compile(
    r"railroad|railway|rail ?yard|\byard\b|bnsf|union pacific"
    r"|trolley barn|monorail|tunnel",
    re.IGNORECASE,
)

BASIC_CATEGORY_TO_AMENITY = {
    "gym": "gym",
    "fitness_studio": "gym",
    "coffee_shop": "coffee",
    "cafe": "coffee",
    "park": "park",
    "dog_park": "park",
    "pharmacy_and_drug_store": "pharmacy",
    "elementary_school": "school",
    "middle_school": "school",
    "high_school": "school",
    "library": "library",
}

TAXONOMY_TO_AMENITY = {
    "gym": "gym",
    "cycle_studio": "gym",
    "train_station": "transit",
    "light_rail_and_subway_station": "transit",
    "metro_station": "transit",
}


def is_grocery(
    basic_category: str | None, taxonomy_primary: str | None, brand: str | None
) -> bool:
    if taxonomy_primary is not None and (
        taxonomy_primary.endswith("grocery_store")
        or taxonomy_primary in GROCERY_TAXONOMY
    ):
        return True
    return basic_category == "food_and_beverage_store" and brand in GROCERY_BRANDS


def is_station_name(name: str | None) -> bool:
    return name is None or NOT_A_STATION.search(name) is None


def classify_place(
    basic_category: str | None,
    taxonomy_primary: str | None,
    brand: str | None,
    name: str | None = None,
) -> str | None:
    if is_grocery(basic_category, taxonomy_primary, brand):
        return "grocery"
    if taxonomy_primary in TAXONOMY_TO_AMENITY:
        amenity = TAXONOMY_TO_AMENITY[taxonomy_primary]
        if amenity == "transit" and not is_station_name(name):
            return None
        return amenity
    if basic_category in BASIC_CATEGORY_TO_AMENITY:
        return BASIC_CATEGORY_TO_AMENITY[basic_category]
    return None


def is_usable_place(confidence: float | None, operating_status: str | None) -> bool:
    if confidence is None or confidence < MIN_CONFIDENCE:
        return False
    return operating_status != "permanently_closed"
