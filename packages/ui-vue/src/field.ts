import type { FieldMessages, FieldProps } from '@flowact/ui';
import { adoptWith, asList, FIELD_CLASS, FIELD_START, fieldError, FORM_FIELD_CSS, LABEL_CSS, mountAlert, mountField, type Mounted } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Field as LibField, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet as LibSet } from '@ui-sdk/vue/field';
import { Label as LibLabel } from '@ui-sdk/vue/label';
import { defineComponent, h, onBeforeUnmount, onMounted, onUpdated, type PropType, shallowRef, watch } from 'vue';
import { elementOf } from './input.ts';

const label = adoptWith(LABEL_CSS);
const set = adoptWith(FORM_FIELD_CSS);

/** The label of a control outside a Field, by `for` or around it. Inside a Field, give the Field its `label`. */
export const Label = /* @__PURE__ */ defineComponent({
  name: 'FsLabel',
  props: { required: Boolean },
  setup(props, { slots }) {
    const el = elementOf();
    onMounted(() => label(el()));
    return () => h(LibLabel as never, { class: 'fs-label', ...(props.required && { 'data-required': '' }) }, () => slots['default']?.());
  },
});

/** `label` and `description` are props, or slots of the same names for more than text. */
export const Field = /* @__PURE__ */ defineComponent({
  name: 'FsField',
  props: {
    label: String,
    description: String,
    error: [String, Array] as PropType<string | readonly string[]>,
    name: String,
    required: Boolean,
    disabled: Boolean,
    invalid: Boolean,
    orientation: String as PropType<'vertical' | 'horizontal' | 'responsive'>,
    count: Boolean,
    messages: Object as PropType<Partial<FieldMessages>>,
  },
  setup(asked, { slots }) {
    const props = useInLanguage('field', asked);
    const el = elementOf();
    const found = shallowRef(FIELD_START);
    let mounted: Mounted | undefined;
    const read = (): Pick<FieldProps, 'name' | 'required' | 'count' | 'messages'> => ({ ...(props.name !== undefined && { name: props.name }), required: props.required, count: props.count, ...(props.messages && { messages: props.messages }) });
    onMounted(() => (mounted = mountField(el(), read, (state) => (found.value = state))));
    onUpdated(() => mounted?.update());
    watch([() => props.required, () => props.count, () => props.messages, () => props.name], () => mounted?.update(), { flush: 'post' });
    onBeforeUnmount(() => mounted?.stop());

    const errorPart = (key: string, more: object, texts: (state: { message: string }) => readonly string[]) =>
      h(FieldError as never, { key, class: FIELD_CLASS.error, ...more }, (state: { message: string }) => {
        const all = texts(state);
        return [h('span', { ref: mountAlert as never }), all.length > 1 ? h('ul', all.map((one) => h('li', { key: one }, one))) : h('span', all[0])];
      });
    return () => {
      const own = asList(props.error);
      const errors = own.length ? own : found.value.errors;
      const title = slots['label']?.() ?? props.label;
      const help = slots['description']?.() ?? props.description;
      return h(
        LibField as never,
        {
          class: FIELD_CLASS.root,
          'data-orientation': props.orientation === 'vertical' ? undefined : props.orientation,
          name: props.name,
          disabled: props.disabled,
          invalid: errors.length > 0 || props.invalid || undefined,
        },
        () => [
          title === undefined ? null : h(FieldLabel as never, { key: 'label', class: FIELD_CLASS.label }, () => title),
          slots['default']?.(),
          help === undefined ? null : h(FieldDescription as never, { key: 'help', class: FIELD_CLASS.help }, () => help),
          props.count ? h(FieldDescription as never, { key: 'count', class: FIELD_CLASS.count }, () => found.value.count) : null,
          errors.length > 0
            ? errorPart('own', { match: true }, () => errors)
            : props.invalid
              ? null
              : errorPart('browser', {}, ({ message }) => [fieldError(mounted && el(), props.messages) ?? message]),
        ],
      );
    };
  },
});

export const FieldSet = /* @__PURE__ */ defineComponent({
  name: 'FsFieldSet',
  props: { legend: { type: String, required: true }, description: String, disabled: Boolean },
  setup(props, { slots }) {
    const el = elementOf();
    onMounted(() => set(el()));
    return () =>
      h(LibSet as never, { class: FIELD_CLASS.set, disabled: props.disabled }, () => [
        h(FieldLegend as never, { class: FIELD_CLASS.legend }, () => slots['legend']?.() ?? props.legend),
        props.description === undefined ? null : h(FieldDescription as never, { class: FIELD_CLASS.help }, () => props.description),
        slots['default']?.(),
      ]);
  },
});
