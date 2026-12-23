import gzip
import json
import re
from pathlib import Path

import h3
import numpy as np

from amenities import AMENITY_TYPES
from overture import DATA_DIR, OVERTURE_RELEASE
from walk import DISTANCE_STEP_METERS, TOO_FAR_CODE

# A resolution-6 cell is about 36 km². In a dense city it holds about 20k
# addresses, so one chunk is a few hundred kB before gzip.
CHUNK_RESOLUTION = 6
ADDRESS_DIR = DATA_DIR / "addresses"
QUANT_MAX = 65535

Bbox = tuple[float, float, float, float]

ORDINAL = re.compile(r"^(\d+)(ST|ND|RD|TH)$")


def display_word(word: str) -> str:
    ordinal = ORDINAL.match(word)
    if ordinal:
        # Some sources pad ordinals ("01ST ST"), and nobody writes them so.
        return str(int(ordinal.group(1))) + ordinal.group(2).lower()
    prefix, apostrophe, rest = word.partition("'")
    if apostrophe and len(prefix) == 1:
        return f"{prefix.upper()}'{display_word(rest)}"
    return word[:1].upper() + word[1:].lower()


def display_street(street: str) -> str:
    return " ".join(display_word(word) for word in street.split())


def display_city(city: str) -> str:
    # Contra Costa gives a numeric area code for some unincorporated addresses.
    if city[:1].isdigit():
        return ""
    return display_street(city)


def number_sort_key(number: str) -> tuple[int, str]:
    digits = re.match(r"\d+", number)
    return (int(digits.group()) if digits else 0, number)


def cell_bbox(cell: str) -> Bbox:
    corners = np.array(h3.cell_to_boundary(cell))
    lat, lon = corners[:, 0], corners[:, 1]
    return (float(lon.min()), float(lat.min()), float(lon.max()), float(lat.max()))


def quantize(values: np.ndarray, low: float, high: float) -> np.ndarray:
    scaled = (values - low) / (high - low) * QUANT_MAX
    return np.clip(np.rint(scaled), 0, QUANT_MAX).astype("<u2")


def encode_chunk(
    lon: np.ndarray, lat: np.ndarray, codes: np.ndarray, bbox: Bbox
) -> bytes:
    """Positions as 16-bit steps across the box, then one code block per amenity."""
    west, south, east, north = bbox
    return (
        quantize(lon, west, east).tobytes()
        + quantize(lat, south, north).tobytes()
        + codes.astype(np.uint8).tobytes()
    )


def chunk_order(numbers: list[str], streets: list[str], cities: list[str]) -> list[int]:
    return sorted(
        range(len(numbers)),
        key=lambda i: (cities[i], streets[i], number_sort_key(numbers[i])),
    )


def chunk_text(
    numbers: list[str], streets: list[str], cities: list[str]
) -> dict[str, list]:
    """Street and city names once, and an index for each address."""
    street_names = sorted(set(streets))
    city_names = sorted(set(cities))
    street_index = {name: i for i, name in enumerate(street_names)}
    city_index = {name: i for i, name in enumerate(city_names)}
    return {
        "streets": street_names,
        "cities": city_names,
        "number": numbers,
        "street": [street_index[name] for name in streets],
        "city": [city_index[name] for name in cities],
    }


def street_index(
    chunk_streets: list[tuple[list[str], list[str]]],
) -> dict[str, list]:
    """For each street and city, the chunks that hold one of its addresses."""
    chunks_of: dict[tuple[str, str], list[int]] = {}
    for chunk, (streets, cities) in enumerate(chunk_streets):
        for key in sorted(set(zip(streets, cities, strict=True))):
            chunks_of.setdefault(key, []).append(chunk)
    keys = sorted(chunks_of)
    cities = sorted({city for _, city in keys})
    city_position = {city: i for i, city in enumerate(cities)}
    return {
        "cities": cities,
        "streets": [
            [street, city_position[city], chunks_of[(street, city)]]
            for street, city in keys
        ],
    }


def write_chunk(
    directory: Path,
    cell: str,
    lon: np.ndarray,
    lat: np.ndarray,
    codes: np.ndarray,
    text: tuple[list[str], list[str], list[str]],
) -> dict:
    numbers, streets, cities = text
    order = chunk_order(numbers, streets, cities)
    bbox = cell_bbox(cell)
    payload = encode_chunk(lon[order], lat[order], codes[:, order], bbox)
    gzipped = gzip.compress(payload, compresslevel=9, mtime=0)
    (directory / f"{cell}.bin.gz").write_bytes(gzipped)
    sorted_text = chunk_text(
        [numbers[i] for i in order],
        [streets[i] for i in order],
        [cities[i] for i in order],
    )
    (directory / f"{cell}.json").write_text(
        json.dumps(sorted_text, separators=(",", ":"))
    )
    return {"cell": cell, "count": len(order), "bbox": [round(v, 6) for v in bbox]}


def write_address_chunks(addresses: dict[str, np.ndarray], codes: np.ndarray) -> None:
    ADDRESS_DIR.mkdir(parents=True, exist_ok=True)
    for old in ADDRESS_DIR.glob("*"):
        old.unlink()
    chunk_cells = addresses[f"cell_{CHUNK_RESOLUTION}"]
    streets = [display_street(street) for street in addresses["street"]]
    cities = [display_city(city) for city in addresses["city"]]
    numbers = list(addresses["number"])
    order = np.argsort(chunk_cells, kind="stable")
    boundaries = np.flatnonzero(np.diff(chunk_cells[order])) + 1
    chunks = []
    chunk_streets = []
    for members in np.split(order, boundaries):
        cell = h3.int_to_str(int(chunk_cells[members[0]]))
        text = (
            [numbers[i] for i in members],
            [streets[i] for i in members],
            [cities[i] for i in members],
        )
        chunks.append(
            write_chunk(
                ADDRESS_DIR,
                cell,
                addresses["lon"][members],
                addresses["lat"][members],
                codes[:, members],
                text,
            )
        )
        chunk_streets.append((text[1], text[2]))
    index = {
        "release": OVERTURE_RELEASE,
        "amenities": list(AMENITY_TYPES),
        "distanceStep": DISTANCE_STEP_METERS,
        "tooFarCode": TOO_FAR_CODE,
        "chunks": chunks,
    }
    (ADDRESS_DIR / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    (ADDRESS_DIR / "streets.json").write_text(
        json.dumps(street_index(chunk_streets), separators=(",", ":"))
    )
    print(f"Addresses: {len(numbers):,} in {len(chunks)} chunks")
