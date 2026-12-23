import re

# The order is the byte order of the hex and address files.
AMENITY_TYPES: tuple[str, ...] = (
    "grocery",
    "convenience",
    "pharmacy",
    "bank",
    "farmers_market",
    "transit",
    "doctor",
    "childcare",
    "elementary_school",
    "high_school",
    "library",
    "park",
    "dog_park",
    "gym",
    "swimming_pool",
    "restaurant",
    "coffee",
    "bar",
    "movie_theater",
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
    "dog_park": "dog_park",
    "pharmacy_and_drug_store": "pharmacy",
    # Many Bay Area schools teach kindergarten to grade 8 in one building.
    "elementary_school": "elementary_school",
    "middle_school": "elementary_school",
    "high_school": "high_school",
    "library": "library",
    "convenience_store": "convenience",
    "bank_or_credit_union": "bank",
    "farmers_market": "farmers_market",
    "preschool": "childcare",
    "primary_care_or_general_clinic": "doctor",
    "urgent_care_clinic": "doctor",
    "pediatric_clinic": "doctor",
    "hospital": "doctor",
    "movie_theater": "movie_theater",
    "bar": "bar",
    "restaurant": "restaurant",
    "casual_eatery": "restaurant",
    "fast_food_restaurant": "restaurant",
}

TAXONOMY_TO_AMENITY = {
    "gym": "gym",
    "cycle_studio": "gym",
    "train_station": "transit",
    "light_rail_and_subway_station": "transit",
    "metro_station": "transit",
    "day_care_preschool": "childcare",
    "child_care_and_day_care": "childcare",
    # The basic category also holds ambulance services, which are not care.
    "emergency_or_urgent_care_facility": "doctor",
    # The basic category also holds swimming teachers.
    "swimming_pool": "swimming_pool",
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
