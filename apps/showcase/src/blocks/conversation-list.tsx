/** Talks with an assistant by day: find one, name it, keep it on top, or delete it. */
import { Button, Dialog, DropdownMenu, Field, Form, Heading, IconButton, Input, Item, ItemContent, ItemList, ItemTitle, SearchInput, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

interface Talk { readonly id: number; readonly name: string; readonly day: string; readonly kept?: boolean }
const TALKS: readonly Talk[] = [{ id: 1, name: 'Cheaper glass for the roof', day: 'Today' }, { id: 2, name: 'Letter to the city', day: 'Today' }, { id: 3, name: 'Hours of January', day: 'Yesterday', kept: true }, { id: 4, name: 'Which pump fits', day: 'Yesterday' }, { id: 5, name: 'Words for the offer', day: 'Last week' }];

export default function ConversationList() {
  const [talks, setTalks] = useState(TALKS);
  const [at, setAt] = useState(1);
  const [word, setWord] = useState('');
  const [naming, setNaming] = useState<Talk>();
  const found = talks.filter(({ name }) => name.toLowerCase().includes(word.trim().toLowerCase()));
  const groups = ['On top', ...new Set(TALKS.map(({ day }) => day))].map((name) => [name, found.filter(({ kept, day }) => (kept ? 'On top' : day) === name)] as const).filter(([, list]) => list.length);
  const act = (what: string, talk: Talk) => {
    if (what === 'name') return setNaming(talk);
    if (what === 'keep') return setTalks(talks.map((one) => (one.id === talk.id ? { ...one, kept: !one.kept } : one)));
    setTalks(talks.filter(({ id }) => id !== talk.id));
    toast(`${talk.name} is deleted`, { action: { label: 'Undo', onPress: () => setTalks(talks) } });
  };
  return (
    <Stack gap={3} style={{ maxInlineSize: 360, marginInline: 'auto' }}>
      <SearchInput aria-label="Search the talks" placeholder="Search" value={word} onChange={setWord} />
      {groups.length ? groups.map(([day, list]) => (
        <Stack key={day} gap={1}><Heading as="h3" size={4}>{day}</Heading><ItemList>{list.map((talk) => (
          <li key={talk.id} style={{ display: 'flex', alignItems: 'center', borderRadius: 6, background: talk.id === at ? 'var(--fs-item-active-bg)' : 'transparent' }}>
            <Item as="button" type="button" size="sm" aria-current={talk.id === at} onClick={() => setAt(talk.id)} style={{ flex: 1, minInlineSize: 0, background: 'transparent' }}><ItemContent><ItemTitle>{talk.name}</ItemTitle></ItemContent></Item>
            <DropdownMenu align="end" items={[{ value: 'name', label: 'Rename' }, { value: 'keep', label: talk.kept ? 'Do not keep on top' : 'Keep on top' }, { type: 'separator' }, { value: 'delete', label: 'Delete', tone: 'danger' }]} onSelect={(what) => act(what, talk)} trigger={<IconButton size="sm" variant="ghost" label={`More for ${talk.name}`}><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg></IconButton>} />
          </li>
        ))}</ItemList></Stack>
      )) : <Text tone="muted">No talk has that name.</Text>}
      <Dialog title="Rename the talk" size="sm" open={!!naming} onOpenChange={(open) => !open && setNaming(undefined)}><Form onSubmit={({ name }) => (setTalks(talks.map((one) => (one.id === naming!.id ? { ...one, name: String(name) } : one))), setNaming(undefined))}><Stack gap={4}><Field label="Name" name="name" required><Input defaultValue={naming?.name ?? ''} /></Field><Button type="submit" variant="primary">Rename</Button></Stack></Form></Dialog>
    </Stack>
  );
}
