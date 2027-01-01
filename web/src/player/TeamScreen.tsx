import type { Messages } from '../i18n/en';
import { t } from '../i18n';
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
  // Why the download is not possible, as a key: it follows the language.
  const [message, setMessage] = useState<keyof Messages['team']['download'] | ''>('');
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
      setMessage('offline');
    } finally {
      setBusy(false);
    }
  }, [teamId, reload]);

  useEffect(() => {
    void (async () => {
      await reload();
      const local = await loadRace(teamId);
      // Refresh before the start; afterwards the course no longer changes.
      if (!local || !local.punches.length) await download();
    })();
  }, [teamId, reload, download]);

  const synchronise = useCallback(async () => {
    try {
      await sync();
      const local = await loadRace(teamId);
      // Before the start, follow the organiser's changes.
      if (!local?.punches.length) await downloadRace(teamId).then((r) => setMessage(r.ready ? '' : r.reason));
      else await refresh(teamId);
    } catch {
      // Offline: we will retry.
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
              <span className="text-sm text-muted-foreground">{t.team.codeToSwitch}</span>
              <strong className="font-mono text-2xl tracking-widest" data-testid="join-code">{race.bundle.team.join_code}</strong>
            </p>
            <Hint>{race.bundle.team.members.join(', ')}</Hint>
          </Panel>
        </>
      )}
      <Checklist downloaded={Boolean(race)} />
      {message && <Message>{t.team.download[message]}</Message>}
      {gone && (
        <Button type="button" variant="destructive" onClick={() => forgetRace(teamId).then(() => location.reload())}>
          <Trash2 aria-hidden /> {t.team.remove}
        </Button>
      )}
      <Button type="button" variant={race ? 'outline' : 'default'} onClick={download} disabled={busy}>
        {race ? <RefreshCw aria-hidden className={cn(busy && 'animate-spin')} /> : <Download aria-hidden />}
        {busy ? t.team.downloading : race ? t.team.refresh : t.team.downloadMap}
      </Button>
      {race && (
        <Panel className="ring-2 ring-accent/40">
          <h2>{t.team.start}</h2>
          <Hint>{t.team.startHint}</Hint>
          <CodeForm punch={punch} label={t.team.startCode} action={t.team.start} />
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
        {ready ? t.team.ready : t.team.preparation}
      </h2>
      <ul className="grid gap-2">
        <Check ok={downloaded}>{t.team.mapOnPhone}</Check>
        <Check ok={offline}>{t.team.usableOffline}</Check>
        <Check ok={gps === 'ok'}>
          {t.team.gpsAllowed}
          {gps !== 'ok' && <Button type="button" size="sm" className="ml-auto" onClick={testGps}>{t.team.allow}</Button>}
        </Check>
        <Check ok={'wakeLock' in navigator}>{t.team.screenOn}</Check>
      </ul>
      {gps === 'no' && <Message>{t.team.gpsDenied}</Message>}
      <Hint>{t.team.homeScreen}</Hint>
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
