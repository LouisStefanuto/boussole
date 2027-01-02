// The registration screens, as plain as signing in to an account: joining on one
// side, organising on the other.
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { TopBar } from '../components/layout';
import { t } from '../i18n';
import './join.css';

export function JoinLayout({ children }: { children: ReactNode }) {
  return (
    <div className="join-page flex min-h-dvh flex-col bg-card">
      <TopBar />
      <div className="mx-auto grid w-full max-w-4xl content-start gap-10 px-6 pt-8 pb-12 md:grid-cols-2 md:gap-0 md:pt-24">
        <main className="join-form mx-auto grid w-full max-w-sm content-start gap-4 md:pr-12">
          <header className="grid gap-2">
            <h1>{t.register.title}</h1>
            <p className="text-sm text-muted-foreground">{t.register.lead}</p>
          </header>
          {children}
        </main>
        <aside className="mx-auto grid w-full max-w-sm content-start gap-4 border-t pt-10 md:border-t-0 md:border-l md:pt-0 md:pl-12">
          <header className="grid gap-2">
            <h2 className="text-[1.75rem] leading-tight font-bold">{t.register.organiserTitle}</h2>
            <p className="text-sm text-muted-foreground">{t.register.organiserText}</p>
          </header>
          <Button asChild variant="outline" className="h-12">
            <a href="#/admin">{t.register.organiserAction}</a>
          </Button>
        </aside>
      </div>
    </div>
  );
}
