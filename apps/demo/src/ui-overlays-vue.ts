/** Overlays of the basic UI kit, Vue: the sections of ui-overlays-setup.ts drawn with @flowact/ui-vue. */
import { AlertDialog, Button, ContextMenu, Dialog, Drawer, DropdownMenu, IconButton, Popover, Sheet, Tooltip } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { change, DIALOGS, entries, LONG, mountPage, PLUS, remove, SHEETS, TRASH, why } from './ui-overlays-setup.ts';

type Given = Record<string, unknown>;
type Close = { close: () => void };
const glyph = (d: string) => h('svg', { class: 'fs-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, [h('path', { d })]);
const button = (label: string, own: object = {}) => (props: Given) => h(Button, { ...props, ...own }, () => label);
const done = ({ close }: Close) => h(Button, { onPress: close }, () => 'Done');
const long = (on: boolean | undefined) => (on ? LONG.map((text) => h('div', { key: text }, text)) : []);

const Page = defineComponent({
  setup() {
    const open = ref(false);
    const kept = ref(false);
    const mounted = ref(false);
    const status = ref(true);
    const position = ref('bottom');
    const failed = ref(false);
    const select = (value: string) => change('select', value);

    return () => {
      const items = entries({ status: status.value, setStatus: (on) => (status.value = on), position: position.value, setPosition: (value) => (position.value = value) });
      return h('main', { class: 'ui-basics' }, [
        h('section', { id: 'dialogs' }, [
          h(
            Dialog,
            { title: 'Share this file', description: 'Anyone with the link can read it.', id: 'share', class: 'share', 'onUpdate:open': (next: boolean) => change('share', String(next)) },
            {
              trigger: button('Share', { variant: 'primary' }),
              default: () => h('input', { 'aria-label': 'Link', class: 'fs-field', value: 'https://example.com/file' }),
              footer: ({ close }: Close) => [h(Button, { onPress: close }, () => 'Not now'), h(Button, { variant: 'primary', onPress: close }, () => 'Copy link')],
            },
          ),
          DIALOGS.map(({ name, long: lines, ...props }) =>
            h(Dialog, { key: name, ...props }, {
              trigger: button(name),
              default: () => [h('button', { type: 'button' }, 'First'), h('button', { type: 'button', id: name === 'Focus' ? 'second' : undefined }, 'Second'), ...long(lines)],
              footer: done,
            }),
          ),
          h(Button, { onPress: () => (open.value = true) }, () => 'Controlled'),
          h(Dialog, { title: 'Controlled dialog', open: open.value, 'onUpdate:open': (next: boolean) => void (kept.value || (open.value = next)) }, () => [
            h(Button, { onPress: () => (kept.value = !kept.value) }, () => (kept.value ? 'Let go' : 'Keep open')),
            h(Dialog, { title: 'Second dialog' }, { trigger: button('Open second'), default: () => h(DropdownMenu, { items, onSelect: select }, { trigger: button('Menu inside') }) }),
          ]),
          h(Button, { onPress: () => (mounted.value = true) }, () => 'Mount open'),
          mounted.value ? h(Dialog, { defaultOpen: true, title: 'Open from the start' }) : null,
          h(Button, { id: 'elsewhere' }, () => 'Elsewhere'),
        ]),

        h('section', { id: 'alerts' }, [
          h(AlertDialog, { title: 'Leave this page?', description: 'What you typed is lost.', size: 'sm', onConfirm: () => change('leave', 'yes') }, { trigger: button('Leave page') }),
          h(
            AlertDialog,
            {
              title: 'Delete this file?',
              description: 'It is deleted for everyone.',
              tone: 'danger',
              messages: { confirm: 'Delete', cancel: 'Keep it' },
              onConfirm: () => {
                failed.value = false;
                return remove().catch((error) => {
                  failed.value = true;
                  throw error;
                });
              },
            },
            { trigger: button('Delete file', { tone: 'danger' }), media: () => glyph(TRASH), default: () => (failed.value ? h('div', { role: 'alert' }, 'No connection. Try again.') : null) },
          ),
        ]),

        h('section', { id: 'sheets' }, [
          SHEETS.map(({ name, long: lines, ...props }) =>
            h(Sheet, { key: name, ...props }, { trigger: button(name), default: () => [h('button', { type: 'button' }, 'First'), ...long(lines)], footer: done }),
          ),
        ]),

        h('section', { id: 'popovers' }, [
          h(
            Popover,
            { title: 'Rename', description: 'Everyone sees the new name.', arrow: true, closeButton: true, 'onUpdate:open': (next: boolean) => change('rename-view', String(next)) },
            {
              trigger: button('Rename view'),
              default: ({ close }: Close) => [h('input', { 'aria-label': 'View name', class: 'fs-field', value: 'Board' }), h(Button, { onPress: close }, () => 'Save')],
            },
          ),
          h(Popover, { 'aria-label': 'As wide as the trigger', width: 'trigger', side: 'top', align: 'start', modal: true }, { trigger: button('A trigger that is rather wide'), default: () => h('button', { type: 'button' }, 'Inside') }),
          h(Popover, { 'aria-label': 'At the field below', anchor: '#anchor', side: 'end', sideOffset: 12, arrow: true }, { trigger: button('At the field'), default: () => h('button', { type: 'button' }, 'Inside') }),
          h('span', { id: 'anchor' }, 'Anchor'),
        ]),

        h('section', { id: 'reasons' }, [
          h(Dialog, { title: 'Reasons', 'onUpdate:open': why }, { trigger: button('Why dialog'), default: ({ close }: Close) => h(Button, { onPress: close }, () => 'By code') }),
          h(Sheet, { title: 'Reasons', 'onUpdate:open': why }, { trigger: button('Why sheet') }),
          h(Drawer, { title: 'Reasons', 'onUpdate:open': why }, { trigger: button('Why drawer') }),
          h(AlertDialog, { title: 'Reasons', description: 'Nothing happens.', 'onUpdate:open': why }, { trigger: button('Why question') }),
          h(Popover, { title: 'Reasons', 'onUpdate:open': why }, { trigger: button('Why popover'), default: () => h('button', { type: 'button' }, 'Inside') }),
        ]),

        h('section', { id: 'tooltips' }, [
          h(Tooltip, { text: 'Add a row', purpose: 'name' }, { trigger: (props: Given) => h(Button, { ...props, 'data-icon': '' }, () => glyph(PLUS)) }),
          h(Tooltip, { text: 'Saves every change', shortcut: 'mod+s', arrow: true, side: 'bottom', delay: 100, closeDelay: 100 }, { trigger: button('Save') }),
          h(Tooltip, { text: 'Give it a title first', side: 'end', align: 'center' }, { trigger: button('Publish', { 'aria-disabled': 'true', onPress: () => change('publish', 'pressed') }) }),
          h(Dialog, { title: 'Opened from a button with a tooltip' }, {
            trigger: (props: Given) => h(Tooltip, { ...props, text: 'Opens a dialog' }, { trigger: button('Both') }),
            default: () => h(Tooltip, { text: 'Inside the dialog' }, { trigger: button('First in the dialog') }),
          }),
        ]),

        h('section', { id: 'menus' }, [
          h(DropdownMenu, { items, onSelect: select }, { trigger: button('Actions') }),
          h(DropdownMenu, { items, onSelect: select, side: 'end', align: 'start' }, {
            trigger: (props: Given) => h(Tooltip, { ...props, text: 'More actions', purpose: 'name' }, { trigger: (own: Given) => h(IconButton, { ...own, label: 'More' }, () => glyph(PLUS)) }),
          }),
          h(DropdownMenu, { items: [{ label: 'Ada' }, { label: 'Grace' }], onSelect: select }, { trigger: button('Own rows'), item: ({ item }: { item: { label: string } }) => h('strong', `${item.label} Example`) }),
          h(DropdownMenu, { items }, { trigger: (props: Given) => h(Button, { ...props, loading: true, onClick: [props['onClick'] as () => void, () => change('busy', 'pressed')] }, () => 'Busy') }),
          h(DropdownMenu, { items }, { trigger: (props: Given) => h(Button, { ...props, 'aria-disabled': 'true', onClick: [props['onClick'] as () => void, () => change('closed', 'pressed')] }, () => 'Closed') }),
          h(DropdownMenu, { items, disabled: true }, { trigger: button('Off') }),
          h(ContextMenu, { items, onSelect: select }, { trigger: (props: Given) => h('div', { ...props, tabindex: 0, class: 'fs-card', id: 'area' }, 'Right click here') }),
        ]),
      ]);
    };
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
