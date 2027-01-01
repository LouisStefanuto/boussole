"""Dessin de la carte, avec les couleurs habituelles de la course d'orientation.

Jaune : terrain découvert. Blanc : bois. Vert clair : végétation basse.
Brun : courbes et routes. Noir : bâti, chemins, murs. Bleu : eau.
"""

import math
from collections.abc import Sequence
from typing import cast

import numpy as np
from contourpy import contour_generator
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from boussole.mapping.geo import Frame
from boussole.mapping.sources import Element, Grid

YELLOW = (255, 221, 154)
WHITE = (255, 255, 255)
LIGHT_GREEN = (198, 231, 180)
BROWN = (191, 101, 36)
ROAD = (235, 190, 145)
BLACK = (20, 20, 20)
BUILDING = (75, 75, 75)
BLUE = (0, 145, 215)
NORTH = (60, 90, 150)

SUPERSAMPLE = 2
LOW_VEGETATION_M = 0.8
CANOPY_M = 2.5
ATTRIBUTION = "© contributeurs OpenStreetMap (ODbL) · LiDAR HD © IGN (Licence Ouverte)"

# Largeur en mètres des routes ; les autres voies sont des sentiers.
ROADS = {
    "motorway": 10.0,
    "trunk": 9.0,
    "primary": 8.0,
    "secondary": 7.0,
    "tertiary": 6.0,
    "unclassified": 4.5,
    "residential": 4.5,
    "living_street": 4.0,
    "pedestrian": 4.0,
    "service": 3.0,
}
Point = tuple[float, float]


def smooth(grid: Grid, sigma: float) -> Grid:
    """Flou gaussien séparable, sans dépendance à SciPy."""
    filled = np.where(np.isnan(grid), np.nanmean(grid), grid)
    radius = int(3 * sigma)
    kernel = np.exp(-(np.arange(-radius, radius + 1) ** 2) / (2 * sigma**2))
    kernel /= kernel.sum()
    for axis in (0, 1):
        pad = [(radius, radius) if a == axis else (0, 0) for a in (0, 1)]
        padded = np.pad(filled, pad, mode="edge")
        filled = np.apply_along_axis(np.convolve, axis, padded, kernel, mode="valid")
    return filled


def contour_levels(grid: Grid, interval: float) -> list[float]:
    """Altitudes des courbes présentes dans la grille."""
    first = math.floor(float(np.nanmin(grid)) / interval) + 1
    last = math.ceil(float(np.nanmax(grid)) / interval)
    return [k * interval for k in range(first, last)]


def _vegetation(height: Grid, size: tuple[int, int]) -> Image.Image:
    base = Image.new("RGB", size, YELLOW)
    filled = np.nan_to_num(height)
    for threshold, colour in ((LOW_VEGETATION_M, LIGHT_GREEN), (CANOPY_M, WHITE)):
        mask = Image.fromarray(((filled > threshold) * 255).astype(np.uint8))
        mask = mask.filter(ImageFilter.MedianFilter(5)).resize(
            size, Image.Resampling.BILINEAR
        )
        base.paste(colour, mask=mask.point(lambda v: 255 if v > 127 else 0))
    return base


def _dashed(
    draw: ImageDraw.ImageDraw,
    points: Sequence[Point],
    width: int,
    dash: float,
    gap: float,
) -> None:
    offset = 0.0
    for (x1, y1), (x2, y2) in zip(points, points[1:], strict=False):
        length = math.hypot(x2 - x1, y2 - y1)
        position = -offset
        while position < length:
            a, b = max(position, 0.0), min(position + dash, length)
            if b > a:
                draw.line(
                    [
                        (x1 + (x2 - x1) * a / length, y1 + (y2 - y1) * a / length),
                        (x1 + (x2 - x1) * b / length, y1 + (y2 - y1) * b / length),
                    ],
                    fill=BLACK,
                    width=width,
                )
            position += dash + gap
        offset = (offset + length) % (dash + gap)


