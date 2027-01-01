import { mountChevron, type ButtonSize, type ButtonVariant, type MenuActionEntry, type MenuEntry, type MenuItemContent, type SplitButtonMessages } from '@flowact/ui';
import { mountSplit, SPLIT_BUTTON_MESSAGES, SPLIT_CLASS } from '@flowact/ui/internal';
import { useMessages } from '@flowact/vue/language';
import { defineComponent, h, type PropType } from 'vue';
import type { MaybeSlots } from './slots.ts';
import { Button, IconButton } from './button.ts';
import { openProps } from './dialog.ts';
import { ref } from './item-icon.ts';
import { DropdownMenu } from './menu.ts';
import { placeProps } from './popover.ts';

const adopt = ref(mountSplit);

/** One action, and a menu of its other ways beside it. Attributes go to the action, `class` to the group. */
export const SplitButton = /* @__PURE__ */ defineComponent({
  name: 'FsSplitButton',
  inheritAttrs: false,
  props: {
    ...openProps,
    ...placeProps,
    items: { type: Array as PropType<readonly MenuEntry[]>, required: true },
    variant: String as PropType<ButtonVariant>,
    size: String as PropType<ButtonSize>,
    tone: String as PropType<'danger'>,
    type: String as PropType<'button' | 'submit' | 'reset'>,
    disabled: Boolean,
    loading: Boolean,
    menuDisabled: Boolean,
    messages: Object as PropType<Partial<SplitButtonMessages>>,
  },
  emits: { press: () => true, 'update:open': (_open: boolean) => true, select: (_value: string, _item: MenuActionEntry) => true },
  slots: Object as MaybeSlots<{ default: object; item: { item: MenuItemContent } }>,
  setup: (props, { attrs, slots, emit }) => () => {
    const { class: extra, ...rest } = attrs;
    const { variant, size, tone, type, disabled, loading } = props;
    const look = { variant, size, tone };
    const words = useMessages('splitButton', props.messages);
    return h('div', { role: 'group', class: [SPLIT_CLASS.group, extra], ref: adopt }, [
      h(Button as never, { ...rest, ...look, type, disabled, loading, onPress: () => emit('press') }, () => slots.default?.({})),
      h(
        DropdownMenu as never,
        {
          items: props.items,
          open: props.open,
          defaultOpen: props.defaultOpen,
          side: props.side,
          align: props.align ?? 'end',
          sideOffset: props.sideOffset,
          'onUpdate:open': (open: boolean) => emit('update:open', open),
          onSelect: (value: string, item: MenuActionEntry) => emit('select', value, item),
        },
        {
          trigger: (given: object) =>
            h(
              IconButton as never,
              { ...given, ...look, label: words?.more ?? SPLIT_BUTTON_MESSAGES.more, class: SPLIT_CLASS.more, disabled: disabled || loading || props.menuDisabled },
              () => h('span', { class: 'fs-icon fs-icon-slot', ref: ref(mountChevron) }),
            ),
          ...(slots.item && { item: slots.item }),
        },
      ),
    ]);
  },
});
