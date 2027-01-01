/** A table that changes by words, Vue. */
import type { Grid as GridEngine } from '@flowact/grid';
import { Bubble, Button, Message, MessageActions, MessageContent, MessageFooter, MessageScroller, MessageStatus, PromptInput } from '@flowact/ui-vue';
import { Grid } from '@flowact/vue';
import { createApp, defineComponent, h, shallowRef, useTemplateRef } from 'vue';
import { createViewTalk, type Line } from './outside/view-talk.ts';
import { mountPage } from './ui-basics-setup.ts';
import { askModel, handOver, options, store, type Order } from './ui-words-setup.ts';

const Page = defineComponent(() => {
  const grid = useTemplateRef<{ engine: GridEngine<Order> }>('grid');
  const now = shallowRef<{ lines: readonly Line[]; busy: boolean }>({ lines: [], busy: false });
  const talk = createViewTalk(handOver(() => grid.value!.engine), options, askModel, (lines, busy) => (now.value = { lines, busy }));
  return () =>
    h('main', { class: 'ui-words' }, [
      h('div', { class: 'grid' }, h(Grid as never, { ref: 'grid', ...options, source: store, label: 'Orders', headerFilters: true, onColumnStateChange: talk.changed })),
      h('div', { class: 'talk' }, [
        h(MessageScroller, () =>
          now.value.lines.map((line) =>
            h(Message, { key: line.id, side: line.mine ? 'end' : 'start', turn: line.mine, busy: !line.done }, () =>
              h(MessageContent, () => [
                h(Bubble, () => (line.said.length > 1 ? h('ul', line.said.map((one) => h('li', { key: one }, one))) : line.said[0])),
                line.refused.length ? h(Bubble, { variant: 'outline' }, () => `Left out: ${line.refused.join('. ')}.`) : null,
                line.undone === undefined
                  ? null
                  : h(MessageFooter, () => [
                      h(MessageStatus, { live: 'polite' }, () => (line.undone ? 'Undone' : '')),
                      h(MessageActions, () => h(Button, { size: 'xs', onPress: talk.turn }, () => (line.undone ? 'Apply again' : 'Undo'))),
                    ]),
              ])))),
        h(PromptInput, { label: 'What to show', placeholder: 'Late orders of last month by region', busy: now.value.busy, onStop: talk.stop, onSubmit: ({ text }) => void talk.ask(text) }),
      ]),
    ]);
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
