// GPS and screen wake lock. The position is never shown to the player.
import { useCallback, useEffect, useState } from 'react';
import { addPosition } from './store';

const INTERVAL_MS = 5_000;

export type GpsState = 'off' | 'waiting' | 'ok' | 'denied';

export type GpsPermission = 'unknown' | 'pending' | 'ok' | 'denied' | 'failed';

/** Whether the GPS is allowed, and a way to ask for it. */
export function useGpsPermission(): [GpsPermission, () => void] {
  const [state, setState] = useState<GpsPermission>('unknown');

  // Answers as soon as the user accepts, without waiting for a position.
  useEffect(() => {
    let status: PermissionStatus | undefined;
    let cancelled = false;
    const update = () => {
      if (status?.state === 'granted') setState('ok');
      else if (status?.state === 'denied') setState('denied');
    };
    void navigator.permissions?.query({ name: 'geolocation' }).then((s) => {
      if (cancelled) return;
      status = s;
      status.addEventListener('change', update);
      update();
    });
    return () => {
      cancelled = true;
      status?.removeEventListener('change', update);
    };
  }, []);

  const ask = useCallback(() => {
    setState('pending');
    // A rough or recent position is enough here, and comes much faster.
    navigator.geolocation.getCurrentPosition(
      () => setState('ok'),
      (e) => setState(e.code === e.PERMISSION_DENIED ? 'denied' : 'failed'),
      { enableHighAccuracy: false, maximumAge: Infinity, timeout: 20_000 },
    );
  }, []);

  return [state, ask];
}

export function useTracking(teamId: string, active: boolean): GpsState {
  const [state, setState] = useState<GpsState>('off');
  useEffect(() => {
    if (!active || !('geolocation' in navigator)) return;
    let last = 0;
    setState('waiting');
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setState('ok');
        if (Date.now() - last < INTERVAL_MS) return;
        last = Date.now();
        void addPosition({
          team_id: teamId,
          recorded_at: new Date(pos.timestamp).toISOString(),
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy,
        });
      },
      (error) => setState(error.code === error.PERMISSION_DENIED ? 'denied' : 'waiting'),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [teamId, active]);
  return state;
}

export function useWakeLock(active: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) return void lock.release();
        setHeld(true);
        lock.addEventListener('release', () => setHeld(false));
      } catch {
        setHeld(false);
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [active]);
  return held;
}
