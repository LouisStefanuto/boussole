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
      ? 'The data only covers mainland France.'
      : frameProblem(frame);

  const generate = async () => {
    setError('');
    try {
      onGenerated(await generateMap(frame!, { title: name.trim() || title, scale, interval: spacing }, setStep));
    } catch (e) {
      // `fetch` fails with an unreadable TypeError when the network is down.
      setError(e instanceof TypeError || (e as Error).name === 'TimeoutError'
        ? 'A mapping service is not responding. Check the network and try again.'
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
              ? 'Click the opposite corner.'
              : 'Search for a place, then click a first corner of the area.'
            : `Area: ${frame.widthM} × ${frame.heightM} m. Drag the corners to adjust.`}
        </Hint>
        {points.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setPoints([])}><RotateCcw aria-hidden /> Clear area</Button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
        <Field label="Title written on the map"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
        <Field label="Scale">
          <NativeSelect value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            {[2000, 3000, 4000, 5000, 7500, 10000].map((s) => <NativeSelectOption key={s} value={s}>1:{s}</NativeSelectOption>)}
          </NativeSelect>
        </Field>
        <Field label="Contours every">
          <NativeSelect value={spacing} onChange={(e) => setSpacing(Number(e.target.value))}>
            {[1, 2, 2.5, 5, 10].map((v) => <NativeSelectOption key={v} value={v}>{v} m</NativeSelectOption>)}
          </NativeSelect>
        </Field>
      </div>
      {(problem || error) && <Message>{problem || error}</Message>}
      <Button type="button" className="justify-self-start" onClick={generate} disabled={!frame || Boolean(problem) || Boolean(step)}>
        {step ? <LoaderCircle aria-hidden className="animate-spin" /> : <Wand2 aria-hidden />}
        {step || 'Generate map'}
      </Button>
    </div>
  );
}
