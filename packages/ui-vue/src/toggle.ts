import { mountCheck, type ToggleGroupProps, type ToggleItem as Item, type ToggleSize, type ToggleVariant } from '@flowact/ui';
import { TOGGLE_CLASS, TOGGLE_STYLE, toggleAttrs, toggleGroupAttrs, toggleGroupClass, toggleItemAttrs, toggleItemClass } from '@flowact/ui/internal';
import { Toggle as ToggleRoot, ToggleGroup as ToggleGroupRoot } from '@ui-sdk/vue/toggle';
import { defineComponent, h, type PropType } from 'vue';
import { type IconSource, itemIcon, maybe, ref, useStyle } from './item-icon.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type ToggleItem = Item<IconSource>;

export const Toggle = /* @__PURE__ */ defineComponent({
  name: 'FsToggle',
  props: { modelValue: maybe, defaultPressed: maybe, variant: String as PropType<ToggleVariant>, size: String as PropType<ToggleSize>, disabled: Boolean, label: String },
  emits: { 'update:modelValue': (_pressed: boolean) => true },
  setup(props, { slots, emit }) {
    useStyle(TOGGLE_STYLE);
    return () =>
      h(
        ToggleRoot as never,
        {
          ...toggleAttrs({ ...(props.variant && { variant: props.variant }), ...(props.size && { size: props.size }), ...(props.label !== undefined && { label: props.label }) }),
          class: TOGGLE_CLASS,
          disabled: props.disabled,
          modelValue: props.modelValue,
          defaultPressed: props.defaultPressed,
          'onUpdate:modelValue': (next: boolean) => emit('update:modelValue', next),
        },
        () => slots['default']?.(),
      );
  },
});

export const ToggleGroup = /* @__PURE__ */ defineComponent({
  name: 'FsToggleGroup',
  props: {
    items: { type: Array as PropType<readonly ToggleItem[]>, required: true },
    label: { type: String, required: true },
    modelValue: { type: Array as PropType<readonly string[]>, default: undefined },
    defaultValue: { type: Array as PropType<readonly string[]>, default: undefined },
    multiple: Boolean,
    emptiable: { type: Boolean, default: true },
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    spacing: Number as PropType<NonNullable<ToggleGroupProps['spacing']>>,
    variant: String as PropType<NonNullable<ToggleGroupProps['variant']>>,
    size: String as PropType<ToggleSize>,
    disabled: Boolean,
    iconOnly: Boolean,
    loop: { type: Boolean, default: true },
  },
  emits: { 'update:modelValue': (_value: string[]) => true },
  setup(props, { emit }) {
    useStyle(TOGGLE_STYLE);
    return () => {
      const look = { label: props.label, iconOnly: props.iconOnly, ...(props.variant && { variant: props.variant }), ...(props.size && { size: props.size }), ...(props.spacing && { spacing: props.spacing }) };
      return h(
        ToggleGroupRoot as never,
        {
          ...toggleGroupAttrs(look),
          class: toggleGroupClass(look),
          multiple: props.multiple,
          deselectable: props.emptiable,
          orientation: props.orientation,
          disabled: props.disabled,
          loop: props.loop,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string[]) => emit('update:modelValue', next),
        },
        () =>
          props.items.map((item) =>
            h(ToggleRoot as never, { key: item.value, value: item.value, disabled: item.disabled ?? false, class: toggleItemClass(look), ...toggleItemAttrs(look, item) }, () => [
              props.variant === 'segmented' ? h('span', { class: 'fs-seg-check', ref: ref(mountCheck) }) : null,
              itemIcon(item.icon),
              props.iconOnly && item.icon !== undefined ? null : item.label,
            ]),
          ),
      );
    };
  },
});
