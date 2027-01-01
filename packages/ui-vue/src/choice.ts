import { mountCheck, type Attrs, type CheckboxGroupMessages, type ChoiceItem, type ChoiceSize, type ChoiceVariant, type SwitchIcons } from '@flowact/ui';
import { CHECKBOX_GROUP_MESSAGES, CHOICE_STYLE, choiceClass, choicesClass, groupAttrs, idList, ownName, mountClose, mountMinus, mountSvg } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Checkbox as CheckboxRoot, CheckboxGroup as CheckboxGroupRoot } from '@ui-sdk/vue/checkbox';
import { Radio, RadioGroup as RadioGroupRoot } from '@ui-sdk/vue/radio';
import { Switch as SwitchRoot } from '@ui-sdk/vue/switch';
import { defineComponent, h, type PropType, shallowRef, useId, type VNode } from 'vue';
import { maybe, ref, useStyle } from './item-icon.ts';

const form = { name: String, form: String, required: Boolean, disabled: Boolean, readOnly: Boolean };
const look = { size: String as PropType<ChoiceSize>, variant: String as PropType<ChoiceVariant> };
const text = { label: String, description: String };
const formOf = (props: { name?: string | undefined; form?: string | undefined; required: boolean; disabled: boolean; readOnly: boolean }) => ({ name: props.name, form: props.form, required: props.required, disabled: props.disabled, readOnly: props.readOnly });

/** The label and the description beside a control. */
const row = (id: string, variant: ChoiceVariant | undefined, label: unknown, description: string | undefined, control: VNode, cls?: unknown) =>
  h('span', { class: [choiceClass(variant), cls] }, [
    control,
    h('span', { class: 'fs-choice-text' }, [h('label', { class: 'fs-choice-label', for: id, id: `${id}-label` }, label as never), description ? h('span', { class: 'fs-choice-desc', id: `${id}-desc` }, description) : null]),
  ]);

type Text = { label?: string | undefined; description?: string | undefined; variant?: ChoiceVariant | undefined };
/** The class goes to the row, everything else to the control. A control without a label stands alone and takes both. */
function drawRow(made: string, props: Text, attrs: Record<string, unknown>, slot: unknown, control: (attrs: Record<string, unknown>) => VNode): VNode {
  const label = slot ?? props.label;
  if (label === undefined) return control(attrs);
  const { class: cls, ...rest } = attrs;
  const id = (rest['id'] as string | undefined) ?? made;
  return row(id, props.variant, label, props.description, control({ ...rest, ...ownName(id, rest), id, 'aria-describedby': idList(rest['aria-describedby'] as string | undefined, props.description && `${id}-desc`) }), cls);
}

/** The default slot is a label with more than text, a link for instance. */
export const Checkbox = /* @__PURE__ */ defineComponent({
  name: 'FsCheckbox',
  inheritAttrs: false,
  props: { modelValue: maybe, defaultChecked: maybe, indeterminate: maybe, value: String, ...form, ...look, ...text },
  emits: { 'update:modelValue': (_checked: boolean) => true },
  setup(props, { attrs, slots, emit }) {
    const id = useId();
    useStyle(CHOICE_STYLE);
    // The library keeps the last value it was given, so a checkbox that starts mixed and holds its own value would stay mixed.
    const holds = () => props.modelValue === undefined && props.indeterminate !== undefined;
    const held = shallowRef(props.defaultChecked === true);
    return () =>
      drawRow(id, props, attrs, slots['default']?.(), (own) =>
        h(
          CheckboxRoot as never,
          {
            ...own,
            ...formOf(props),
            class: ['fs-check', own['class']],
            'data-size': props.size,
            value: props.value,
            modelValue: props.indeterminate ? 'indeterminate' : holds() ? held.value : props.modelValue,
            defaultChecked: holds() ? props.defaultChecked === true : props.defaultChecked,
            'onUpdate:modelValue': (next: unknown) => {
              if (holds()) held.value = next === true;
              emit('update:modelValue', next === true);
            },
          },
          () => [h('span', { class: 'fs-check-on', ref: ref(mountCheck) }), h('span', { class: 'fs-check-mixed', ref: ref(mountMinus) })],
        ),
      );
  },
});