def render(
    frame: Frame,
    ground: Grid,
    height: Grid,
    elements: list[Element],
    *,
    scale: int = 4000,
    interval: float = 5.0,
    title: str = "Boussole",
) -> Image.Image:
    """Compose la carte à partir des grilles à 1 m et des objets OpenStreetMap."""
    width_px, height_px = frame.size
    size = (width_px * SUPERSAMPLE, height_px * SUPERSAMPLE)
    px_per_m = SUPERSAMPLE / frame.resolution
    image = _vegetation(height, size)
    draw = ImageDraw.Draw(image)

    def metres(value: float) -> int:
        return max(1, round(value * px_per_m))

    def project(element: Element) -> list[Point]:
        geometry = element.get("geometry") or []
        if not geometry:
            return []
        points = frame.pixels(
            [p["lon"] for p in geometry], [p["lat"] for p in geometry]
        )
        return [(x * SUPERSAMPLE, y * SUPERSAMPLE) for x, y in points]

    # Courbes de niveau ; une maîtresse toutes les cinq.
    terrain = smooth(ground, 3.0)
    rows, cols = terrain.shape
    generator = contour_generator(z=terrain)
    for level in contour_levels(terrain, interval):
        index = round(level / interval) % 5 == 0
        # Type de sortie par défaut de contourpy : une liste de lignes (N, 2).
        for line in cast(list[Grid], generator.lines(level)):
            points = [
                (x / (cols - 1) * size[0], y / (rows - 1) * size[1]) for x, y in line
            ]
            if len(points) > 3:
                draw.line(
                    points,
                    fill=BROWN,
                    width=metres(1.6 if index else 0.8),
                    joint="curve",
                )

    shapes = [(e.get("tags", {}), project(e)) for e in elements]
    shapes = [(tags, points) for tags, points in shapes if len(points) > 1]

    for tags, points in shapes:
        if tags.get("natural") == "water" and len(points) > 2:
            draw.polygon(points, fill=BLUE, outline=BLACK)
        elif "waterway" in tags:
            draw.line(points, fill=BLUE, width=metres(2.0), joint="curve")
        elif tags.get("landuse") == "cemetery":
            draw.line(points, fill=BLACK, width=metres(1.0))

    roads = [(t, p) for t, p in shapes if t.get("highway") in ROADS]
    for tags, points in roads:
        draw.line(
            points,
            fill=BLACK,
            width=metres(ROADS[tags["highway"]] + 1.4),
            joint="curve",
        )
    for tags, points in roads:
        draw.line(
            points, fill=ROAD, width=metres(ROADS[tags["highway"]]), joint="curve"
        )

    for tags, points in shapes:
        highway = tags.get("highway")
        if highway and highway not in ROADS and highway != "proposed":
            dash = 8.0 if highway == "track" else 3.5
            _dashed(draw, points, metres(1.4), dash * px_per_m, 1.5 * px_per_m)
        elif tags.get("barrier") in {
            "wall",
            "retaining_wall",
            "city_wall",
            "fence",
            "hedge",
        }:
            draw.line(points, fill=BLACK, width=metres(1.0))

    for tags, points in shapes:
        if "building" in tags and len(points) > 2:
            draw.polygon(points, fill=BUILDING, outline=BLACK)

    _north_lines(draw, size, frame.grid_convergence(), 250 * px_per_m, metres(0.6))
    image = image.resize((width_px, height_px), Image.Resampling.LANCZOS)
    _legend(image, frame, title, scale, interval)
    return image


def _north_lines(
    draw: ImageDraw.ImageDraw,
    size: tuple[int, int],
    convergence: float,
    spacing: float,
    width: int,
) -> None:
    # Direction du nord géographique dans la grille Lambert-93.
    shift = math.tan(math.radians(-convergence)) * size[1]
    x = spacing / 2
    while x < size[0]:
        top = (x + shift / 2, 0.0)
        draw.line([(x - shift / 2, size[1]), top], fill=NORTH, width=width)
        arrow = 12 * width
        draw.polygon(
            [top, (top[0] - arrow / 3, arrow), (top[0] + arrow / 3, arrow)], fill=NORTH
        )
        x += spacing


def _legend(
    image: Image.Image, frame: Frame, title: str, scale: int, interval: float
) -> None:
    unit = max(10, image.width // 90)
    font = ImageFont.load_default(size=unit * 1.4)
    small = ImageFont.load_default(size=unit)
    draw = ImageDraw.Draw(image)
    bar = 100 / frame.resolution
    head = f"{title} · 1:{scale} · courbes : {interval:g} m · nord en haut"
    width = (
        max(draw.textlength(head, font), draw.textlength(ATTRIBUTION, small), bar)
        + 2 * unit
    )
    top = image.height - unit * 7
    draw.rectangle([0, top, width, image.height], fill=WHITE, outline=BLACK, width=2)
    draw.text((unit, top + unit * 0.5), head, font=font, fill=BLACK)
    y = top + unit * 3.2
    draw.line([(unit, y), (unit + bar, y)], fill=BLACK, width=max(2, unit // 4))
    for x in (unit, unit + bar / 2, unit + bar):
        draw.line([(x, y - unit / 2), (x, y + unit / 2)], fill=BLACK, width=2)
    draw.text((unit * 1.6 + bar, y - unit * 0.6), "100 m", font=small, fill=BLACK)
    draw.text((unit, top + unit * 4.8), ATTRIBUTION, font=small, fill=BLACK)
