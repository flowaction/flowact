/** UI kit guide, Vue: the sections of ui-guide-react.tsx. */
import { Button, Checkbox, Field, Form, Input, Select, useForm, type FormValues } from '@flowact/ui-vue';
import { createApp, defineComponent, h } from 'vue';
import { mountPage } from './ui-basics-setup.ts';
import { LINES, ORDER, saved, SIZES } from './ui-guide-setup.ts';

const Order = defineComponent({
  setup() {
    const form = useForm({ rows: { lines: LINES } });
    return () =>
      h(Form, { form, schema: ORDER, 'aria-label': 'Order', onSubmit: (values: unknown) => (saved(values as FormValues), form.keep()) }, () => [
        h(Field, { label: 'Customer', name: 'customer' }, () => h(Input, { defaultValue: 'Ana' })),
        h(Checkbox, { name: 'rush', label: 'Rush' }),
        ...form.rows.lines.map((row, at) =>
          h('fieldset', { key: row.key, 'aria-label': `Line ${at + 1}` }, [
            h(Field, { label: 'Title', name: `lines.${at}.title` }, () => h(Input, { defaultValue: row.value.title })),
            h(Field, { label: 'Size', name: `lines.${at}.size` }, () => h(Select, { items: SIZES, defaultValue: row.value.size })),
            h(Button, { onPress: () => form.move('lines', at, at - 1), disabled: at === 0 }, () => 'Up'),
            h(Button, { onPress: () => form.remove('lines', at) }, () => 'Remove'),
          ]),
        ),
        h(Button, { onPress: () => form.add('lines', { title: '', size: 's' }) }, () => 'Add a line'),
        h('output', { 'data-of': 'dirty' }, form.dirty ? 'Not saved' : 'Saved'),
        h('output', { 'data-of': 'changed' }, form.changed.join(' ')),
        h('output', { 'data-of': 'visited' }, form.visited.join(' ')),
        h(Button, { type: 'submit', variant: 'primary' }, () => 'Save'),
        h(Button, { type: 'reset' }, () => 'Reset'),
      ]);
  },
});

const Page = defineComponent({
  setup: () => () => h('main', { class: 'ui-inputs' }, [h('section', { id: 'form' }, [h('h2', 'Form state'), h(Order)])]),
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
