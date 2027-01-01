import type { TabItem as Item, TabNavItem as NavItem } from '@flowact/ui';
import { mountTabNav, pressTabLink, tabLinkAttrs, tabsAttrs, tabsClass } from '@flowact/ui/internal';
import { Tabs as TabsRoot, TabsList, TabsPanel, TabsTab } from '@ui-sdk/vue/tabs';
import { computed, defineComponent, h, inject, type InjectionKey, onBeforeUnmount, onMounted, type PropType, provide, ref as box, type Ref } from 'vue';
import { type IconSource, itemIcon } from './item-icon.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type TabItem = Item<IconSource>;
export type TabNavItem = NavItem<IconSource>;

const Kept: InjectionKey<Ref<boolean>> = Symbol('fs-tabs');
const look = { label: { type: String, required: true as const }, variant: String as PropType<'pill' | 'underline'>, size: String as PropType<'sm' | 'md'> };
const lookOf = (props: { label: string; variant?: 'pill' | 'underline' | undefined; size?: 'sm' | 'md' | undefined }) => tabsAttrs({ label: props.label, ...(props.variant && { variant: props.variant }), ...(props.size && { size: props.size }) });
const content = (item: TabItem) => [itemIcon(item.icon), item.label, item.count === undefined ? null : h('span', { class: 'fs-tab-count' }, String(item.count))];

/** The row of tabs from `items`, and a `TabPanel` for each in the default slot. */
export const Tabs = /* @__PURE__ */ defineComponent({
  name: 'FsTabs',
  props: {
    items: { type: Array as PropType<readonly TabItem[]>, required: true },
    modelValue: { type: String as PropType<string | null>, default: undefined },
    defaultValue: String,
    orientation: { type: String as PropType<'horizontal' | 'vertical'>, default: 'horizontal' },
    activation: { type: String as PropType<'automatic' | 'manual'>, default: 'automatic' },
    keepMounted: Boolean,
    loop: { type: Boolean, default: true },
    ...look,
  },
  emits: { 'update:modelValue': (_value: string) => true },
  setup(props, { slots, emit }) {
    provide(Kept, computed(() => props.keepMounted));
    const root = box<{ $el: HTMLElement }>();
    let stop = () => {};
    onMounted(() => (stop = mountTabNav(root.value?.$el.querySelector('[role=tablist]') as HTMLElement)));
    onBeforeUnmount(() => stop());
    return () =>
      h(
        TabsRoot as never,
        {
          ref: root,
          class: tabsClass(props.orientation),
          orientation: props.orientation,
          activation: props.activation,
          loop: props.loop,
          modelValue: props.modelValue,
          defaultValue: props.defaultValue,
          'onUpdate:modelValue': (next: string | null) => next !== null && emit('update:modelValue', next),
        },
        () => [
          h(TabsList as never, { class: 'fs-tabs', ...lookOf(props) }, () => props.items.map((item) => h(TabsTab as never, { key: item.value, value: item.value, disabled: item.disabled ?? false, class: 'fs-tab' }, () => content(item)))),
          slots['default']?.(),
        ],
      );
  },
});

export const TabPanel = /* @__PURE__ */ defineComponent({
  name: 'FsTabPanel',
  props: { value: { type: String, required: true } },
  setup(props, { slots }) {
    const kept = inject(Kept, box(false));
    return () => h(TabsPanel as never, { value: props.value, keepMounted: kept.value, class: 'fs-tab-panel' }, () => slots['default']?.());
  },
});

export const TabNav = /* @__PURE__ */ defineComponent({
  name: 'FsTabNav',
  props: { items: { type: Array as PropType<readonly TabNavItem[]>, required: true }, value: { type: String as PropType<string | null>, default: null }, ...look },
  emits: { navigate: (_value: string, _event: MouseEvent) => true },
  setup(props, { emit }) {
    const nav = box<HTMLElement>();
    let stop = () => {};
    onMounted(() => (stop = mountTabNav(nav.value as HTMLElement)));
    onBeforeUnmount(() => stop());
    return () =>
      h(
        'nav',
        { class: 'fs-tabs', ref: nav, ...lookOf(props) },
        props.items.map((item) => h('a', { key: item.value, class: 'fs-tab', ...tabLinkAttrs(item, props.value), onClick: (event: MouseEvent) => pressTabLink(event, item, (value) => emit('navigate', value, event)) } as never, content(item) as never)),
      );
  },
});
