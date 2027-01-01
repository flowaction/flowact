import { mountCheck, type TagMessages, type Tone } from '@flowact/ui';
import { mountClose, removeName, removeTag, TAG_STYLE, tagAttrs, tagClass, tagKey } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Toggle } from '@ui-sdk/vue/toggle';
import { defineComponent, h, type PropType } from 'vue';
import { type IconSource, itemIcon, maybe, ref, useStyle } from './item-icon.ts';

/** `v-model:selected` holds the state of a `selectable` tag. */
export const Tag = /* @__PURE__ */ defineComponent({
  name: 'FsTag',
  props: {
    label: { type: String, required: true },
    icon: [String, Object, Function] as PropType<IconSource>,
    tone: String as PropType<Tone>,
    variant: String as PropType<'solid' | 'soft' | 'outline'>,
    size: String as PropType<'sm' | 'md' | 'lg'>,
    removable: Boolean,
    selectable: Boolean,
    selected: maybe,
    defaultSelected: maybe,
    disabled: Boolean,
    messages: Object as PropType<Partial<TagMessages>>,
  },
  emits: { remove: () => true, 'update:selected': (_selected: boolean) => true },
  setup(asked, { emit }) {
    const props = useInLanguage('tag', asked);
    useStyle(TAG_STYLE);
    const remove = () => emit('remove');
    return () => {
      const text = h('span', { class: 'fs-tag-text' }, props.label);
      return h('span', { class: tagClass(props.disabled), ...tagAttrs({ ...(props.tone && { tone: props.tone }), ...(props.variant && { variant: props.variant }), ...(props.size && { size: props.size }) }), onKeydown: (event: KeyboardEvent) => tagKey(event, props, remove) }, [
        props.selectable
          ? h(Toggle as never, { class: 'fs-tag-press', disabled: props.disabled, pressed: props.selected, defaultPressed: props.defaultSelected, 'onUpdate:pressed': (next: boolean) => emit('update:selected', next) }, () => [
              h('span', { class: 'fs-tag-on', ref: ref(mountCheck) }),
              props.icon === undefined ? null : h('span', { class: 'fs-tag-icon fs-icon' }, [itemIcon(props.icon)]),
              text,
            ])
          : [itemIcon(props.icon), text],
        props.removable ? h('button', { type: 'button', class: 'fs-tag-x', 'aria-label': removeName(props.label, props.messages), disabled: props.disabled, onClick: (event: MouseEvent) => removeTag(event.currentTarget, remove) }, h('span', { class: 'fs-icon fs-icon-slot', ref: ref(mountClose) })) : null,
      ]);
    };
  },
});
