import type { PromptInputMessages, PromptInputProps, RejectedFile } from '@flowact/ui';
import { adoptPrompt, attachmentView, fitRows, INNER_BUTTON, INPUT_CLASS, keepFocus, mountClip, mountClose, mountSend, pressBox, pressSend, promptBlocked, promptChanged, promptFile, promptSend, promptWords, sendPrompt, type Loose } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { createFileInputController, FileInput, FileInputDropzone, FileInputItem, FileInputItemRemove, FileInputList, FileInputTrigger } from '@ui-sdk/vue/file-input';
import { createInputController, Textarea } from '@ui-sdk/vue/textarea';
import { defineComponent, h, onMounted, onUpdated, type PropType, shallowRef } from 'vue';
import { attachmentBody } from './attachment.ts';
import { elementOf } from './input.ts';
import { ref } from './item-icon.ts';

const given = (props: object): object => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

/** The default slot holds controls of the app, in the row of the send button. The class goes to the box, the rest to the text field. */
export const PromptInput = /* @__PURE__ */ defineComponent({
  name: 'FsPromptInput',
  inheritAttrs: false,
  props: {
    label: { type: String, required: true },
    modelValue: String,
    defaultValue: String,
    busy: Boolean,
    submitOn: String as PropType<'enter' | 'mod+enter'>,
    placeholder: String,
    name: String,
    disabled: Boolean,
    minRows: Number,
    maxRows: Number,
    attach: Boolean,
    files: Array as PropType<readonly File[]>,
    defaultFiles: Array as PropType<readonly File[]>,
    accept: [String, Array] as PropType<string | readonly string[]>,
    maxFiles: Number,
    maxSize: Number,
    // Not in `emits`, since the field waits for the promise it returns. `@submit` sets it.
    onSubmit: Function as PropType<NonNullable<PromptInputProps['onSubmit']>>,
    fileStatus: Function as PropType<NonNullable<PromptInputProps['fileStatus']>>,
    messages: Object as PropType<Partial<PromptInputMessages>>,
  },
  emits: { 'update:modelValue': (_value: string) => true, 'update:files': (_files: File[]) => true, stop: () => true, reject: (_rejected: readonly RejectedFile[]) => true },
  setup(asked, { attrs, slots, emit }) {
    const props = useInLanguage('promptInput', asked);
    const text = createInputController();
    const picked = createFileInputController();
    const typed = shallowRef(props.defaultValue ?? '');
    const held = shallowRef<readonly File[]>(props.defaultFiles ?? []);
    const sending = shallowRef(false);
    const wait = (on: boolean) => void (sending.value = on);
    const el = elementOf();
    const read = (): Loose<PromptInputProps> => ({ busy: props.busy, disabled: props.disabled, messages: props.messages, fileStatus: props.fileStatus, onSubmit: props.onSubmit, onStop: () => emit('stop') });
    const fit = () => fitRows(el().querySelector<HTMLElement>('.fs-prompt-text'), given({ minRows: props.minRows, maxRows: props.maxRows }));
    onMounted(() => (adoptPrompt(el()), fit()));
    onUpdated(fit);
    const file = (item: object, one: File) => {
      const { preview, ...own } = promptFile(one, read());
      const view = attachmentView(own);
      return h('div', { ...item, class: view.class, ...view.attrs }, [
        ...attachmentBody(own, preview),
        h('span', { class: 'fs-attach-end' }, h(FileInputItemRemove as never, { class: 'fs-btn', ...INNER_BUTTON, 'aria-label': view.remove }, () => h('span', { class: 'fs-select-chev', ref: ref(mountClose) }))),
      ]);
    };
    return () => {
      const { class: extra, ...rest } = attrs;
      const words = promptWords(props.messages);
      const send = promptSend(read(), promptBlocked(props, props.modelValue ?? typed.value, props.files ?? held.value, sending.value));
      return h(
        FileInput as never,
        {
          class: 'fs-prompt-root',
          controller: picked,
          multiple: true,
          disabled: props.disabled || !props.attach,
          ...given({ modelValue: props.files, defaultValue: props.defaultFiles, accept: props.accept, maxFiles: props.maxFiles, maxSize: props.maxSize }),
          'onUpdate:modelValue': (next: File[]) => {
            held.value = next;
            emit('update:files', next);
          },
          onReject: (rejected: readonly RejectedFile[]) => emit('reject', rejected),
          announcement: (change: Parameters<typeof promptChanged>[0]) => promptChanged(change, props.messages),
        },
        () =>
          h(FileInputDropzone as never, { class: ['fs-field fs-prompt', extra], onClick: (event: Event) => pressBox(event, text) }, () => [
            h(FileInputList as never, { class: 'fs-prompt-files', 'aria-label': words.files }, () => h(FileInputItem as never, null, { render: (part: { props: object; state: { file: File } }) => file(part.props, part.state.file) })),
            h(Textarea as never, {
              ...rest,
              'aria-label': props.label,
              ...given({ modelValue: props.modelValue, defaultValue: props.defaultValue, placeholder: props.placeholder, name: props.name }),
              disabled: props.disabled,
              autoResize: true,
              controller: text,
              'onUpdate:modelValue': (next: string) => {
                typed.value = next;
                emit('update:modelValue', next);
              },
              submitShortcut: props.submitOn ?? 'enter',
              enterkeyhint: props.submitOn === 'mod+enter' ? undefined : 'send',
              onSubmit: () => sendPrompt(text, picked, read(), wait),
              rows: 1,
              class: `${INPUT_CLASS.bare} fs-prompt-text`,
            }),
            h('div', { class: 'fs-prompt-bar' }, [
              props.attach ? h(FileInputTrigger as never, { key: 'attach', class: 'fs-btn', 'data-variant': 'ghost', 'data-size': 'sm', 'data-icon': '', 'aria-label': words.attach }, () => h('span', { class: 'fs-select-chev', ref: ref(mountClip) })) : null,
              slots['default']?.(),
              h('button', { key: 'send', class: 'fs-btn fs-prompt-send', ...send.attrs, onMousedown: keepFocus, onClick: (event: MouseEvent) => pressSend(event, text, picked, read(), wait) }, h('span', { class: send.mark, ref: ref(mountSend) })),
            ]),
          ]),
      );
    };
  },
});
