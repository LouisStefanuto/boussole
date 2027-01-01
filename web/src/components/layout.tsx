// Layout building blocks shared by the player and organiser screens.
import { t } from '../i18n';
import logo from '../landing/logo.svg';
import { cn } from 'cn';
import { CircleAlert, CircleCheck, House, LoaderCircle } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Card } from '@/components/ui/card';

export function Page({ wide, className, ...props }: ComponentProps<'main'> & { wide?: boolean }) {
  return (
    <main
      className={cn(
        'mx-auto grid grid-cols-[minmax(0,1fr)] content-start gap-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pr-[calc(1rem+env(safe-area-inset-right))] pb-12 pl-[calc(1rem+env(safe-area-inset-left))]',
        wide ? 'max-w-7xl' : 'max-w-lg',
        'print:block print:max-w-none print:p-0',
        className,
      )}
      {...props}
    />
  );
}

export function Loading() {
  return (
    <Page>
      <p className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <LoaderCircle aria-hidden className="size-5 animate-spin" /> {t.common.loading}
      </p>
    </Page>
  );
}

/** The full logo, where the app name is the title. */
export function Logo() {
  return (
    <h1>
      <img src={logo} alt="Boussole" className="h-10" />
    </h1>
  );
}

/** Back to the home page at the root of the site. */
export function HomeLink() {
  return (
    <a href="#" title={t.common.home} aria-label={t.common.home} className="rounded-md p-1.5 text-muted-foreground hover:text-foreground">
      <House aria-hidden className="size-5" />
    </a>
  );
}

export function Brand({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <img src="/icon.svg" alt="" className="size-11" />
      <h1>{children}</h1>
    </div>
  );
}

export function Panel({ className, ...props }: ComponentProps<typeof Card>) {
  return <Card className={cn('gap-3 px-4 shadow-xs', className)} {...props} />;
}

export function Field({ label, className, children }: { label: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={cn('grid content-start gap-1.5 text-sm font-medium', className)}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Hint({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function Message({ tone = 'error', className, children }: {
  tone?: 'error' | 'success';
  className?: string;
  children: ReactNode;
}) {
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-lg px-3 py-2 text-sm font-semibold',
        tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success',
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