export const Switch = /* @__PURE__ */ defineComponent({
  name: 'FsSwitch',
  inheritAttrs: false,
  props: { modelValue: maybe, defaultChecked: maybe, value: String, icons: { type: [Boolean, Object] as PropType<boolean | SwitchIcons>, default: false }, loading: Boolean, ...form, ...look, ...text },
  emits: { 'update:modelValue': (_checked: boolean) => true },
  setup(props, { attrs, slots, emit }) {
    const id = useId();
    useStyle(CHOICE_STYLE);
    const thumb = () => {
      if (props.loading) return h('span', { class: 'fs-spinner', 'aria-hidden': 'true', key: 'busy' });
      if (!props.icons) return null;
      const icons = typeof props.icons === 'object' ? { on: mountSvg(props.icons.on), off: mountSvg(props.icons.off) } : { on: mountCheck, off: mountClose };
      return [h('span', { class: 'fs-switch-on', key: 'on', ref: ref(icons.on) }), h('span', { class: 'fs-switch-off', key: 'off', ref: ref(icons.off) })];
    };
    return () =>
      drawRow(id, props, attrs, slots['default']?.(), (own) =>
        h(
          SwitchRoot as never,
          {
            ...own,
            ...formOf(props),
            readOnly: props.readOnly || props.loading,
            class: ['fs-switch', own['class']],
            'data-size': props.size,
            'aria-busy': props.loading ? 'true' : undefined,
            value: props.value,
            modelValue: props.modelValue,
            defaultChecked: props.defaultChecked,
            'onUpdate:modelValue': (next: boolean) => emit('update:modelValue', next),
          },
          () => h('i', thumb() as never),
        ),
      );
  },
});

const group = { items: { type: Array as PropType<readonly ChoiceItem[]>, required: true as const }, ...form, ...look, ...text };
const groupText = (id: string, props: Text) => [props.label ? h('span', { class: 'fs-label', id: `${id}-label` }, props.label) : null, props.description ? h('span', { class: 'fs-help', id: `${id}-desc` }, props.description) : null];
const named = (id: string, props: Text, attrs: Record<string, unknown>) => groupAttrs(id, { ...(props.label && { label: props.label }), ...(props.description && { description: props.description }) }, attrs as Attrs);

export const RadioGroup = /* @__PURE__ */ defineComponent({
  name: 'FsRadioGroup',
  inheritAttrs: false,
  props: { modelValue: { type: String as PropType<string | null>, default: undefined }, defaultValue: String as PropType<string | null>, orientation: String as PropType<'vertical' | 'horizontal'>, ...group },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { attrs, emit }) {
    const id = useId();
    useStyle(CHOICE_STYLE);
    return () =>
      h(
        RadioGroupRoot as never,
        {
          ...attrs,
          ...named(id, props, attrs),
          ...formOf(props),
          class: [choicesClass(props.orientation), attrs['class']],
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string | null) => next !== null && emit('update:modelValue', next),
        },
        () => [
          ...groupText(id, props),
          ...props.items.map((item, index) => {
            const own = `${id}-${index}`;
            return row(own, props.variant, item.label, item.description, h(Radio as never, { class: 'fs-radio', id: own, value: item.value, disabled: item.disabled ?? false, 'data-size': props.size, 'aria-describedby': item.description ? `${own}-desc` : undefined }));
          }),
        ],
      );
  },
});

export const CheckboxGroup = /* @__PURE__ */ defineComponent({
  name: 'FsCheckboxGroup',
  inheritAttrs: false,
  props: { modelValue: { type: Array as PropType<readonly string[]>, default: undefined }, defaultValue: { type: Array as PropType<readonly string[]>, default: undefined }, selectAll: Boolean, messages: Object as PropType<Partial<CheckboxGroupMessages>>, ...group },
  emits: { 'update:modelValue': (_value: string[]) => true },
  setup(asked, { attrs, emit }) {
    const props = useInLanguage('checkboxGroup', asked);
    const id = useId();
    useStyle(CHOICE_STYLE);
    return () => {
      const own = { size: props.size, variant: props.variant };
      return h(
        CheckboxGroupRoot as never,
        {
          ...attrs,
          ...named(id, props, attrs),
          ...formOf(props),
          class: [choicesClass(), attrs['class']],
          allValues: props.items.map((item) => item.value),
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string[]) => emit('update:modelValue', next),
        },
        () => [
          ...groupText(id, props),
          props.selectAll ? h(Checkbox, { ...own, parent: true, label: props.messages?.selectAll ?? CHECKBOX_GROUP_MESSAGES.selectAll } as never) : null,
          ...props.items.map((item) => h(Checkbox, { ...own, key: item.value, value: item.value, label: item.label, description: item.description, disabled: item.disabled ?? false, class: props.selectAll ? 'fs-choices-nested' : undefined } as never)),
        ],
      );
    };
  },
});
