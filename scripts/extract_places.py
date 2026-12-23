import json
from collections import Counter

from amenities import AMENITY_TYPES, classify_place, is_usable_place
from overture import (
    BAY_AREA_BBOX,
    DATA_DIR,
    OVERTURE_RELEASE,
    bbox_where_clause,
    connect,
    theme_path,
)

OptionalText = str | None
PlaceRow = tuple[
    OptionalText,
    float | None,
    OptionalText,
    OptionalText,
    OptionalText,
    OptionalText,
    float,
    float,
]
Place = tuple[str, str, float, float]

COORDINATE_DECIMALS = 5
UNNAMED_PLACE = "Unnamed"


def query_places() -> list[PlaceRow]:
    query = f"""
        SELECT names.primary, confidence, operating_status, basic_category,
               taxonomy.primary, brand.names.primary, ST_X(geometry), ST_Y(geometry)
        FROM read_parquet('{theme_path("places", "place")}', hive_partitioning = 1)
        WHERE {bbox_where_clause(BAY_AREA_BBOX)}
    """
    return connect().sql(query).fetchall()


def to_amenity_places(rows: list[PlaceRow]) -> list[Place]:
    places = []
    for name, confidence, status, category, taxonomy, brand, lon, lat in rows:
        if not is_usable_place(confidence, status):
            continue
        amenity = classify_place(category, taxonomy, brand, name)
        if amenity is None:
            continue
        places.append(
            (
                name or UNNAMED_PLACE,
                amenity,
                round(lon, COORDINATE_DECIMALS),
                round(lat, COORDINATE_DECIMALS),
            )
        )
    return places


def main() -> None:
    places = to_amenity_places(query_places())
    counts = Counter(amenity for _, amenity, _, _ in places)
    for amenity in AMENITY_TYPES:
        print(f"{amenity:>10}: {counts[amenity]:,}")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    output = {"release": OVERTURE_RELEASE, "places": places}
    path = DATA_DIR / "places.json"
    path.write_text(json.dumps(output, separators=(",", ":"), ensure_ascii=False))
    print(f"Wrote {len(places):,} places to {path}")


if __name__ == "__main__":
    main()
