import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { downloadRace, refresh, sync } from '../lib/player';
import { timing, tryPunch } from '../lib/race';
import { forgetRace, loadRace, updateRace, type StoredRace } from '../lib/store';
import { CodeForm, RaceScreen } from './RaceScreen';
import { Results } from './Results';

const SYNC_MS = 15_000;

export function TeamScreen({ teamId, switcher }: { teamId: string; switcher: ReactNode }) {
  const [race, setRace] = useState<StoredRace | null | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);

  const reload = useCallback(async () => setRace((await loadRace(teamId)) ?? null), [teamId]);

  const started = race ? timing(race.bundle.controls, race.punches).startedAt !== null : false;

  const download = useCallback(async () => {
    setBusy(true);
    try {
      const result = await downloadRace(teamId);
      setMessage(result.ready ? '' : result.reason);
      setGone(!result.ready && Boolean(result.gone));
      await reload();
    } catch {
      setMessage('Pas de réseau : impossible de télécharger pour le moment.');
    } finally {
      setBusy(false);
    }
  }, [teamId, reload]);

  useEffect(() => {
    void (async () => {
      await reload();
      const local = await loadRace(teamId);
      // Avant le départ on actualise ; après, le parcours ne change plus.
      if (!local || !local.punches.length) await download();
    })();
  }, [teamId, reload, download]);

  const synchronise = useCallback(async () => {
    try {
      await sync();
      const local = await loadRace(teamId);
      // Avant le départ, suivre les changements de l'organisateur.
      if (!local?.punches.length) await downloadRace(teamId).then((r) => setMessage(r.ready ? '' : r.reason));
      else await refresh(teamId);
    } catch {
      // Hors ligne : on réessaiera.
    }
    await reload();
  }, [teamId, reload]);

  useEffect(() => {
    const timer = setInterval(synchronise, SYNC_MS);
    addEventListener('online', synchronise);
    return () => {
      clearInterval(timer);
      removeEventListener('online', synchronise);
    };
  }, [synchronise]);

  const punch = useCallback(
    async (code: string) => {
      const current = await loadRace(teamId);
      if (!current) return { ok: false as const, reason: 'wrong' as const };
      const result = await tryPunch(teamId, current.bundle.controls, current.punches, code);
      if (result.ok) {
        await updateRace(teamId, (r) =>
          r.punches.some((p) => p.control_id === result.control.id)
            ? r
            : { ...r, punches: [...r.punches, result.punch] },
        );
        await reload();
        void synchronise();
      }
      return result;
    },
    [teamId, reload, synchronise],
  );

  if (race === undefined) return <main className="page">Chargement…</main>;

  if (race && started) {
    const { finishedAt } = timing(race.bundle.controls, race.punches);
    return finishedAt === null ? (
      <RaceScreen race={race} punch={punch} />
    ) : (
      <Results race={race} switcher={switcher} onSync={synchronise} />
    );
  }

  return (
    <main className="page">
      {switcher}
      {race && (
        <>
          <h1>{race.bundle.event.name}</h1>
          <h2>{race.bundle.team.name}</h2>
          <div className="card">
            <p>Code d'équipe, pour changer de téléphone : <strong data-testid="join-code">{race.bundle.team.join_code}</strong></p>
            <p className="hint">{race.bundle.team.members.join(', ')}</p>
          </div>
        </>
      )}
      <Checklist downloaded={Boolean(race)} />
      {message && <p className="error" role="alert">{message}</p>}
      {gone && (
        <button type="button" className="danger" onClick={() => forgetRace(teamId).then(() => location.reload())}>
          Retirer cette course du téléphone
        </button>
      )}
      <button type="button" className="secondary" onClick={download} disabled={busy}>
        {busy ? 'Téléchargement…' : race ? 'Actualiser la carte et le parcours' : 'Télécharger la carte et le parcours'}
      </button>
      {race && (
        <div className="card">
          <h3>Départ</h3>
          <p>À la borne de départ, saisis son code : le chrono démarre et la carte s'affiche.</p>
          <CodeForm punch={punch} label="Code du départ" action="Partir" />
        </div>
      )}
    </main>
  );
}

function Checklist({ downloaded }: { downloaded: boolean }) {
  const [offline, setOffline] = useState(false);
  const [gps, setGps] = useState<'?' | 'ok' | 'no'>('?');

  useEffect(() => {
    void navigator.serviceWorker?.ready.then(() => setOffline(true));
  }, []);

  const testGps = () =>
    navigator.geolocation.getCurrentPosition(
      () => setGps('ok'),
      (e) => setGps(e.code === e.PERMISSION_DENIED ? 'no' : '?'),
      { enableHighAccuracy: true, timeout: 20_000 },
    );

  const ready = downloaded && offline && gps === 'ok';
  return (
    <div className="card">
      <h3 data-testid="ready">{ready ? 'Prêt ✓' : 'Préparation (avec réseau)'}</h3>
      <ul className="checks">
        <li className={downloaded ? 'ok' : ''}>Carte et parcours sur le téléphone</li>
        <li className={offline ? 'ok' : ''}>Application utilisable hors ligne</li>
        <li className={gps === 'ok' ? 'ok' : ''}>
          GPS autorisé
          {gps !== 'ok' && <button type="button" className="small" onClick={testGps}>Autoriser</button>}
          {gps === 'no' && <span className="error"> Refusé : à activer dans les réglages.</span>}
        </li>
        <li className={'wakeLock' in navigator ? 'ok' : ''}>Écran maintenu allumé</li>
      </ul>
      <p className="hint">Ajoute Boussole à l'écran d'accueil et garde l'application ouverte pendant la course. Prévois une batterie externe.</p>
    </div>
  );
}
