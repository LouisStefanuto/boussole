// The registration screens, as plain as signing in to an account: one column,
// with the way in for organisers underneath, beside a photo of a control.
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { t } from '../i18n';
import logo from '../landing/logo.svg';
import photo from '../landing/photos/control.webp';
import './join.css';

export function JoinLayout({ back, children }: {
  /** Leaves the registration; without it, the way back is the home page. */
  back?: () => void;
  children: ReactNode;
}) {
  // The installed app has no home page to go back to.
  const installed = matchMedia('(display-mode: standalone)').matches;
  return (
    <div className="join-page grid min-h-dvh grid-cols-1 content-start bg-card lg:grid-cols-2 lg:content-stretch">
      {/* A banner on a phone, the right half of a wide screen. */}
      <img
        src={photo}
        alt=""
        className="h-40 w-full bg-secondary object-cover object-[50%_60%] lg:sticky lg:top-0 lg:order-last lg:m-3 lg:h-[calc(100dvh-1.5rem)] lg:w-[calc(100%-1.5rem)] lg:rounded-2xl"
      />
      <div className="flex flex-col px-6 pt-4 pb-8">
        {(back || !installed) && (
          <Button type="button" variant="ghost" className="-ml-3 self-start"
            onClick={back ?? (() => location.assign('#'))}>
            <ArrowLeft aria-hidden /> {t.common.back}
          </Button>
        )}
        {/* `my-auto` centres the column, and lets it scroll when it is taller than the screen. */}
        <main className="join-form mx-auto my-auto grid w-full max-w-sm content-start gap-4 py-6">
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
    </div>
  );
}
