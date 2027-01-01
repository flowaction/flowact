import { mountCheck, type StepItem as Item, type StepperMessages } from '@flowact/ui';
import { buttonLook, mountAlert, stepClass, stepNote, stepNumber, STEPPER_MESSAGES, STEPPER_STYLE, stepperAttrs, stepperClass } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Stepper as Root, StepperDescription, StepperIndicator, StepperItem, StepperList, StepperNext, StepperPanel, StepperPrevious, StepperSeparator, StepperTitle, StepperTrigger } from '@ui-sdk/vue/stepper';
import { computed, defineComponent, h, inject, type InjectionKey, type PropType, provide, ref as box, type Ref } from 'vue';
import { type IconSource, itemIcon, ref, useStyle } from './item-icon.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type StepItem = Item<IconSource>;

const Kept: InjectionKey<Ref<boolean>> = Symbol('fs-stepper');

const mark = (item: StepItem, index: number) =>
  h(StepperIndicator as never, { class: 'fs-step-mark' }, () => [
    h('span', { class: 'fs-step-number' }, [item.loading ? h('span', { class: 'fs-spinner' }) : item.invalid ? h('span', { ref: ref(mountAlert) }) : item.icon === undefined ? String(index + 1) : itemIcon(item.icon)]),
    item.invalid || item.loading ? null : h('span', { class: 'fs-step-done', ref: ref(mountCheck) }),
  ]);

/** The row of steps from `items`, and a `StepPanel` for each in the default slot. */
export const Stepper = /* @__PURE__ */ defineComponent({
  name: 'FsStepper',
  props: {
    items: { type: Array as PropType<readonly StepItem[]>, required: true },
    label: { type: String, required: true },
    modelValue: { type: String as PropType<string | null>, default: undefined },
    defaultValue: String,
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    linear: { type: Boolean, default: true },
    clickable: { type: Boolean, default: true },
    loop: { type: Boolean, default: true },
    size: String as PropType<'sm' | 'md' | 'lg'>,
    labelPlacement: String as PropType<'end' | 'bottom'>,
    controls: Boolean,
    keepMounted: Boolean,
    messages: Object as PropType<Partial<StepperMessages>>,
  },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(asked, { slots, emit }) {
    const props = useInLanguage('stepper', asked);
    provide(Kept, computed(() => props.keepMounted));
    useStyle(STEPPER_STYLE);
    const step = (item: StepItem, index: number) => {
      const note = stepNote(item, props.messages);
      const number = stepNumber(item, index, props.clickable);
      return h(StepperItem as never, { key: item.value, value: item.value, completed: item.completed ?? false, disabled: item.disabled ?? false, class: stepClass(item) }, {
        default: ({ state: { status } }: { state: { status: string } }) => [
          h('div', { class: 'fs-step-main' }, [
            props.clickable ? h(StepperTrigger as never, { class: 'fs-step-press' }, () => mark(item, index)) : h('span', { class: 'fs-step-press', 'aria-current': status === 'current' ? 'step' : undefined }, [mark(item, index)]),
            h('div', { class: 'fs-step-text' }, [
              h(StepperTitle as never, { class: 'fs-step-title' }, () => [number && h('span', { class: 'fs-sr' }, number), item.label]),
              h(StepperDescription as never, { class: 'fs-step-note' }, () => [note.spoken ? h('span', { class: 'fs-sr' }, `${note.spoken}. `) : h('span', { class: 'fs-step-done fs-sr' }, `${props.messages?.completed ?? STEPPER_MESSAGES.completed}. `), note.text]),
            ]),
          ]),
          index < props.items.length - 1 ? h(StepperSeparator as never, { class: 'fs-step-line' }) : null,
        ],
      } as never);
    };
    return () =>
      h(
        Root as never,
        {
          ...stepperAttrs({ label: props.label, ...(props.size && { size: props.size }) }),
          class: stepperClass({ orientation: props.orientation, ...(props.labelPlacement && { labelPlacement: props.labelPlacement }) }),
          orientation: props.orientation,
          linear: props.linear,
          loop: props.loop,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string | null) => next !== null && emit('update:modelValue', next),
        },
        () => [
          h(StepperList as never, { class: 'fs-steps' }, () => props.items.map(step)),
          slots['default']?.(),
          props.controls
            ? h('div', { class: 'fs-step-foot' }, [
                h(StepperPrevious as never, { class: 'fs-btn', ...buttonLook({ variant: 'outline' }) }, () => props.messages?.previous ?? STEPPER_MESSAGES.previous),
                h(StepperNext as never, { class: 'fs-btn', ...buttonLook({ variant: 'primary' }) }, () => props.messages?.next ?? STEPPER_MESSAGES.next),
              ])
            : null,
        ],
      );
  },
});

/** The content of the step with the same `value`. */
export const StepPanel = /* @__PURE__ */ defineComponent({
  name: 'FsStepPanel',
  props: { value: { type: String, required: true } },
  setup(props, { slots }) {
    const kept = inject(Kept, box(false));
    return () => h(StepperPanel as never, { value: props.value, keepMounted: kept.value, class: 'fs-step-panel' }, () => slots['default']?.());
  },
});
