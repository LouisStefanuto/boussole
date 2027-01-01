// GPS et maintien de l'écran allumé. La position n'est jamais montrée au joueur.
import { useEffect, useState } from 'react';
import { addPosition } from './store';

const INTERVAL_MS = 15_000;

export type GpsState = 'off' | 'waiting' | 'ok' | 'denied';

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
