from pathlib import Path

import duckdb

# Pin the release so that two runs of the pipeline give the same data.
OVERTURE_RELEASE = "2026-12-16.0"

# The nine Bay Area counties, from Sonoma and Napa in the north to Santa Clara
# in the south.
BAY_AREA_BBOX = (-123.1, 36.9, -121.2, 38.9)

DATA_DIR = Path(__file__).resolve().parent.parent / "web" / "public" / "data"


def theme_path(theme: str, feature_type: str) -> str:
    return (
        f"s3://overturemaps-us-west-2/release/{OVERTURE_RELEASE}"
        f"/theme={theme}/type={feature_type}/*"
    )


def bbox_where_clause(bbox: tuple[float, float, float, float]) -> str:
    west, south, east, north = bbox
    return (
        f"bbox.xmin BETWEEN {west} AND {east} AND bbox.ymin BETWEEN {south} AND {north}"
    )


def connect() -> duckdb.DuckDBPyConnection:
    connection = duckdb.connect()
    connection.sql(
        "INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; "
        "SET s3_region='us-west-2';"
    )
    return connection
