import type { ReactNode } from 'react';
import { cn } from 'cn';
import { LANGUAGES, setLanguage, t, useLanguage, type Language } from '../i18n';

// Drawn here because flag emojis do not show on Windows.
const FLAGS: Record<Language, ReactNode> = {
  fr: (
    <>
      <path fill="#fff" d="M0 0h60v40H0z" />
      <path fill="#002654" d="M0 0h20v40H0z" />
      <path fill="#ce1126" d="M40 0h20v40H40z" />
    </>
  ),
  en: (
    <>
      <path fill="#012169" d="M0 0h60v40H0z" />
      <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
      <path stroke="#c8102e" strokeWidth="3" d="m0 0 60 40M60 0 0 40" />
      <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
      <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
    </>
  ),
};

export function LanguagePicker({ className }: { className?: string }) {
  const language = useLanguage();
  return (
    <div role="group" aria-label={t.common.language} className={cn('flex shrink-0', className)}>
      {(Object.keys(LANGUAGES) as Language[]).map((id) => (
        <button
          key={id}
          type="button"
          lang={id}
          title={LANGUAGES[id].name}
          aria-label={LANGUAGES[id].name}
          aria-pressed={id === language}
          onClick={() => setLanguage(id)}
          className="group rounded-md p-1.5"
        >
          <svg viewBox="0 0 60 40" aria-hidden className="h-4 w-6 rounded-[3px] opacity-45 ring-1 ring-black/15 group-hover:opacity-100 group-aria-pressed:opacity-100">
            {FLAGS[id]}
          </svg>
        </button>
      ))}
    </div>
  );
}
