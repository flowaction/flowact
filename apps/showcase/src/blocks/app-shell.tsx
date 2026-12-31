/** The frame of an app: its pages on the side, folded to icons on demand, and the page beside them. */
import { line } from '@flowact/theme/icons/line';
import { Avatar, Badge, Heading, Item, ItemActions, ItemContent, ItemDescription, ItemList, ItemTitle, Sidebar, SidebarTrigger, Stack, type SidebarEntry } from '@flowact/ui-react';
import { useState } from 'react';

const PAGES: readonly SidebarEntry[] = [
  { value: 'plan', label: 'Plan', icon: line.icons.calendar!, href: '#plan' }, { value: 'inbox', label: 'Inbox', icon: line.icons.info!, href: '#inbox', badge: 3 }, { value: 'files', label: 'Files', icon: line.icons.download!, href: '#files' },
  { type: 'separator' }, { value: 'settings', label: 'Settings', icon: line.icons.settings!, href: '#settings' },
];
const ROWS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  plan: [['Install the glass', 'Jan 21 to Jan 28'], ['Connect the heating', 'Jan 21 to Jan 26'], ['Hang the lights', 'Jan 29 to Feb 2']], inbox: [['Hana Seo', 'Can the glass come a week earlier?'], ['Ola Berg', 'The old frames are out.'], ['Ruth Okafor', 'The valve comes on Thursday.']],
  files: [['Roof.pdf', '2.4 MB'], ['Offer Porto.pdf', '240 KB']], settings: [['Language', 'English'], ['Time zone', 'Lisbon']],
};

export default function AppShell() {
  const [page, setPage] = useState('plan');
  const title = PAGES.find((one) => 'value' in one && one.value === page) as { label: string };
  return (
    <div style={{ height: 420, overflow: 'hidden' }}>
      <Sidebar label="App" items={PAGES} value={page} collapse="icon" width={200} style={{ blockSize: '100%', minBlockSize: 0 }} onNavigate={(next, event) => (event.preventDefault(), setPage(next))}>
        <Stack gap={4} style={{ padding: 20, inlineSize: '100%', boxSizing: 'border-box' }}>
          <Stack direction="row" gap={2} align="center"><SidebarTrigger /><Heading as="h3" size={3} style={{ flex: 1 }}>{title.label}</Heading><Avatar name="Hana Seo" size="sm" /></Stack>
          <ItemList divided>{ROWS[page]!.map(([name, text], i) => <li key={name}><Item size="sm"><ItemContent><ItemTitle>{name}</ItemTitle><ItemDescription>{text}</ItemDescription></ItemContent>{page === 'inbox' && i === 0 && <ItemActions><Badge size="sm">New</Badge></ItemActions>}</Item></li>)}</ItemList>
        </Stack>
      </Sidebar>
    </div>
  );
}
