# CLI

Tools to prepare an orienteering race.

**Usage**:

```console
$ [OPTIONS] COMMAND [ARGS]...
```

**Options**:

* `--install-completion`: Install completion for the current shell.
* `--show-completion`: Show completion for the current shell, to copy it or customize the installation.
* `--help`: Show this message and exit.

**Commands**:

* `map`: Generate map.png and map.json...

## `map`

Generate map.png and map.json (georeferencing) to import in the admin.

The data comes from IGN LiDAR HD and OpenStreetMap (mainland France).
Check the map in the field.

**Usage**:

```console
$ map [OPTIONS]
```

**Options**:

* `--lat <float>`: Latitude of the centre.  [required]
* `--lon <float>`: Longitude of the centre.  [required]
* `--out <path>`: Output folder.  [default: maps/map]
* `--width <float range>`: Width in metres.  [default: 1200; 200&lt;=x&lt;=3000]
* `--height <float range>`: Height in metres.  [default: 1200; 200&lt;=x&lt;=3000]
* `--resolution <float range>`: Metres per pixel.  [default: 0.5; 0.25&lt;=x&lt;=2]
* `--scale <int>`: Nominal scale, for symbol sizes.  [default: 4000]
* `--interval <float range>`: Contour interval in metres.  [default: 5; x&gt;=1]
* `--title <str>`: Title written on the map.  [default: Boussole]
* `--help`: Show this message and exit.
