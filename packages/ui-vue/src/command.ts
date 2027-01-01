import { buttonAttrs, type CommandEntry, type CommandItem as Item, type CommandMessages, type CommandProps } from '@flowact/ui';
import { COMMAND_CLASS as CLASS, COMMAND_MESSAGES, commandRows, commandStatus, listenShortcut, MENU_CLASS, mountCommand, mountNext, mountPrevious, mountSearch, mountSvg, runCommand, safeHref } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { matchesShortcut } from '@ui-sdk/core';
import {
  Command as Root,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  CommandStatus,
  createCommandController,
} from '@ui-sdk/vue/command';
import { type Component, computed, defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref as box, type VNodeChild } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { asRef, Dialog, maybe, type TriggerSlot } from './dialog.ts';
import { drawLink } from './menu.ts';

interface Drawn {
  label: ((scope: { item: Item }) => VNodeChild) | undefined;
  link: Component | undefined;
}
const rows = (items: readonly CommandEntry[], shared: Drawn): VNodeChild[] =>
  items.map((entry, key) =>
    entry.type === 'separator'
      ? h(CommandSeparator as never, { key, class: MENU_CLASS.separator })
      : entry.type === 'group'
        ? h(CommandGroup as never, { key, class: MENU_CLASS.group }, () => [h(CommandGroupLabel as never, { class: MENU_CLASS.groupLabel }, () => entry.label), ...rows(entry.items, shared)])
        : row(entry, shared),
  );
function row(item: Item, { label, link }: Drawn): VNodeChild {
  const own = { key: item.value, value: item.value, label: item.label, disabled: item.disabled, shortcut: item.shortcut, keywords: item.keywords && [...item.keywords], class: CLASS.item };
  const inside = () => [
    item.icon === undefined ? null : h('span', { class: MENU_CLASS.icon, ref: asRef(mountSvg(item.icon)) }),
    h('span', { class: MENU_CLASS.label }, [label ? label({ item }) : h(CommandItemText as never), item.description === undefined ? null : h('span', { class: 'fs-item-desc' }, item.description)]),
    item.shortcut === undefined ? null : h(CommandShortcut as never, { class: MENU_CLASS.shortcut, 'aria-hidden': 'true' }),
    item.items ? h('span', { class: MENU_CLASS.end, ref: asRef(mountNext) }) : null,
  ];
  return h(CommandItem as never, own, item.href === undefined || item.disabled ? inside : { render: ({ props: given }: { props: object }) => drawLink(link, { ...given, href: safeHref(item.href), target: item.target }, inside) });
}

const commandProps = {
  items: { type: Array as PropType<readonly CommandEntry[]>, required: true as const },
  emptyItems: Array as PropType<readonly CommandEntry[]>,
  label: { type: String, required: true as const },
  // `@select`, as a prop: an event throws away the promise a handler returns.
  onSelect: Function as PropType<(value: string, item: Item) => unknown>,
  /** `v-model:query`. */
  query: String,
  defaultQuery: String,
  /** `v-model:pages`. */
  pages: Array as PropType<readonly string[]>,
  defaultPages: Array as PropType<readonly string[]>,
  filter: { type: [String, Boolean, Function] as PropType<NonNullable<CommandProps['filter']>>, default: undefined },
  status: String as PropType<'idle' | 'loading' | 'error'>,
  /** `@load-more`, as a prop: the list asks for more only when somebody answers. */
  onLoadMore: Function as PropType<() => void>,
  loop: { type: Boolean, default: true },
  messages: Object as PropType<Partial<CommandMessages>>,
  /** A router's link, for the rows with an `href`. */
  linkAs: [Object, Function] as PropType<Component>,
};
const commandEmits = { 'update:query': (_query: string) => true, 'update:pages': (_pages: string[]) => true };

