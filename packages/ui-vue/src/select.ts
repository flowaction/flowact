import { ariaLabel, CLASS, type Item, type ManyValues, mountCheck, mountChevron, mountSelect, type OneValue, SELECT_MESSAGES, type SelectManyProps, type SelectOneProps } from '@flowact/ui';
import { adoptWith, chosenIcon, controlAttrs, given, labelOf, listRows, mountSvg, mountClose, SELECT_CSS } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Select as SelectRoot, SelectClear, SelectContent, SelectGroup, SelectGroupLabel, SelectItem, SelectItemIndicator, SelectSeparator, SelectTrigger, SelectValue } from '@ui-sdk/vue/select';
import { type DefineSetupFnComponent, defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue';

/** The shared props in Vue's idiom: `v-model`, `v-model:open` and events. */
type Vue<P, V, E> = Omit<P, keyof ManyValues | 'onOpenChange'> & { multiple?: P extends ManyValues ? true : false; modelValue?: V; defaultValue?: V; 'onUpdate:modelValue'?: (value: E) => void; 'onUpdate:open'?: (open: boolean) => void };
export type VueOne<P extends OneValue> = Vue<P, string | null, string | null>;
export type VueMany<P extends ManyValues> = Vue<P, readonly string[], string[]> & { multiple: true };

/** Vue turns an absent Boolean prop into false. Undefined leaves it to the field around the control. */
export const flag = { type: Boolean, default: undefined };
export const any = { type: null, default: undefined };
/** What both controls take. The types above say what each one is. */
export const SHARED = {
  items: { type: Array, required: true }, modelValue: any, defaultValue: any, multiple: flag, aria: Object, placeholder: String, size: String, disabled: flag, readOnly: flag, required: flag, invalid: flag,
  clearable: flag, name: String, form: String, labelFor: Function, open: flag, defaultOpen: flag, messages: Object,
} as const;

const adopt = adoptWith(SELECT_CSS);
/** A ref takes what the library component renders, which is an element. */
export const on = (mount: (el: Element | null | undefined) => void) => (el: unknown) => mount(((el as { $el?: Element } | null)?.$el ?? el) as Element | null);
export const drawIcon = (source: string | undefined) => source && h('span', { class: 'fs-item-icon', ref: on(mountSvg(source)) });

const drawItem = (item: Item) =>
  h(SelectItem as never, { key: item.value, class: CLASS.option, value: item.value, label: item.label, disabled: item.disabled ?? false }, () => [
    drawIcon(item.icon),
    h('span', { class: CLASS.optionLabel }, [item.label, item.description && h('span', { class: 'fs-item-desc' }, item.description)]),
    h('span', { class: CLASS.optionEnd }, [h(SelectItemIndicator as never, () => h('span', { ref: on(mountCheck) }))]),
  ]);

export const Select = /* @__PURE__ */ defineComponent({
  name: 'FsSelect',
  inheritAttrs: false,
  props: { ...SHARED, autoComplete: String, alignItemWithTrigger: flag, maxLabels: Number },
  emits: ['update:modelValue', 'update:open'],
  setup(asked, { emit, attrs }) {
    const raw = useInLanguage('select', asked);
    const props = raw as unknown as Omit<SelectManyProps, 'value'> & { modelValue?: unknown };
    const root = ref<HTMLElement>();
    let unmount = () => {};
    onMounted(() => {
      adopt(root.value);
      unmount = mountSelect(root.value as HTMLElement);
    });
    onBeforeUnmount(() => unmount());
    return () => {
      const { items, aria, placeholder, labelFor } = props;
      const words = { ...SELECT_MESSAGES, ...given(props.messages ?? {}) };
      const { class: extra, style, ...rest } = attrs;
      return h('span', { class: [CLASS.selectRoot, extra], 'data-multiple': props.multiple ? '' : undefined, style: style as never, ref: root }, [
        h(
          SelectRoot as never,
          {
            ...given({ items, multiple: props.multiple, modelValue: props.modelValue, defaultValue: props.defaultValue, itemToLabel: labelOf({ items, labelFor }), disabled: props.disabled, readOnly: props.readOnly, required: props.required, name: props.name, form: props.form, autoComplete: props.autoComplete, open: props.open, defaultOpen: props.defaultOpen }),
            'onUpdate:modelValue': (value: unknown) => emit('update:modelValue', value),
            onOpenChange: (open: boolean, details: { cancel: () => void }) => (open && props.readOnly ? details.cancel() : emit('update:open', open)),
            virtualFocus: true,
            loop: false,
          },
          () => [
            h(SelectTrigger as never, { ...rest, ...controlAttrs(props), class: CLASS.select }, () => [
              h(SelectValue as never, { class: 'fs-select-value', ...given({ maxLabels: props.maxLabels }), getMoreLabel: words.more }, {
                default: ({ state }: { state: { value: unknown; label: string; placeholder: boolean } }) => [
                  drawIcon(chosenIcon(items, state.value)),
                  h('span', { class: ['fs-select-text', state.placeholder && 'is-placeholder'] }, state.placeholder ? (placeholder ?? words.placeholder) : state.label),
                ],
              }),
              h('span', { class: CLASS.chevron, ref: on(mountChevron) }),
            ]),
            props.clearable && h(SelectClear as never, { class: 'fs-btn fs-select-clear', 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': '', 'aria-label': words.clear }, () => h('span', { class: 'fs-glyph', ref: on(mountClose) })),
            h(SelectContent as never, { class: CLASS.list, sideOffset: 4, align: 'start', alignItemWithTrigger: props.alignItemWithTrigger ?? false, 'aria-label': ariaLabel(aria) ?? rest['aria-label'] }, () =>
              listRows(items).map((row) =>
                row.type === 'separator'
                  ? h(SelectSeparator as never, { key: row.key, class: 'fs-sep' })
                  : row.type === 'group'
                    ? h(SelectGroup as never, { key: row.key, class: 'fs-item-group' }, () => [h(SelectGroupLabel as never, { class: 'fs-menu-label' }, () => row.label), row.items.map(drawItem)])
                    : row.items.map(drawItem),
              ),
            ),
          ],
        ),
      ]);
    };
  },
}) as unknown as DefineSetupFnComponent<VueOne<SelectOneProps> | VueMany<SelectManyProps>>;
