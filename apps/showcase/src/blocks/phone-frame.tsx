/** The frame of an app on a phone: a title on top, the pages at the thumb, one main action. */
import { Avatar, Button, Drawer, Field, Form, Heading, IconButton, Input, Item, ItemContent, ItemList, ItemTitle, ScrollArea, Stack } from '@flowact/ui-react';
import { useState } from 'react';

const PAGES = [{ id: 'today', name: 'Today', icon: 'M5 7h14v12H5zM5 11h14M9 4v4M15 4v4', rows: ['Glass arrives, 08:30', 'Look at the pump, 10:00', 'Show Clara the door, 14:30'] }, { id: 'tasks', name: 'Tasks', icon: 'M5 12l4 4 10-10', rows: ['Install the glass', 'Connect the heating'] }, { id: 'people', name: 'People', icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', rows: ['Hana Seo', 'Kenji Arai', 'Ola Berg'] }];

export default function PhoneFrame() {
  const [at, setAt] = useState('today');
  const [more, setMore] = useState<readonly string[]>([]);
  const { name, rows } = PAGES.find(({ id }) => id === at)!;
  return (
    <div style={{ display: 'grid', gridTemplateRows: 'auto 1fr auto', blockSize: 520, maxInlineSize: 340, marginInline: 'auto', border: '1px solid var(--fs-border)', borderRadius: 24, overflow: 'hidden' }}>
      <Stack as="header" direction="row" gap={2} align="center" justify="between" style={{ padding: '16px 18px 10px' }}><Heading as="h3" size={3}>{name}</Heading><Avatar name="Hana Seo" size="sm" /></Stack>
      <div style={{ position: 'relative', minBlockSize: 0 }}>
        <ScrollArea label={name} style={{ blockSize: '100%' }}><ItemList divided style={{ marginInline: 12 }}>{[...(at === 'tasks' ? more : []), ...rows].map((row, i) => <li key={`${row} ${i}`}><Item size="sm"><ItemContent><ItemTitle>{row}</ItemTitle></ItemContent></Item></li>)}</ItemList></ScrollArea>
        <Drawer title="New task" trigger={<IconButton label="New task" variant="primary" size="lg" style={{ position: 'absolute', insetInlineEnd: 16, insetBlockEnd: 16, borderRadius: 999 }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></IconButton>}>{(close) => <Form onSubmit={({ task }) => (setMore([String(task), ...more]), setAt('tasks'), close())}><Stack gap={4}><Field label="What has to be done?" name="task" required><Input autoComplete="off" /></Field><Button type="submit" variant="primary">Add it</Button></Stack></Form>}</Drawer>
      </div>
      <nav aria-label="Pages" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderBlockStart: '1px solid var(--fs-border)' }}>{PAGES.map((page) => <button key={page.id} type="button" aria-current={page.id === at ? 'page' : undefined} onClick={() => setAt(page.id)} style={{ display: 'grid', justifyItems: 'center', gap: 4, padding: '10px 0 14px', border: 0, background: 'transparent', color: page.id === at ? 'var(--fs-primary)' : 'var(--fs-muted-fg)', font: 'inherit', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={page.icon} /></svg>{page.name}</button>)}</nav>
    </div>
  );
}
