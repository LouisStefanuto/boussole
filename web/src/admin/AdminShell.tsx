// Frame of the organiser screens: a sidebar for navigation, the content beside it.
import { t } from '../i18n';
import { cn } from 'cn';
import { LogOut, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { LanguagePicker } from '../components/LanguagePicker';
import logo from '../landing/logo.svg';
import { db } from './api';

const ITEM = 'flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-2 text-sm whitespace-nowrap';

export function SidebarLink({ href, icon: Icon, current, children }: {
  href: string;
  icon: LucideIcon;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(ITEM, current ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
    >
      <Icon aria-hidden className="size-4 shrink-0" /> {children}
    </a>
  );
}

export function AdminShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="admin-shell min-h-dvh bg-background md:grid md:grid-cols-[15rem_minmax(0,1fr)] print:block">
      <aside className="flex flex-col gap-3 border-b bg-sidebar px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:border-r md:border-b-0 print:hidden">
        <a href="#" title={t.common.home} className="self-start px-2.5 py-1">
          <img src={logo} alt="Boussole" className="h-7" />
        </a>
        {sidebar}
        <div className="flex items-center justify-between gap-2 md:mt-auto md:flex-col md:items-start">
          <button type="button" className={cn(ITEM, 'text-muted-foreground hover:bg-muted hover:text-foreground')} onClick={() => db.auth.signOut().then(() => location.reload())}>
            <LogOut aria-hidden className="size-4" /> {t.admin.signOut}
          </button>
          <LanguagePicker />
        </div>
      </aside>
      <main className="@container min-w-0 px-4 pt-6 pb-12 md:px-8 print:p-0">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] content-start gap-4 print:block">{children}</div>
      </main>
    </div>
  );
}
