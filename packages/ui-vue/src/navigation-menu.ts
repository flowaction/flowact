import { mountChevron, type NavigationLink as Link, type NavigationMenuItem as Item, type NavigationMenuMessages } from '@flowact/ui';
import { adoptWith, hasPanel, holdsPage, navigate, NAVIGATION_CLASS as CLASS, NAVIGATION_MESSAGES, NAVIGATION_STYLE, navigationKey, navigationTop, watchNarrow, safeHref } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import {
  NavigationMenu as Root,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem as Entry,
  NavigationMenuLink as Anchor,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from '@ui-sdk/vue/navigation-menu';
import { type Component, defineComponent, h, inject, type InjectionKey, onBeforeUnmount, onMounted, type PropType, provide, ref as box } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { asRef } from './dialog.ts';
import { type IconSource, itemIcon, useStyle } from './item-icon.ts';
import { drawLink } from './menu.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type NavigationLink = Link<IconSource>;
export type NavigationMenuItem = Item<IconSource>;

const Around: InjectionKey<{ readonly value: string | null | undefined; readonly linkAs: Component | undefined; go: (value: string, event: Event) => void }> = Symbol('fs-navigation');
const adopt = adoptWith(...NAVIGATION_STYLE);

/** A link of a panel the app draws. Following it closes the panel. Its slot stands in for `label` and `description`. */
export const NavigationMenuLink = /* @__PURE__ */ defineComponent({
  name: 'FsNavigationMenuLink',
  props: {
    href: { type: String, required: true },
    value: String,
    label: String,
    description: String,
    icon: [String, Object, Function] as PropType<IconSource>,
    target: String,
    /** A router's link. */
    as: [Object, Function] as PropType<Component>,
    /** One of the row itself. */
    top: Boolean,
  },
  setup(props, { slots }) {
    const around = inject(Around, undefined);
    return () => {
      const key = props.value ?? props.href;
      const link = props.as ?? around?.linkAs;
      const children = () => [
        itemIcon(props.icon),
        slots['default']?.() ?? (props.top ? props.label : h('span', { class: CLASS.text }, [props.label, props.description === undefined ? null : h('span', { class: CLASS.description }, props.description)])),
      ];
      const own = {
        href: safeHref(props.href),
        target: props.target,
        current: key === around?.value,
        ...(props.top && navigationTop),
        class: props.top ? CLASS.trigger : CLASS.link,
        onClick: (event: Event) => event.defaultPrevented || navigate(event, key, around?.go),
      };
      return h(Anchor as never, own, link ? { render: ({ props: given }: { props: object }) => drawLink(link, given, children) } : children);
    };
  },
});

/** The `panel` slot is what the panel of an item with `panel` shows. */
export const NavigationMenu = /* @__PURE__ */ defineComponent({
  name: 'FsNavigationMenu',
  props: {
    items: { type: Array as PropType<readonly NavigationMenuItem[]>, required: true },
    label: { type: String, required: true },
    value: { type: String as PropType<string | null>, default: undefined },
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    collapseBelow: { type: Number, default: 640 },
    openOnHover: { type: Boolean, default: true },
    delay: Number,
    closeDelay: Number,
    align: String as PropType<'start' | 'center' | 'end'>,
    indicator: Boolean,
    messages: Object as PropType<Partial<NavigationMenuMessages>>,
    /** A router's link, for every address. */
    linkAs: [Object, Function] as PropType<Component>,
  },
  emits: { navigate: (_value: string, _event: Event) => true },
  slots: Object as MaybeSlots<{ panel: { item: NavigationMenuItem } }>,
  setup(asked, { slots, emit }) {
    const props = useInLanguage('navigationMenu', asked);
    const narrow = box(false);
    let stop = () => {};
    onMounted(() => (stop = watchNarrow(props.collapseBelow, (next) => (narrow.value = next))));
    onBeforeUnmount(() => stop());
    useStyle(NAVIGATION_STYLE);
    provide(Around, {
      get value() {
        return props.value;
      },
      get linkAs() {
        return props.linkAs;
      },
      go: (value, event) => emit('navigate', value, event),
    });
    const links = (item: NavigationMenuItem) =>
      h('div', { class: CLASS.body }, [
        item.links && h('ul', { class: CLASS.links, 'data-columns': item.columns }, item.links.map((link) => h('li', { key: navigationKey(link) }, h(NavigationMenuLink, link as never)))),
        item.panel ? slots.panel?.({ item }) : null,
      ]);
    const top = (item: NavigationMenuItem) => h(NavigationMenuLink, { href: item.href ?? '', value: navigationKey(item), label: item.label, icon: item.icon, target: item.target, top: true } as never);
    const entry = (item: NavigationMenuItem) => {
      if (!hasPanel(item)) return item.href !== undefined && !item.disabled ? top(item) : h('button', { type: 'button', ...navigationTop, class: CLASS.trigger, disabled: true }, [itemIcon(item.icon), item.label]);
      const linked = item.href !== undefined;
      const own = { ...navigationTop, ...holdsPage(item, props.value), class: CLASS.trigger, ...(linked && { 'aria-label': (props.messages?.more ?? NAVIGATION_MESSAGES.more)(item.label), 'data-icon': '' }) };
      const inside = () => [...(linked ? [] : [itemIcon(item.icon), item.label]), h('span', { class: CLASS.chevron, ref: asRef(mountChevron) })];
      return [
        linked ? top(item) : null,
        ...(narrow.value ? [h('details', { class: CLASS.fold }, [h('summary', own, inside()), links(item)])] : [h(NavigationMenuTrigger as never, own, inside), h(NavigationMenuContent as never, { class: CLASS.content }, () => links(item))]),
      ];
    };
    return () =>
      h(
        Root as never,
        {
          openOnHover: props.openOnHover,
          delay: props.delay,
          closeDelay: props.closeDelay,
          orientation: narrow.value ? 'vertical' : props.orientation,
          'aria-label': props.label,
          class: [CLASS.root, narrow.value && 'is-narrow'],
        },
        () => [
          h(NavigationMenuList as never, { class: CLASS.list }, () => props.items.map((item) => h(Entry as never, { key: navigationKey(item), value: navigationKey(item), class: CLASS.item }, () => entry(item)))),
          props.indicator && !narrow.value ? h(NavigationMenuIndicator as never, { class: CLASS.indicator }) : null,
          narrow.value ? null : h(NavigationMenuViewport as never, { class: CLASS.viewport, sideOffset: 8, ...(props.align && { align: props.align }), ref: (el: unknown) => adopt((el as { $el?: Element } | null)?.$el) }),
        ],
      );
  },
});