/** A search field over a list of actions and pages that stays open. In a window of its own it is `CommandDialog`. */
export const Command = /* @__PURE__ */ defineComponent({
  name: 'FsCommand',
  props: commandProps,
  emits: commandEmits,
  /** `item` draws the label of a row, `footer` a line under the list. */
  slots: Object as MaybeSlots<{ item: { item: Item }; footer: object }>,
  setup(asked, { slots, emit }) {
    const props = useInLanguage('command', asked);
    const controller = createCommandController();
    return () => {
      const words = { ...COMMAND_MESSAGES, ...props.messages };
      const back = () =>
        h('button', { ...buttonAttrs({ variant: 'ghost', size: 'xs', label: words.back }), class: 'fs-btn', onClick: () => (controller.pop(), controller.focus()) }, h('span', { class: 'fs-icon fs-icon-slot', ref: asRef(mountPrevious) }));
      return h(
        Root as never,
        {
          class: CLASS.root,
          items: props.items,
          emptyItems: props.emptyItems,
          query: props.query,
          defaultQuery: props.defaultQuery,
          pages: props.pages,
          defaultPages: props.defaultPages,
          filter: props.filter,
          status: props.status,
          onLoadMore: props.onLoadMore,
          loop: props.loop,
          controller,
          'onUpdate:query': (next: string) => emit('update:query', next),
          'onUpdate:pages': (next: string[]) => emit('update:pages', next),
          onAction: (value: string) => runCommand({ items: props.items, ...(props.emptyItems && { emptyItems: props.emptyItems }) }, value, props.onSelect),
        },
        ({ state }: { state: { page: string | null } }) => [
          h('div', { class: CLASS.head, ref: asRef(mountCommand) }, [
            state.page === null ? h('span', { key: 'search', class: 'fs-icon fs-icon-slot', ref: asRef(mountSearch) }) : back(),
            h(CommandInput as never, { class: CLASS.input, 'aria-label': props.label, placeholder: words.placeholder }),
          ]),
          h(CommandStatus as never, { class: CLASS.status }, () => [props.status === 'loading' ? h('span', { class: 'fs-spinner', 'data-size': 'sm', 'aria-hidden': 'true' }) : null, commandStatus(props.status, props.messages)]),
          props.status === 'error' || props.status === 'loading' ? null : h(CommandEmpty as never, { class: CLASS.status }, () => words.empty),
          h(CommandList as never, { class: CLASS.list }, ({ state: list }: { state: { items: unknown } }) => rows(commandRows(list.items), { label: slots.item as Drawn['label'], link: props.linkAs })),
          h('div', { class: CLASS.foot }, slots.footer?.({})),
        ],
      );
    };
  },
});

/** A Command in a window, from a shortcut or the button in its `trigger` slot. */
export const CommandDialog = /* @__PURE__ */ defineComponent({
  name: 'FsCommandDialog',
  inheritAttrs: false,
  props: { ...commandProps, open: maybe, defaultOpen: Boolean, shortcut: { type: [String, Boolean] as PropType<string | false>, default: 'mod+k' }, closeOnSelect: { type: Boolean, default: true } },
  emits: { ...commandEmits, 'update:open': (_open: boolean) => true },
  slots: Object as MaybeSlots<{ trigger: TriggerSlot; item: { item: Item }; footer: object }>,
  setup(props, { slots, emit, attrs }) {
    const own = box(props.defaultOpen);
    const shows = computed(() => props.open ?? own.value);
    const change = (next: boolean) => {
      own.value = next;
      emit('update:open', next);
    };
    let stop = () => {};
    onMounted(() => (stop = listenShortcut(() => props.shortcut, matchesShortcut, () => change(!shows.value))));
    onBeforeUnmount(() => stop());
    const run = (value: string, item: Item, own?: unknown) => {
      const result = props.onSelect?.(value, item);
      if (props.closeOnSelect) void Promise.all([own, result]).then(() => change(false), () => {});
      return result;
    };
    return () => {
      const { open: _open, defaultOpen: _defaultOpen, shortcut: _shortcut, closeOnSelect: _closeOnSelect, ...rest } = props;
      const inner = { ...attrs, ...rest, onSelect: run, 'onUpdate:query': (next: string) => emit('update:query', next), 'onUpdate:pages': (next: string[]) => emit('update:pages', next) };
      const { trigger, ...others } = slots;
      return h(
        Dialog,
        { open: shows.value, 'onUpdate:open': change, title: props.label, hideTitle: true, closeButton: false, initialFocus: '[role=combobox]' },
        { ...(trigger && { trigger }), default: () => h(Command, inner as never, others as never) } as never,
      );
    };
  },
});
