import { mountCheck, type TreeViewItem as Item, type TreeViewMessages, type TreeViewProps } from '@flowact/ui';
import { adoptWith, fromTreeValue, mountMinus, mountNext, mountTreeForm, TREE_VIEW_MESSAGES, TREE_VIEW_STYLE, toTreeValue, treeAnnouncement, treeClass, safeHref } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { createTreeController, Tree, TreeGroup, TreeItem, TreeItemCheckbox, TreeItemIndicator, TreeItemLabel } from '@ui-sdk/vue/tree';
import { defineComponent, h, onBeforeUnmount, onMounted, type PropType, ref as box, type VNode } from 'vue';
import { type IconSource, itemIcon, ref } from './item-icon.ts';

/** `icon` is SVG path data or trusted markup as text, or an icon component. */
export type TreeViewItem = Item<IconSource>;

const list = { type: Array as PropType<readonly string[]>, default: undefined };

const rows = (items: readonly TreeViewItem[], checkable: boolean, failed: string, off: boolean): VNode[] =>
  items.map((item) => {
    const row = () => [
      item.children ? h(TreeItemIndicator as never, { class: 'fs-tree-toggle' }, () => [h('span', { class: 'fs-tree-arrow', ref: ref(mountNext) }), h('span', { class: 'fs-spinner', 'data-size': 'sm' })]) : null,
      checkable ? h(TreeItemCheckbox as never, { class: 'fs-check' }, () => [h('span', { class: 'is-on', ref: ref(mountCheck) }), h('span', { class: 'is-mixed', ref: ref(mountMinus) })]) : null,
      itemIcon(item.icon),
      h('span', { class: 'fs-tree-text' }, item.label),
      item.children ? h('span', { class: 'fs-tree-failed' }, failed) : null,
    ];
    const link = { render: ({ props }: { props: object }) => h('a', { ...props, href: safeHref(item.href) }, row()) };
    return h(TreeItem as never, { key: item.value, value: item.value, label: item.label, branch: item.children !== undefined, disabled: item.disabled ?? false, class: 'fs-tree-item' }, () => [
      h(TreeItemLabel as never, { class: 'fs-item fs-tree-row' }, (item.href === undefined || item.disabled || off ? { default: row } : link) as never),
      item.children && item.children.length > 0 ? h(TreeGroup as never, { class: 'fs-tree-group' }, () => rows(item.children ?? [], checkable, failed, off)) : null,
    ]);
  });

/** `v-model` holds the selected values, `v-model:checked` the checked ones and `v-model:expanded` the open branches. */
export const TreeView = /* @__PURE__ */ defineComponent({
  name: 'FsTreeView',
  props: {
    items: { type: Array as PropType<readonly TreeViewItem[]>, required: true },
    label: { type: String, required: true },
    selection: { type: String as PropType<'single' | 'multiple' | 'none'>, default: 'single' },
    modelValue: list,
    defaultValue: list,
    activation: { type: String as PropType<'automatic' | 'manual'>, default: 'manual' },
    checkable: Boolean,
    checked: list,
    defaultChecked: list,
    checkStrategy: { type: String as PropType<NonNullable<TreeViewProps['checkStrategy']>>, default: 'leaf' },
    expanded: list,
    defaultExpanded: list,
    expandOnPress: { type: Boolean, default: true },
    loadChildren: Function as PropType<NonNullable<TreeViewProps['loadChildren']>>,
    current: { type: String as PropType<string | null>, default: undefined },
    disabled: Boolean,
    keepMounted: Boolean,
    size: String as PropType<'sm' | 'md'>,
    lines: Boolean,
    name: String,
    messages: Object as PropType<Partial<TreeViewMessages>>,
  },
  emits: {
    'update:modelValue': (_value: string[]) => true,
    'update:checked': (_checked: string[]) => true,
    'update:expanded': (_expanded: string[]) => true,
    /** A press or Enter, also on a link: call `event.preventDefault()` and hand the address to a router. */
    action: (_value: string, _event: Event | undefined) => true,
  },
  setup(asked, { emit }) {
    const props = useInLanguage('treeView', asked);
    const controller = createTreeController();
    const root = box<{ $el: HTMLElement }>();
    let stop = () => {};
    onMounted(() => {
      const el = root.value?.$el as HTMLElement;
      adoptWith(...TREE_VIEW_STYLE)(el);
      stop = mountTreeForm(
        el,
        () => ({ name: props.name, disabled: props.disabled, values: props.checkable ? controller.getChecked() : fromTreeValue(controller.getValue()) }),
        () => {
          if (props.checkable) controller.setChecked([...(props.defaultChecked ?? [])]);
          if (props.selection !== 'none') controller.setValue(toTreeValue(props.selection, props.defaultValue ?? []) ?? null);
        },
      );
    });
    onBeforeUnmount(() => stop());
    return () =>
      h(
        Tree as never,
        {
          ref: root,
          'aria-label': props.label,
          'data-size': props.size === 'md' ? undefined : props.size,
          class: treeClass(props.lines),
          items: props.items,
          mode: props.selection,
          modelValue: toTreeValue(props.selection, props.modelValue),
          defaultValue: toTreeValue(props.selection, props.defaultValue),
          activation: props.activation,
          checkable: props.checkable,
          checked: props.checked,
          defaultChecked: props.defaultChecked,
          checkStrategy: props.checkStrategy,
          expanded: props.expanded,
          defaultExpanded: props.defaultExpanded,
          expandOnPress: props.expandOnPress,
          loadChildren: props.loadChildren,
          current: props.current,
          disabled: props.disabled,
          keepMounted: props.keepMounted,
          controller,
          announcement: treeAnnouncement(props.messages),
          onAction: (value: string, { event }: { event?: Event }) => emit('action', value, event),
          'onUpdate:modelValue': (next: string | string[] | null) => emit('update:modelValue', fromTreeValue(next)),
          'onUpdate:checked': (next: string[]) => emit('update:checked', next),
          'onUpdate:expanded': (next: string[]) => emit('update:expanded', next),
        },
        () => rows(props.items, props.checkable, props.messages?.failed ?? TREE_VIEW_MESSAGES.failed, props.disabled),
      );
  },
});
