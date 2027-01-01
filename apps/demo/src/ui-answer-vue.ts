/** A Markdown answer that comes in bit by bit, Vue. */
import { Bubble, Button, Message, MessageContent, MessageScroller } from '@flowact/ui-vue';
import { createApp, defineComponent, h, shallowRef } from 'vue';
// @ts-expect-error tsc does not read .vue files.
import Answer from './outside/Answer.vue';
import { createTalk, type Line } from './ui-answer-setup.ts';
import { mountPage } from './ui-basics-setup.ts';

const Page = defineComponent(() => {
  const lines = shallowRef<readonly Line[]>([]);
  const ask = createTalk((next) => (lines.value = next));
  return () =>
    h('main', { class: 'ui-answer' }, [
      h('div', { class: 'talk' }, h(MessageScroller, () =>
        lines.value.map((line) =>
          h(Message, { key: line.id, side: line.mine ? 'end' : 'start', turn: line.mine, busy: !line.done }, () =>
            h(MessageContent, () => (line.mine ? h(Bubble, () => line.text) : h(Answer, { text: line.text, done: line.done }))))))),
      h(Button, { variant: 'primary', onPress: () => void ask() }, () => 'Ask'),
    ]);
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
