import type { FieldSize, InputClearMessages, PasswordInputMessages } from '@flowact/ui';
import { fitRows, INNER_BUTTON, INPUT_CLASS, INPUT_CLEAR_MESSAGES, INPUT_CSS, INPUT_GROUP_CSS, adoptWith, inputAttrs, mountClear, mountEye, PASSWORD_INPUT_MESSAGES, textareaAttrs } from '@flowact/ui/internal';
import { useInLanguage, useMessages } from '@flowact/vue/language';
import { Input as LibInput, InputClear as LibClear, InputGroup as LibGroup } from '@ui-sdk/vue/input';
import { PasswordInput as LibPassword, PasswordInputControl, PasswordInputToggle } from '@ui-sdk/vue/password-input';
import { Textarea as LibTextarea } from '@ui-sdk/vue/textarea';
import { type ComponentPublicInstance, computed, defineComponent, getCurrentInstance, h, onMounted, onUpdated, type PropType } from 'vue';

/** The element of a component that draws one, for a mount hook. */
export const elementOf = (): (() => HTMLElement) => {
  const self = getCurrentInstance();
  return () => (self?.proxy as ComponentPublicInstance).$el as HTMLElement;
};
/** Vue turns a Boolean prop nobody passed into false. Undefined keeps "not said" apart from "off". */
const flag = { type: Boolean as PropType<boolean | undefined>, default: undefined };
const text = { type: String as PropType<string | undefined>, default: undefined };
const size = String as PropType<FieldSize>;
const base = { modelValue: text, defaultValue: text, disabled: flag, readOnly: flag, required: flag, invalid: Boolean };
const box = adoptWith(INPUT_CSS);
const group = adoptWith(INPUT_GROUP_CSS);
const given = (props: object) => Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));

/** Listeners and native attributes fall through to the one element each of these draws. */
export const Input = /* @__PURE__ */ defineComponent({
  name: 'FsInput',
  props: { ...base, size },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { emit }) {
    const el = elementOf();
    onMounted(() => box(el()));
    return () => {
      const { size, invalid, ...rest } = props;
      return h(LibInput as never, { class: INPUT_CLASS.input, ...inputAttrs({ size, invalid }), ...given(rest), 'onUpdate:modelValue': (value: string) => emit('update:modelValue', value) });
    };
  },
});

export const Textarea = /* @__PURE__ */ defineComponent({
  name: 'FsTextarea',
  props: { ...base, autoResize: Boolean, minRows: Number, maxRows: Number, resize: String as PropType<'none' | 'vertical'> },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { emit }) {
    const el = elementOf();
    const fit = () => fitRows(el(), given({ minRows: props.minRows, maxRows: props.maxRows }));
    onMounted(() => (box(el()), fit()));
    onUpdated(fit);
    return () => {
      const { invalid, minRows: _min, maxRows: _max, resize, ...rest } = props;
      return h(LibTextarea as never, { class: INPUT_CLASS.textarea, ...textareaAttrs(given({ autoResize: props.autoResize, resize, invalid })), ...given(rest), 'onUpdate:modelValue': (value: string) => emit('update:modelValue', value) });
    };
  },
});

export const InputGroup = /* @__PURE__ */ defineComponent({
  name: 'FsInputGroup',
  props: { size },
  setup(props, { slots }) {
    const el = elementOf();
    onMounted(() => group(el()));
    return () => h(LibGroup as never, { role: 'group', class: INPUT_CLASS.group, ...inputAttrs(props) }, () => slots['default']?.());
  },
});

export const InputClear = /* @__PURE__ */ defineComponent({
  name: 'FsInputClear',
  props: { messages: Object as PropType<Partial<InputClearMessages>> },
  setup: (props) => () =>
    h(LibClear as never, { class: INPUT_CLASS.button, 'aria-label': useMessages('inputClear', props.messages)?.clear ?? INPUT_CLEAR_MESSAGES.clear, ...INNER_BUTTON }, () => h('span', { class: 'fs-select-chev', ref: mountClear as never })),
});

export const PasswordInput = /* @__PURE__ */ defineComponent({
  name: 'FsPasswordInput',
  // The box is not where a placeholder or an id belongs: those go to the input.
  inheritAttrs: false,
  props: { ...base, size, name: String, autoComplete: String as PropType<'current-password' | 'new-password' | 'off'>, visible: flag, defaultVisible: flag, messages: Object as PropType<Partial<PasswordInputMessages>> },
  emits: { 'update:modelValue': (_value: string) => true, 'update:visible': (_visible: boolean) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('passwordInput', asked);
    const el = elementOf();
    onMounted(() => group(el()));
    const own = computed(() => {
      const { size: _size, invalid: _invalid, messages: _messages, autoComplete: _auto, ...rest } = props;
      return given(rest);
    });
    return () => {
      const { class: extra, ...rest } = attrs;
      return h(
        LibPassword as never,
        {
          class: [INPUT_CLASS.group, 'fs-password', extra],
          ...inputAttrs({ size: props.size }),
          ...own.value,
          autoComplete: props.autoComplete ?? 'current-password',
          'onUpdate:modelValue': (value: string) => emit('update:modelValue', value),
          'onUpdate:visible': (visible: boolean) => emit('update:visible', visible),
        },
        () => [
          h(PasswordInputControl as never, { ...rest, class: INPUT_CLASS.bare, ...inputAttrs({ invalid: props.invalid }) }),
          h(PasswordInputToggle as never, { class: INPUT_CLASS.button, ...INNER_BUTTON, 'aria-label': props.messages?.show ?? PASSWORD_INPUT_MESSAGES.show }, () => h('span', { class: 'fs-select-chev', ref: mountEye as never })),
        ],
      );
    };
  },
});
