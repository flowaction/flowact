/** Folders on the side, the files of the chosen one beside them. Move a file by choosing where it goes. */
import { Button, Column, Columns, DropdownMenu, Empty, EmptyTitle, Heading, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Stack, toast, TreeView } from '@flowact/ui-react';
import { useState } from 'react';

const TREE = [{ value: 'plans', label: 'Plans', children: [{ value: 'roof', label: 'Roof' }, { value: 'doors', label: 'Doors' }] }, { value: 'papers', label: 'Papers', children: [{ value: 'offers', label: 'Offers' }, { value: 'permits', label: 'Permits' }] }, { value: 'photos', label: 'Photos' }];
const FOLDERS = TREE.flatMap((one) => ('children' in one && one.children ? one.children : [one]));
const FILES = [{ name: 'Roof, east side.pdf', size: '2.4 MB', in: 'roof' }, { name: 'Roof, west side.pdf', size: '2.1 MB', in: 'roof' }, { name: 'Offer Porto.pdf', size: '240 KB', in: 'offers' }, { name: 'Permit 4410.pdf', size: '96 KB', in: 'permits' }, { name: 'Before.jpg', size: '3.8 MB', in: 'photos' }];

export default function FolderTree() {
  const [open, setOpen] = useState<readonly string[]>(['plans', 'papers']);
  const [folder, setFolder] = useState('roof');
  const [files, setFiles] = useState(FILES);
  const nameOf = (id: string) => FOLDERS.find(({ value }) => value === id)!.label;
  const shown = files.filter((one) => one.in === folder);
  const move = (name: string, to: string) => {
    setFiles(files.map((one) => (one.name === name ? { ...one, in: to } : one)));
    toast(`${name} is in ${nameOf(to)}`, { action: { label: 'Undo', onPress: () => setFiles(files) } });
  };
  return (
    <Columns columns={{ base: 1, md: 3 }} gap={5}>
      <Column><TreeView label="Folders" items={TREE} expanded={open} onExpandedChange={setOpen} expandOnPress value={[folder]} onChange={([next]) => next && FOLDERS.some(({ value }) => value === next) && setFolder(next)} /></Column>
      <Column span={{ base: 1, md: 2 }}>
        <Stack gap={3}>
          <Heading as="h3" size={3}>{nameOf(folder)}</Heading>
          {shown.length ? <ItemList divided>{shown.map(({ name, size }) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{size}</ItemDescription></ItemContent><ItemActions><DropdownMenu align="end" items={FOLDERS.filter(({ value }) => value !== folder).map(({ value, label }) => ({ value, label }))} onSelect={(to) => move(name, to)} trigger={<Button size="sm" aria-label={`Move ${name}`}>Move</Button>} /></ItemActions></Item></li>)}</ItemList> : <Empty style={{ marginInline: 'auto' }}><EmptyTitle>No file in here</EmptyTitle></Empty>}
        </Stack>
      </Column>
    </Columns>
  );
}
