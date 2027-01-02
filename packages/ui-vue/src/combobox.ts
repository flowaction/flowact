import { ariaLabel, CLASS, type ComboboxManyProps, type ComboboxOneProps, type Item, type ListEntry, type ListStatus, mountCheck, mountChevron } from '@flowact/ui';
import { adoptWith, boxAnchor, chosenIcon, COMBOBOX_CSS, COMBOBOX_MESSAGES, comboboxAnnouncement, comboboxClass, comboboxHighlight, comboboxStatus, controlAttrs, given, labelOf, listRows, mountCombobox, mountPlus, mountClose, searchReporter } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import {
  Combobox as ComboboxRoot, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxClear, ComboboxContent, ComboboxCreate, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem,
  ComboboxItemIndicator, ComboboxItemText, ComboboxList, ComboboxSeparator, ComboboxStatus, ComboboxTrigger, ComboboxValue,
} from '@ui-sdk/vue/combobox';
import { type DefineSetupFnComponent, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, Text } from 'vue';
import { any, drawIcon, flag, on, SHARED, type VueMany, type VueOne } from './select.ts';

const adopt = adoptWith(...COMBOBOX_CSS);
const GHOST = { class: 'fs-btn', 'data-variant': 'ghost', 'data-size': 'xs', 'data-icon': '' };
const glyph = (mount: typeof mountClose) => () => h('span', { class: 'fs-glyph', ref: on(mount) });

const drawItem = (item: Item) =>
  h(ComboboxItem as never, { key: item.value, class: CLASS.option, value: item.value, label: item.label, ...given({ keywords: item.keywords }), disabled: item.disabled ?? false }, () => [
    drawIcon(item.icon),
    h('span', { class: CLASS.optionLabel }, [h(ComboboxItemText as never, () => item.label), item.description && h('span', { class: 'fs-item-desc' }, item.description)]),
    h('span', { class: CLASS.optionEnd }, [h(ComboboxItemIndicator as never, () => h('span', { ref: on(mountCheck) }))]),
  ]);

type Events = 'onQueryChange' | 'onSearch' | 'onLoadMore';
/** `create` is a prop and an event at once: it may return a promise, which keeps the row busy. */
type Own<P> = Omit<P, Events> & { 'onUpdate:query'?: (query: string) => void; onSearch?: (text: string) => void; onLoadMore?: () => void };

