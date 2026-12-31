/** The bar over an app: where you are, a search in the middle, and what you can start. */
import { Avatar, Button, DropdownMenu, NavigationMenu, SearchInput, Stack, Text, toast } from '@flowact/ui-react';
import { useState } from 'react';

const PAGES = [{ value: 'home', label: 'Home', href: '#home' }, { value: 'plans', label: 'Plans', href: '#plans' }, { value: 'people', label: 'People', links: [{ value: 'team', label: 'Team', href: '#team', description: 'Who works here' }, { value: 'load', label: 'Load', href: '#load', description: 'Who has too much' }] }];
const NEW = [{ value: 'Task', label: 'Task', shortcut: 'T' }, { value: 'Project', label: 'Project', shortcut: 'P' }, { value: 'Person', label: 'Person' }];

export default function TopBar() {
  const [page, setPage] = useState('plans');
  const [word, setWord] = useState('');
  return (
    <Stack gap={0} style={{ border: '1px solid var(--fs-border)', borderRadius: 8 }}>
      <Stack as="header" direction="row" gap={3} align="center" wrap style={{ padding: 10, borderBlockEnd: '1px solid var(--fs-border)' }}>
        <NavigationMenu label="App" items={PAGES} value={page} collapseBelow={0} onNavigate={(next, event) => (event.preventDefault(), setPage(next))} />
        <div style={{ flex: '1 1 180px', maxInlineSize: 360, marginInline: 'auto' }}><SearchInput aria-label="Search the app" placeholder="Search" value={word} onChange={setWord} /></div>
        <Stack direction="row" gap={3} align="center"><DropdownMenu align="end" items={NEW} onSelect={(what) => void toast.success(`${what} made`)} trigger={<Button variant="primary">New</Button>} />
        <Avatar name="Hana Seo" size="sm" /></Stack>
      </Stack>
      <Stack align="center" style={{ padding: '56px 20px' }}><Text tone="muted" role="status">{word ? `Looking for ${word}` : `This is the page ${page[0]!.toUpperCase()}${page.slice(1)}`}</Text></Stack>
    </Stack>
  );
}
