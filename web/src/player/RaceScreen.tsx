import { t } from '../i18n';
import { cn } from 'cn';
import { ChevronDown, Flag, LogOut, MapPinOff, Phone, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CourseOverlay, Definitions } from '../components/CourseOverlay';
import { Field, Message } from '../components/layout';
import { MapView, useObjectUrl } from '../components/MapView';
import { useTracking, useWakeLock } from '../lib/device';
import { DEFAULT_PENALTY_S, formatDuration, nextControl, penaltyMs, timing, type PunchResult } from '../lib/race';
import type { StoredRace } from '../lib/store';
import { CaptainButton } from './CaptainButton';

const HOLD_MS = 1200;

export function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function CodeForm({ punch, label, action, penaltyS }: {
  punch: (code: string) => Promise<PunchResult>;
  label: string;
  action: string;
  /** Said with the error, when a wrong code costs time. */
  penaltyS?: number;
}) {
  const [code, setCode] = useState('');
  const [feedback, setFeedback] = useState<PunchResult | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const result = await punch(code);
    // Emptied either way, ready for the next code.
    setCode('');
    if (result.ok) {
      navigator.vibrate?.(200);
    } else {
      navigator.vibrate?.([80, 60, 80]);
      input.current?.focus();
    }
    setFeedback(result);
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
      <Field label={label}>
        <Input ref={input} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric" pattern="[0-9]{4}" required autoComplete="off" placeholder="0000"
          className="h-14 text-center text-2xl font-semibold tracking-[0.4em] tabular-nums placeholder:text-muted-foreground/40" />
      </Field>
      <Button type="submit" variant="accent" size="lg" disabled={code.length !== 4}>{action}</Button>
      {feedback && !feedback.ok && <Message className="col-span-full">{t.race.errors[feedback.reason]}{penaltyS && feedback.reason !== 'done' ? ` ${t.race.penalty(penaltyS)}` : ''}</Message>}
      {/* Shown by the control turning green; said aloud to screen readers. */}
      <span role="status" className="sr-only">{feedback?.ok && t.race.validated(feedback.control.number)}</span>
    </form>
  );
}

export function RaceScreen({ race, startedAt, punch, abandon, onCaptain }: {
  race: StoredRace;
  startedAt: number;
  punch: (code: string) => Promise<PunchResult>;
  abandon: () => void;
  onCaptain: () => Promise<void>;
}) {
  const { bundle, punches, follower } = race;
  const { controls, map } = bundle;
  const now = useNow();
  const url = useObjectUrl(race.mapImage, map.image_path);
  const gps = useTracking(bundle.team.id, !follower);
  const awake = useWakeLock(true);
  const [challenge, setChallenge] = useState('');

  const next = nextControl(controls, punches)!;
  // A follower without the captain's start does not know where the team is.
  const progressKnown = !follower || timing(controls, punches).startedAt !== null;
  const done = new Set(punches.map((p) => p.control_id));
  // Only controls validated while the screen is open are animated.
  const [doneOnOpening] = useState(done);
  const current = useRef<HTMLLIElement>(null);
  // Keeps the next control in sight, and the one just validated before it.
  useEffect(() => {
    current.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [next.id]);
  const time = formatDuration(now - startedAt);
  const penaltyS = bundle.event.penalty_s ?? DEFAULT_PENALTY_S;
  const errors = race.errors?.length ?? 0;

  const punchAndShow = async (code: string) => {
    const result = await punch(code);
    if (result.ok) setChallenge(result.control.challenge);
    return result;
  };

  return (
    <main className="fixed inset-0 flex flex-col bg-card pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between gap-2 px-3 py-2 min-[360px]:px-4">
        <div className="leading-none">
          <strong className="text-3xl min-[360px]:text-4xl font-bold tracking-tight tabular-nums" data-testid="chrono">{time}</strong>
          {errors > 0 && (
            <p className="text-xs font-semibold text-destructive tabular-nums" data-testid="penalty">
              {t.race.penaltyTotal(formatDuration(penaltyMs(errors, penaltyS)))}
            </p>
          )}
        </div>
        {progressKnown && (
          <p className="grid text-center leading-tight whitespace-nowrap">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.race.next}</span>
            <span className="text-xl font-bold text-accent" data-testid="next">
              {next.kind === 'finish' ? t.race.toFinish : t.control(next.number)}
            </span>
          </p>
        )}
        {follower ? <Badge variant="secondary">{t.race.mapOnly}</Badge> : <AbandonButton abandon={abandon} />}
      </header>
      <ol className="mx-auto flex max-w-full shrink-0 gap-1.5 overflow-x-auto px-4 pt-1 pb-2" data-testid="order">
        {controls.slice(1).map((c) => (
          <li key={c.id} ref={c === next ? current : undefined} aria-current={progressKnown && c === next ? 'step' : undefined}
            className={cn(
              'grid h-8 min-w-8 place-items-center rounded-full border px-2 text-sm font-semibold tabular-nums',
              done.has(c.id) && 'border-transparent bg-success text-white',
              done.has(c.id) && !doneOnOpening.has(c.id) && 'motion-safe:animate-punched',
              progressKnown && c === next && 'border-accent bg-accent text-accent-foreground',
            )}
          >
            {c.kind === 'finish' ? <><Flag aria-hidden className="size-4" /><span className="sr-only">{t.kinds.finish}</span></> : c.number}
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
            <p><strong>{t.race.challenge}</strong> {challenge}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setChallenge('')}>OK</Button>
          </div>
        )}
        {follower ? (
          <>
            <p className="text-sm text-muted-foreground">{t.team.following}</p>
            <CaptainButton bundle={bundle} onDone={onCaptain} />
          </>
        ) : (
          <CodeForm punch={punchAndShow} label={t.race.codeOf(next.number)} action={t.race.validate} penaltyS={penaltyS} />
        )}
        {gps === 'denied' && <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><MapPinOff aria-hidden className="size-4" /> {t.race.gpsDenied}</p>}
        {!awake && <p className="flex items-center gap-2 text-xs text-muted-foreground"><Sun aria-hidden className="size-3.5" /> {t.race.keepScreenOn}</p>}
        {/* The link sits on the title row, so that the open table keeps the full width. */}
        <div className="relative">
          <details className="group">
            <summary className="flex items-center gap-1 py-1 text-sm font-medium [&::-webkit-details-marker]:hidden">
              {t.race.descriptions}
              <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
            </summary>
            <Definitions controls={controls} done={done} />
          </details>
          {bundle.event.contact && (
            <a href={`tel:${bundle.event.contact}`} className="absolute top-0 right-0 flex items-center gap-1 py-1 text-sm font-semibold text-primary underline underline-offset-2">
              <Phone aria-hidden className="size-3.5" /> {t.race.callOrganiser}
            </a>
          )}
        </div>
      </footer>
    </main>
  );
}

