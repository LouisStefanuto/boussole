import { t } from '../i18n';
import { cn } from 'cn';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Panel } from '../components/layout';
import type { Status } from '../lib/types';

/** The link to give to the teams, and whether they can register with it yet. */
export function InviteLink({ code, status }: { code: string; status: Status }) {
  const [copied, setCopied] = useState(false);
  const active = status === 'open' || status === 'running';
  const url = `${location.origin}/#/?invite=${code}`;

  const copy = () =>
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });

  return (
    <Panel className={cn(active && 'bg-primary/5')}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base">{t.admin.registrationLink}</h2>
        <Badge variant={active ? 'default' : 'secondary'}>{active ? t.overviewTab.link.active : t.overviewTab.link.inactive}</Badge>
      </div>
      <a href={`#/?invite=${code}`} className={cn('font-medium break-all underline underline-offset-2', active ? 'text-primary' : 'text-muted-foreground')}>
        {url}
      </a>
      <p className="text-muted-foreground">{t.overviewTab.link.hint[status]}</p>
      <Button type="button" variant={active ? 'default' : 'outline'} className="mt-auto" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? t.overviewTab.link.copied : t.overviewTab.link.copy}
      </Button>
    </Panel>
  );
}
