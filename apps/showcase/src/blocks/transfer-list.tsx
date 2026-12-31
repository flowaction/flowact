/** Two lists, and what you tick moves from one to the other. */
import { Button, Card, CardContent, Checkbox, Column, Columns, Heading, SearchInput, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const ALL = ['Order', 'Customer', 'State', 'Region', 'Sum', 'Day', 'Paid', 'Sent by', 'Weight', 'Note'];
const FIRST = ['Order', 'Customer', 'Sum'];

function Side({ title, items, does, onMove }: { title: string; items: readonly string[]; does: string; onMove: (items: readonly string[]) => void }) {
  const [word, setWord] = useState('');
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const shown = items.filter((one) => one.toLowerCase().includes(word.trim().toLowerCase()));
  const chosen = shown.filter((one) => ticked.includes(one));
  const every = shown.length > 0 && chosen.length === shown.length;
  return (
    <Card size="sm"><CardContent>
      <Stack gap={3}>
        <Stack direction="row" gap={2} align="center" justify="between"><Heading as="h3" size={4}>{title}</Heading><Text size="sm" tone="muted" role="status">{chosen.length ? `${chosen.length} of ${items.length}` : items.length}</Text></Stack>
        <SearchInput aria-label={`Search in ${title}`} size="sm" placeholder="Search" value={word} onChange={setWord} />
        <Checkbox label="All of them" checked={every} indeterminate={!every && chosen.length > 0} disabled={!shown.length} onChange={() => setTicked(every ? [] : shown)} />
        <Stack as="ul" aria-label={title} gap={2} style={{ margin: 0, padding: 0, listStyle: 'none', blockSize: 190, overflow: 'auto' }}>{shown.length ? shown.map((one) => <li key={one}><Checkbox label={one} checked={ticked.includes(one)} onChange={(on) => setTicked(on ? [...ticked, one] : ticked.filter((is) => is !== one))} /></li>) : <Text as="li" tone="muted" size="sm">Nothing here</Text>}</Stack>
        <Button size="sm" disabled={!chosen.length} onPress={() => (onMove(chosen), setTicked([]))}>{does}</Button>
      </Stack>
    </CardContent></Card>
  );
}

export default function TransferList() {
  const [inside, setInside] = useState<readonly string[]>(FIRST);
  return (
    <Columns columns={{ base: 1, sm: 2 }} gap={4} style={{ maxInlineSize: 680, marginInline: 'auto' }}>
      <Column><Side title="Left out" items={ALL.filter((one) => !inside.includes(one))} does="Put in the export" onMove={(items) => setInside([...inside, ...items])} /></Column>
      <Column><Side title="In the export" items={inside} does="Leave out" onMove={(items) => setInside(inside.filter((one) => !items.includes(one)))} /></Column>
    </Columns>
  );
}
