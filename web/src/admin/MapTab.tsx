import { useState, type FormEvent } from 'react';
import { MapView, useObjectUrl } from '../components/MapView';
import { georefFromAnchors, metersPerPixel, type Anchor } from '../lib/geo';
import type { Georef } from '../lib/types';
import { check, db } from './api';
import type { TabProps } from './EventPage';

interface Meta {
  width: number;
  height: number;
  scale: number;
  georef: Georef;
}

export function MapTab({ data, run }: TabProps) {
  const current = useObjectUrl(data.mapImage);
  const [file, setFile] = useState<File>();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [meta, setMeta] = useState<Meta>();
  const [points, setPoints] = useState<Partial<Anchor>[]>([]);
  const [scale, setScale] = useState(4000);
  const [error, setError] = useState('');
  const preview = useObjectUrl(file);

  const chooseImage = async (f?: File) => {
    setError('');
    setPoints([]);
    if (!f) return setFile(undefined);
    try {
      const bitmap = await createImageBitmap(f);
      setSize({ width: bitmap.width, height: bitmap.height });
      setFile(f);
    } catch {
      setError("Ce fichier n'est pas une image lisible (PNG ou JPEG).");
    }
  };

  const chooseMeta = async (f?: File) => {
    setError('');
    try {
      const parsed = f ? (JSON.parse(await f.text()) as Meta) : undefined;
      if (parsed && !(parsed.georef && parsed.scale && parsed.width && parsed.height)) throw new Error();
      setMeta(parsed);
    } catch {
      setError('Fichier de géoréférencement invalide.');
    }
  };

  const setPoint = (i: number, fields: Partial<Anchor>) =>
    setPoints((all) => all.map((p, j) => (j === i ? { ...p, ...fields } : p)));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!file || !size) return;
    let georef: Georef;
    try {
      if (meta) {
        if (meta.width !== size.width || meta.height !== size.height) {
          throw new Error("Ce géoréférencement ne correspond pas à la taille de l'image.");
        }
        georef = meta.georef;
      } else {
        georef = georefFromAnchors(points as Anchor[]);
      }
    } catch (err) {
      return setError((err as Error).message);
    }
    if (data.controls.length && !confirm('Les bornes sont placées en pixels : elles devront être vérifiées sur la nouvelle carte. Continuer ?')) return;
    await run(async () => {
      const path = `${data.event.id}/map-${Date.now()}.${file.type === 'image/jpeg' ? 'jpg' : 'png'}`;
      check(await db.storage.from('maps').upload(path, file, { contentType: file.type }));
      check(await db.from('maps').upsert(
        { event_id: data.event.id, image_path: path, width_px: size.width, height_px: size.height, scale: meta?.scale ?? scale, georef },
        { onConflict: 'event_id' },
      ));
      if (data.map) await db.storage.from('maps').remove([data.map.image_path]);
      setFile(undefined);
      setMeta(undefined);
    });
  };

  const complete = points.length === 3 && points.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));

  return (
    <>
      <form onSubmit={save} className="card">
        <h3>{data.map ? 'Remplacer la carte' : 'Importer la carte'}</h3>
        <label>Image (PNG ou JPEG)<input type="file" name="image" accept="image/png,image/jpeg" onChange={(e) => chooseImage(e.target.files?.[0])} /></label>
        <label>Géoréférencement (.json produit par <code>boussole map</code>, facultatif)<input type="file" name="meta" accept=".json" onChange={(e) => chooseMeta(e.target.files?.[0])} /></label>
        {file && !meta && (
          <>
            <p>Sans fichier : clique 3 points reconnaissables et non alignés, puis saisis leurs coordonnées GPS.</p>
            <label>Échelle 1 :<input type="number" value={scale} min={500} step={500} onChange={(e) => setScale(Number(e.target.value))} /></label>
            {points.map((p, i) => (
              <div className="row" key={i}>
                <strong>Point {i + 1}</strong>
                <label>Latitude<input type="number" step="any" required onChange={(e) => setPoint(i, { lat: e.target.valueAsNumber })} /></label>
                <label>Longitude<input type="number" step="any" required onChange={(e) => setPoint(i, { lon: e.target.valueAsNumber })} /></label>
              </div>
            ))}
            {points.length > 0 && <button type="button" className="secondary small" onClick={() => setPoints([])}>Recommencer les points</button>}
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={!file || (!meta && !complete)}>Enregistrer la carte</button>
      </form>
      {file && preview && size && (
        <div className="admin-map">
          <MapView src={preview} width={size.width} height={size.height}
            onPick={meta ? undefined : (x, y) => setPoints((p) => (p.length < 3 ? [...p, { x, y }] : p))}>
            {points.map((p, i) => (
              <g key={i}>
                <circle cx={p.x} cy={p.y} r={size.width / 150} fill="#d00" />
                <text x={p.x! + size.width / 100} y={p.y} fontSize={size.width / 40} fill="#d00">{i + 1}</text>
              </g>
            ))}
          </MapView>
        </div>
      )}
      {!file && data.map && current && (
        <>
          <p>
            1:{data.map.scale}, environ {Math.round(data.map.width_px * metersPerPixel(data.map.georef))} ×{' '}
            {Math.round(data.map.height_px * metersPerPixel(data.map.georef))} m.
          </p>
          <div className="admin-map"><MapView src={current} width={data.map.width_px} height={data.map.height_px} /></div>
        </>
      )}
    </>
  );
}
