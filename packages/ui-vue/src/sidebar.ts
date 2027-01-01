import type { ButtonSize, ButtonVariant, SidebarAction, SidebarEntry as Entry, SidebarGroup as Group, SidebarItem as Item, SidebarMessages, SidebarState } from '@flowact/ui';
import { entryKey, flyoutEntries, isCurrent, isExpanded, mountMore, mountNext, mountSidebar, mountSvg, pressSidebarItem, railAttrs, shellAttrs, SIDEBAR_CLASS as CLASS, SIDEBAR_ICON, SIDEBAR_MESSAGES, SIDEBAR_WIDTH, sidebarName, sidebarRowAttrs, sidebarState, SKELETON_ROWS } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { matchesShortcut } from '@ui-sdk/core';
import { type Component, computed, defineComponent, h, inject, type InjectionKey, onBeforeUnmount, onMounted, type PropType, provide, ref as box, useId, type VNodeChild } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { IconButton } from './button.ts';
import { asRef, maybe, Sheet } from './dialog.ts';
import { type IconSource, itemIcon } from './item-icon.ts';
import { drawLink, DropdownMenu } from './menu.ts';
import { Skeleton } from './parts.ts';
import { Tooltip } from './popover.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type SidebarItem = Item<IconSource>;
export type SidebarGroup = Group<IconSource>;
export type SidebarEntry = Entry<IconSource>;
type Go = (item: Item<unknown>, event: Event) => void;
type Given = { trigger: (given: object) => VNodeChild };

interface Around {
  side: 'start' | 'end';
  readonly state: SidebarState;
  readonly label: string;
  controls: string;
  toggle: () => void;
  outer: Around | undefined;
}
const AroundKey: InjectionKey<Around> = Symbol('fs-sidebar');

const glyph = (mount: (el: Element | null) => void) => h('span', { class: 'fs-icon fs-icon-slot', ref: asRef(mount) });
const chevron = () => h('span', { class: CLASS.chevron, ref: asRef(mountNext) });
const action = (one: SidebarAction) => {
  const button = (given: object = {}) => h(IconButton, { ...given, label: one.label, variant: 'ghost', size: 'xs', onPress: () => one.onPress?.() } as never, () => glyph(one.icon === undefined ? mountMore : mountSvg(one.icon)));
  return h('span', { class: one.quiet ? CLASS.quiet : CLASS.action }, [one.items ? h(DropdownMenu, { items: one.items }, { trigger: button } as Given as never) : button()]);
};

/** Beside icons alone, the rows under a row stand in a menu. */
const Flyout = /* @__PURE__ */ defineComponent({
  props: { item: { type: Object as PropType<SidebarItem>, required: true }, current: Boolean, away: { type: String as PropType<'start' | 'end'>, required: true }, go: { type: Function as PropType<Go>, required: true }, linkAs: [Object, Function] as PropType<Component> },
  setup(props, { slots }) {
    const open = box(false);
    const items = () => flyoutEntries(props.item, (one, event) => (props.go(one, event), (open.value = false)));
    const button = (given: object) => h('button', { ...given, type: 'button', class: CLASS.row, 'aria-current': props.current ? 'page' : undefined }, slots['default']?.());
    return () =>
      h('div', { class: 'fs-side-line' }, [
        h(
          DropdownMenu,
          { open: open.value, 'onUpdate:open': (next: boolean) => (open.value = next), side: props.away, items: items(), ...(props.linkAs && { linkAs: props.linkAs }) },
          { trigger: (given: object) => h(Tooltip, { ...given, text: sidebarName(props.item), purpose: 'name', side: props.away, delay: 0 }, { trigger: button } as Given as never) } as Given as never,
        ),
      ]);
  },
});

const isRowless = (entry: SidebarEntry): boolean => entry.type === 'separator' || entry.type === 'group';

