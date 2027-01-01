/** UI kit guide, Vue: the sections of ui-guide-react.tsx. */
import { Button, Checkbox, Collapsible, Field, FloatingPanel, Form, Input, NumberInput, Select, TableOfContents, Tour, useClipboard, useElementSize, useForm, useOpen, useShortcut, type FormValues } from '@flowact/ui-vue';
import { createApp, defineComponent, h, ref } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { CHAPTERS, LINES, ORDER, PLACE, placed, saved, SIZES, STEPS } from './ui-guide-setup.ts';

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
            h(Field, { label: 'Count', name: `lines.${at}.count` }, () => h(NumberInput, { defaultValue: row.value.count })),
            h(Button, { onPress: () => form.move('lines', at, at - 1), disabled: at === 0 }, () => 'Up'),
            h(Button, { onPress: () => form.remove('lines', at) }, () => 'Remove'),
          ]),
        ),
        h(Button, { onPress: () => form.add('lines', { title: '', size: 's', count: null }) }, () => 'Add a line'),
        h('output', { 'data-of': 'dirty' }, form.dirty ? 'Not saved' : 'Saved'),
        h('output', { 'data-of': 'changed' }, form.changed.join(' ')),
        h('output', { 'data-of': 'visited' }, form.visited.join(' ')),
        h(Button, { type: 'submit', variant: 'primary' }, () => 'Save'),
        h(Button, { type: 'reset' }, () => 'Reset'),
      ]);
  },
});

const Guide = defineComponent({
  setup() {
    const open = ref(false);
    return () => [
      h(Button, { id: 'new-order', onPress: () => (open.value = true) }, () => 'Show me around'),
      h(Tour, { steps: STEPS, open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), 'onUpdate:step': (step: number) => change('step', String(step)), onFinish: () => change('tour', 'finished') }),
    ];
  },
});

const Helpers = defineComponent({
  setup() {
    const more = useOpen();
    const clipboard = useClipboard({ messages: { copied: 'Order number copied' } });
    const box = useElementSize();
    const wide = useOpen();
    useShortcut('n', more.toggle);
    useShortcut(() => more.open && 'mod+j', more.hide);
    return () => [
      h(Collapsible, { label: 'More', open: more.open, 'onUpdate:open': more.setOpen }, () => 'Everything else'),
      h(Input, { 'aria-label': 'Remark' }),
      h(Button, { onPress: () => clipboard.copy('A-1042') }, () => 'Copy the number'),
      h('output', { 'data-of': 'copied' }, clipboard.state),
      h(Button, { onPress: wide.toggle }, () => 'Wider'),
      h('div', { ref: box.ref as never, style: { width: wide.open ? '320px' : '200px', height: '20px' } }),
      h('output', { 'data-of': 'size' }, box.size ? `${box.size.width} by ${box.size.height}` : 'no size'),
    ];
  },
});

const Page = defineComponent({
  setup: () => () =>
    h('main', { class: 'ui-inputs' }, [
      h('section', { id: 'form' }, [h('h2', 'Form state'), h(Order)]),
      h('section', { id: 'tour' }, [h('h2', 'Tour'), h(Guide)]),
      h('section', { id: 'panel' }, [
        h('h2', 'Floating panel'),
        h(FloatingPanel, { title: 'Notes', defaultPlace: PLACE, onPlaceChangeEnd: placed }, { trigger: (props: object) => h(Button, props, () => 'Notes'), default: () => h(Input, { 'aria-label': 'Note' }) }),
      ]),
      h('section', { id: 'helpers' }, [h('h2', 'Helpers'), h(Helpers)]),
      h('section', { id: 'contents' }, [
        h('h2', 'Table of contents'),
        h(TableOfContents, { target: '#article', onNavigate: (id: string) => change('went', id) }),
        h('div', { id: 'article' }, CHAPTERS.map((one) => h('div', { style: { minHeight: '700px' } }, [h('h2', { id: one.id }, one.title), ...(one.parts ?? []).map((part) => h('h3', part))]))),
        h('p', { id: 'far' }, 'The end'),
      ]),
    ]),
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
