/** Rows in an order people choose, with a grip to drag and buttons for the keyboard. */
import { Button, Item, ItemActions, ItemContent, ItemList, ItemMedia, ItemTitle, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = ['Order the glass', 'Remove old frames', 'Install the glass', 'Connect the heating', 'Hang the lights'];

export default function ReorderRows() {
  const [rows, setRows] = useState(FIRST);
  const [held, setHeld] = useState<string>();
  const [said, setSaid] = useState('');
  const move = (name: string, to: number) => {
    const next = rows.filter((one) => one !== name);
    next.splice(to, 0, name);
    setRows(next);
    setSaid(`${name} is number ${to + 1}`);
  };
  return (
    <Stack gap={3} style={{ maxInlineSize: 560, marginInline: 'auto' }}>
      <ItemList divided>{rows.map((name, i) => (
        <li key={name} draggable onDragStart={(event) => (event.dataTransfer!.setData('text/plain', name), event.dataTransfer!.effectAllowed = 'move', setHeld(name))} onDragEnd={() => setHeld(undefined)} onDragOver={(event) => held && event.preventDefault()} onDragEnter={() => held && held !== name && move(held, i)} onDrop={(event) => event.preventDefault()} style={{ opacity: held === name ? 0.45 : 1, cursor: 'grab' }}>
          <Item size="sm"><ItemMedia><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="8" cy="5" r="2" /><circle cx="16" cy="5" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="16" cy="12" r="2" /><circle cx="8" cy="19" r="2" /><circle cx="16" cy="19" r="2" /></svg></ItemMedia><ItemContent><ItemTitle>{i + 1}. {name}</ItemTitle></ItemContent><ItemActions><Button size="sm" variant="ghost" disabled={!i} aria-label={`Up: ${name}`} onPress={() => move(name, i - 1)}>Up</Button><Button size="sm" variant="ghost" disabled={i === rows.length - 1} aria-label={`Down: ${name}`} onPress={() => move(name, i + 1)}>Down</Button></ItemActions></Item>
        </li>
      ))}</ItemList>
      <Stack direction="row" gap={3} align="center" justify="between"><Text role="status" size="sm" tone="muted">{said || 'Drag a row, or use its buttons'}</Text><Button size="sm" variant="ghost" disabled={rows === FIRST} onPress={() => (setRows(FIRST), setSaid('As before'))}>As before</Button></Stack>
    </Stack>
  );
}
