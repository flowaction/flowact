/** Several records open at once, each in a tab that keeps its text and can be closed. */
import { Button, DropdownMenu, Empty, EmptyActions, EmptyTitle, Heading, Stack, Tabs, Textarea } from '@flowact/ui-react';
import { useState } from 'react';

const ALL = [{ id: 'glass', name: 'Install the glass', text: 'Six days, from January 21.' }, { id: 'heating', name: 'Connect the heating', text: 'Waits for the valve.' }, { id: 'lights', name: 'Hang the lights', text: 'After the glass.' }, { id: 'check', name: 'Final check', text: 'With Clara, on February 5.' }];

export default function OpenTabs() {
  const [open, setOpen] = useState<readonly string[]>(['glass', 'heating', 'lights']);
  const [at, setAt] = useState('heating');
  const [texts, setTexts] = useState<Readonly<Record<string, string>>>(Object.fromEntries(ALL.map(({ id, text }) => [id, text])));
  const here = ALL.find(({ id }) => id === at);
  const rest = ALL.filter(({ id }) => !open.includes(id));
  const close = (id: string) => {
    const left = open.filter((one) => one !== id);
    setOpen(left);
    if (id === at) setAt(left[Math.min(open.indexOf(id), left.length - 1)] ?? '');
  };
  const show = (id: string) => (setOpen(open.includes(id) ? open : [...open, id]), setAt(id));
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center">
        <div style={{ flex: 1, minInlineSize: 0, overflowX: 'auto' }}>{here && <Tabs label="Open tasks" items={open.map((id) => ({ value: id, label: ALL.find((one) => one.id === id)!.name }))} value={at} onChange={setAt} />}</div>
        <DropdownMenu align="end" items={rest.map(({ id, name }) => ({ value: id, label: name }))} onSelect={show} trigger={<Button size="sm" disabled={!rest.length}>Open</Button>} />
      </Stack>
      {here ? <Stack gap={3}>
        <Stack direction="row" gap={2} align="center"><Heading as="h3" size={4} style={{ flex: 1 }}>{here.name}</Heading><Button size="sm" variant="ghost" onPress={() => close(at)}>Close the tab</Button></Stack>
        <Textarea aria-label={`Text of ${here.name}`} rows={4} value={texts[at]!} onChange={(next) => setTexts({ ...texts, [at]: next })} />
      </Stack> : <Empty style={{ marginInline: 'auto' }}><EmptyTitle>Nothing is open</EmptyTitle><EmptyActions><Button onPress={() => show('glass')}>Open Install the glass</Button></EmptyActions></Empty>}
    </Stack>
  );
}
