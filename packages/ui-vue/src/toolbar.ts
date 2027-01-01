import type { ButtonProps, ButtonSize, ButtonVariant } from '@flowact/ui';
import { TOOLBAR_CLASS as CLASS, TOOLBAR_STYLE, toolbarAttrs, toolLinkAttrs, toolLook } from '@flowact/ui/internal';
import { Toolbar as Root, ToolbarButton as Item, ToolbarGroup as Group, ToolbarInput as Field, ToolbarLink as Anchor, ToolbarSeparator as Line } from '@ui-sdk/vue/toolbar';
import { type Component, defineComponent, h, type PropType } from 'vue';
import { Button } from './button.ts';
import { useStyle } from './item-icon.ts';
import { drawLink } from './menu.ts';

const look = { variant: String as PropType<ButtonVariant>, size: String as PropType<ButtonSize> };

/** Buttons, toggles, menus and fields with one tab stop. `Toggle` and `ToggleGroup` join by themselves. */
export const Toolbar = /* @__PURE__ */ defineComponent({
  name: 'FsToolbar',
  props: { label: { type: String, required: true }, orientation: String as PropType<'horizontal' | 'vertical'>, loop: { type: Boolean, default: true }, disabled: Boolean, variant: String as PropType<'box' | 'plain'> },
  setup(props, { slots }) {
    useStyle(TOOLBAR_STYLE);
    return () => h(Root as never, { ...toolbarAttrs(props as { label: string }), orientation: props.orientation, loop: props.loop, disabled: props.disabled, class: CLASS.root }, () => slots['default']?.());
  },
});

/** A Button of the toolbar, and the button in the `trigger` slot of a menu or a popover in it. */
export const ToolbarButton = /* @__PURE__ */ defineComponent({
  name: 'FsToolbarButton',
  inheritAttrs: false,
  props: { ...look, tone: String as PropType<'danger'>, disabled: Boolean, loading: Boolean, label: String },
  emits: ['press'],
  setup: (props, { slots, emit, attrs }) => () =>
    h(Item as never, { ...attrs, disabled: props.disabled || undefined }, {
      render: ({ props: given }: { props: object }) =>
        h(Button, { ...given, ...toolLook({ variant: props.variant, size: props.size } as ButtonProps), tone: props.tone, loading: props.loading, ...(props.label !== undefined && { 'aria-label': props.label, 'data-icon': '' }), onPress: () => emit('press') } as never, () => slots['default']?.()),
    }),
});

export const ToolbarLink = /* @__PURE__ */ defineComponent({
  name: 'FsToolbarLink',
  props: { ...look, as: [Object, Function] as PropType<Component> },
  setup: (props, { slots }) => () => {
    const own = { ...toolLinkAttrs(props as ButtonProps), class: CLASS.link };
    return h(Anchor as never, own, props.as ? { render: ({ props: given }: { props: object }) => drawLink(props.as, given, () => slots['default']?.()) } : () => slots['default']?.());
  },
});

/** A text field. The arrow keys leave it only from its ends. */
export const ToolbarInput = /* @__PURE__ */ defineComponent({
  name: 'FsToolbarInput',
  props: { label: { type: String, required: true } },
  setup: (props) => () => h(Field as never, { 'aria-label': props.label, class: CLASS.input }),
});

export const ToolbarGroup = /* @__PURE__ */ defineComponent({
  name: 'FsToolbarGroup',
  props: { label: String, disabled: Boolean },
  setup: (props, { slots }) => () => h(Group as never, { 'aria-label': props.label, disabled: props.disabled, class: CLASS.group }, () => slots['default']?.()),
});

export const ToolbarSeparator = /* @__PURE__ */ defineComponent({ name: 'FsToolbarSeparator', setup: () => () => h(Line as never, { class: CLASS.separator }) });
