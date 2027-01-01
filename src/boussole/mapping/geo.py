"""Map extent in Lambert-93 and georeferencing to pixels."""

from dataclasses import dataclass

import numpy as np
from pyproj import Proj, Transformer

_TO_L93 = Transformer.from_crs("EPSG:4326", "EPSG:2154", always_xy=True)
_TO_WGS84 = Transformer.from_crs("EPSG:2154", "EPSG:4326", always_xy=True)


@dataclass(frozen=True)
class Frame:
    """Grid-north rectangle in Lambert-93, rendered at a given resolution."""

    xmin: float
    ymin: float
    width_m: float
    height_m: float
    resolution: float  # metres per pixel

    @classmethod
    def around(
        cls,
        lat: float,
        lon: float,
        width_m: float,
        height_m: float,
        resolution: float,
    ) -> "Frame":
        """Centre the rectangle on a GPS point."""
        x, y = _TO_L93.transform(lon, lat)
        return cls(x - width_m / 2, y - height_m / 2, width_m, height_m, resolution)

    @property
    def size(self) -> tuple[int, int]:
        """Image size in pixels."""
        return round(self.width_m / self.resolution), round(
            self.height_m / self.resolution
        )

    @property
    def bbox_l93(self) -> tuple[float, float, float, float]:
        """(xmin, ymin, xmax, ymax) in metres."""
        return (
            self.xmin,
            self.ymin,
            self.xmin + self.width_m,
            self.ymin + self.height_m,
        )

    def bbox_wgs84(self) -> tuple[float, float, float, float]:
        """(south, west, north, east), for Overpass."""
        xmin, ymin, xmax, ymax = self.bbox_l93
        lons, lats = _TO_WGS84.transform(
            [xmin, xmax, xmin, xmax], [ymin, ymin, ymax, ymax]
        )
        return min(lats), min(lons), max(lats), max(lons)

    def pixels(self, lons: list[float], lats: list[float]) -> list[tuple[float, float]]:
        """Project GPS points into the image."""
        xs, ys = _TO_L93.transform(lons, lats)
        top = self.ymin + self.height_m
        return [
            ((x - self.xmin) / self.resolution, (top - y) / self.resolution)
            for x, y in zip(xs, ys, strict=True)
        ]

    def grid_convergence(self) -> float:
        """Angle in degrees between grid north and true north."""
        lon, lat = _TO_WGS84.transform(
            self.xmin + self.width_m / 2, self.ymin + self.height_m / 2
        )
        return float(Proj("EPSG:2154").get_factors(lon, lat).meridian_convergence)

    def georef(self) -> dict[str, list[float]]:
        """Compute the lat/lon to pixels affine transform for the app."""
        width, height = self.size
        corners = [(0.0, float(height)), (float(width), float(height)), (0.0, 0.0)]
        top = self.ymin + self.height_m
        lons, lats = _TO_WGS84.transform(
            [self.xmin + x * self.resolution for x, _ in corners],
            [top - y * self.resolution for _, y in corners],
        )
        origin = [float(lats[0]), float(lons[0])]
        matrix = np.array(
            [
                [lon - origin[1], lat - origin[0], 1.0]
                for lon, lat in zip(lons, lats, strict=True)
            ]
        )

        def solve(values: list[float]) -> list[float]:
            return [float(v) for v in np.linalg.solve(matrix, values)]

        return {
            "origin": origin,
            "x": solve([c[0] for c in corners]),
            "y": solve([c[1] for c in corners]),
        }
