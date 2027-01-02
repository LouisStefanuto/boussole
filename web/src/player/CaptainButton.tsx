import { Crown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Message } from '../components/layout';
import { t } from '../i18n';
import { joinTeam } from '../lib/player';
import type { Bundle } from '../lib/types';

/** Hands the captain's role to this follower phone, e.g. when the captain's battery dies. */
export function CaptainButton({ bundle, onDone }: { bundle: Bundle; onDone: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const take = async () => {
    if (!confirm(t.team.confirmCaptain)) return;
    setBusy(true);
    setError('');
    try {
      await joinTeam(bundle.event.invite_code, bundle.team.join_code, true);
      await onDone();
    } catch (err) {
      setError(navigator.onLine ? (err as Error).message : t.register.offline);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" disabled={busy} onClick={take}>
        <Crown aria-hidden /> {t.team.becomeCaptain}
      </Button>
      {error && <Message>{error}</Message>}
    </>
  );
}
