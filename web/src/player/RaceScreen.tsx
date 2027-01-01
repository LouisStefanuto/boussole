import { cn } from 'cn';
import { ChevronDown, CloudCheck, CloudUpload, Flag, Lock, MapPin, MapPinOff, Phone, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CourseOverlay, Definitions } from '../components/CourseOverlay';
import { Field, Message } from '../components/layout';
import { MapView, useObjectUrl } from '../components/MapView';
import { useTracking, useWakeLock } from '../lib/device';
import { formatDuration, nextControl, timing, type PunchResult } from '../lib/race';
import type { StoredRace } from '../lib/store';

const ERRORS = {
  wrong: 'Wrong code.',
  other: 'This control is on your course, but it is not the next one.',
  done: 'The course is already finished.',
};

export function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function CodeForm({ punch, label, action }: {
  punch: (code: string) => Promise<PunchResult>;
  label: string;
  action: string;
}) {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await punch(code);
    if (result.ok) {
      setCode('');
      navigator.vibrate?.(200);
      setFeedback({ ok: true, text: `Control ${result.control.number} validated.` });
    } else {
      setFeedback({ ok: false, text: ERRORS[result.reason] });
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <Field label={label}>
        <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric" pattern="[0-9]{4}" required autoComplete="off" placeholder="0000"
          className="h-14 text-center text-2xl font-semibold tracking-[0.4em] tabular-nums placeholder:text-muted-foreground/40" />
      </Field>
      <Button type="submit" variant="accent" size="lg" disabled={code.length !== 4}>{action}</Button>
      {feedback && <Message tone={feedback.ok ? 'success' : 'error'} className="col-span-full">{feedback.text}</Message>}
    </form>
  );
}

export function RaceScreen({ race, punch }: { race: StoredRace; punch: (code: string) => Promise<PunchResult> }) {
  const { bundle, punches } = race;
  const { controls, map } = bundle;
  const now = useNow();
  const url = useObjectUrl(race.mapImage);
  const gps = useTracking(bundle.team.id, true);
  const awake = useWakeLock(true);
  const [locked, setLocked] = useState(false);
  const [challenge, setChallenge] = useState('');

  const { startedAt } = timing(controls, punches);
  const next = nextControl(controls, punches)!;
  const done = new Set(punches.map((p) => p.control_id));
  const pending = punches.filter((p) => !p.synced).length;
  const time = formatDuration(now - startedAt!);

  const punchAndShow = async (code: string) => {
    const result = await punch(code);
    if (result.ok) setChallenge(result.control.challenge);
    return result;
  };

  return (
    <main className="fixed inset-0 flex flex-col bg-card pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between gap-2 px-3 py-2 min-[360px]:px-4">
        <strong className="text-3xl min-[360px]:text-4xl font-bold tracking-tight tabular-nums" data-testid="chrono">{time}</strong>
        <p className="grid text-center leading-tight whitespace-nowrap">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Next</span>
          <span className="text-xl font-bold text-accent" data-testid="next">
            {next.kind === 'finish' ? 'To the finish' : `Control ${next.number}`}
          </span>
        </p>
        <Button type="button" variant="secondary" className="px-3" onClick={() => setLocked(true)}>
          <Lock aria-hidden /> Pocket
        </Button>
      </header>
      <ol className="mx-auto flex max-w-full shrink-0 gap-1.5 overflow-x-auto px-4 pb-2" data-testid="order">
        {controls.slice(1).map((c) => (
          <li key={c.id} aria-current={c === next ? 'step' : undefined}
            className={cn(
              'grid h-8 min-w-8 place-items-center rounded-full border px-2 text-sm font-semibold tabular-nums',
              done.has(c.id) && 'border-transparent bg-muted text-muted-foreground line-through',
              c === next && 'border-accent bg-accent text-accent-foreground',
            )}
          >
            {c.kind === 'finish' ? <><Flag aria-hidden className="size-4" /><span className="sr-only">Finish</span></> : c.number}
          </li>
        ))}
      </ol>
      <div className="min-h-0 flex-1 border-y">
        {url && (
          <MapView src={url} width={map.width_px} height={map.height_px} focus={controls}>
            <CourseOverlay map={map} controls={controls} />
          </MapView>
        )}
      </div>
      <footer className="grid max-h-[55%] grid-cols-[minmax(0,1fr)] gap-2 overflow-auto px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {challenge && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-warning px-3 py-2">
            <p><strong>Challenge:</strong> {challenge}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setChallenge('')}>OK</Button>
          </div>
        )}
        <CodeForm punch={punchAndShow} label={`Code of control ${next.number}`} action="Validate" />
        <details className="group">
          <summary className="flex items-center justify-between py-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Control descriptions
            <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <Definitions controls={controls} done={done} />
        </details>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground [&_svg]:size-3.5">
          <span className="flex items-center gap-1">
            {pending ? <CloudUpload aria-hidden /> : <CloudCheck aria-hidden />}
            <span data-testid="pending">{pending ? `${pending} to send` : 'Everything sent'}</span>
          </span>
          <span className="flex items-center gap-1">
            {gps === 'denied' ? <MapPinOff aria-hidden /> : <MapPin aria-hidden />}
            GPS {gps === 'ok' ? 'on' : gps === 'denied' ? 'denied' : 'waiting'}
          </span>
          {!awake && <span className="flex items-center gap-1"><Sun aria-hidden /> Keep the screen on</span>}
          {bundle.event.contact && (
            <a href={`tel:${bundle.event.contact}`} className="flex items-center gap-1 font-semibold text-primary underline underline-offset-2">
              <Phone aria-hidden /> Call the organiser
            </a>
          )}
        </p>
      </footer>
      {locked && <PocketLock time={time} unlock={() => setLocked(false)} />}
    </main>
  );
}

function PocketLock({ time, unlock }: { time: string; unlock: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancel = () => clearTimeout(timer.current);
  useEffect(() => cancel, []);
  return (
    <div className="fixed inset-0 z-10 flex touch-none flex-col items-center justify-center gap-16 bg-black text-neutral-100 select-none [-webkit-touch-callout:none]">
      <Lock aria-hidden className="size-10 text-neutral-500" />
      <p className="text-6xl font-bold tabular-nums">{time}</p>
      <button type="button" className="rounded-full border border-neutral-600 px-8 py-5 font-medium active:bg-neutral-800"
        onPointerDown={() => (timer.current = setTimeout(unlock, 1200))}
        onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}>
        Hold to unlock
      </button>
    </div>
  );
}
