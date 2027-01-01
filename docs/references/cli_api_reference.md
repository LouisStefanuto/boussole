# CLI

Outils de préparation d&#x27;une course d&#x27;orientation.

**Usage**:

```console
$ [OPTIONS] COMMAND [ARGS]...
```

**Options**:

* `--install-completion`: Install completion for the current shell.
* `--show-completion`: Show completion for the current shell, to copy it or customize the installation.
* `--help`: Show this message and exit.

**Commands**:

* `map`: Génère map.png et map.json...

## `map`

Génère map.png et map.json (géoréférencement) à importer dans l&#x27;admin.

Les données viennent du LiDAR HD de l&#x27;IGN et d&#x27;OpenStreetMap (France
métropolitaine). La carte est à vérifier sur le terrain.

**Usage**:

```console
$ map [OPTIONS]
```

**Options**:

* `--lat <float>`: Latitude du centre.  [required]
* `--lon <float>`: Longitude du centre.  [required]
* `--out <path>`: Dossier de sortie.  [default: maps/carte]
* `--width <float range>`: Largeur en mètres.  [default: 1200; 200&lt;=x&lt;=3000]
* `--height <float range>`: Hauteur en mètres.  [default: 1200; 200&lt;=x&lt;=3000]
* `--resolution <float range>`: Mètres par pixel.  [default: 0.5; 0.25&lt;=x&lt;=2]
* `--scale <int>`: Échelle nominale, pour la taille des symboles.  [default: 4000]
* `--interval <float range>`: Équidistance des courbes en mètres.  [default: 5; x&gt;=1]
* `--title <str>`: Titre écrit sur la carte.  [default: Boussole]
* `--help`: Show this message and exit.
