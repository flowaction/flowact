/** UI kit entry, Vue: the sections of ui-entry-react.tsx. */
import { Banner, BannerActions, Button, Dialog, Field, Form, Input, Link, MaskedInput, Mention, SortableList, TreeSelect, type FormValues, type SelectItem, type SortableItem } from '@flowact/ui-vue';
import { createApp, defineComponent, h, shallowRef } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { FAR, findPeople, FIXED, loadFar, MENTION_WORDS, order, PEOPLE, PLACES, ROOMS, TEAM, type Room } from './ui-entry-setup.ts';
import { sent } from './ui-inputs-setup.ts';

const Page = defineComponent({
  setup() {
    const phone = shallowRef('0212345678');
    const note = shallowRef('');
    const found = shallowRef<readonly SelectItem[]>([]);
    const busy = shallowRef(false);
    const rooms = shallowRef(ROOMS);
    const place = shallowRef<readonly string[]>(['lyon']);
    const far = shallowRef(FAR);
    const places = shallowRef<readonly string[]>([]);
    const search = (query: string) => (change('search', query), (busy.value = true), findPeople(query, (next) => ((found.value = next), (busy.value = false))));
    return () =>
      h('main', { class: 'ui-inputs' }, [
        h('section', { id: 'banner' }, [
          h('h2', 'Banner'),
          h(Banner, null, () => ['The office is closed on Friday. ', h(Link, { href: '#hours' }, () => 'Opening hours')]),
          h(Banner, { tone: 'primary', live: 'polite' }, () => ['Version 2 is out.', h(BannerActions, null, () => [h(Button, { size: 'xs', variant: 'outline' }, () => 'Update'), h(Button, { size: 'xs', variant: 'ghost' }, () => 'Later')])]),
          ...(['success', 'warning', 'danger', 'info'] as const).map((tone) => h(Banner, { tone }, () => `A ${tone} banner`)),
        ]),
        h('section', { id: 'mask' }, [
          h('h2', 'MaskedInput'),
          h(MaskedInput, { 'aria-label': 'Phone', mask: '00-0000-0000', modelValue: phone.value, 'onUpdate:modelValue': (next: string) => (change('phone', next), (phone.value = next)) }),
          h(MaskedInput, { 'aria-label': 'Plate', mask: 'aa-000', placeholder: 'AB-123', size: 'sm', 'onUpdate:modelValue': (next: string) => change('plate', next) }),
          h(MaskedInput, { 'aria-label': 'Fixed mask', mask: '(000) 000', defaultValue: '555123', readOnly: true }),
        ]),
        h('section', { id: 'mention' }, [
          h('h2', 'Mention'),
          h(Mention, { 'aria-label': 'Note', items: PEOPLE, modelValue: note.value, 'onUpdate:modelValue': (next: string) => (change('note', next), (note.value = next)), onMention: (item: SelectItem) => change('mention', item.value), autoResize: true }),
          h(Mention, { 'aria-label': 'Team', items: TEAM, modelValue: note.value, 'onUpdate:modelValue': (next: string) => (change('note', next), (note.value = next)), onMention: (item: SelectItem) => change('mention', item.value) }),
          h(Mention, { 'aria-label': 'Searched', items: found.value, loading: busy.value, onSearch: search }),
          h(Mention, { 'aria-label': 'Hash', items: PEOPLE, trigger: '#', messages: MENTION_WORDS }),
          h(Mention, { 'aria-label': 'Mention off', items: PEOPLE, disabled: true, defaultValue: '@' }),
          h(Dialog, { title: 'Write' }, { trigger: (props: object) => h(Button, props, () => 'Open the dialog'), default: () => h(Mention, { 'aria-label': 'In a dialog', items: PEOPLE }) }),
        ]),
        h('section', { id: 'sort' }, [
          h('h2', 'SortableList'),
          h(SortableList, { label: 'Rooms', items: rooms.value, 'onUpdate:items': (next: Room[]) => (change('rooms', order(next)), (rooms.value = next)) }, { default: ({ item }: { item: Room }) => [`${item.label} `, h('small', `${item.size} m²`)] }),
          h(SortableList, { label: 'Fixed first', items: FIXED, 'onUpdate:items': (next: SortableItem[]) => change('fixed', order(next)) }),
          h(SortableList, { label: 'Order off', items: FIXED, disabled: true }),
        ]),
        h('section', { id: 'tree' }, [
          h('h2', 'TreeSelect'),
          h(TreeSelect, { 'aria-label': 'Place', items: PLACES, modelValue: place.value, 'onUpdate:modelValue': (next: string[]) => (change('place', next.join('+')), (place.value = next)), clearable: true }),
          h(TreeSelect, { 'aria-label': 'Places', items: PLACES, multiple: true, modelValue: places.value, 'onUpdate:modelValue': (next: string[]) => (change('places', next.join('+')), (places.value = next)), placeholder: 'Anywhere' }),
          h(TreeSelect, { 'aria-label': 'Find a place', items: PLACES, searchable: true, 'onUpdate:modelValue': (next: string[]) => change('found', next.join('+')) }),
          h(TreeSelect, { 'aria-label': 'Find places', items: PLACES, searchable: true, multiple: true, checkStrategy: 'trunk', defaultValue: ['moon'], 'onUpdate:modelValue': (next: string[]) => change('founds', next.join('+')) }),
          h(TreeSelect, { 'aria-label': 'Find far', items: far.value, loadChildren: loadFar((next) => (far.value = next)), searchable: true, multiple: true, 'onUpdate:modelValue': (next: string[]) => change('far', next.join('+')) }),
          h(TreeSelect, { 'aria-label': 'Leaf only', items: PLACES, leavesOnly: true, 'onUpdate:modelValue': (next: string[]) => change('leaf', next.join('+')), size: 'sm' }),
          h(TreeSelect, { 'aria-label': 'Unknown', items: PLACES, defaultValue: ['mars'], labelFor: (value: string) => (value === 'mars' ? 'Mars' : undefined), readOnly: true }),
          h(TreeSelect, { 'aria-label': 'Tree off', items: PLACES, defaultValue: ['moon'], disabled: true }),
        ]),
        h('section', { id: 'form' }, [
          h(Form, { onSubmit: (values, details) => sent(values as FormValues, details), 'aria-label': 'Everything' }, () => [
            h(Field, { label: 'Date', name: 'date', required: true }, () => h(MaskedInput, { mask: '0000-00-00' })),
            h(Field, { label: 'Message', name: 'message' }, () => h(Mention, { items: PEOPLE, defaultValue: 'hello' })),
            h(Field, { label: 'Where', name: 'where', required: true }, () => h(TreeSelect, { items: PLACES, multiple: true })),
            h(Field, { label: 'Home', name: 'home' }, () => h(TreeSelect, { items: PLACES, defaultValue: ['moon'] })),
            h(Field, { label: 'Off in a field', name: 'off', disabled: true }, () => h(TreeSelect, { items: PLACES, defaultValue: ['moon'] })),
            h(Field, { label: 'Last', name: 'last' }, () => h(Input)),
            h(Button, { type: 'submit', variant: 'primary' }, () => 'Send'),
            h(Button, { type: 'reset' }, () => 'Reset'),
          ]),
        ]),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
