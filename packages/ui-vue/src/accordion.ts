import { mountChevron, type AccordionProps, type HeadingLevel } from '@flowact/ui';
import { ACCORDION_CSS, accordionClass, mountMinus, mountPlus, triggerIcons } from '@flowact/ui/internal';
import { Accordion as AccordionRoot, AccordionHeader, AccordionItem as ItemRoot, AccordionPanel, AccordionTrigger } from '@ui-sdk/vue/accordion';
import { Collapsible as CollapsibleRoot, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/vue/collapsible';
import { defineComponent, h, inject, type InjectionKey, type PropType, provide } from 'vue';
import { maybe, ref, useStyle } from './item-icon.ts';

type Look = { icon?: AccordionProps['icon'] | undefined; iconPosition?: AccordionProps['iconPosition'] | undefined; headingLevel?: HeadingLevel | undefined };
const LookKey: InjectionKey<Look> = Symbol('fs-accordion');
const CSS = [ACCORDION_CSS];
const MOUNT = { chevron: mountChevron, plus: mountPlus, minus: mountMinus };
const shared = {
  icon: String as PropType<'chevron' | 'plus' | 'none'>,
  iconPosition: String as PropType<'start' | 'end'>,
  disabled: Boolean,
  keepMounted: Boolean,
  hiddenUntilFound: Boolean,
};

const inside = (label: string, look: Look) => [h('span', { class: 'fs-acc-title' }, label), ...triggerIcons(look.icon, look.iconPosition).map((one) => h('span', { key: one.name, class: one.class, ref: ref(MOUNT[one.name]) }))];

export const Accordion = /* @__PURE__ */ defineComponent({
  name: 'FsAccordion',
  props: {
    modelValue: { type: Array as PropType<readonly string[]>, default: undefined },
    defaultValue: { type: Array as PropType<readonly string[]>, default: undefined },
    multiple: Boolean,
    collapsible: { type: Boolean, default: true },
    variant: String as PropType<'line' | 'box' | 'card'>,
    headingLevel: Number as PropType<HeadingLevel>,
    ...shared,
  },
  emits: { 'update:modelValue': (_value: string[]) => true },
  setup(props, { slots, emit }) {
    provide(LookKey, props);
    useStyle(CSS);
    return () =>
      h(
        AccordionRoot as never,
        {
          class: [accordionClass(props.variant), props.disabled && 'is-disabled'],
          multiple: props.multiple,
          collapsible: props.collapsible,
          disabled: props.disabled,
          keepMounted: props.keepMounted,
          hiddenUntilFound: props.hiddenUntilFound,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string[]) => emit('update:modelValue', next),
        },
        () => slots['default']?.(),
      );
  },
});

export const AccordionItem = /* @__PURE__ */ defineComponent({
  name: 'FsAccordionItem',
  props: { value: { type: String, required: true }, label: { type: String, required: true }, disabled: Boolean },
  setup(props, { slots }) {
    const look = inject(LookKey, {});
    return () =>
      h(ItemRoot as never, { class: ['fs-acc-item', props.disabled && 'is-disabled'], value: props.value, disabled: props.disabled }, () => [
        h(AccordionHeader as never, { class: 'fs-acc-head' }, { render: (part: { props: object }) => h(`h${look.headingLevel ?? 3}`, part.props, h(AccordionTrigger as never, { class: 'fs-acc-trigger' }, () => inside(props.label, look))) }),
        h(AccordionPanel as never, { class: 'fs-acc-panel' }, () => h('div', { class: 'fs-acc-body' }, slots['default']?.())),
      ]);
  },
});

export const Collapsible = /* @__PURE__ */ defineComponent({
  name: 'FsCollapsible',
  props: { label: { type: String, required: true }, open: maybe, defaultOpen: maybe, ...shared },
  emits: { 'update:open': (_open: boolean) => true },
  setup(props, { slots, emit }) {
    useStyle(CSS);
    return () =>
      h(CollapsibleRoot as never, { class: ['fs-collapsible', props.disabled && 'is-disabled'], open: props.open, defaultOpen: props.defaultOpen, disabled: props.disabled, 'onUpdate:open': (next: boolean) => emit('update:open', next) }, () => [
        h(CollapsibleTrigger as never, { class: 'fs-acc-trigger' }, () => inside(props.label, props)),
        h(CollapsiblePanel as never, { class: 'fs-acc-panel is-single', keepMounted: props.keepMounted, hiddenUntilFound: props.hiddenUntilFound }, () => h('div', { class: 'fs-acc-body' }, slots['default']?.())),
      ]);
  },
});
