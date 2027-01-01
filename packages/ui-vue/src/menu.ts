import { mountCheck, type MenuActionEntry, type MenuEntry, type MenuItemContent } from '@flowact/ui';
import { chooseItem, MENU_CLASS as CLASS, menuKey, mountSvg, mountMenu, mountShortcut, mountNext, safeHref } from '@flowact/ui/internal';
import { ariaKeyshortcuts, formatShortcut } from '@ui-sdk/core';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuContextTrigger,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from '@ui-sdk/vue/menu';
import { defineComponent, h, type Component, type PropType, type VNodeChild } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { asRef, drawTrigger, openProps, type TriggerSlot } from './dialog.ts';
import { placed, placeProps } from './popover.ts';

export type Shared = { choose: (value: string, item: MenuActionEntry) => void; label: ((scope: { item: MenuItemContent }) => VNodeChild) | undefined; link?: Component | undefined };

const row = (item: MenuItemContent, shared: Shared, end?: () => VNodeChild): VNodeChild[] => [
  item.icon === undefined ? null : h('span', { class: CLASS.icon, ref: asRef(mountSvg(item.icon)) }),
  h('span', { class: CLASS.label, ref: asRef(mountMenu) }, [shared.label ? shared.label({ item }) : item.label]),
  item.shortcut === undefined ? null : h('span', { class: CLASS.shortcut, 'aria-hidden': 'true', ref: asRef(mountShortcut(item.shortcut, formatShortcut, ariaKeyshortcuts)) }),
  end ? h('span', { class: CLASS.end }, [end()]) : null,
];
/** An `a`, or a router's link given the same attributes. */
export const drawLink = (link: Component | undefined, attrs: object, children: () => unknown): VNodeChild => (link ? h(link, attrs, children as never) : h('a', attrs, children() as never));
const checked = () => h(MenuItemIndicator as never, null, () => h('span', { ref: asRef(mountCheck) }));

export const entries = (items: readonly MenuEntry[], shared: Shared): VNodeChild[] => items.map((item, key) => entry(item, key, shared));

function entry(item: MenuEntry, key: number, shared: Shared): VNodeChild {
  const heading = (label: string | undefined) => (label === undefined ? null : h(MenuGroupLabel as never, { class: CLASS.groupLabel }, () => label));
  switch (item.type) {
    case 'separator':
      return h(MenuSeparator as never, { key, class: CLASS.separator });
    case 'group':
      return h(MenuGroup as never, { key, class: CLASS.group }, () => [heading(item.label), ...entries(item.items, shared)]);
    case 'submenu':
      return h(MenuSub as never, { key }, () => [
        h(MenuSubTrigger as never, { class: CLASS.item, disabled: item.disabled }, () => row(item, shared, () => h('span', { ref: asRef(mountNext) }))),
        h(MenuSubContent as never, { class: CLASS.menu }, () => entries(item.items, shared)),
      ]);
    case 'checkbox':
      return h(
        MenuCheckboxItem as never,
        {
          key,
          class: CLASS.item,
          value: menuKey(item),
          label: item.label,
          disabled: item.disabled,
          checked: item.checked,
          defaultChecked: item.defaultChecked,
          closeOnSelect: item.closeOnSelect,
          'onUpdate:checked': (next: boolean) => item.onCheckedChange?.(next),
        },
        () => row(item, shared, checked),
      );
    case 'radio':
      return h(MenuRadioGroup as never, { key, class: CLASS.group, value: item.value, defaultValue: item.defaultValue, 'onUpdate:value': (next: string) => item.onChange?.(next) }, () => [
        heading(item.label),
        ...item.options.map((option) =>
          h(MenuRadioItem as never, { key: option.value, class: CLASS.item, value: option.value, label: option.label, disabled: option.disabled, closeOnSelect: item.closeOnSelect }, () => row(option, shared, checked)),
        ),
      ]);
    default: {
      const props = {
        key,
        class: item.tone === 'danger' ? CLASS.danger : CLASS.item,
        value: menuKey(item),
        label: item.label,
        disabled: item.disabled,
        closeOnSelect: item.closeOnSelect,
        onSelect: (event: Event) => chooseItem(item, event, shared.choose),
      };
      return item.href === undefined || item.disabled
        ? h(MenuItem as never, props, () => row(item, shared))
        : h(MenuItem as never, props, { render: ({ props: given }: { props: object }) => drawLink(shared.link, { ...given, href: safeHref(item.href), target: item.target }, () => row(item, shared)) });
    }
  }
}

const menuProps = { ...openProps, items: { type: Array as PropType<readonly MenuEntry[]>, required: true as const }, disabled: Boolean, linkAs: [Object, Function] as PropType<Component> };
const menuEmits = { 'update:open': (_open: boolean) => true, select: (_value: string, _item: MenuActionEntry) => true };
/** `trigger` is the app's own button, or the area of a ContextMenu. `item` draws a row's label in the app's own way. */
type MenuSlots = MaybeSlots<{ trigger: TriggerSlot; item: { item: MenuItemContent } }>;

/** Actions and settings from a button. */
export const DropdownMenu = /* @__PURE__ */ defineComponent({
  name: 'FsDropdownMenu',
  inheritAttrs: false,
  props: { ...menuProps, ...placeProps },
  emits: menuEmits,
  slots: Object as MenuSlots,
  setup: (props, { slots, emit, attrs }) => () =>
    h(Menu as never, { open: props.open, defaultOpen: props.defaultOpen, 'onUpdate:open': (open: boolean) => emit('update:open', open) }, () => [
      drawTrigger(MenuTrigger, slots.trigger, { disabled: props.disabled || undefined }),
      h(MenuContent as never, { ...attrs, ...placed({ ...props, align: props.align ?? 'start' }), class: [CLASS.menu, attrs['class']] }, () =>
        entries(props.items, { choose: (value, item) => emit('select', value, item), label: slots.item as Shared['label'], link: props.linkAs }),
      ),
    ]),
});

/** The same menu at the pointer, on a right click, a long press, or Shift+F10 on an area that takes focus. */
export const ContextMenu = /* @__PURE__ */ defineComponent({
  name: 'FsContextMenu',
  inheritAttrs: false,
  props: menuProps,
  emits: menuEmits,
  slots: Object as MenuSlots,
  setup: (props, { slots, emit, attrs }) => () =>
    h(Menu as never, { open: props.open, defaultOpen: props.defaultOpen, 'onUpdate:open': (open: boolean) => emit('update:open', open) }, () => [
      drawTrigger(MenuContextTrigger, slots.trigger, { disabled: props.disabled || undefined }),
      h(MenuContent as never, { ...attrs, class: [CLASS.menu, attrs['class']] }, () => entries(props.items, { choose: (value, item) => emit('select', value, item), label: slots.item as Shared['label'], link: props.linkAs })),
    ]),
});
