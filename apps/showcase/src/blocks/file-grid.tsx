/** Files as tiles, to choose several and do one thing with them. */
import { Badge, Button, Card, CardContent, Checkbox, Empty, EmptyActions, EmptyTitle, NativeSelect, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const FILES = [{ name: 'Roof, east side.pdf', size: 2.4, kind: 'PDF' }, { name: 'West bay.jpg', size: 4.1, kind: 'JPG' }, { name: 'Costs.xlsx', size: 0.3, kind: 'XLSX' }, { name: 'Permit 4410.pdf', size: 0.8, kind: 'PDF' }, { name: 'Pump.jpg', size: 3.2, kind: 'JPG' }, { name: 'Offer, glass.pdf', size: 0.5, kind: 'PDF' }];
const TONE = { PDF: 'danger', JPG: 'info', XLSX: 'success' } as Readonly<Record<string, 'danger' | 'info' | 'success'>>;
const SORTS = [{ value: 'name', label: 'By name' }, { value: 'size', label: 'Largest first' }];

export default function FileGrid() {
  const [files, setFiles] = useState(FILES);
  const [chosen, setChosen] = useState<readonly string[]>(['West bay.jpg']);
  const [sort, setSort] = useState('name');
  const shown = [...files].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.size - a.size));
  const size = files.filter(({ name }) => chosen.includes(name)).reduce((sum, one) => sum + one.size, 0);
  const remove = () => (setFiles(files.filter(({ name }) => !chosen.includes(name))), setChosen([]), toast(`${chosen.length} removed`, { action: { label: 'Undo', onPress: () => setFiles(files) } }));
  return (
    <Stack gap={4}>
      <Stack direction="row" gap={2} align="center" wrap><Text role="status" size="sm" tone="muted" style={{ marginInlineEnd: 'auto' }}>{chosen.length ? `${chosen.length} chosen, ${size.toFixed(1)} MB` : `${files.length} files`}</Text><Button size="sm" disabled={!chosen.length} onPress={() => void toast(`${chosen.length} files on their way`)}>Download</Button><Button size="sm" disabled={!chosen.length} onPress={remove}>Remove</Button><div style={{ inlineSize: 140 }}><NativeSelect size="sm" aria-label="Order of the files" items={SORTS} value={sort} onChange={setSort} /></div></Stack>
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>{shown.map(({ name, size: mb, kind }) => {
        const on = chosen.includes(name);
        return (
          <li key={name}><Card style={{ ...(on && { outline: '2px solid var(--fs-primary)' }) }}><CardContent><Stack gap={3}>
            <div style={{ display: 'grid', placeItems: 'center', blockSize: 72, borderRadius: 6, background: 'var(--fs-item-active-bg)' }}><Badge tone={TONE[kind]!}>{kind}</Badge></div>
            <Checkbox label={name} checked={on} onChange={(next) => setChosen(next ? [...chosen, name] : chosen.filter((one) => one !== name))} />
            <Text size="sm" tone="muted">{mb} MB</Text>
          </Stack></CardContent></Card></li>
        );
      })}</ul>
      {!files.length && <Empty style={{ marginInline: 'auto' }}><EmptyTitle>No files left</EmptyTitle><EmptyActions><Button onPress={() => setFiles(FILES)}>Bring them back</Button></EmptyActions></Empty>}
    </Stack>
  );
}
