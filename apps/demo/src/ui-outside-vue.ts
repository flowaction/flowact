/** Controls of other libraries in a Field and in a Grid cell, Vue. */
import { Grid } from '@flowact/vue';
import { Button, Field, Form } from '@flowact/ui-vue';
import { createApp, defineComponent, h, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';
import { connectBox } from './outside/plain-box.ts';
import { ownsKey } from './outside/rich-text.ts';
// @ts-expect-error tsc does not read .vue files.
import RichText from './outside/RichText.vue';
import { mountPage } from './ui-basics-setup.ts';
import { columns, sent, store, STORED } from './ui-outside-setup.ts';

const Box = defineComponent(() => {
  const el = useTemplateRef<HTMLElement>('el');
  let stop: (() => void) | undefined;
  onMounted(() => (stop = connectBox(el.value!)));
  onBeforeUnmount(() => stop?.());
  return () => h('div', { ref: 'el', class: 'fs-field fs-input fs-textarea', role: 'textbox', 'aria-multiline': 'true', tabindex: 0, contenteditable: 'true' });
});
const editors = { richText: { component: RichText, ownsKey } };

const Page = defineComponent(() => {
  const off = ref(false);
  const shown = ref(true);
  return () =>
    h('main', { class: 'ui-outside' }, [
      h('section', { id: 'plain' }, [
        h('h2', 'A plain editing box'),
        h(Form as never, { onSubmit: sent, 'aria-label': 'Plain' }, () => [
          h(Field, { label: 'Reason', name: 'reason', description: 'Seen by the team.', required: true, disabled: off.value }, () => h(Box)),
          shown.value ? h(Field, { label: 'Remark', name: 'remark', error: 'Too short.' }, () => h(Box)) : null,
          h(Button, { type: 'submit', variant: 'primary' }, () => 'Send'),
          h(Button, { type: 'reset' }, () => 'Reset'),
          h(Button, { onPress: () => (off.value = !off.value) }, () => 'Turn off'),
          h(Button, { onPress: () => (shown.value = !shown.value) }, () => 'Hide the remark'),
        ]),
      ]),
      h('section', { id: 'editor' }, [
        h('h2', 'A rich text editor'),
        h(Form as never, { onSubmit: sent, 'aria-label': 'Editor' }, () => [
          h(Field, { label: 'Description', name: 'description', description: 'What has to be done, and why.', required: true, disabled: off.value }, () => h(RichText)),
          h(Field, { label: 'Stored notes', name: 'stored' }, () => h(RichText, { value: STORED })),
          h(Button, { type: 'submit', variant: 'primary' }, () => 'Save'),
          h(Button, { type: 'reset' }, () => 'Start over'),
        ]),
      ]),
      h('section', { id: 'cells' }, [h('h2', 'In a Grid'), h('div', { class: 'grid' }, h(Grid as never, { source: store, columns, label: 'Tasks', editors, rowHeight: 36 }))]),
    ]);
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