export const Sidebar = /* @__PURE__ */ defineComponent({
  name: 'FsSidebar',
  props: {
    items: { type: Array as PropType<readonly SidebarEntry[]>, required: true },
    label: { type: String, required: true },
    value: { type: String as PropType<string | null>, default: undefined },
    side: { type: String as PropType<'start' | 'end'>, default: 'start' },
    variant: String as PropType<'plain' | 'floating' | 'inset'>,
    collapse: String as PropType<'icon' | 'hide' | 'none'>,
    /** `v-model:open`. */
    open: maybe,
    defaultOpen: { type: Boolean, default: true },
    /** `v-model:expanded`. */
    expanded: Object as PropType<Readonly<Record<string, boolean>>>,
    defaultExpanded: Object as PropType<Readonly<Record<string, boolean>>>,
    resizable: Boolean,
    /** `v-model:width`. */
    width: Number,
    defaultWidth: Number,
    minWidth: Number,
    maxWidth: Number,
    sheetBelow: Number,
    shortcut: { type: [String, Boolean] as PropType<string | false>, default: undefined },
    loading: Boolean,
    messages: Object as PropType<Partial<SidebarMessages>>,
    /** A router's link, for every row with an `href`. */
    linkAs: [Object, Function] as PropType<Component>,
  },
  emits: {
    navigate: (_value: string, _event: Event) => true,
    'update:open': (_open: boolean) => true,
    'update:expanded': (_expanded: Record<string, boolean>) => true,
    'update:width': (_width: number) => true,
  },
  /** `default` stands beside the sidebar. `header` and `footer` stay in place, and `extra` scrolls after the last row. */
  slots: Object as MaybeSlots<{ default: object; header: SidebarState; footer: SidebarState; extra: SidebarState }>,
  setup(asked, { slots, emit }) {
    const props = useInLanguage('sidebar', asked);
    const id = useId();
    const words = computed(() => ({ ...SIDEBAR_MESSAGES, ...props.messages }));
    const ownOpen = box(props.defaultOpen);
    const ownExpanded = box(props.defaultExpanded);
    const ownWidth = box(props.defaultWidth ?? SIDEBAR_WIDTH);
    const narrow = box(false);
    const sheet = box(false);
    const isOpen = computed(() => props.open ?? ownOpen.value);
    const chosen = computed(() => props.expanded ?? ownExpanded.value);
    const size = computed(() => ({ width: props.width ?? ownWidth.value, minWidth: props.minWidth, maxWidth: props.maxWidth }));
    const icons = computed(() => !narrow.value && sidebarState({ open: isOpen.value, collapse: props.collapse }) === 'icon');

    const change = (next: boolean) => {
      ownOpen.value = next;
      emit('update:open', next);
    };
    const toggle = () => {
      if (narrow.value) sheet.value = !sheet.value;
      else if (props.collapse !== 'none') change(!isOpen.value);
    };
    const fold = (key: string, next: boolean) => {
      const all = { ...chosen.value, [key]: next };
      ownExpanded.value = all;
      emit('update:expanded', all);
    };
    const go: Go = (item, event) => {
      if (pressSidebarItem(item, event, (value, press) => emit('navigate', value, press))) sheet.value = false;
    };

    const shell = box<HTMLElement>();
    let stop = () => {};
    onMounted(() => {
      stop = mountSidebar(
        shell.value!,
        {
          read: () => ({ ...size.value, side: props.side, collapse: props.collapse, open: isOpen.value, shortcut: props.shortcut, sheetBelow: props.sheetBelow }),
          narrow: (next) => {
            narrow.value = next;
            if (!next) sheet.value = false;
          },
          toggle,
          open: change,
          resize: (next) => {
            ownWidth.value = next;
            emit('update:width', next);
          },
        },
        matchesShortcut,
      );
    });
    onBeforeUnmount(() => stop());

    provide(AroundKey, {
      side: props.side,
      get state() {
        return { open: narrow.value ? sheet.value : isOpen.value, narrow: narrow.value };
      },
      get label() {
        return words.value.toggle;
      },
      controls: id,
      toggle,
      outer: inject(AroundKey, undefined),
    });

    const row = (item: SidebarItem): VNodeChild => {
      const current = isCurrent(item, props.value, icons.value);
      const away = props.side === 'end' ? 'start' : 'end';
      const folds = item.items !== undefined && !icons.value;
      const shows = folds && isExpanded(item, props.value, chosen.value);
      const linked = item.href !== undefined;
      const inside = () => [
        item.icon !== undefined ? itemIcon(item.icon) : icons.value ? h('span', { class: CLASS.letter, 'aria-hidden': 'true' }, item.label.slice(0, 1)) : null,
        icons.value ? null : h('span', { class: CLASS.text }, item.label),
        item.badge === undefined ? null : h('span', { class: CLASS.badge }, String(item.badge)),
        folds && !linked ? chevron() : null,
      ];
      if (icons.value && item.items && !item.disabled) return h(Flyout, { item, current, away, go, ...(props.linkAs && { linkAs: props.linkAs }) }, inside);
      const press = (event: Event) => {
        if (item.disabled) return event.preventDefault();
        if (folds && !linked) fold(item.value, !shows);
        go(item, event);
      };
      const own = { ...sidebarRowAttrs(item, current), class: CLASS.row, onClick: press, ...(folds && !linked && { 'aria-expanded': shows, 'aria-controls': shows ? `${id}-${item.value}` : undefined }) };
      const element = (given: object = {}) => (linked ? drawLink(item.disabled ? undefined : props.linkAs, { ...given, ...own }, inside) : h('button', { ...given, ...own } as never, inside() as never));
      return [
        h('div', { class: 'fs-side-line' }, [
          icons.value ? h(Tooltip, { text: sidebarName(item), purpose: 'name', side: away, delay: 0 }, { trigger: element } as Given as never) : element(),
          folds && linked ? h(IconButton, { label: words.value.expand(item.label), variant: 'ghost', size: 'xs', class: CLASS.fold, 'aria-expanded': shows, onPress: () => fold(item.value, !shows) } as never, chevron) : null,
          !icons.value && item.action ? action(item.action) : null,
        ]),
        shows ? list(item.items!, `${id}-${item.value}`) : null,
      ];
    };
    const list = (rows: readonly SidebarItem[], listId?: string) => h('ul', { class: CLASS.list, id: listId }, rows.map((item) => h('li', { key: item.value, class: CLASS.item }, row(item) as never)));
    const group = (entry: SidebarGroup, at: string) => {
      const key = entry.value ?? entry.label;
      const shows = icons.value || isExpanded(entry, props.value, chosen.value);
      const name = `${id}-${key}-label`;
      const label = entry.collapsible
        ? h('button', { type: 'button', class: CLASS.groupLabel, id: name, 'aria-expanded': shows, onClick: () => fold(key, !shows) }, [entry.label, chevron()])
        : h('div', { class: CLASS.groupLabel, id: name }, entry.label);
      return h('div', { key: at, class: CLASS.group, role: 'group', ...(icons.value ? { 'aria-label': entry.label } : { 'aria-labelledby': name }) }, [
        icons.value ? null : h('div', { class: CLASS.groupHead }, [label, entry.action ? action(entry.action) : null]),
        shows ? list(entry.items) : null,
      ]);
    };
    // Rows that follow each other outside a group are one list.
    const entries = () =>
      props.items.map((entry, index, all) => {
        const key = entryKey(entry, index);
        if (entry.type === 'separator') return h('div', { key, class: CLASS.separator });
        if (entry.type === 'group') return group(entry, key);
        if (index > 0 && !isRowless(all[index - 1]!)) return null;
        const end = all.findIndex((one, at) => at > index && isRowless(one));
        return h('div', { key }, [list(all.slice(index, end < 0 ? undefined : end) as SidebarItem[])]);
      });
    const contents = () => {
      const state = { open: !icons.value, narrow: narrow.value };
      const waiting = () => h('div', { class: CLASS.loading, role: 'status', 'aria-label': words.value.loading }, SKELETON_ROWS.map((one) => h('div', { key: one }, h(Skeleton, { style: { width: icons.value ? '100%' : `${one}%` } }))));
      return [
        h('div', { class: CLASS.head }, slots.header?.(state)),
        h('div', { class: CLASS.body }, [props.loading ? waiting() : entries(), slots.extra?.(state)]),
        h('div', { class: CLASS.foot }, slots.footer?.(state)),
      ];
    };
    const nav = (end?: VNodeChild) => h('nav', { class: CLASS.side, id, 'aria-label': props.label }, [contents(), end]);

    return () =>
      h('div', { ref: shell, class: CLASS.shell, ...shellAttrs({ side: props.side, variant: props.variant, collapse: props.collapse, sheetBelow: props.sheetBelow, open: isOpen.value, narrow: narrow.value }), style: { '--fs-side-width': `${size.value.width}px` } }, [
        narrow.value ? null : nav(props.resizable ? h('div', { class: CLASS.rail, tabindex: 0, ...railAttrs({ ...size.value, messages: props.messages, controls: id }) }) : null),
        h('div', { class: CLASS.main }, slots.default?.({})),
        narrow.value
          ? h(
              Sheet,
              { open: sheet.value, 'onUpdate:open': (next: boolean) => (sheet.value = next), title: props.label, hideTitle: true, side: props.side, size: 'sm', messages: { close: words.value.close } },
              { default: () => nav() },
            )
          : null,
      ]);
  },
});

