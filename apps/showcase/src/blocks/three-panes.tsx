/** Folders, a list, and what you read, side by side. Each border can be dragged. */
import { Button, Heading, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Resizable, ResizableHandle, ResizablePanel, ScrollArea, Stack, Text } from '@flowact/ui-react';
import { useState } from 'react';

const LETTERS = [{ id: 1, box: 'In', who: 'Porto Glass', title: 'Your delivery', text: 'The glass leaves on Monday and is with you on Tuesday before noon.' }, { id: 2, box: 'In', who: 'Clara Mendes', title: 'The door', text: 'Can the door open to the garden instead?' }, { id: 3, box: 'Sent', who: 'City of Lisbon', title: 'Permit 4410', text: 'Here is the plan you asked for, with the new roof.' }, { id: 4, box: 'Kept', who: 'Ruth Okafor', title: 'The valve', text: 'It comes on Thursday. I can connect it the same day.' }];
const BOXES = ['In', 'Sent', 'Kept'];
const row = (on: boolean) => ({ inlineSize: '100%', background: on ? 'var(--fs-item-active-bg)' : 'transparent' });

export default function ThreePanes() {
  const [letters, setLetters] = useState(LETTERS);
  const [box, setBox] = useState('In');
  const [id, setId] = useState(1);
  const list = letters.filter((one) => one.box === box);
  const letter = list.find((one) => one.id === id) ?? list[0];
  return (
    <ScrollArea label="Letters"><div style={{ blockSize: 380, minInlineSize: 640 }}><Resizable defaultSizes={[20, 32, 48]} style={{ blockSize: '100%' }}>
      <ResizablePanel minSize={15}><ItemList aria-label="Folders">{BOXES.map((name) => <li key={name}><Item as="button" type="button" size="sm" aria-current={name === box} onClick={() => setBox(name)} style={row(name === box)}><ItemContent><ItemTitle>{name}</ItemTitle></ItemContent><ItemActions><Text size="sm" tone="muted">{letters.filter((one) => one.box === name).length}</Text></ItemActions></Item></li>)}</ItemList></ResizablePanel>
      <ResizableHandle label="Resize the folders" />
      <ResizablePanel minSize={24}>{list.length ? <ItemList aria-label="Letters">{list.map((one) => <li key={one.id}><Item as="button" type="button" size="sm" aria-current={one === letter} onClick={() => setId(one.id)} style={row(one === letter)}><ItemContent><ItemTitle>{one.who}</ItemTitle><ItemDescription>{one.title}</ItemDescription></ItemContent></Item></li>)}</ItemList> : <Text tone="muted" style={{ padding: 16 }}>Nothing here.</Text>}</ResizablePanel>
      <ResizableHandle label="Resize the list" />
      <ResizablePanel minSize={30}>{letter && <Stack gap={4} style={{ padding: 20 }}><Heading as="h3" size={4}>{letter.title}</Heading><Text>{letter.text}</Text><Stack direction="row" gap={2} wrap>{BOXES.filter((name) => name !== box && name !== 'Sent').map((name) => <Button key={name} size="sm" onPress={() => setLetters(letters.map((one) => (one === letter ? { ...one, box: name } : one)))}>Move to {name}</Button>)}</Stack></Stack>}</ResizablePanel>
    </Resizable></div></ScrollArea>
  );
}
