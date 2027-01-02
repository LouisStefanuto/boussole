// The registration screens, as plain as signing in to an account: one centred
// column, with the way in for organisers underneath.
import type { ReactNode } from 'react';
import { LanguagePicker } from '../components/LanguagePicker';
import { t } from '../i18n';
import logo from '../landing/logo.svg';
import './join.css';

export function JoinLayout({ children }: { children: ReactNode }) {
  return (
    <div className="join-page flex min-h-dvh flex-col bg-card px-6 pt-[calc(1rem+env(safe-area-inset-top))] pb-8">
      <LanguagePicker className="self-end" />
      {/* `my-auto` centres the column, and lets it scroll when it is taller than the screen. */}
      <main className="join-form mx-auto my-auto grid w-full max-w-sm content-start gap-4 py-8">
        <a href="#" title={t.common.home} className="justify-self-center">
          <img src={logo} alt="Boussole" className="h-11" />
        </a>
        <header className="grid gap-2 pt-4 pb-2 text-center">
          <h1>{t.register.title}</h1>
          <p className="text-sm text-muted-foreground">{t.register.lead}</p>
        </header>
        {children}
        <p className="mt-4 border-t pt-6 text-center text-sm text-muted-foreground">
          {t.register.organiserTitle}{' '}
          <a href="#/admin" className="font-semibold text-primary underline-offset-4 hover:underline">{t.register.organiserAction}</a>
        </p>
      </main>
    </div>
  );
}
