import type { AttachmentMessages, AttachmentProps, AttachmentSize, AttachmentState } from '@flowact/ui';
import { ATTACHMENT_STYLE, attachmentView, INNER_BUTTON, mountClose, mountFileIcon, mountPreview, type Loose, safeHref } from '@flowact/ui/internal';
import { useInLanguage } from '@flowact/vue/language';
import { defineComponent, h, type PropType, type VNode } from 'vue';
import { ref, useStyle } from './item-icon.ts';

/** The picture or icon and the text of an attachment, here and in a PromptInput. */
export function attachmentBody(props: Loose<AttachmentProps>, preview?: File, open?: () => void): VNode[] {
  const view = attachmentView(props);
  const text = { class: view.name, title: props.name };
  return [
    h('span', { class: 'fs-attach-media' }, props.src ? h('img', { src: props.src, alt: '' }) : preview ? h('img', { alt: '', key: 'preview', ref: ref(mountPreview(preview)) }) : h('span', { class: 'fs-select-chev', key: view.icon, ref: ref(mountFileIcon(view.icon)) })),
    h('span', { class: 'fs-attach-text' }, [
      props.href !== undefined ? h('a', { ...text, href: safeHref(props.href) }, props.name) : open ? h('button', { ...text, type: 'button', onClick: open }, props.name) : h('span', text, props.name),
      view.detail ? h('span', { class: 'fs-attach-detail' }, view.detail) : null,
      view.bar ? h('progress', view.bar) : null,
    ]),
  ];
}

/** The default slot holds buttons of the app, before the one that removes it. */
export const Attachment = /* @__PURE__ */ defineComponent({
  name: 'FsAttachment',
  props: {
    name: { type: String, required: true },
    detail: String,
    src: String,
    icon: String,
    state: String as PropType<AttachmentState>,
    progress: Number,
    size: String as PropType<AttachmentSize>,
    orientation: String as PropType<'horizontal' | 'vertical'>,
    href: String,
    messages: Object as PropType<Partial<AttachmentMessages>>,
    /** `@open` makes the whole card a button, and `@remove` shows the button that takes it away. */
    onOpen: Function as PropType<() => void>,
    onRemove: Function as PropType<() => void>,
  },
  setup(asked, { slots }) {
    const props = useInLanguage('attachment', asked);
    useStyle(ATTACHMENT_STYLE);
    return () => {
      const { onOpen, onRemove, ...own } = props;
      const view = attachmentView(own);
      const extra = slots['default']?.();
      return h('div', { class: view.class, ...view.attrs }, [
        ...attachmentBody(own, undefined, onOpen && (() => onOpen())),
        extra || onRemove
          ? h('span', { class: 'fs-attach-end' }, [extra, onRemove ? h('button', { type: 'button', class: 'fs-btn', ...INNER_BUTTON, 'aria-label': view.remove, onClick: () => onRemove() }, h('span', { class: 'fs-select-chev', ref: ref(mountClose) })) : null])
          : null,
      ]);
    };
  },
});
