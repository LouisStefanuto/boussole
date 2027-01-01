import json
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from typer.testing import CliRunner

from boussole import cli
from boussole.mapping.geo import Frame
from boussole.mapping.render import BUILDING, WHITE, YELLOW, contour_levels, render

FRAME = Frame.around(45.0, 4.6, 400, 300, 1.0)


def apply(
    georef: dict[str, list[float]], lat: float, lon: float
) -> tuple[float, float]:
    dlat, dlon = lat - georef["origin"][0], lon - georef["origin"][1]
    return (
        georef["x"][0] * dlon + georef["x"][1] * dlat + georef["x"][2],
        georef["y"][0] * dlon + georef["y"][1] * dlat + georef["y"][2],
    )


def test_georef_matches_projection() -> None:
    assert FRAME.size == (400, 300)
    ((x, y),) = FRAME.pixels([4.6], [45.0])
    assert (x, y) == pytest.approx((200, 150), abs=0.01)
    assert apply(FRAME.georef(), 45.0, 4.6) == pytest.approx((200, 150), abs=0.2)


def test_contour_levels_are_multiples_of_interval() -> None:
    assert contour_levels(np.array([[101.0, 119.0]]), 5) == [105, 110, 115]


def fake_data() -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]]]:
    ground = np.tile(np.linspace(100, 130, 400), (300, 1))
    canopy = np.zeros((300, 400))
    canopy[:, 250:] = 10
    square = [(4.599, 44.9995), (4.5995, 44.9995), (4.5995, 44.9999), (4.599, 44.9999)]
    building = {
        "tags": {"building": "yes"},
        "geometry": [{"lon": lon, "lat": lat} for lon, lat in [*square, square[0]]],
    }
    return ground, canopy, [building]


def test_render_colours_open_land_forest_and_buildings() -> None:
    ground, canopy, elements = fake_data()
    image = render(FRAME, ground, canopy, elements)
    assert image.size == (400, 300)
    assert image.getpixel((20, 40)) == YELLOW
    assert image.getpixel((390, 40)) == WHITE
    ((x, y),) = FRAME.pixels([4.59925], [44.9997])
    assert image.getpixel((round(x), round(y))) == BUILDING


def test_map_command_writes_image_and_georef(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ground, canopy, elements = fake_data()
    monkeypatch.setattr(
        cli,
        "fetch_elevation",
        lambda frame, model, client: ground if model == "MNT" else canopy,
    )
    monkeypatch.setattr(cli, "fetch_osm", lambda frame, client: elements)
    result = CliRunner().invoke(
        cli.app,
        [
            "map",
            "--lat",
            "45",
            "--lon",
            "4.6",
            "--width",
            "400",
            "--height",
            "300",
            "--resolution",
            "1",
            "--out",
            str(tmp_path),
        ],
    )
    assert result.exit_code == 0, result.output
    meta = json.loads((tmp_path / "map.json").read_text())
    assert (meta["width"], meta["height"]) == (400, 300)
    assert (tmp_path / "map.png").stat().st_size > 0