const around = (side?: 'start' | 'end') => {
  let one = inject(AroundKey, undefined);
  while (side && one && one.side !== side) one = one.outer;
  return one;
};

/** Opens and closes the Sidebar it stands in, from anywhere in its content. With one inside another, `side` says which. */
export const SidebarTrigger = /* @__PURE__ */ defineComponent({
  name: 'FsSidebarTrigger',
  props: { side: String as PropType<'start' | 'end'>, label: String, variant: { type: String as PropType<ButtonVariant>, default: 'ghost' }, size: String as PropType<ButtonSize>, disabled: Boolean },
  emits: ['press'],
  setup(props, { slots, emit }) {
    const one = around(props.side);
    return () =>
      one
        ? h(
            IconButton,
            {
              label: props.label ?? one.label,
              variant: props.variant,
              ...(props.size && { size: props.size }),
              disabled: props.disabled,
              'aria-expanded': one.state.open,
              'aria-controls': one.controls,
              onPress: () => (one.toggle(), emit('press')),
            } as never,
            () => slots['default']?.() ?? glyph(mountSvg(SIDEBAR_ICON)),
          )
        : null;
  },
});

/** Whether the Sidebar around this shows whole, and whether it opens over the page. */
export const useSidebar = () => {
  const one = around();
  return { state: computed(() => one?.state ?? { open: true, narrow: false }), toggle: () => one?.toggle() };
};
