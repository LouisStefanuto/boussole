import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { LANGUAGES, setLanguage, t, useLanguage, type Language } from '../i18n';

export function LanguagePicker({ className }: { className?: string }) {
  const language = useLanguage();
  return (
    <NativeSelect className={className} aria-label={t.common.language} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
      {Object.entries(LANGUAGES).map(([id, { name }]) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
    </NativeSelect>
  );
}
