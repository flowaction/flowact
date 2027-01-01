/** UI kit chat, Vue: the sections of ui-chat-react.tsx. */
import { Attachment, AttachmentGroup, Avatar, Bubble, BubbleGroup, BubbleReactions, Button, CodeBlock, CopyButton, Marker, Message, MessageActions, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader, MessageName, MessageScroller, MessageStatus, MessageTime, PromptInput, Questionnaire, Shimmer, Trace, TraceStep, TypingIndicator } from '@flowact/ui-vue';
import type { QuestionnaireAnswers } from '@flowact/ui';
import { createApp, defineComponent, h, ref, shallowRef } from 'vue';
import { change, mountPage } from './ui-basics-setup.ts';
import { answered, CHECK_LIST, choiceOnly, CODE, createShort, createTalk, failed, FILES, fileStatus, FRENCH, LOG, LONG, MARKUP, PICTURE, QUESTIONS, SHORT, SHORT_QUESTIONS, slow, START, stepsWhile, TOKENS, went } from './ui-chat-setup.ts';

const VARIANTS = ['primary', 'secondary', 'muted', 'tinted', 'outline', 'ghost', 'danger'] as const;
const removed = (name: string) => () => change('remove', name);

const Page = defineComponent({
  setup() {
    const talk = shallowRef(START);
    const act = createTalk((next) => (talk.value = next));
    const short = shallowRef(SHORT);
    const one = createShort((next) => (short.value = next));
    const draft = ref('');
    const running = ref(true);
    const held = shallowRef<QuestionnaireAnswers>({});
    return () =>
      h('main', { class: 'ui-chat' }, [
        h('section', { id: 'talk' }, [
          h('h2', 'MessageScroller and PromptInput'),
          h('div', { class: 'ui-talk' }, [
            h(MessageScroller, { onReachStart: () => change('start', '') }, () => [
              h(Marker, () => 'Today'),
              talk.value.lines.map((one) =>
                h(Message, { key: one.id, side: one.mine ? 'end' : 'start', turn: one.status !== undefined, busy: one.busy === true }, () => [
                  one.mine ? null : h(MessageAvatar, () => h(Avatar, { name: 'Ada Lovelace', size: 'sm' })),
                  h(MessageContent, () => [
                    h(MessageHeader, () => [h(MessageName, () => (one.mine ? 'You' : 'Ada')), h(MessageTime, () => one.time)]),
                    one.files?.map((name) => h(Attachment, { key: name, name, size: 'sm' })),
                    one.text ? h(Bubble, { variant: one.mine ? 'primary' : 'secondary' }, () => one.text) : one.busy ? h(TypingIndicator, { label: 'Ada is typing' }) : null,
                    h(MessageFooter, () => [one.status ? h(MessageStatus, () => one.status) : null, h(MessageActions, { reveal: 'hover', 'aria-label': 'Message actions' }, () => h(CopyButton, { value: one.text, size: 'xs' }))]),
                  ]),
                ]),
              ),
            ]),
          ]),
          h(PromptInput, { label: 'Message', placeholder: 'Write a message', attach: true, busy: talk.value.busy, onSubmit: act.send, onStop: act.stop }),
          h('div', { class: 'ui-row' }, [h(Button, { onPress: act.older }, () => 'Load older'), h(Button, { onPress: act.receive }, () => 'Receive one')]),
        ]),
        h('section', { id: 'short' }, [
          h('h2', 'A short conversation, and a slow server'),
          h('div', { class: 'ui-talk is-short' }, [
            h(MessageScroller, { messages: { label: 'Short talk', toEnd: 'To the end' }, onReachStart: () => change('short', '') }, () =>
              h(MessageGroup, () => short.value.map((line) => h(Message, { key: line.id, busy: line.busy === true }, () => h(MessageContent, () => h(Bubble, () => line.text))))),
            ),
          ]),
          h(PromptInput, { label: 'Slow', attach: true, onSubmit: slow }),
          h('div', { class: 'ui-row' }, [
            h(Button, { onPress: one.more }, () => 'Say more'),
            h(Button, { onPress: one.again }, () => 'Say it better'),
            h(Button, { onPress: went }, () => 'It went'),
            h(Button, { onPress: failed }, () => 'It failed'),
          ]),
        ]),
        h('section', { id: 'bubbles' }, [
          h('h2', 'Bubble, Marker and Message'),
          VARIANTS.map((variant) => h(Bubble, { key: variant, variant }, () => variant)),
          h(BubbleGroup, () => [
            h(Bubble, { side: 'end', variant: 'primary' }, () => 'On the other side'),
            h(Bubble, { side: 'end', variant: 'primary' }, () => ['With an answer', h(BubbleReactions, { label: 'Two thumbs up' }, () => '+2')]),
            h(Bubble, () => ['Reactions on top', h(BubbleReactions, { side: 'top', align: 'start' }, () => h('span', '3 likes'))]),
          ]),
          h(Marker, () => '12 March'),
          h(Marker, { tone: 'primary' }, () => '3 unread messages'),
          h(Marker, { variant: 'plain' }, () => 'Ada joined'),
          h(Marker, { variant: 'border' }, () => 'Chapter two'),
          h(Marker, { tone: 'danger', live: 'polite' }, () => 'Connection lost'),
          h(MessageGroup, () =>
            h(Message, { side: 'end' }, () => [
              h(MessageAvatar, { align: 'start' }, () => h(Avatar, { name: 'Alan Turing', size: 'sm' })),
              h(MessageContent, () => [
                h(Bubble, { variant: 'primary' }, () => 'First of two'),
                h(Bubble, { variant: 'primary' }, () => 'Second of two'),
                h(MessageFooter, () => [h(MessageStatus, { tone: 'danger' }, () => 'Not sent'), h(MessageActions, { 'aria-label': 'Message actions' }, () => h(Button, { size: 'xs', variant: 'ghost' }, () => 'Try again'))]),
              ]),
            ]),
          ),
          h(Shimmer, () => 'Thinking it over'),
          h(TypingIndicator),
        ]),
        h('section', { id: 'attachments' }, [
          h('h2', 'Attachment'),
          h(AttachmentGroup, { label: 'Sent files' }, () => [
            h(Attachment, { name: 'report.pdf', detail: 'PDF, 1.2 MB', onOpen: () => change('open', 'report'), onRemove: removed('report') }),
            h(Attachment, { name: 'map.png', src: PICTURE, detail: 'PNG', href: '#map' }),
            h(Attachment, { name: 'notes.txt', state: 'idle', detail: 'Waiting' }),
            h(Attachment, { name: 'orders.csv', state: 'uploading', progress: 40, onRemove: removed('orders') }),
            h(Attachment, { name: 'film.mp4', state: 'uploading' }),
            h(Attachment, { name: 'scan.tiff', state: 'processing' }),
            h(Attachment, { name: 'huge.zip', state: 'error', detail: 'Larger than 20 MB' }, () => h(Button, { size: 'xs', variant: 'ghost' }, () => 'Retry')),
          ]),
          h(AttachmentGroup, { wrap: true }, () => [
            h(Attachment, { name: 'small.txt', size: 'sm', detail: 'Small' }),
            h(Attachment, { name: 'tiny.txt', size: 'xs', onRemove: removed('tiny') }),
            h(Attachment, { name: 'Checklist', icon: CHECK_LIST, state: 'error' }),
          ]),
          h(AttachmentGroup, { wrap: true }, () => [
            h(Attachment, { name: 'map.png', orientation: 'vertical', src: PICTURE, detail: 'PNG', onRemove: removed('map') }),
            h(Attachment, { name: 'letter.doc', orientation: 'vertical', size: 'sm', detail: 'DOC' }),
          ]),
        ]),
        h('section', { id: 'code' }, [
          h('h2', 'CodeBlock and CopyButton'),
          h(CodeBlock, { title: 'total.ts', language: 'TypeScript', code: CODE, tokens: TOKENS, lineNumbers: true, highlight: '3,5' }),
          h(CodeBlock, { code: 'npm install' }),
          h(CodeBlock, { title: 'Change', code: CODE, added: [100], removed: '99', lineNumbers: true, startLine: 98 }),
          h(CodeBlock, { title: 'Query', code: 'select name\nfrom orders\nwhere late', html: MARKUP }, { actions: () => h(Button, { size: 'xs', variant: 'ghost' }, () => 'Run') }),
          h(CodeBlock, { title: 'Wrapped', code: LONG, wrap: true, copy: false }),
          h(CodeBlock, { title: 'Log', size: 'sm', code: LOG, maxRows: 6 }),
          h(CodeBlock, { size: 'sm', tone: 'danger', code: 'Error: no answer after 30 s' }),
          h('div', { class: 'ui-row' }, [
            h(CopyButton, { value: 'copied text', onCopy: (done: boolean) => change('copy', String(done)) }),
            h(CopyButton, { value: () => 'late text', showLabel: true, variant: 'outline', size: 'md' }),
            h(CopyButton, { value: 'x', showLabel: true, disabled: true, messages: { copy: 'Copier' } }),
          ]),
        ]),
        h('section', { id: 'trace' }, [
          h('h2', 'Trace'),
          h(Button, { onPress: () => (running.value = !running.value) }, () => 'Finish or run again'),
          h(Trace, () => [
            stepsWhile(running.value).map(({ detail, ...step }) => (detail ? h(TraceStep, { key: step.label, ...step }, () => detail) : h(TraceStep, { key: step.label, ...step }))),
            h(TraceStep, { label: 'Check the sources', state: 'done', defaultOpen: true, 'onUpdate:open': (open: boolean) => change('sources', String(open)) }, () =>
              h(Trace, () => [
                h(TraceStep, { label: 'Order handbook', href: '#handbook' }),
                h(TraceStep, { label: 'Packing list', icon: CHECK_LIST }),
                h(TraceStep, { label: 'Run the query', state: 'done' }, () => h(CodeBlock, { size: 'sm', code: 'select 1' })),
              ]),
            ),
          ]),
        ]),
        h('section', { id: 'steps' }, [
          h('h2', 'Questionnaire, one at a time'),
          h(Questionnaire, { 'aria-label': 'Shipping', questions: QUESTIONS, shortcuts: 'letters', 'onUpdate:modelValue': (answers) => answered('answers', answers), 'onUpdate:step': (name) => change('step', name), onSubmit: (answers) => answered('submit', answers) }),
        ]),
        h('section', { id: 'all' }, [
          h('h2', 'Questionnaire, all together'),
          h(Questionnaire, { 'aria-label': 'Order', questions: SHORT_QUESTIONS, layout: 'all', shortcuts: 'numbers', defaultValue: { size: { choices: ['l'], text: '' } }, errors: { email: 'Already used.' }, messages: { submit: 'Order' }, onSubmit: (answers) => answered('order', answers) }),
          h(Questionnaire, { 'aria-label': 'Sending', questions: SHORT_QUESTIONS.slice(0, 1), layout: 'all', loading: true }),
          h(Questionnaire, { 'aria-label': 'Held by the app', questions: SHORT_QUESTIONS.slice(0, 1), layout: 'all', modelValue: held.value, 'onUpdate:modelValue': choiceOnly((next) => (held.value = next)) }),
        ]),
        h(
          'form',
          {
            id: 'prompts',
            onSubmit: (event: Event) => {
              event.preventDefault();
              change('form', String(new FormData(event.currentTarget as HTMLFormElement).get('note')));
            },
          },
          [
            h('h2', 'PromptInput'),
            h(PromptInput, { label: 'With files', attach: true, accept: '.csv,image/*', maxFiles: 3, maxSize: 5000, defaultFiles: FILES, fileStatus, onReject: (files) => change('reject', files.map((one) => one.reasons.join('+')).join()), onSubmit: ({ files }) => change('files', String(files.length)) }),
            h(
              PromptInput,
              { label: 'Note', name: 'note', submitOn: 'mod+enter', minRows: 3, maxRows: 5, modelValue: draft.value, 'onUpdate:modelValue': (next) => (draft.value = next), messages: FRENCH, onSubmit: ({ text }) => change('note', text) },
              () => h(Button, { size: 'sm', variant: 'ghost', onPress: () => (draft.value = 'A draft') }, () => 'Use a draft'),
            ),
            h(PromptInput, { label: 'Busy', busy: true, onStop: () => change('stop', 'busy') }),
            h(PromptInput, { label: 'Disabled', placeholder: 'Closed', disabled: true, attach: true }),
            h(Button, { type: 'submit' }, () => 'Save'),
          ],
        ),
      ]);
  },
});

const app = createApp(Page);
app.mount('#root');
mountPage({ unmount: () => app.unmount() });
