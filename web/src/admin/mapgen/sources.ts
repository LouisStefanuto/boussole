// Téléchargement des données : LiDAR HD de l'IGN et OpenStreetMap.
import { corners, type Frame } from './frame';
import type { Grid } from './terrain';

const IGN_WMS = 'https://data.geopf.fr/wms-r';
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const TIMEOUT_MS = 120_000;

export interface Element {
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

/** Altitude (`MNT`) ou hauteur de la végétation et du bâti (`MNH`), à 1 m. */
export async function fetchElevation(frame: Frame, model: 'MNT' | 'MNH'): Promise<Grid> {
  const cols = Math.round(frame.widthM);
  const rows = Math.round(frame.heightM);
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: `IGNF_LIDAR-HD_${model}_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93`,
    STYLES: '',
    // Nombres bruts sur 32 bits : rien à décoder.
    FORMAT: 'image/x-bil;bits=32',
    CRS: 'EPSG:2154',
    BBOX: [frame.xmin, frame.ymin, frame.xmin + frame.widthM, frame.ymin + frame.heightM].join(),
    WIDTH: String(cols),
    HEIGHT: String(rows),
  });
  const response = await fetch(`${IGN_WMS}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const buffer = await response.arrayBuffer();
  if (!response.ok || buffer.byteLength !== cols * rows * 4) throw new Error('Réponse inattendue de l’IGN.');
  const data = new Float32Array(buffer).map((v) => (v < -1000 ? NaN : v));
  if (data.every(Number.isNaN)) throw new Error('Pas de LiDAR HD sur cette zone.');
  return { data, cols, rows };
}

/** Bâtiments, chemins, eau et obstacles de l'emprise. */
export async function fetchOsm(frame: Frame): Promise<Element[]> {
  const points = corners(frame);
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const bbox = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)].map((v) => v.toFixed(6)).join();
  const query = `[out:json][timeout:90];
(way[building](${bbox}); way[highway](${bbox}); way[barrier](${bbox});
 way[waterway](${bbox}); way[natural=water](${bbox}); way[landuse=cemetery](${bbox}););
out geom;`;
  const response = await fetch(OVERPASS, {
    method: 'POST',
    body: new URLSearchParams({ data: query }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('OpenStreetMap ne répond pas (serveur chargé). Réessaie dans une minute.');
  return ((await response.json()) as { elements: Element[] }).elements;
}
