/** Links from data, React. */
import { Attachment, Button, Command, DropdownMenu, NavigationMenu, Sidebar, TabNav, toast, Toaster, Trace, TraceStep, TreeView } from '@flowact/ui-react';
import { createRoot } from 'react-dom/client';
import { mountPage } from './ui-basics-setup.ts';
import { BAD, FILES, ROWS, SITE } from './ui-links-setup.ts';

const root = createRoot(document.getElementById('root') as HTMLElement);
root.render(
  <main className="ui-basics">
    <section id="tabs"><TabNav label="Tabs" items={ROWS} value="good" /></section>
    <section id="tree"><TreeView label="Tree" items={FILES} /></section>
    <section id="command"><Command label="Commands" items={ROWS} /></section>
    <section id="site"><NavigationMenu label="Site" items={SITE} /></section>
    <section id="attachment"><Attachment name="report.pdf" href={BAD} /></section>
    <section id="trace"><Trace><TraceStep label="Source" href={BAD} /></Trace></section>
    <section id="sidebar"><Sidebar label="Side" items={ROWS} /></section>
    <section id="buttons">
      <DropdownMenu trigger={<Button>Menu</Button>} items={ROWS} />
      <Button onPress={() => toast('Ready', { action: { label: 'Open', href: BAD } })}>Toast</Button>
    </section>
    <Toaster />
  </main>,
);
mountPage({ unmount: () => root.unmount() });