/** Giving up takes a long press, then a confirmation: neither happens by accident while running. */
function AbandonButton({ abandon }: { abandon: () => void }) {
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!hint) return;
    const hide = setTimeout(() => setHint(false), 2500);
    return () => clearTimeout(hide);
  }, [hint]);

  const press = () => {
    setHint(false);
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      setConfirming(true);
    }, HOLD_MS);
  };
  /** Released too early: say how the button works. */
  const release = () => {
    if (!holding) return;
    clearTimeout(timer.current);
    setHolding(false);
    setHint(true);
  };

  return (
    <div className="relative">
      <Button type="button" variant="secondary"
        className="relative touch-none overflow-hidden px-3 select-none [-webkit-touch-callout:none]"
        onPointerDown={press} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        // A keyboard or screen reader activation has no press to hold.
        onClick={(e) => e.detail === 0 && setConfirming(true)}>
        <span aria-hidden className={cn('absolute inset-0 origin-left bg-destructive/25', holding ? 'scale-x-100 transition-transform ease-linear' : 'scale-x-0')}
          style={{ transitionDuration: holding ? `${HOLD_MS}ms` : undefined }} />
        <LogOut aria-hidden /> {t.race.quit}
      </Button>
      {hint && (
        <p role="status" className="absolute top-full right-0 z-10 mt-1 rounded-lg bg-foreground px-3 py-1.5 text-sm whitespace-nowrap text-background shadow-md">
          {t.race.holdToQuit}
        </p>
      )}
      {confirming && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="quit-title" aria-describedby="quit-text"
          className="fixed inset-0 z-20 grid place-items-center bg-black/60 p-4">
          <div className="grid w-full max-w-sm gap-3 rounded-xl bg-card p-4 shadow-lg">
            <h2 id="quit-title">{t.race.quitTitle}</h2>
            <p id="quit-text" className="text-sm text-muted-foreground">{t.race.quitText}</p>
            <Button type="button" autoFocus onClick={() => setConfirming(false)}>{t.race.keepRacing}</Button>
            <Button type="button" variant="destructive" onClick={abandon}>{t.race.confirmQuit}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
