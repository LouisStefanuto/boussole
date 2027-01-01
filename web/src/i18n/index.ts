// Interface texts. To add a language: copy `en.ts`, translate it and list it in
// `LANGUAGES`. The type checker reports any missing text.
import { useSyncExternalStore } from 'react';
import { en, type Messages } from './en';
import { fr } from './fr';

export const LANGUAGES = {
  fr: { name: 'Français', messages: fr },
  en: { name: 'English', messages: en },
} satisfies Record<string, { name: string; messages: Messages }>;

export type Language = keyof typeof LANGUAGES;

export const DEFAULT_LANGUAGE: Language = 'fr';
const STORAGE_KEY = 'boussole-language';

// Absent in the unit tests, which run without a browser.
const storage = typeof window === 'undefined' ? undefined : window.localStorage;

const saved = storage?.getItem(STORAGE_KEY);

export let language: Language = saved && Object.hasOwn(LANGUAGES, saved) ? (saved as Language) : DEFAULT_LANGUAGE;

/** Texts in the current language: read them when rendering, not at import. */
export let t: Messages = LANGUAGES[language].messages;

const listeners = new Set<() => void>();

const showLanguage = () => {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
};
showLanguage();

export function setLanguage(next: Language): void {
  language = next;
  t = LANGUAGES[next].messages;
  storage?.setItem(STORAGE_KEY, next);
  showLanguage();
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Renders the caller again when the language changes. */
export const useLanguage = (): Language => useSyncExternalStore(subscribe, () => language);

/** A server message in the current language, or unchanged if unknown. */
export const serverMessage = (message: string): string => t.server[message] ?? message;
