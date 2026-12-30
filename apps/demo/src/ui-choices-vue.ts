/** UI kit choices, Vue: the sections of ui-choices-react.tsx. */
import { Accordion, AccordionItem, Avatar, AvatarGroup, Button, Checkbox, CheckboxGroup, Collapsible, RadioGroup, Switch, TabNav, TabPanel, Tabs, Toggle, ToggleGroup, type TabItem } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref, type Ref } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { ALIGN, COUNT_WORDS, DAYS, MANY_TABS, MOON, PAGES, PEOPLE, QUESTIONS, SPEEDS, SUN, TABS, VIEWS, WORDS } from './ui-choices-setup.ts';

const icon = (d: string) => h('svg', { class: 'fs-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d }));
const panels = (items: readonly TabItem[], word: string) => () => items.map((one) => h(TabPanel, { key: one.value, value: one.value }, () => `${one.label} ${word}`));
const questions = (prefix: string) => () => QUESTIONS.map(({ text, ...one }) => h(AccordionItem, { key: one.value, ...one, label: prefix + one.label }, () => text));

/** What `v-model` writes out, with the change noted for the tests. */
const model = <T,>(name: string, value: Ref<T>) => ({
  modelValue: value.value,
  'onUpdate:modelValue': (next: T) => {
    change(name, Array.isArray(next) ? next.join('+') : String(next));
    value.value = next;
  },
});

const Page = defineComponent({
  setup() {
    const news = ref(false);
    const mixed = ref(true);
    const days = ref<readonly string[]>(['mon']);
    const speed = ref<string | null>(null);
    const dark = ref(false);
    const saving = ref(false);
    const starred = ref(false);
    const view = ref<readonly string[]>(['week']);
    const tab = ref<string | null>('inbox');
    const page = ref<string | null>('home');
    const open = ref<readonly string[]>(['ship']);
    const shown = ref(false);

    return () =>
      h('main', { class: 'ui-choices' }, [
        h('section', { id: 'checkbox' }, [
          h('h2', 'Checkbox'),
          h(Checkbox, { label: 'Newsletter', description: 'Once a month', ...model('news', news) }),
          h(Checkbox, { label: 'Some files', indeterminate: mixed.value, defaultChecked: false, 'onUpdate:modelValue': (next: boolean) => (change('files', String(next)), (mixed.value = false)) }),
          h(Checkbox, { label: 'Managed by your team', defaultChecked: true, readOnly: true }),
          h(Checkbox, { label: 'Always on', defaultChecked: true, disabled: true }),
          h(Checkbox, { label: 'Small', size: 'sm', defaultChecked: true }),
          h(Checkbox, { label: 'Wrong', 'aria-invalid': 'true' }),
          h(Checkbox, null, () => ['I accept the ', h('a', { href: '#terms' }, 'terms')]),
          h(Checkbox, { 'aria-label': 'No text beside it', id: 'bare', class: 'bare' }),
          h(Checkbox, { variant: 'card', label: 'Card', description: 'The whole box presses it', defaultChecked: true }),
        ]),
        h('section', { id: 'checkbox-group' }, [
          h('h2', 'CheckboxGroup'),
          h(CheckboxGroup, { label: 'Working days', description: 'Choose any', items: DAYS, selectAll: true, ...model('days', days) }),
          h(CheckboxGroup, { label: 'Days off', items: DAYS, disabled: true, defaultValue: ['tue'] }),
          h(CheckboxGroup, { label: 'French days', items: DAYS.slice(0, 2), selectAll: true, messages: WORDS, size: 'sm', readOnly: true, defaultValue: ['tue'] }),
        ]),
        h('section', { id: 'radio' }, [
          h('h2', 'RadioGroup'),
          h(RadioGroup, { label: 'Shipping speed', items: SPEEDS, ...model('speed', speed) }),
          h(RadioGroup, { label: 'Across', items: DAYS, orientation: 'horizontal', defaultValue: 'tue', size: 'sm' }),
          h(RadioGroup, { label: 'Read only', items: DAYS, orientation: 'horizontal', defaultValue: 'mon', readOnly: true }),
          h(RadioGroup, { label: 'All off', items: DAYS, orientation: 'horizontal', defaultValue: 'mon', disabled: true }),
          h(RadioGroup, { 'aria-label': 'Speed cards', variant: 'card', items: SPEEDS, defaultValue: 'express', class: 'ui-wide' }),
        ]),
        h('section', { id: 'switch' }, [
          h('h2', 'Switch'),
          h(Switch, { label: 'Dark mode', description: 'With icons of its own', icons: { on: MOON, off: SUN }, ...model('dark', dark) }),
          h(Switch, { label: 'Marks', icons: true, defaultChecked: true }),
          h(Switch, { label: 'Backups', loading: saving.value, defaultChecked: false, 'onUpdate:modelValue': () => (saving.value = true) }),
          h(Switch, { label: 'Locked on', defaultChecked: true, readOnly: true }),
          h(Switch, { label: 'Off for you', disabled: true }),
          h(Switch, { label: 'Small switch', size: 'sm', defaultChecked: true }),
          h(Switch, { 'aria-label': 'Bare switch' }),
          h(Switch, { variant: 'card', label: 'Card switch', description: 'The whole box presses it', icons: true }),
        ]),
        h('form', { id: 'form', onSubmit: (event: Event) => (event.preventDefault(), change('form', new URLSearchParams(new FormData(event.currentTarget as HTMLFormElement) as never).toString())) }, [
          h('h2', 'In a form'),
          h(Checkbox, { label: 'Terms', name: 'terms', required: true }),
          h(CheckboxGroup, { label: 'Form days', name: 'days', items: DAYS, defaultValue: ['mon'] }),
          h(RadioGroup, { label: 'Form speed', name: 'speed', items: SPEEDS }),
          h(Switch, { label: 'Updates', name: 'updates', value: 'yes', defaultChecked: true }),
          h(Button, { type: 'submit' }, () => 'Send'),
          h(Button, { type: 'reset' }, () => 'Reset'),
        ]),
        h('section', { id: 'toggle' }, [
          h('h2', 'Toggle'),
          h(Toggle, { label: 'Star', ...model('star', starred) }, () => icon(SUN)),
          h(Toggle, { variant: 'outline', size: 'sm', defaultPressed: true }, () => 'Bold'),
          h(Toggle, { size: 'lg', disabled: true }, () => 'Off'),
          h(ToggleGroup, { label: 'View', items: VIEWS, emptiable: false, variant: 'segmented', ...model('view', view) }),
          h(ToggleGroup, { label: 'Alignment', items: ALIGN, iconOnly: true, defaultValue: ['start'] }),
          h(ToggleGroup, { label: 'Several', items: ALIGN, multiple: true, spacing: 2, size: 'sm' }),
          h(ToggleGroup, { label: 'Ghosts', items: VIEWS, variant: 'ghost', spacing: 1, loop: false }),
          h(ToggleGroup, { label: 'Down', items: VIEWS, orientation: 'vertical' }),
          h(ToggleGroup, { label: 'All off', items: VIEWS, disabled: true, size: 'lg' }),
        ]),
        h('section', { id: 'tabs' }, [
          h('h2', 'Tabs'),
          h(Tabs, { label: 'Mail', items: TABS, keepMounted: true, ...model('tab', tab) }, () => [
            h(TabPanel, { value: 'inbox' }, () => h('input', { 'aria-label': 'Reply', placeholder: 'Stays when you leave' })),
            h(TabPanel, { value: 'drafts' }, () => 'No drafts.'),
            h(TabPanel, { value: 'sent' }, () => 'Sent mail.'),
          ]),
          h(Tabs, { label: 'Manual', items: TABS, activation: 'manual', variant: 'underline', loop: false }, panels(TABS, 'panel')),
          h(Tabs, { label: 'Side', items: TABS, orientation: 'vertical', variant: 'underline', size: 'sm', defaultValue: 'drafts' }, panels(TABS, 'beside')),
          h('div', { class: 'ui-narrow' }, h(Tabs, { label: 'Weeks', items: MANY_TABS, variant: 'pill', defaultValue: 'w9' }, panels(MANY_TABS, 'plan'))),
          h(TabNav, { label: 'Pages', items: PAGES, value: page.value, variant: 'underline', onNavigate: (next: string, event: MouseEvent) => (event.preventDefault(), change('page', next), (page.value = next)) }),
        ]),
        h('section', { id: 'accordion' }, [
          h('h2', 'Accordion'),
          h(Accordion, { class: 'ui-wide', ...model('open', open) }, questions('')),
          h(Accordion, { multiple: true, variant: 'box', headingLevel: 4, icon: 'plus', iconPosition: 'start', defaultValue: ['ship', 'return'], hiddenUntilFound: true }, questions('Box: ')),
          h(Accordion, { variant: 'card', collapsible: false, keepMounted: true, defaultValue: ['ship'] }, questions('Card: ')),
        ]),
        h('section', { id: 'collapsible' }, [
          h('h2', 'Collapsible'),
          h(Collapsible, { label: 'Details', open: shown.value, 'onUpdate:open': (next: boolean) => (change('details', String(next)), (shown.value = next)) }, () => 'Two linen shirts.'),
          h(Collapsible, { label: 'Starts open', defaultOpen: true, icon: 'plus', keepMounted: true }, () => h('input', { 'aria-label': 'Note' })),
          h(Collapsible, { label: 'Cannot open', disabled: true, iconPosition: 'start' }, () => 'Never seen.'),
        ]),
        h('section', { id: 'avatar' }, [
          h('h2', 'Avatar'),
          h('div', PEOPLE.map((one) => h(Avatar, { key: one.name, ...one }))),
          h('div', [
            ...(['xs', 'sm', 'md', 'lg'] as const).map((size) => h(Avatar, { key: size, name: `Size ${size}`, size, status: 'online' })),
            h(Avatar, { name: 'Beside its name', decorative: true, initials: 'BN' }),
            h(Avatar, { name: 'Sunny', delay: 100 }, () => icon(SUN)),
          ]),
          h(AvatarGroup, { label: 'Team', items: PEOPLE, max: 3 }),
          h(AvatarGroup, { label: 'French team', items: PEOPLE, max: 2, total: 40, size: 'lg', messages: COUNT_WORDS }),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
