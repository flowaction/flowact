/** Moves between the places you work in, and makes a new one. */
import { Avatar, Badge, Button, Dialog, Field, Form, Input, Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle, Popover, SearchInput, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FIRST = [{ name: 'Garden Works', text: '12 people' }, { name: 'North Clinic', text: '48 people' }, { name: 'My own', text: 'Only you' }];

export default function WorkspaceSwitcher() {
  const [places, setPlaces] = useState(FIRST);
  const [here, setHere] = useState('Garden Works');
  const [word, setWord] = useState('');
  const [open, setOpen] = useState(false);
  const [making, setMaking] = useState(false);
  const found = places.filter(({ name }) => name.toLowerCase().includes(word.trim().toLowerCase()));
  const go = (name: string) => (setHere(name), setOpen(false), setWord(''));
  const make = (name: string) => {
    if (!places.some((one) => one.name === name)) setPlaces([...places, { name, text: 'Only you' }]);
    setMaking(false);
    go(name);
    toast.success(`${name} is ready`);
  };
  return (
    <Stack align="start">
      <Popover title="Workspaces" open={open} onOpenChange={setOpen} trigger={<Button size="lg"><Avatar name={here} size="xs" decorative />{here}</Button>}>
        <Stack gap={3} style={{ inlineSize: 'min(280px, 76vw)' }}>
          <SearchInput aria-label="Find a workspace" placeholder="Find" value={word} onChange={setWord} />
          <Stack gap={1}>
            {found.map(({ name, text }) => (
              <Item key={name} as="button" type="button" size="xs" aria-pressed={name === here} onClick={() => go(name)}><ItemMedia><Avatar name={name} size="sm" decorative /></ItemMedia><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{text}</ItemDescription></ItemContent>{name === here && <ItemActions><Badge size="sm">Here</Badge></ItemActions>}</Item>
            ))}
            {!found.length && <Text tone="muted">No workspace has that name.</Text>}
          </Stack>
          <Button onPress={() => (setOpen(false), setMaking(true))}>New workspace</Button>
        </Stack>
      </Popover>
      <Dialog title="New workspace" size="sm" open={making} onOpenChange={setMaking}>
        <Form onSubmit={({ name }) => make(String(name))}><Stack gap={4}><Field label="Name" name="name" required><Input autoComplete="off" /></Field><Button type="submit" variant="primary">Make it</Button></Stack></Form>
      </Dialog>
    </Stack>
  );
}
