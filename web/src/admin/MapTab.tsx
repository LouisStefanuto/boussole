import { RotateCcw, Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, Hint, Message, Panel } from '../components/layout';
import { MapGenerator } from './mapgen/MapGenerator';
import type { GeneratedMap } from './mapgen/generate';
import { MapView, useObjectUrl } from '../components/MapView';
import { georefFromAnchors, metersPerPixel, toLatLon, type Anchor } from '../lib/geo';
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
  const [generated, setGenerated] = useState<GeneratedMap>();
  const generatedUrl = useObjectUrl(generated?.file);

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
    await store({ file, ...size, scale: meta?.scale ?? scale, georef });
  };

  /** Envoie l'image et son géoréférencement, qu'elle soit générée ou importée. */
  const store = async (next: GeneratedMap) => {
    if (data.controls.length && !confirm('Les bornes sont placées en pixels : elles devront être vérifiées sur la nouvelle carte. Continuer ?')) return;
    await run(async () => {
      const path = `${data.event.id}/map-${Date.now()}.${next.file.type === 'image/jpeg' ? 'jpg' : 'png'}`;
      check(await db.storage.from('maps').upload(path, next.file, { contentType: next.file.type }));
      check(await db.from('maps').upsert(
        { event_id: data.event.id, image_path: path, width_px: next.width, height_px: next.height, scale: next.scale, georef: next.georef },
        { onConflict: 'event_id' },
      ));
      if (data.map) await db.storage.from('maps').remove([data.map.image_path]);
      setFile(undefined);
      setMeta(undefined);
      setGenerated(undefined);
    });
  };

  const complete = points.length === 3 && points.every((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));

  return (
    <>
      <Panel>
        <h2>{data.map ? 'Remplacer la carte' : 'Créer la carte'}</h2>
        {generated && generatedUrl ? (
          <>
            <Hint>Vérifie le rendu avant d'enregistrer.</Hint>
            <div className="admin-map"><MapView src={generatedUrl} width={generated.width} height={generated.height} /></div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => store(generated)}><Save aria-hidden /> Enregistrer la carte</Button>
              <Button type="button" variant="outline" onClick={() => setGenerated(undefined)}><RotateCcw aria-hidden /> Changer la zone</Button>
            </div>
          </>
        ) : (
          <MapGenerator
            title={data.event.name}
            initial={data.map ? toLatLon(data.map.georef, data.map.width_px / 2, data.map.height_px / 2) : undefined}
            onGenerated={setGenerated}
          />
        )}
      </Panel>
      <details className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
        <summary className="text-sm font-medium">Importer une image à la place</summary>
        <form onSubmit={save} className="grid gap-3 pt-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Image (PNG ou JPEG)"><Input type="file" name="image" accept="image/png,image/jpeg" onChange={(e) => chooseImage(e.target.files?.[0])} /></Field>
            <Field label={<>Géoréférencement (.json produit par <code>boussole map</code>, facultatif)</>}><Input type="file" name="meta" accept=".json" onChange={(e) => chooseMeta(e.target.files?.[0])} /></Field>
          </div>
          {file && !meta && (
            <>
              <p>Sans fichier : clique 3 points reconnaissables et non alignés, puis saisis leurs coordonnées GPS.</p>
              <Field label="Échelle 1 :" className="max-w-40"><Input type="number" value={scale} min={500} step={500} onChange={(e) => setScale(Number(e.target.value))} /></Field>
              {points.map((p, i) => (
                <div className="flex flex-wrap items-end gap-2" key={i}>
                  <strong className="py-3">Point {i + 1}</strong>
                  <Field label="Latitude"><Input type="number" step="any" required onChange={(e) => setPoint(i, { lat: e.target.valueAsNumber })} /></Field>
                  <Field label="Longitude"><Input type="number" step="any" required onChange={(e) => setPoint(i, { lon: e.target.valueAsNumber })} /></Field>
                </div>
              ))}
              {points.length > 0 && <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setPoints([])}><RotateCcw aria-hidden /> Recommencer les points</Button>}
            </>
          )}
          {error && <Message>{error}</Message>}
          <Button type="submit" className="justify-self-start" disabled={!file || (!meta && !complete)}><Save aria-hidden /> Enregistrer l'image importée</Button>
        </form>
      </details>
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
          <Hint>
            1:{data.map.scale}, environ {Math.round(data.map.width_px * metersPerPixel(data.map.georef))} ×{' '}
            {Math.round(data.map.height_px * metersPerPixel(data.map.georef))} m.
          </Hint>
          <div className="admin-map"><MapView src={current} width={data.map.width_px} height={data.map.height_px} /></div>
        </>
      )}
    </>
  );
}
