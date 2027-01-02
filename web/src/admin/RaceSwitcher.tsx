// The banner at the top of a race's sidebar: which race is open, and a way to switch to another.
import { t } from '../i18n';
import { Check, ChevronsUpDown, List, Plus, Search } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Message } from '../components/layout';
import type { RaceEvent } from '../lib/types';
import { check, db } from './api';

const ITEM = 'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-muted';

const Avatar = () => <span aria-hidden className="size-5 shrink-0 rounded-full bg-primary" />;

export function RaceSwitcher({ event, tab }: { event: RaceEvent; tab: string }) {
  const [open, setOpen] = useState(false);
  const [races, setRaces] = useState<RaceEvent[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  // The list is read again at each opening, so it is never stale.
  const toggle = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setSearch('');
    setError('');
    void (async () => {
      try {
        setRaces(check(await db.from('events').select('*').order('created_at', { ascending: false })) as RaceEvent[]);
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  };

  const found = races.filter((race) => race.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  // The same tab of the other race, to compare or repeat a step.
  const href = (id: string) => `#/admin/${id}/${tab}`;

  /** Enter opens the first race found. */
  const pick = (e: FormEvent) => {
    e.preventDefault();
    if (!found[0]) return;
    setOpen(false);
    location.hash = href(found[0].id);
  };

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger
        aria-label={t.admin.switchRace(event.name)}
        className="flex w-full items-center gap-2 rounded-md border bg-card px-2.5 py-2 text-left text-sm hover:bg-muted"
      >
        <Avatar />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{event.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{t.status[event.status]}</span>
        </span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          aria-label={t.admin.races}
          className="z-[1100] w-72 rounded-lg border bg-card shadow-lg"
        >
          <form onSubmit={pick} className="flex items-center gap-2 border-b px-3">
            <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.admin.findRace}
              aria-label={t.admin.findRace}
              className="border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
            />
          </form>
          {error && <Message className="m-1">{error}</Message>}
          <ul className="max-h-64 overflow-y-auto p-1">
            {found.map((race) => (
              <li key={race.id}>
                <a
                  href={href(race.id)}
                  aria-current={race.id === event.id ? 'true' : undefined}
                  className={`${ITEM} aria-current:bg-secondary`}
                  onClick={() => setOpen(false)}
                >
                  <Avatar />
                  <span className="min-w-0 flex-1 truncate">{race.name}</span>
                  {race.status === 'running' && <Badge>{t.status.running}</Badge>}
                  {race.id === event.id && <Check aria-hidden className="size-4 shrink-0" />}
                </a>
              </li>
            ))}
          </ul>
          <div className="border-t p-1">
            <a href="#/admin" className={ITEM}>
              <List aria-hidden className="size-4" /> {t.admin.allRaces}
            </a>
            <a href="#/admin//new" className={ITEM}>
              <Plus aria-hidden className="size-4" /> {t.admin.newRace}
            </a>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
