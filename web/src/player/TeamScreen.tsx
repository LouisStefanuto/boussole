import { cn } from 'cn';
import { Circle, CircleCheck, Download, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Hint, Loading, Message, Page, Panel } from '../components/layout';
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

  if (race === undefined) return <Loading />;

  if (race && started) {
    const { finishedAt } = timing(race.bundle.controls, race.punches);
    return finishedAt === null ? (
      <RaceScreen race={race} punch={punch} />
    ) : (
      <Results race={race} switcher={switcher} onSync={synchronise} />
    );
  }

  return (
    <Page>
      {switcher}
      {race && (
        <>
          <header className="grid gap-1">
            <h1>{race.bundle.event.name}</h1>
            <h2 className="text-muted-foreground">{race.bundle.team.name}</h2>
          </header>
          <Panel>
            <p className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Code d'équipe, pour changer de téléphone</span>
              <strong className="font-mono text-2xl tracking-widest" data-testid="join-code">{race.bundle.team.join_code}</strong>
            </p>
            <Hint>{race.bundle.team.members.join(', ')}</Hint>
          </Panel>
        </>
      )}
      <Checklist downloaded={Boolean(race)} />
      {message && <Message>{message}</Message>}
      {gone && (
        <Button type="button" variant="destructive" onClick={() => forgetRace(teamId).then(() => location.reload())}>
          <Trash2 aria-hidden /> Retirer cette course du téléphone
        </Button>
      )}
      <Button type="button" variant={race ? 'outline' : 'default'} onClick={download} disabled={busy}>
        {race ? <RefreshCw aria-hidden className={cn(busy && 'animate-spin')} /> : <Download aria-hidden />}
        {busy ? 'Téléchargement…' : race ? 'Actualiser la carte et le parcours' : 'Télécharger la carte et le parcours'}
      </Button>
      {race && (
        <Panel className="ring-2 ring-accent/40">
          <h2>Départ</h2>
          <Hint>À la borne de départ, saisis son code : le chrono démarre et la carte s'affiche.</Hint>
          <CodeForm punch={punch} label="Code du départ" action="Partir" />
        </Panel>
      )}
    </Page>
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
    <Panel>
      <h2 data-testid="ready" className={cn('flex items-center gap-2', ready && 'text-success')}>
        {ready && <CircleCheck aria-hidden className="size-5" />}
        {ready ? 'Prêt' : 'Préparation (avec réseau)'}
      </h2>
      <ul className="grid gap-2">
        <Check ok={downloaded}>Carte et parcours sur le téléphone</Check>
        <Check ok={offline}>Application utilisable hors ligne</Check>
        <Check ok={gps === 'ok'}>
          GPS autorisé
          {gps !== 'ok' && <Button type="button" size="sm" className="ml-auto" onClick={testGps}>Autoriser</Button>}
        </Check>
        <Check ok={'wakeLock' in navigator}>Écran maintenu allumé</Check>
      </ul>
      {gps === 'no' && <Message>GPS refusé : à activer dans les réglages.</Message>}
      <Hint>Ajoute Boussole à l'écran d'accueil et garde l'application ouverte pendant la course. Prévois une batterie externe.</Hint>
    </Panel>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  const Icon = ok ? CircleCheck : Circle;
  return (
    <li className="flex min-h-9 items-center gap-2">
      <Icon aria-hidden className={cn('size-5 shrink-0', ok ? 'text-success' : 'text-input')} />
      {children}
    </li>
  );
}
