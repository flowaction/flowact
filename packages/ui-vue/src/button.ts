import { buttonAttrs, CLASS, pressButton, type ButtonProps, type ButtonSize, type ButtonVariant } from '@flowact/ui';
import { mountButton } from '@flowact/ui/internal';
import { defineComponent, h, type PropType } from 'vue';

const base = {
  variant: String as PropType<ButtonVariant>,
  size: String as PropType<ButtonSize>,
  tone: String as PropType<'danger'>,
  type: String as PropType<'button' | 'submit' | 'reset'>,
  disabled: Boolean,
  loading: Boolean,
  /** The accessible name of a button that shows only an icon. */
  label: String,
};
type Props = ButtonProps & { label?: string };

const draw = (props: Props, children: unknown, press: () => void) =>
  h(
    'button',
    {
      class: CLASS.button,
      ref: (el: unknown) => mountButton(el as Element | null),
      ...buttonAttrs(props),
      onClick: (event: Event) => pressButton(event, props, press),
    },
    [children as never, props.loading === true ? h('span', { class: 'fs-spinner', 'aria-hidden': 'true' }) : null],
  );

/** `press` runs only when the button can be pressed: never while disabled, `aria-disabled` or loading. Nor does `@click`. */
export const Button = /* @__PURE__ */ defineComponent({
  name: 'FsButton',
  props: base,
  emits: ['press'],
  setup: (props, { slots, emit }) => () => draw(props as Props, slots['default']?.(), () => emit('press')),
});

export const IconButton = /* @__PURE__ */ defineComponent({
  name: 'FsIconButton',
  props: { ...base, label: { type: String, required: true } },
  emits: ['press'],
  setup: (props, { slots, emit }) => () => draw(props as Props, slots['default']?.(), () => emit('press')),
});
