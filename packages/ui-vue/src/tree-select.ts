import { INNER_BUTTON, inputAttrs, mountChevron, mountClear, mountTreeSelect, TREE_SELECT_CLASS as CLASS, TREE_SELECT_MESSAGES, treeSelectAttrs, treeSelectExpanded, treeSelectTakes, treeSelectText, type FieldSize, type TreeSelectHandle, type TreeSelectMessages, type TreeSelectProps } from '@flowact/ui';
import { Input as LibInput } from '@ui-sdk/vue/input';
import { computed, defineComponent, h, type PropType, ref as signal, watch } from 'vue';
import { flag, formProps, given, useMounted } from './given.ts';
import { ref } from './item-icon.ts';
import { Popover } from './popover.ts';
import { TreeView, type TreeViewItem } from './tree-view.ts';

const list = { type: Array as PropType<readonly string[]>, default: undefined };

/** The class goes to the box, every other native attribute to the field. */
export const TreeSelect = defineComponent({
  name: 'FsTreeSelect',
  inheritAttrs: false,
  props: {
    items: { type: Array as PropType<readonly TreeViewItem[]>, required: true },
    modelValue: list,
    defaultValue: list,
    multiple: Boolean,
    checkStrategy: String as PropType<NonNullable<TreeSelectProps['checkStrategy']>>,
    leavesOnly: Boolean,
    labelFor: Function as PropType<(value: string) => string | undefined>,
    defaultExpanded: list,
    loadChildren: Function as PropType<NonNullable<TreeSelectProps['loadChildren']>>,
    lines: Boolean,
    clearable: Boolean,
    placeholder: String,
    size: String as PropType<FieldSize>,
    ...formProps,
    required: flag,
    invalid: Boolean,
    messages: Object as PropType<Partial<TreeSelectMessages>>,
  },
  emits: { 'update:modelValue': (_value: string[]) => true },
  setup(props, { attrs, emit }) {
    const kept = signal<readonly string[]>(props.defaultValue ?? []);
    const open = signal(false);
    const root = signal<HTMLElement>();
    const values = computed(() => props.modelValue ?? kept.value);
    const text = computed(() => treeSelectText(props, values.value));
    const put = (next: readonly string[]) => {
      kept.value = next;
      emit('update:modelValue', [...next]);
    };
    const show = (next: boolean) => void (open.value = next);
    const read = () => ({ values: values.value, text: text.value, open: open.value, name: props.name, form: props.form, required: props.required, readOnly: props.readOnly });
    let handle: TreeSelectHandle | undefined;
    useMounted((el) => {
      handle = mountTreeSelect(el, read, { open: show, reset: () => put(props.defaultValue ?? []) });
      return () => handle?.destroy();
    });
    watch(() => [read(), props.disabled], () => handle?.update(), { flush: 'post' });
    const input = () => root.value?.querySelector('input');
    const takes = (one: string) => treeSelectTakes(props, one);
    const anchor = { getBoundingClientRect: () => (root.value as HTMLElement).getBoundingClientRect() };

    return () => {
      const { items, multiple, checkStrategy, loadChildren, lines, messages, disabled, readOnly } = props;
      const { class: extra, ...rest } = attrs;
      const words = { ...TREE_SELECT_MESSAGES, ...messages };
      const now = values.value;
      const tree = () =>
        h(TreeView as never, {
          id: handle?.id,
          items,
          label: words.options,
          ...given({ checkStrategy, loadChildren, lines, messages }),
          defaultExpanded: treeSelectExpanded(items, now, props.defaultExpanded),
          ...(multiple
            ? { selection: 'none', checkable: true, checked: now, 'onUpdate:checked': put }
            : { modelValue: now, 'onUpdate:modelValue': (next: string[]) => next[0] !== undefined && takes(next[0]) && put(next), onAction: (one: string) => takes(one) && show(false), expandOnPress: props.leavesOnly }),
        });
      return h('div', { class: [CLASS.root, extra], ref: root }, [
        h('div', { class: CLASS.field, ...inputAttrs({ size: props.size }), 'data-readonly': readOnly ? '' : undefined }, [
          h(LibInput as never, { autocomplete: 'off', ...rest, ...treeSelectAttrs(open.value, props.invalid), ...given({ disabled }), readOnly: true, modelValue: text.value, placeholder: props.placeholder ?? words.placeholder, class: CLASS.input }),
          props.clearable && now.length > 0 && !disabled && !readOnly ? h('button', { type: 'button', class: 'fs-btn', ...INNER_BUTTON, 'data-icon': '', 'aria-label': words.clear, onClick: () => (put([]), input()?.focus()) }, h('span', { class: 'fs-select-chev', ref: ref(mountClear) })) : null,
          h('span', { class: 'fs-select-chev', ref: ref(mountChevron) }),
        ]),
        h(Popover as never, { open: open.value, 'onUpdate:open': show, anchor, width: 'trigger', align: 'start', finalFocus: input, 'aria-label': words.options, class: CLASS.popup }, { default: tree } as never),
      ]);
    };
  },
});
