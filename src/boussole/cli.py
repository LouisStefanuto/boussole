"""Outils en ligne de commande de Boussole."""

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
    """Outils de préparation d'une course d'orientation."""


@app.command("map")
def make_map(
    lat: Annotated[float, typer.Option(help="Latitude du centre.")],
    lon: Annotated[float, typer.Option(help="Longitude du centre.")],
    out: Annotated[Path, typer.Option(help="Dossier de sortie.")] = Path("maps/carte"),
    width: Annotated[
        float, typer.Option(min=200, max=3000, help="Largeur en mètres.")
    ] = 1200,
    height: Annotated[
        float, typer.Option(min=200, max=3000, help="Hauteur en mètres.")
    ] = 1200,
    resolution: Annotated[
        float, typer.Option(min=0.25, max=2, help="Mètres par pixel.")
    ] = 0.5,
    scale: Annotated[
        int, typer.Option(help="Échelle nominale, pour la taille des symboles.")
    ] = 4000,
    interval: Annotated[
        float, typer.Option(min=1, help="Équidistance des courbes en mètres.")
    ] = 5,
    title: Annotated[str, typer.Option(help="Titre écrit sur la carte.")] = "Boussole",
) -> None:
    """Génère map.png et map.json (géoréférencement) à importer dans l'admin.

    Les données viennent du LiDAR HD de l'IGN et d'OpenStreetMap (France
    métropolitaine). La carte est à vérifier sur le terrain.
    """
    frame = Frame.around(lat, lon, width, height, resolution)
    with httpx.Client(timeout=120, headers={"User-Agent": USER_AGENT}) as client:
        typer.echo("Téléchargement du relief et de la végétation (IGN)…")
        ground = fetch_elevation(frame, "MNT", client)
        canopy = fetch_elevation(frame, "MNH", client)
        typer.echo("Téléchargement d'OpenStreetMap…")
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
        f"{out / 'map.png'} ({image.width} × {image.height} px) et {out / 'map.json'}"
    )


if __name__ == "__main__":
    app()
