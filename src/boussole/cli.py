"""Boussole command-line tools."""

import json
from pathlib import Path
from typing import Annotated

import httpx
import typer

from boussole.mapping.geo import Frame
from boussole.mapping.render import ATTRIBUTION, render
from boussole.mapping.sources import USER_AGENT, fetch_elevation, fetch_osm

app = typer.Typer(no_args_is_help=True)


@app.callback()
def main() -> None:
    """Tools to prepare an orienteering race."""


@app.command("map")
def make_map(
    lat: Annotated[float, typer.Option(help="Latitude of the centre.")],
    lon: Annotated[float, typer.Option(help="Longitude of the centre.")],
    out: Annotated[Path, typer.Option(help="Output folder.")] = Path("maps/map"),
    width: Annotated[
        float, typer.Option(min=200, max=3000, help="Width in metres.")
    ] = 1200,
    height: Annotated[
        float, typer.Option(min=200, max=3000, help="Height in metres.")
    ] = 1200,
    resolution: Annotated[
        float, typer.Option(min=0.25, max=2, help="Metres per pixel.")
    ] = 0.5,
    scale: Annotated[int, typer.Option(help="Nominal scale, for symbol sizes.")] = 4000,
    interval: Annotated[
        float, typer.Option(min=1, help="Contour interval in metres.")
    ] = 5,
    title: Annotated[str, typer.Option(help="Title written on the map.")] = "Boussole",
) -> None:
    """Generate map.png and map.json (georeferencing) to import in the admin.

    The data comes from IGN LiDAR HD and OpenStreetMap (mainland France).
    Check the map in the field.
    """
    frame = Frame.around(lat, lon, width, height, resolution)
    with httpx.Client(timeout=120, headers={"User-Agent": USER_AGENT}) as client:
        typer.echo("Downloading terrain and vegetation (IGN)…")
        ground = fetch_elevation(frame, "MNT", client)
        canopy = fetch_elevation(frame, "MNH", client)
        typer.echo("Downloading OpenStreetMap…")
        elements = fetch_osm(frame, client)

    image = render(
        frame, ground, canopy, elements, scale=scale, interval=interval, title=title
    )
    out.mkdir(parents=True, exist_ok=True)
    image.save(out / "map.png", optimize=True)
    meta = {
        "width": image.width,
        "height": image.height,
        "scale": scale,
        "georef": frame.georef(),
        "attribution": ATTRIBUTION,
    }
    (out / "map.json").write_text(json.dumps(meta, indent=4) + "\n")
    typer.echo(
        f"{out / 'map.png'} ({image.width} × {image.height} px) and {out / 'map.json'}"
    )


if __name__ == "__main__":
    app()
