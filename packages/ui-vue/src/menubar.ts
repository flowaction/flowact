import type { MenuActionEntry, MenubarMenu, MenuItemContent } from '@flowact/ui';
import { MENU_CLASS, MENUBAR_STYLE, menubarTrigger } from '@flowact/ui/internal';
import { Menu, MenuContent, MenuTrigger } from '@ui-sdk/vue/menu';
import { Menubar as Root } from '@ui-sdk/vue/menubar';
import { type Component, defineComponent, h, type PropType } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { useStyle } from './item-icon.ts';
import { entries, type Shared } from './menu.ts';
import { placed } from './popover.ts';

/** The menus of an application in a row. The `item` slot draws a row's label in the app's own way. */
export const Menubar = /* @__PURE__ */ defineComponent({
  name: 'FsMenubar',
  props: {
    menus: { type: Array as PropType<readonly MenubarMenu[]>, required: true },
    label: { type: String, required: true },
    orientation: String as PropType<'horizontal' | 'vertical'>,
    loop: { type: Boolean, default: true },
    disabled: Boolean,
    linkAs: [Object, Function] as PropType<Component>,
  },
  emits: { select: (_value: string, _item: MenuActionEntry) => true },
  slots: Object as MaybeSlots<{ item: { item: MenuItemContent } }>,
  setup(props, { slots, emit }) {
    useStyle(MENUBAR_STYLE);
    return () =>
      h(Root as never, { class: 'fs-menubar', 'aria-label': props.label, orientation: props.orientation, loop: props.loop, disabled: props.disabled }, () =>
        props.menus.map((menu, key) =>
          h(Menu as never, { key }, () => [
            h(MenuTrigger as never, { ...menubarTrigger, class: 'fs-btn', disabled: menu.disabled ?? false }, () => menu.label),
            h(MenuContent as never, { class: MENU_CLASS.menu, ...placed({ align: 'start' }) }, () => entries(menu.items, { choose: (value, item) => emit('select', value, item), label: slots.item as Shared['label'], link: props.linkAs })),
          ]),
        ),
      );
  },
});
