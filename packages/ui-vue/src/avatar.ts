import type { AvatarGroupProps, AvatarItem, AvatarMessages, AvatarSize, AvatarStatus } from '@flowact/ui';
import { AVATAR_STYLE, avatarAttrs, avatarGroup, initialsOf } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { Avatar as AvatarRoot, AvatarFallback, AvatarImage } from '@ui-sdk/vue/avatar';
import { defineComponent, h, type PropType } from 'vue';
import { useStyle } from './item-icon.ts';

/** The default slot stands in for the initials, an icon for instance. */
export const Avatar = /* @__PURE__ */ defineComponent({
  name: 'FsAvatar',
  props: { name: { type: String, required: true }, src: String, initials: String, size: String as PropType<AvatarSize>, status: String as PropType<AvatarStatus>, decorative: Boolean, delay: Number, messages: Object as PropType<Partial<AvatarMessages>> },
  setup(asked, { slots }) {
    const props = useInLanguage('avatar', asked);
    useStyle(AVATAR_STYLE);
    return () =>
      h('span', { class: 'fs-avatar', ...avatarAttrs({ name: props.name, decorative: props.decorative, ...(props.size && { size: props.size }), ...(props.status && { status: props.status }), ...(props.messages && { messages: props.messages }) }) }, [
        h(AvatarRoot as never, { class: 'fs-avatar-in' }, () => [
          props.src ? h(AvatarImage as never, { src: props.src, alt: '' }) : null,
          h(AvatarFallback as never, { ...(props.delay !== undefined && { delay: props.delay }) }, () => slots['default']?.() ?? props.initials ?? initialsOf(props.name)),
        ]),
        props.status ? h('span', { class: 'fs-avatar-dot', 'data-status': props.status }) : null,
      ]);
  },
});

export const AvatarGroup = /* @__PURE__ */ defineComponent({
  name: 'FsAvatarGroup',
  props: { items: { type: Array as PropType<readonly AvatarItem[]>, required: true }, max: Number, total: Number, size: String as PropType<AvatarSize>, label: String, messages: Object as PropType<NonNullable<AvatarGroupProps['messages']>> },
  setup(asked) {
    const props = useInLanguage('avatarGroup', asked);
    useStyle(AVATAR_STYLE);
    return () => {
      const { shown, rest, more } = avatarGroup({ items: props.items, ...(props.max !== undefined && { max: props.max }), ...(props.total !== undefined && { total: props.total }), ...(props.messages && { messages: props.messages }) });
      return h('div', { class: 'fs-avatars', role: 'group', 'aria-label': props.label }, [
        ...shown.map((item, index) => h(Avatar, { ...item, key: index, ...(props.size && { size: props.size }), ...(props.messages && { messages: props.messages }) })),
        rest > 0 ? h('span', { class: 'fs-avatar is-more', 'data-size': props.size === 'md' ? undefined : props.size, role: 'img', 'aria-label': more }, `+${rest}`) : null,
      ]);
    };
  },
});
