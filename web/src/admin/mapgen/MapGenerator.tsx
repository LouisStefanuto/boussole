import { LoaderCircle, RotateCcw, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Field, Hint, Message } from '../../components/layout';
import { AreaPicker } from './AreaPicker';
import { frameFromCorners, frameProblem, inMetropolitanFrance, type LatLon } from './frame';
import { generateMap, type GeneratedMap } from './generate';

export function MapGenerator({ title, initial, onGenerated }: {
  title: string;
  initial?: LatLon;
  onGenerated: (map: GeneratedMap) => void;
}) {
  const [points, setPoints] = useState<LatLon[]>([]);
  const [name, setName] = useState(title);
  const [scale, setScale] = useState(4000);
  const [spacing, setSpacing] = useState(5);
  const [step, setStep] = useState('');
  const [error, setError] = useState('');

  const frame = points.length === 2 ? frameFromCorners(points[0], points[1]) : null;
  const problem = !frame
    ? null
    : !points.every(inMetropolitanFrance)
      ? 'Les données ne couvrent que la France métropolitaine.'
      : frameProblem(frame);

  const generate = async () => {
    setError('');
    try {
      onGenerated(await generateMap(frame!, { title: name.trim() || title, scale, interval: spacing }, setStep));
    } catch (e) {
      // `fetch` échoue avec un TypeError illisible quand le réseau manque.
      setError(e instanceof TypeError || (e as Error).name === 'TimeoutError'
        ? 'Un service de cartographie ne répond pas. Vérifie le réseau et réessaie.'
        : (e as Error).message);
    } finally {
      setStep('');
    }
  };

  return (
    <div className="grid gap-3">
      <AreaPicker initial={initial} points={points} onChange={setPoints} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Hint>
          {!frame
            ? points.length
              ? 'Clique le coin opposé.'
              : 'Cherche un lieu, puis clique un premier coin de la zone.'
            : `Zone : ${frame.widthM} × ${frame.heightM} m. Les coins se déplacent à la souris.`}
        </Hint>
        {points.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setPoints([])}><RotateCcw aria-hidden /> Effacer la zone</Button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <Field label="Titre écrit sur la carte"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
        <Field label="Échelle">
          <NativeSelect value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            {[2000, 3000, 4000, 5000, 7500, 10000].map((s) => <NativeSelectOption key={s} value={s}>1:{s}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field label="Courbes tous les">
          <NativeSelect value={spacing} onChange={(e) => setSpacing(Number(e.target.value))}>
            {[1, 2, 2.5, 5, 10].map((v) => <NativeSelectOption key={v} value={v}>{v} m</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      </div>
      {(problem || error) && <Message>{problem || error}</Message>}
      <Button type="button" className="justify-self-start" onClick={generate} disabled={!frame || Boolean(problem) || Boolean(step)}>
        {step ? <LoaderCircle aria-hidden className="animate-spin" /> : <Wand2 aria-hidden />}
        {step || 'Générer la carte'}
      </Button>
    </div>
  );
}
