/** One box for pages, people, tasks, and commands. What you used last comes first. */
import { Button, Command, CommandDialog, Kbd, KbdGroup, Stack, Text, toast, type CommandEntry } from '@flowact/ui-react';
import { useMemo, useState } from 'react';

const PAGES = [{ value: 'plan', label: 'Plan' }, { value: 'inbox', label: 'Inbox' }, { value: 'files', label: 'Files' }];
const PEOPLE = [{ value: 'hana', label: 'Hana Seo', description: 'Site lead' }, { value: 'ola', label: 'Ola Berg', description: 'Carpenter' }, { value: 'kenji', label: 'Kenji Arai', description: 'Glazier' }];
const ACTS = [{ value: 'new', label: 'New task', keywords: ['add', 'create'] }, { value: 'give', label: 'Give work to', items: PEOPLE }, { value: 'export', label: 'Export the plan', keywords: ['pdf', 'print'] }];
const EVERY = [...PAGES, ...PEOPLE, ...ACTS.filter((one) => !one.items)];

export default function CommandSearch() {
  const [last, setLast] = useState<readonly string[]>(['plan']);
  const items = useMemo((): readonly CommandEntry[] => [
    { label: 'Last used', items: last.map((value) => ({ ...EVERY.find((one) => one.value === value)!, value: `last-${value}` })) }, { label: 'Pages', items: PAGES }, { label: 'People', items: PEOPLE }, { label: 'Do', items: ACTS },
  ].map((group) => ({ type: 'group' as const, ...group })), [last]);
  const choose = (value: string) => {
    const id = value.replace('last-', '');
    toast(`You chose ${EVERY.find((one) => one.value === id)?.label ?? id}`);
    setLast([id, ...last.filter((one) => one !== id)].slice(0, 3));
  };
  return (
    <Stack gap={4} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <Stack direction="row" gap={3} align="center" justify="between" wrap><Text tone="muted" size="sm">In your app it opens over the page, from a button or the keyboard.</Text><CommandDialog label="Search everything" items={items} shortcut={false} onSelect={choose} trigger={<Button>Search <KbdGroup><Kbd>Ctrl</Kbd><Kbd>K</Kbd></KbdGroup></Button>} /></Stack>
      <Command label="Search everything here" items={items} onSelect={choose} style={{ maxBlockSize: 340 }} />
    </Stack>
  );
}
