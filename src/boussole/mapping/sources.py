"""Data download: IGN LiDAR HD and OpenStreetMap."""

import io
from typing import Any

import httpx
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from boussole.mapping.geo import Frame

IGN_WMS = "https://data.geopf.fr/wms-r"
OVERPASS = "https://overpass-api.de/api/interpreter"
USER_AGENT = "boussole-map"

Grid = NDArray[np.float64]
Element = dict[str, Any]


def fetch_elevation(frame: Frame, model: str, client: httpx.Client) -> Grid:
    """Elevation (`MNT`) or height of vegetation and buildings (`MNH`), at 1 m.

    Pixels without data are NaN.
    """
    params = {
        "SERVICE": "WMS",
        "VERSION": "1.3.0",
        "REQUEST": "GetMap",
        "LAYERS": f"IGNF_LIDAR-HD_{model}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93",
        "STYLES": "",
        "FORMAT": "image/geotiff",
        "CRS": "EPSG:2154",
        "BBOX": ",".join(f"{v:.2f}" for v in frame.bbox_l93),
        "WIDTH": str(round(frame.width_m)),
        "HEIGHT": str(round(frame.height_m)),
    }
    response = client.get(IGN_WMS, params=params)
    response.raise_for_status()
    if "tif" not in response.headers.get("content-type", ""):
        raise RuntimeError(f"Unexpected response from IGN: {response.text[:300]}")
    grid = np.array(Image.open(io.BytesIO(response.content)), dtype=np.float64)
    grid[grid < -1000] = np.nan
    if np.isnan(grid).all():
        raise RuntimeError("No LiDAR HD for this area.")
    return grid


def fetch_osm(frame: Frame, client: httpx.Client) -> list[Element]:
    """Buildings, paths, water and barriers within the extent."""
    bbox = ",".join(f"{v:.6f}" for v in frame.bbox_wgs84())
    query = f"""[out:json][timeout:90];
(way[building]({bbox}); way[highway]({bbox}); way[barrier]({bbox});
 way[waterway]({bbox}); way[natural=water]({bbox}); way[landuse=cemetery]({bbox}););
out geom;"""
    response = client.post(OVERPASS, data={"data": query})
    response.raise_for_status()
    elements: list[Element] = response.json()["elements"]
    return elements
