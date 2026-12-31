/** Every shortcut of the app, by what it is for, with a search that knows the words and the keys. */
import { Button, Dialog, Heading, Kbd, KbdGroup, SearchInput, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const GROUPS = [{ name: 'Everywhere', keys: [['Search', ['Ctrl', 'K']], ['This list', ['?']], ['Undo', ['Ctrl', 'Z']]] }, { name: 'In the plan', keys: [['Add a task', ['N']], ['Come back to today', ['T']], ['Move a day later', ['Alt', 'Right']], ['Make it a day longer', ['Alt', 'Shift', 'Right']]] }, { name: 'In a table', keys: [['Change the cell', ['Enter']], ['Choose the row', ['Space']], ['Copy', ['Ctrl', 'C']]] }] as const;

function Shortcuts() {
  const [word, setWord] = useState('');
  const found = GROUPS.map(({ name, keys }) => ({ name, keys: keys.filter(([what, press]) => [what, ...press].join(' ').toLowerCase().includes(word.trim().toLowerCase())) })).filter(({ keys }) => keys.length);
  return (
    <Stack gap={5}>
      <SearchInput aria-label="Search shortcuts" placeholder="Undo, or Ctrl" value={word} onChange={setWord} />
      {found.map(({ name, keys }) => <Stack key={name} gap={2}><Heading as="h3" size={4}>{name}</Heading><Stack as="ul" gap={2} style={{ margin: 0, padding: 0, listStyle: 'none' }}>{keys.map(([what, press]) => <Stack as="li" key={what} direction="row" gap={3} align="center" justify="between"><Text>{what}</Text><KbdGroup>{press.map((key) => <Kbd key={key}>{key}</Kbd>)}</KbdGroup></Stack>)}</Stack></Stack>)}
      {!found.length && <Text tone="muted" role="status">No shortcut for that yet.</Text>}
    </Stack>
  );
}

export default function ShortcutHelp() {
  return (
    <Stack gap={5} style={{ maxInlineSize: 460, marginInline: 'auto' }}>
      <Shortcuts />
      <Stack direction="row"><Dialog title="Shortcuts" size="sm" trigger={<Button>Open it as a dialog</Button>}><Shortcuts /></Dialog></Stack>
    </Stack>
  );
}
