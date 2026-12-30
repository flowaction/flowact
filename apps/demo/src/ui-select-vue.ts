/** Select and Combobox, Vue: the rows of ui-select-setup.ts, then a form, a server search and a list that grows. */
import { Button, Combobox, Dialog, type SelectItem, type ListStatus, Select } from '@flowact/ui-vue';
import { type Component, createApp, defineComponent, h, ref, shallowRef } from 'vue';
import { mountPage } from './ui-basics-setup.ts';
import { type Case, citySearch, COMBOBOXES, COUNTRIES, LONG, note, PEOPLE, PLAIN, saveTag, SELECTS, submitted } from './ui-select-setup.ts';

const row = (one: Case<object>, of: Component) =>
  defineComponent(() => {
    const held = shallowRef<unknown>(one.held);
    const change = (value: unknown) => {
      note(one.name, value);
      if (!one.frozen) held.value = value;
    };
    return () => h('div', { class: 'ui-cell' }, [h('small', one.name), h(of, { ...one.props, 'aria-label': one.name, ...(one.held !== undefined && { modelValue: held.value }), 'onUpdate:modelValue': change })]);
  });
const selects = SELECTS.map((one) => row(one, Select));
const comboboxes = COMBOBOXES.map((one) => row(one, Combobox));

const City = defineComponent(() => {
  const items = shallowRef<readonly SelectItem[]>([]);
  const status = ref<ListStatus>('idle');
  const value = ref<string | null>(null);
  const search = citySearch((found, state) => ((items.value = found), (status.value = state)));
  return () => h(Combobox, { 'aria-label': 'City', items: items.value, status: status.value, filter: false, modelValue: value.value, clearable: true, onSearch: (text: string) => (note('search', text), search(text)), 'onUpdate:modelValue': (next: string | null) => (note('City', next), (value.value = next)) });
});

const Tags = defineComponent(() => {
  const items = shallowRef(PLAIN);
  const value = shallowRef<string[]>([]);
  const create = async (text: string) => {
    const item = await saveTag(text);
    items.value = [...items.value, item];
    value.value = [...value.value, item.value];
  };
  return () => h(Combobox, { 'aria-label': 'Tags', multiple: true, items: items.value, modelValue: value.value, 'onUpdate:modelValue': (next: string[]) => (note('Tags', next), (value.value = next)), onCreate: create });
});

const app = createApp({
  render: () =>
    h('main', { class: 'ui-basics' }, [
      h('section', { id: 'selects' }, selects.map((one) => h(one))),
      h('section', { id: 'comboboxes' }, comboboxes.map((one) => h(one))),
      h('section', { id: 'server' }, [
        h(City),
        h(Tags),
        h(Dialog, { title: 'Assign' }, {
          trigger: (props: object) => h(Button, props, () => 'Open dialog'),
          default: () => h(Combobox, { 'aria-label': 'Dialog search', items: LONG, 'onUpdate:modelValue': (next: unknown) => note('Dialog search', next) }),
        }),
      ]),
      h('form', { id: 'form', class: 'ui-basics', onSubmit: submitted }, [
        h('label', { for: 'form-status' }, 'Form status'),
        h(Select, { id: 'form-status', class: 'form-status', 'data-kind': 'status', name: 'status', items: PLAIN, required: true, clearable: true, autoComplete: 'off' }),
        h('label', { for: 'form-country' }, 'Form country'),
        h(Combobox, { id: 'form-country', name: 'country', items: COUNTRIES, defaultValue: 'kr', required: true, clearable: true }),
        h(Select, { 'aria-label': 'Form labels', name: 'labels', multiple: true, items: PLAIN, defaultValue: ['todo', 'done'] }),
        h(Combobox, { 'aria-label': 'Form people', name: 'people', multiple: true, items: PEOPLE, defaultValue: ['ines'] }),
        h(Button, { type: 'submit' }, () => 'Send'),
        h(Button, { type: 'reset' }, () => 'Reset'),
      ]),
      h(Select, { 'aria-label': 'Outside', name: 'outside', form: 'form', items: PLAIN, defaultValue: 'done' }),
    ]),
});
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
