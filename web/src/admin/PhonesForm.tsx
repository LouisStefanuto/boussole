import { t } from '../i18n';
import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Hint, Message } from '../components/layout';
import { phoneNumbers } from '../lib/race';

/** The numbers the teams can call. Nothing is stored before the form is sent. */
export function PhonesForm({ contact, save }: { contact: string; save: (contact: string) => Promise<void> }) {
  const stored = phoneNumbers(contact);
  const [numbers, setNumbers] = useState(stored.length ? stored : ['']);
  const [sent, setSent] = useState(false);
  const draft = phoneNumbers(numbers.join(',')).join(', ');
  const changed = draft !== stored.join(', ');

  const change = (next: string[]) => {
    setNumbers(next);
    setSent(false);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await save(draft);
    setSent(true);
  };

  return (
    <form onSubmit={submit} className="grid gap-2">
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">{t.overviewTab.phones}</legend>
        {numbers.map((number, i) => (
          <div key={i} className="flex gap-2">
            <Input type="tel" aria-label={t.overviewTab.phone(i + 1)} value={number}
              onChange={(e) => change(numbers.map((n, j) => (j === i ? e.target.value : n)))} />
            {numbers.length > 1 && (
              <Button type="button" variant="ghost" size="icon" aria-label={t.overviewTab.removePhone(i + 1)}
                onClick={() => change(numbers.filter((_, j) => j !== i))}>
                <X aria-hidden />
              </Button>
            )}
          </div>
        ))}
      </fieldset>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => change([...numbers, ''])}>
          <Plus aria-hidden /> {t.overviewTab.addPhone}
        </Button>
        <Button type="submit" size="sm" disabled={!changed}>{t.common.save}</Button>
      </div>
      {/* Only once the race read back from the server has the numbers. */}
      {sent && !changed && <Message tone="success">{t.overviewTab.phonesSaved}</Message>}
      <Hint>{t.overviewTab.phonesHint}</Hint>
    </form>
  );
}
