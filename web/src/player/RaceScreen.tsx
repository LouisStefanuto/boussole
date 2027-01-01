import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { CourseOverlay, Definitions } from '../components/CourseOverlay';
import { MapView, useObjectUrl } from '../components/MapView';
import { useTracking, useWakeLock } from '../lib/device';
import { formatDuration, nextControl, timing, type PunchResult } from '../lib/race';
import type { StoredRace } from '../lib/store';

const ERRORS = {
  wrong: 'Code incorrect.',
  other: "C'est une borne du parcours, mais pas la prochaine.",
  done: 'Le parcours est déjà terminé.',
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
      setFeedback({ ok: true, text: `Borne ${result.control.number} validée.` });
    } else {
      setFeedback({ ok: false, text: ERRORS[result.reason] });
    }
  };

  return (
    <form onSubmit={submit} className="code-form">
      <label>
        {label}
        <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric" pattern="[0-9]{4}" required autoComplete="off" placeholder="0000" />
      </label>
      <button type="submit" disabled={code.length !== 4}>{action}</button>
      {feedback && <p className={feedback.ok ? 'success' : 'error'} role="status">{feedback.text}</p>}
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
    <main className="race">
      <header>
        <strong className="chrono" data-testid="chrono">{time}</strong>
        <span data-testid="next">
          {next.kind === 'finish' ? "Vers l'arrivée" : `Borne ${next.number}`}
        </span>
        <button type="button" className="small" onClick={() => setLocked(true)}>🔒 Poche</button>
      </header>
      <p className="order" data-testid="order">
        {controls.slice(1, -1).map((c, i) => (
          <Fragment key={c.id}>
            {i > 0 && ' → '}
            <span className={done.has(c.id) ? 'done' : c === next ? 'next' : ''}>{c.number}</span>
          </Fragment>
        ))}
        {' → ◎'}
      </p>
      {url && (
        <MapView src={url} width={map.width_px} height={map.height_px} focus={controls}>
          <CourseOverlay map={map} controls={controls} />
        </MapView>
      )}
      <footer>
        {challenge && (
          <div className="challenge">
            <strong>Défi :</strong> {challenge}
            <button type="button" className="small" onClick={() => setChallenge('')}>OK</button>
          </div>
        )}
        <CodeForm punch={punchAndShow} label={`Code de la borne ${next.number}`} action="Valider" />
        <details>
          <summary>Définitions des postes</summary>
          <Definitions controls={controls} done={done} />
        </details>
        <p className="status">
          <span data-testid="pending">{pending ? `${pending} à envoyer` : 'Tout est envoyé'}</span>
          {' · '}GPS {gps === 'ok' ? 'actif' : gps === 'denied' ? 'refusé' : 'en attente'}
          {!awake && ' · garde l’écran allumé'}
          {bundle.event.contact && <> · <a href={`tel:${bundle.event.contact}`}>Appeler l'organisateur</a></>}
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
    <div className="pocket">
      <p className="chrono">{time}</p>
      <button type="button" onPointerDown={() => (timer.current = setTimeout(unlock, 1200))}
        onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}>
        Maintenir pour déverrouiller
      </button>
    </div>
  );
}
