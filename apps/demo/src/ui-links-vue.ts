/** Links from data, Vue. */
import { Attachment, Button, Command, DropdownMenu, NavigationMenu, Sidebar, TabNav, toast, Toaster, Trace, TraceStep, TreeView } from '@flowact/ui-vue';
import { createApp, h } from 'vue';
import { mountPage } from './ui-basics-setup.ts';
import { BAD, FILES, ROWS, SITE } from './ui-links-setup.ts';

const app = createApp({
  render: () =>
    h('main', { class: 'ui-basics' }, [
      h('section', { id: 'tabs' }, h(TabNav, { label: 'Tabs', items: ROWS, value: 'good' })),
      h('section', { id: 'tree' }, h(TreeView, { label: 'Tree', items: FILES })),
      h('section', { id: 'command' }, h(Command, { label: 'Commands', items: ROWS })),
      h('section', { id: 'site' }, h(NavigationMenu, { label: 'Site', items: SITE })),
      h('section', { id: 'attachment' }, h(Attachment, { name: 'report.pdf', href: BAD })),
      h('section', { id: 'trace' }, h(Trace, () => h(TraceStep, { label: 'Source', href: BAD }))),
      h('section', { id: 'sidebar' }, h(Sidebar, { label: 'Side', items: ROWS })),
      h('section', { id: 'buttons' }, [
        h(DropdownMenu, { items: ROWS }, { trigger: (props: object) => h(Button, props, () => 'Menu') }),
        h(Button, { onPress: () => toast('Ready', { action: { label: 'Open', href: BAD } }) }, () => 'Toast'),
      ]),
      h(Toaster),
    ]),
});
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