export const Combobox = /* @__PURE__ */ defineComponent({
  name: 'FsCombobox',
  inheritAttrs: false,
  props: { ...SHARED, query: { type: String, default: undefined }, filter: any, status: String, onCreate: Function, freeText: flag, maxSelected: Number, keepQuery: flag },
  emits: ['update:modelValue', 'update:open', 'update:query', 'search', 'loadMore'],
  setup(asked, { emit, attrs }) {
    const raw = useInLanguage('combobox', asked);
    const props = raw as unknown as Omit<ComboboxManyProps, 'value' | 'multiple'> & { modelValue?: unknown; multiple?: boolean };
    const root = ref<HTMLElement>();
    let unmount = () => {};
    onMounted(() => {
      adopt(root.value);
      unmount = mountCombobox(root.value as HTMLElement);
    });
    onBeforeUnmount(() => unmount());
    const search = searchReporter((text) => emit('search', text));
    const anchor = boxAnchor(() => root.value?.firstElementChild);
    // The input takes the chosen label at once. Showing the choice for one render and then what the app holds puts the
    // old label back when the app kept the old value.
    const picked = shallowRef<{ value: unknown } | null>(null);
    const change = (value: unknown) => {
      if (props.modelValue !== undefined && !props.multiple) {
        picked.value = { value };
        void nextTick(() => (picked.value = null));
      }
      emit('update:modelValue', value);
    };
    return () => {
      const { items, aria, labelFor, messages, freeText } = props;
      const words = { ...COMBOBOX_MESSAGES, ...given(messages ?? {}) };
      const { class: extra, style, ...rest } = attrs;
      const input = () => h(ComboboxInput as never, { ...rest, ...controlAttrs({ aria, invalid: props.invalid }), ...given({ placeholder: props.placeholder }) });
      const chips = () =>
        h(ComboboxChips as never, { class: comboboxClass.chips }, () => [
          h(ComboboxValue as never, null, {
            default: ({ state }: { state: { value: string[]; labels: string[] } }) =>
              state.value.map((one, index) =>
                h(ComboboxChip as never, { key: one, value: one, class: comboboxClass.chip }, () => [
                  h('span', state.labels[index]),
                  h(ComboboxChipRemove as never, { ...GHOST, 'aria-label': words.remove(state.labels[index] as string) }, glyph(mountClose)),
                ]),
              ),
          }),
          input(),
        ]);
      return h('span', { class: [comboboxClass.root, extra], style: style as never, ref: root }, [
        h(
          ComboboxRoot as never,
          {
            ...given({ items, multiple: props.multiple, modelValue: picked.value ? picked.value.value : props.modelValue, defaultValue: props.defaultValue, itemToLabel: labelOf({ items, labelFor }), disabled: props.disabled, readOnly: props.readOnly, required: props.required, name: props.name, form: props.form, open: props.open, defaultOpen: props.defaultOpen, query: props.query, filter: props.filter, status: props.status, maxSelected: props.maxSelected, keepQuery: props.keepQuery }),
            'onUpdate:modelValue': change,
            onOpenChange: (open: boolean) => {
              emit('update:open', open);
              if (open) search.opened();
            },
            onQueryChange: (query: string, details: { reason: string; composing: boolean }) => {
              emit('update:query', query);
              search.changed(query, details);
            },
            onLoadMore: () => emit('loadMore'),
            autoHighlight: comboboxHighlight(freeText, props.multiple),
            allowCustomValue: freeText === true,
            announcement: comboboxAnnouncement(messages),
            pendingAnnouncement: words.creating,
            loop: false,
          },
          () => [
            h('span', { class: comboboxClass.box, 'data-size': props.size }, [
              // An empty text where there is no icon: with nothing in its slot the part writes the label, which the input shows.
              props.multiple ? chips() : [h(ComboboxValue as never, null, { default: ({ state }: { state: { value: unknown } }) => [drawIcon(chosenIcon(items, state.value)) || h(Text, '')] }), input()],
              props.clearable && h(ComboboxClear as never, { ...GHOST, 'aria-label': words.clear }, glyph(mountClose)),
              h(ComboboxTrigger as never, { ...GHOST, 'aria-label': words.open }, glyph(mountChevron)),
            ]),
            h(ComboboxContent as never, { class: comboboxClass.list, sideOffset: 4, align: 'start', anchor }, () => [
              h(ComboboxStatus as never, { class: 'fs-combo-status' }, {
                default: ({ state }: { state: { status: ListStatus; count: number } }) => {
                  const line = comboboxStatus(state, freeText, messages);
                  return [line.loading && h('span', { class: 'fs-spinner', 'data-size': 'sm', 'aria-hidden': 'true' }), line.text && h('span', { class: { 'is-quiet': line.quiet } }, line.text)];
                },
              }),
              h(ComboboxList as never, { class: 'fs-menu', 'aria-label': ariaLabel(aria) ?? rest['aria-label'] }, {
                default: ({ state }: { state: { items: readonly ListEntry[] } }) => [
                  listRows(state.items).map((row) =>
                    row.type === 'separator'
                      ? h(ComboboxSeparator as never, { key: row.key, class: 'fs-sep' })
                      : row.type === 'group'
                        ? h(ComboboxGroup as never, { key: row.key, class: 'fs-item-group' }, () => [h(ComboboxGroupLabel as never, { class: 'fs-menu-label' }, () => row.label), row.items.map(drawItem)])
                        : row.items.map(drawItem),
                  ),
                  props.onCreate &&
                    h(ComboboxCreate as never, { class: CLASS.option, onCreate: props.onCreate }, {
                      default: ({ state: row }: { state: { query: string; error: unknown } }) => [
                        h('span', { class: 'fs-item-icon', ref: on(mountPlus) }),
                        h('span', { class: CLASS.optionLabel }, row.error ? words.createError(row.query) : words.create(row.query)),
                      ],
                    }),
                ],
              }),
            ]),
          ],
        ),
      ]);
    };
  },
}) as unknown as DefineSetupFnComponent<VueOne<Own<ComboboxOneProps>> | VueMany<Own<ComboboxManyProps>>>;
